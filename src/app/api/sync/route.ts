import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { syncVercel } from "@/lib/vercel";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST() {
  try {
    return NextResponse.json(await syncVercel());
  } catch (error) {
    return apiError(error);
  }
}
