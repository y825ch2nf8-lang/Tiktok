import type {
  Activity,
  AnalysisRun,
  Company,
  DocumentFacts,
  DocumentKind,
  EventKind,
  ExtractionStatus,
  Finding,
  FindingStatus,
  Id,
  Invitation,
  IsoDate,
  Member,
  MemberRole,
  Project,
  ProjectDocument,
  ProjectEvent,
  ProjectStatus,
  Task,
  TaskPriority,
  TaskStatus,
} from "@/domain/types";
import type { Mode } from "@/lib/config";

export interface SessionUser {
  id: Id;
  name: string;
  email: string;
}

export interface Membership {
  company: Company;
  role: MemberRole;
}

export interface Session {
  user: SessionUser;
  memberships: Membership[];
}

export interface ProjectInput {
  name: string;
  customerName: string;
  description: string;
  startDate: IsoDate | null;
  status: ProjectStatus;
  hourlyRate: number | null;
}

export interface DocumentInput {
  projectId: Id;
  kind: DocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** null bei eingefügtem Text */
  file: Blob | null;
  text: string;
  extractionStatus: ExtractionStatus;
  extractionNote: string | null;
  facts: DocumentFacts;
}

export interface DocumentChange {
  kind: DocumentKind;
  /** Nur gesetzt, wenn der Nutzer den ausgelesenen Text korrigiert hat. */
  text?: string;
  facts: DocumentFacts;
}

export interface FindingDecision {
  status: FindingStatus;
  confirmedAmount: number | null;
  decisionNote: string;
}

export interface TaskInput {
  projectId: Id;
  findingId: Id | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: IsoDate | null;
  assigneeId: Id | null;
}

export interface EventInput {
  projectId: Id | null;
  kind: EventKind;
  title: string;
  date: IsoDate;
  time: string | null;
  note: string;
}

export interface AnalysisOutcome {
  run: AnalysisRun;
  /** Neue Hinweise dieser Prüfung, ohne bereits entschiedene. */
  newFindings: number;
  /** Zum Beispiel, wenn statt der KI die eingebaute Regelprüfung lief. */
  notice: string | null;
}

export interface InvitationPreview {
  companyName: string;
  role: MemberRole;
}

/**
 * Alles, was die Oberfläche mit Daten tun kann. Zwei Umsetzungen:
 * demo/ speichert im Browser, supabase/ in der Datenbank mit Zugriffsregeln pro Unternehmen.
 * Fehler werden immer als DataError mit verständlicher deutscher Meldung geworfen.
 */
export interface Repository {
  readonly mode: Mode;

  loadSession(): Promise<Session>;
  updateProfile(name: string): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;

  createCompany(name: string): Promise<Id>;
  updateCompany(companyId: Id, change: { name?: string; projectsPlus?: boolean }): Promise<void>;
  deleteCompany(companyId: Id): Promise<void>;

  listMembers(companyId: Id): Promise<Member[]>;
  updateMemberRole(companyId: Id, userId: Id, role: MemberRole): Promise<void>;
  removeMember(companyId: Id, userId: Id): Promise<void>;
  listInvitations(companyId: Id): Promise<Invitation[]>;
  /** Gibt den Einladungscode genau einmal zurück. Gespeichert wird nur sein Prüfwert. */
  createInvitation(companyId: Id, input: { email: string | null; role: Invitation["role"] }): Promise<string>;
  revokeInvitation(invitationId: Id): Promise<void>;
  previewInvitation(token: string): Promise<InvitationPreview>;
  acceptInvitation(token: string): Promise<Id>;

  listProjects(companyId: Id): Promise<Project[]>;
  createProject(companyId: Id, input: ProjectInput): Promise<Id>;
  updateProject(projectId: Id, input: ProjectInput): Promise<void>;
  deleteProject(projectId: Id): Promise<void>;

  listDocuments(companyId: Id): Promise<ProjectDocument[]>;
  addDocument(companyId: Id, input: DocumentInput): Promise<Id>;
  updateDocument(documentId: Id, change: DocumentChange): Promise<void>;
  deleteDocument(documentId: Id): Promise<void>;
  getDocumentText(documentId: Id): Promise<string>;
  getDocumentFile(documentId: Id): Promise<Blob>;

  runAnalysis(projectId: Id): Promise<AnalysisOutcome>;
  listRuns(companyId: Id): Promise<AnalysisRun[]>;
  listFindings(companyId: Id): Promise<Finding[]>;
  decideFinding(findingId: Id, decision: FindingDecision): Promise<void>;

  listTasks(companyId: Id): Promise<Task[]>;
  createTask(companyId: Id, input: TaskInput): Promise<Id>;
  updateTask(taskId: Id, input: TaskInput): Promise<void>;
  deleteTask(taskId: Id): Promise<void>;

  listEvents(companyId: Id): Promise<ProjectEvent[]>;
  createEvent(companyId: Id, input: EventInput): Promise<Id>;
  updateEvent(eventId: Id, input: EventInput): Promise<void>;
  deleteEvent(eventId: Id): Promise<void>;

  /** Neueste zuerst. */
  listActivities(companyId: Id, limit: number): Promise<Activity[]>;
}

export type DataErrorKind = "offline" | "signed_out" | "forbidden" | "not_found" | "invalid" | "unknown";

export class DataError extends Error {
  constructor(
    message: string,
    readonly kind: DataErrorKind = "unknown",
  ) {
    super(message);
    this.name = "DataError";
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof DataError) return error.message;
  return "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.";
}
