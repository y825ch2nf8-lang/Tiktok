import { beforeAll, describe, expect, it } from "vitest";
import { admin, anonymous, createCompany, createProject, createUser, documentRow, findingRow, join, ok, sql, type TestUser } from "./umgebung";

const TABLES = [
  "profiles", "companies", "company_members", "company_invitations", "projects", "documents",
  "analysis_runs", "findings", "tasks", "project_events", "activities",
];

let anna: TestUser;
let fremd: TestUser;
let annaCompany: string;
let fremdCompany: string;
let project: string;
let document: string;
let finding: string;

beforeAll(async () => {
  [anna, fremd] = await Promise.all([createUser("Anna"), createUser("Fremd")]);
  annaCompany = await createCompany(anna, "Anna Bau GmbH");
  fremdCompany = await createCompany(fremd, "Fremd AG");
  project = await createProject(anna, annaCompany, "Geheimprojekt");
  document = (await ok<{ id: string }>(anna.client.from("documents").insert(documentRow(annaCompany, project)).select("id").single())).id;
  const run = await ok<string>(anna.client.rpc("start_analysis_run", { target_project: project, run_engine: "rules" }));
  await ok(anna.client.rpc("store_analysis_result", {
    target_run: run, final_engine: "rules", final_model: null, documents: 1, result_notes: [], result_findings: [findingRow(document, "a")],
  }));
  finding = (await ok<Array<{ id: string }>>(anna.client.from("findings").select("id")))[0]?.id ?? "";
  await ok(anna.client.from("tasks").insert({ company_id: annaCompany, project_id: project, title: "Aufgabe" }).select());
  await ok(anna.client.from("project_events").insert({ company_id: annaCompany, kind: "deadline", title: "Abnahme", event_date: "2026-12-30" }).select());
});

describe("Regeln", () => {
  it("sind auf jeder Tabelle eingeschaltet", async () => {
    const open = await sql()`
      select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`;
    expect(open.map((row) => row.relname)).toEqual([]);
    const tables = await sql()`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`;
    expect(tables.map((row) => row.relname as string).sort()).toEqual([...TABLES].sort());
  });

  it("lassen erhöhte Funktionen nur mit festem Suchpfad zu", async () => {
    const unsafe = await sql()`
      select proname from pg_proc
      where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosecdef
        and not coalesce(proconfig::text like '%search_path=%', false)`;
    expect(unsafe.map((row) => row.proname)).toEqual([]);
  });
});

describe("Ohne Anmeldung", () => {
  it.each(TABLES)("ist %s nicht lesbar", async (table) => {
    const { data, error } = await anonymous().from(table).select("*").limit(1);
    expect(data ?? []).toEqual([]);
    expect(error?.code).toBe("42501");
  });

  it("lassen sich keine Funktionen aufrufen", async () => {
    const client = anonymous();
    for (const [name, args] of [
      ["create_company", { company_name: "Angriff" }],
      ["preview_invitation", { token: "abc" }],
      ["start_analysis_run", { target_project: project, run_engine: "rules" }],
      ["delete_my_account", {}],
    ] as const) {
      expect((await client.rpc(name, args)).error, name).not.toBeNull();
    }
  });
});

describe("Fremdes Unternehmen", () => {
  it("sieht in keiner Tabelle fremde Zeilen", async () => {
    for (const table of ["projects", "documents", "analysis_runs", "findings", "tasks", "project_events", "activities", "company_members"]) {
      const rows = await ok<unknown[]>(fremd.client.from(table).select("*").eq("company_id", annaCompany));
      expect(rows, table).toEqual([]);
    }
    expect(await ok(fremd.client.from("companies").select("id").eq("id", annaCompany))).toEqual([]);
    expect(await ok(fremd.client.from("profiles").select("id").eq("id", anna.id))).toEqual([]);
  });

  it("kann nichts in ein fremdes Unternehmen schreiben", async () => {
    const attempts = [
      fremd.client.from("projects").insert({ company_id: annaCompany, name: "X", customer_name: "Y" }),
      fremd.client.from("documents").insert(documentRow(annaCompany, project)),
      fremd.client.from("tasks").insert({ company_id: annaCompany, project_id: project, title: "X" }),
      fremd.client.from("project_events").insert({ company_id: annaCompany, kind: "deadline", title: "X", event_date: "2026-01-01" }),
    ];
    for (const { error } of await Promise.all(attempts)) expect(error?.code).toBe("42501");
  });

  it("kann fremde Zeilen weder ändern noch löschen", async () => {
    expect(await ok(fremd.client.from("projects").update({ name: "gekapert" }).eq("id", project).select())).toEqual([]);
    expect(await ok(fremd.client.from("findings").update({ status: "rejected" }).eq("id", finding).select())).toEqual([]);
    expect(await ok(fremd.client.from("documents").delete().eq("id", document).select("id"))).toEqual([]);
    expect(await ok(fremd.client.from("projects").delete().eq("id", project).select("id"))).toEqual([]);
    expect(await ok(fremd.client.from("companies").delete().eq("id", annaCompany).select("id"))).toEqual([]);
    expect(await ok(anna.client.from("projects").select("name").eq("id", project))).toEqual([{ name: "Geheimprojekt" }]);
  });

  it("kann keine Prüfung auf fremden Projekten starten oder beenden", async () => {
    expect((await fremd.client.rpc("start_analysis_run", { target_project: project, run_engine: "rules" })).error?.message).toBe("not_found");
    const run = await ok<string>(anna.client.rpc("start_analysis_run", { target_project: project, run_engine: "rules" }));
    const stolen = await fremd.client.rpc("store_analysis_result", {
      target_run: run, final_engine: "rules", final_model: null, documents: 0, result_notes: [], result_findings: [],
    });
    expect(stolen.error?.message).toBe("not_found");
    await ok(fremd.client.rpc("fail_analysis_run", { target_run: run }));
    expect((await ok<{ status: string }>(anna.client.from("analysis_runs").select("status").eq("id", run).single())).status).toBe("running");
    await ok(anna.client.rpc("fail_analysis_run", { target_run: run }));
  });

  it("kann keine Dokumente eines Unternehmens an das Projekt eines anderen hängen", async () => {
    // fremd ist Mitglied in fremdCompany, das Projekt gehört aber zu annaCompany.
    const { error } = await fremd.client.from("documents").insert(documentRow(fremdCompany, project));
    expect(error?.code).toBe("23503");
    const task = await fremd.client.from("tasks").insert({ company_id: fremdCompany, project_id: project, title: "X" });
    expect(task.error?.code).toBe("23503");
  });
});

describe("Hinweise", () => {
  it("lassen sich nicht von Hand anlegen, löschen oder umschreiben", async () => {
    const run = (await ok<Array<{ id: string }>>(anna.client.from("analysis_runs").select("id")))[0]?.id;
    const insert = await anna.client.from("findings").insert({ ...findingRow(document, "z"), company_id: annaCompany, project_id: project, run_id: run });
    expect(insert.error?.code).toBe("42501");
    for (const change of [{ amount: 999_999 }, { title: "neu" }, { decided_by: fremd.id }, { confidence: 100 }]) {
      expect((await anna.client.from("findings").update(change).eq("id", finding)).error?.code).toBe("42501");
    }
    expect((await anna.client.from("findings").delete().eq("id", finding)).error?.code).toBe("42501");
  });

  it("halten fest, wer wann entschieden hat, und lassen sich zurücknehmen", async () => {
    await ok(anna.client.from("findings").update({ status: "confirmed", confirmed_amount: 150, decision_note: "abgestimmt" }).eq("id", finding).select());
    const decided = await ok<Record<string, unknown>>(anna.client.from("findings").select("*").eq("id", finding).single());
    expect(decided).toMatchObject({ status: "confirmed", confirmed_amount: 150, decided_by: anna.id });
    expect(decided.decided_at).toBeTruthy();
    await ok(anna.client.from("findings").update({ status: "open" }).eq("id", finding).select());
    expect(await ok(anna.client.from("findings").select("*").eq("id", finding).single())).toMatchObject({
      status: "open", confirmed_amount: null, decided_by: null, decided_at: null, decision_note: "",
    });
  });

  it("bleiben nach einer Entscheidung bei der nächsten Prüfung erhalten", async () => {
    await ok(anna.client.from("findings").update({ status: "rejected" }).eq("id", finding).select());
    const run = await ok<string>(anna.client.rpc("start_analysis_run", { target_project: project, run_engine: "rules" }));
    const inserted = await ok<number>(anna.client.rpc("store_analysis_result", {
      target_run: run, final_engine: "rules", final_model: null, documents: 1, result_notes: ["ok"],
      result_findings: [findingRow(document, "a"), findingRow(document, "b"), findingRow(document, "b")],
    }));
    expect(inserted).toBe(1);
    const rows = await ok<Array<{ fingerprint: string; status: string }>>(
      anna.client.from("findings").select("fingerprint, status").eq("project_id", project).order("fingerprint"),
    );
    expect(rows).toEqual([{ fingerprint: "a", status: "rejected" }, { fingerprint: "b", status: "open" }]);
  });

  it("verschwinden mit dem Dokument nur, solange sie offen sind", async () => {
    await ok(anna.client.from("documents").delete().eq("id", document).select("id"));
    const rows = await ok<Array<{ fingerprint: string }>>(anna.client.from("findings").select("fingerprint").eq("project_id", project));
    expect(rows).toEqual([{ fingerprint: "a" }]);
  });
});

describe("Prüfungen", () => {
  it("laufen pro Projekt nicht doppelt", async () => {
    const other = await createProject(anna, annaCompany);
    const args = { target_project: other, run_engine: "rules" };
    const results = await Promise.all([anna.client.rpc("start_analysis_run", args), anna.client.rpc("start_analysis_run", args)]);
    expect(results.filter((result) => result.error === null)).toHaveLength(1);
    expect(results.find((result) => result.error)?.error?.message).toBe("run_in_progress");
  });

  it("ersetzen frühere KI-Hinweise nur, wenn die KI wieder mitgeprüft hat", async () => {
    const other = await createProject(anna, annaCompany);
    const paper = (await ok<{ id: string }>(anna.client.from("documents").insert(documentRow(annaCompany, other)).select("id").single())).id;
    const store = async (engine: "openai" | "rules", findings: object[]) => {
      const run = await ok<string>(anna.client.rpc("start_analysis_run", { target_project: other, run_engine: engine }));
      await ok(anna.client.rpc("store_analysis_result", {
        target_run: run, final_engine: engine, final_model: null, documents: 1, result_notes: [], result_findings: findings,
      }));
      const rows = await ok<Array<{ fingerprint: string }>>(anna.client.from("findings").select("fingerprint").eq("project_id", other).order("fingerprint"));
      return rows.map((row) => row.fingerprint);
    };
    expect(await store("openai", [findingRow(paper, "ki-1", { engine: "openai" }), findingRow(paper, "regel-1")])).toEqual(["ki-1", "regel-1"]);
    expect(await store("rules", [findingRow(paper, "regel-2")])).toEqual(["ki-1", "regel-2"]);
    expect(await store("openai", [findingRow(paper, "ki-2", { engine: "openai" })])).toEqual(["ki-2"]);
  });

  it("sind mit KI auf 30 pro Stunde begrenzt, und Löschen setzt den Zähler nicht zurück", async () => {
    const eva = await createUser("Eva");
    const first = await createCompany(eva, "Erste GmbH");
    const start = (project: string, engine: string) => eva.client.rpc("start_analysis_run", { target_project: project, run_engine: engine });
    await sql()`insert into private.ai_usage (company_id, user_id) select ${first}, ${eva.id} from generate_series(1, 29)`;
    expect((await start(await createProject(eva, first), "openai")).error).toBeNull();
    await ok(eva.client.from("companies").delete().eq("id", first).select("id"));

    const second = await createProject(eva, await createCompany(eva, "Zweite GmbH"));
    expect((await start(second, "openai")).error?.message).toBe("rate_limited");
    expect((await start(second, "rules")).error).toBeNull();

    // Wer dazugehört, aber selbst nichts verbraucht hat, stößt an das Limit des Unternehmens.
    await sql()`insert into private.ai_usage (company_id, user_id) select ${annaCompany}, ${eva.id} from generate_series(1, 30)`;
    expect((await anna.client.rpc("start_analysis_run", { target_project: await createProject(anna, annaCompany), run_engine: "openai" })).error?.message).toBe("rate_limited");
  });

  it("verraten niemandem den Zähler", async () => {
    expect((await anna.client.schema("private").from("ai_usage").select("*")).error).not.toBeNull();
  });
});

describe("Aufräumen", () => {
  it("löscht ein Unternehmen mit allem, was dazugehört", async () => {
    const helfer = await createUser("Helfer");
    const company = await createCompany(anna, "Kurzlebig GmbH");
    await join(anna, company, helfer, "member");
    const temp = await createProject(helfer, company);
    await ok(helfer.client.from("documents").insert(documentRow(company, temp)).select("id"));
    expect(await ok(helfer.client.from("companies").delete().eq("id", company).select("id"))).toEqual([]);
    expect(await ok(anna.client.from("companies").delete().eq("id", company).select("id"))).toHaveLength(1);
    for (const table of ["projects", "documents", "activities", "company_members"]) {
      expect(await sql()`select 1 from public.${sql()(table)} where company_id = ${company}`, table).toHaveLength(0);
    }
  });

  it("löscht ein Konto erst, wenn es zu keinem Unternehmen mehr gehört", async () => {
    const gast = await createUser("Gast");
    const company = await createCompany(gast, "Gast GmbH");
    expect((await gast.client.rpc("delete_my_account")).error?.message).toBe("still_member");
    await ok(gast.client.from("companies").delete().eq("id", company).select("id"));
    expect((await gast.client.rpc("delete_my_account")).error).toBeNull();
    expect((await admin().auth.admin.getUserById(gast.id)).data.user).toBeNull();
  });
});
