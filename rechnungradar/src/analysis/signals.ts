import { parseGermanNumber } from "@/lib/numbers";
import { topicWords } from "./matching";

/**
 * Hinweise auf geänderte Leistungen in Fließtext (E-Mails, Änderungswünsche).
 *
 * extra     = etwas kommt dazu
 * quantity  = eine Stückzahl ändert sich
 * cancelled = etwas entfällt
 * free      = etwas wird ausdrücklich nicht berechnet
 */
export type SignalKind = "extra" | "quantity" | "cancelled" | "free";

export interface Signal {
  kind: SignalKind;
  sentence: string;
  /** Alle Hauptwörter des Satzes. */
  topics: string[];
  /** Hauptwörter ohne Ortsangaben: „Steckdose am Waschtisch“ → Steckdose. */
  objects: string[];
  amount: number | null;
  hours: number | null;
  /** Kunde hat zugestimmt („einverstanden“, „bitte ausführen“). */
  approved: boolean;
  /** Bisher nur eine Anfrage. */
  pending: boolean;
  from: number | null;
  to: number | null;
  additional: number | null;
}

const ABBREVIATIONS =
  /\b(?:z|B|d|h|u|a|o|ca|inkl|exkl|zzgl|abzgl|bzw|Std|Stk|Stck|St|Nr|Pos|Dr|Prof|Fa|Hr|Fr|ggf|evtl|lt|gem|usw|etc|Tel|Str|max|min|vgl|Mo|Di|Mi|Do|Sa|So|Cat|lfm|qm|Jan|Feb|Apr|Aug|Sept|Okt|Nov|Dez|\d{1,2})\.$/i;

/** Zerlegt Text in Sätze. Umbrochene Zeilen gehören zusammen, Tabellen und Listen nicht. */
export function splitSentences(text: string): string[] {
  const paragraphs: string[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer.trim()) paragraphs.push(buffer.trim());
    buffer = "";
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const startsBlock =
      /^(?:[-•*–·]\s|\d{1,2}[.)]\s|(?:Von|An|Cc|Betreff|Gesendet|Datum|Von:|An:)\s*:)/i.test(line) ||
      raw.includes("\t");
    if (startsBlock) flush();
    buffer = buffer ? `${buffer} ${line}` : line;
    if (raw.includes("\t") || /:$/.test(line)) flush();
  }
  flush();

  const sentences: string[] = [];
  for (const paragraph of paragraphs) {
    let start = 0;
    for (const match of paragraph.matchAll(/[.!?](?=\s+["„(]?[A-ZÄÖÜ0-9])/g)) {
      const end = match.index + 1;
      const candidate = paragraph.slice(start, end);
      if (match[0] === "." && ABBREVIATIONS.test(candidate)) continue;
      sentences.push(candidate.trim());
      start = end;
    }
    const rest = paragraph.slice(start).trim();
    if (rest) sentences.push(rest);
  }
  return sentences;
}

const NUMBER_WORDS: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6,
  sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
};
const NUMBER = `(\\d{1,4}(?:,\\d+)?|${Object.keys(NUMBER_WORDS).join("|")})`;
/** Bis zu vier Füllwörter zwischen Zahl und Zahl, damit „statt 12 brauchen wir bitte 16“ passt. */
const FILLER = "(?:\\s+[a-zäöüß]+){0,4}";

/** Wortanfang. \b versagt vor Umlauten: Für JavaScript ist „ü“ kein Buchstabe. */
const START = "(?<![A-Za-zÄÖÜäöüß0-9])";

const CANCELLED = new RegExp(
  [
    "\\bentf[aä]ll(?:t|en)\\b",
    "\\bentfallen\\b",
    "\\bweg(?:lassen|gelassen|fallen)\\b",
    "\\bnicht (?:mehr )?(?:benötigt|nötig|gebraucht|erforderlich|ausführen|ausgeführt|gewünscht)\\b",
    "\\bbrauchen wir (?:doch )?nicht\\b",
    "\\bverzichten\\b",
    "\\bstornier",
    `${START}(?:machen|übernehmen|erledigen|streichen|verlegen|kaufen|besorgen) wir (?:doch |nun |jetzt )?selbst\\b`,
    "\\bwir (?:doch |nun )?selbst\\b",
    "\\bin Eigenleistung\\b",
  ].join("|"),
  "i",
);

const FREE =
  /\b(?:kostenlos|kostenfrei|gratis|unentgeltlich|auf kulanz|kulanzweise|aus kulanz|ohne (?:aufpreis|mehrkosten|berechnung|mehrpreis|zusatzkosten)|nicht (?:extra |zusätzlich |gesondert )?berechnet|keine (?:zusätzlichen |weiteren )?(?:mehr)?kosten)\b/i;
const NO_EXTRA_COST = /\bzusätzliche[nr]?\s+kosten\b.*\b(?:nicht|keine)\b|\bkeine\b.*\bzusätzliche[nr]?\s+kosten\b/i;

const EXTRA =
  /\b(?:zusätzlich\w*|zudem|außerdem|darüber hinaus|extra|mehraufwand|nachtrag|nachträglich|erweiter\w+|ergänz\w+|aufrüst\w+|auch noch|kommt\b.{0,60}\bdazu|dazu\s?(?:kommt|kommen|nehmen|genommen)|nehmen wir\b.{0,60}\bdazu|nicht im angebot|anders als im angebot|abweichend vom angebot|stattdessen|anstelle|doch lieber|noch (?:ein|eine|einen|zwei|drei|vier|fünf|\d+))\b/i;

const REQUEST =
  /\b(?:bitte|könnt\w*|können sie|möcht\w+|hätten|brauch\w+|benötig\w+|wünsch\w+|soll\w*|wollen|setz\w+|einbau\w*|montier\w*|entsteh\w+|nehmen|dazu|ausführ\w+|liefer\w*|kosten|erforderlich|nötig|notwendig)\b/i;
const APPROVED =
  /\b(?:einverstanden|in ordnung|geht klar|passt (?:so|für uns)|freigegeben|freigabe erteilt|genehmigt|beauftrag\w+|bitte (?:so )?ausführen|erteilen wir)\b/i;
const PENDING =
  /(?<![A-Za-zÄÖÜäöüß0-9])(?:was (?:würde|kostet|kosten)|kostenvoranschlag|unverbindlich|noch nicht beauftragt|überlegen (?:wir )?noch|bitte um (?:ein )?angebot|vorab klären|noch offen)\b/i;

const PLACE =
  /(?<![A-Za-zÄÖÜäöüß0-9])(?:in|im|am|an|auf|beim|bei|neben|vor|hinter|über|unter|zwischen|aus|vom|zum|zur|ins|ans)\s+(?:(?:der|die|das|dem|den|einem|einer|eine|unserem|unserer|ihrem|ihrer|jedem|jeder)\s+)?(?:[a-zäöüß]+(?:en|er|em)\s+)?$/i;

/** Trennt, worum es geht, von dem Ort, an dem es passieren soll. */
function objectsOf(sentence: string, topics: string[]): string[] {
  const objects = topics.filter((topic) => !PLACE.test(sentence.slice(0, sentence.indexOf(topic))));
  return objects.length > 0 ? objects : topics;
}

function readNumber(text: string | undefined): number | null {
  if (!text) return null;
  return NUMBER_WORDS[text.toLowerCase()] ?? parseGermanNumber(text);
}

function readQuantity(sentence: string): Pick<Signal, "from" | "to" | "additional"> | null {
  const between = (pattern: string) => new RegExp(pattern, "i").exec(sentence);

  // „statt 12 brauchen wir bitte 16 Netzwerkdosen“
  const insteadFirst = between(`\\b(?:statt|anstelle von|anstatt)${FILLER}\\s+(\\d{1,4})${FILLER}\\s+(\\d{1,4})\\s+(?=\\S*[A-ZÄÖÜ])`);
  if (insteadFirst) return { from: readNumber(insteadFirst[1]), to: readNumber(insteadFirst[2]), additional: null };

  // „16 statt 12 Netzwerkdosen“
  const insteadLast = between(`(\\d{1,4})${FILLER}\\s+(?:statt|anstelle von|anstatt)${FILLER}\\s+(\\d{1,4})\\b`);
  if (insteadLast) return { from: readNumber(insteadLast[2]), to: readNumber(insteadLast[1]), additional: null };

  // „von 12 auf 16“
  const fromTo = between("\\bvon\\s+(\\d{1,4})(?:\\s+\\S+)?\\s+auf\\s+(\\d{1,4})\\b");
  if (fromTo) return { from: readNumber(fromTo[1]), to: readNumber(fromTo[2]), additional: null };

  // „vier weitere Doppelsteckdosen“, „2 zusätzliche Türen“
  const more = new RegExp(`(?:^|\\s)${NUMBER}\\s+(?:weitere[rns]?|zusätzliche[rns]?)\\s+(?=[A-ZÄÖÜ])`).exec(sentence);
  if (more) return { from: null, to: null, additional: readNumber(more[1]) };
  return null;
}

export function detectSignals(text: string): Signal[] {
  const signals: Signal[] = [];
  for (const sentence of splitSentences(text)) {
    // Tabellenzeilen liest line-items.ts.
    if (sentence.includes("\t") || sentence.length > 600) continue;

    const topics = topicWords(sentence);
    if (topics.length === 0) continue;

    const amountMatch = /(-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?)\s?(?:€|EUR|Euro)(?!\s?(?:\/|pro|je))/i.exec(sentence);
    const hoursMatch = /(\d{1,3}(?:,\d+)?)\s?(?:Std\b\.?|Stunden\b|h\b)/i.exec(sentence);
    const base = {
      sentence,
      topics,
      objects: objectsOf(sentence, topics),
      amount: amountMatch ? parseGermanNumber(amountMatch[1] ?? "") : null,
      hours: hoursMatch ? parseGermanNumber(hoursMatch[1] ?? "") : null,
      approved: APPROVED.test(sentence),
      pending: PENDING.test(sentence),
      from: null,
      to: null,
      additional: null,
    };

    if (NO_EXTRA_COST.test(sentence)) continue;
    if (FREE.test(sentence)) {
      signals.push({ ...base, kind: "free" });
      continue;
    }
    if (CANCELLED.test(sentence)) {
      signals.push({ ...base, kind: "cancelled" });
      continue;
    }
    const quantity = readQuantity(sentence);
    if (quantity) {
      // „eine zusätzliche Glastrennwand“ ist meist etwas Neues, keine geänderte Stückzahl.
      const single = quantity.additional === 1 && !/\b1\s+(?:weitere|zusätzliche)/.test(sentence);
      signals.push({ ...base, ...quantity, kind: single ? "extra" : "quantity" });
      continue;
    }
    if (EXTRA.test(sentence) && (REQUEST.test(sentence) || base.amount !== null || base.hours !== null)) {
      signals.push({ ...base, kind: "extra" });
    }
  }
  return signals;
}
