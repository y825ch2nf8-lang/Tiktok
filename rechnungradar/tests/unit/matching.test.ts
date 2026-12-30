import { describe, expect, it } from "vitest";
import { similarity, topicWords } from "@/analysis/matching";

describe("similarity", () => {
  it.each([
    ["Handtuchheizkörper liefern und anschließen", "Handtuchheizkörper"],
    ["Trockenbauwände einseitig beplankt", "Trockenbauwand, einseitig beplankt"],
    ["Netzwerkdose Cat 7 setzen", "Netzwerkdosen Cat.7"],
    ["Montage WC wandhängend inkl. Vorwandelement", "WC wandhängend mit Vorwandelement montiert"],
    ["Bodenbelag Vinyl verlegen", "Vinylboden verlegt"],
    ["Beleuchtete Wandnische in der Dusche", "Wandnische beleuchtet, Dusche"],
  ])("erkennt „%s“ und „%s“ als dieselbe Leistung", (a, b) => {
    expect(similarity(a, b)).toBeGreaterThanOrEqual(0.55);
  });

  it.each([
    ["Demontage Altbad inkl. Entsorgung", "Montage WC wandhängend"],
    ["Wandfliesen verlegen 30x60", "Bodenfliesen verlegen 60x60"],
    ["Malerarbeiten Decke", "Malerarbeiten Wände"],
    ["Handtuchheizkörper liefern und anschließen", "Waschtisch mit Unterschrank montieren"],
    ["Baureinigung", "Bauleitung"],
    ["Steckdosen setzen", "Netzwerkdosen setzen"],
    ["Schallschutztüren liefern und einbauen", "Akustikdecke liefern und einbauen"],
  ])("hält „%s“ und „%s“ auseinander", (a, b) => {
    expect(similarity(a, b)).toBeLessThan(0.55);
  });

  it("ist symmetrisch und für gleiche Texte 1", () => {
    const a = "Fußbodenheizung elektrisch";
    const b = "Elektrische Fußbodenheizung liefern";
    expect(similarity(a, b)).toBeCloseTo(similarity(b, a), 5);
    expect(similarity(a, a)).toBe(1);
  });
});

describe("topicWords", () => {
  it("findet die Hauptwörter einer Bitte", () => {
    expect(topicWords("Könnten Sie bitte zusätzlich eine zweite Steckdose am Waschtisch setzen?")).toEqual([
      "Steckdose",
      "Waschtisch",
    ]);
  });

  it("ignoriert Anrede, Wochentage und Büroalltag", () => {
    expect(topicWords("Außerdem möchte ich mich bei Ihnen für den Termin am Montag bedanken.")).toEqual([]);
  });
});
