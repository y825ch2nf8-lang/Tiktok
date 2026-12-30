/** Persönliche Angaben, die für den Vergleich keine Rolle spielen, verlassen den Server nicht. */
const PATTERNS: Array<[label: string, pattern: RegExp]> = [
  // Alle Längen sind begrenzt. Sonst bräuchte ein Text aus einer einzigen langen Zeichenkette Minuten.
  ["IBAN", /\b[A-Z]{2}\d{2}(?:[ \u00a0]?[A-Z0-9]{4}){3,7}(?:[ \u00a0]?[A-Z0-9]{1,3})?\b/g],
  ["E-Mail", /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){1,5}/gu],
  ["USt-ID", /\bDE[ \u00a0]?\d{9}\b/g],
  ["Telefon", /(?<=(?:Tel(?:efon)?|Fon|Mobil|Handy|Fax)[.:]?[ \u00a0]{0,4})\+?\d[\d ()/\u00a0-]{5,24}\d|\+\d{2}[\d ()/\u00a0-]{6,24}\d/g],
];


/** Ersetzt Kontaktdaten und Kontonummern durch Platzhalter wie [E-Mail 1]. Gleiche Angaben erhalten denselben. */
export function createRedactor(): { redact(text: string): string; restore(value: string): string } {
  const placeholders = new Map<string, string>();
  const originals = new Map<string, string>();
  const counts = new Map<string, number>();
  return {
    redact: (text) =>
      PATTERNS.reduce(
        (current, [label, pattern]) =>
          current.replace(pattern, (match) => {
            const known = placeholders.get(match);
            if (known) return known;
            const number = (counts.get(label) ?? 0) + 1;
            counts.set(label, number);
            const placeholder = `[${label} ${number}]`;
            placeholders.set(match, placeholder);
            originals.set(placeholder, match);
            return placeholder;
          }),
        text,
      ),
    restore: (value) => value.replace(/\[(?:IBAN|E-Mail|USt-ID|Telefon) \d+\]/g, (placeholder) => originals.get(placeholder) ?? placeholder),
  };
}
