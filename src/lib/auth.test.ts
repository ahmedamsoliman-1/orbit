import assert from "node:assert/strict";
import { test } from "node:test";
import { createRedisFixture } from "./test-redis";

// Configured before the server modules read the environment.
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "orbit-test";
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test-api-key";
process.env.ORBIT_OWNER_EMAILS = "owner@aamsdn.space";

test("visitors can read the registry but only the owner may change it", { concurrency: false }, async (t) => {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.orbit.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-redis-token";
  const redis = createRedisFixture();
  const fetchMock = t.mock.method(globalThis, "fetch", (url: RequestInfo | URL, options?: RequestInit) => {
    // Firebase's JWKS endpoint must never be reached: every request here is Redis.
    assert.equal(new URL(String(url)).hostname, "redis.orbit.test");
    return Promise.resolve(redis.handle(new URL(String(url)).pathname, String(options?.body)));
  });

  const projects = await import("../app/api/projects/route");
  const single = await import("../app/api/projects/[id]/route");
  const sync = await import("../app/api/sync/route");
  const domain = await import("../app/api/domain/route");
  const health = await import("../app/api/projects/[id]/health/route");
  const session = await import("../app/api/auth/session/route");

  const read = await projects.GET();
  assert.equal(read.status, 200);
  const registry = await read.json();
  assert.deepEqual(registry.auth, { signInAvailable: true, ownerConfigured: true });

  const anonymous = { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" };
  assert.equal((await projects.POST(new Request("http://orbit.test/api/projects", anonymous))).status, 401);
  assert.equal((await single.PATCH(new Request("http://orbit.test/api/projects/x", { ...anonymous, method: "PATCH" }),
    { params: Promise.resolve({ id: "not-a-uuid" }) })).status, 401);
  assert.equal((await single.DELETE(new Request("http://orbit.test/api/projects/x", { method: "DELETE" }),
    { params: Promise.resolve({ id: "not-a-uuid" }) })).status, 401);
  assert.equal((await sync.POST(new Request("http://orbit.test/api/sync", { method: "POST" }))).status, 401);
  assert.equal((await domain.PATCH(new Request("http://orbit.test/api/domain", { ...anonymous, method: "PATCH" }))).status, 401);
  assert.equal((await health.POST(new Request("http://orbit.test/api/projects/x/health", { method: "POST" }),
    { params: Promise.resolve({ id: "not-a-uuid" }) })).status, 401);
  assert.equal((await session.GET(new Request("http://orbit.test/api/auth/session"))).status, 401);

  // A garbage bearer token is rejected before Redis is ever touched.
  const forged = new Request("http://orbit.test/api/sync", { method: "POST", headers: { Authorization: "Bearer not.a.jwt" } });
  assert.equal((await sync.POST(forged)).status, 401);
  assert.equal((await session.GET(new Request("http://orbit.test/api/auth/session", { headers: { Authorization: "Bearer nope" } }))).status, 401);
  assert.ok(fetchMock.mock.calls.length > 0);
});
