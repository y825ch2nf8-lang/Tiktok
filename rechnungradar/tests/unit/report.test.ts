import { describe, expect, it } from "vitest";
import { agendaEntries, buildAgenda } from "@/domain/agenda";
import { dueGroup, endOfWeek, groupByDue } from "@/domain/due";
import { lastMonths, monthlyFigures, monthOf, periodReport, periodText, reportPeriods } from "@/domain/report";
import { summarizeProjects } from "@/domain/stats";
import type { AnalysisRun, Finding, Project, ProjectEvent, Task } from "@/domain/types";

const project = (id: string): Project => ({
  id, companyId: "c", name: id, customerName: "Kunde", description: "", startDate: null, status: "active", hourlyRate: null,
  createdBy: null, createdAt: "2026-01-01T10:00:00Z", updatedAt: "2026-01-01T10:00:00Z", lastReviewedAt: null,
});
const finding = (id: string, change: Partial<Finding>): Finding => ({
  id, companyId: "c", projectId: "a", runId: "r", engine: "rules", category: "unbilled_extra", title: id, whatFound: "", whyNotable: "", evidence: [],
  amount: 100, amountBasis: "", direction: "underbilled", confidence: 80, confidenceReason: "", status: "open", confirmedAmount: null, decisionNote: "",
  decidedBy: null, decidedAt: null, createdAt: "2026-11-10T10:00:00Z", ...change,
});
const run = (projectId: string, finishedAt: string): AnalysisRun => ({
  id: `${projectId}-${finishedAt}`, companyId: "c", projectId, engine: "rules", model: null, documentCount: 2, findingCount: 1, notes: [], startedBy: null, finishedAt,
});
const task = (id: string, change: Partial<Task>): Task => ({
  id, companyId: "c", projectId: "a", findingId: null, title: id, description: "", status: "open", priority: "medium", dueDate: null, assigneeId: null,
  createdAt: "2026-01-01T10:00:00Z", completedAt: null, ...change,
});

describe("Berichte", () => {
  const summaries = summarizeProjects(
    [project("a"), project("b")],
    [],
    [
      finding("im November gefunden, im Dezember bestätigt", { status: "confirmed", confirmedAmount: 80.1, decidedAt: "2026-12-03T10:00:00Z" }),
      finding("abgelehnt", { amount: 50.2, status: "rejected", decidedAt: "2026-11-12T10:00:00Z", category: "extra_hours" }),
      finding("ohne Betrag", { amount: null, createdAt: "2026-12-01T10:00:00Z", projectId: "b" }),
      finding("zu viel berechnet", { amount: 30, direction: "overbilled", status: "confirmed", confirmedAmount: 30, decidedAt: "2026-12-04T10:00:00Z" }),
    ],
  );
  const runs = [run("a", "2026-11-10T09:00:00Z"), run("a", "2026-11-20T09:00:00Z"), run("b", "2026-12-01T09:00:00Z")];

  it("zählt Gefundenes nach Funddatum und Bestätigtes nach Entscheidungsdatum", () => {
    expect(monthlyFigures(summaries, runs, ["2026-10", "2026-11", "2026-12"])).toEqual([
      { month: "2026-10", reviewed: 0, found: 0, foundAmount: 0, confirmed: 0, confirmedAmount: 0 },
      { month: "2026-11", reviewed: 1, found: 3, foundAmount: 150.2, confirmed: 0, confirmedAmount: 0 },
      { month: "2026-12", reviewed: 1, found: 1, foundAmount: 0, confirmed: 1, confirmedAmount: 80.1 },
    ]);
  });

  it("fasst einen Zeitraum zusammen und zählt ein Projekt nur einmal", () => {
    const report = periodReport(summaries, runs, ["2026-11", "2026-12"]);
    expect(report.reviewed.map(({ summary, found, confirmedAmount }) => [summary.project.id, found, confirmedAmount])).toEqual([["b", 1, 0], ["a", 3, 80.1]]);
    expect(report.byCategory).toEqual([
      { category: "unbilled_extra", count: 3, amount: 100 },
      { category: "extra_hours", count: 1, amount: 50.2 },
    ]);
    expect(report).toMatchObject({ foundAmount: 150.2, confirmedAmount: 80.1, correctionAmount: 30 });
    expect(report.confirmed).toHaveLength(1);
  });

  it("bildet Monate über den Jahreswechsel und benennt Zeiträume", () => {
    const now = new Date(2027, 0, 31, 12);
    expect(lastMonths(3, now)).toEqual(["2026-11", "2026-12", "2027-01"]);
    const periods = reportPeriods(now);
    expect(periods).toHaveLength(14);
    expect(periods[2]).toMatchObject({ key: "2027-01", label: "Januar 2027" });
    expect(periods.map(periodText).slice(0, 3)).toEqual(["August 2026 bis Januar 2027", "Februar 2026 bis Januar 2027", "Januar 2027"]);
  });

  it("ordnet Zeitpunkte dem Kalendermonat des Geräts zu", () => {
    expect(monthOf(new Date(2026, 11, 31, 23, 59).toISOString())).toBe("2026-12");
    expect(monthOf(new Date(2027, 0, 1, 0, 1).toISOString())).toBe("2027-01");
  });
});

describe("Fälligkeit", () => {
  it.each([
    ["2026-12-29", "overdue"],
    ["2026-12-30", "today"],
    ["2027-01-03", "week"],
    ["2027-01-04", "later"],
    [null, "none"],
  ])("am Mittwoch, 30.12.2026 ist %s: %s", (date, group) => expect(dueGroup(date, "2026-12-30")).toBe(group));

  it("rechnet am Sonntag mit der kommenden Woche", () => {
    expect(endOfWeek("2027-01-03")).toBe("2027-01-10");
    expect(endOfWeek("2027-01-04")).toBe("2027-01-10");
  });

  it("sortiert nach Termin, dann nach Priorität", () => {
    const tasks = [
      task("später", { dueDate: "2027-02-01" }),
      task("heute normal", { dueDate: "2026-12-30" }),
      task("heute wichtig", { dueDate: "2026-12-30", priority: "high" }),
      task("ohne", {}),
    ];
    expect(groupByDue(tasks, "2026-12-30").map(({ group, tasks: own }) => [group, own.map(({ id }) => id)])).toEqual([
      ["today", ["heute wichtig", "heute normal"]],
      ["later", ["später"]],
      ["none", ["ohne"]],
    ]);
  });
});

describe("Termine und Fristen", () => {
  const event = (id: string, date: string, time: string | null = null, kind: ProjectEvent["kind"] = "appointment"): ProjectEvent => ({
    id, companyId: "c", projectId: null, kind, title: id, date, time, note: "", createdAt: "2026-01-01T10:00:00Z",
  });

  it("mischt Termine und Aufgaben, trennt Überfälliges von Vergangenem", () => {
    const entries = agendaEntries(
      [event("nachmittags", "2026-12-30", "15:00"), event("morgens", "2026-12-30", "08:00"), event("ganztägig", "2026-12-30"), event("alte Frist", "2026-12-01", null, "deadline"), event("bald", "2027-01-02")],
      [task("offen", { dueDate: "2026-12-20" }), task("erledigt", { dueDate: "2026-12-30", status: "done" }), task("ohne Termin", {}), task("weit weg", { dueDate: "2027-03-01" })],
    );
    const agenda = buildAgenda(entries, "2026-12-30");
    expect(agenda.overdue.map(({ id }) => id)).toEqual(["offen"]);
    expect(agenda.past.map(({ id }) => id)).toEqual(["alte Frist"]);
    expect(agenda.upcoming.map(({ group, entries: own }) => [group, own.map(({ id }) => id)])).toEqual([
      ["today", ["ganztägig", "morgens", "nachmittags"]],
      ["week", ["bald"]],
      ["later", ["weit weg"]],
    ]);
  });
});
