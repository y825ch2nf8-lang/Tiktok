import { describe, expect, it } from "vitest";
import { activityText, groupActivities } from "@/domain/activity-text";
import { byUrgency, chainLink, isOutdated, signedAmount, summarizeProjects, totalsOf } from "@/domain/stats";
import type { Finding, FindingStatus, Project, ProjectDocument } from "@/domain/types";

const finding = (status: FindingStatus, amount: number | null, extra: Partial<Finding> = {}): Finding => ({
  id: "f", companyId: "c", projectId: "p", runId: "r", engine: "rules", category: "unbilled_extra", title: "T", whatFound: "", whyNotable: "",
  evidence: [], amount, amountBasis: "", direction: "underbilled", confidence: 80, confidenceReason: "", status,
  confirmedAmount: status === "confirmed" ? amount : null, decisionNote: "", decidedBy: null, decidedAt: null, createdAt: "2026-12-01T10:00:00Z", ...extra,
});
const project = (id: string, extra: Partial<Project> = {}): Project => ({
  id, companyId: "c", name: id, customerName: "", description: "", startDate: null, status: "active", hourlyRate: null, createdBy: null,
  createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", lastReviewedAt: null, ...extra,
});
const document = (kind: ProjectDocument["kind"], netTotal: number | null, extra: Partial<ProjectDocument> = {}): ProjectDocument => ({
  id: "d", companyId: "c", projectId: "p", kind, fileName: "x.pdf", mimeType: "", sizeBytes: 1, extractionStatus: "done", extractionNote: null,
  facts: { documentNumber: null, documentDate: null, netTotal, itemCount: 0, hours: null }, hasFile: true, uploadedBy: null, createdAt: "2026-12-01T10:00:00Z", ...extra,
});

describe("totalsOf", () => {
  it("trennt offen, unklar, bestätigt und abgelehnt", () => {
    expect(
      totalsOf([
        finding("open", 0.1), finding("open", 0.2), finding("open", null), finding("unclear", 264),
        finding("confirmed", 500, { confirmedAmount: 450.5 }), finding("confirmed", null), finding("rejected", 999),
      ]),
    ).toMatchObject({ open: 3, openAmount: 0.3, openWithoutAmount: 1, unclear: 1, unclearAmount: 264, confirmed: 2, confirmedAmount: 450.5, rejected: 1 });
  });

  it("zählt „zu viel berechnet“ nie als Zusatzleistung", () => {
    const totals = totalsOf([finding("open", 100, { direction: "overbilled" }), finding("confirmed", 80, { direction: "overbilled" })]);
    expect(totals).toMatchObject({ open: 1, openAmount: 0, confirmed: 0, confirmedAmount: 0, corrections: 1, correctionAmount: 80 });
    expect(signedAmount(finding("confirmed", 80, { direction: "overbilled" }))).toBe(-80);
    expect(signedAmount(finding("confirmed", 80, { confirmedAmount: null }))).toBeNull();
  });
});

describe("Projektübersicht", () => {
  it("ordnet zu und sortiert nach offenem Betrag, Archiv ans Ende", () => {
    const summaries = summarizeProjects(
      [project("a"), project("b"), project("alt", { status: "archived" }), project("neu", { updatedAt: "2026-12-09T10:00:00Z" })],
      [document("offer", 100, { projectId: "b" })],
      [finding("open", 50, { projectId: "b" }), finding("open", 900, { projectId: "alt" })],
    );
    expect(summaries.sort(byUrgency).map((entry) => entry.project.id)).toEqual(["b", "neu", "a", "alt"]);
    expect(summaries[0]?.documents).toHaveLength(1);
  });

  it("fasst Belege zusammen und erkennt eine veraltete Prüfung", () => {
    const documents = [document("change", 100.1), document("email", null), document("invoice", 5)];
    expect(chainLink(documents, ["change", "email"])).toMatchObject({ net: 100.1, hours: null });
    expect(chainLink(documents, ["change", "email"]).documents).toHaveLength(2);
    expect(chainLink(documents, ["offer"])).toEqual({ documents: [], net: null, hours: null });
    expect(isOutdated(project("p"), documents)).toBe(false);
    expect(isOutdated(project("p", { lastReviewedAt: "2026-11-30T10:00:00Z" }), documents)).toBe(true);
    expect(isOutdated(project("p", { lastReviewedAt: "2026-12-02T10:00:00Z" }), documents)).toBe(false);
  });
});

describe("activityText", () => {
  const text = (type: Parameters<typeof activityText>[0]["type"], payload: Record<string, string | number | null>) =>
    activityText({ id: "a", companyId: "c", projectId: null, actorId: null, createdAt: "", type, payload });

  it("schreibt ganze Sätze", () => {
    expect(text("finding_decided", { title: "Folierung", status: "confirmed", amount: 480 }).replace(/\u00a0/g, " ")).toBe("hat „Folierung“ bestätigt (480,00 €)");
    expect(text("finding_decided", { title: "Folierung", status: "unclear", amount: null })).toBe("hat „Folierung“ als unklar markiert");
    expect(text("analysis_finished", { findings: 1 })).toBe("hat eine Prüfung gestartet: 1 Hinweis gefunden");
    expect(text("analysis_finished", { findings: 0 })).toContain("keine neuen Hinweise");
    expect(text("project_status_changed", { name: "Kita", status: "paused" })).toBe("hat „Kita“ auf „Pausiert“ gesetzt");
    expect(text("document_added", { name: "a.pdf", kind: "offer" })).toBe("hat „a.pdf“ hochgeladen (Angebot)");
  });

  it("fasst Uploads derselben Person zusammen", () => {
    const upload = (id: string, minutes: number, actorId = "a") => ({
      id, companyId: "c", projectId: "p", actorId, type: "document_added" as const, payload: { name: `${id}.pdf`, kind: "offer" },
      createdAt: new Date(Date.UTC(2026, 11, 1, 10, minutes)).toISOString(),
    });
    const grouped = groupActivities([upload("4", 40), upload("3", 30), upload("2", 20, "b"), upload("1", 10, "b")]);
    expect(grouped.map(activityText)).toEqual(["hat 2 Dokumente hochgeladen", "hat 2 Dokumente hochgeladen"]);
    expect(groupActivities([upload("1", 10)]).map(activityText)).toEqual(["hat „1.pdf“ hochgeladen (Angebot)"]);
  });
});
