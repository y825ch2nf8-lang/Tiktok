import "server-only";
import { readEnv, readSupabaseConfig, type PublicConfig } from "@/lib/config";

export function readPublicConfig(): PublicConfig {
  const aiAvailable = readEnv("OPENAI_API_KEY") !== null;
  return {
    ...readSupabaseConfig(),
    aiAvailable,
    demoAiAvailable: aiAvailable && readEnv("ALLOW_DEMO_AI") === "true",
  };
}
