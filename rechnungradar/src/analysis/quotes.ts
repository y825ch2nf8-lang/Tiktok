/** Anfang und Ende einer Fundstelle im Originaltext. */
export interface QuoteRange {
  start: number;
  end: number;
}

interface Normalized {
  text: string;
  /** Position im Original für jedes Zeichen des vereinheitlichten Textes. */
  map: number[];
}

/** Vereinheitlicht Leerraum, Anführungszeichen und Striche, merkt sich aber die Originalposition. */
function normalize(input: string): Normalized {
  let text = "";
  const map: number[] = [];
  let lastWasSpace = true;
  for (let index = 0; index < input.length; index += 1) {
    let char = input[index] as string;
    if (/[\s\u00a0\u202f]/.test(char)) {
      if (lastWasSpace) continue;
      char = " ";
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
      if (/[„“”»«]/.test(char)) char = '"';
      else if (/[‚‘’]/.test(char)) char = "'";
      else if (/[‐‑–—−]/.test(char)) char = "-";
      char = char.toLowerCase();
    }
    text += char;
    map.push(index);
  }
  return { text, map };
}

/**
 * Sucht ein Zitat im Dokumenttext, unabhängig von Zeilenumbrüchen und Tabulatoren.
 * Damit lässt sich prüfen, ob ein KI-Zitat wirklich im Dokument steht.
 */
export function locateQuote(documentText: string, quote: string): QuoteRange | null {
  const needle = normalize(quote).text.trim();
  if (needle.length < 4) return null;
  const haystack = normalize(documentText);
  const index = haystack.text.indexOf(needle);
  if (index < 0) return null;
  const start = haystack.map[index];
  const last = haystack.map[index + needle.length - 1];
  if (start === undefined || last === undefined) return null;
  return { start, end: last + 1 };
}
