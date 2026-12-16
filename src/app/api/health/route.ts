import { NextResponse } from "next/server";
import { isVercelConfigured } from "@/lib/config";
import { getRedis } from "@/lib/redis";

export async function GET() {
  const gaps = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"].filter((key) => !process.env[key]);
  let redis = gaps.length ? "not_configured" : "up";
  if (!gaps.length) {
    try {
      await getRedis().ping();
    } catch {
      redis = "down";
    }
  }
  return NextResponse.json(
    { ok: !gaps.length && redis === "up", redis, vercelSync: isVercelConfigured, gaps },
    { status: gaps.length || redis === "down" ? 503 : 200 },
  );
}
