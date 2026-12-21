"use client";
// Fragt den API-Token einmal ab. Er steht in backend/data/api_token (wird beim ersten Start erzeugt)
// oder in der Umgebungsvariable API_TOKEN. Gespeichert wird er nur im Browser (localStorage).
import { useEffect, useRef, useState } from "react";

export function TokenDialog({ onDone }: { onDone: (token: string | null) => void }) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  return (
    <div className="drawer-backdrop center" onClick={() => onDone(null)}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="token-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onDone(value.trim() || null);
        }}
      >
        <h2 id="token-title">API-Token eingeben</h2>
        <p className="small">
          Steuerbefehle (Not-Aus, Positionen schließen, Freigaben) brauchen den Token. Du findest ihn in{" "}
          <code className="mono">backend/data/api_token</code> oder in der Umgebungsvariable <code className="mono">API_TOKEN</code>. Er wird nur in
          diesem Browser gespeichert.
        </p>
        <input
          ref={input}
          type="password"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="API-Token"
          placeholder="Token"
        />
        <div className="btn-row">
          <button type="submit" className="btn btn-primary" disabled={!value.trim()}>
            Speichern
          </button>
          <button type="button" className="btn" onClick={() => onDone(null)}>
            Abbrechen
          </button>
        </div>
      </form>
    </div>
  );
}
