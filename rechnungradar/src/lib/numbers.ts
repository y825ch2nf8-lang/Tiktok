/**
 * Liest Zahlen so, wie sie in deutschen Belegen stehen.
 * „1.732,50“ → 1732.5 · „1.732“ → 1732 · „38,5“ → 38.5 · „1732.50“ → 1732.5
 * Gibt null zurück, wenn der Text keine einzelne Zahl ist.
 */
export function parseGermanNumber(input: string): number | null {
  const text = input
    .replace(/[\s\u00a0\u202f']/g, "")
    .replace(/^(?:€|EUR)|(?:€|EUR)$/gi, "")
    .replace(/[\u2212\u2013]/g, "-");
  if (!/^-?\d[\d.,]*-?$/.test(text)) return null;

  // Buchhaltungsschreibweise mit nachgestelltem Minus: „100,00-“
  const negative = text.startsWith("-") || text.endsWith("-");
  const digits = text.replace(/-/g, "");

  const lastComma = digits.lastIndexOf(",");
  const lastDot = digits.lastIndexOf(".");
  let normalized: string;

  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? digits.replace(/\./g, "").replace(",", ".") // 1.732,50
        : digits.replace(/,/g, ""); // 1,732.50
  } else if (lastComma >= 0) {
    if ((digits.match(/,/g) ?? []).length > 1) return null;
    normalized = digits.replace(",", ".");
  } else if (lastDot >= 0) {
    const groups = digits.split(".");
    const thousands = groups.length > 1 && groups.slice(1).every((group) => group.length === 3);
    // „1.732“ ist im Deutschen eintausend…, „1732.50“ dagegen eine Kommazahl.
    normalized = thousands && (groups[0]?.length ?? 0) <= 3 ? groups.join("") : digits;
    if (!thousands && groups.length > 2) return null;
  } else {
    normalized = digits;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}
