import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createRedisFixture } from "./test-redis";
import type { ProjectInput } from "./types";

const localInput: ProjectInput = {
  name: "Local name", description: "My local description", notes: "Keep this note",
  status: "archived", tags: ["personal"], repoUrl: "https://github.com/example/local",
  domains: ["app.aamsdn.space"],
};

function remoteProject(id: string, name: string) {
  return {
    id, name, accountId: "fixture-account", alias: [], deploymentExpiration: {},
    directoryListing: false, framework: "nextjs", nodeVersion: "24.x", paused: false,
    resourceConfig: { functionDefaultRegions: ["iad1"] }, serverlessFunctionRegion: "iad1",
    rootDirectory: "apps/example", latestDeployments: [],
  };
}

async function setup(t: TestContext, failDomains = false) {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.orbit.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-redis-token";
  process.env.REDIS_KEY_PREFIX = "orbit:test:sync";
  process.env.VERCEL_ACCESS_TOKEN = "test-vercel-token";
  const redis = createRedisFixture();
  const vercelRequests: string[] = [];
  t.mock.method(globalThis, "fetch", (input: RequestInfo | URL, options?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin === "https://redis.orbit.test") {
      return Promise.resolve(redis.handle(url.pathname, String(options?.body)));
    }
    assert.equal(url.origin, "https://api.vercel.com");
    vercelRequests.push(`${url.pathname}${url.search}`);
    if (url.pathname === "/v10/projects") {
      const isNextPage = url.searchParams.has("from");
      return Promise.resolve(Response.json({
        projects: [remoteProject(isNextPage ? "prj_other" : "prj_matching", isNextPage ? "Unrelated" : "Remote name")],
        pagination: { count: 1, next: isNextPage ? null : "next-fixture", prev: null },
      }));
    }
    if (url.pathname === "/v5/domains/aamsdn.space") {
      return Promise.resolve(Response.json({ domain: {
        id: "dom_fixture", name: "aamsdn.space", boughtAt: Date.parse("2024-01-01T00:00:00Z"),
        createdAt: Date.parse("2024-01-01T00:00:00Z"), expiresAt: Date.parse("2027-02-01T00:00:00Z"),
        creator: { id: "fixture-creator", email: "redacted@example.test", username: "fixture" },
        echMode: "auto", renew: true, serviceType: "zeit.world", suffix: false,
        teamId: null, userId: "fixture-user", verified: true,
        nameservers: ["ns1.vercel-dns.com"], intendedNameservers: ["ns1.vercel-dns.com"],
      } }));
    }
    if (url.pathname === "/v9/projects/prj_matching/domains") {
      if (failDomains) return Promise.resolve(Response.json({ error: { message: "Fixture failure" } }, { status: 500 }));
      return Promise.resolve(Response.json({ domains: [
        { name: "app.aamsdn.space", apexName: "aamsdn.space", projectId: "prj_matching", verified: true },
      ], pagination: { count: 1, next: null, prev: null } }));
    }
    assert.equal(url.pathname, "/v9/projects/prj_other/domains");
    return Promise.resolve(Response.json({ domains: [
      { name: "unrelated.example", apexName: "example", projectId: "prj_other", verified: true },
    ], pagination: { count: 1, next: null, prev: null } }));
  });
  const store = await import("./store");
  const { syncVercel } = await import("./vercel");
  return { store, syncVercel, vercelRequests };
}

test("SDK sync paginates, filters, adopts local records, and preserves local fields", { concurrency: false }, async (t) => {
  const { store, syncVercel, vercelRequests } = await setup(t);
  await store.saveApexDomain({ ...store.emptyApexDomain(), notes: "Renewal note", renewalCost: "Fixture cost" });
  const manual = await store.createProject(localInput);
  const data = await syncVercel();
  assert.equal(data.projects.length, 1);
  assert.equal(data.projects[0].id, manual.id);
  assert.equal(data.projects[0].name, "Remote name", vercelRequests.join("\n"));
  assert.equal(data.projects[0].notes, localInput.notes);
  assert.equal(data.projects[0].status, "archived");
  assert.deepEqual(data.projects[0].tags, ["personal"]);
  assert.equal(data.projects[0].rootDirectory, "apps/example");
  assert.equal(data.projects[0].domains[0].verified, true);
  assert.equal(data.domain.expiresAt, "2027-02-01T00:00:00.000Z");
  assert.equal(data.domain.autoRenew, true);
  assert.equal(data.domain.notes, "Renewal note");
  assert.equal(data.domain.renewalCost, "Fixture cost");
  assert.equal(data.sync.scanned, 2);
  assert.equal(data.sync.imported, 1);
  assert.equal(vercelRequests.filter((path) => path.startsWith("/v10/projects")).length, 2);
});

test("failed domain fetches do not change existing sync or project data", { concurrency: false }, async (t) => {
  t.mock.method(console, "error", () => {});
  const { store, syncVercel } = await setup(t, true);
  const local = await store.createProject(localInput);
  await assert.rejects(syncVercel(), (error: unknown) => {
    assert.equal((error as { status?: number }).status, 502);
    return true;
  });
  assert.deepEqual(await store.getProject(local.id), local);
  assert.deepEqual(await store.getSyncState(), { lastSuccessfulAt: null, imported: 0, scanned: 0 });
});
