import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { apexDomain } from "@/lib/config";
import { belongsToApex, normalizeHostname } from "@/lib/domain";
import { apiError, HttpError } from "@/lib/http";
import { getProject, getRegistryData, hostnameForProject, recordHealth } from "@/lib/store";
import { idSchema } from "@/lib/validation";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireOwner(request);
    const id = idSchema.parse((await context.params).id);
    const project = await getProject(id);
    if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    const hostname = hostnameForProject(project);
    if (!hostname || !belongsToApex(hostname, apexDomain)) {
      throw new HttpError(400, "Only hostnames in the configured apex domain can be checked.");
    }
    await recordHealth(id, await check(hostname));
    return NextResponse.json(await getRegistryData());
  } catch (error) {
    return apiError(error);
  }
}

async function check(hostname: string) {
  normalizeHostname(hostname);
  const started = performance.now();
  const common = {
    cache: "no-store" as const,
    redirect: "manual" as const,
    signal: AbortSignal.timeout(7_000),
  };
  try {
    let response = await fetch(`https://${hostname}`, { ...common, method: "HEAD" });
    if (response.status === 405) {
      response = await fetch(`https://${hostname}`, {
        ...common, method: "GET", headers: { Range: "bytes=0-0" },
      });
    }
    return {
      reachable: response.status < 500,
      httpStatus: response.status,
      latencyMs: Math.round(performance.now() - started),
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return {
      reachable: false, httpStatus: null,
      latencyMs: Math.round(performance.now() - started), checkedAt: new Date().toISOString(),
    };
  }
}
