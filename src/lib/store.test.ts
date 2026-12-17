import assert from "node:assert/strict";
import { test } from "node:test";
import { createRedisFixture } from "./test-redis";
import type { ProjectInput, RegistryData } from "./types";

const input: ProjectInput = {
  name: "Example portal",
  description: "A manually tracked service",
  notes: "Keep this private note",
  status: "active",
  tags: ["Next.js", "next.js", " internal "],
  repoUrl: "https://github.com/example/portal",
  domains: ["app.aamsdn.space", "HTTPS://APP.AAMSDN.space/path"],
};

test("project API and store preserve validated local data through CRUD", { concurrency: false }, async (t) => {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.orbit.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-redis-token";
  process.env.REDIS_KEY_PREFIX = "orbit:test:crud";
  const redis = createRedisFixture();
  const fetchMock = t.mock.method(globalThis, "fetch", (url: RequestInfo | URL, options?: RequestInit) => {
    const parsed = new URL(String(url));
    assert.equal(parsed.origin, process.env.UPSTASH_REDIS_REST_URL);
    return Promise.resolve(redis.handle(parsed.pathname, String(options?.body)));
  });

  const route = await import("../app/api/projects/route");
  const store = await import("./store");
  const response = await route.POST(new Request("http://orbit.test/api/projects", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  }));
  assert.equal(response.status, 201);
  const created: RegistryData = await response.json();
  const project = created.projects[0];
  assert.equal(project.notes, input.notes);
  assert.deepEqual(project.domains, [{ name: "app.aamsdn.space", verified: null, redirect: null, kind: "custom" }]);
  assert.deepEqual(project.tags, ["internal", "next.js"]);
  assert.ok(fetchMock.mock.calls.length > 0);
  const hostnames = fetchMock.mock.calls.map((call) => new URL(String(call.arguments[0])).hostname);
  assert.ok(hostnames.every((hostname) => hostname === "redis.orbit.test"));

  const updated = await store.updateProject(project.id, { ...input, notes: "An edited note" });
  assert.equal(updated?.notes, "An edited note");
  await assert.rejects(store.createProject(input), /already assigned/);
  await store.saveApexDomain({
    ...store.emptyApexDomain(), renewalCost: "Fixture amount", notes: "Renewal note", renewalReminderDays: 45,
  });
  assert.equal((await store.getApexDomain()).renewalCost, "Fixture amount");
  assert.equal(await store.deleteProject(project.id), true);
  assert.equal(await store.getProject(project.id), null);
  assert.equal(await store.deleteProject(project.id), false);
});

test("local edits keep the hostnames Vercel assigns to a synced project", { concurrency: false }, async (t) => {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.orbit.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-redis-token";
  const redis = createRedisFixture();
  t.mock.method(globalThis, "fetch", (url: RequestInfo | URL, options?: RequestInit) =>
    Promise.resolve(redis.handle(new URL(String(url)).pathname, String(options?.body))));

  const store = await import("./store");
  const now = new Date().toISOString();
  const synced = {
    id: "28f6e3c0-3bb2-4a7f-9d99-2e7f0e1f7a11", name: "athar", description: "", notes: "",
    status: "active" as const, tags: [], repoUrl: "", repository: null, productionBranch: null,
    framework: "nextjs", nodeVersion: null, rootDirectory: null,
    vercelId: "prj_athar", vercelName: "athar", source: "vercel" as const,
    domains: [
      { name: "athar.aamsdn.space", verified: true, redirect: null, kind: "custom" as const },
      { name: "ali.aamsdn.space", verified: true, redirect: null, kind: "custom" as const },
      { name: "athar-ten-xi.vercel.app", verified: true, redirect: null, kind: "vercel" as const },
    ],
    productionDeployment: null, vercelPaused: false, lastSeenAt: now, missingFromVercel: false,
    health: null, createdAt: now, updatedAt: now,
  };
  await store.replaceFromVercel([synced], store.emptyApexDomain(), 1);

  const updated = await store.updateProject(synced.id, {
    ...input, name: "athar", domains: ["athar.aamsdn.space"],
  });
  assert.deepEqual(updated?.domains.map((domain) => [domain.name, domain.kind]), [
    ["athar.aamsdn.space", "custom"],
    ["athar-ten-xi.vercel.app", "vercel"],
  ]);
  assert.equal(store.hostnameForProject(updated!), "athar.aamsdn.space");
});
