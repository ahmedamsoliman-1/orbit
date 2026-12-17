import "server-only";

import { z } from "zod";
import { apexDomain } from "./config";
import { authEnabled, ownerAccessConfigured } from "./auth";
import { belongsToApex, normalizeHostname, normalizeProjectDomains, sortProjectDomains } from "./domain";
import { HttpError } from "./http";
import { getRedis, redisKeys } from "./redis";
import type { ApexDomain, Project, ProjectInput, RegistryData, SyncState } from "./types";
import { isVercelConfigured } from "./config";

const storedProjectSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().default(""),
  notes: z.string().default(""),
  status: z.enum(["active", "paused", "archived"]).default("active"),
  tags: z.array(z.string()).default([]),
  repoUrl: z.string().default(""),
  repository: z.string().nullable().default(null),
  productionBranch: z.string().nullable().default(null),
  framework: z.string().nullable().default(null),
  nodeVersion: z.string().nullable().default(null),
  rootDirectory: z.string().nullable().default(null),
  vercelId: z.string().nullable().default(null),
  vercelName: z.string().nullable().default(null),
  source: z.enum(["manual", "vercel"]),
  domains: z.array(z.object({
    name: z.string(),
    verified: z.boolean().nullable(),
    redirect: z.string().nullable().default(null),
    kind: z.enum(["custom", "vercel"]).default("custom"),
  })),
  productionDeployment: z.object({
    url: z.string(), state: z.string(), readyAt: z.string().nullable(),
  }).nullable().default(null),
  vercelPaused: z.boolean().nullable().default(null),
  lastSeenAt: z.string().nullable().default(null),
  missingFromVercel: z.boolean().default(false),
  health: z.object({
    reachable: z.boolean(), httpStatus: z.number().nullable(),
    latencyMs: z.number(), checkedAt: z.string(),
  }).nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const apexDomainSchema = z.object({
  name: z.string(),
  boughtAt: z.string().nullable().default(null),
  expiresAt: z.string().nullable().default(null),
  autoRenew: z.boolean().nullable().default(null),
  verified: z.boolean().nullable().default(null),
  serviceType: z.string().nullable().default(null),
  nameservers: z.array(z.string()).default([]),
  intendedNameservers: z.array(z.string()).default([]),
  renewalReminderDays: z.number().int().min(1).max(365).default(30),
  renewalCost: z.string().default(""),
  notes: z.string().default(""),
  lastSyncedAt: z.string().nullable().default(null),
});

const syncStateSchema = z.object({
  lastSuccessfulAt: z.string().nullable(),
  imported: z.number().int().nonnegative(),
  scanned: z.number().int().nonnegative(),
});

export const emptyApexDomain = (): ApexDomain => ({
  name: apexDomain,
  boughtAt: null,
  expiresAt: null,
  autoRenew: null,
  verified: null,
  serviceType: null,
  nameservers: [],
  intendedNameservers: [],
  renewalReminderDays: 30,
  renewalCost: "",
  notes: "",
  lastSyncedAt: null,
});

export async function listProjects(): Promise<Project[]> {
  const client = getRedis();
  const ids = await client.smembers<string[]>(redisKeys.projects);
  if (!ids?.length) return [];

  const pipeline = client.pipeline();
  for (const id of ids) pipeline.get(redisKeys.project(id));
  const rows = await pipeline.exec<unknown[]>();
  return rows.flatMap((row) => {
    const result = storedProjectSchema.safeParse(row);
    return result.success ? [result.data] : [];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getProject(id: string): Promise<Project | null> {
  const row = await getRedis().get<unknown>(redisKeys.project(id));
  const result = storedProjectSchema.safeParse(row);
  return result.success ? result.data : null;
}

async function persist(project: Project) {
  await getRedis().set(redisKeys.project(project.id), JSON.stringify(project));
  await getRedis().sadd(redisKeys.projects, project.id);
}

function normalizeInput(input: ProjectInput, existing: Project | null = null) {
  try {
    return {
      ...input,
      tags: [...new Set(input.tags.map((tag) => tag.toLowerCase()))].sort(),
      domains: sortProjectDomains([
        ...normalizeProjectDomains(input.domains, apexDomain),
        // Hostnames Vercel assigns to the project are synced data, not form data:
        // keep them even though the edit form only lists custom hostnames.
        ...existing?.domains.filter((domain) => domain.kind === "vercel" && !belongsToApex(domain.name, apexDomain)) ?? [],
      ]),
    };
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Invalid project domains.");
  }
}

function assertNoDomainCollision(project: Project, allProjects: Project[]) {
  const names = new Set(project.domains.map((domain) => domain.name));
  const collision = allProjects.find((other) =>
    other.id !== project.id && other.domains.some((domain) => names.has(domain.name)),
  );
  if (collision) throw new HttpError(409, `A hostname is already assigned to “${collision.name}” in Orbit.`);
}

export async function createProject(input: ProjectInput): Promise<Project> {
  const value = normalizeInput(input);
  const now = new Date().toISOString();
  const project: Project = {
    id: crypto.randomUUID(), name: value.name, description: value.description,
    notes: value.notes, status: value.status, tags: value.tags, repoUrl: value.repoUrl,
    repository: null, productionBranch: null, framework: null, nodeVersion: null,
    rootDirectory: null, vercelId: null, vercelName: null, source: "manual",
    domains: value.domains, productionDeployment: null, vercelPaused: null,
    lastSeenAt: null, missingFromVercel: false, health: null, createdAt: now,
    updatedAt: now,
  };
  const all = await listProjects();
  assertNoDomainCollision(project, all);
  await persist(project);
  return project;
}

export async function updateProject(id: string, input: ProjectInput): Promise<Project | null> {
  const existing = await getProject(id);
  if (!existing) return null;
  const value = normalizeInput(input, existing);
  const project: Project = {
    ...existing, name: value.name, description: value.description, notes: value.notes,
    status: value.status, tags: value.tags, repoUrl: value.repoUrl, domains: value.domains,
    updatedAt: new Date().toISOString(), health: null,
  };
  assertNoDomainCollision(project, await listProjects());
  await persist(project);
  return project;
}

export async function deleteProject(id: string): Promise<boolean> {
  const client = getRedis();
  const removed = await client.srem(redisKeys.projects, id);
  await client.del(redisKeys.project(id));
  return removed > 0;
}

export async function getApexDomain(): Promise<ApexDomain> {
  const value = await getRedis().get<unknown>(redisKeys.domain);
  if (!value) return emptyApexDomain();
  const result = apexDomainSchema.safeParse(value);
  if (!result.success) throw new HttpError(500, "The stored domain record is not valid.");
  return result.data;
}

export async function saveApexDomain(domain: ApexDomain) {
  await getRedis().set(redisKeys.domain, JSON.stringify(domain));
}

export async function getSyncState(): Promise<SyncState> {
  const value = await getRedis().get<unknown>(redisKeys.sync);
  const result = syncStateSchema.safeParse(value);
  return result.success ? result.data : { lastSuccessfulAt: null, imported: 0, scanned: 0 };
}

export async function replaceFromVercel(projects: Project[], domain: ApexDomain, scanned: number) {
  const client = getRedis();
  const now = new Date().toISOString();
  const ids = new Set(projects.map((project) => project.id));
  const pipeline = client.pipeline();
  for (const project of projects) {
    pipeline.set(redisKeys.project(project.id), JSON.stringify(project));
    pipeline.sadd(redisKeys.projects, project.id);
  }
  for (const id of await client.smembers<string[]>(redisKeys.projects)) {
    if (!ids.has(id)) {
      const existing = await getProject(id);
      if (existing?.source === "vercel") {
        pipeline.set(redisKeys.project(id), JSON.stringify({
          ...existing, missingFromVercel: true, updatedAt: now,
        }));
      }
    }
  }
  pipeline.set(redisKeys.domain, JSON.stringify(domain));
  pipeline.set(redisKeys.sync, JSON.stringify({
    lastSuccessfulAt: now, imported: projects.length, scanned,
  } satisfies SyncState));
  await pipeline.exec();
  return getRegistryData();
}

export async function recordHealth(id: string, health: Project["health"]) {
  const project = await getProject(id);
  if (!project) return null;
  project.health = health;
  await persist(project);
  return project;
}

export async function getRegistryData(): Promise<RegistryData> {
  const [projects, domain, sync] = await Promise.all([
    listProjects(), getApexDomain(), getSyncState(),
  ]);
  return {
    projects, domain, sync,
    vercelConfigured: isVercelConfigured, apexDomain,
    auth: { signInAvailable: authEnabled, ownerConfigured: ownerAccessConfigured },
  };
}

export function hostnameForProject(project: Project): string | null {
  const custom = project.domains.filter((domain) => domain.kind !== "vercel" && belongsToApex(domain.name, apexDomain));
  const domain = custom.find((item) => normalizeHostname(item.name) === apexDomain)
    ?? [...custom].sort((a, b) => a.name.length - b.name.length)[0];
  return domain ? normalizeHostname(domain.name) : null;
}
