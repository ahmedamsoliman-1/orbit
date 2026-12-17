import assert from "node:assert/strict";
import { test } from "node:test";
import {
  belongsToApex, domainKind, normalizeHostname, normalizeProjectDomains,
  primaryDomain, renewalUrgency, sortProjectDomains,
} from "./domain";
import type { ProjectDomain } from "./types";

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
    { name: "app.aamsdn.space", verified: null, redirect: null, kind: "custom" },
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

test("Vercel-assigned hostnames are recognised and kept after custom ones", () => {
  assert.equal(domainKind("orbit-eight-tau.vercel.app"), "vercel");
  assert.equal(domainKind("ATHAR-TEN-XI.vercel.app."), "vercel");
  assert.equal(domainKind("athar.aamsdn.space"), "custom");
  assert.equal(domainKind("aamsdn.space"), "custom");

  const domains: ProjectDomain[] = [
    { name: "trail-pulse-xi.vercel.app", verified: true, redirect: null, kind: "vercel" },
    { name: "trail.aamsdn.space", verified: true, redirect: null, kind: "custom" },
    { name: "pulse.aamsdn.space", verified: false, redirect: null, kind: "custom" },
  ];
  assert.deepEqual(sortProjectDomains(domains).map((domain) => domain.name), [
    "pulse.aamsdn.space", "trail.aamsdn.space", "trail-pulse-xi.vercel.app",
  ]);
  assert.equal(primaryDomain(domains, "aamsdn.space")?.name, "trail.aamsdn.space");
  assert.equal(primaryDomain([domains[0]], "aamsdn.space")?.name, "trail-pulse-xi.vercel.app");
  assert.equal(primaryDomain([], "aamsdn.space"), undefined);
});
