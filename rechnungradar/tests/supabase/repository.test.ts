import { SupabaseRepository } from "@/data/supabase/supabase-repository";
import { analyzeProject } from "@/server/project-analysis";
import { repositoryContract } from "../vertrag";
import { createUser } from "./umgebung";

repositoryContract("Supabase", async () => {
  const { client } = await createUser("Vertrag");
  // Im Betrieb läuft analyzeProject hinter /api/pruefung, hier direkt mit derselben Nutzersitzung.
  return new SupabaseRepository(client, (projectId) => analyzeProject(client, projectId, null));
});
