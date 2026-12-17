import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { syncVercel } from "@/lib/vercel";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    await requireOwner(request);
    return NextResponse.json(await syncVercel());
  } catch (error) {
    return apiError(error);
  }
}
