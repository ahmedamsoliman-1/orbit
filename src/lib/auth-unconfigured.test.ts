import assert from "node:assert/strict";
import { test } from "node:test";

// This file runs in its own process, so the environment can stay unconfigured.
delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
delete process.env.ORBIT_OWNER_EMAILS;
process.env.UPSTASH_REDIS_REST_URL = "https://redis.orbit.test";
process.env.UPSTASH_REDIS_REST_TOKEN = "test-redis-token";

test("an unconfigured deployment refuses writes instead of allowing them", { concurrency: false }, async (t) => {
  const { createRedisFixture } = await import("./test-redis");
  const redis = createRedisFixture();
  t.mock.method(globalThis, "fetch", (url: RequestInfo | URL, options?: RequestInit) =>
    Promise.resolve(redis.handle(new URL(String(url)).pathname, String(options?.body))));

  const projects = await import("../app/api/projects/route");
  const read = await projects.GET();
  assert.equal(read.status, 200);
  assert.deepEqual((await read.json()).auth, { signInAvailable: false, ownerConfigured: false });

  const response = await projects.POST(new Request("http://orbit.test/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer whatever" },
    body: "{}",
  }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /not configured/i);
});
