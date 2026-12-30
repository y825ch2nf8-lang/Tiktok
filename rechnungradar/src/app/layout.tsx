import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { readPublicConfig } from "@/server/config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "RechnungRadar AI", template: "%s | RechnungRadar AI" },
  description:
    "RechnungRadar vergleicht Angebot, Auftrag, Änderungen und Schlussrechnung und zeigt vergessene abrechenbare Leistungen.",
  applicationName: "RechnungRadar AI",
  appleWebApp: { capable: true, title: "RechnungRadar", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false, date: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f9fd",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Jede Seite entsteht pro Anfrage, weil die Sicherheitsrichtlinie eine Einmal-Kennung braucht.
  await connection();
  return (
    <html lang="de">
      <body className="min-h-dvh">
        <Providers config={readPublicConfig()}>{children}</Providers>
      </body>
    </html>
  );
}
