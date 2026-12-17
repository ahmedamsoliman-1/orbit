import { NextResponse } from "next/server";
import { verifyIdentity } from "@/lib/auth";
import { apiError } from "@/lib/http";

export const runtime = "nodejs";

/** Reports who the bearer token belongs to and whether it may change Orbit. */
export async function GET(request: Request) {
  try {
    const identity = await verifyIdentity(request);
    return NextResponse.json(identity);
  } catch (error) {
    return apiError(error);
  }
}
