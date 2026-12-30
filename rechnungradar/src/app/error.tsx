"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <Notice
        tone="error"
        title="Diese Ansicht ist abgestürzt"
        action={
          <>
            <Button size="sm" onClick={reset}>
              Erneut laden
            </Button>
            {/* Voller Seitenwechsel, weil der Zustand dieser Seite defekt sein kann. */}
            {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
            <Button size="sm" variant="secondary" onClick={() => window.location.assign("/")}>
              Zur Startseite
            </Button>
          </>
        }
      >
        Ihre gespeicherten Daten sind davon nicht betroffen.
        {error.digest && <span className="block">Fehlernummer: {error.digest}</span>}
      </Notice>
    </main>
  );
}
