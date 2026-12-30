"use client";

/** Letzte Auffanglinie, falls sogar das Grundgerüst ausfällt. Deshalb ohne eigene Bausteine. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="de">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "4rem 1.25rem", color: "#0b2545", background: "#f3f9fd" }}>
        <h1 style={{ fontSize: "1.4rem" }}>RechnungRadar konnte nicht gestartet werden</h1>
        <p>Ihre gespeicherten Daten sind davon nicht betroffen.</p>
        <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 1.1rem", borderRadius: 12, border: 0, background: "#0b7c85", color: "#fff", fontSize: "1rem" }}>
          Erneut laden
        </button>
      </body>
    </html>
  );
}
