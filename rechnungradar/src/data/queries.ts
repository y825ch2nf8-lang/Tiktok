"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/toast";
import { errorMessage, type Repository } from "./repository";
import { useWorkspace } from "./workspace";

/** Bereiche, die einzeln neu geladen werden können. */
export type Entity =
  | "projects"
  | "documents"
  | "findings"
  | "runs"
  | "tasks"
  | "events"
  | "activities"
  | "members"
  | "invitations";

function useCompanyQuery<T>(entity: Entity, load: (repository: Repository, companyId: string) => Promise<T>) {
  const { repository, company } = useWorkspace();
  return useQuery({ queryKey: [company.id, entity], queryFn: () => load(repository, company.id) });
}

export const useProjects = () => useCompanyQuery("projects", (repository, id) => repository.listProjects(id));
export const useDocuments = () => useCompanyQuery("documents", (repository, id) => repository.listDocuments(id));
export const useFindings = () => useCompanyQuery("findings", (repository, id) => repository.listFindings(id));
export const useRuns = () => useCompanyQuery("runs", (repository, id) => repository.listRuns(id));
export const useTasks = () => useCompanyQuery("tasks", (repository, id) => repository.listTasks(id));
export const useEvents = () => useCompanyQuery("events", (repository, id) => repository.listEvents(id));
export const useMembers = () => useCompanyQuery("members", (repository, id) => repository.listMembers(id));
export const useInvitations = () => useCompanyQuery("invitations", (repository, id) => repository.listInvitations(id));
export const useActivities = () => useCompanyQuery("activities", (repository, id) => repository.listActivities(id, 40));

export function useDocumentText(documentId: string | null) {
  const { repository, company } = useWorkspace();
  return useQuery({
    queryKey: [company.id, "document-text", documentId],
    queryFn: () => repository.getDocumentText(documentId ?? ""),
    enabled: documentId !== null,
  });
}

/**
 * Eine Änderung ausführen, danach die betroffenen Bereiche neu laden.
 * Fehler erscheinen als Meldung, außer das aufrufende Formular zeigt sie selbst (silent).
 */
export function useAction<Input, Output>(
  run: (repository: Repository, input: Input, companyId: string) => Promise<Output>,
  touches: Entity[],
  options: { silent?: boolean } = {},
) {
  const { repository, company } = useWorkspace();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (input: Input) => run(repository, input, company.id),
    onSuccess: () =>
      Promise.all(
        [...new Set<Entity>([...touches, "activities"])].map((entity) =>
          queryClient.invalidateQueries({ queryKey: [company.id, entity] }),
        ),
      ),
    onError: (error) => {
      if (!options.silent) toast.error(errorMessage(error));
    },
  });
}
