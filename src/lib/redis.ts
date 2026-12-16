import "server-only";

import { Redis } from "@upstash/redis";
import { HttpError } from "./http";
import { redisKeyPrefix } from "./config";

let client: Redis | null = null;

export function getRedis(): Redis {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url?.trim() || !token?.trim()) {
    throw new HttpError(
      503,
      "Redis is not configured. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to .env.local.",
    );
  }

  client ??= new Redis({ url: url.trim(), token: token.trim() });
  return client;
}

export const redisKeys = {
  projects: `${redisKeyPrefix}:projects`,
  project: (id: string) => `${redisKeyPrefix}:project:${id}`,
  domain: `${redisKeyPrefix}:domain`,
  sync: `${redisKeyPrefix}:sync`,
};
