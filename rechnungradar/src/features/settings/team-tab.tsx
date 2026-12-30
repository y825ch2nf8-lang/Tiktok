"use client";

import { UserPlus, X } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/shell/app-shell";
import { Button, IconButton } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { ListSkeleton } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { useToast } from "@/components/ui/toast";
import { useAction, useInvitations, useMembers } from "@/data/queries";
import { errorMessage } from "@/data/repository";
import { useWorkspace } from "@/data/workspace";
import { memberRoleLabel } from "@/domain/labels";
import { MEMBER_ROLES, type Invitation, type Member, type MemberRole } from "@/domain/types";
import { formatDate } from "@/lib/format";
import { InviteDialog } from "./invite-dialog";

const ROLE_TEXT: Array<[MemberRole, string]> = [
  ["owner", "darf alles, auch das Unternehmen löschen."],
  ["admin", "verwaltet zusätzlich Team, Unternehmen und fremde Einträge."],
  ["member", "arbeitet mit allen Projekten, Dokumenten, Hinweisen und Aufgaben."],
];

export function TeamTab() {
  const { canManage, role, user } = useWorkspace();
  const members = useMembers();
  const toast = useToast();
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);

  const changeRole = useAction((repository, input: { member: Member; role: MemberRole }, companyId) => repository.updateMemberRole(companyId, input.member.userId, input.role), ["members"]);
  const remove = useAction((repository, member: Member, companyId) => repository.removeMember(companyId, member.userId), ["members", "tasks"], { silent: true });

  if (members.isError) return <LoadError error={members.error} onRetry={() => void members.refetch()} />;
  if (!members.data) return <ListSkeleton />;

  const owners = members.data.filter((member) => member.role === "owner").length;
  /** Rollen, die man selbst vergeben darf. Die Datenbank prüft das noch einmal. */
  const assignable = MEMBER_ROLES.filter((entry) => role === "owner" || entry !== "owner");
  const editable = (member: Member) => canManage && (role === "owner" || member.role !== "owner") && !(member.role === "owner" && owners === 1);

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <SectionHeader
          title="Team"
          className="px-5 pt-4 pb-2"
          action={
            canManage && (
              <Button size="sm" icon={<UserPlus className="size-4.5" aria-hidden="true" />} onClick={() => setInviting(true)}>
                Einladen
              </Button>
            )
          }
        />
        <ul className="divide-y divide-line">
          {members.data.map((member) => (
            <li key={member.userId} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 px-5 py-3.5">
              <Avatar name={member.name} className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">
                  {member.name}
                  {member.userId === user.id && <span className="font-normal text-ink-2"> (Sie)</span>}
                </span>
                <span className="block text-sm break-words text-ink-2">{member.email}</span>
              </span>
              {editable(member) ? (
                <span className="flex items-center gap-1 max-sm:w-full max-sm:pl-14.5">
                  <Select
                    aria-label={`Rolle von ${member.name}`}
                    className="flex-1 sm:w-40"
                    value={member.role}
                    disabled={changeRole.isPending}
                    onChange={(event) => {
                      const next = event.target.value as MemberRole;
                      changeRole.mutate({ member, role: next }, { onSuccess: () => toast.success(`${member.name}: ${memberRoleLabel[next]}`) });
                    }}
                  >
                    {assignable.map((entry) => (
                      <option key={entry} value={entry}>
                        {memberRoleLabel[entry]}
                      </option>
                    ))}
                  </Select>
                  {member.userId !== user.id && (
                    <IconButton label={`${member.name} aus dem Unternehmen entfernen`} onClick={() => setRemoving(member)}>
                      <X className="size-5" aria-hidden="true" />
                    </IconButton>
                  )}
                </span>
              ) : (
                <span className="text-ink-2">{memberRoleLabel[member.role]}</span>
              )}
            </li>
          ))}
        </ul>
        <dl className="space-y-1 border-t border-line bg-sunken px-5 py-4 text-sm text-ink-2">
          {ROLE_TEXT.map(([entry, text]) => (
            <div key={entry}>
              <dt className="inline font-semibold text-ink">{memberRoleLabel[entry]}</dt> <dd className="inline">{text}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {canManage && <Invitations />}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
          remove.reset();
        }}
        title={`${removing?.name ?? ""} entfernen?`}
        confirmLabel="Entfernen"
        busy={remove.isPending}
        error={remove.isError ? errorMessage(remove.error) : null}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing, {
            onSuccess: () => {
              toast.success(`${removing.name} hat keinen Zugriff mehr`);
              setRemoving(null);
            },
          });
        }}
      >
        <p>Der Zugriff auf dieses Unternehmen endet sofort. Projekte, Dokumente und Entscheidungen bleiben erhalten, zugeteilte Aufgaben sind danach wieder frei.</p>
      </ConfirmDialog>
    </div>
  );
}

function Invitations() {
  const invitations = useInvitations();
  const toast = useToast();
  const revoke = useAction((repository, invitation: Invitation) => repository.revokeInvitation(invitation.id), ["invitations"]);
  if (invitations.isError) return <LoadError error={invitations.error} onRetry={() => void invitations.refetch()} />;
  if (!invitations.data?.length) return null;
  return (
    <Card className="overflow-hidden">
      <SectionHeader title="Offene Einladungen" className="px-5 pt-4 pb-2" />
      <ul className="divide-y divide-line">
        {invitations.data.map((invitation) => (
          <li key={invitation.id} className="flex items-center gap-3 px-5 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{invitation.email ?? "Link ohne feste Adresse"}</span>
              <span className="block text-sm text-ink-2">
                {memberRoleLabel[invitation.role]}, gültig bis {formatDate(invitation.expiresAt)}
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              busy={revoke.isPending && revoke.variables.id === invitation.id}
              onClick={() => revoke.mutate(invitation, { onSuccess: () => toast.success("Einladung widerrufen. Der Link funktioniert nicht mehr.") })}
            >
              Widerrufen
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
