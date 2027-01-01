import { useBuehne } from "../buehne";
import { anteil, fahren, F, gerade, misch, SCHRIFT } from "../marke";
import { Marke } from "./Logo";

/** Kopfzeile, in die das Logo nach dem Radar wandert und aus der es am Schluss wieder groß wird. */
export const kopf = (hoch: boolean) => (hoch ? { x: 64, y: 196, groesse: 42 } : { x: 88, y: 76, groesse: 36 });

/** Logo und Hinweis auf die Beispieldaten, solange die App zu sehen ist. */
export function Kopf({ von, bis }: { von: number; bis: number }) {
  const { t, hoch } = useBuehne();
  if (t < von || t > bis) return null;
  const k = kopf(hoch);
  const hinweis = Math.min(anteil(t, von + 1.6, von + 2.0, gerade), 1 - anteil(t, bis - 0.45, bis - 0.15, gerade));
  return (
    <>
      <div style={{ position: "absolute", left: k.x, top: k.y - k.groesse * 0.16 }}>
        <Marke groesse={k.groesse} />
      </div>
      <div style={{ position: "absolute", fontFamily: SCHRIFT, fontWeight: 600, fontSize: hoch ? 32 : 28, lineHeight: 1, color: F.tinte2, whiteSpace: "nowrap", opacity: hinweis, ...(hoch ? { right: 1080 - 964, top: k.y + 6 } : { left: k.x, top: 868 }) }}>Demo mit Beispieldaten</div>
    </>
  );
}

const SCHRITTE = ["Projekt anlegen", "Dokumente hinzufügen", "KI-Prüfung starten", "Hinweise prüfen"];

/**
 * Die vier Schritte: erst groß als Übersicht, dann als Begleiter neben der App.
 * stand läuft von 0 bis 3 und sagt, bei welchem Schritt der Film gerade ist.
 */
export function Schritte({ t, hoch, auftritt, klein, stand, abgang }: { t: number; hoch: boolean; auftritt: readonly number[]; klein: number; stand: number; abgang: number }) {
  const gross = hoch ? { x: 76, y: 470, abstand: 196, kreis: 118, schrift: 78 } : { x: 150, y: 196, abstand: 172, kreis: 112, schrift: 88 };
  const neben = hoch ? { x: 64, y: 314, abstand: 96, massstab: 0.7 } : { x: 88, y: 318, abstand: 112, massstab: 0.42 };
  const { kreis, schrift } = gross;
  return (
    <>
      {SCHRITTE.map((name, i) => {
        const da = anteil(t, auftritt[i]!, auftritt[i]! + 0.55);
        const abstand = i - stand;
        const aktiv = misch(1, Math.max(0, 1 - Math.abs(abstand) * 1.6), klein);
        const fertig = klein > 0.5 ? Math.min(1, Math.max(0, -abstand * 1.6)) : 0;
        const x = misch(gross.x, neben.x, klein);
        // Hochkant bleibt nur der aktuelle Schritt stehen, die anderen rollen darüber und darunter weg.
        const y = misch(gross.y + i * gross.abstand, hoch ? neben.y + abstand * neben.abstand : neben.y + i * neben.abstand, klein);
        const zeigen = da * (1 - abgang) * (hoch ? misch(1, Math.max(0, 1 - Math.abs(abstand) * 1.5), klein) : 1);
        if (zeigen <= 0.002) return null;
        const farbe = fertig > 0.5 || aktiv > 0.4 ? F.tuerkis600 : F.linieStark;
        return (
          <div key={name} style={{ position: "absolute", left: x, top: y, opacity: zeigen, transform: `translateX(${(1 - da) * -46}px) scale(${misch(1, neben.massstab, klein)})`, transformOrigin: "0 0", display: "flex", alignItems: "center", gap: kreis * 0.34, height: kreis, fontFamily: SCHRIFT, whiteSpace: "nowrap" }}>
            <div style={{ position: "relative", width: kreis, height: kreis, flex: "none" }}>
              <div style={{ position: "absolute", inset: -kreis * 0.11, borderRadius: "50%", background: F.tuerkis100, opacity: aktiv * (1 - fertig) * klein, transform: `scale(${0.8 + 0.2 * aktiv})` }} />
              <div style={{ position: "absolute", inset: 0, borderRadius: "50%", boxSizing: "border-box", border: `${kreis * 0.065}px solid ${farbe}`, background: fertig > 0.5 ? F.tuerkis600 : F.weiss, display: "flex", alignItems: "center", justifyContent: "center", fontSize: kreis * 0.52, fontWeight: 800, color: aktiv > 0.4 ? F.tuerkis700 : F.tinte3, lineHeight: 1 }}>
                {fertig > 0.5 ? (
                  <svg width={kreis * 0.56} height={kreis * 0.56} viewBox="0 0 24 24" style={{ transform: `scale(${0.6 + 0.4 * fertig})` }}>
                    <path d="M4.5 12.6l5 5L19.5 7" fill="none" stroke={F.weiss} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  i + 1
                )}
              </div>
            </div>
            <span style={{ fontSize: schrift, fontWeight: aktiv > 0.4 ? 800 : 600, letterSpacing: "-0.018em", lineHeight: 1, color: aktiv > 0.4 ? F.tinte : F.tinte3 }}>{name}</span>
          </div>
        );
      })}
    </>
  );
}

/** Läuft bei jeder Schaltzeit weich um eins weiter. */
export const schrittStand = (t: number, zeiten: number[]) => zeiten.reduce((s, z) => s + anteil(t, z, z + 0.45, fahren), 0);
