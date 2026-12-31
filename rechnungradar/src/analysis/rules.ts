import type { DocumentKind, Evidence } from "@/domain/types";
import { count, formatDate, formatEuro, formatNumber, roundCents } from "@/lib/format";
import { extractFacts } from "./facts";
import { parseTimesheet, type Timesheet } from "./hours";
import { parseAgreedHourlyRates, parseLineItems, parseNetTotal, type AgreedRate, type LineItem } from "./line-items";
import { similarity } from "./matching";
import { detectSignals, type Signal } from "./signals";
import type { AnalysisDocument, AnalysisInput, AnalysisResult, DraftFinding } from "./types";

/**
 * Eingebaute Prüfung ohne KI-Dienst. Sie vergleicht Positionen, Mengen, Preise und Stunden
 * und liest einfache Hinweise aus E-Mails. Jede Aussage nennt eine wörtliche Fundstelle.
 *
 * Grundsatz: lieber einen Hinweis mit niedriger Sicherheit als eine falsche Behauptung.
 * Entscheiden muss immer ein Mensch.
 */

/** Ab dieser Ähnlichkeit gelten zwei Bezeichnungen als dieselbe Leistung. */
const SAME_ITEM = 0.55;
const MAX_FINDINGS = 60;

interface Entry {
  item: LineItem;
  doc: AnalysisDocument;
}

interface Match extends Entry {
  score: number;
}

interface Source extends Entry {
  origin: "baseline" | "change";
  matches: Match[];
}

interface SignalEntry {
  signal: Signal;
  doc: AnalysisDocument;
}

interface Context {
  sources: Source[];
  invoices: AnalysisDocument[];
  invoiceItems: Entry[];
  signals: SignalEntry[];
  timesheets: Array<{ sheet: Timesheet; doc: AnalysisDocument }>;
  agreedRates: Array<AgreedRate & { doc: AnalysisDocument }>;
  projectRate: number | null;
  /** Alle vorhandenen Rechnungen sind Abschlagsrechnungen. */
  onlyPartialInvoices: boolean;
  findings: DraftFinding[];
  notes: string[];
}

// ---------------------------------------------------------------------------
// Sprache: Dokumente so nennen, wie Menschen es tun
// ---------------------------------------------------------------------------

const DOCUMENT_WORDS: Record<DocumentKind, { in: string; the: string }> = {
  offer: { in: "Im Angebot", the: "Das Angebot" },
  order: { in: "Im Auftrag", the: "Der Auftrag" },
  change: { in: "Im Änderungswunsch", the: "Der Änderungswunsch" },
  email: { in: "In der E-Mail", the: "Die E-Mail" },
  timesheet: { in: "Im Stundennachweis", the: "Der Stundennachweis" },
  invoice: { in: "In der Rechnung", the: "Die Rechnung" },
  other: { in: "Im Dokument", the: "Das Dokument" },
};

function words(doc: AnalysisDocument): { in: string; the: string } {
  const base = DOCUMENT_WORDS[doc.kind];
  if (doc.kind === "change" && /^\s*nachtrag/im.test(doc.text.slice(0, 400))) {
    return { in: "Im Nachtrag", the: "Der Nachtrag" };
  }
  return base;
}

function suffix(doc: AnalysisDocument): string {
  const facts = extractFacts(doc.kind, doc.text);
  if (facts.documentNumber) return ` ${facts.documentNumber}`;
  if (facts.documentDate) return ` vom ${formatDate(facts.documentDate)}`;
  return "";
}

const inDocument = (doc: AnalysisDocument) => `${words(doc).in}${suffix(doc)}`;
const theDocument = (doc: AnalysisDocument) => `${words(doc).the}${suffix(doc)}`;

function theInvoices(context: Context): string {
  const [first] = context.invoices;
  if (context.invoices.length === 1 && first) return theDocument(first);
  return `Keine der ${context.invoices.length} Rechnungen`;
}

function describe(item: LineItem): string {
  const parts: string[] = [];
  if (item.quantity !== null) parts.push(`${formatNumber(item.quantity)} ${item.unit ?? ""}`.trim());
  if (item.total !== null) parts.push(formatEuro(item.total));
  return parts.length > 0 ? `„${item.description}“ (${parts.join(", ")})` : `„${item.description}“`;
}

function shorten(text: string, length = 90): string {
  return text.length <= length ? text : `${text.slice(0, length - 1).trimEnd()}…`;
}

const evidenceOf = (entry: Entry): Evidence => ({
  documentId: entry.doc.id,
  quote: entry.item.raw,
  verified: true,
});
const evidenceFrom = (doc: AnalysisDocument, quote: string): Evidence => ({
  documentId: doc.id,
  quote,
  verified: true,
});

const clamp = (value: number) => Math.min(97, Math.max(5, Math.round(value)));

// ---------------------------------------------------------------------------
// Vorbereitung
// ---------------------------------------------------------------------------

const HOUR_UNIT = /^(?:std|stunden?|h)$/i;
const REGIE = /\b(?:regie\w*|stunden\w*|mehraufwand|zusatzarbeit\w*|facharbeiter\w*|monteur\w*|geselle\w*|meister\w*|helfer\w*)\b/i;
const LUMP_SUM =
  /\b(?:laut|gemäß|gem\.|lt\.|entsprechend|wie|siehe)\s+(?:unserem?\s+|ihrem?\s+|dem\s+)?(?:angebot|auftrag|auftragsbestätigung|kostenvoranschlag)/i;

function entries(documents: AnalysisDocument[]): Entry[] {
  return documents.flatMap((doc) => parseLineItems(doc.text).map((item) => ({ item, doc })));
}

function scorePair(source: LineItem, target: LineItem): number {
  const plain = similarity(source.description, target.description);
  const detailed =
    source.details || target.details
      ? 0.9 * similarity(`${source.description} ${source.details}`, `${target.description} ${target.details}`)
      : 0;
  let score = Math.max(plain, detailed);
  // Gleiche Zahlen stützen eine ähnliche Bezeichnung, ersetzen sie aber nicht.
  if (score >= 0.35) {
    if (source.unitPrice !== null && source.unitPrice === target.unitPrice && source.unit === target.unit) score += 0.1;
    if (source.total !== null && source.total === target.total) score += 0.12;
  }
  return Math.min(score, 1);
}

/** Ordnet je Rechnung jeder Leistung höchstens eine Rechnungsposition zu, beste Paare zuerst. */
function assign(sources: Source[], invoiceItems: Entry[]): void {
  const documents = new Set(invoiceItems.map((entry) => entry.doc.id));
  for (const documentId of documents) {
    const targets = invoiceItems.filter((entry) => entry.doc.id === documentId);
    const pairs: Array<{ source: Source; target: Entry; score: number }> = [];
    for (const source of sources) {
      for (const target of targets) {
        const score = scorePair(source.item, target.item);
        if (score >= SAME_ITEM) pairs.push({ source, target, score });
      }
    }
    pairs.sort((a, b) => b.score - a.score);
    const usedSources = new Set<Source>();
    const usedTargets = new Set<Entry>();
    for (const { source, target, score } of pairs) {
      if (usedSources.has(source) || usedTargets.has(target)) continue;
      usedSources.add(source);
      usedTargets.add(target);
      source.matches.push({ ...target, score });
    }
  }
}

function prepare(input: AnalysisInput): Context {
  const documents = input.documents.filter((doc) => doc.text.trim().length > 0);
  const ofKind = (...kinds: DocumentKind[]) => documents.filter((doc) => kinds.includes(doc.kind));

  // Der Auftrag ist verbindlicher als das Angebot, aber nur, wenn er selbst Positionen nennt.
  const orderItems = entries(ofKind("order"));
  const baseline = orderItems.length > 0 ? orderItems : entries(ofKind("offer"));
  const changes = entries(ofKind("change"));
  const invoices = ofKind("invoice");
  const invoiceItems = entries(invoices);

  const sources: Source[] = [
    ...baseline.map((entry) => ({ ...entry, origin: "baseline" as const, matches: [] })),
    ...changes.map((entry) => ({ ...entry, origin: "change" as const, matches: [] })),
  ];
  assign(sources, invoiceItems);

  return {
    sources,
    invoices,
    invoiceItems,
    signals: ofKind("email", "change", "other").flatMap((doc) =>
      detectSignals(doc.text).map((signal) => ({ signal, doc })),
    ),
    timesheets: ofKind("timesheet").map((doc) => ({ sheet: parseTimesheet(doc.text), doc })),
    agreedRates: ofKind("order", "offer", "change").flatMap((doc) =>
      parseAgreedHourlyRates(doc.text).map((rate) => ({ ...rate, doc })),
    ),
    projectRate: input.hourlyRate,
    onlyPartialInvoices:
      invoices.length > 0 &&
      invoices.every((doc) => /\b(?:abschlags|teil|zwischen)rechnung\b/i.test(doc.text.slice(0, 600))) &&
      !invoices.some((doc) => /\bschlussrechnung\b/i.test(doc.text.slice(0, 600))),
    findings: [],
    notes: [],
  };
}

// ---------------------------------------------------------------------------
// Signale zuordnen
// ---------------------------------------------------------------------------

/** Wie gut passt ein Satz („16 Netzwerkdosen“) zu einer Leistung („Netzwerkdose Cat 7 setzen“)? */
function signalScore(signal: Signal, description: string): number {
  const joined = similarity(signal.objects.join(" "), description);
  const single = Math.max(0, ...signal.objects.map((topic) => 0.95 * similarity(topic, description)));
  return Math.max(joined, single);
}

function bestFor<T>(list: T[], score: (value: T) => number): { value: T; score: number } | null {
  let best: { value: T; score: number } | null = null;
  for (const value of list) {
    const current = score(value);
    if (best === null || current > best.score) best = { value, score: current };
  }
  return best;
}

function signalFor(context: Context, source: Source, kind: Signal["kind"]): SignalEntry | null {
  const best = bestFor(
    context.signals.filter((entry) => entry.signal.kind === kind),
    (entry) => signalScore(entry.signal, source.item.description),
  );
  if (!best || best.score < 0.6) return null;
  // Gibt es eine andere Leistung, zu der der Satz besser passt, ist diese hier nicht gemeint.
  const strongest = bestFor(context.sources, (candidate) => signalScore(best.value.signal, candidate.item.description));
  return strongest && strongest.score > best.score + 0.02 ? null : best.value;
}

// ---------------------------------------------------------------------------
// Einzelne Prüfungen
// ---------------------------------------------------------------------------

/** „Leistungen gemäß Angebot, pauschal“: Dann ist jede Angebotsposition abgedeckt. */
function checkLumpSum(context: Context): boolean {
  const lump = context.invoiceItems.find(
    ({ item }) => LUMP_SUM.test(`${item.description} ${item.details}`) && item.total !== null,
  );
  if (!lump || lump.item.total === null) return false;

  const baseline = context.sources.filter((source) => source.origin === "baseline" && !source.item.optional);
  const first = baseline[0];
  if (!first) return false;
  const agreed = parseNetTotal(first.doc.text) ?? roundCents(baseline.reduce((sum, { item }) => sum + (item.total ?? 0), 0));
  const difference = roundCents(agreed - lump.item.total);
  if (Math.abs(difference) <= Math.max(1, agreed * 0.005)) {
    context.notes.push(
      `${theDocument(lump.doc)} rechnet pauschal nach Angebot ab. Der Betrag stimmt, deshalb wurden die Einzelpositionen nicht verglichen.`,
    );
    return true;
  }
  const under = difference > 0;
  context.findings.push({
    category: "offer_invoice_deviation",
    title: under ? "Pauschale niedriger als vereinbart" : "Pauschale höher als vereinbart",
    whatFound: `${inDocument(lump.doc)} steht eine Pauschale über ${formatEuro(lump.item.total)}. Vereinbart waren ${formatEuro(agreed)}.`,
    whyNotable: under
      ? "Die Rechnung bezieht sich auf das ganze Angebot, bleibt aber darunter. Ein Grund dafür steht in keinem Dokument."
      : "Die Rechnung bezieht sich auf das ganze Angebot, liegt aber darüber. Der Kunde könnte nachfragen.",
    evidence: [evidenceOf(lump), evidenceOf(first)],
    amount: Math.abs(difference),
    amountBasis: "Unterschied zwischen vereinbarter Summe und Pauschale",
    direction: under ? "underbilled" : "overbilled",
    confidence: 78,
    confidenceReason: "Beide Summen stehen eindeutig in den Dokumenten.",
  });
  return true;
}

/** Fehlt eine vereinbarte Leistung in allen Rechnungen? */
function checkMissing(context: Context, source: Source): void {
  const { item, doc } = source;
  const isChange = source.origin === "change";

  const cancelled = signalFor(context, source, "cancelled");
  if (cancelled) {
    context.notes.push(`${describe(item)} fehlt in der Rechnung, ist laut ${lowerFirst(theDocument(cancelled.doc))} aber entfallen.`);
    return;
  }
  const free = signalFor(context, source, "free");
  if (free) {
    context.notes.push(`${describe(item)} wurde laut ${lowerFirst(theDocument(free.doc))} ohne Berechnung zugesagt.`);
    return;
  }
  if (item.optional && !signalFor(context, source, "extra")) {
    context.notes.push(`${describe(item)} ist als optional gekennzeichnet. Eine Beauftragung wurde nicht gefunden.`);
    return;
  }

  const closest = bestFor(context.invoiceItems, (entry) => scorePair(item, entry.item));

  // Zusammengefasst? Dann ist die ähnlichste Rechnungsposition schon vergeben, aber groß genug für beide.
  if (closest && closest.score >= 0.45) {
    const owner = context.sources.find((other) =>
      other.matches.some((match) => match.item === closest.value.item),
    );
    const billed = closest.value.item.total;
    if (owner && billed !== null && billed >= ((owner.item.total ?? 0) + (item.total ?? 0)) * 0.97) {
      context.notes.push(`${describe(item)} ist in der Rechnung vermutlich mit „${closest.value.item.description}“ zusammengefasst.`);
      return;
    }
  }

  if (item.onDemand) {
    checkOnDemand(context, source);
    return;
  }
  if (item.total === null || item.total <= 0) return;

  const similar = closest && closest.score >= 0.35 ? closest.value.item.description : null;
  let confidence = isChange ? 90 : 88;
  let reason = `Leistung und Betrag stehen eindeutig ${lowerFirst(inDocument(doc))}, in der Rechnung gibt es nichts Vergleichbares.`;
  if (similar) {
    confidence -= 18;
    reason = `Der Betrag ist eindeutig. In der Rechnung steht aber eine ähnliche Position („${shorten(similar, 60)}“), die gemeint sein könnte.`;
  }
  if (isChange && /\b(?:noch nicht (?:beauftragt|freigegeben)|unverbindlich|bitte um freigabe|freigabe ausstehend)\b/i.test(doc.text)) {
    confidence -= 30;
    reason = "Der Betrag ist eindeutig, die Freigabe durch den Kunden aber nicht belegt.";
  }
  if (context.onlyPartialInvoices) {
    confidence = Math.min(confidence - 40, 45);
    reason = "Bisher liegt nur eine Abschlagsrechnung vor. Die Position kann noch in der Schlussrechnung kommen.";
  }

  const noInvoice = context.invoices.length === 0;
  if (noInvoice) {
    confidence = Math.min(confidence, 80);
    reason = `Leistung und Betrag stehen eindeutig ${lowerFirst(inDocument(doc))}. Ein Abgleich mit der Rechnung ist noch nicht möglich.`;
  }

  context.findings.push({
    category: isChange ? "unbilled_extra" : "missing_position",
    title: item.description,
    whatFound: `${inDocument(doc)} steht ${describe(item)}.`,
    whyNotable: noInvoice
      ? "Es gibt noch keine Rechnung. Diese Zusatzleistung gehört in die Schlussrechnung."
      : context.invoices.length === 1
        ? `${theInvoices(context)} enthält keine passende Position.`
        : `${theInvoices(context)} enthält eine passende Position.`,
    evidence: [evidenceOf(source)],
    amount: roundCents(item.total),
    amountBasis: isChange ? "Preis aus dem Änderungsdokument" : "Gesamtpreis der vereinbarten Position",
    direction: "underbilled",
    confidence: clamp(confidence),
    confidenceReason: reason,
  });
}

function checkOnDemand(context: Context, source: Source): void {
  const { item, doc } = source;
  const recorded = context.timesheets.some(({ sheet }) =>
    sheet.rows.some((row) => similarity(row.activity, item.description) >= SAME_ITEM),
  );
  if (recorded || context.invoices.length === 0) return;
  context.findings.push({
    category: "unclear",
    title: `${item.description}: nach Aufwand vereinbart`,
    whatFound: `${inDocument(doc)} ist „${item.description}“ nach Aufwand vereinbart.`,
    whyNotable: "In der Rechnung steht dazu nichts. Unklar ist, ob die Leistung ausgeführt wurde.",
    evidence: [evidenceOf(source)],
    amount: null,
    amountBasis: "Kein Preis vereinbart",
    direction: "unknown",
    confidence: 50,
    confidenceReason: "Die Vereinbarung ist eindeutig. Ob die Leistung angefallen ist, geht aus den Dokumenten nicht hervor.",
  });
}

function lowerFirst(text: string): string {
  // „laut Die E-Mail vom …“ soll „laut E-Mail vom …“ heißen.
  return text.replace(/^(?:Das|Der|Die)\s/, "").replace(/^(Im|In)\b/, (word) => word.toLowerCase());
}

/** Vergleicht Menge und Preis einer Leistung mit dem, was berechnet wurde. */
function checkMatched(context: Context, source: Source): void {
  const { item, doc, matches } = source;
  const best = matches.reduce((a, b) => (b.score > a.score ? b : a));

  const cancelled = signalFor(context, source, "cancelled");
  if (cancelled && best.item.total !== null && best.item.total > 0) {
    context.findings.push({
      category: "unclear",
      title: `${item.description}: entfallen, aber berechnet`,
      whatFound: `Laut ${lowerFirst(theDocument(cancelled.doc))} entfällt „${item.description}“. ${inDocument(best.doc)} steht die Position trotzdem.`,
      whyNotable: "Die Angaben widersprechen sich. Der Kunde könnte die Rechnung beanstanden.",
      evidence: [evidenceFrom(cancelled.doc, cancelled.signal.sentence), evidenceOf(best)],
      amount: roundCents(best.item.total),
      amountBasis: "Betrag der berechneten Position",
      direction: "overbilled",
      confidence: 72,
      confidenceReason: "Beide Angaben stehen wörtlich in den Dokumenten. Ob die Leistung doch ausgeführt wurde, wissen nur Sie.",
    });
    return;
  }

  // Stunden vergleicht checkHours, damit derselbe Unterschied nicht doppelt erscheint.
  if (context.timesheets.length > 0 && HOUR_UNIT.test(item.unit ?? "") && REGIE.test(item.description)) return;

  const finals = matches.filter((match) => /\bschlussrechnung\b/i.test(match.doc.text.slice(0, 600)));
  const sum = (list: Match[], pick: (value: LineItem) => number | null) =>
    list.reduce((total, match) => total + (pick(match.item) ?? 0), 0);
  // Eine Schlussrechnung wiederholt oft die Abschläge. Dann zählt der höhere Wert, nicht die Summe.
  const combined = (pick: (value: LineItem) => number | null) =>
    finals.length > 0
      ? Math.max(sum(finals, pick), sum(matches.filter((match) => !finals.includes(match)), pick))
      : sum(matches, pick);

  const quantitySignal = signalFor(context, source, "quantity");
  const expected = expectedQuantity(item, quantitySignal?.signal ?? null);
  const comparable =
    item.quantity !== null && matches.every((match) => match.item.quantity !== null && sameUnit(item.unit, match.item.unit));

  if (comparable && expected !== null) {
    const billed = roundCents(combined((value) => value.quantity));
    const missing = roundCents(expected - billed);
    const price = item.unitPrice ?? best.item.unitPrice;
    if (Math.abs(missing) > 0.01) {
      const changed = quantitySignal !== null && expected !== item.quantity;
      if (missing < 0 && context.onlyPartialInvoices) return;
      pushQuantityFinding(context, { source, best, billed, expected, missing, price, signal: changed ? quantitySignal : null });
      return;
    }
  }

  const agreedPrice = item.unitPrice;
  const billedPrice = best.item.unitPrice;
  if (agreedPrice !== null && billedPrice !== null && sameUnit(item.unit, best.item.unit) && best.item.quantity !== null) {
    const perUnit = roundCents(agreedPrice - billedPrice);
    if (Math.abs(perUnit) > 0.004) {
      const under = perUnit > 0;
      context.findings.push({
        category: "offer_invoice_deviation",
        title: `${item.description}: Einzelpreis ${under ? "niedriger" : "höher"} als vereinbart`,
        whatFound: `Vereinbart waren ${formatEuro(agreedPrice)} je ${item.unit ?? "Einheit"}, berechnet wurden ${formatEuro(billedPrice)}.`,
        whyNotable: under
          ? `Bei ${formatNumber(best.item.quantity)} ${best.item.unit ?? ""} fehlt dadurch Geld. Ein Grund für den niedrigeren Preis steht in keinem Dokument.`
          : "Der Preis liegt über der Vereinbarung. Der Kunde könnte die Rechnung beanstanden.",
        evidence: [evidenceOf(source), evidenceOf(best)],
        amount: roundCents(Math.abs(perUnit) * best.item.quantity),
        amountBasis: `${formatNumber(best.item.quantity)} ${best.item.unit ?? ""} × ${formatEuro(Math.abs(perUnit))} Unterschied`,
        direction: under ? "underbilled" : "overbilled",
        confidence: clamp(60 + best.score * 24),
        confidenceReason: `Beide Preise stehen in den Dokumenten (${lowerFirst(theDocument(doc))} und ${lowerFirst(theDocument(best.doc))}).`,
      });
      return;
    }
  }

  // Keine Mengen vorhanden: Gesamtbeträge vergleichen.
  if (!comparable && item.total !== null && best.item.unitPrice === null) {
    const billed = roundCents(combined((value) => value.total));
    const difference = roundCents(item.total - billed);
    if (Math.abs(difference) > 1 && !context.onlyPartialInvoices) {
      const under = difference > 0;
      context.findings.push({
        category: "offer_invoice_deviation",
        title: `${item.description}: Betrag ${under ? "niedriger" : "höher"} als vereinbart`,
        whatFound: `Vereinbart waren ${formatEuro(item.total)}, berechnet wurden ${formatEuro(billed)}.`,
        whyNotable: "Die Beträge weichen voneinander ab, ohne dass ein Dokument den Grund nennt.",
        evidence: [evidenceOf(source), evidenceOf(best)],
        amount: Math.abs(difference),
        amountBasis: "Unterschied der Gesamtbeträge",
        direction: under ? "underbilled" : "overbilled",
        confidence: clamp(52 + best.score * 22),
        confidenceReason: "Beide Beträge stehen in den Dokumenten, eine Menge zum Nachrechnen fehlt.",
      });
    }
  }
}

function sameUnit(a: string | null, b: string | null): boolean {
  const normalize = (unit: string | null) => {
    const value = (unit ?? "").toLowerCase().replace(/[.\s]/g, "");
    if (/^(?:stk|stck|st|stück)$/.test(value)) return "stk";
    if (/^(?:m²|m2|qm)$/.test(value)) return "m²";
    if (/^(?:std|stunden?|h)$/.test(value)) return "std";
    if (/^(?:m|lfm|lfdm|meter)$/.test(value)) return "m";
    if (/^(?:psch|pauschale?|pa)$/.test(value)) return "psch";
    return value;
  };
  return normalize(a) === normalize(b);
}

function expectedQuantity(item: LineItem, signal: Signal | null): number | null {
  if (item.quantity === null) return null;
  if (!signal) return item.quantity;
  if (signal.to !== null) {
    // „statt 12 … 16“ passt nur, wenn die Ausgangsmenge stimmt.
    return signal.from === null || signal.from === item.quantity ? signal.to : item.quantity;
  }
  return signal.additional !== null ? item.quantity + signal.additional : item.quantity;
}

function pushQuantityFinding(
  context: Context,
  data: {
    source: Source;
    best: Match;
    billed: number;
    expected: number;
    missing: number;
    price: number | null;
    signal: SignalEntry | null;
  },
): void {
  const { source, best, billed, expected, missing, price, signal } = data;
  const { item, doc } = source;
  const unit = item.unit ?? "";
  const under = missing > 0;
  const quantity = (value: number) => `${formatNumber(value)} ${unit}`.trim();
  /** „fehlt 1 Stk“, aber „fehlen 3 Stk“ */
  const withVerb = (value: number, one: string, many: string) => `${value === 1 ? one : many} ${quantity(value)}`;
  const amount = price !== null ? roundCents(Math.abs(missing) * price) : null;
  let confidence = 56 + best.score * 28 + (signal?.signal.approved ? 6 : 0) - (signal?.signal.pending ? 25 : 0);
  let reason = `Beide Mengen stehen in den Dokumenten (${lowerFirst(theDocument(signal?.doc ?? doc))} und ${lowerFirst(theDocument(best.doc))}).`;
  if (!under) {
    confidence -= 14;
    reason = "Beide Mengen stehen in den Dokumenten. Ein größeres Aufmaß kann der Grund sein.";
  }
  if (context.onlyPartialInvoices) {
    confidence = Math.min(confidence - 35, 45);
    reason = "Bisher liegt nur eine Abschlagsrechnung vor. Der Rest kann noch in der Schlussrechnung kommen.";
  }

  context.findings.push({
    category: signal ? "scope_change" : "offer_invoice_deviation",
    title: `${item.description}: ${quantity(billed)} statt ${quantity(expected)} berechnet`,
    whatFound: signal
      ? `${inDocument(signal.doc)} wurde die Menge von ${quantity(item.quantity ?? 0)} auf ${quantity(expected)} geändert. Berechnet ${withVerb(billed, "wurde", "wurden")}.`
      : `Vereinbart ${withVerb(expected, "war", "waren")}, berechnet ${withVerb(billed, "wurde", "wurden")}.`,
    whyNotable: under
      ? `In der Rechnung ${withVerb(Math.abs(missing), "fehlt", "fehlen")}.`
      : `Es ${withVerb(Math.abs(missing), "wurde", "wurden")} mehr berechnet als vereinbart. Ein Beleg für die Mehrmenge wurde nicht gefunden.`,
    evidence: [
      ...(signal ? [evidenceFrom(signal.doc, signal.signal.sentence)] : []),
      evidenceOf(source),
      evidenceOf(best),
    ],
    amount,
    amountBasis:
      price !== null
        ? `${quantity(Math.abs(missing))} × ${formatEuro(price)} laut ${lowerFirst(theDocument(doc))}`
        : "Kein Einzelpreis gefunden",
    direction: under ? "underbilled" : "overbilled",
    confidence: clamp(confidence),
    confidenceReason: reason,
  });
}

/** Zusatzwünsche aus E-Mails und Änderungstexten, die nirgends als Position auftauchen. */
function checkSignals(context: Context): void {
  const reported: string[] = [];
  for (const { signal, doc } of context.signals) {
    if (signal.kind !== "extra" && signal.kind !== "quantity") continue;
    const subject = signal.objects.join(" ");

    const source = bestFor(context.sources, (entry) => signalScore(signal, entry.item.description));
    const inChange = source && source.value.origin === "change" && source.score >= 0.5;
    if (inChange) continue; // Der Nachtrag wird selbst geprüft.

    if (signal.kind === "quantity" && source && source.score >= 0.6 && source.value.item.quantity !== null) {
      continue; // checkMatched oder checkMissing rechnet mit der geänderten Menge.
    }

    // Ein zugesagter Festbetrag ist keine Regiearbeit, auch wenn der Stundenzettel Ähnliches nennt.
    const recorded =
      signal.amount === null &&
      context.timesheets.some(({ sheet }) =>
        sheet.rows.some((row) => signal.objects.some((topic) => similarity(topic, row.activity) >= 0.6)),
      );
    if (recorded) {
      context.notes.push(`„${shorten(signal.sentence)}“ ist im Stundennachweis erfasst und dort berücksichtigt.`);
      continue;
    }

    const billed = bestFor(context.invoiceItems, (entry) => signalScore(signal, entry.item.description));
    if (billed && billed.score >= SAME_ITEM) {
      const owner = context.sources.find((entry) => entry.matches.some((match) => match.item === billed.value.item));
      // Steht die Leistung zusätzlich in der Rechnung, ist sie abgerechnet.
      if (!owner || (billed.value.item.quantity ?? 0) > (owner.item.quantity ?? Number.POSITIVE_INFINITY)) continue;
    }

    const free = context.signals.some(
      (other) => other.signal.kind === "free" && similarity(other.signal.objects.join(" "), subject) >= SAME_ITEM,
    );
    const withdrawn = context.signals.some(
      (other) => other.signal.kind === "cancelled" && similarity(other.signal.objects.join(" "), subject) >= 0.7,
    );
    if (free || withdrawn) {
      context.notes.push(`„${shorten(signal.sentence)}“ wurde ${free ? "ohne Berechnung zugesagt" : "später zurückgenommen"}.`);
      continue;
    }

    if (reported.some((other) => similarity(other, subject) >= 0.6)) continue;
    reported.push(subject);

    const rate = hourlyRate(context);
    const hoursAmount = signal.hours !== null && rate ? roundCents(signal.hours * rate.rate) : null;
    const amount = signal.amount ?? hoursAmount;
    const noInvoice = context.invoices.length === 0;
    const isHours = signal.amount === null && signal.hours !== null;
    let confidence = signal.amount !== null ? 70 : signal.hours !== null ? 62 : 52;
    if (signal.approved) confidence += 12;
    if (signal.pending) confidence -= 26;
    if (context.onlyPartialInvoices) confidence = Math.min(confidence, 45);

    context.findings.push({
      category: isHours ? "extra_hours" : signal.amount !== null ? "unbilled_extra" : "scope_change",
      title: signal.pending ? `Anfrage: ${signal.objects.slice(0, 2).join(", ")}` : `Zusatzwunsch: ${signal.objects.slice(0, 2).join(", ")}`,
      whatFound: `${inDocument(doc)} geht es um eine zusätzliche Leistung${
        signal.hours !== null ? ` mit etwa ${formatNumber(signal.hours)} Stunden` : ""
      }${signal.amount !== null ? ` für ${formatEuro(signal.amount)}` : ""}.`,
      whyNotable: noInvoice
        ? "Es gibt noch keine Rechnung. Falls die Leistung ausgeführt wurde, gehört sie in die Schlussrechnung."
        : "Weder Angebot noch Nachtrag noch Rechnung enthalten dazu eine passende Position.",
      evidence: [signal.sentence, ...(signal.priceSentence ? [signal.priceSentence] : [])].map((sentence) => evidenceFrom(doc, sentence)),
      amount,
      amountBasis:
        signal.amount !== null
          ? "Betrag aus der Nachricht"
          : hoursAmount !== null && rate
            ? `${formatNumber(signal.hours ?? 0)} Std. × ${formatEuro(rate.rate)}`
            : "Kein Betrag genannt",
      direction: "underbilled",
      confidence: clamp(confidence),
      confidenceReason: signal.pending
        ? "Es ist nur eine Anfrage. Eine Beauftragung wurde nicht gefunden."
        : signal.approved
          ? "Der Wunsch ist eindeutig und der Kunde stimmt zu. Ob die Leistung ausgeführt wurde, wissen nur Sie."
          : "Der Wunsch steht im Text. Ob und wie er ausgeführt wurde, geht aus den Dokumenten nicht hervor.",
    });
  }
}

function invoiceHourItems(context: Context): Entry[] {
  const agreed = new Set(
    context.sources.flatMap((source) =>
      REGIE.test(source.item.description) ? [] : source.matches.map((match) => match.item),
    ),
  );
  return context.invoiceItems.filter(
    ({ item }) => HOUR_UNIT.test(item.unit ?? "") && item.quantity !== null && !agreed.has(item),
  );
}

function hourlyRate(context: Context): { rate: number; basis: string } | null {
  const billed = invoiceHourItems(context).find(({ item }) => item.unitPrice !== null);
  const agreed = context.agreedRates[0];
  if (agreed) return { rate: agreed.rate, basis: `Stundensatz laut ${lowerFirst(theDocument(agreed.doc))}` };
  if (billed?.item.unitPrice) return { rate: billed.item.unitPrice, basis: "Stundensatz aus der Rechnung" };
  if (context.projectRate) return { rate: context.projectRate, basis: "Stundensatz aus dem Projekt" };
  return null;
}

/** Nachgewiesene gegen berechnete Stunden. */
function checkHours(context: Context): void {
  const sheets = context.timesheets.filter(({ sheet }) => sheet.total !== null);
  const [first] = sheets;
  if (!first) return;

  for (const { sheet, doc } of sheets) {
    if (sheet.statedTotal === null || sheet.total === null || sheet.rows.length === 0) continue;
    const difference = roundCents(sheet.total - sheet.statedTotal);
    if (Math.abs(difference) < 0.01) continue;
    const sumLine = doc.text.split(/\r?\n/).find((line) => /^\s*(?:gesamt|summe|total)/i.test(line));
    context.findings.push({
      category: "unclear",
      title: "Summe im Stundennachweis stimmt nicht",
      whatFound: `Als Summe stehen ${formatNumber(sheet.statedTotal)} Std. da, die einzelnen Zeilen ergeben ${formatNumber(sheet.total)} Std.`,
      whyNotable: "Wird die falsche Summe übernommen, stimmt auch die Rechnung nicht.",
      evidence: [evidenceFrom(doc, (sumLine ?? sheet.rows[0]?.raw ?? "").trim())],
      amount: null,
      amountBasis: "Unterschied in Stunden, kein eigener Betrag",
      direction: "unknown",
      confidence: 74,
      confidenceReason: "Die Zeilen lassen sich nachrechnen.",
    });
  }

  const classified = sheets.every(({ sheet }) => sheet.classified);
  const recorded = roundCents(sheets.reduce((sum, { sheet }) => sum + (sheet.billable ?? 0), 0));
  const billedItems = invoiceHourItems(context);
  const billed = roundCents(billedItems.reduce((sum, { item }) => sum + (item.quantity ?? 0), 0));
  const difference = roundCents(recorded - billed);
  if (Math.abs(difference) < 0.25) return;

  const rate = hourlyRate(context);
  const under = difference > 0;
  const noInvoice = context.invoices.length === 0;
  // Ohne Kennzeichnung können die Stunden im Festpreis stecken. Dann ist nur eine Rückfrage angebracht.
  let confidence = classified ? 88 : billed > 0 ? 58 : 42;
  let reason = classified
    ? "Der Nachweis kennzeichnet die Stunden als zusätzlich, die Summe ist nachgerechnet."
    : "Der Nachweis sagt nicht, ob die Stunden schon im Festpreis enthalten sind. Bitte prüfen.";
  if (context.onlyPartialInvoices) {
    confidence = Math.min(confidence, 45);
    reason = "Bisher liegt nur eine Abschlagsrechnung vor. Die Stunden können noch in der Schlussrechnung kommen.";
  }
  if (noInvoice) confidence = Math.min(confidence, 78);
  if (!under && !classified) return;

  const sample = first.sheet.rows.find((row) => row.extra) ?? first.sheet.rows[0];
  const sumLine = first.doc.text
    .split(/\r?\n/)
    .find((line) => /^\s*(?:gesamt|summe|total)/i.test(line) && first.sheet.statedTotal === recorded);
  const quote = (sumLine ?? sample?.raw ?? "").trim();
  const [billedItem] = billedItems;

  context.findings.push({
    category: under ? "extra_hours" : "offer_invoice_deviation",
    title: under
      ? `${count(Math.abs(difference), "Stunde", "Stunden")} nicht berechnet`
      : `${count(Math.abs(difference), "Stunde", "Stunden")} mehr berechnet als nachgewiesen`,
    whatFound: noInvoice
      ? `Nachgewiesen sind ${formatNumber(recorded)} zusätzliche Stunden.`
      : `Nachgewiesen sind ${formatNumber(recorded)} Std., berechnet wurden ${formatNumber(billed)} Std.`,
    whyNotable: noInvoice
      ? "Es gibt noch keine Rechnung. Diese Stunden gehören in die Schlussrechnung."
      : under
        ? `Für ${count(Math.abs(difference), "Stunde", "Stunden")} gibt es einen Nachweis, aber keine Rechnungsposition.`
        : "Für die zusätzlich berechneten Stunden fehlt ein Nachweis. Der Kunde könnte ihn verlangen.",
    evidence: [evidenceFrom(first.doc, quote), ...(billedItem ? [evidenceOf(billedItem)] : [])],
    amount: rate ? roundCents(Math.abs(difference) * rate.rate) : null,
    amountBasis: rate
      ? `${formatNumber(Math.abs(difference))} Std. × ${formatEuro(rate.rate)}, ${rate.basis}`
      : "Kein Stundensatz gefunden. Sie können ihn im Projekt hinterlegen.",
    direction: under ? "underbilled" : "overbilled",
    confidence: clamp(confidence),
    confidenceReason: reason,
  });
}

/** Vereinbarter gegen berechneten Stundensatz. */
function checkRates(context: Context): void {
  const [agreed] = context.agreedRates;
  const conflicting = agreed && context.agreedRates.find((other) => other.rate !== agreed.rate && other.doc !== agreed.doc);
  if (agreed && conflicting) {
    context.findings.push({
      category: "unclear",
      title: "Widersprüchliche Stundensätze",
      whatFound: `${inDocument(agreed.doc)} steht ein Stundensatz von ${formatEuro(agreed.rate)}, ${lowerFirst(inDocument(conflicting.doc))} von ${formatEuro(conflicting.rate)}.`,
      whyNotable: "Es ist nicht klar, welcher Satz gilt.",
      evidence: [evidenceFrom(agreed.doc, agreed.quote), evidenceFrom(conflicting.doc, conflicting.quote)],
      amount: null,
      amountBasis: "Hängt davon ab, welcher Satz gilt",
      direction: "unknown",
      confidence: 66,
      confidenceReason: "Beide Sätze stehen in den Dokumenten, eventuell für verschiedene Tätigkeiten.",
    });
    return;
  }

  for (const entry of invoiceHourItems(context)) {
    const { item } = entry;
    if (!agreed || item.unitPrice === null || item.quantity === null) continue;
    const perHour = roundCents(agreed.rate - item.unitPrice);
    if (Math.abs(perHour) < 0.01) continue;
    const under = perHour > 0;
    context.findings.push({
      category: "offer_invoice_deviation",
      title: `Stundensatz ${under ? "niedriger" : "höher"} als vereinbart`,
      whatFound: `Vereinbart sind ${formatEuro(agreed.rate)} je Stunde, berechnet wurden ${formatEuro(item.unitPrice)}.`,
      whyNotable: under
        ? `Bei ${formatNumber(item.quantity)} Stunden wurde dadurch zu wenig berechnet.`
        : "Der Satz liegt über der Vereinbarung. Der Kunde könnte die Rechnung beanstanden.",
      evidence: [evidenceFrom(agreed.doc, agreed.quote), evidenceOf(entry)],
      amount: roundCents(Math.abs(perHour) * item.quantity),
      amountBasis: `${formatNumber(item.quantity)} Std. × ${formatEuro(Math.abs(perHour))} Unterschied`,
      direction: under ? "underbilled" : "overbilled",
      confidence: 80,
      confidenceReason: "Beide Sätze stehen wörtlich in den Dokumenten.",
    });
  }
}

/** Menge × Einzelpreis nachrechnen. */
function checkArithmetic(context: Context): void {
  for (const entry of context.invoiceItems) {
    const { item, doc } = entry;
    if (item.quantity === null || item.unitPrice === null || item.total === null) continue;
    const calculated = roundCents(item.quantity * item.unitPrice);
    const difference = roundCents(calculated - item.total);
    if (Math.abs(difference) <= Math.max(0.05, Math.abs(calculated) * 0.0005)) continue;
    const under = difference > 0;
    context.findings.push({
      category: "unclear",
      title: `Rechenfehler bei „${shorten(item.description, 50)}“`,
      whatFound: `${inDocument(doc)} stehen ${formatEuro(item.total)}. ${formatNumber(item.quantity)} × ${formatEuro(item.unitPrice)} ergibt aber ${formatEuro(calculated)}.`,
      whyNotable: under ? "Der Betrag ist zu niedrig angesetzt." : "Der Betrag ist zu hoch angesetzt.",
      evidence: [evidenceOf(entry)],
      amount: Math.abs(difference),
      amountBasis: "Unterschied zum nachgerechneten Betrag",
      direction: under ? "underbilled" : "overbilled",
      confidence: 82,
      confidenceReason: "Menge, Einzelpreis und Gesamtpreis stehen in derselben Zeile und lassen sich nachrechnen.",
    });
  }
}

/** Rechnungspositionen, für die es in den Unterlagen keine Grundlage gibt. */
function checkUnfounded(context: Context): void {
  if (!context.sources.some((source) => source.origin === "baseline")) return;
  const matched = new Set(context.sources.flatMap((source) => source.matches.map((match) => match.item)));
  const hourItems = new Set(invoiceHourItems(context).map((entry) => entry.item));

  for (const entry of context.invoiceItems) {
    const { item, doc } = entry;
    if (matched.has(item) || item.total === null || item.total <= 0) continue;
    if (LUMP_SUM.test(item.description)) continue;
    // Regiestunden haben ihre Grundlage im Stundennachweis oder im vereinbarten Satz.
    if (hourItems.has(item) && (context.timesheets.length > 0 || context.agreedRates.length > 0 || REGIE.test(item.description))) continue;
    const requested = context.signals.some(({ signal }) => signalScore(signal, item.description) >= SAME_ITEM);
    if (requested) continue;
    // Fasst die Position mehrere vereinbarte Leistungen zusammen, hat sie eine Grundlage.
    if (context.sources.some((source) => scorePair(source.item, item) >= SAME_ITEM)) continue;

    context.findings.push({
      category: "offer_invoice_deviation",
      title: `Ohne Grundlage: ${shorten(item.description, 60)}`,
      whatFound: `${inDocument(doc)} steht ${describe(item)}.`,
      whyNotable: "In Angebot, Auftrag, Änderungen und E-Mails wurde dazu nichts gefunden. Ohne Beleg könnte der Kunde die Position beanstanden.",
      evidence: [evidenceOf(entry)],
      amount: roundCents(item.total),
      amountBasis: "Betrag der berechneten Position",
      direction: "overbilled",
      confidence: 54,
      confidenceReason: "Die Position ist eindeutig. Vielleicht fehlt nur das Dokument, in dem sie vereinbart wurde.",
    });
  }
}

// ---------------------------------------------------------------------------

export function runRules(input: AnalysisInput): AnalysisResult {
  const context = prepare(input);
  const hasInvoice = context.invoices.length > 0;

  const coveredByLumpSum = hasInvoice && checkLumpSum(context);
  for (const source of context.sources) {
    if (source.origin === "baseline" && (!hasInvoice || coveredByLumpSum)) continue;
    if (source.matches.length > 0) checkMatched(context, source);
    else checkMissing(context, source);
  }
  checkSignals(context);
  checkHours(context);
  checkRates(context);
  checkArithmetic(context);
  if (hasInvoice) checkUnfounded(context);

  if (!hasInvoice && context.sources.length > 0) {
    context.notes.push("Ohne Rechnung wird nicht geprüft, ob Angebotspositionen fehlen. Laden Sie dafür die Schlussrechnung hoch.");
  }

  // Wichtigstes zuerst: viel Geld mit hoher Sicherheit.
  const rank = (finding: DraftFinding) =>
    (finding.direction === "underbilled" ? 1 : 0.4) * (finding.amount ?? 60) * finding.confidence;
  context.findings.sort((a, b) => rank(b) - rank(a));
  return { findings: context.findings.slice(0, MAX_FINDINGS), notes: context.notes };
}
