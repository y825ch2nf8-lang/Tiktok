/** Zahlen werden als Betrag mit Dezimalkomma ausgegeben, Texte abgesichert. */
export type Cell = string | number | null;

const amount = (value: number): string => {
  const fixed = Math.abs(value) < 0.005 ? "0.00" : value.toFixed(2);
  return fixed.replace(".", ",");
};

/**
 * Text, der mit =, +, - oder @ beginnt, würde Excel als Formel ausführen.
 * Ein vorangestelltes Hochkomma macht daraus wieder reinen Text.
 */
function text(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) || safe !== safe.trim() ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV, wie deutsches Excel es beim Doppelklick richtig öffnet: Semikolon, Dezimalkomma, UTF-8 mit Kennung. */
export function toCsv(header: string[], rows: Cell[][]): string {
  const line = (cells: Cell[]) => cells.map((cell) => (cell === null ? "" : typeof cell === "number" ? amount(cell) : text(cell))).join(";");
  return `\ufeff${[header, ...rows].map(line).join("\r\n")}\r\n`;
}

export const csvBlob = (csv: string): Blob => new Blob([csv], { type: "text/csv;charset=utf-8" });
