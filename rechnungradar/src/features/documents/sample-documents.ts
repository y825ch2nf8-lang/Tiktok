import { loadSampleFile } from "@/data/demo/sample-file";

/** Erfundene Unterlagen eines Kita-Umbaus, liegen unter public/beispiele/kita. */
export const SAMPLE_DOCUMENTS = [
  "Angebot_AN-2026-126.pdf",
  "Auftrag_Gemeinde_Wolkenburg.docx",
  "E-Mail_Spiegel_und_Leitung.eml",
  "Stundennachweis_Kita.xlsx",
  "Schlussrechnung_RE-2026-211.pdf",
];

/** Echte Dateien zum Ausprobieren. Sie laufen durch dasselbe Auslesen wie eigene Dokumente. null, wenn eine fehlt. */
export async function loadSampleDocuments(): Promise<File[] | null> {
  const files = await Promise.all(
    SAMPLE_DOCUMENTS.map(async (name) => {
      const data = await loadSampleFile(`beispiele/kita/${name}`);
      return data ? new File([data], name) : null;
    }),
  );
  const loaded = files.filter((file) => file !== null);
  return loaded.length === SAMPLE_DOCUMENTS.length ? loaded : null;
}
