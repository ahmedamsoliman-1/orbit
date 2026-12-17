import assert from "node:assert/strict";
import { test } from "node:test";
import { allowlistConfigured, isOwner, parseAllowlist } from "./authz";

test("owner allowlists accept emails and UIDs and ignore blanks", () => {
  const list = parseAllowlist(" Owner@Aamsdn.space , , second@aamsdn.space ", " PRJ_UID ");
  assert.deepEqual([...list.emails], ["owner@aamsdn.space", "second@aamsdn.space"]);
  assert.deepEqual([...list.uids], ["prj_uid"]);
  assert.equal(allowlistConfigured(list), true);
  assert.equal(allowlistConfigured(parseAllowlist(undefined, undefined)), false);
});

test("only verified emails and listed UIDs may change Orbit", () => {
  const list = parseAllowlist("owner@aamsdn.space", "uid-1");
  assert.equal(isOwner({ uid: "uid-9", email: "owner@aamsdn.space", emailVerified: true }, list), true);
  assert.equal(isOwner({ uid: "uid-9", email: "OWNER@AAMSDN.SPACE", emailVerified: true }, list), true);
  assert.equal(isOwner({ uid: "uid-1", email: null, emailVerified: false }, list), true);
  assert.equal(isOwner({ uid: "uid-9", email: "owner@aamsdn.space", emailVerified: false }, list), false);
  assert.equal(isOwner({ uid: "uid-9", email: "guest@aamsdn.space", emailVerified: true }, list), false);
  assert.equal(isOwner({ uid: "uid-9", email: null, emailVerified: false }, list), false);
  assert.equal(isOwner({ uid: "uid-9", email: "owner@aamsdn.space", emailVerified: true }, parseAllowlist(undefined, undefined)), false);
});
