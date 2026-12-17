import "server-only";

import { Vercel } from "@vercel/sdk/node";
import { z } from "zod";
import { apexDomain, teamScope } from "./config";
import { belongsToApex, domainKind, sortProjectDomains } from "./domain";
import { HttpError } from "./http";
import { mergeVercelProject } from "./merge";
import { getApexDomain, listProjects, replaceFromVercel } from "./store";
import type { ApexDomain, Project } from "./types";

const iso = (timestamp: number | null | undefined) =>
  timestamp ? new Date(timestamp).toISOString() : null;

const remoteDeployment = z.object({
  url: z.string(), readyState: z.string(), target: z.string().nullish(),
  readyAt: z.number().nullish(), createdAt: z.number().nullish(),
});

const remoteProject = z.object({
  id: z.string(), name: z.string(), framework: z.string().nullish(),
  nodeVersion: z.string().nullish(), rootDirectory: z.string().nullish(),
  paused: z.boolean().nullish(),
  link: z.object({
    type: z.string(), repo: z.string().nullish(), org: z.string().nullish(),
    productionBranch: z.string().nullish(),
  }).nullish(),
  latestDeployments: z.array(remoteDeployment).nullish(),
});

const remoteProjectDomain = z.object({
  name: z.string(), verified: z.boolean(), redirect: z.string().nullish(),
});

const remoteDomain = z.object({
  domain: z.object({
    boughtAt: z.number().nullish(), expiresAt: z.number().nullish(),
    renew: z.boolean().nullish(), verified: z.boolean(),
    serviceType: z.string(),
    nameservers: z.array(z.string()), intendedNameservers: z.array(z.string()),
  }),
});

type RemoteProject = z.infer<typeof remoteProject>;

function getVercel(): Vercel {
  const token = process.env.VERCEL_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new HttpError(503, "Vercel sync is not configured. Add VERCEL_ACCESS_TOKEN to .env.local, or add projects manually.");
  }
  return new Vercel({ bearerToken: token });
}

async function listRemoteProjects(client: Vercel): Promise<RemoteProject[]> {
  const projects: RemoteProject[] = [];
  let from: string | undefined;
  do {
    const response = await client.projects.getProjects({ ...teamScope, limit: "100", from });
    const page = Array.isArray(response) ? { projects: response } : response;
    projects.push(...z.array(remoteProject).parse(page.projects));
    from = "pagination" in page && page.pagination.next != null
      ? String(page.pagination.next) : undefined;
  } while (from);
  return projects;
}

async function projectDomains(client: Vercel, project: RemoteProject) {
  const domains: z.infer<typeof remoteProjectDomain>[] = [];
  let since: number | undefined;
  do {
    const response = await client.projects.getProjectDomains({
      ...teamScope, idOrName: project.id, limit: 100, since,
    });
    const page = z.object({
      domains: z.array(remoteProjectDomain),
      pagination: z.object({ next: z.number().nullable() }),
    }).parse(response);
    domains.push(...page.domains);
    since = page.pagination.next ?? undefined;
  } while (since);
  return domains;
}

async function mapWithConcurrency<T, U>(values: T[], limit: number, work: (value: T) => Promise<U>) {
  const results = new Array<U>(values.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (cursor < values.length) {
      const index = cursor++;
      results[index] = await work(values[index]);
    }
  }));
  return results;
}

function toProject(remote: RemoteProject, domains: z.infer<typeof remoteProjectDomain>[], now: string): Omit<Project, "id" | "createdAt"> {
  // Keep every hostname Vercel reports: the custom ones under the apex and the
  // `*.vercel.app` hostname Vercel assigns to the project itself.
  const allDomains = domains.map((domain) => ({
    name: domain.name.toLowerCase(), verified: domain.verified, redirect: domain.redirect ?? null,
    kind: domainKind(domain.name),
  }));
  const deployment = remote.latestDeployments?.find((item) => item.target === "production")
    ?? remote.latestDeployments?.[0];
  const repository = remote.link?.repo
    ? [remote.link.org, remote.link.repo].filter(Boolean).join("/") : null;
  const repoOrigin = remote.link?.type === "gitlab" ? "https://gitlab.com" : "https://github.com";
  return {
    name: remote.name, description: "", notes: "", status: "active", tags: [],
    repoUrl: repository ? `${repoOrigin}/${repository}` : "", repository,
    productionBranch: remote.link?.productionBranch ?? null,
    framework: remote.framework ?? null, nodeVersion: remote.nodeVersion ?? null,
    rootDirectory: remote.rootDirectory ?? null,
    vercelId: remote.id, vercelName: remote.name, source: "vercel",
    domains: sortProjectDomains(allDomains),
    productionDeployment: deployment ? {
      url: deployment.url, state: deployment.readyState,
      readyAt: iso(deployment.readyAt ?? deployment.createdAt),
    } : null,
    vercelPaused: remote.paused ?? false, lastSeenAt: now,
    missingFromVercel: false, health: null, updatedAt: now,
  };
}

export async function syncVercel() {
  const client = getVercel();
  const [existing, existingDomain] = await Promise.all([listProjects(), getApexDomain()]);
  let remoteProjects: RemoteProject[];
  let domainResponse: z.infer<typeof remoteDomain>;
  try {
    remoteProjects = await listRemoteProjects(client);
    domainResponse = remoteDomain.parse(await client.domains.getDomain({ ...teamScope, domain: apexDomain }));
  } catch (error) {
    console.error("Vercel sync failed", error);
    throw new HttpError(502, "Vercel could not complete the sync. Check the token, team scope, and domain ownership. No synced data was overwritten.");
  }

  const now = new Date().toISOString();
  let enriched: { project: RemoteProject; domains: z.infer<typeof remoteProjectDomain>[] }[];
  try {
    enriched = (await mapWithConcurrency(remoteProjects, 4, async (project) => ({
      project, domains: await projectDomains(client, project),
    }))).filter(({ domains }) => domains.some((domain) => belongsToApex(domain.name, apexDomain)));
  } catch (error) {
    console.error("Vercel project domain sync failed", error);
    throw new HttpError(502, "Project domains could not be fully fetched. No synced data was overwritten.");
  }

  const projects = enriched.map(({ project, domains }) =>
    mergeVercelProject(existing, toProject(project, domains, now), now));
  const remote = domainResponse.domain;
  const domain: ApexDomain = {
    ...existingDomain, name: apexDomain, boughtAt: iso(remote.boughtAt),
    expiresAt: iso(remote.expiresAt), autoRenew: remote.renew ?? null,
    verified: remote.verified, serviceType: remote.serviceType,
    nameservers: remote.nameservers, intendedNameservers: remote.intendedNameservers,
    lastSyncedAt: now,
  };
  return replaceFromVercel(projects, domain, remoteProjects.length);
}
