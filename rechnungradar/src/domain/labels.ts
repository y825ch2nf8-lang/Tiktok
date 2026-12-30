import type {
  AnalysisEngine,
  DocumentKind,
  EventKind,
  FindingCategory,
  FindingStatus,
  MemberRole,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from "./types";

export const projectStatusLabel: Record<ProjectStatus, string> = {
  active: "Aktiv",
  paused: "Pausiert",
  completed: "Abgeschlossen",
  archived: "Archiviert",
};

export const documentKindLabel: Record<DocumentKind, string> = {
  offer: "Angebot",
  order: "Auftrag",
  change: "Änderungswunsch",
  email: "E-Mail",
  timesheet: "Stundennachweis",
  invoice: "Rechnung",
  other: "Sonstiges",
};

export const findingCategoryLabel: Record<FindingCategory, string> = {
  unbilled_extra: "Zusatzleistung nicht abgerechnet",
  extra_hours: "Zusätzliche Arbeitsstunden",
  scope_change: "Änderung am Projektumfang",
  offer_invoice_deviation: "Abweichung Angebot und Rechnung",
  missing_position: "Fehlende Position",
  unclear: "Unklare Angabe",
};

export const findingStatusLabel: Record<FindingStatus, string> = {
  open: "Zu entscheiden",
  confirmed: "Bestätigt",
  rejected: "Abgelehnt",
  unclear: "Unklar",
};

export const taskStatusLabel: Record<TaskStatus, string> = {
  open: "Offen",
  in_progress: "In Arbeit",
  done: "Erledigt",
};

export const taskPriorityLabel: Record<TaskPriority, string> = {
  high: "Hoch",
  medium: "Mittel",
  low: "Niedrig",
};

export const eventKindLabel: Record<EventKind, string> = {
  appointment: "Termin",
  deadline: "Frist",
};

export const memberRoleLabel: Record<MemberRole, string> = {
  owner: "Inhaber",
  admin: "Verwaltung",
  member: "Mitarbeit",
};

export const engineLabel: Record<AnalysisEngine, string> = {
  rules: "Regelprüfung",
  openai: "KI-Prüfung (OpenAI)",
};
