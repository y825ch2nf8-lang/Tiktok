import type { DocumentKind, Evidence, FindingCategory, FindingDirection } from "@/domain/types";

/** Dokument, wie es die Prüfung sieht: nur Art, Name und ausgelesener Text. */
export interface AnalysisDocument {
  id: string;
  kind: DocumentKind;
  fileName: string;
  text: string;
}

export interface AnalysisInput {
  /** Im Projekt hinterlegter Stundensatz, falls in den Dokumenten keiner steht. */
  hourlyRate: number | null;
  documents: AnalysisDocument[];
}

/** Ein Hinweis, bevor er gespeichert und einem Projekt zugeordnet wird. */
export interface DraftFinding {
  category: FindingCategory;
  title: string;
  whatFound: string;
  whyNotable: string;
  evidence: Evidence[];
  amount: number | null;
  amountBasis: string;
  direction: FindingDirection;
  confidence: number;
  confidenceReason: string;
}

export interface AnalysisResult {
  findings: DraftFinding[];
  /** Geprüft, aber bewusst nicht gemeldet. */
  notes: string[];
}
