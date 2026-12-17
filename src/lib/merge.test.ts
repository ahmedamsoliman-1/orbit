import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeVercelProject } from "./merge";
import type { Project } from "./types";

const testTime = "2026-12-16T12:00:00.000Z";
const existing: Project = {
  id: "1a953640-7738-4d41-b97e-a25a0db19a8a", name: "Old name", description: "My project",
  notes: "Keep this note", status: "archived", tags: ["personal"], repoUrl: "https://github.com/me/manual",
  repository: "me/old", productionBranch: "main", framework: "nextjs", nodeVersion: "24.x",
  rootDirectory: null, vercelId: "prj_123", vercelName: "old-name", source: "vercel",
  domains: [{ name: "app.aamsdn.space", verified: true, redirect: null, kind: "custom" }],
  productionDeployment: null, vercelPaused: false, lastSeenAt: null, missingFromVercel: true,
  health: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: testTime,
};

const incoming: Omit<Project, "id" | "createdAt"> = {
  ...existing, name: "New name", repository: "me/new", framework: "astro", vercelPaused: false,
  missingFromVercel: false, lastSeenAt: testTime,
  domains: [{ name: "new.aamsdn.space", verified: true, redirect: null, kind: "custom" }],
};

test("sync preserves local fields and matches a stable Vercel ID", () => {
  const merged = mergeVercelProject([existing], incoming, testTime);
  assert.equal(merged.id, existing.id);
  assert.equal(merged.notes, "Keep this note");
  assert.equal(merged.description, "My project");
  assert.deepEqual(merged.tags, ["personal"]);
  assert.equal(merged.status, "archived");
  assert.equal(merged.name, "New name");
  assert.equal(merged.repository, "me/new");
  assert.equal(merged.missingFromVercel, false);
});

test("sync respects Vercel paused state", () => {
  const merged = mergeVercelProject([existing], { ...incoming, vercelPaused: true }, testTime);
  assert.equal(merged.status, "paused");
});

test("a matching manual record is adopted rather than duplicated", () => {
  const manual = { ...existing, vercelId: null, vercelName: null, source: "manual" as const, status: "active" as const };
  const merged = mergeVercelProject([manual], {
    ...incoming, vercelId: "prj_new",
    domains: [{ name: "app.aamsdn.space", verified: true, redirect: null, kind: "custom" }],
  }, testTime);
  assert.equal(merged.id, manual.id);
  assert.equal(merged.vercelId, "prj_new");
  assert.equal(merged.source, "vercel");
  assert.equal(merged.notes, manual.notes);
});
