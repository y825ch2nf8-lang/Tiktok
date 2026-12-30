/** NFC, weil Dateinamen von Mac und iPhone Umlaute oft zerlegt speichern („u“ + Punkte). */
const lower = (text: string) => text.normalize("NFC").toLowerCase().replace(/ß/g, "ss");
const withoutAccents = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");
const plain = (text: string) => withoutAccents(lower(text));
const spelledOut = (text: string) => withoutAccents(lower(text).replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue"));

/** Findet „Müller“ auch über „Mueller“, „muller“ und umgekehrt, „Café“ über „cafe“. Alle Wörter der Suche müssen vorkommen. */
export function matchesSearch(text: string, query: string): boolean {
  const [plainText, spelledText] = [plain(text), spelledOut(text)];
  return query
    .trim()
    .split(/\s+/)
    .every((word) => plainText.includes(plain(word)) || spelledText.includes(spelledOut(word)));
}
