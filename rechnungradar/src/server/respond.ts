import "server-only";
import { NextResponse } from "next/server";
import type { DataErrorKind } from "@/data/repository";
import { toDataError } from "@/data/supabase/errors";

const STATUS: Record<DataErrorKind, number> = { offline: 503, signed_out: 401, forbidden: 403, not_found: 404, invalid: 400, unknown: 500 };
const headers = { "Cache-Control": "no-store" };

export const ok = (body: unknown) => NextResponse.json(body, { headers });
export const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers });

export function failWith(cause: unknown) {
  const error = toDataError(cause);
  return fail(STATUS[error.kind], error.message);
}

/** Zusätzlicher Schutz zu SameSite-Cookies: Fremde Webseiten dürfen keine Prüfung auslösen. */
export function isForeignRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}
