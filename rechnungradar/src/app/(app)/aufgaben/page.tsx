import type { Metadata } from "next";
import { TasksPage } from "@/features/tasks/tasks-page";

export const metadata: Metadata = { title: "Aufgaben" };

export default function Page() {
  return <TasksPage />;
}
