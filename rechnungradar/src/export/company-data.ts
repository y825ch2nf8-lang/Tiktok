import type { Repository, SessionUser } from "@/data/repository";
import type { Company, Id } from "@/domain/types";

const PARALLEL = 4;

/** Holt die Dokumenttexte in kleinen Gruppen, damit viele Dokumente die Verbindung nicht verstopfen. */
async function loadTexts(repository: Repository, ids: Id[], onProgress: (done: number, total: number) => void): Promise<Map<Id, string>> {
  const texts = new Map<Id, string>();
  const waiting = [...ids];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let id = waiting.shift(); id !== undefined; id = waiting.shift()) {
        texts.set(id, await repository.getDocumentText(id));
        onProgress(texts.size, ids.length);
      }
    }),
  );
  return texts;
}

/** Alle Daten eines Unternehmens als lesbare JSON-Datei (Recht auf Datenübertragbarkeit). */
export async function companyDataFile(
  repository: Repository,
  company: Company,
  user: SessionUser,
  onProgress: (done: number, total: number) => void = () => undefined,
): Promise<Blob> {
  const [members, projects, documents, runs, findings, tasks, events, activities] = await Promise.all([
    repository.listMembers(company.id),
    repository.listProjects(company.id),
    repository.listDocuments(company.id),
    repository.listRuns(company.id),
    repository.listFindings(company.id),
    repository.listTasks(company.id),
    repository.listEvents(company.id),
    repository.listActivities(company.id, 1000),
  ]);
  const texts = await loadTexts(repository, documents.map(({ id }) => id), onProgress);
  const data = {
    app: "RechnungRadar AI",
    exportedAt: new Date().toISOString(),
    exportedBy: user,
    company,
    members,
    projects,
    documents: documents.map((document) => ({ ...document, text: texts.get(document.id) ?? "" })),
    runs,
    findings,
    tasks,
    events,
    activities,
  };
  return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
}
