"use client";

import { ChevronDown, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/shell/app-shell";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/feedback";
import { LoadError } from "@/components/ui/load-error";
import { useMembers, useTasks } from "@/data/queries";
import { useWorkspace } from "@/data/workspace";
import { byDue, dueGroup } from "@/domain/due";
import { memberRoleLabel } from "@/domain/labels";
import type { Task } from "@/domain/types";
import { cn } from "@/lib/cn";
import { count, toIsoDate } from "@/lib/format";
import { TaskRows } from "../tasks/task-rows";

/** Wer kümmert sich um was? Pro Person die offenen Aufgaben, dazu alles, was noch niemand übernommen hat. */
export function TeamTab() {
  const members = useMembers();
  const tasks = useTasks();
  const { canManage } = useWorkspace();
  const [openId, setOpenId] = useState<string | null>(null);

  if (members.isError || tasks.isError) {
    return (
      <LoadError
        error={members.error ?? tasks.error}
        onRetry={() => {
          void members.refetch();
          void tasks.refetch();
        }}
      />
    );
  }
  if (!members.data || !tasks.data) return <ListSkeleton />;

  const open = tasks.data.filter((task) => task.status !== "done").sort(byDue);
  const unassigned = open.filter((task) => !task.assigneeId);
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <ul className="divide-y divide-line">
          {members.data.map((member) => (
            <PersonRow
              key={member.userId}
              icon={<Avatar name={member.name} className="size-11" />}
              name={member.name}
              detail={memberRoleLabel[member.role]}
              tasks={open.filter((task) => task.assigneeId === member.userId)}
              open={openId === member.userId}
              onToggle={() => toggle(member.userId)}
            />
          ))}
          {unassigned.length > 0 && (
            <PersonRow
              icon={
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-line-strong text-ink-3">
                  <UserRound className="size-5" aria-hidden="true" />
                </span>
              }
              name="Noch niemand zuständig"
              detail="Tippen Sie auf eine Aufgabe, um sie zuzuteilen."
              tasks={unassigned}
              open={openId === "niemand"}
              onToggle={() => toggle("niemand")}
            />
          )}
        </ul>
      </Card>
      {canManage && (
        <LinkButton href="/einstellungen?bereich=team" variant="secondary">
          Team verwalten
        </LinkButton>
      )}
    </div>
  );
}

function PersonRow({ icon, name, detail, tasks, open, onToggle }: { icon: ReactNode; name: string; detail: string; tasks: Task[]; open: boolean; onToggle: () => void }) {
  const today = toIsoDate(new Date());
  const overdue = tasks.filter((task) => dueGroup(task.dueDate, today) === "overdue").length;
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} disabled={tasks.length === 0} className="flex min-h-18 w-full items-center gap-3.5 px-5 py-3 text-left transition-colors enabled:hover:bg-sunken">
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{name}</span>
          <span className="block text-sm text-ink-2">{detail}</span>
        </span>
        <span className="shrink-0 text-right text-sm">
          <span className="block font-semibold">{tasks.length === 0 ? "Nichts offen" : count(tasks.length, "Aufgabe", "Aufgaben")}</span>
          {overdue > 0 && <span className="block font-semibold text-red-700">{overdue} überfällig</span>}
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-ink-3 transition-transform", open && "rotate-180", tasks.length === 0 && "invisible")} aria-hidden="true" />
      </button>
      {open && tasks.length > 0 && (
        <div className="border-t border-line bg-sunken">
          <TaskRows tasks={tasks} showProject showAssignee={false} />
        </div>
      )}
    </li>
  );
}
