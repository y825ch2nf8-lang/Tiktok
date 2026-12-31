import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chainOf, kindsText } from "@/domain/chain";
import type { DocumentFacts, DocumentKind, ProjectDocument } from "@/domain/types";
import { SAMPLE_DOCUMENTS } from "@/features/documents/sample-documents";

const document = (kind: DocumentKind, facts: Partial<DocumentFacts> = {}, extra: Partial<ProjectDocument> = {}): ProjectDocument => ({
  id: `${kind}-${Math.random()}`, companyId: "c", projectId: "p", kind, fileName: "Datei.pdf", mimeType: "", sizeBytes: 1, extractionStatus: "done", extractionNote: null,
  facts: { documentNumber: null, documentDate: null, netTotal: null, itemCount: 0, hours: null, ...facts }, hasFile: true, uploadedBy: null, createdAt: "2026-12-01T10:00:00Z", ...extra,
});
const entry = (documents: ProjectDocument[], key: string) => chainOf(documents).find((group) => group.key === key);

describe("Was in den Vergleich eingeht", () => {
  it("nennt die Dokumente beim Namen, in Einzahl und Mehrzahl", () => {
    expect(kindsText([])).toBe("");
    expect(kindsText(["offer"])).toBe("1 Angebot");
    expect(kindsText(["change", "email", "email"])).toBe("1 Änderung und 2 E-Mails");
    expect(kindsText(["offer", "email", "email", "invoice"])).toBe("1 Angebot, 2 E-Mails und 1 Rechnung");
  });

  it("zählt Angebot und Auftrag nicht doppelt", () => {
    const agreed = entry([document("offer", { netTotal: 1000, itemCount: 7 }), document("order", { netTotal: 1000 })], "agreed");
    expect(agreed).toMatchObject({ value: "1.000,00\u00a0€", compared: "1 Angebot und 1 Auftrag, 7 Positionen" });
    expect(entry([document("order", { netTotal: 800 })], "agreed")).toMatchObject({ value: "800,00\u00a0€", compared: "1 Auftrag" });
  });

  it("zeigt bei Stunden die Stunden", () => {
    expect(entry([document("timesheet", { hours: 22.5, itemCount: 4 })], "hours")).toMatchObject({ value: "22,5 Stunden", compared: "1 Stundennachweis, 22,5 Stunden" });
  });

  it("behauptet nichts über Dokumente, die nicht lesbar waren", () => {
    const billed = entry([document("invoice", {}, { extractionStatus: "failed" })], "billed");
    expect(billed?.documents).toHaveLength(1);
    expect(billed?.compared).toBeNull();
    expect(chainOf([]).every(({ compared, value, documents }) => compared === null && value === null && documents.length === 0)).toBe(true);
  });
});

it("liefert die Beispieldokumente mit, die die Demo anbietet", () => {
  expect(SAMPLE_DOCUMENTS.filter((name) => !existsSync(`public/beispiele/kita/${name}`))).toEqual([]);
});
