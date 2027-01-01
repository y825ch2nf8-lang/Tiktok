import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { DemoRepository } from "@/data/demo/demo-repository";
import { createDemoState } from "@/demo/create-state";
import { lastMonths, periodReport } from "@/domain/report";
import { summarizeProjects } from "@/domain/stats";
import { repositoryContract } from "../vertrag";

repositoryContract("Demo", async () => new DemoRepository({ aiAvailable: false }));

describe("Beispieldaten", () => {
  const state = createDemoState(new Date(2026, 11, 30, 9, 0));

  it("enthalten für jede geplante Entscheidung genau einen Hinweis", () => {
    const status = (project: string) => state.findings.filter((entry) => entry.projectId === `demo-${project}`).map((entry) => entry.status).sort();
    expect(status("kontor")).toEqual(["confirmed", "confirmed", "open", "open", "rejected", "unclear"]);
    expect(status("lindner")).toEqual(["confirmed", "confirmed", "confirmed", "rejected"]);
    expect(status("petersen")).toEqual(["confirmed", "confirmed", "rejected"]);
    expect(status("treppenhaus")).toEqual(["confirmed", "rejected"]);
    expect(status("albers")).toEqual(Array(7).fill("open"));
    expect(status("kita")).toEqual([]);
  });

  it("liegen nie in der Zukunft und sind eindeutig", () => {
    const now = new Date(2026, 11, 30, 9, 0).toISOString();
    expect(state.activities.every((entry) => entry.createdAt < now)).toBe(true);
    expect(state.findings.every((entry) => (entry.decidedAt ?? "") < now)).toBe(true);
    for (const list of [state.projects, state.documents, state.findings, state.tasks, state.events, state.activities]) {
      expect(new Set(list.map((entry) => entry.id)).size).toBe(list.length);
    }
  });

  it("zeigen im Bericht an jedem Tag dasselbe Bild, auch am Monatsanfang", () => {
    for (let month = 0; month < 12; month += 1) {
      const now = new Date(2027, month, 1, 9, 0);
      const { projects, documents, findings, runs } = createDemoState(now);
      const own = projects.filter((project) => project.companyId === "demo-berger");
      const report = periodReport(summarizeProjects(own, documents, findings), runs, lastMonths(6, now));
      expect([now.getMonth(), report.reviewed.length, report.confirmedAmount]).toEqual([month, 6, 4405]);
    }
  });

  it("bleiben nach dem Neuladen erhalten und lassen sich zurücksetzen", async () => {
    const id = await new DemoRepository().createProject("demo-berger", { name: "Bleibt", customerName: "K", description: "", startDate: null, status: "active", hourlyRate: null });
    const reopened = new DemoRepository();
    expect((await reopened.listProjects("demo-berger")).some((entry) => entry.id === id)).toBe(true);
    await reopened.deleteAccount();
    expect((await reopened.listProjects("demo-berger")).some((entry) => entry.id === id)).toBe(false);
  });
});
