import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { getApexDomain, getRegistryData, saveApexDomain } from "@/lib/store";
import { domainSettingsSchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  try {
    await requireOwner(request);
    const settings = domainSettingsSchema.parse(await request.json());
    await saveApexDomain({ ...await getApexDomain(), ...settings });
    return NextResponse.json(await getRegistryData());
  } catch (error) {
    return apiError(error);
  }
}
