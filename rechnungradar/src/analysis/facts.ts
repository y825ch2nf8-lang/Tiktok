import type { DocumentFacts, DocumentKind, IsoDate } from "@/domain/types";
import { roundCents } from "@/lib/format";
import { parseTimesheet } from "./hours";
import { parseLineItems, parseNetTotal } from "./line-items";

const MONTHS = [
  "januar", "februar", "märz", "april", "mai", "juni", "juli",
  "august", "september", "oktober", "november", "dezember",
];

function toDate(day: number, month: number, year: number): IsoDate | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  // Der 31.02. würde sonst still zum 3. März.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || year < 1990 || year > 2100) return null;
  return date.toISOString().slice(0, 10);
}

function findDate(text: string): IsoDate | null {
  const candidates: Array<{ value: IsoDate; labelled: boolean }> = [];
  for (const match of text.matchAll(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/g)) {
    const value = toDate(Number(match[1]), Number(match[2]), Number(match[3]));
    if (!value) continue;
    const before = text.slice(Math.max(0, match.index - 24), match.index);
    candidates.push({ value, labelled: /(?:datum|vom|den|gesendet)\s*:?\s*(?:\w+,\s*)?$/i.test(before) });
  }
  const written = new RegExp(`(\\d{1,2})\\.\\s*(${MONTHS.join("|")})\\s+(\\d{4})`, "gi");
  for (const match of text.matchAll(written)) {
    const value = toDate(Number(match[1]), MONTHS.indexOf((match[2] ?? "").toLowerCase()) + 1, Number(match[3]));
    if (value) candidates.push({ value, labelled: true });
  }
  return (candidates.find((candidate) => candidate.labelled) ?? candidates[0])?.value ?? null;
}

function findNumber(text: string): string | null {
  const labelled =
    /(?:Angebots?|Rechnungs?|Schlussrechnungs?|Auftrags?|Auftragsbestätigungs?|Nachtrags?|Beleg)[-\s]?(?:Nr\.?|Nummer)\s*:?\s*([A-Z0-9][A-Z0-9/-]{2,24})/i.exec(text);
  if (labelled?.[1] && /\d/.test(labelled[1])) return labelled[1];
  return /\b(?:AN|AG|RE|RG|AB|NT|NA)[-/]?\d{2,4}[-/]\d{1,6}\b/.exec(text)?.[0] ?? null;
}

/** Schlägt die Belegart vor. Entscheidend ist, was oben im Dokument steht. */
export function classifyDocument(fileName: string, text: string): DocumentKind {
  const head = text.slice(0, 900);
  const name = fileName.toLowerCase();

  if (/^\s*(?:von|from)\s*:/im.test(head) && /^\s*(?:betreff|subject|an|to)\s*:/im.test(head)) return "email";

  const rules: Array<[DocumentKind, RegExp, RegExp]> = [
    ["change", /^\s*(?:nachtrag|änderungs(?:wunsch|auftrag|anfrage)|zusatzauftrag|änderung\b)/im, /nachtrag|aenderung|änderung|zusatzauftrag|change/],
    ["order", /^\s*(?:auftragsbestätigung|auftrag\b|bestellung|werkvertrag)/im, /auftrag|bestell|^ab[-_ ]|vertrag/],
    ["invoice", /^\s*(?:schluss|teil|abschlags|end)?rechnung\b|rechnungsnummer/im, /rechnung|^re[-_ ]?\d|invoice/],
    ["offer", /^\s*(?:angebot|kostenvoranschlag|leistungsverzeichnis)\b/im, /angebot|kostenvoranschlag|^an[-_ ]?\d|offer/],
    ["timesheet", /stundennachweis|stundenzettel|regiebericht|arbeitsnachweis|tätigkeit\tstunden|\tstunden|\tstd\.?/i, /stunden|regie|zeitnachweis|timesheet/],
  ];

  // Die Überschrift, die im Text zuerst kommt, gewinnt.
  let best: { kind: DocumentKind; index: number } | null = null;
  for (const [kind, headPattern] of rules) {
    const index = head.search(headPattern);
    if (index >= 0 && (best === null || index < best.index)) best = { kind, index };
  }
  if (best) return best.kind;

  for (const [kind, , namePattern] of rules) if (namePattern.test(name)) return kind;
  if (/\.eml$|mail/.test(name)) return "email";
  return "other";
}

/** Eckdaten, die direkt nach dem Hochladen angezeigt werden. */
export function extractFacts(kind: DocumentKind, text: string): DocumentFacts {
  const priced = kind === "offer" || kind === "order" || kind === "change" || kind === "invoice";
  const items = priced ? parseLineItems(text).filter((item) => item.total !== null) : [];
  const statedNet = priced ? parseNetTotal(text) : null;
  const itemSum = items
    .filter((item) => !item.optional)
    .reduce((sum, item) => sum + (item.total ?? 0), 0);
  return {
    documentNumber: findNumber(text),
    documentDate: findDate(text),
    netTotal: statedNet ?? (items.length > 0 ? roundCents(itemSum) : null),
    itemCount: items.length,
    hours: kind === "timesheet" ? parseTimesheet(text).total : null,
  };
}
