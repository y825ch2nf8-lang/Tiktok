import { z } from "zod";
import { AiUnavailableError } from "@/analysis/run";
import { DOCUMENT_KINDS } from "@/domain/types";
import { readPublicConfig } from "@/server/config";
import { createAnalyzer } from "@/server/openai";
import { fail, isForeignRequest, ok } from "@/server/respond";

export const maxDuration = 300;

/** Die Demo hat keine Anmeldung. Darum: nur mit ALLOW_DEMO_AI=true, kleine Eingaben, wenige Aufrufe. */
const MAX_PER_HOUR = 20;
const recent: number[] = [];

const bodySchema = z.object({
  hourlyRate: z.number().positive().max(10_000).nullable(),
  documents: z
    .array(z.object({ id: z.string().max(100), kind: z.enum(DOCUMENT_KINDS), fileName: z.string().max(300), text: z.string().max(60_000) }))
    .min(1)
    .max(20),
});

export async function POST(request: Request) {
  const analyzer = readPublicConfig().demoAiAvailable ? createAnalyzer() : null;
  if (!analyzer) return fail(404, "Die KI ist in der Demo nicht eingeschaltet.");
  if (isForeignRequest(request)) return fail(403, "Diese Anfrage kam nicht aus der App.");
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "Die Dokumente sind für die Demo zu umfangreich.");
  const now = Date.now();
  while (recent[0] !== undefined && recent[0] < now - 3_600_000) recent.shift();
  if (recent.length >= MAX_PER_HOUR) return fail(429, "Die KI-Prüfungen der Demo sind für diese Stunde aufgebraucht.");
  recent.push(now);
  try {
    return ok(await analyzer.analyze(body.data));
  } catch (error) {
    if (!(error instanceof AiUnavailableError)) console.error("KI-Prüfung der Demo fehlgeschlagen", error);
    return fail(502, error instanceof AiUnavailableError ? error.message : "Die KI-Prüfung ist fehlgeschlagen.");
  }
}
