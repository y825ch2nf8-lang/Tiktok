import type { Mode, PublicConfig } from "@/lib/config";
import { DemoRepository } from "./demo/demo-repository";
import { DataError, type Repository } from "./repository";
import { SupabaseRepository } from "./supabase/supabase-repository";

export function createRepository(mode: Mode, config: PublicConfig): Repository {
  if (mode === "demo") return new DemoRepository({ aiAvailable: config.demoAiAvailable });
  if (!config.supabase) throw new DataError(config.supabaseProblem ?? "Supabase ist nicht eingerichtet.", "offline");
  return new SupabaseRepository(config.supabase);
}
