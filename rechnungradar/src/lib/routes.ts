import type { Id } from "@/domain/types";

export const PROJECT_TABS = ["dokumente", "pruefung", "rechnung", "aufgaben"] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

/** Adresse eines Projekts, wahlweise mit geöffnetem Reiter oder Hinweis. */
export function projectPath(projectId: Id, target: { tab?: ProjectTab; finding?: Id } = {}): string {
  const query = new URLSearchParams();
  if (target.tab) query.set("ansicht", target.tab);
  if (target.finding) query.set("hinweis", target.finding);
  const search = query.toString();
  return `/projekte/${projectId}${search ? `?${search}` : ""}`;
}
