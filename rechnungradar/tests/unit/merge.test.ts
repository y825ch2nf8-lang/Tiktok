import { describe, expect, it } from "vitest";
import { prepareFindings } from "@/analysis/merge";
import type { DraftFinding } from "@/analysis/types";

const mail = "Könnten Sie zusätzlich eine zweite Steckdose am Waschtisch setzen und die Tür versetzen? Vielen Dank.";
const texts = new Map([["mail", mail], ["angebot", "1 Fliesen 10 m² 50,00 € 500,00 €"]]);

const draft = (title: string, quote: string, extra: Partial<DraftFinding> = {}): DraftFinding => ({
  category: "unbilled_extra",
  title,
  whatFound: title,
  whyNotable: "",
  evidence: [{ documentId: "mail", quote, verified: true }],
  amount: null,
  amountBasis: "",
  direction: "underbilled",
  confidence: 60,
  confidenceReason: "",
  ...extra,
});

const socket = draft("Zweite Steckdose nicht berechnet", "zusätzlich eine zweite Steckdose am Waschtisch setzen");
const door = draft("Tür versetzen nicht berechnet", mail);

describe("prepareFindings", () => {
  it("lässt schon entschiedene Hinweise weg, auch bei anderem Zitat und Titel", () => {
    const again = draft("Zusätzliche Steckdose am Waschtisch fehlt", mail);
    expect(prepareFindings([{ engine: "openai", findings: [again] }], [socket], texts)).toEqual([]);
  });

  it("behält einen zweiten Hinweis aus demselben Satz", () => {
    const result = prepareFindings([{ engine: "rules", findings: [socket, door] }], [socket], texts);
    expect(result.map((finding) => finding.title)).toEqual(["Tür versetzen nicht berechnet"]);
  });

  it("führt KI und Regelprüfung ohne Dopplungen zusammen", () => {
    const position = draft("Fliesen fehlen", "1 Fliesen 10 m²", {
      category: "missing_position",
      evidence: [{ documentId: "angebot", quote: "1 Fliesen 10 m²", verified: true }],
    });
    const result = prepareFindings(
      [{ engine: "openai", findings: [draft("Steckdose am Waschtisch", "eine zweite Steckdose")] }, { engine: "rules", findings: [socket, position] }],
      [],
      texts,
    );
    expect(result.map((finding) => [finding.engine, finding.title])).toEqual([
      ["openai", "Steckdose am Waschtisch"],
      ["rules", "Fliesen fehlen"],
    ]);
  });

  it("verwechselt Hinweise nicht, die sich nur eine Nebenfundstelle teilen", () => {
    const total = { documentId: "angebot", quote: "500,00 €", verified: true };
    const a = draft("A", "eine zweite Steckdose", { evidence: [...socket.evidence, total] });
    const b = draft("B", "die Tür versetzen", { evidence: [{ documentId: "mail", quote: "die Tür versetzen", verified: true }, total] });
    expect(prepareFindings([{ engine: "openai", findings: [b] }], [a], texts)).toHaveLength(1);
  });

  it("vergibt stabile und eindeutige Kennungen", () => {
    const run = () => prepareFindings([{ engine: "rules", findings: [socket, { ...socket }, door] }], [], texts).map((finding) => finding.fingerprint);
    expect(new Set(run()).size).toBe(3);
    expect(run()).toEqual(run());
  });
});
