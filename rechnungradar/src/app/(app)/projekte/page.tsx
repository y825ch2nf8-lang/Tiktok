import type { Metadata } from "next";
import { ProjectList } from "@/features/projects/project-list";

export const metadata: Metadata = { title: "Projekte" };

export default function ProjectsPage() {
  return <ProjectList />;
}
