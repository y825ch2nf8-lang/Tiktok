import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Activity, AnalysisRun, Finding, Id, Invitation, Member, MemberRole, Project, ProjectDocument, ProjectEvent, Task } from "@/domain/types";
import { safeFileName } from "@/extraction/file-check";
import { newId } from "@/lib/id";
import { MESSAGES } from "../messages";
import {
  DataError,
  type AnalysisOutcome,
  type DocumentChange,
  type DocumentInput,
  type EventInput,
  type FindingDecision,
  type InvitationPreview,
  type ProjectInput,
  type Repository,
  type Session,
  type TaskInput,
} from "../repository";
import { OFFLINE_MESSAGE, toDataError } from "./errors";
import * as rows from "./rows";

const BUCKET = "documents";
const PAGE = 1000;

type Response<T> = { data: T | null; error: unknown };

/** Startet die Prüfung auf dem Server. Austauschbar, damit Tests ohne laufende App auskommen. */
export type AnalysisStarter = (projectId: Id) => Promise<AnalysisOutcome>;

async function startOverApi(projectId: Id): Promise<AnalysisOutcome> {
  let response: globalThis.Response;
  try {
    response = await fetch("/api/pruefung", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId }),
    });
  } catch {
    throw new DataError(OFFLINE_MESSAGE, "offline");
  }
  const body = (await response.json().catch(() => null)) as AnalysisOutcome | { error?: string } | null;
  if (response.ok && body && "run" in body) return body;
  const message = body && "error" in body ? body.error : null;
  throw new DataError(message ?? "Die Prüfung konnte nicht gestartet werden. Bitte versuchen Sie es erneut.", response.status === 401 ? "signed_out" : "unknown");
}

export class SupabaseRepository implements Repository {
  readonly mode = "cloud" as const;
  private readonly client: SupabaseClient;

  constructor(
    source: { url: string; publishableKey: string } | SupabaseClient,
    private readonly startAnalysis: AnalysisStarter = startOverApi,
  ) {
    this.client = "publishableKey" in source ? createBrowserClient(source.url, source.publishableKey) : source;
  }

  // --- Hilfen ---------------------------------------------------------------

  private async run<T>(request: PromiseLike<Response<T>>): Promise<T> {
    let result: Response<T>;
    try {
      result = await request;
    } catch (cause) {
      throw toDataError(cause);
    }
    if (result.error) throw toDataError(result.error);
    return result.data as T;
  }

  /** Verbotene Änderungen melden keinen Fehler, sie treffen einfach keine Zeile. Das fällt hier auf. */
  private async change(request: PromiseLike<Response<unknown[]>>): Promise<void> {
    const changed = await this.run(request);
    if (changed.length === 0) {
      throw new DataError("Das ging nicht: Der Eintrag wurde gelöscht oder Ihnen fehlt die Berechtigung. Bitte laden Sie die Seite neu.", "forbidden");
    }
  }

  /** Lädt alle Seiten. Die Schnittstelle liefert höchstens 1000 Zeilen auf einmal. */
  private async all<Row, Item>(
    table: string,
    columns: string,
    companyId: Id,
    map: (row: Row) => Item,
    order: { column: string; ascending: boolean },
  ): Promise<Item[]> {
    const items: Item[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = await this.run<Row[]>(
        this.client
          .from(table)
          .select(columns)
          .eq("company_id", companyId)
          .order(order.column, { ascending: order.ascending })
          .order("id")
          .range(from, from + PAGE - 1) as unknown as PromiseLike<Response<Row[]>>,
      );
      items.push(...page.map(map));
      if (page.length < PAGE) return items;
    }
  }

  private async userId(): Promise<Id> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) throw toDataError(error ?? { message: "session missing" });
    return data.user.id;
  }

  private async removeFiles(paths: string[]): Promise<void> {
    for (let from = 0; from < paths.length; from += 100) {
      await this.run(this.client.storage.from(BUCKET).remove(paths.slice(from, from + 100)));
    }
  }

  private async storagePaths(column: "project_id" | "company_id", id: Id): Promise<string[]> {
    const paths: string[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = await this.run<Array<{ storage_path: string | null }>>(
        this.client.from("documents").select("storage_path").eq(column, id).not("storage_path", "is", null).order("id").range(from, from + PAGE - 1),
      );
      paths.push(...page.flatMap((row) => row.storage_path ?? []));
      if (page.length < PAGE) return paths;
    }
  }

  // --- Konto und Unternehmen --------------------------------------------------

  async loadSession(): Promise<Session> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) throw toDataError(error ?? { message: "session missing" });
    const { user } = data;
    const [profile, memberships] = await Promise.all([
      this.run<{ full_name: string } | null>(this.client.from("profiles").select("full_name").eq("id", user.id).maybeSingle()),
      this.run<Array<{ role: MemberRole; company: rows.CompanyRow }>>(
        this.client
          .from("company_members")
          .select(`role, company:companies(${rows.COMPANY_COLUMNS})`)
          .eq("user_id", user.id)
          .order("joined_at") as unknown as PromiseLike<Response<Array<{ role: MemberRole; company: rows.CompanyRow }>>>,
      ),
    ]);
    const email = user.email ?? "";
    return {
      user: { id: user.id, name: profile?.full_name || email, email },
      memberships: memberships.map((row) => ({ role: row.role, company: rows.toCompany(row.company) })),
    };
  }

  async updateProfile(name: string): Promise<void> {
    await this.change(this.client.from("profiles").update({ full_name: name }).eq("id", await this.userId()).select("id"));
  }

  async signOut(): Promise<void> {
    // Auch ohne Verbindung soll das Gerät abgemeldet sein, deshalb wird ein Fehler hier übergangen.
    await this.client.auth.signOut({ scope: "local" });
  }

  async deleteAccount(): Promise<void> {
    await this.run(this.client.rpc("delete_my_account"));
    await this.signOut();
  }

  async createCompany(name: string): Promise<Id> {
    return this.run<Id>(this.client.rpc("create_company", { company_name: name }));
  }

  async updateCompany(companyId: Id, change: { name?: string; projectsPlus?: boolean }): Promise<void> {
    await this.change(
      this.client
        .from("companies")
        .update({
          ...(change.name === undefined ? {} : { name: change.name }),
          ...(change.projectsPlus === undefined ? {} : { projects_plus: change.projectsPlus }),
        })
        .eq("id", companyId)
        .select("id"),
    );
  }

  async deleteCompany(companyId: Id): Promise<void> {
    // Erst prüfen, dann Dateien löschen. Sonst wären Dateien weg, obwohl das Löschen verboten war.
    const membership = await this.run<{ role: MemberRole } | null>(
      this.client.from("company_members").select("role").eq("company_id", companyId).eq("user_id", await this.userId()).maybeSingle(),
    );
    if (membership?.role !== "owner") throw toDataError({ message: "owner_only" });
    await this.removeFiles(await this.storagePaths("company_id", companyId));
    await this.change(this.client.from("companies").delete().eq("id", companyId).select("id"));
  }

  // --- Team -------------------------------------------------------------------

  async listMembers(companyId: Id): Promise<Member[]> {
    interface Row {
      user_id: string;
      role: MemberRole;
      joined_at: string;
      profile: { full_name: string; email: string };
    }
    const members = await this.run<Row[]>(
      this.client
        .from("company_members")
        .select("user_id, role, joined_at, profile:profiles(full_name, email)")
        .eq("company_id", companyId)
        .order("joined_at") as unknown as PromiseLike<Response<Row[]>>,
    );
    return members.map((row) => ({
      userId: row.user_id,
      companyId,
      name: row.profile.full_name || row.profile.email,
      email: row.profile.email,
      role: row.role,
      joinedAt: row.joined_at,
    }));
  }

  async updateMemberRole(companyId: Id, userId: Id, role: MemberRole): Promise<void> {
    await this.change(this.client.from("company_members").update({ role }).eq("company_id", companyId).eq("user_id", userId).select("user_id"));
  }

  async removeMember(companyId: Id, userId: Id): Promise<void> {
    await this.change(this.client.from("company_members").delete().eq("company_id", companyId).eq("user_id", userId).select("user_id"));
  }

  async listInvitations(companyId: Id): Promise<Invitation[]> {
    const invitations = await this.run<rows.InvitationRow[]>(
      this.client
        .from("company_invitations")
        .select(rows.INVITATION_COLUMNS)
        .eq("company_id", companyId)
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false }),
    );
    return invitations.map(rows.toInvitation);
  }

  async createInvitation(companyId: Id, input: { email: string | null; role: Invitation["role"] }): Promise<string> {
    return this.run<string>(
      this.client.rpc("create_invitation", { target_company: companyId, invite_role: input.role, invite_email: input.email }),
    );
  }

  async revokeInvitation(invitationId: Id): Promise<void> {
    await this.change(this.client.from("company_invitations").delete().eq("id", invitationId).select("id"));
  }

  async previewInvitation(token: string): Promise<InvitationPreview> {
    const [preview] = await this.run<Array<{ company_name: string; role: MemberRole }>>(this.client.rpc("preview_invitation", { token }));
    if (!preview) throw toDataError({ message: "invitation_invalid" });
    return { companyName: preview.company_name, role: preview.role };
  }

  async acceptInvitation(token: string): Promise<Id> {
    return this.run<Id>(this.client.rpc("accept_invitation", { token }));
  }

  // --- Projekte -----------------------------------------------------------------

  listProjects(companyId: Id): Promise<Project[]> {
    return this.all("projects", rows.PROJECT_COLUMNS, companyId, rows.toProject, { column: "created_at", ascending: false });
  }

  private projectColumns(input: ProjectInput) {
    return {
      name: input.name,
      customer_name: input.customerName,
      description: input.description,
      start_date: input.startDate,
      status: input.status,
      hourly_rate: input.hourlyRate,
    };
  }

  async createProject(companyId: Id, input: ProjectInput): Promise<Id> {
    const id = newId();
    await this.run(this.client.from("projects").insert({ id, company_id: companyId, ...this.projectColumns(input) }));
    return id;
  }

  async updateProject(projectId: Id, input: ProjectInput): Promise<void> {
    await this.change(this.client.from("projects").update(this.projectColumns(input)).eq("id", projectId).select("id"));
  }

  async deleteProject(projectId: Id): Promise<void> {
    const me = await this.userId();
    const project = await this.run<{ company_id: Id; created_by: Id | null } | null>(
      this.client.from("projects").select("company_id, created_by").eq("id", projectId).maybeSingle(),
    );
    if (!project) throw toDataError({ message: "not_found" });
    if (project.created_by !== me) {
      const membership = await this.run<{ role: MemberRole } | null>(
        this.client.from("company_members").select("role").eq("company_id", project.company_id).eq("user_id", me).maybeSingle(),
      );
      if (!membership || membership.role === "member") throw toDataError({ message: "forbidden" });
    }
    await this.removeFiles(await this.storagePaths("project_id", projectId));
    await this.change(this.client.from("projects").delete().eq("id", projectId).select("id"));
  }

  // --- Dokumente ----------------------------------------------------------------

  listDocuments(companyId: Id): Promise<ProjectDocument[]> {
    return this.all("documents", rows.DOCUMENT_COLUMNS, companyId, rows.toDocument, { column: "created_at", ascending: true });
  }

  async addDocument(companyId: Id, input: DocumentInput): Promise<Id> {
    const id = newId();
    const path = input.file ? `${companyId}/${input.projectId}/${id}/${safeFileName(input.fileName)}` : null;
    if (input.file && path) {
      await this.run(this.client.storage.from(BUCKET).upload(path, input.file, { contentType: input.mimeType, upsert: false }));
    }
    try {
      await this.run(
        this.client.from("documents").insert({
          id,
          company_id: companyId,
          project_id: input.projectId,
          kind: input.kind,
          file_name: input.fileName,
          mime_type: input.mimeType,
          size_bytes: input.sizeBytes,
          storage_path: path,
          extraction_status: input.extractionStatus,
          extraction_note: input.extractionNote,
          extracted_text: input.text,
          facts: input.facts,
        }),
      );
    } catch (error) {
      // Keine Dateileiche zurücklassen, wenn der Eintrag nicht gespeichert werden konnte.
      if (path) await this.removeFiles([path]).catch(() => undefined);
      throw error;
    }
    return id;
  }

  async updateDocument(documentId: Id, change: DocumentChange): Promise<void> {
    await this.change(
      this.client
        .from("documents")
        .update({
          kind: change.kind,
          facts: change.facts,
          ...(change.text === undefined
            ? {}
            : { extracted_text: change.text, extraction_status: change.text.trim() ? "done" : "no_text", extraction_note: null }),
        })
        .eq("id", documentId)
        .select("id"),
    );
  }

  async deleteDocument(documentId: Id): Promise<void> {
    const document = await this.run<{ storage_path: string | null } | null>(
      this.client.from("documents").select("storage_path").eq("id", documentId).maybeSingle(),
    );
    if (!document) throw toDataError({ message: "not_found" });
    if (document.storage_path) await this.removeFiles([document.storage_path]);
    await this.change(this.client.from("documents").delete().eq("id", documentId).select("id"));
  }

  async getDocumentText(documentId: Id): Promise<string> {
    const document = await this.run<{ extracted_text: string } | null>(
      this.client.from("documents").select("extracted_text").eq("id", documentId).maybeSingle(),
    );
    if (!document) throw toDataError({ message: "not_found" });
    return document.extracted_text;
  }

  async getDocumentFile(documentId: Id): Promise<Blob> {
    const document = await this.run<{ storage_path: string | null } | null>(
      this.client.from("documents").select("storage_path").eq("id", documentId).maybeSingle(),
    );
    if (!document?.storage_path) throw new DataError(MESSAGES.noOriginal, "not_found");
    return this.run<Blob>(this.client.storage.from(BUCKET).download(document.storage_path));
  }

  // --- Prüfung --------------------------------------------------------------------

  runAnalysis(projectId: Id): Promise<AnalysisOutcome> {
    return this.startAnalysis(projectId);
  }

  async listRuns(companyId: Id): Promise<AnalysisRun[]> {
    const runs = await this.run<rows.RunRow[]>(
      this.client
        .from("analysis_runs")
        .select(rows.RUN_COLUMNS)
        .eq("company_id", companyId)
        .eq("status", "finished")
        .order("finished_at", { ascending: false })
        .limit(PAGE),
    );
    return runs.map(rows.toRun);
  }

  listFindings(companyId: Id): Promise<Finding[]> {
    return this.all("findings", rows.FINDING_COLUMNS, companyId, rows.toFinding, { column: "created_at", ascending: false });
  }

  async decideFinding(findingId: Id, decision: FindingDecision): Promise<void> {
    await this.change(
      this.client
        .from("findings")
        .update({ status: decision.status, confirmed_amount: decision.confirmedAmount, decision_note: decision.decisionNote })
        .eq("id", findingId)
        .select("id"),
    );
  }

  // --- Aufgaben und Termine ---------------------------------------------------------

  listTasks(companyId: Id): Promise<Task[]> {
    return this.all("tasks", rows.TASK_COLUMNS, companyId, rows.toTask, { column: "created_at", ascending: false });
  }

  private taskColumns(input: TaskInput) {
    return {
      project_id: input.projectId,
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      due_date: input.dueDate,
      assignee_id: input.assigneeId,
    };
  }

  async createTask(companyId: Id, input: TaskInput): Promise<Id> {
    const id = newId();
    await this.run(this.client.from("tasks").insert({ id, company_id: companyId, finding_id: input.findingId, ...this.taskColumns(input) }));
    return id;
  }

  async updateTask(taskId: Id, input: TaskInput): Promise<void> {
    await this.change(this.client.from("tasks").update(this.taskColumns(input)).eq("id", taskId).select("id"));
  }

  async deleteTask(taskId: Id): Promise<void> {
    await this.change(this.client.from("tasks").delete().eq("id", taskId).select("id"));
  }

  listEvents(companyId: Id): Promise<ProjectEvent[]> {
    return this.all("project_events", rows.EVENT_COLUMNS, companyId, rows.toEvent, { column: "event_date", ascending: true });
  }

  private eventColumns(input: EventInput) {
    return {
      project_id: input.projectId,
      kind: input.kind,
      title: input.title,
      event_date: input.date,
      event_time: input.time,
      note: input.note,
    };
  }

  async createEvent(companyId: Id, input: EventInput): Promise<Id> {
    const id = newId();
    await this.run(this.client.from("project_events").insert({ id, company_id: companyId, ...this.eventColumns(input) }));
    return id;
  }

  async updateEvent(eventId: Id, input: EventInput): Promise<void> {
    await this.change(this.client.from("project_events").update(this.eventColumns(input)).eq("id", eventId).select("id"));
  }

  async deleteEvent(eventId: Id): Promise<void> {
    await this.change(this.client.from("project_events").delete().eq("id", eventId).select("id"));
  }

  async listActivities(companyId: Id, limit: number): Promise<Activity[]> {
    const activities = await this.run<rows.ActivityRow[]>(
      this.client
        .from("activities")
        .select(rows.ACTIVITY_COLUMNS)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit),
    );
    return activities.map(rows.toActivity);
  }
}
