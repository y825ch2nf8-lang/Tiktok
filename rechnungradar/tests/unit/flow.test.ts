import { describe, expect, it } from "vitest";
import { documentLine, documentTitle } from "@/domain/document-title";
import { flowOf, nextActionOf, nextProject } from "@/domain/flow";
import { summarizeProjects, type ProjectSummary } from "@/domain/stats";
import type { DocumentKind, Finding, FindingStatus, Project, ProjectDocument } from "@/domain/types";

const BEFORE = "2026-12-01T10:00:00Z";
const CHECKED = "2026-12-02T10:00:00Z";
const AFTER = "2026-12-03T10:00:00Z";

const document = (kind: DocumentKind, extra: Partial<ProjectDocument> = {}): ProjectDocument => ({
  id: `${kind}-${Math.random()}`, companyId: "c", projectId: "p", kind, fileName: "Datei.pdf", mimeType: "", sizeBytes: 1, extractionStatus: "done", extractionNote: null,
  facts: { documentNumber: null, documentDate: null, netTotal: null, itemCount: 0, hours: null }, hasFile: true, uploadedBy: null, createdAt: BEFORE, ...extra,
});
const finding = (status: FindingStatus, amount: number | null, extra: Partial<Finding> = {}): Finding => ({
  id: `f-${Math.random()}`, companyId: "c", projectId: "p", runId: "r", engine: "rules", category: "unbilled_extra", title: "T", whatFound: "", whyNotable: "", evidence: [],
  amount, amountBasis: "", direction: "underbilled", confidence: 80, confidenceReason: "", status, confirmedAmount: status === "confirmed" ? amount : null,
  decisionNote: "", decidedBy: null, decidedAt: null, createdAt: CHECKED, ...extra,
});
const summary = (documents: ProjectDocument[], findings: Finding[] = [], extra: Partial<Project> = {}): ProjectSummary => {
  const id = extra.id ?? "p";
  const project: Project = {
    id, companyId: "c", name: "Umbau", customerName: "Kunde", description: "", startDate: null, status: "active", hourlyRate: null, createdBy: null,
    createdAt: BEFORE, updatedAt: BEFORE, lastReviewedAt: null, ...extra,
  };
  const [result] = summarizeProjects([project], documents.map((entry) => ({ ...entry, projectId: id })), findings.map((entry) => ({ ...entry, projectId: id })));
  if (!result) throw new Error("kein Projekt");
  return result;
};
const reviewed = { lastReviewedAt: CHECKED };
const complete = () => [document("offer"), document("email"), document("invoice")];

describe("Wo steht ein Projekt im Ablauf?", () => {
  it("beginnt nach dem Anlegen bei den Dokumenten", () => {
    const flow = flowOf(summary([]));
    expect(flow).toMatchObject({ step: "dokumente", todo: "add_documents", done: { projekt: true, dokumente: false, pruefung: false, hinweise: false } });
    expect(nextActionOf(summary([]))).toMatchObject({ button: "Dokumente hinzufügen", short: "Dokumente fehlen noch" });
  });

  it("sagt, welches Dokument noch fehlt", () => {
    const onlyOffer = summary([document("offer")]);
    expect(flowOf(onlyOffer)).toMatchObject({ step: "dokumente", todo: "complete_documents", done: { dokumente: false } });
    expect(nextActionOf(onlyOffer).short).toBe("Rechnung fehlt noch");
    expect(nextActionOf(onlyOffer).text).toContain("Es fehlt eine Rechnung");
    expect(nextActionOf(summary([document("invoice")])).short).toBe("Angebot fehlt noch");
    expect(nextActionOf(summary([document("other")])).short).toBe("Angebot und Rechnung fehlen noch");
  });

  it("führt zur Prüfung, sobald sich etwas vergleichen lässt, auch ohne Rechnung", () => {
    const ready = summary(complete());
    expect(flowOf(ready)).toMatchObject({ step: "pruefung", todo: "start_check", done: { dokumente: true, pruefung: false } });
    expect(nextActionOf(ready)).toMatchObject({ button: "Zur KI-Prüfung", short: "Bereit zur KI-Prüfung" });
    expect(nextActionOf(ready).text).toContain("3 Dokumente liegen bereit");
    expect(flowOf(summary([document("offer"), document("email")])).step).toBe("pruefung");
  });

  it("führt nach der Prüfung zu den offenen Hinweisen", () => {
    const open = summary(complete(), [finding("open", 2352), finding("open", null), finding("confirmed", 100)], reviewed);
    expect(flowOf(open)).toMatchObject({ step: "hinweise", todo: "review", done: { pruefung: true, hinweise: false } });
    expect(nextActionOf(open)).toMatchObject({ title: "2 Hinweise prüfen", button: "Hinweise prüfen", short: "2 Hinweise zu prüfen" });
    expect(nextActionOf(open).text).toContain("2.352,00");
    const withoutAmount = summary(complete(), [finding("open", null)], reviewed);
    expect(nextActionOf(withoutAmount)).toMatchObject({ title: "1 Hinweis prüfen", short: "1 Hinweis zu prüfen" });
    expect(nextActionOf(withoutAmount).text).not.toContain("€");
  });

  it("verlangt nach neuen Dokumenten eine neue Prüfung", () => {
    const outdated = summary([...complete(), document("timesheet", { createdAt: AFTER })], [finding("open", 10)], reviewed);
    expect(flowOf(outdated)).toMatchObject({ step: "pruefung", todo: "repeat_check", done: { pruefung: false } });
    expect(nextActionOf(outdated).button).toBe("Zur KI-Prüfung");
  });

  it("ist fertig, wenn jeder Hinweis entschieden ist", () => {
    const done = summary(complete(), [finding("confirmed", 540), finding("rejected", 5), finding("unclear", 20)], reviewed);
    expect(flowOf(done)).toMatchObject({ step: "hinweise", todo: "finished", done: { projekt: true, dokumente: true, pruefung: true, hinweise: true } });
    expect(nextActionOf(done)).toMatchObject({ title: "Fertig geprüft", button: "Ergebnis ansehen", short: "Fertig geprüft, 1 unklar" });
    expect(nextActionOf(done).text).toContain("540,00");
    expect(nextActionOf(summary(complete(), [], reviewed)).text).toContain("nichts Auffälliges");
    expect(nextActionOf(summary(complete(), [finding("rejected", 5)], reviewed)).text).toContain("nichts bestätigt");
  });

  it("bleibt bei den Hinweisen, wenn nach der Prüfung Dokumente gelöscht wurden", () => {
    expect(flowOf(summary([document("offer")], [finding("open", 10)], reviewed))).toMatchObject({ step: "hinweise", todo: "review" });
  });
});

describe("Welches Projekt ist als Nächstes dran?", () => {
  it("zuerst Hinweise mit dem höchsten Betrag, dann Prüfen, dann Dokumente", () => {
    const review = summary(complete(), [finding("open", 900)], { ...reviewed, id: "viel" });
    const less = summary(complete(), [finding("open", 50)], { ...reviewed, id: "wenig" });
    const ready = summary(complete(), [], { id: "bereit" });
    const empty = summary([], [], { id: "leer" });
    const finished = summary(complete(), [], { ...reviewed, id: "fertig" });
    const all = [finished, empty, ready, less, review];
    expect(nextProject(all)?.project.id).toBe("viel");
    expect(nextProject([finished, empty, ready])?.project.id).toBe("bereit");
    expect(nextProject([finished, empty])?.project.id).toBe("leer");
    expect(nextProject([finished])).toBeNull();
    expect(nextProject([])).toBeNull();
  });

  it("überspringt Archiviertes und stellt Pausiertes hinten an", () => {
    const archived = summary(complete(), [finding("open", 900)], { ...reviewed, id: "alt", status: "archived" });
    const paused = summary(complete(), [finding("open", 800)], { ...reviewed, id: "pause", status: "paused" });
    const empty = summary([], [], { id: "leer" });
    expect(nextProject([archived, paused, empty])?.project.id).toBe("leer");
    expect(nextProject([archived, paused])?.project.id).toBe("pause");
    expect(nextProject([archived])).toBeNull();
  });
});

describe("Verständliche Namen für Dokumente", () => {
  const facts = { documentNumber: null, documentDate: null, netTotal: null, itemCount: 0, hours: null };

  it("nennt Art und Nummer, sonst Art und Datum", () => {
    const offer = document("offer", { fileName: "Angebot_AN-2026-118.pdf", facts: { ...facts, documentNumber: "AN-2026-118", documentDate: "2026-09-12", netTotal: 28423, itemCount: 7 } });
    expect(documentTitle(offer)).toBe("Angebot AN-2026-118");
    expect(documentLine(offer)).toBe("12.09.2026, 28.423,00\u00a0€ netto, 7 Positionen");
    const mail = document("email", { fileName: "E-Mail_Spiegel.eml", facts: { ...facts, documentDate: "2026-10-02" } });
    expect(documentTitle(mail)).toBe("E-Mail vom 02.10.2026");
    expect(documentLine(mail)).toBe("E-Mail Spiegel");
  });

  it("sagt Nachtrag, wenn es einer ist", () => {
    expect(documentTitle(document("change", { fileName: "Nachtrag_NT-2026-031.pdf", facts: { ...facts, documentNumber: "NT-2026-031" } }))).toBe("Nachtrag NT-2026-031");
    expect(documentTitle(document("change", { fileName: "Wunsch.docx", facts: { ...facts, documentDate: "2026-10-02" } }))).toBe("Änderungswunsch vom 02.10.2026");
  });

  it("nimmt den eigenen Namen, wenn sonst nichts bekannt ist", () => {
    expect(documentTitle(document("timesheet", { fileName: "Stunden KW 40.xlsx" }))).toBe("Stunden KW 40");
    expect(documentLine(document("timesheet", { fileName: "Stunden KW 40.xlsx" }))).toBe("Stundennachweis");
    // Eingefügter Text: Den Namen hat der Nutzer selbst vergeben.
    expect(documentTitle(document("email", { fileName: "E-Mail vom 02.10.", hasFile: false, facts: { ...facts, documentDate: "2026-10-02" } }))).toBe("E-Mail vom 02.10.");
    expect(documentTitle(document("other", { fileName: "Plan.pdf", facts: { ...facts, documentNumber: "4711" } }))).toBe("Plan");
  });
});
