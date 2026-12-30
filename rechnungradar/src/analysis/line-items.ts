import { parseGermanNumber } from "@/lib/numbers";

export interface LineItem {
  position: string | null;
  description: string;
  /** Folgezeilen ohne Betrag, die zur Position gehören. */
  details: string;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  total: number | null;
  /** „Optional“, „Bedarfsposition“, „Alternativ“ */
  optional: boolean;
  /** „nach Aufwand“ ohne festen Betrag */
  onDemand: boolean;
  /** Originalzeile, dient als Beleg. */
  raw: string;
  line: number;
}

/** Einheiten, wie sie in deutschen Belegen üblich sind. Lange Formen zuerst, damit „m²“ vor „m“ greift. */
const UNIT =
  "(?:Stück|Stck|Stk|Stunden|Stunde|Std|pauschal|Pauschale|psch|Psch|PA|Personentage|Personentag|Arbeitstage|Tage|Tag|Monate|Monat|Meter|lfdm|lfm|lfd\\. ?m|qm|m²|m2|m³|m3|cbm|Seiten|Seite|Termine|Termin|Paar|Set|Satz|Rolle|Sack|Pkt|VE|AT|PT|kg|St|km|m|t|h|l)";

const MONEY = "-?(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2}-?";
const CURRENCY = "(?:\\s?(?:€|EUR))?";

/** Zeilen, die Beträge tragen, aber keine Leistung sind. */
const SUMMARY_LINE =
  /^(?:(?:zwischen|gesamt|end|netto|brutto|rechnungs|zahl|rest|steuer|mehrwertsteuer|umsatzsteuer|auftrags|angebots)[-\s]?(?:summe|betrag|preis|wert|total)|summe|gesamt|total|netto|brutto|übertrag|(?:zzgl|zuzüglich|abzgl|abzüglich|inkl|davon|\+)\.?\s+(?:der\s|die\s|gesetzl\S*\s)?(?:\d{1,2}(?:,\d+)?\s?%|mwst|ust|umsatzsteuer|mehrwertsteuer|abschl\S+|anzahlung|skonto|rabatt|nachlass|teilzahlung|bereits)|\d{1,2}(?:,\d+)?\s?%|mwst|ust|umsatzsteuer|mehrwertsteuer|skonto|rabatt|nachlass|abschlag|anzahlung|vorauszahlung|bereits (?:gezahlt|berechnet)|zahlbar|zu zahlen|offener betrag|restbetrag|fällig|iban|bic|konto|seite \d|stundensatz|verrechnungssatz)/i;

const OPTIONAL = /\b(?:optional|bedarfsposition|eventualposition|alternativposition|alternativ|wahlweise)\b/i;
const ON_DEMAND =
  /\b(?:nach (?:tatsächlichem )?(?:aufwand|vereinbarung|absprache)|preis auf anfrage|auf nachweis|wird (?:separat|gesondert) berechnet)\b/i;

const POSITION = "(?:(?:Pos\\.?\\s*)?\\d{1,3}(?:\\.\\d{1,3}){0,3}\\.?|[A-Z]{1,2}\\d{1,3}(?:\\.\\d{1,2})?)";

const ITEM_LINE = new RegExp(
  `^(?:(?<pos>${POSITION})\\s+)?(?<desc>\\S.*?)\\s+` +
    `(?:(?<qty>\\d[\\d.]*(?:,\\d+)?)\\s*(?<unit>${UNIT})\\.?(?=\\s)\\s+)?` +
    `(?:(?<price>${MONEY})${CURRENCY}(?:\\s?/\\s?\\S+)?\\s+)?` +
    `(?<total>${MONEY})${CURRENCY}\\s*$`,
);

const LEADING_QUANTITY = new RegExp(
  `^(?<qty>\\d[\\d.]*(?:,\\d+)?)\\s*(?<unit>${UNIT})\\.?\\s+(?<desc>\\S.*)$`,
);

type Column = "position" | "description" | "quantity" | "unit" | "unitPrice" | "total";

const HEADER_CELLS: Array<[Column, RegExp]> = [
  ["position", /^(?:pos\.?|position|nr\.?|lfd\.?(?: ?nr\.?)?)$/i],
  ["description", /^(?:bezeichnung|beschreibung|leistung(?:en|sbeschreibung)?|artikel|text|tätigkeit)$/i],
  ["quantity", /^(?:menge|anzahl|mge\.?|umfang)$/i],
  ["unit", /^(?:einheit|einh\.?|me|eh)$/i],
  ["unitPrice", /^(?:einzelpreis|e-?preis|ep|einzel|preis|satz|preis\/einheit|preis je einheit)(?: ?\(?(?:€|eur|netto).*)?$/i],
  ["total", /^(?:gesamt(?:preis|betrag)?|g-?preis|gp|betrag|summe|total)(?: ?\(?(?:€|eur|netto).*)?$/i],
];

function readHeader(cells: string[]): Map<Column, number> | null {
  const columns = new Map<Column, number>();
  cells.forEach((cell, index) => {
    const match = HEADER_CELLS.find(([name, pattern]) => !columns.has(name) && pattern.test(cell));
    if (match) columns.set(match[0], index);
  });
  // „Position“ heißt in manchen Belegen die Leistung selbst.
  if (!columns.has("description") && columns.has("position") && columns.size >= 3) {
    columns.set("description", columns.get("position") as number);
    columns.delete("position");
  }
  return columns.size >= 3 && columns.has("description") && columns.has("total") ? columns : null;
}

function cleanDescription(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[\s:;,–-]+$/, "").trim();
}

function flags(text: string): Pick<LineItem, "optional" | "onDemand"> {
  return { optional: OPTIONAL.test(text), onDemand: ON_DEMAND.test(text) };
}

function fromCells(
  cells: string[],
  columns: Map<Column, number>,
  raw: string,
  line: number,
): LineItem | null {
  const cell = (name: Column) => cells[columns.get(name) ?? -1]?.trim() ?? "";
  const description = cleanDescription(cell("description"));
  const total = parseGermanNumber(cell("total"));
  const marks = flags(cells.join(" "));
  if (!description || SUMMARY_LINE.test(description) || SUMMARY_LINE.test(cells.join(" ").trim())) return null;
  if (total === null && !marks.onDemand) return null;
  return {
    position: cell("position") || null,
    description,
    details: "",
    quantity: parseGermanNumber(cell("quantity")),
    unit: cell("unit") || null,
    unitPrice: parseGermanNumber(cell("unitPrice")),
    total,
    ...marks,
    onDemand: marks.onDemand && total === null,
    raw,
    line,
  };
}

function fromText(raw: string, line: number): LineItem | null {
  const text = raw.replace(/\t/g, "   ").trim();
  if (SUMMARY_LINE.test(text)) return null;
  const marks = flags(text);

  const match = ITEM_LINE.exec(text);
  if (match?.groups) {
    const groups = match.groups;
    let description = cleanDescription(groups.desc ?? "");
    let quantity = groups.qty ? parseGermanNumber(groups.qty) : null;
    let unit = groups.unit ?? null;

    if (quantity === null) {
      const leading = LEADING_QUANTITY.exec(description);
      if (leading?.groups) {
        quantity = parseGermanNumber(leading.groups.qty ?? "");
        unit = leading.groups.unit ?? null;
        description = cleanDescription(leading.groups.desc ?? "");
      }
    }
    // Eine Leistung hat einen Namen. Reine Zahlen- oder Datumszeilen fallen hier heraus.
    if (!/[A-Za-zÄÖÜäöüß]{3}/.test(description) || SUMMARY_LINE.test(description)) return null;
    return {
      position: groups.pos?.replace(/^Pos\.?\s*/i, "").replace(/\.$/, "") ?? null,
      description,
      details: "",
      quantity,
      unit,
      unitPrice: groups.price ? parseGermanNumber(groups.price) : null,
      total: parseGermanNumber(groups.total ?? ""),
      optional: marks.optional,
      onDemand: false,
      raw: raw.trim(),
      line,
    };
  }

  // „8  Kernbohrungen  nach Aufwand“: Position ohne Betrag, aber mit Vereinbarung.
  const onDemandMatch = new RegExp(`^(?<pos>${POSITION})\\s+(?<desc>\\S.*)$`).exec(text);
  if (marks.onDemand && onDemandMatch?.groups) {
    const description = cleanDescription(
      (onDemandMatch.groups.desc ?? "").replace(ON_DEMAND, "").replace(/\s{2,}/g, " "),
    );
    if (/[A-Za-zÄÖÜäöüß]{3}/.test(description)) {
      return {
        position: onDemandMatch.groups.pos?.replace(/\.$/, "") ?? null,
        description,
        details: "",
        quantity: null,
        unit: null,
        unitPrice: null,
        total: null,
        optional: marks.optional,
        onDemand: true,
        raw: raw.trim(),
        line,
      };
    }
  }
  return null;
}

/**
 * Längere Zeilen sind Fließtext, keine Tabellenzeile. Die Grenze hält außerdem die Suchmuster schnell:
 * Eine einzige Zeile mit zehntausenden Leerzeichen würde den Browser sonst sekundenlang blockieren.
 */
const MAX_ROW_LENGTH = 1000;

/** Liest Leistungspositionen aus ausgelesenem Dokumenttext. */
export function parseLineItems(text: string): LineItem[] {
  const items: LineItem[] = [];
  let columns: Map<Column, number> | null = null;
  let current: LineItem | null = null;
  let detailLines = 0;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (!raw.trim() || raw.length > MAX_ROW_LENGTH) {
      current = null;
      return;
    }

    const cells = raw.split("\t").map((cell) => cell.trim());
    if (cells.length >= 3) {
      const header = readHeader(cells);
      if (header) {
        columns = header;
        current = null;
        return;
      }
    }

    const item: LineItem | null =
      (columns && cells.length >= 3 ? fromCells(cells, columns, raw.trim(), line) : null) ??
      fromText(raw, line);

    if (item) {
      items.push(item);
      current = item;
      detailLines = 0;
      return;
    }

    const trimmed = raw.trim();
    if (current && detailLines < 3 && !SUMMARY_LINE.test(trimmed) && !/\d,\d{2}/.test(trimmed)) {
      (current as LineItem).details = `${(current as LineItem).details} ${trimmed}`.trim();
      detailLines += 1;
    } else {
      current = null;
    }
  });

  return items;
}

/** Nettosumme des Belegs. Bei mehreren Nennungen zählt die letzte (nach Zwischensummen). */
export function parseNetTotal(text: string): number | null {
  const pattern = new RegExp(
    `(?:netto[-\\s]?(?:betrag|summe|preis|gesamt|wert)?|(?:gesamt|summe|zwischensumme|rechnungsbetrag|angebotssumme|auftragssumme)[-\\s]*\\(?netto\\)?)[^\\d\\n-]{0,30}(${MONEY})`,
    "gi",
  );
  let result: number | null = null;
  for (const match of text.matchAll(pattern)) {
    const value = parseGermanNumber(match[1] ?? "");
    if (value !== null) result = value;
  }
  return result;
}

export interface AgreedRate {
  rate: number;
  quote: string;
}

/** Vereinbarte Stundensätze: „58,00 €/Std.“, „95 € je Stunde“. */
export function parseAgreedHourlyRates(text: string): AgreedRate[] {
  const pattern =
    /(\d{1,3}(?:,\d{2})?)\s?(?:€|EUR)\s?(?:netto\s)?(?:\/|pro|je)\s?(?:Std\b\.?|Stunde\b|h\b|Arbeitsstunde\b|Regiestunde\b)/gi;
  const rates: AgreedRate[] = [];
  for (const line of text.split(/\r?\n/)) {
    for (const match of line.matchAll(pattern)) {
      const rate = parseGermanNumber(match[1] ?? "");
      if (rate !== null && rate > 0) rates.push({ rate, quote: line.trim() });
    }
  }
  return rates;
}
