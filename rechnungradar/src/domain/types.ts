/**
 * Fachliche Typen. Dieses Verzeichnis kennt weder React noch Supabase noch den Browser,
 * damit Demo-Modus, Server und Tests dieselben Regeln benutzen.
 */

export type Id = string;
/** Zeitpunkt als ISO-8601, z. B. 2026-12-30T08:15:00.000Z */
export type IsoDateTime = string;
/** Kalendertag ohne Uhrzeit, z. B. 2026-12-30 */
export type IsoDate = string;

export const MEMBER_ROLES = ["owner", "admin", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const PROJECT_STATUSES = ["active", "paused", "completed", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const DOCUMENT_KINDS = [
  "offer",
  "order",
  "change",
  "email",
  "timesheet",
  "invoice",
  "other",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const EXTRACTION_STATUSES = ["done", "no_text", "failed"] as const;
export type ExtractionStatus = (typeof EXTRACTION_STATUSES)[number];

export const FINDING_CATEGORIES = [
  "unbilled_extra",
  "extra_hours",
  "scope_change",
  "offer_invoice_deviation",
  "missing_position",
  "unclear",
] as const;
export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

export const FINDING_STATUSES = ["open", "confirmed", "rejected", "unclear"] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

/**
 * Zu wessen Gunsten eine Abweichung geht:
 * underbilled = zu wenig berechnet, overbilled = zu viel berechnet, unknown = nicht erkennbar.
 */
export const FINDING_DIRECTIONS = ["underbilled", "overbilled", "unknown"] as const;
export type FindingDirection = (typeof FINDING_DIRECTIONS)[number];

export const ANALYSIS_ENGINES = ["rules", "openai"] as const;
export type AnalysisEngine = (typeof ANALYSIS_ENGINES)[number];

export const TASK_STATUSES = ["open", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["high", "medium", "low"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const EVENT_KINDS = ["appointment", "deadline"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface Company {
  id: Id;
  name: string;
  projectsPlus: boolean;
  createdAt: IsoDateTime;
}

export interface Member {
  userId: Id;
  companyId: Id;
  name: string;
  email: string;
  role: MemberRole;
  joinedAt: IsoDateTime;
}

export interface Invitation {
  id: Id;
  companyId: Id;
  email: string | null;
  role: Exclude<MemberRole, "owner">;
  expiresAt: IsoDateTime;
  createdAt: IsoDateTime;
}

export interface Project {
  id: Id;
  companyId: Id;
  name: string;
  customerName: string;
  description: string;
  startDate: IsoDate | null;
  status: ProjectStatus;
  /** Vereinbarter Stundensatz netto, falls er nicht aus den Dokumenten hervorgeht. */
  hourlyRate: number | null;
  createdBy: Id | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  /** Zeitpunkt der letzten abgeschlossenen Prüfung. */
  lastReviewedAt: IsoDateTime | null;
}

/** Eckdaten, die beim Auslesen direkt aus dem Dokument gewonnen werden. */
export interface DocumentFacts {
  documentNumber: string | null;
  documentDate: IsoDate | null;
  netTotal: number | null;
  itemCount: number;
  hours: number | null;
}

export interface ProjectDocument {
  id: Id;
  companyId: Id;
  projectId: Id;
  kind: DocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractionStatus: ExtractionStatus;
  /** Verständlicher Hinweis, wenn beim Auslesen etwas auffiel. */
  extractionNote: string | null;
  facts: DocumentFacts;
  /** false bei eingefügtem Text ohne Originaldatei. */
  hasFile: boolean;
  uploadedBy: Id | null;
  createdAt: IsoDateTime;
}

export interface Evidence {
  documentId: Id;
  quote: string;
  /** true, wenn das Zitat wörtlich im Dokument steht. */
  verified: boolean;
}

export interface Finding {
  id: Id;
  companyId: Id;
  projectId: Id;
  runId: Id;
  engine: AnalysisEngine;
  category: FindingCategory;
  title: string;
  /** Was wurde gefunden? */
  whatFound: string;
  /** Warum ist es auffällig? */
  whyNotable: string;
  /** In welchem Dokument steht es? Erste Fundstelle zuerst. */
  evidence: Evidence[];
  /** Möglicher Betrag netto, null = nicht bezifferbar. */
  amount: number | null;
  amountBasis: string;
  direction: FindingDirection;
  /** 0 bis 100 */
  confidence: number;
  confidenceReason: string;
  status: FindingStatus;
  /** Vom Menschen übernommener Betrag, kann vom Vorschlag abweichen. */
  confirmedAmount: number | null;
  decisionNote: string;
  decidedBy: Id | null;
  decidedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface AnalysisRun {
  id: Id;
  companyId: Id;
  projectId: Id;
  engine: AnalysisEngine;
  model: string | null;
  documentCount: number;
  findingCount: number;
  /** Geprüft, aber bewusst nicht als Hinweis gemeldet (mit Grund). */
  notes: string[];
  startedBy: Id | null;
  finishedAt: IsoDateTime;
}

export interface Task {
  id: Id;
  companyId: Id;
  projectId: Id;
  findingId: Id | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: IsoDate | null;
  assigneeId: Id | null;
  createdAt: IsoDateTime;
  completedAt: IsoDateTime | null;
}

export interface ProjectEvent {
  id: Id;
  companyId: Id;
  projectId: Id | null;
  kind: EventKind;
  title: string;
  date: IsoDate;
  /** HH:MM oder null für ganztägig */
  time: string | null;
  note: string;
  createdAt: IsoDateTime;
}

export const ACTIVITY_TYPES = [
  "project_created",
  "project_status_changed",
  "project_deleted",
  "document_added",
  "document_deleted",
  "analysis_finished",
  "finding_decided",
  "task_created",
  "task_completed",
  "member_joined",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface Activity {
  id: Id;
  companyId: Id;
  projectId: Id | null;
  type: ActivityType;
  actorId: Id | null;
  payload: Record<string, string | number | null>;
  createdAt: IsoDateTime;
}
