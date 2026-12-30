import type { AnalysisEngine, Evidence, FindingCategory } from "@/domain/types";
import { similarity } from "./matching";
import { locateQuote } from "./quotes";
import type { DraftFinding } from "./types";

/** Die Teile eines Hinweises, an denen man ihn wiedererkennt. */
export interface ComparableFinding {
  category: FindingCategory;
  title: string;
  evidence: Evidence[];
  amount: number | null;
}

export interface PreparedFinding extends DraftFinding {
  engine: AnalysisEngine;
  /** Gleich bei jeder Prüfung, solange sich die Fundstelle nicht ändert. */
  fingerprint: string;
}

type Texts = ReadonlyMap<string, string>;

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

function overlaps(a: Evidence, b: Evidence, texts: Texts): boolean {
  if (a.documentId !== b.documentId) return false;
  const text = texts.get(a.documentId);
  const first = text === undefined ? null : locateQuote(text, a.quote);
  const second = text === undefined ? null : locateQuote(text, b.quote);
  if (!first || !second) return normalize(a.quote) === normalize(b.quote);
  return first.start < second.end && second.start < first.end;
}

/** 0 = verschieden, sonst je höher, desto ähnlicher. */
function likeness(a: ComparableFinding, b: ComparableFinding, texts: Texts): number {
  const [mainA] = a.evidence;
  const [mainB] = b.evidence;
  if (!mainA || !mainB) return 0;
  // Die Hauptfundstelle muss beim jeweils anderen vorkommen. Geteilte Nebenfundstellen reichen nicht.
  const samePassage =
    b.evidence.some((entry) => overlaps(mainA, entry, texts)) && a.evidence.some((entry) => overlaps(mainB, entry, texts));
  if (!samePassage) return 0;
  if (a.category !== b.category && a.amount !== null && b.amount !== null) {
    const difference = Math.abs(Math.abs(a.amount) - Math.abs(b.amount));
    if (difference > Math.max(1, Math.abs(a.amount) * 0.02)) return 0;
  }
  return 0.1 + similarity(a.title, b.title) + (a.category === b.category ? 0.2 : 0);
}

/**
 * Entfernt Hinweise, die es schon gibt. Jeder bekannte Hinweis deckt höchstens einen neuen ab:
 * Aus einem Satz mit zwei Wünschen dürfen zwei Hinweise entstehen.
 */
function withoutKnown(drafts: DraftFinding[], known: ComparableFinding[], texts: Texts): DraftFinding[] {
  const pairs = drafts.flatMap((draft, draftIndex) =>
    known.map((entry, knownIndex) => ({ draftIndex, knownIndex, score: likeness(draft, entry, texts) })),
  );
  const usedDrafts = new Set<number>();
  const usedKnown = new Set<number>();
  for (const pair of pairs.filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score)) {
    if (usedDrafts.has(pair.draftIndex) || usedKnown.has(pair.knownIndex)) continue;
    usedDrafts.add(pair.draftIndex);
    usedKnown.add(pair.knownIndex);
  }
  return drafts.filter((_, index) => !usedDrafts.has(index));
}

/** Kleine, schnelle Prüfsumme (FNV-1a, zweimal mit verschiedenem Start). Nur zum Wiedererkennen, nicht für Sicherheit. */
function checksum(text: string): string {
  const run = (seed: number) => {
    let hash = seed;
    for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, "0");
  };
  return run(0x811c9dc5) + run(0x1b873593);
}

/** Führt die Ergebnisse mehrerer Prüfer zusammen. Der zuerst genannte hat Vorrang, bekannte Hinweise kommen nicht noch einmal. */
export function prepareFindings(
  sources: Array<{ engine: AnalysisEngine; findings: DraftFinding[] }>,
  known: ComparableFinding[],
  texts: Texts,
): PreparedFinding[] {
  const result: PreparedFinding[] = [];
  const used = new Set<string>();
  for (const { engine, findings } of sources) {
    const fresh = withoutKnown(withoutKnown(findings, known, texts), [...result], texts);
    for (const finding of fresh) {
      const [main] = finding.evidence;
      const base = checksum([finding.category, main?.documentId, normalize(main?.quote ?? ""), normalize(finding.title)].join("|"));
      let fingerprint = base;
      for (let copy = 2; used.has(fingerprint); copy += 1) fingerprint = `${base}-${copy}`;
      used.add(fingerprint);
      result.push({ ...finding, engine, fingerprint });
    }
  }
  return result;
}
