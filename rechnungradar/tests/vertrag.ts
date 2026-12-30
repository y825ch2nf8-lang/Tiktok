import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { classifyDocument, extractFacts } from "@/analysis/facts";
import type { ProjectInput, Repository } from "@/data/repository";
import type { DocumentKind } from "@/domain/types";
import { extractDocument } from "@/extraction";
import { MIME_TYPES } from "@/extraction/file-check";

const project: ProjectInput = {
  name: "Kita Wolkenburg", customerName: "Gemeinde Wolkenburg", description: "", startDate: "2026-10-12", status: "active", hourlyRate: null,
};

async function readSample(path: string) {
  const data = new Uint8Array(readFileSync(`public/beispiele/${path}`));
  const fileName = path.split("/").pop() ?? path;
  const extracted = await extractDocument({ name: fileName, data });
  const kind: DocumentKind = classifyDocument(fileName, extracted.text);
  const mimeType = MIME_TYPES[(fileName.split(".").pop() ?? "txt") as keyof typeof MIME_TYPES];
  return { data, fileName, extracted, kind, mimeType };
}

/**
 * Derselbe Ablauf für Demo und Supabase. So kann die Demo nichts versprechen, was das echte Produkt nicht hält.
 */
export function repositoryContract(name: string, create: () => Promise<Repository>): void {
  describe(`${name}: kompletter Ablauf`, () => {
    let repository: Repository;
    let companyId: string;
    let projectId: string;

    const upload = async (path: string) => {
      const { data, fileName, extracted, kind, mimeType } = await readSample(path);
      return repository.addDocument(companyId, {
        projectId, kind, fileName, mimeType, sizeBytes: data.length, file: new Blob([data], { type: mimeType }),
        text: extracted.text, extractionStatus: extracted.status, extractionNote: extracted.note, facts: extractFacts(kind, extracted.text),
      });
    };

    beforeAll(async () => {
      repository = await create();
      companyId = await repository.createCompany("Vertragstest GmbH");
      projectId = await repository.createProject(companyId, project);
    });

    it("legt Unternehmen und Projekt an und ändert beides", async () => {
      const session = await repository.loadSession();
      expect(session.memberships.find((entry) => entry.company.id === companyId)).toMatchObject({ role: "owner", company: { name: "Vertragstest GmbH", projectsPlus: true } });
      await repository.updateCompany(companyId, { projectsPlus: false });
      await repository.updateProject(projectId, { ...project, name: "Kita Neu", status: "paused", hourlyRate: 61.5 });
      expect((await repository.listProjects(companyId))[0]).toMatchObject({ name: "Kita Neu", status: "paused", hourlyRate: 61.5, startDate: "2026-10-12", lastReviewedAt: null, createdBy: session.user.id });
      expect((await repository.loadSession()).memberships.find((entry) => entry.company.id === companyId)?.company.projectsPlus).toBe(false);
    });

    it("lehnt eine Prüfung ohne genug Dokumente verständlich ab", async () => {
      await expect(repository.runAnalysis(projectId)).rejects.toThrow(/Es fehlt ein Angebot/);
    });

    it("speichert echte Dateien samt Text und Eckdaten", async () => {
      const id = await upload("kita/Angebot_AN-2026-126.pdf");
      await upload("kita/Schlussrechnung_RE-2026-211.pdf");
      await upload("kita/Stundennachweis_Kita.xlsx");
      await upload("kita/E-Mail_Spiegel_und_Leitung.eml");
      const documents = await repository.listDocuments(companyId);
      expect(documents.map((entry) => entry.kind)).toEqual(["offer", "invoice", "timesheet", "email"]);
      expect(documents[0]).toMatchObject({ id, hasFile: true, extractionStatus: "done", facts: { documentNumber: "AN-2026-126", netTotal: 12454, itemCount: 6 } });
      expect(documents[0]).not.toHaveProperty("text");
      expect(await repository.getDocumentText(id)).toContain("Klemmschutz an Türen montieren");
      const file = await repository.getDocumentFile(id);
      expect(new Uint8Array(await file.arrayBuffer()).slice(0, 5)).toEqual(new TextEncoder().encode("%PDF-"));
    });

    it("findet die eingebauten Abweichungen", async () => {
      const outcome = await repository.runAnalysis(projectId);
      expect(outcome).toMatchObject({ newFindings: 4, notice: null, run: { engine: "rules", documentCount: 4, findingCount: 4 } });
      const findings = await repository.listFindings(companyId);
      expect(findings.map((entry) => entry.amount).sort()).toEqual([272, 512, 649, null].sort());
      expect(findings.every((entry) => entry.status === "open" && entry.evidence.length > 0)).toBe(true);
      expect((await repository.listProjects(companyId))[0]?.lastReviewedAt).toBeTruthy();
      expect((await repository.listRuns(companyId))[0]?.id).toBe(outcome.run.id);
    });

    it("behält Entscheidungen bei einer neuen Prüfung", async () => {
      const before = await repository.listFindings(companyId);
      const [first, second] = before;
      if (!first || !second) throw new Error("Hinweise fehlen");
      await repository.decideFinding(first.id, { status: "confirmed", confirmedAmount: 123.45, decisionNote: "Mit Kunde geklärt" });
      await repository.decideFinding(second.id, { status: "rejected", confirmedAmount: 99, decisionNote: "" });
      const outcome = await repository.runAnalysis(projectId);
      expect(outcome.newFindings).toBe(2);
      const after = await repository.listFindings(companyId);
      expect(after).toHaveLength(4);
      for (const entry of after.filter((item) => item.status === "open")) {
        expect(entry.createdAt).toBe(before.find((old) => old.title === entry.title)?.createdAt);
      }
      const me = (await repository.loadSession()).user.id;
      expect(after.find((entry) => entry.id === first.id)).toMatchObject({ status: "confirmed", confirmedAmount: 123.45, decisionNote: "Mit Kunde geklärt", decidedBy: me });
      expect(after.find((entry) => entry.id === second.id)).toMatchObject({ status: "rejected", confirmedAmount: null });
      await repository.decideFinding(second.id, { status: "open", confirmedAmount: null, decisionNote: "egal" });
      expect((await repository.listFindings(companyId)).find((entry) => entry.id === second.id)).toMatchObject({ status: "open", decidedBy: null, decidedAt: null, decisionNote: "" });
    });

    it("ergänzt Text von Hand, etwa bei einem Scan", async () => {
      const id = await repository.addDocument(companyId, {
        projectId, kind: "other", fileName: "Notiz", mimeType: "text/plain", sizeBytes: 0, file: null, text: "",
        extractionStatus: "no_text", extractionNote: "Scan", facts: extractFacts("other", ""),
      });
      await repository.updateDocument(id, { kind: "change", text: "Nachtrag 1\n1  Spiegel  2 Stk  80,00 €  160,00 €", facts: extractFacts("change", "Nachtrag 1\n1  Spiegel  2 Stk  80,00 €  160,00 €") });
      expect((await repository.listDocuments(companyId)).find((entry) => entry.id === id)).toMatchObject({
        kind: "change", hasFile: false, extractionStatus: "done", extractionNote: null, facts: { netTotal: 160 },
      });
      await expect(repository.getDocumentFile(id)).rejects.toThrow(/keine Originaldatei/);
      await repository.deleteDocument(id);
      expect(await repository.listDocuments(companyId)).toHaveLength(4);
    });

    it("verwaltet Aufgaben und Termine", async () => {
      const me = (await repository.loadSession()).user.id;
      const input = { projectId, findingId: null, title: "Aufmaß holen", description: "", status: "open" as const, priority: "high" as const, dueDate: "2026-12-31", assigneeId: me };
      const task = await repository.createTask(companyId, input);
      await repository.updateTask(task, { ...input, status: "done" });
      expect((await repository.listTasks(companyId))[0]).toMatchObject({ id: task, status: "done", dueDate: "2026-12-31", assigneeId: me });
      expect((await repository.listTasks(companyId))[0]?.completedAt).toBeTruthy();
      await repository.updateTask(task, { ...input, status: "open", assigneeId: null });
      expect((await repository.listTasks(companyId))[0]).toMatchObject({ completedAt: null, assigneeId: null });
      await repository.deleteTask(task);
      expect(await repository.listTasks(companyId)).toEqual([]);

      const event = { projectId: null, kind: "deadline" as const, title: "Abnahme", date: "2027-01-15", time: "09:30", note: "" };
      const id = await repository.createEvent(companyId, event);
      await repository.updateEvent(id, { ...event, projectId, time: null });
      expect((await repository.listEvents(companyId))[0]).toMatchObject({ id, projectId, title: "Abnahme", date: "2027-01-15", time: null });
      await repository.deleteEvent(id);
      expect(await repository.listEvents(companyId)).toEqual([]);
    });

    it("lädt ins Team ein und widerruft", async () => {
      const token = await repository.createInvitation(companyId, { email: "neu@example.com", role: "member" });
      expect(token).toMatch(/^[0-9a-f]{48}$/);
      const [invitation] = await repository.listInvitations(companyId);
      expect(invitation).toMatchObject({ email: "neu@example.com", role: "member" });
      expect(JSON.stringify(invitation)).not.toContain(token);
      await repository.revokeInvitation(invitation?.id ?? "");
      expect(await repository.listInvitations(companyId)).toEqual([]);
      const me = (await repository.loadSession()).user.id;
      await expect(repository.removeMember(companyId, me)).rejects.toThrow(/mindestens einen Inhaber/);
    });

    it("protokolliert, was passiert ist", async () => {
      const types = (await repository.listActivities(companyId, 40)).map((entry) => entry.type);
      expect(types).toEqual(expect.arrayContaining(["project_created", "project_status_changed", "document_added", "document_deleted", "analysis_finished", "finding_decided", "task_created", "task_completed"]));
      expect(await repository.listActivities(companyId, 3)).toHaveLength(3);
    });

    it("meldet gelöschte Einträge verständlich", async () => {
      const missing = "00000000-0000-4000-8000-000000000000";
      await expect(repository.updateProject(missing, project)).rejects.toThrow(/gelöscht/);
      await expect(repository.deleteProject(missing)).rejects.toThrow(/nicht gefunden/);
      await expect(repository.getDocumentText(missing)).rejects.toThrow(/nicht gefunden/);
    });

    it("löscht Projekt und Unternehmen mit allem, was dazugehört", async () => {
      const [document] = await repository.listDocuments(companyId);
      await repository.deleteProject(projectId);
      expect(await repository.listProjects(companyId)).toEqual([]);
      expect(await repository.listDocuments(companyId)).toEqual([]);
      expect(await repository.listFindings(companyId)).toEqual([]);
      await expect(repository.getDocumentFile(document?.id ?? "")).rejects.toThrow();
      expect((await repository.listActivities(companyId, 1))[0]).toMatchObject({ type: "project_deleted", payload: { name: "Kita Neu" } });
      await repository.deleteCompany(companyId);
      expect((await repository.loadSession()).memberships.some((entry) => entry.company.id === companyId)).toBe(false);
    });
  });
}
