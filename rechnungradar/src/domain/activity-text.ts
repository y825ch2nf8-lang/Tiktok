import { formatEuro } from "@/lib/format";
import { documentKindLabel, projectStatusLabel } from "./labels";
import type { Activity, DocumentKind, ProjectStatus } from "./types";

/** Satzteil nach dem Namen: „Jana Berger hat …“ */
export function activityText({ type, payload }: Activity): string {
  const name = payload.name ? `„${payload.name}“` : "";
  const title = `„${payload.title ?? ""}“`;
  switch (type) {
    case "project_created":
      return `hat das Projekt ${name} angelegt`;
    case "project_status_changed":
      return `hat ${name} auf „${projectStatusLabel[payload.status as ProjectStatus] ?? payload.status}“ gesetzt`;
    case "project_deleted":
      return `hat das Projekt ${name} gelöscht`;
    case "document_added": {
      if (Number(payload.count) > 1) return `hat ${payload.count} Dokumente hochgeladen`;
      const kind = documentKindLabel[payload.kind as DocumentKind];
      return `hat ${name} hochgeladen${kind ? ` (${kind})` : ""}`;
    }
    case "document_deleted":
      return `hat das Dokument ${name} gelöscht`;
    case "analysis_finished": {
      const found = Number(payload.findings ?? 0);
      if (found === 0) return "hat eine Prüfung gestartet: keine neuen Hinweise";
      return `hat eine Prüfung gestartet: ${found === 1 ? "1 Hinweis" : `${found} Hinweise`} gefunden`;
    }
    case "finding_decided": {
      if (payload.status === "confirmed") {
        return `hat ${title} bestätigt${typeof payload.amount === "number" ? ` (${formatEuro(payload.amount)})` : ""}`;
      }
      return payload.status === "rejected" ? `hat ${title} abgelehnt` : `hat ${title} als unklar markiert`;
    }
    case "task_created":
      return `hat die Aufgabe ${title} angelegt`;
    case "task_completed":
      return `hat die Aufgabe ${title} erledigt`;
    case "member_joined":
      return "ist dem Team beigetreten";
  }
}

const HOUR = 3_600_000;

/** Fasst mehrere Uploads derselben Person zu einem Eintrag zusammen. Erwartet die neuesten Einträge zuerst. */
export function groupActivities(activities: Activity[]): Activity[] {
  const result: Activity[] = [];
  for (const activity of activities) {
    const last = result.at(-1);
    const joins =
      last?.type === "document_added" &&
      activity.type === "document_added" &&
      last.actorId === activity.actorId &&
      last.projectId === activity.projectId &&
      Math.abs(Date.parse(last.createdAt) - Date.parse(activity.createdAt)) < HOUR;
    if (joins) result[result.length - 1] = { ...last, payload: { ...last.payload, count: Number(last.payload.count ?? 1) + 1 } };
    else result.push(activity);
  }
  return result;
}
