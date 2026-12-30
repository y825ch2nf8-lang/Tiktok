/** Ab diesen Werten heißt die Einschätzung „hoch“ oder „mittel“. Karten und Radar benutzen dieselben Grenzen. */
export const HIGH_CONFIDENCE = 80;
export const MEDIUM_CONFIDENCE = 55;

export type ConfidenceLevel = "high" | "medium" | "low";

export function confidenceLevel(value: number): ConfidenceLevel {
  return value >= HIGH_CONFIDENCE ? "high" : value >= MEDIUM_CONFIDENCE ? "medium" : "low";
}

export const confidenceLabel: Record<ConfidenceLevel, string> = {
  high: "hohe Sicherheit",
  medium: "mittlere Sicherheit",
  low: "geringe Sicherheit",
};
