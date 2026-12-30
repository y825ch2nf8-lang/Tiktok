import type { Metadata } from "next";
import { ProjectPage } from "@/features/projects/project-page";

export const metadata: Metadata = { title: "Projekt" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectPage projectId={id} />;
}
