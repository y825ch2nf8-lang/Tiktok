import { AiUnavailableError, checkReadiness, isReplacedBy, runAnalysis, type AiAnalyzer } from "@/analysis/run";
import type { AnalysisInput, AnalysisResult } from "@/analysis/types";
import { loadSampleFile } from "@/data/demo/sample-file";
import { createDemoState, DEMO_SCHEMA } from "@/demo/create-state";
import type {
  Activity,
  ActivityType,
  AnalysisRun,
  Finding,
  Id,
  Invitation,
  Member,
  MemberRole,
  Project,
  ProjectDocument,
  ProjectEvent,
  Task,
} from "@/domain/types";
import { setDemoMode } from "@/lib/demo-mode";
import { newId } from "@/lib/id";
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
import { DemoStore, type DemoState } from "./store";

const notFound = () => new DataError("Der Eintrag wurde nicht gefunden. Vielleicht wurde er schon gelöscht.", "not_found");
const byNewest = <T extends { createdAt: string }>(a: T, b: T) => b.createdAt.localeCompare(a.createdAt);

/** Fragt den Server nach einer KI-Prüfung der Demo. Nur möglich, wenn ALLOW_DEMO_AI eingeschaltet ist. */
const demoAi: AiAnalyzer = {
  model: "OpenAI",
  async analyze(input: AnalysisInput): Promise<AnalysisResult> {
    const response = await fetch("/api/pruefung/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new AiUnavailableError(body?.error ?? "Die KI ist gerade nicht erreichbar.");
    }
    return (await response.json()) as AnalysisResult;
  },
};

/** Vollständige App ohne Server: Alles bleibt in diesem Browser. */
export class DemoRepository implements Repository {
  readonly mode = "demo" as const;
  private readonly store: DemoStore;

  constructor(
    private readonly options: { aiAvailable: boolean; now?: () => Date } = { aiAvailable: false },
    store?: DemoStore,
  ) {
    this.store = store ?? new DemoStore(DEMO_SCHEMA, () => createDemoState(this.now()));
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
  }

  private log(state: DemoState, companyId: Id, projectId: Id | null, type: ActivityType, payload: Activity["payload"]): void {
    state.activities.unshift({ id: newId(), companyId, projectId, type, actorId: state.user.id, payload, createdAt: this.now().toISOString() });
    state.activities.length = Math.min(state.activities.length, 500);
  }

  private project(state: DemoState, id: Id): Project {
    const project = state.projects.find((entry) => entry.id === id);
    if (!project) throw notFound();
    return project;
  }

  private requireManager(state: DemoState, companyId: Id): MemberRole {
    const role = state.members.find((entry) => entry.companyId === companyId && entry.userId === state.user.id)?.role;
    if (!role || role === "member") throw new DataError("Dafür fehlt Ihnen die Berechtigung.", "forbidden");
    return role;
  }

  // --- Konto und Unternehmen --------------------------------------------------

  async loadSession(): Promise<Session> {
    const state = await this.store.read();
    return {
      user: state.user,
      memberships: state.members
        .filter((member) => member.userId === state.user.id)
        .flatMap((member) => {
          const company = state.companies.find((entry) => entry.id === member.companyId);
          return company ? [{ company, role: member.role }] : [];
        }),
    };
  }

  updateProfile(name: string): Promise<void> {
    return this.store.update((state) => {
      state.user.name = name;
      for (const member of state.members) if (member.userId === state.user.id) member.name = name;
    });
  }

  async signOut(): Promise<void> {
    setDemoMode(false);
  }

  /** In der Demo gibt es kein Konto. Gelöscht wird, was in diesem Browser liegt. */
  async deleteAccount(): Promise<void> {
    await this.store.reset();
  }

  createCompany(name: string): Promise<Id> {
    return this.store.update((state) => {
      const id = newId();
      const createdAt = this.now().toISOString();
      state.companies.push({ id, name, projectsPlus: true, createdAt });
      state.members.push({ companyId: id, userId: state.user.id, name: state.user.name, email: state.user.email, role: "owner", joinedAt: createdAt });
      this.log(state, id, null, "member_joined", { name: state.user.name });
      return id;
    });
  }

  updateCompany(companyId: Id, change: { name?: string; projectsPlus?: boolean }): Promise<void> {
    return this.store.update((state) => {
      this.requireManager(state, companyId);
      const company = state.companies.find((entry) => entry.id === companyId);
      if (!company) throw notFound();
      if (change.name !== undefined) company.name = change.name;
      if (change.projectsPlus !== undefined) company.projectsPlus = change.projectsPlus;
    });
  }

  async deleteCompany(companyId: Id): Promise<void> {
    const files = await this.store.update((state) => {
      if (this.requireManager(state, companyId) !== "owner") throw new DataError("Das darf nur ein Inhaber des Unternehmens.", "forbidden");
      const removed = state.documents.filter((entry) => entry.companyId === companyId).map((entry) => entry.id);
      const keep = <T extends { companyId: Id }>(list: T[]) => list.filter((entry) => entry.companyId !== companyId);
      state.companies = state.companies.filter((entry) => entry.id !== companyId);
      state.members = keep(state.members);
      state.invitations = keep(state.invitations);
      state.projects = keep(state.projects);
      state.documents = keep(state.documents);
      state.runs = keep(state.runs);
      state.findings = keep(state.findings);
      state.tasks = keep(state.tasks);
      state.events = keep(state.events);
      state.activities = keep(state.activities);
      return removed;
    });
    await this.store.deleteFiles(files);
  }

  // --- Team -------------------------------------------------------------------

  async listMembers(companyId: Id): Promise<Member[]> {
    return (await this.store.read()).members.filter((entry) => entry.companyId === companyId);
  }

  private ensureOwnerRemains(state: DemoState, companyId: Id, userId: Id): void {
    const owners = state.members.filter((entry) => entry.companyId === companyId && entry.role === "owner");
    if (owners.length === 1 && owners[0]?.userId === userId) {
      throw new DataError("Ein Unternehmen braucht mindestens einen Inhaber. Bitte zuerst eine andere Person zum Inhaber machen.", "invalid");
    }
  }

  updateMemberRole(companyId: Id, userId: Id, role: MemberRole): Promise<void> {
    return this.store.update((state) => {
      const mine = this.requireManager(state, companyId);
      const member = state.members.find((entry) => entry.companyId === companyId && entry.userId === userId);
      if (!member) throw notFound();
      if (mine !== "owner" && (member.role === "owner" || role === "owner")) throw new DataError("Das darf nur ein Inhaber des Unternehmens.", "forbidden");
      if (role !== "owner") this.ensureOwnerRemains(state, companyId, userId);
      member.role = role;
    });
  }

  removeMember(companyId: Id, userId: Id): Promise<void> {
    return this.store.update((state) => {
      const member = state.members.find((entry) => entry.companyId === companyId && entry.userId === userId);
      if (!member) throw notFound();
      if (userId !== state.user.id && this.requireManager(state, companyId) !== "owner" && member.role === "owner") {
        throw new DataError("Das darf nur ein Inhaber des Unternehmens.", "forbidden");
      }
      this.ensureOwnerRemains(state, companyId, userId);
      state.members = state.members.filter((entry) => entry !== member);
      for (const task of state.tasks) if (task.companyId === companyId && task.assigneeId === userId) task.assigneeId = null;
    });
  }

  async listInvitations(companyId: Id): Promise<Invitation[]> {
    const now = this.now().toISOString();
    return (await this.store.read()).invitations
      .filter((entry) => entry.companyId === companyId && entry.expiresAt > now)
      .map(({ token: _token, ...invitation }) => invitation)
      .sort(byNewest);
  }

  createInvitation(companyId: Id, input: { email: string | null; role: Invitation["role"] }): Promise<string> {
    return this.store.update((state) => {
      this.requireManager(state, companyId);
      const token = `${newId()}${newId()}`.replace(/-/g, "").slice(0, 48);
      state.invitations.push({
        id: newId(), companyId, email: input.email, role: input.role, token, createdAt: this.now().toISOString(),
        expiresAt: new Date(this.now().getTime() + 7 * 86_400_000).toISOString(),
      });
      return token;
    });
  }

  revokeInvitation(invitationId: Id): Promise<void> {
    return this.store.update((state) => {
      if (!state.invitations.some((entry) => entry.id === invitationId)) throw notFound();
      state.invitations = state.invitations.filter((entry) => entry.id !== invitationId);
    });
  }

  async previewInvitation(): Promise<InvitationPreview> {
    throw new DataError("Einladungen lassen sich in der Demo nicht annehmen. Dafür braucht es ein echtes Konto.", "invalid");
  }

  async acceptInvitation(): Promise<Id> {
    throw new DataError("Einladungen lassen sich in der Demo nicht annehmen. Dafür braucht es ein echtes Konto.", "invalid");
  }

  // --- Projekte -----------------------------------------------------------------

  async listProjects(companyId: Id): Promise<Project[]> {
    return (await this.store.read()).projects.filter((entry) => entry.companyId === companyId).sort(byNewest);
  }

  createProject(companyId: Id, input: ProjectInput): Promise<Id> {
    return this.store.update((state) => {
      const id = newId();
      const now = this.now().toISOString();
      state.projects.push({ id, companyId, ...input, createdBy: state.user.id, createdAt: now, updatedAt: now, lastReviewedAt: null });
      this.log(state, companyId, id, "project_created", { name: input.name });
      return id;
    });
  }

  updateProject(projectId: Id, input: ProjectInput): Promise<void> {
    return this.store.update((state) => {
      const project = this.project(state, projectId);
      if (project.status !== input.status) {
        this.log(state, project.companyId, projectId, "project_status_changed", { name: input.name, status: input.status });
      }
      Object.assign(project, input, { updatedAt: this.now().toISOString() });
    });
  }

  async deleteProject(projectId: Id): Promise<void> {
    const files = await this.store.update((state) => {
      const project = this.project(state, projectId);
      if (project.createdBy !== state.user.id) this.requireManager(state, project.companyId);
      const removed = state.documents.filter((entry) => entry.projectId === projectId).map((entry) => entry.id);
      const keep = <T extends { projectId: Id | null }>(list: T[]) => list.filter((entry) => entry.projectId !== projectId);
      state.projects = state.projects.filter((entry) => entry.id !== projectId);
      state.documents = keep(state.documents);
      state.runs = keep(state.runs);
      state.findings = keep(state.findings);
      state.tasks = keep(state.tasks);
      state.events = keep(state.events);
      for (const activity of state.activities) if (activity.projectId === projectId) activity.projectId = null;
      this.log(state, project.companyId, null, "project_deleted", { name: project.name });
      return removed;
    });
    await this.store.deleteFiles(files);
  }

  // --- Dokumente ----------------------------------------------------------------

  async listDocuments(companyId: Id): Promise<ProjectDocument[]> {
    return (await this.store.read()).documents
      .filter((entry) => entry.companyId === companyId)
      .map(({ text: _text, samplePath: _samplePath, ...document }) => document)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async addDocument(companyId: Id, input: DocumentInput): Promise<Id> {
    const id = newId();
    if (input.file) await this.store.putFile(id, input.file);
    return this.store.update((state) => {
      this.project(state, input.projectId);
      state.documents.push({
        id, companyId, projectId: input.projectId, kind: input.kind, fileName: input.fileName, mimeType: input.mimeType,
        sizeBytes: input.sizeBytes, extractionStatus: input.extractionStatus, extractionNote: input.extractionNote, facts: input.facts,
        hasFile: input.file !== null, uploadedBy: state.user.id, createdAt: this.now().toISOString(), text: input.text, samplePath: null,
      });
      this.log(state, companyId, input.projectId, "document_added", { name: input.fileName, kind: input.kind });
      return id;
    });
  }

  updateDocument(documentId: Id, change: DocumentChange): Promise<void> {
    return this.store.update((state) => {
      const document = state.documents.find((entry) => entry.id === documentId);
      if (!document) throw notFound();
      document.kind = change.kind;
      document.facts = change.facts;
      if (change.text !== undefined) {
        document.text = change.text;
        document.extractionStatus = change.text.trim() ? "done" : "no_text";
        document.extractionNote = null;
      }
    });
  }

  async deleteDocument(documentId: Id): Promise<void> {
    await this.store.update((state) => {
      const document = state.documents.find((entry) => entry.id === documentId);
      if (!document) throw notFound();
      const mine = document.uploadedBy === state.user.id || this.project(state, document.projectId).createdBy === state.user.id;
      if (!mine) this.requireManager(state, document.companyId);
      state.documents = state.documents.filter((entry) => entry.id !== documentId);
      state.findings = state.findings.filter(
        (finding) => finding.status !== "open" || !finding.evidence.some((evidence) => evidence.documentId === documentId),
      );
      this.log(state, document.companyId, document.projectId, "document_deleted", { name: document.fileName });
    });
    await this.store.deleteFiles([documentId]);
  }

  async getDocumentText(documentId: Id): Promise<string> {
    const document = (await this.store.read()).documents.find((entry) => entry.id === documentId);
    if (!document) throw notFound();
    return document.text;
  }

  async getDocumentFile(documentId: Id): Promise<Blob> {
    const document = (await this.store.read()).documents.find((entry) => entry.id === documentId);
    if (!document) throw notFound();
    if (document.samplePath) {
      const data = await loadSampleFile(document.samplePath);
      if (!data) throw new DataError("Die Beispieldatei ist hier nicht verfügbar. Den ausgelesenen Text können Sie trotzdem ansehen.", "offline");
      return new Blob([data], { type: document.mimeType });
    }
    if (!document.hasFile) throw new DataError("Zu diesem Eintrag gibt es keine Originaldatei.", "not_found");
    const file = await this.store.getFile(documentId);
    if (!file) throw new DataError("Die Originaldatei ist in diesem Browser nicht mehr da. Den ausgelesenen Text können Sie weiter benutzen.", "not_found");
    return file;
  }

  // --- Prüfung --------------------------------------------------------------------

  async runAnalysis(projectId: Id): Promise<AnalysisOutcome> {
    const state = await this.store.read();
    const project = this.project(state, projectId);
    const documents = state.documents.filter((entry) => entry.projectId === projectId);
    const readiness = checkReadiness(documents);
    if (!readiness.ready) throw new DataError(readiness.missing.join(" "), "invalid");

    const readable = documents.filter((entry) => entry.extractionStatus === "done");
    const result = await runAnalysis(
      { hourlyRate: project.hourlyRate, documents: readable.map(({ id, kind, fileName, text }) => ({ id, kind, fileName, text })) },
      state.findings.filter((entry) => entry.projectId === projectId),
      this.options.aiAvailable ? demoAi : null,
    );

    return this.store.update((current) => {
      const target = this.project(current, projectId);
      const finishedAt = this.now().toISOString();
      const run: AnalysisRun = {
        id: newId(), companyId: target.companyId, projectId, engine: result.engine, model: result.model, documentCount: readable.length,
        findingCount: result.findings.length, notes: result.notes, startedBy: current.user.id, finishedAt,
      };
      current.runs.unshift(run);
      const isReplaced = (entry: Finding) => entry.projectId === projectId && isReplacedBy(result.engine, entry);
      const before = current.findings.filter(isReplaced);
      current.findings = current.findings.filter((entry) => !isReplaced(entry));
      for (const { fingerprint: _fingerprint, ...draft } of result.findings) {
        // Wird ein offener Hinweis wieder gefunden, behält er sein Datum. Sonst spränge er im Monatsbericht weiter.
        const known = before.find(
          (entry) => entry.category === draft.category && entry.title === draft.title && entry.evidence[0]?.quote === draft.evidence[0]?.quote,
        );
        current.findings.push({
          ...draft, id: newId(), companyId: target.companyId, projectId, runId: run.id, status: "open", confirmedAmount: null,
          decisionNote: "", decidedBy: null, decidedAt: null, createdAt: known?.createdAt ?? finishedAt,
        });
      }
      target.lastReviewedAt = finishedAt;
      this.log(current, target.companyId, projectId, "analysis_finished", { findings: result.findings.length });
      return { run, newFindings: result.findings.length, notice: result.notice };
    });
  }

  async listRuns(companyId: Id): Promise<AnalysisRun[]> {
    return (await this.store.read()).runs
      .filter((entry) => entry.companyId === companyId)
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }

  async listFindings(companyId: Id): Promise<Finding[]> {
    return (await this.store.read()).findings.filter((entry) => entry.companyId === companyId).sort(byNewest);
  }

  decideFinding(findingId: Id, decision: FindingDecision): Promise<void> {
    return this.store.update((state) => {
      const finding = state.findings.find((entry) => entry.id === findingId);
      if (!finding) throw notFound();
      const open = decision.status === "open";
      const changed = finding.status !== decision.status;
      finding.status = decision.status;
      finding.confirmedAmount = decision.status === "confirmed" ? decision.confirmedAmount : null;
      finding.decisionNote = open ? "" : decision.decisionNote;
      finding.decidedBy = open ? null : state.user.id;
      finding.decidedAt = open ? null : this.now().toISOString();
      if (changed && !open) {
        this.log(state, finding.companyId, finding.projectId, "finding_decided", {
          title: finding.title, status: finding.status, amount: finding.confirmedAmount,
        });
      }
    });
  }

  // --- Aufgaben und Termine ---------------------------------------------------------

  async listTasks(companyId: Id): Promise<Task[]> {
    return (await this.store.read()).tasks.filter((entry) => entry.companyId === companyId).sort(byNewest);
  }

  createTask(companyId: Id, input: TaskInput): Promise<Id> {
    return this.store.update((state) => {
      this.project(state, input.projectId);
      const id = newId();
      const createdAt = this.now().toISOString();
      state.tasks.push({ id, companyId, ...input, createdAt, completedAt: input.status === "done" ? createdAt : null });
      this.log(state, companyId, input.projectId, "task_created", { title: input.title });
      return id;
    });
  }

  updateTask(taskId: Id, input: TaskInput): Promise<void> {
    return this.store.update((state) => {
      const task = state.tasks.find((entry) => entry.id === taskId);
      if (!task) throw notFound();
      const justDone = input.status === "done" && task.status !== "done";
      Object.assign(task, { ...input, findingId: task.findingId });
      if (justDone) {
        task.completedAt = this.now().toISOString();
        this.log(state, task.companyId, task.projectId, "task_completed", { title: task.title });
      } else if (input.status !== "done") task.completedAt = null;
    });
  }

  deleteTask(taskId: Id): Promise<void> {
    return this.store.update((state) => {
      if (!state.tasks.some((entry) => entry.id === taskId)) throw notFound();
      state.tasks = state.tasks.filter((entry) => entry.id !== taskId);
    });
  }

  async listEvents(companyId: Id): Promise<ProjectEvent[]> {
    return (await this.store.read()).events.filter((entry) => entry.companyId === companyId).sort((a, b) => a.date.localeCompare(b.date));
  }

  createEvent(companyId: Id, input: EventInput): Promise<Id> {
    return this.store.update((state) => {
      const id = newId();
      state.events.push({ id, companyId, ...input, createdAt: this.now().toISOString() });
      return id;
    });
  }

  updateEvent(eventId: Id, input: EventInput): Promise<void> {
    return this.store.update((state) => {
      const event = state.events.find((entry) => entry.id === eventId);
      if (!event) throw notFound();
      Object.assign(event, input);
    });
  }

  deleteEvent(eventId: Id): Promise<void> {
    return this.store.update((state) => {
      if (!state.events.some((entry) => entry.id === eventId)) throw notFound();
      state.events = state.events.filter((entry) => entry.id !== eventId);
    });
  }

  async listActivities(companyId: Id, limit: number): Promise<Activity[]> {
    return (await this.store.read()).activities.filter((entry) => entry.companyId === companyId).slice(0, limit);
  }
}
