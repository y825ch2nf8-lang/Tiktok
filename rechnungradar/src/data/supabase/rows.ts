import type {
  Activity,
  ActivityType,
  AnalysisRun,
  Company,
  DocumentFacts,
  Finding,
  Invitation,
  Project,
  ProjectDocument,
  ProjectEvent,
  Task,
} from "@/domain/types";

/** Übersetzung zwischen Datenbankspalten (snake_case) und fachlichen Typen. */

export const COMPANY_COLUMNS = "id, name, projects_plus, created_at";
export interface CompanyRow {
  id: string;
  name: string;
  projects_plus: boolean;
  created_at: string;
}
export const toCompany = (row: CompanyRow): Company => ({
  id: row.id,
  name: row.name,
  projectsPlus: row.projects_plus,
  createdAt: row.created_at,
});

export const INVITATION_COLUMNS = "id, company_id, email, role, expires_at, created_at";
export interface InvitationRow {
  id: string;
  company_id: string;
  email: string | null;
  role: Invitation["role"];
  expires_at: string;
  created_at: string;
}
export const toInvitation = (row: InvitationRow): Invitation => ({
  id: row.id,
  companyId: row.company_id,
  email: row.email,
  role: row.role,
  expiresAt: row.expires_at,
  createdAt: row.created_at,
});

export const PROJECT_COLUMNS =
  "id, company_id, name, customer_name, description, start_date, status, hourly_rate, created_by, created_at, updated_at, last_reviewed_at";
export interface ProjectRow {
  id: string;
  company_id: string;
  name: string;
  customer_name: string;
  description: string;
  start_date: string | null;
  status: Project["status"];
  hourly_rate: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  last_reviewed_at: string | null;
}
export const toProject = (row: ProjectRow): Project => ({
  id: row.id,
  companyId: row.company_id,
  name: row.name,
  customerName: row.customer_name,
  description: row.description,
  startDate: row.start_date,
  status: row.status,
  hourlyRate: row.hourly_rate,
  createdBy: row.created_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  lastReviewedAt: row.last_reviewed_at,
});

/** Ohne extracted_text: Der kann sehr lang sein und wird nur einzeln geladen. */
export const DOCUMENT_COLUMNS =
  "id, company_id, project_id, kind, file_name, mime_type, size_bytes, storage_path, extraction_status, extraction_note, facts, uploaded_by, created_at";
export interface DocumentRow {
  id: string;
  company_id: string;
  project_id: string;
  kind: ProjectDocument["kind"];
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string | null;
  extraction_status: ProjectDocument["extractionStatus"];
  extraction_note: string | null;
  facts: Partial<DocumentFacts>;
  uploaded_by: string | null;
  created_at: string;
}
export const EMPTY_FACTS: DocumentFacts = { documentNumber: null, documentDate: null, netTotal: null, itemCount: 0, hours: null };
export const toDocument = (row: DocumentRow): ProjectDocument => ({
  id: row.id,
  companyId: row.company_id,
  projectId: row.project_id,
  kind: row.kind,
  fileName: row.file_name,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  extractionStatus: row.extraction_status,
  extractionNote: row.extraction_note,
  facts: { ...EMPTY_FACTS, ...row.facts },
  hasFile: row.storage_path !== null,
  uploadedBy: row.uploaded_by,
  createdAt: row.created_at,
});

export const RUN_COLUMNS = "id, company_id, project_id, engine, model, document_count, finding_count, notes, started_by, finished_at";
export interface RunRow {
  id: string;
  company_id: string;
  project_id: string;
  engine: AnalysisRun["engine"];
  model: string | null;
  document_count: number;
  finding_count: number;
  notes: string[];
  started_by: string | null;
  finished_at: string;
}
export const toRun = (row: RunRow): AnalysisRun => ({
  id: row.id,
  companyId: row.company_id,
  projectId: row.project_id,
  engine: row.engine,
  model: row.model,
  documentCount: row.document_count,
  findingCount: row.finding_count,
  notes: row.notes,
  startedBy: row.started_by,
  finishedAt: row.finished_at,
});

export const FINDING_COLUMNS =
  "id, company_id, project_id, run_id, engine, category, title, what_found, why_notable, evidence, amount, amount_basis, direction, confidence, confidence_reason, status, confirmed_amount, decision_note, decided_by, decided_at, created_at";
export interface FindingRow {
  id: string;
  company_id: string;
  project_id: string;
  run_id: string;
  engine: Finding["engine"];
  category: Finding["category"];
  title: string;
  what_found: string;
  why_notable: string;
  evidence: Finding["evidence"];
  amount: number | null;
  amount_basis: string;
  direction: Finding["direction"];
  confidence: number;
  confidence_reason: string;
  status: Finding["status"];
  confirmed_amount: number | null;
  decision_note: string;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}
export const toFinding = (row: FindingRow): Finding => ({
  id: row.id,
  companyId: row.company_id,
  projectId: row.project_id,
  runId: row.run_id,
  engine: row.engine,
  category: row.category,
  title: row.title,
  whatFound: row.what_found,
  whyNotable: row.why_notable,
  evidence: row.evidence,
  amount: row.amount,
  amountBasis: row.amount_basis,
  direction: row.direction,
  confidence: row.confidence,
  confidenceReason: row.confidence_reason,
  status: row.status,
  confirmedAmount: row.confirmed_amount,
  decisionNote: row.decision_note,
  decidedBy: row.decided_by,
  decidedAt: row.decided_at,
  createdAt: row.created_at,
});

export const TASK_COLUMNS =
  "id, company_id, project_id, finding_id, title, description, status, priority, due_date, assignee_id, created_at, completed_at";
export interface TaskRow {
  id: string;
  company_id: string;
  project_id: string;
  finding_id: string | null;
  title: string;
  description: string;
  status: Task["status"];
  priority: Task["priority"];
  due_date: string | null;
  assignee_id: string | null;
  created_at: string;
  completed_at: string | null;
}
export const toTask = (row: TaskRow): Task => ({
  id: row.id,
  companyId: row.company_id,
  projectId: row.project_id,
  findingId: row.finding_id,
  title: row.title,
  description: row.description,
  status: row.status,
  priority: row.priority,
  dueDate: row.due_date,
  assigneeId: row.assignee_id,
  createdAt: row.created_at,
  completedAt: row.completed_at,
});

export const EVENT_COLUMNS = "id, company_id, project_id, kind, title, event_date, event_time, note, created_at";
export interface EventRow {
  id: string;
  company_id: string;
  project_id: string | null;
  kind: ProjectEvent["kind"];
  title: string;
  event_date: string;
  event_time: string | null;
  note: string;
  created_at: string;
}
export const toEvent = (row: EventRow): ProjectEvent => ({
  id: row.id,
  companyId: row.company_id,
  projectId: row.project_id,
  kind: row.kind,
  title: row.title,
  date: row.event_date,
  time: row.event_time?.slice(0, 5) ?? null,
  note: row.note,
  createdAt: row.created_at,
});

export const ACTIVITY_COLUMNS = "id, company_id, project_id, type, actor_id, payload, created_at";
export interface ActivityRow {
  id: number;
  company_id: string;
  project_id: string | null;
  type: ActivityType;
  actor_id: string | null;
  payload: Activity["payload"];
  created_at: string;
}
export const toActivity = (row: ActivityRow): Activity => ({
  id: String(row.id),
  companyId: row.company_id,
  projectId: row.project_id,
  type: row.type,
  actorId: row.actor_id,
  payload: row.payload,
  createdAt: row.created_at,
});
