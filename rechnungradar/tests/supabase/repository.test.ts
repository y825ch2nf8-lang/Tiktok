import { expect, it } from "vitest";
import type { AiAnalyzer } from "@/analysis/run";
import { SupabaseRepository } from "@/data/supabase/supabase-repository";
import { analyzeProject } from "@/server/project-analysis";
import { repositoryContract } from "../vertrag";
import { createCompany, createProject, createUser, documentRow, ok, sql } from "./umgebung";

repositoryContract("Supabase", async () => {
  const { client } = await createUser("Vertrag");
  // Im Betrieb läuft analyzeProject hinter /api/pruefung, hier direkt mit derselben Nutzersitzung.
  return new SupabaseRepository(client, (projectId) => analyzeProject(client, projectId, null));
});

it("prüft mit Regeln weiter, wenn das Stundenlimit der KI erreicht ist", async () => {
  const user = await createUser("Limit");
  const company = await createCompany(user, "Limit GmbH");
  const project = await createProject(user, company);
  await ok(
    user.client.from("documents").insert([
      documentRow(company, project, { extracted_text: "Pos. 1 Fliesen verlegen 10 m² 50,00 € 500,00 €\nPos. 2 Silikonfugen 12 m 8,00 € 96,00 €\nNettobetrag 596,00 €" }),
      documentRow(company, project, { kind: "invoice", file_name: "rechnung.pdf", extracted_text: "Pos. 1 Fliesen verlegen 10 m² 50,00 € 500,00 €\nNettobetrag 500,00 €" }),
    ]),
  );
  await sql()`insert into private.ai_usage (company_id, user_id) select ${company}, ${user.id} from generate_series(1, 30)`;
  let asked = 0;
  const ai: AiAnalyzer = {
    model: "test",
    analyze: async () => {
      asked += 1;
      return { findings: [], notes: [] };
    },
  };
  const { run, newFindings, notice } = await analyzeProject(user.client, project, ai);
  expect({ asked, newFindings, engine: run.engine }).toEqual({ asked: 0, newFindings: 1, engine: "rules" });
  expect(notice).toBe("Das Limit von 30 KI-Prüfungen pro Stunde ist erreicht. Sie sehen das Ergebnis der eingebauten Regelprüfung.");

  await sql()`delete from private.ai_usage where user_id = ${user.id}`;
  expect(await analyzeProject(user.client, project, ai)).toMatchObject({ notice: null, run: { engine: "openai", model: "test" } });
  expect(asked).toBe(1);
});
