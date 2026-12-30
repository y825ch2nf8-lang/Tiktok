import { z } from "zod";
import { createAnalyzer } from "@/server/openai";
import { analyzeProject } from "@/server/project-analysis";
import { fail, failWith, isForeignRequest, ok } from "@/server/respond";
import { createUserClient, getUserId } from "@/server/supabase";

/** Lange Dokumente brauchen bei der KI bis zu zwei Minuten. */
export const maxDuration = 300;

const bodySchema = z.object({ projectId: z.uuid() });

export async function POST(request: Request) {
  if (isForeignRequest(request)) return fail(403, "Diese Anfrage kam nicht aus der App.");
  const client = await createUserClient();
  if (!client) return fail(503, "Supabase ist auf diesem Server nicht eingerichtet.");
  if (!(await getUserId())) return fail(401, "Ihre Sitzung ist abgelaufen. Bitte melden Sie sich neu an.");
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "Die Anfrage war unvollständig. Bitte laden Sie die Seite neu.");
  try {
    return ok(await analyzeProject(client, body.data.projectId, createAnalyzer()));
  } catch (cause) {
    return failWith(cause);
  }
}
