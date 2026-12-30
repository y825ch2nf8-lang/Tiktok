import { describe, expect, it } from "vitest";
import { parseTimesheet } from "@/analysis/hours";

describe("parseTimesheet", () => {
  it("summiert die Stundenspalte einer Excel-Tabelle", () => {
    const sheet = parseTimesheet(
      [
        "Stundennachweis Regie",
        "Datum\tMitarbeiter\tTätigkeit\tStunden",
        "18.08.2026\tM. Krüger\tEstrich ausgleichen\t4,5",
        "19.08.2026\tM. Krüger\tRohrleitung versetzen\t3",
        "20.08.2026\tT. Okafor\tRohrleitung versetzen\t4",
        "Summe\t\t\t11,5",
      ].join("\n"),
    );
    expect(sheet.total).toBe(11.5);
    expect(sheet.billable).toBe(11.5);
    expect(sheet.classified).toBe(true);
    expect(sheet.rows).toHaveLength(3);
    expect(sheet.rows[0]).toMatchObject({ activity: "Estrich ausgleichen", hours: 4.5 });
    expect(sheet.statedTotal).toBe(11.5);
  });

  it("trennt Regie von Festpreis über die Spalte Art", () => {
    const sheet = parseTimesheet(
      [
        "Datum\tTätigkeit\tArt\tStd.",
        "01.10.2026\tWände stellen\tFestpreis\t8",
        "02.10.2026\tBleieinlage einbauen\tRegie\t6",
        "05.10.2026\tLeitungen umlegen\tRegie\t2,5",
      ].join("\n"),
    );
    expect(sheet.total).toBe(16.5);
    expect(sheet.billable).toBe(8.5);
    expect(sheet.classified).toBe(true);
  });

  it("macht kenntlich, wenn die Einordnung fehlt", () => {
    const sheet = parseTimesheet("Datum\tTätigkeit\tStunden\n01.10.2026\tWände stellen\t8");
    expect(sheet).toMatchObject({ total: 8, billable: 8, classified: false });
  });

  it("liest auch einfache Textzeilen", () => {
    const sheet = parseTimesheet(
      "Regiebericht\n12.09.2026 Kabelkanal nachgerüstet 3,5 Std.\n13.09.2026 Wand geöffnet 2 Std.\nGesamt 5,5 Std.",
    );
    expect(sheet.total).toBe(5.5);
    expect(sheet.rows).toHaveLength(2);
  });

  it("meldet eine falsche Summe im Beleg", () => {
    const sheet = parseTimesheet("Tätigkeit\tStunden\nA montieren\t4\nB montieren\t3\nSumme\t9");
    expect(sheet.total).toBe(7);
    expect(sheet.statedTotal).toBe(9);
  });

  it("kommt mit Text ohne Stunden zurecht", () => {
    expect(parseTimesheet("Kein Nachweis vorhanden").total).toBeNull();
  });
});

describe("parseTimesheet: ganzer Beleg ist Regie", () => {
  it("zählt alle Zeilen, auch wenn nur eine das Wort „zusätzlich“ enthält", () => {
    const sheet = parseTimesheet(
      "Stundennachweis Regiearbeiten Café\n\nDatum\tTätigkeit\tStunden\n01.12.2026\tAltboden ausgleichen\t5\n02.12.2026\tZusätzliche Unterkonstruktion\t4",
    );
    expect(sheet).toMatchObject({ total: 9, billable: 9, classified: true });
  });

  it("lässt ausdrücklich enthaltene Zeilen trotzdem weg", () => {
    const sheet = parseTimesheet("Regiebericht\nTätigkeit\tStunden\nLeitung versetzen\t3\nMontage laut Angebot\t5");
    expect(sheet.billable).toBe(3);
  });

  it("liest Uhrzeiten und PDF-Spalten mit Leerzeichen", () => {
    const sheet = parseTimesheet("Stundenzettel Regie\nDatum   Tätigkeit   Stunden\n01.12.2026   Estrich ausgleichen   4:30\n02.12.2026   Rohr versetzen   2,5");
    expect(sheet.total).toBe(7);
  });
});
