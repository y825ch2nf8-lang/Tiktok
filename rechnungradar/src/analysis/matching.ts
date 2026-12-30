/**
 * Vergleicht Leistungsbezeichnungen, die Menschen unterschiedlich schreiben:
 * „Trockenbauwände einseitig beplankt“ und „Trockenbauwand, einseitig beplankt“.
 */

/** Wörter ohne eigene Aussage. */
const STOP_WORDS = new Set(
  (
    "und mit ohne der die das den dem des ein eine einen einer einem eines in im an am auf aus bei fur von vom zu zum zur " +
    "bis je pro ca zzgl oder auch bitte noch als sowie nach laut gemass gem lt uber unter vor wie inkl inklusive exkl " +
    "cat typ art nr pos"
  ).split(" "),
);

/** Tätigkeiten und Füllwörter: zählen, aber nur schwach. „Montage WC“ ist nicht „Montage Dusche“. */
const GENERIC_STEMS = new Set(
  (
    "liefer lieferung montier montiert montage einbau einbauen eingebaut verleg verlegt verlegung setz gesetzt " +
    "anschliess angeschloss anschluss herstell ausfuhr ausfuhrung erstell erstellt arbeit durchfuhr leistung position " +
    "pauschal pauschale komplett material zusatzlich zusatz extra weiter weitere neu fachgerecht vorhand gemass " +
    "bauseit liefern montieren verlegen setzen arbeiten entsorg entsorgung"
  ).split(" "),
);

export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss");
}

/** Sehr einfache Grundform: entfernt übliche Endungen. „Wände“ und „Wand“ werden beide zu „wand“. */
export function stem(word: string): string {
  const folded = fold(word);
  if (folded.length <= 4) return folded;
  for (const suffix of ["ern", "en", "er", "es", "em", "te", "e", "n", "s", "t"]) {
    if (folded.endsWith(suffix) && folded.length - suffix.length >= 4) {
      return folded.slice(0, -suffix.length);
    }
  }
  return folded;
}

interface Token {
  stem: string;
  weight: number;
}

function tokenize(text: string): Token[] {
  const seen = new Set<string>();
  const tokens: Token[] = [];
  for (const word of fold(text).split(/[^a-z0-9]+/)) {
    if (word.length < 2 || STOP_WORDS.has(word)) continue;
    const base = stem(word);
    if (seen.has(base)) continue;
    seen.add(base);
    const numeric = /\d/.test(word);
    const generic = GENERIC_STEMS.has(base) || GENERIC_STEMS.has(word);
    tokens.push({ stem: base, weight: numeric ? 0.3 : generic ? 0.25 : 1 });
  }
  return tokens;
}

function trigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const result = new Set<string>();
  for (let index = 0; index < padded.length - 2; index += 1) result.add(padded.slice(index, index + 3));
  return result;
}

function wordSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (/\d/.test(short) || short.length < 4) return 0;
  // Deutsche Zusammensetzungen: Das Grundwort steht hinten („Vinylboden“ ist ein Boden) …
  if (long.endsWith(short)) return 0.8;
  // … das Bestimmungswort vorn („Vinylboden“ hat mit Vinyl zu tun).
  if (long.startsWith(short)) return 0.75;
  const left = trigrams(a);
  const right = trigrams(b);
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared += 1;
  const dice = (2 * shared) / (left.size + right.size);
  return dice >= 0.72 ? dice * 0.9 : 0;
}

/** 0 = verschiedene Leistungen, 1 = gleiche Bezeichnung. Ab etwa 0,55 ist es dieselbe Leistung. */
export function similarity(left: string, right: string): number {
  const a = tokenize(left);
  const b = tokenize(right);
  if (a.length === 0 || b.length === 0) return 0;

  const pairs: Array<{ i: number; j: number; value: number }> = [];
  a.forEach((tokenA, i) =>
    b.forEach((tokenB, j) => {
      const value = wordSimilarity(tokenA.stem, tokenB.stem);
      if (value > 0) pairs.push({ i, j, value });
    }),
  );
  pairs.sort((x, y) => y.value - x.value);

  const usedA = new Set<number>();
  const usedB = new Set<number>();
  let shared = 0;
  let strongShared = 0;
  for (const { i, j, value } of pairs) {
    if (usedA.has(i) || usedB.has(j)) continue;
    usedA.add(i);
    usedB.add(j);
    const weight = Math.min(a[i]?.weight ?? 0, b[j]?.weight ?? 0);
    shared += weight * value;
    if (weight === 1) strongShared += value;
  }

  const sum = (tokens: Token[]) => tokens.reduce((total, token) => total + token.weight, 0);
  const weightA = sum(a);
  const weightB = sum(b);
  const dice = (2 * shared) / (weightA + weightB);
  const containment = shared / Math.min(weightA, weightB);
  const score = Math.max(dice, 0.5 * dice + 0.5 * containment);
  // Ohne ein gemeinsames Hauptwort sind es verschiedene Leistungen, egal wie gleich der Rest klingt.
  const strongInBoth = a.some((token) => token.weight === 1) && b.some((token) => token.weight === 1);
  return strongInBoth && strongShared < 0.6 ? Math.min(score, 0.3) : Math.min(score, 1);
}

/** Hauptwörter, die nichts über eine Leistung aussagen. */
const NON_TOPICS = new Set(
  (
    "sie ihr ihre ihnen ihrem ihren ihrer termin termine rückfrage rückfragen frage fragen grüße gruß dank information " +
    "informationen unterlagen rechnung rechnungen angebot angebote auftrag nachtrag mail e-mail email telefonat telefon uhr " +
    "woche wochen montag dienstag mittwoch donnerstag freitag samstag sonntag januar februar märz april mai juni juli " +
    "august september oktober november dezember herr herrn frau familie team damen herren kosten preis preise euro " +
    "bescheid rückmeldung besprechung absprache vereinbarung punkt punkte thema änderung änderungen wunsch wünsche " +
    "position positionen pos stunde stunden aufwand mehraufwand projekt baustelle beispiel ende anfang heute morgen " +
    "stück meter anhang betreff datum von an ordnung zuschlag freigabe ausführung zeit tag tage"
  ).split(" "),
);

/**
 * Hauptwörter eines deutschen Satzes. Nutzt aus, dass Hauptwörter großgeschrieben werden.
 * Das erste Wort zählt nur, wenn es nicht bloß wegen des Satzanfangs groß ist.
 */
export function topicWords(sentence: string): string[] {
  const words = sentence.match(/[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9-]*/g) ?? [];
  const result: string[] = [];
  words.forEach((word, index) => {
    if (!/^[A-ZÄÖÜ]/.test(word) || word.length < 2) return;
    if (NON_TOPICS.has(word.toLowerCase())) return;
    if (index === 0 && /(?:en|em|er|es|st|te|lich|dem|ch|ir|tte|ann)$/i.test(word) && word.length < 12) return;
    if (/^(?:Der|Die|Das|Den|Dem|Ein|Eine|Einen|Wir|Ich|Es|Bitte|Und|Aber|Auch|Dazu|Noch|Im|In|Am|An|Auf|Für|Mit|Was|Wie|Wer|Wo|Wann|Warum|Wieso|Welche[nrs]?|Hallo|Liebe[rs]?|Guten|Moin|Danke|Viele|Beste|Hiermit|Statt|Sehr)$/.test(word)) return;
    if (!result.includes(word)) result.push(word);
  });
  return result;
}
