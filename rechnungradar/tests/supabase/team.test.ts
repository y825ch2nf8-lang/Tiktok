import { beforeAll, describe, expect, it } from "vitest";
import { createCompany, createProject, createUser, join, ok, sql, type TestUser } from "./umgebung";

let inhaber: TestUser;
let verwaltung: TestUser;
let mitarbeit: TestUser;
let gast: TestUser;
let company: string;

beforeAll(async () => {
  [inhaber, verwaltung, mitarbeit, gast] = await Promise.all(["Ina", "Vera", "Mio", "Gerd"].map(createUser)) as [TestUser, TestUser, TestUser, TestUser];
  company = await createCompany(inhaber, "Team GmbH");
  await join(inhaber, company, verwaltung, "admin");
  await join(inhaber, company, mitarbeit, "member");
});

const setRole = (actor: TestUser, target: TestUser, role: string) =>
  actor.client.from("company_members").update({ role }).eq("company_id", company).eq("user_id", target.id).select("role");
const remove = (actor: TestUser, target: TestUser) =>
  actor.client.from("company_members").delete().eq("company_id", company).eq("user_id", target.id).select("user_id");

describe("Rollen", () => {
  it("zeigen allen im Team die Namen", async () => {
    const rows = await ok<Array<{ profile: { full_name: string } }>>(
      mitarbeit.client.from("company_members").select("role, profile:profiles(full_name)").eq("company_id", company),
    );
    expect(rows.map((row) => row.profile.full_name).sort()).toEqual(["Ina", "Mio", "Vera"]);
  });

  it("erlauben Mitarbeitenden keine Verwaltung", async () => {
    expect((await setRole(mitarbeit, mitarbeit, "owner")).data).toEqual([]);
    expect((await remove(mitarbeit, verwaltung)).data).toEqual([]);
    expect((await mitarbeit.client.rpc("create_invitation", { target_company: company, invite_role: "admin" })).error?.message).toBe("forbidden");
    expect((await mitarbeit.client.from("companies").update({ name: "Neu" }).eq("id", company).select()).data).toEqual([]);
  });

  it("verhindern, dass die Verwaltung sich zum Inhaber macht oder ihn entfernt", async () => {
    expect((await setRole(verwaltung, verwaltung, "owner")).error?.message).toBe("owner_only");
    expect((await setRole(verwaltung, mitarbeit, "owner")).error?.message).toBe("owner_only");
    expect((await setRole(verwaltung, inhaber, "member")).error?.message).toBe("owner_only");
    expect((await remove(verwaltung, inhaber)).error?.message).toBe("owner_only");
  });

  it("lassen immer mindestens einen Inhaber übrig", async () => {
    expect((await remove(inhaber, inhaber)).error?.message).toBe("last_owner");
    expect((await setRole(inhaber, inhaber, "member")).error?.message).toBe("last_owner");
    expect((await setRole(inhaber, verwaltung, "owner")).error).toBeNull();
    expect((await setRole(inhaber, verwaltung, "admin")).error).toBeNull();
  });

  it("schützen fremde Projekte vor dem Löschen durch Mitarbeitende", async () => {
    const chefProjekt = await createProject(inhaber, company, "Chefprojekt");
    const eigenes = await createProject(mitarbeit, company, "Eigenes");
    const loeschen = (user: TestUser, id: string) => ok(user.client.from("projects").delete().eq("id", id).select("id"));
    expect(await loeschen(mitarbeit, chefProjekt)).toEqual([]);
    expect(await loeschen(mitarbeit, eigenes)).toHaveLength(1);
    expect(await loeschen(verwaltung, chefProjekt)).toHaveLength(1);
  });

  it("entziehen beim Austritt sofort jeden Zugriff und lösen Zuweisungen", async () => {
    const project = await createProject(inhaber, company, "Austritt");
    const kurz = await createUser("Kurz");
    await join(inhaber, company, kurz, "member");
    const task = await ok<{ id: string }>(
      inhaber.client.from("tasks").insert({ company_id: company, project_id: project, title: "T", assignee_id: kurz.id }).select("id").single(),
    );
    expect(await ok(remove(kurz, kurz))).toHaveLength(1);
    expect(await ok(kurz.client.from("projects").select("id"))).toEqual([]);
    expect(await ok(inhaber.client.from("tasks").select("assignee_id").eq("id", task.id).single())).toEqual({ assignee_id: null });
  });

  it("lassen Aufgaben nur Mitgliedern zuweisen", async () => {
    const project = await createProject(inhaber, company, "Zuweisung");
    const { error } = await inhaber.client.from("tasks").insert({ company_id: company, project_id: project, title: "T", assignee_id: gast.id });
    expect(error?.code).toBe("23503");
  });
});

describe("Einladungen", () => {
  const invite = (extra: Record<string, unknown> = {}) =>
    ok<string>(inhaber.client.rpc("create_invitation", { target_company: company, invite_role: "member", ...extra }));

  it("speichern nur den Prüfwert, und der ist nicht abrufbar", async () => {
    const token = await invite();
    expect(token).toMatch(/^[0-9a-f]{48}$/);
    expect((await inhaber.client.from("company_invitations").select("token_hash")).error?.code).toBe("42501");
    const stored = await sql()`select row_to_json(i)::text as row from public.company_invitations i where company_id = ${company}`;
    expect(stored.length).toBeGreaterThan(0);
    expect(JSON.stringify(stored)).not.toContain(token);
    expect((await mitarbeit.client.from("company_invitations").select("id").eq("company_id", company)).data).toEqual([]);
  });

  it("gelten genau einmal", async () => {
    const token = await invite();
    const [preview] = await ok<Array<{ company_name: string; role: string }>>(gast.client.rpc("preview_invitation", { token }));
    expect(preview).toEqual({ company_name: "Team GmbH", role: "member" });
    expect(await ok(gast.client.rpc("accept_invitation", { token }))).toBe(company);
    const zweiter = await createUser("Zweiter");
    expect((await zweiter.client.rpc("accept_invitation", { token })).error?.message).toBe("invitation_invalid");
    expect(await ok(zweiter.client.rpc("preview_invitation", { token }))).toEqual([]);
  });

  it("gelten nur für die eingeladene Adresse", async () => {
    const richtig = await createUser("Richtig");
    const falsch = await createUser("Falsch");
    const token = await invite({ invite_email: ` ${richtig.email.toUpperCase()} ` });
    expect((await falsch.client.rpc("accept_invitation", { token })).error?.message).toBe("invitation_other_email");
    expect(await ok(richtig.client.rpc("accept_invitation", { token }))).toBe(company);
  });

  it("laufen ab und lassen sich widerrufen", async () => {
    const neu = await createUser("Neu");
    const alt = await invite();
    await sql()`update public.company_invitations set expires_at = now() - interval '1 second' where company_id = ${company} and accepted_at is null`;
    expect((await neu.client.rpc("accept_invitation", { token: alt })).error?.message).toBe("invitation_invalid");
    const frisch = await invite();
    await ok(inhaber.client.from("company_invitations").delete().eq("company_id", company).is("accepted_at", null).select("id"));
    expect((await neu.client.rpc("accept_invitation", { token: frisch })).error?.message).toBe("invitation_invalid");
  });
});
