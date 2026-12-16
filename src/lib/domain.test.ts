import assert from "node:assert/strict";
import { test } from "node:test";
import { belongsToApex, normalizeHostname, normalizeProjectDomains, renewalUrgency } from "./domain";

test("hostname matching respects DNS label boundaries", () => {
  assert.equal(belongsToApex("app.aamsdn.space", "aamsdn.space"), true);
  assert.equal(belongsToApex("aamsdn.space", "aamsdn.space"), true);
  assert.equal(belongsToApex("aamsdn.space.attacker.example", "aamsdn.space"), false);
  assert.equal(belongsToApex("notaamsdn.space", "aamsdn.space"), false);
  assert.equal(belongsToApex("app.aamsdn.space", "aamsdn.space.attacker.example"), false);
});

test("hostnames are normalized, deduplicated, and scoped to the apex", () => {
  assert.equal(normalizeHostname(" App.AAMSDN.space. "), "app.aamsdn.space");
  assert.deepEqual(normalizeProjectDomains(["app.aamsdn.space", "https://app.aamsdn.space/path"], "aamsdn.space"), [
    { name: "app.aamsdn.space", verified: null, redirect: null },
  ]);
  assert.throws(() => normalizeProjectDomains(["aamsdn.space.attacker.example"], "aamsdn.space"));
  assert.throws(() => normalizeProjectDomains([".aamsdn.space"], "aamsdn.space"));
  assert.throws(() => normalizeProjectDomains(["javascript:alert(1)"], "aamsdn.space"));
});

test("renewal urgency includes the configured reminder window", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");
  assert.equal(renewalUrgency("2026-12-03T12:00:00.000Z", 30, now), "expired");
  assert.equal(renewalUrgency("2027-01-15T12:00:00.000Z", 30, now), "attention");
  assert.equal(renewalUrgency("2027-02-15T12:00:00.000Z", 30, now), "scheduled");
  assert.equal(renewalUrgency(null, 30, now), "unknown");
});
