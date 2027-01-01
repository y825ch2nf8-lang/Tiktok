import { extractFacts } from "@/analysis/facts";
import { prepareFindings } from "@/analysis/merge";
import { runRules } from "@/analysis/rules";
import type { DemoState } from "@/data/demo/store";
import type {
  Activity,
  AnalysisRun,
  Company,
  DocumentKind,
  Finding,
  FindingStatus,
  Id,
  Member,
  Project,
  ProjectEvent,
  ProjectStatus,
  Task,
  TaskPriority,
  TaskStatus,
} from "@/domain/types";
import { addDays, toIsoDate } from "@/lib/format";
import samples from "./beispiele.json";

/** Erhöhen, wenn gespeicherte Demos nicht mehr zum Aufbau passen. Sie werden dann neu angelegt. */
export const DEMO_SCHEMA = 2;

const BERGER = "demo-berger";
const HELLBLAU = "demo-hellblau";
const JANA = "demo-jana";

interface Decision {
  /** Teil des Titels, an dem der Hinweis erkannt wird. */
  match: string;
  status: Exclude<FindingStatus, "open">;
  by: Id;
  amount?: number;
  note?: string;
}

interface ProjectSeed {
  key: string;
  company: Id;
  name: string;
  customer: string;
  description: string;
  startDate: string;
  status: ProjectStatus;
  createdDaysAgo: number;
  /**
   * Tage seit der letzten Prüfung. Fehlt die Angabe, wurde noch nicht geprüft.
   * Höchstens 150: So liegt jede Prüfung auch am Monatsanfang in den letzten 6 Monaten, die der Bericht zeigt.
   */
  reviewedDaysAgo?: number;
  decisions?: Decision[];
  uploadedBy?: Id;
}

const PROJECTS: ProjectSeed[] = [
  {
    key: "albers", company: BERGER, name: "Praxisumbau Albers", customer: "Zahnarztpraxis Dr. Albers", status: "active",
    description: "Umbau der Praxisräume im 1. Obergeschoss, inklusive Röntgenraum und Empfang.",
    startDate: "2026-09-21", createdDaysAgo: 96, reviewedDaysAgo: 1,
  },
  {
    key: "kontor", company: BERGER, name: "Büroausbau Kontor 7", customer: "Nordlicht Media GmbH", status: "active",
    description: "Ausbau der Büroetage mit Glastrennwänden, Akustikdecke und Teeküche.",
    startDate: "2026-09-07", createdDaysAgo: 118, reviewedDaysAgo: 33, uploadedBy: "demo-tom",
    decisions: [
      { match: "Folierung", status: "confirmed", by: JANA, amount: 480 },
      { match: "Netzwerkdose", status: "confirmed", by: JANA, amount: 312, note: "Tim Harms hat die sechs Dosen am Telefon bestätigt." },
      { match: "Tisch", status: "rejected", by: "demo-tom", note: "Den Tisch stellt der Kunde selbst." },
      { match: "Teppichfliesen", status: "unclear", by: "demo-tom", note: "Preisnachlass? Mit Jana klären." },
    ],
  },
  {
    key: "kita", company: BERGER, name: "Sanitärräume Kita Wolkenburg", customer: "Gemeinde Wolkenburg", status: "active",
    description: "Sanierung der Sanitärräume während der Ferien.",
    startDate: "2026-10-12", createdDaysAgo: 84, uploadedBy: "demo-tom",
  },
  {
    key: "cafe", company: BERGER, name: "Gastraum Café Morgenrot", customer: "Café Morgenrot GbR", status: "active",
    description: "Neue Theke, Dielenboden und Wandverkleidung. Die Schlussrechnung ist noch nicht geschrieben.",
    startDate: "2026-11-23", createdDaysAgo: 52, reviewedDaysAgo: 6,
  },
  {
    key: "ahornweg", company: BERGER, name: "Dachgeschoss Ahornweg", customer: "Familie Brandt", status: "paused",
    description: "Ausbau zum Arbeitszimmer. Wartet auf die Freigabe der Statik.",
    startDate: "2027-02-01", createdDaysAgo: 20,
  },
  {
    key: "lindner", company: BERGER, name: "Badsanierung Haus Lindner", customer: "Familie Lindner", status: "completed",
    description: "Komplette Badsanierung mit bodengleicher Dusche.",
    startDate: "2026-08-03", createdDaysAgo: 168, reviewedDaysAgo: 63,
    decisions: [
      { match: "Handtuchheizkörper", status: "confirmed", by: JANA, amount: 540 },
      { match: "Wandnische", status: "confirmed", by: JANA, amount: 480 },
      { match: "Stunden nicht berechnet", status: "confirmed", by: "demo-tom", amount: 203 },
      { match: "Steckdose", status: "rejected", by: JANA, note: "Haben wir Frau Lindner kostenlos zugesagt." },
    ],
  },
  {
    key: "petersen", company: BERGER, name: "Ladenumbau Blumen Petersen", customer: "Blumen Petersen", status: "completed",
    description: "Regalwand, Kassentresen und neuer Boden.",
    startDate: "2026-06-08", createdDaysAgo: 230, reviewedDaysAgo: 124,
    decisions: [
      { match: "Regalwand", status: "confirmed", by: JANA, amount: 890 },
      { match: "Hängesystem", status: "confirmed", by: JANA, amount: 240 },
      { match: "Markise", status: "rejected", by: JANA, note: "War nur eine Anfrage." },
    ],
  },
  {
    key: "treppenhaus", company: BERGER, name: "Treppenhaus Gartenstraße", customer: "Hausverwaltung Gartenstraße", status: "archived",
    description: "Anstrich, Handlauf und Fluchtwegbeleuchtung.",
    startDate: "2026-04-20", createdDaysAgo: 280, reviewedDaysAgo: 148,
    decisions: [
      { match: "Fluchtwegbeleuchtung", status: "confirmed", by: JANA, amount: 1260 },
      { match: "Handlauf", status: "rejected", by: "demo-tom", note: "Tatsächlich nur 26 m verbaut." },
    ],
  },
  {
    key: "weingut", company: HELLBLAU, name: "Website Weingut Sonnental", customer: "Weingut Sonnental", status: "active",
    description: "Neue Website mit Onlineshop und Produktseiten.",
    startDate: "2026-09-14", createdDaysAgo: 110, reviewedDaysAgo: 3,
  },
  {
    key: "messe", company: HELLBLAU, name: "Messestand Floratec", customer: "Floratec AG", status: "active",
    description: "Gestaltung der Wände und Druckdaten.",
    startDate: "2027-01-11", createdDaysAgo: 12,
  },
];

const MEMBERS: Array<[company: Id, id: Id, name: string, email: string, role: Member["role"]]> = [
  [BERGER, JANA, "Jana Berger", "jana.berger@berger-projektbau.example", "owner"],
  [BERGER, "demo-tom", "Tom Reuter", "tom.reuter@berger-projektbau.example", "admin"],
  [BERGER, "demo-selin", "Selin Yilmaz", "selin.yilmaz@berger-projektbau.example", "member"],
  [HELLBLAU, JANA, "Jana Berger", "jana.berger@berger-projektbau.example", "admin"],
  [HELLBLAU, "demo-mara", "Mara Voss", "mara@studio-hellblau.example", "owner"],
];

/** Projekt, Titel, Status, Priorität, Fälligkeit in Tagen ab heute, zuständig, Beschreibung */
const TASKS: Array<[project: string, title: string, status: TaskStatus, priority: TaskPriority, due: number | null, assignee: Id | null, description: string]> = [
  ["albers", "Hinweise zur Schlussrechnung entscheiden", "open", "high", 1, JANA, ""],
  ["albers", "Aufmaß Sockelleisten heraussuchen", "in_progress", "medium", 3, "demo-selin", "Liegt im Bauordner, Register 4."],
  ["kontor", "Preis der Teppichfliesen klären", "open", "medium", -2, "demo-tom", "Wurde ein Nachlass zugesagt?"],
  ["kita", "KI-Prüfung starten", "open", "high", 0, "demo-tom", ""],
  ["cafe", "Schlussrechnung vorbereiten", "open", "medium", 9, JANA, "Thekenbeleuchtung und Regiestunden mit aufnehmen."],
  ["ahornweg", "Statiker anrufen", "open", "low", 16, "demo-selin", ""],
  ["lindner", "Nachberechnung an Familie Lindner schicken", "done", "high", -55, JANA, ""],
  ["weingut", "Umfang der englischen Texte abstimmen", "open", "medium", 4, "demo-mara", ""],
];

const EVENTS: Array<[company: Id, project: string | null, kind: ProjectEvent["kind"], title: string, days: number, time: string | null, note: string]> = [
  [BERGER, "albers", "appointment", "Abschlussgespräch mit Dr. Albers", 2, "09:30", "Praxis, Empfang"],
  [BERGER, "kita", "deadline", "Abrechnung mit der Gemeinde einreichen", 7, null, ""],
  [BERGER, "cafe", "appointment", "Abnahme Gastraum", 5, "14:00", ""],
  [BERGER, null, "appointment", "Teambesprechung", 1, "08:00", "Offene Hinweise durchgehen"],
  [BERGER, "ahornweg", "deadline", "Freigabe der Statik", 24, null, ""],
  [HELLBLAU, "messe", "deadline", "Druckdaten abgeben", 10, null, ""],
];

/** Baut die Beispieldaten auf. Die Hinweise berechnet die echte Regelprüfung aus den echten Texten. */
export function createDemoState(now: Date = new Date()): DemoState {
  const at = (daysAgo: number, hour = 9, minute = 0) => {
    const date = addDays(now, -daysAgo);
    date.setHours(hour, minute, 0, 0);
    // Heutige Einträge dürfen nicht in der Zukunft liegen.
    return new Date(Math.min(date.getTime(), now.getTime() - 60_000)).toISOString();
  };

  const companies: Company[] = [
    { id: BERGER, name: "Berger Projektbau GmbH (Demo)", projectsPlus: true, createdAt: at(400) },
    { id: HELLBLAU, name: "Studio Hellblau (Demo)", projectsPlus: true, createdAt: at(300) },
  ];
  const members: Member[] = MEMBERS.map(([companyId, userId, name, email, role], index) => ({
    companyId, userId, name, email, role, joinedAt: at(300 - index),
  }));

  const projects: Project[] = [];
  const documents: DemoState["documents"] = [];
  const runs: AnalysisRun[] = [];
  const findings: Finding[] = [];
  const activities: Activity[] = [];
  const log = (companyId: Id, projectId: Id, type: Activity["type"], actorId: Id, payload: Activity["payload"], createdAt: string) =>
    activities.push({ id: `demo-activity-${activities.length + 1}`, companyId, projectId, type, actorId, payload, createdAt });

  for (const seed of PROJECTS) {
    const projectId = `demo-${seed.key}`;
    const reviewedAt = seed.reviewedDaysAgo === undefined ? null : at(seed.reviewedDaysAgo, 10, 20);
    const uploader = seed.uploadedBy ?? (seed.company === BERGER ? JANA : "demo-mara");
    projects.push({
      id: projectId, companyId: seed.company, name: seed.name, customerName: seed.customer, description: seed.description,
      startDate: seed.startDate, status: seed.status, hourlyRate: null, createdBy: uploader,
      createdAt: at(seed.createdDaysAgo), updatedAt: at(seed.reviewedDaysAgo ?? seed.createdDaysAgo), lastReviewedAt: reviewedAt,
    });
    log(seed.company, projectId, "project_created", uploader, { name: seed.name }, at(seed.createdDaysAgo));

    const uploadedDaysAgo = (seed.reviewedDaysAgo ?? 3) + (seed.reviewedDaysAgo === undefined ? 0 : 1);
    const own = samples
      .filter((sample) => sample.project === seed.key)
      .map((sample, index) => {
        const kind = sample.kind as DocumentKind;
        return {
          id: `${projectId}-doc-${index + 1}`, companyId: seed.company, projectId, kind,
          fileName: sample.fileName, mimeType: sample.mimeType, sizeBytes: sample.sizeBytes,
          extractionStatus: "done" as const, extractionNote: null, facts: extractFacts(kind, sample.text), hasFile: true,
          uploadedBy: uploader, createdAt: at(uploadedDaysAgo, 15, index), text: sample.text,
          samplePath: `beispiele/${sample.project}/${sample.fileName}`,
        };
      });
    documents.push(...own);
    for (const document of own) {
      log(seed.company, projectId, "document_added", uploader, { name: document.fileName, kind: document.kind }, document.createdAt);
    }
    if (!reviewedAt) continue;

    const result = runRules({
      hourlyRate: null,
      documents: own.map((document) => ({ id: document.id, kind: document.kind, fileName: document.fileName, text: document.text })),
    });
    const prepared = prepareFindings([{ engine: "rules", findings: result.findings }], [], new Map(own.map((document) => [document.id, document.text])));
    const runId = `${projectId}-run-1`;
    runs.push({
      id: runId, companyId: seed.company, projectId, engine: "rules", model: null, documentCount: own.length,
      findingCount: prepared.length, notes: result.notes, startedBy: uploader, finishedAt: reviewedAt,
    });
    log(seed.company, projectId, "analysis_finished", uploader, { findings: prepared.length }, reviewedAt);

    prepared.forEach((draft, index) => {
      const decision = seed.decisions?.find((entry) => draft.title.includes(entry.match));
      const decidedAt = decision ? at(Math.max(0, (seed.reviewedDaysAgo ?? 0) - 1), 11, index * 4) : null;
      findings.push({
        id: `${projectId}-finding-${index + 1}`, companyId: seed.company, projectId, runId, engine: draft.engine,
        category: draft.category, title: draft.title, whatFound: draft.whatFound, whyNotable: draft.whyNotable,
        evidence: draft.evidence, amount: draft.amount, amountBasis: draft.amountBasis, direction: draft.direction,
        confidence: draft.confidence, confidenceReason: draft.confidenceReason, createdAt: reviewedAt,
        status: decision?.status ?? "open",
        confirmedAmount: decision?.status === "confirmed" ? (decision.amount ?? draft.amount) : null,
        decisionNote: decision?.note ?? "", decidedBy: decision?.by ?? null, decidedAt,
      });
      if (decision && decidedAt) {
        log(seed.company, projectId, "finding_decided", decision.by, { title: draft.title, status: decision.status, amount: decision.amount ?? null }, decidedAt);
      }
    });
  }

  const companyOf = (key: string) => PROJECTS.find((project) => project.key === key)?.company ?? BERGER;
  const tasks: Task[] = TASKS.map(([key, title, status, priority, due, assigneeId, description], index) => ({
    id: `demo-task-${index + 1}`, companyId: companyOf(key), projectId: `demo-${key}`, findingId: null, title, description,
    status, priority, dueDate: due === null ? null : toIsoDate(addDays(now, due)), assigneeId,
    createdAt: at(status === "done" ? 62 : 2, 16, index), completedAt: status === "done" ? at(56, 12) : null,
  }));
  const events: ProjectEvent[] = EVENTS.map(([companyId, key, kind, title, days, time, note], index) => ({
    id: `demo-event-${index + 1}`, companyId, projectId: key ? `demo-${key}` : null, kind, title,
    date: toIsoDate(addDays(now, days)), time, note, createdAt: at(5),
  }));

  activities.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    schema: DEMO_SCHEMA,
    user: { id: JANA, name: "Jana Berger", email: "jana.berger@berger-projektbau.example" },
    companies, members, invitations: [], projects, documents, runs, findings, tasks, events, activities,
  };
}
