import type { Project } from "./types";

/** Stable ID matching plus one-time adoption of a manually entered matching project. */
export function mergeVercelProject(
  current: Project[] | undefined,
  incoming: Omit<Project, "id" | "createdAt">,
  now = new Date().toISOString(),
): Project {
  const existing = current?.find((project) => project.vercelId === incoming.vercelId)
    ?? current?.find((project) => project.source === "manual" && !project.vercelId
      && project.domains.some((domain) => incoming.domains.some((remote) => remote.name === domain.name)));
  return {
    ...incoming,
    id: existing?.id ?? crypto.randomUUID(),
    createdAt: existing?.createdAt ?? now,
    description: existing?.description ?? "",
    notes: existing?.notes ?? "",
    status: incoming.vercelPaused ? "paused" : (existing?.status ?? "active"),
    tags: existing?.tags ?? [],
    repoUrl: existing?.repoUrl || incoming.repoUrl,
  };
}
