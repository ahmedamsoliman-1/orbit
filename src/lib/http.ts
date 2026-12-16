import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function apiError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message || "Please check the submitted fields." },
      { status: 400 },
    );
  }

  console.error("Orbit API error", error);
  return NextResponse.json(
    { error: "The request could not be completed. Check Redis and Vercel configuration, then try again." },
    { status: 500 },
  );
}
