import Link from "next/link";
import { Avatar } from "@/components/shell/app-shell";
import { activityText } from "@/domain/activity-text";
import type { Activity, Member, Project } from "@/domain/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { projectPath } from "@/lib/routes";

export function ActivityList({ activities, members, projects }: { activities: Activity[]; members: Member[]; projects: Project[] }) {
  const names = new Map(members.map((member) => [member.userId, member.name]));
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  return (
    <ul className="divide-y divide-line">
      {activities.map((activity) => {
        const name = (activity.actorId && names.get(activity.actorId)) || "Früheres Mitglied";
        const project = activity.projectId ? projectNames.get(activity.projectId) : undefined;
        return (
          <li key={activity.id} className="flex gap-3 px-5 py-3.5">
            <Avatar name={name} className="mt-0.5 size-8" />
            <div className="min-w-0 text-sm">
              <p className="break-words">
                <span className="font-semibold">{name}</span> {activityText(activity)}
              </p>
              <p className="text-ink-2">
                <time dateTime={activity.createdAt} title={formatDateTime(activity.createdAt)}>
                  {formatRelative(activity.createdAt)}
                </time>
                {project && activity.type !== "project_created" && activity.projectId && (
                  <>
                    {" in "}
                    <Link href={projectPath(activity.projectId)} className="underline underline-offset-3 hover:text-ink">
                      {project}
                    </Link>
                  </>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
