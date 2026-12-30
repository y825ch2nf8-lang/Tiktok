import { describe, expect, it } from "vitest";
import { parseGermanNumber } from "@/lib/numbers";
import { daysBetween, formatDue, formatEuro, formatRelative, roundCents, toIsoDate, fromIsoDate } from "@/lib/format";

describe("parseGermanNumber", () => {
  it.each([
    ["1.732,50", 1732.5],
    ["1.732,50 €", 1732.5],
    ["EUR 1.732,50", 1732.5],
    ["38,5", 38.5],
    ["12", 12],
    ["1.732", 1732],
    ["1.234.567", 1234567],
    ["1732.50", 1732.5],
    ["1,732.50", 1732.5],
    ["0,00", 0],
    ["-250,00", -250],
    ["−250,00", -250],
    ["100,00-", -100],
    ["1 732,50", 1732.5],
  ])("liest %s", (text, expected) => {
    expect(parseGermanNumber(text)).toBe(expected);
  });

  it.each(["", "abc", "30x60", "12,5 mm", "1,2,3", "14.07.2026", "€", "-"])(
    "lehnt „%s“ ab",
    (text) => {
      expect(parseGermanNumber(text)).toBeNull();
    },
  );
});

describe("Formatierung", () => {
  it("schreibt Beträge deutsch", () => {
    expect(formatEuro(1732.5).replace(/\u00a0/g, " ")).toBe("1.732,50 €");
  });

  it("rundet auf Cent ohne Gleitkommareste", () => {
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(-2.345)).toBe(-2.35);
  });

  it("zählt Tage über die Zeitumstellung hinweg richtig", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("wandelt Kalendertage verlustfrei hin und zurück", () => {
    expect(toIsoDate(fromIsoDate("2026-12-31"))).toBe("2026-12-31");
  });

  it("beschreibt Fälligkeiten", () => {
    expect(formatDue("2026-12-30", "2026-12-30")).toBe("heute");
    expect(formatDue("2026-12-31", "2026-12-30")).toBe("morgen");
    expect(formatDue("2026-12-27", "2026-12-30")).toBe("3 Tage überfällig");
    expect(formatDue("2026-12-29", "2026-12-30")).toBe("1 Tag überfällig");
  });

  it("beschreibt vergangene Zeitpunkte", () => {
    const now = new Date(2026, 11, 30, 12, 0, 0);
    expect(formatRelative(new Date(2026, 11, 30, 11, 59, 40).toISOString(), now)).toBe("gerade eben");
    expect(formatRelative(new Date(2026, 11, 30, 11, 40).toISOString(), now)).toBe("vor 20 Minuten");
    expect(formatRelative(new Date(2026, 11, 29, 23, 0).toISOString(), now)).toBe("gestern");
    expect(formatRelative(new Date(2026, 11, 20, 9, 0).toISOString(), now)).toBe("20.12.2026");
  });
});
