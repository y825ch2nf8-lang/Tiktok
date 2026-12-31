import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Stellen, die einen Server oder eigene Adressen brauchen. Alles andere ist derselbe Code wie in der App. */
const REPLACED: Record<string, string> = {
  "next/link": "./ersatz/link.tsx",
  "next/navigation": "./ersatz/navigation.ts",
  "@/lib/load-page": "./ersatz/load-page.ts",
  "@/lib/replace-url": "./ersatz/replace-url.ts",
  "@/lib/demo-mode": "./ersatz/demo-mode.ts",
  "@/lib/asset-url": "./ersatz/asset-url.ts",
  "@/lib/save-file": "./ersatz/save-file.ts",
  "@/data/demo/sample-file": "./ersatz/sample-file.ts",
  "@/features/settings/connection-status": "./ersatz/connection-status.ts",
};

export default defineConfig({
  root: file("."),
  base: "./",
  publicDir: false,
  plugins: [
    tailwindcss(),
    {
      // Der PDF-Baukasten bringt ein Farbprofil für PDF/A mit, das die App nicht benutzt.
      name: "ohne-farbprofil",
      generateBundle(_options, bundle) {
        for (const name of Object.keys(bundle)) if (name.endsWith(".icc")) delete bundle[name];
      },
    },
  ],
  resolve: {
    alias: [
      ...Object.entries(REPLACED).map(([find, replacement]) => ({ find, replacement: file(replacement) })),
      { find: /^@\//, replacement: `${file("../src")}/` },
    ],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 3000,
    rolldownOptions: {
      // „use client“ ist nur für den Next.js-Server wichtig, hier läuft alles im Browser.
      onwarn: (warning, warn) => warning.code !== "MODULE_LEVEL_DIRECTIVE" && warn(warning),
    },
  },
});
