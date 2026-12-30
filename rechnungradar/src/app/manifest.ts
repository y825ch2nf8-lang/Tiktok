import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RechnungRadar AI",
    short_name: "RechnungRadar",
    description: "Vergessene abrechenbare Leistungen finden, bevor die Rechnung rausgeht.",
    lang: "de",
    start_url: "/uebersicht",
    display: "standalone",
    background_color: "#f3f9fd",
    theme_color: "#f3f9fd",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
