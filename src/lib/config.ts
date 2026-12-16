export const apexDomain = (process.env.ORBIT_APEX_DOMAIN || "aamsdn.space")
  .trim()
  .toLowerCase()
  .replace(/\.$/, "");

export const isVercelConfigured = Boolean(process.env.VERCEL_ACCESS_TOKEN?.trim());
export const redisKeyPrefix = process.env.REDIS_KEY_PREFIX?.trim() || "orbit:v1";

export const teamScope = process.env.VERCEL_TEAM_ID?.trim()
  ? { teamId: process.env.VERCEL_TEAM_ID.trim() }
  : {};
