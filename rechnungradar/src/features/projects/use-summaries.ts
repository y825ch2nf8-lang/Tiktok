"use client";

import { useMemo } from "react";
import { useDocuments, useFindings, useProjects } from "@/data/queries";
import { summarizeProjects, type ProjectSummary } from "@/domain/stats";

/** Projekte mit ihren Dokumenten, Hinweisen und Summen. */
export function useProjectSummaries(): { summaries: ProjectSummary[] | null; error: unknown; retry: () => void } {
  const projects = useProjects();
  const documents = useDocuments();
  const findings = useFindings();
  const summaries = useMemo(
    () => (projects.data && documents.data && findings.data ? summarizeProjects(projects.data, documents.data, findings.data) : null),
    [projects.data, documents.data, findings.data],
  );
  return {
    summaries,
    error: summaries ? null : (projects.error ?? documents.error ?? findings.error),
    retry: () => {
      for (const query of [projects, documents, findings]) if (query.isError) void query.refetch();
    },
  };
}
