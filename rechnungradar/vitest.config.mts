import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" wirft außerhalb von Next.js absichtlich; in Unit-Tests ist das ein leeres Modul.
      "server-only": fileURLToPath(new URL("./tests/leeres-modul.ts", import.meta.url)),
    },
  },
  test: {
    include: process.env.SUPABASE_TESTS ? ["tests/supabase/**/*.test.ts"] : ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
