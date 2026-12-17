import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { createProject, getRegistryData } from "@/lib/store";
import { projectInputSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json(await getRegistryData());
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireOwner(request);
    const input = projectInputSchema.parse(await request.json());
    await createProject(input);
    return NextResponse.json(await getRegistryData(), { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
