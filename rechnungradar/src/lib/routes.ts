import type { Step } from "@/domain/flow";
import type { Id } from "@/domain/types";

/** Adresse eines Projekts, wahlweise mit geöffnetem Schritt oder Hinweis. Ohne Schritt öffnet es dort, wo es weitergeht. */
export function projectPath(projectId: Id, target: { step?: Step; finding?: Id } = {}): string {
  const query = new URLSearchParams();
  if (target.step) query.set("schritt", target.step);
  if (target.finding) query.set("hinweis", target.finding);
  const search = query.toString();
  return `/projekte/${projectId}${search ? `?${search}` : ""}`;
}
