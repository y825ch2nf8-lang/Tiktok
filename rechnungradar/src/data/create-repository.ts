import { createDemoState, DEMO_SCHEMA } from "@/demo/create-state";
import type { Mode, PublicConfig } from "@/lib/config";
import { DemoRepository } from "./demo/demo-repository";
import { DemoStore } from "./demo/store";
import { DataError, type Repository } from "./repository";
import { SupabaseRepository } from "./supabase/supabase-repository";

/** Einer für die ganze Seite. Ohne Browserspeicher ginge sonst verloren, was in einem anderen Bereich angelegt wurde. */
let demoStore: DemoStore | undefined;

export function createRepository(mode: Mode, config: PublicConfig): Repository {
  if (mode === "demo") {
    demoStore ??= new DemoStore(DEMO_SCHEMA, () => createDemoState(new Date()));
    return new DemoRepository({ aiAvailable: config.demoAiAvailable }, demoStore);
  }
  if (!config.supabase) throw new DataError(config.supabaseProblem ?? "Supabase ist nicht eingerichtet.", "offline");
  return new SupabaseRepository(config.supabase);
}
