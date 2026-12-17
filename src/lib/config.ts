import { allowlistConfigured, parseAllowlist } from "./authz";

export const apexDomain = (process.env.ORBIT_APEX_DOMAIN || "aamsdn.space")  .trim()
  .toLowerCase()
  .replace(/\.$/, "");

export const isVercelConfigured = Boolean(process.env.VERCEL_ACCESS_TOKEN?.trim());
export const redisKeyPrefix = process.env.REDIS_KEY_PREFIX?.trim() || "orbit:v1";

export const teamScope = process.env.VERCEL_TEAM_ID?.trim()
  ? { teamId: process.env.VERCEL_TEAM_ID.trim() }
  : {};

/** Firebase web-client identifiers. These are public by design; see README. */
export const firebaseProjectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim();

/** Who may change Orbit: comma-separated Google account emails or Firebase UIDs. */
export const owners = parseAllowlist(process.env.ORBIT_OWNER_EMAILS, process.env.ORBIT_OWNER_UIDS);
export const ownerAccessConfigured = allowlistConfigured(owners);
