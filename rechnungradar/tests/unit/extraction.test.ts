import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { extractFacts } from "@/analysis/facts";
import { parseTimesheet } from "@/analysis/hours";
import { parseLineItems } from "@/analysis/line-items";
import { extractDocument } from "@/extraction";
import { checkFile, MAX_FILE_BYTES, safeFileName } from "@/extraction/file-check";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url))));

const extract = (name: string, data = fixture(name)) => extractDocument({ name, data });

describe("Word auslesen", () => {
  it("liest Absätze, Kopfzeile und Tabellen mit Spalten", async () => {
    const result = await extract("auftrag.docx");
    expect(result.status).toBe("done");
    expect(result.text).toContain("Auftragsnummer: AB-2026-041");
    expect(result.text).toContain("Beispielbetrieb GmbH, Musterstadt");
    expect(result.text).toContain("Regiestunden werden mit 58,00 €/Std. berechnet & separat <nachgewiesen>.");
    expect(result.text).toContain("Wandfliesen verlegen 30x60\t28\tm²\t64,00 €\t1.792,00 €");

    const items = parseLineItems(result.text);
    expect(items.map((item) => item.total)).toEqual([1850, 1792, 540]);
    expect(extractFacts("order", result.text)).toMatchObject({
      documentNumber: "AB-2026-041",
      documentDate: "2026-07-21",
      netTotal: 4182,
      itemCount: 3,
    });
  });
});

describe("Excel auslesen", () => {
  it("liest Datum, Zahlen, Lücken und Uhrzeiten richtig", async () => {
    const result = await extract("stunden.xlsx");
    expect(result.status).toBe("done");
    expect(result.text).toContain("18.08.2026\tM. Krüger\tEstrich ausgleichen\t4,5");
    // Leere Zelle darf die Spalten nicht verschieben.
    expect(result.text).toContain("19.08.2026\t\tRohrleitung versetzen\t7");
    expect(result.text).toContain("Kabelkanal nachrüsten\t3:30");
    expect(parseTimesheet(result.text).total).toBe(15);
  });

  it("liest ausgeblendete Blätter nicht mit und sagt das", async () => {
    const result = await extract("stunden.xlsx");
    expect(result.text).not.toContain("GEHEIMER AUFSCHLAG");
    expect(result.note).toContain("ausgeblendet");
  });
});

describe("PDF auslesen", () => {
  it("setzt Tabellenzeilen aus einzelnen Textstücken wieder zusammen", async () => {
    const result = await extract("angebot.pdf");
    expect(result.status).toBe("done");
    const items = parseLineItems(result.text);
    expect(items).toHaveLength(3);
    expect(items[1]).toMatchObject({
      position: "2",
      description: "Wandfliesen verlegen 30x60",
      quantity: 28,
      unit: "m²",
      unitPrice: 64,
      total: 1792,
    });
    expect(items[2]?.details).toContain("Fabrikat nach Wahl");
    expect(result.text).toContain("58,00 €/Std."); // zweite Seite
    expect(extractFacts("offer", result.text)).toMatchObject({
      documentNumber: "AN-2026-041",
      documentDate: "2026-07-14",
      netTotal: 4182,
    });
  });

  it("sagt verständlich, wenn ein PDF nur ein Bild ist", async () => {
    const result = await extract("scan.pdf");
    expect(result.status).toBe("no_text");
    expect(result.note).toMatch(/Scan/);
  });

  it("sagt verständlich, wenn ein PDF gesperrt ist", async () => {
    const result = await extract("gesperrt.pdf");
    expect(result.status).toBe("failed");
    expect(result.note).toMatch(/Passwort/);
  });

  it("stürzt bei einer beschädigten Datei nicht ab", async () => {
    const broken = fixture("angebot.pdf").slice(0, 300);
    const result = await extract("angebot.pdf", broken);
    expect(result.status).not.toBe("done");
    expect(result.note).toBeTruthy();
  });
});

describe("E-Mail und Text auslesen", () => {
  it("liest .eml mit Umlauten im Betreff und umbrochenem Text", async () => {
    const result = await extract("email.eml");
    expect(result.status).toBe("done");
    expect(result.text).toContain("Betreff: Bad: Steckdose und Tür");
    expect(result.text).toContain("Von: Sabine Lindner");
    expect(result.text).toContain("könnten Sie bitte zusätzlich eine zweite Steckdose am Waschtisch setzen?");
  });

  it("liest Textdateien, auch mit alter Windows-Kodierung", async () => {
    expect((await extract("notiz.txt", strToU8("Zusätzliche Tür"))).text).toBe("Zusätzliche Tür");
    const latin1 = Uint8Array.from("Zusätzliche Tür", (char) => char.charCodeAt(0));
    expect((await extract("notiz.txt", latin1)).text).toBe("Zusätzliche Tür");
  });
});

describe("checkFile", () => {
  const pdf = fixture("angebot.pdf");

  it("nimmt erlaubte Dateien an und bestimmt den Typ am Inhalt", () => {
    expect(checkFile("Angebot.PDF", pdf)).toMatchObject({ ok: true, type: "pdf", mimeType: "application/pdf" });
    expect(checkFile("auftrag.docx", fixture("auftrag.docx"))).toMatchObject({ ok: true, type: "docx" });
    expect(checkFile("stunden.xlsx", fixture("stunden.xlsx"))).toMatchObject({ ok: true, type: "xlsx" });
  });

  it.each([
    ["leer.pdf", new Uint8Array(), /leer/],
    ["programm.exe", strToU8("MZ"), /nicht unterstützt/],
    ["alt.doc", Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0), /\.docx/],
    ["alt.xls", Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0), /\.xlsx/],
    ["makro.xlsm", fixture("stunden.xlsx"), /Makros/],
    ["getarnt.pdf", strToU8("<html><script>alert(1)</script>"), /kein PDF/],
    ["getarnt.docx", strToU8("nur Text"), /kein Word/],
    ["getauscht.docx", fixture("stunden.xlsx"), /kein Word/],
    ["ohne-endung", pdf, /Endung/],
  ])("lehnt %s mit klarer Meldung ab", (name, data, message) => {
    const result = checkFile(name, data);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(message);
  });

  it("begrenzt die Größe", () => {
    const large = new Uint8Array(MAX_FILE_BYTES + 1);
    large.set(strToU8("%PDF-1.7"));
    const result = checkFile("riesig.pdf", large);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/höchstens 20 MB/);
  });

  it("wehrt Zip-Bomben ab", async () => {
    const bomb = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "word/document.xml": new Uint8Array(80 * 1024 * 1024),
    });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    const result = await extract("bombe.docx", bomb);
    expect(result.status).toBe("failed");
    expect(result.note).toMatch(/entpackt zu groß/);
  });
});

describe("safeFileName", () => {
  it.each([
    ["../../etc/passwd.pdf", "passwd.pdf"],
    ["C:\\Temp\\Angebot Müller & Söhne.pdf", "Angebot-Mueller-Soehne.pdf"],
    ["Größe\u0000\n.docx", "Groesse.docx"],
    ["....pdf", "dokument.pdf"],
    [`${"a".repeat(300)}.pdf`, `${"a".repeat(80)}.pdf`],
  ])("macht aus %j einen sicheren Namen", (input, expected) => {
    expect(safeFileName(input)).toBe(expected);
  });
});
