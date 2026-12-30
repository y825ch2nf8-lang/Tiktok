import { describe, expect, it } from "vitest";
import { matchesSearch } from "@/lib/search";

describe("Suche", () => {
  it.each([
    ["Büro Müller", "mueller"],
    ["Büro Müller", "Müller"],
    ["Büro Müller", "muller büro"],
    ["Buero Mueller", "Müller"],
    ["Neue Straße 5", "neu strasse"],
    ["Neue Straße 5", "Straße"],
    ["Gastraum Café Morgenrot", "cafe"],
    ["Cafe Morgenrot", "Café"],
    ["Bu\u0308ro_Plan.pdf", "büro"],
    ["Büro_Plan.pdf", "Bu\u0308ro"],
    ["Beliebig", "  "],
  ])("„%s“ passt zu „%s“", (text, query) => expect(matchesSearch(text, query)).toBe(true));

  it.each([
    ["Büro Müller", "Meier"],
    ["Büro Müller", "Müller Meier"],
  ])("„%s“ passt nicht zu „%s“", (text, query) => expect(matchesSearch(text, query)).toBe(false));
});
