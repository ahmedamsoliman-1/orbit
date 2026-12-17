import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { deleteProject, getRegistryData, updateProject } from "@/lib/store";
import { idSchema, projectInputSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    await requireOwner(request);
    const id = idSchema.parse((await context.params).id);
    const input = projectInputSchema.parse(await request.json());
    const project = await updateProject(id, input);
    if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json(await getRegistryData());
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    await requireOwner(request);
    const id = idSchema.parse((await context.params).id);
    if (!await deleteProject(id)) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json(await getRegistryData());
  } catch (error) {
    return apiError(error);
  }
}
