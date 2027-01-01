import { useBuehne } from "../buehne";
import { WORT } from "../film";
import { ankommen, anteil, fahren, fallen, F, gerade, misch, mischPunkt, SCHRIFT, sichtbar, type Punkt2 } from "../marke";
import { textbreite } from "../schrift";
import { Dokument, Rechnungsblatt } from "../teile/Belege";
import { kopf } from "../teile/Kopf";
import { Marke } from "../teile/Logo";
import { GRUND, halbkreis } from "../teile/Grundradar";
import { Punkt } from "../teile/Punkt";

/** Maße für quer (1920×1080) und hochkant (1080×1920). */
const QUER = {
  frage: { x: 150, y: 300, groesse: 170, zeilen: ["„Können Sie das noch", "schnell mitmachen"] },
  linie: [636, 806] as [number, number],
  punktX: [360, 214] as [number, number],
  radius: 23,
  blatt: { breite: 860, groesse: 30, mitte: 1376 },
  monate: { y: 96, groesse: 240 },
  radar: { x: 960, y: 872, r: 700, knoten: 100, schild: 38 },
  marke: { x: 960, y: 664, groesse: 100 },
  fund: { x: 772, y: 408, r: 34 },
};
const HOCH: typeof QUER = {
  frage: { x: 92, y: 440, groesse: 148, zeilen: ["„Können", "Sie das noch", "schnell", "mitmachen"] },
  linie: [1020, 1100],
  punktX: [128, 108],
  radius: 26,
  blatt: { breite: 900, groesse: 32, mitte: 514 },
  monate: { y: 370, groesse: 210 },
  radar: { x: 500, y: 1214, r: 410, knoten: 84, schild: 36 },
  marke: { x: 514, y: 400, groesse: 96 },
  fund: { x: 330, y: 1038, r: 34 },
};
export const zeitstrahlMasse = (hoch: boolean) => (hoch ? HOCH : QUER);

const TAG = 64;
const GRAD = Math.PI / 180;
/** Wo die Dokumente auf dem Halbkreis sitzen, in Grad, und wann der Strahl sie nennt. */
const KNOTEN = [
  { name: "Angebot", winkel: 160, wann: WORT.angebot },
  { name: "Auftrag", winkel: 118, wann: WORT.auftrag },
  { name: "Änderungen", winkel: 62, wann: WORT.aenderungen },
  { name: "Rechnung", winkel: 20, wann: WORT.rechnung },
];

const BIEGEN = [9.75, 10.95] as const;
const WEG = [18.05, 18.75] as const;

/** Der Zeitstrahl biegt sich zum Halbkreis: gleiche Linie, immer stärker gekrümmt. */
function bogen(u: number, k: number, b: number, linie: number, radar: { x: number; y: number; r: number }): Punkt2 {
  const winkel = Math.max(1e-4, k * Math.PI);
  const laenge = misch(b + 240, Math.PI * radar.r, k);
  const rho = laenge / winkel;
  const phi = (u - 0.5) * winkel;
  const oben = misch(linie, radar.y - radar.r, k);
  return { x: misch(b / 2, radar.x, k) + rho * Math.sin(phi), y: oben + rho * (1 - Math.cos(phi)) };
}

/** Winkel des Strahls: einmal schnell durch, dann im Takt der genannten Dokumente. */
function strahl(t: number): number {
  const erste = 180 * (1 - anteil(t, 10.35, 11.35, fahren));
  if (t < 11.9) return erste;
  const halte: Array<[number, number]> = [[12.0, 180], ...KNOTEN.map((k): [number, number] => [k.wann + 0.08, k.winkel]), [KNOTEN[3]!.wann + 0.7, 0]];
  for (let i = 1; i < halte.length; i++) {
    const [t0, w0] = halte[i - 1]!;
    const [t1, w1] = halte[i]!;
    if (t <= t1) return misch(w0, w1, anteil(t, t0, t1, gerade));
  }
  return 180 * (1 - anteil(t, 16.0, 17.4, fahren));
}

/** Position und Größe des Punkts, solange er zum Zeitstrahl und zum Radar gehört. */
export function punktAufZeitstrahl(t: number, hoch: boolean): { x: number; y: number; r: number; stauchen: number } {
  const m = zeitstrahlMasse(hoch);
  const letzte = m.frage.zeilen.length - 1;
  const { groesse } = m.frage;
  const start = { x: m.frage.x + textbreite(m.frage.zeilen[letzte]!, groesse) + 0.234 * groesse, y: m.frage.y + letzte * groesse * 1.05 + 0.8 * groesse - 0.073 * groesse };
  const r0 = 0.09 * groesse;
  const fall = anteil(t, 2.3, 2.95, fallen);
  const huepfer = t > 2.95 && t < 3.45 ? Math.sin(anteil(t, 2.95, 3.45, gerade) * Math.PI) * groesse * 0.2 : 0;
  const linie = misch(m.linie[0], m.linie[1], anteil(t, 4.4, 5.9, fahren));
  const x = misch(misch(start.x, m.punktX[0], anteil(t, 2.3, 2.95, gerade)), m.punktX[1], anteil(t, 4.4, 5.9, fahren));
  const ausholen = Math.sin(anteil(t, 2.05, 2.3, gerade) * Math.PI) * groesse * 0.07;
  const auf = { x, y: misch(start.y - ausholen, linie, fall) - huepfer };
  const zumRadar = anteil(t, BIEGEN[0], BIEGEN[1] + 0.1, fahren);
  const ort = mischPunkt(auf, m.fund, zumRadar);
  const gefunden = anteil(t, WORT.fehlen - 0.1, WORT.fehlen + 0.4);
  return {
    x: ort.x,
    y: ort.y - Math.sin(zumRadar * Math.PI) * 90,
    r: misch(misch(misch(r0, m.radius, fall), m.radius * 0.62, zumRadar), m.fund.r, gefunden),
    stauchen: t > 2.95 && t < 3.15 ? 1 - 0.3 * Math.sin(anteil(t, 2.95, 3.15, gerade) * Math.PI) : t > 2.4 && t < 2.95 ? 1.12 : 1,
  };
}

export function Zeitstrahl() {
  const { b, hoch, t } = useBuehne();
  const m = zeitstrahlMasse(hoch);
  if (t > WEG[1]) return null;

  const { groesse, zeilen } = m.frage;
  const hinab = anteil(t, 2.3, 3.05, fahren);
  const linie = misch(m.linie[0], m.linie[1], anteil(t, 4.4, 5.9, fahren));
  const strecke = 52 * TAG + m.punktX[0] - m.blatt.mitte;
  const fahrt = anteil(t, 4.35, 6.0, fahren) * strecke;
  const punkt = punktAufZeitstrahl(t, hoch);
  const biegung = anteil(t, BIEGEN[0], BIEGEN[1], fahren);
  const weg = anteil(t, WEG[0], WEG[1], fahren);
  const linieDa = anteil(t, 2.35, 3.0);
  const blattOben = anteil(t, 5.2, 6.25);
  const zumKnoten = anteil(t, BIEGEN[0], BIEGEN[1], fahren);
  const luecke = anteil(t, WORT.nichtDarauf - 0.1, WORT.nichtDarauf + 0.5);

  // Punkte der Linie, gerade oder gebogen
  const linienzug = Array.from({ length: 73 }, (_, i) => bogen(i / 72, biegung, b, linie, m.radar)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const winkel = strahl(t);
  const strahlDa = Math.max(sichtbar(t, 10.35, 11.5, 0.15, 0.3), sichtbar(t, 11.95, KNOTEN[3]!.wann + 0.75, 0.25, 0.3), sichtbar(t, 16.0, 17.4, 0.2, 0.4)) * (1 - weg);
  const ringe = anteil(t, 10.3, 11.3);
  const { x: rx, y: ry, r } = m.radar;
  const ziel = kopf(hoch);
  const schild = 1 - anteil(t, WEG[0] - 0.1, WEG[0] + 0.25, gerade);

  return (
    <div style={{ position: "absolute", inset: 0, fontFamily: SCHRIFT, color: F.tinte }}>
      {/* Die Frage. Ihr Punkt gehört nicht zur Schrift, er fällt gleich heraus. */}
      {t < 3.2 && (
        <div style={{ position: "absolute", inset: 0, transform: `translateY(${-hinab * (hoch ? 1100 : 900)}px)`, opacity: 1 - anteil(t, 2.5, 2.95, gerade) }}>
          {zeilen.map((zeile, i) => (
            <div key={zeile} style={{ position: "absolute", left: m.frage.x, top: m.frage.y + i * groesse * 1.05, fontSize: groesse, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1, whiteSpace: "nowrap" }}>
              {zeile.startsWith("„") ? (
                <>
                  <span style={{ position: "absolute", right: "100%" }}>„</span>
                  {zeile.slice(1)}
                </>
              ) : (
                zeile
              )}
              {i === zeilen.length - 1 && (
                <>
                  <Fragezeichen groesse={groesse} />
                  <span>“</span>
                </>
              )}
            </div>
          ))}
          <div style={{ position: "absolute", left: m.frage.x + 4, top: m.frage.y + zeilen.length * groesse * 1.05 + groesse * 0.34, fontSize: hoch ? 50 : 46, fontWeight: 500, color: F.tinte2 }}>Ihr Kunde, mitten im Projekt</div>
        </div>
      )}

      {/* Monate ziehen vorbei */}
      {t > 4.2 && t < 7 && (
        <div style={{ position: "absolute", left: 0, top: m.monate.y, opacity: sichtbar(t, 4.35, 6.2, 0.3, 0.5), fontSize: m.monate.groesse, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1, color: "#d9e8f1", whiteSpace: "nowrap" }}>
          {[
            ["November", 9],
            ["Dezember", 37],
          ].map(([name, tag]) => (
            <span key={name} style={{ position: "absolute", left: m.punktX[0] + Number(tag) * TAG - fahrt * 1.12 }}>
              {name}
            </span>
          ))}
        </div>
      )}

      {/* Radar: Fläche, Ringe, Strahl. Wächst aus dem gebogenen Zeitstrahl und schrumpft am Ende ins Logo. */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
        {/* Quer schrumpft das Radar ins Logo. Hochkant sinkt es an den unteren Rand und läuft dort weiter mit. */}
        <g style={hoch ? { transform: `translate(${misch(0, GRUND.x - rx, weg)}px, ${misch(0, GRUND.y - ry, weg)}px) scale(${misch(1, GRUND.r / r, weg)})`, transformOrigin: `${rx}px ${ry}px` } : { transform: `translate(${misch(0, ziel.x + ziel.groesse * 0.66 - rx, weg)}px, ${misch(0, ziel.y + ziel.groesse * 0.9 - ry, weg)}px) scale(${misch(1, (ziel.groesse * 0.43) / r, weg)})`, transformOrigin: `${rx}px ${ry}px`, opacity: 1 - anteil(t, WEG[1] - 0.2, WEG[1], gerade) }}>
          {ringe > 0 && (
            <g opacity={ringe}>
              <path d={halbkreis(rx, ry, r)} fill={F.flaeche} opacity={biegung ** 4} />
              <path d={halbkreis(rx, ry, r * 0.42 * ringe)} fill={F.tuerkis50} />
              <path d={halbkreis(rx, ry, r * 0.42 * ringe)} fill="none" stroke={F.linieStark} strokeWidth={2} />
              <path d={halbkreis(rx, ry, r * 0.71 * ringe)} fill="none" stroke={F.linieStark} strokeWidth={2} />
            </g>
          )}
          {strahlDa > 0 && (
            <g opacity={strahlDa} style={{ transform: `rotate(${180 - winkel}deg)`, transformOrigin: `${rx}px ${ry}px` }}>
              <clipPath id="nur-oben">
                <path d={halbkreis(rx, ry, r)} style={{ transform: `rotate(${winkel - 180}deg)`, transformOrigin: `${rx}px ${ry}px` }} />
              </clipPath>
              <g clipPath="url(#nur-oben)">
                {[34, 22, 11].map((g) => (
                  <path key={g} d={`M${rx} ${ry}L${rx - r} ${ry}A${r} ${r} 0 0 0 ${rx - r * Math.cos(g * GRAD)} ${ry + r * Math.sin(g * GRAD)}Z`} fill={F.tuerkis500} opacity={0.13} />
                ))}
                <line x1={rx} y1={ry} x2={rx - r} y2={ry} stroke={F.tuerkis500} strokeWidth={4} />
              </g>
            </g>
          )}
          {linieDa > 0 && <polyline points={linienzug.join(" ")} fill="none" stroke={biegung > 0.5 ? F.linieStark : F.linieStark} strokeWidth={4} strokeLinecap="round" opacity={linieDa} />}
          {ringe > 0 && <line x1={rx - r * ringe} x2={rx + r * ringe} y1={ry} y2={ry} stroke={F.linieStark} strokeWidth={4} strokeLinecap="round" opacity={ringe} />}
        </g>
        {/* Wochenstriche und Daten */}
        {linieDa > 0 && biegung < 0.3 && (
          <g opacity={linieDa * (1 - biegung / 0.3)}>
            {Array.from({ length: 12 }, (_, i) => m.punktX[0] + i * 7 * TAG - fahrt).map((x, i) => (
              <line key={i} x1={x} x2={x} y1={linie - 11} y2={linie + 11} stroke={F.linieStark} strokeWidth={4} strokeLinecap="round" />
            ))}
          </g>
        )}
      </svg>

      {/* Was aus der Frage wurde */}
      <Arbeit punkt={punkt} t={t} hoch={hoch} linie={linie} />

      {/* Die Rechnung, Wochen später. Danach schrumpft sie auf ihren Platz am Radar. */}
      {t > 5.1 && t < BIEGEN[1] + 0.02 && (
        <BlattZuKnoten t={t} auf={blattOben} zu={zumKnoten} m={m} linie={linie} fahrt={fahrt} luecke={luecke} hoch={hoch} />
      )}

      {/* Die vier Dokumente */}
      {t > BIEGEN[0] &&
        KNOTEN.map(({ name, winkel: w, wann }, i) => {
          const ort = bogen(1 - w / 180, biegung, b, linie, m.radar);
          const kommt = [10.05, 10.2, 10.6, 10.88][i]!;
          const da = i === 3 ? anteil(t, kommt, kommt + 0.12, gerade) : anteil(t, kommt, kommt + 0.6);
          const haken = anteil(t, wann + 0.02, wann + 0.32);
          const k = m.radar.knoten;
          const fort = anteil(t, WEG[0] - 0.05 + i * 0.03, WEG[0] + 0.35 + i * 0.03, fahren);
          return (
            <div key={name} style={{ position: "absolute", left: misch(ort.x, rx, fort * 0.5), top: misch(ort.y, ry, fort * 0.5), opacity: 1 - fort }}>
              <Dokument breite={k} haken={haken} stil={{ position: "absolute", left: -k / 2, top: -k * 0.64, transform: `scale(${da * (1 + 0.07 * Math.sin(haken * Math.PI)) * (1 - fort * 0.6)})` }} />
              <div style={{ position: "absolute", left: 0, bottom: k * 0.64 + m.radar.schild * 0.38, transform: "translateX(-50%)", fontSize: m.radar.schild, fontWeight: 700, lineHeight: 1, whiteSpace: "nowrap", color: haken > 0.3 ? F.tinte : F.tinte3, opacity: anteil(t, kommt + 0.1, kommt + 0.45, gerade) * schild }}>{name}</div>
            </div>
          );
        })}

      {/* Name und Zeichen, vom Strahl aufgedeckt */}
      <Kopfmarke t={t} hoch={hoch} />

      {/* Der Punkt, erst übersehen, dann gefunden */}
      {t < WEG[1] && (
        <>
          {t > WORT.fehlen - 0.1 && (
            <div style={{ position: "absolute", left: m.fund.x + m.fund.r + 30, top: m.fund.y, transform: `translateY(-50%) translateX(${(1 - anteil(t, WORT.fehlen, WORT.fehlen + 0.5)) * -24}px)`, opacity: anteil(t, WORT.fehlen, WORT.fehlen + 0.3, gerade) * schild, lineHeight: 1.12, whiteSpace: "nowrap" }}>
              <div style={{ fontSize: hoch ? 58 : 60, fontWeight: 800, letterSpacing: "-0.02em" }}>11 Stunden</div>
              <div style={{ fontSize: hoch ? 38 : 38, fontWeight: 600, color: F.tinte2 }}>nicht auf der Rechnung</div>
            </div>
          )}
          <Punkt
            {...mitWeg(punkt, { x: ziel.x + (ziel.groesse * 1.32 * 28.6) / 40, y: ziel.y - ziel.groesse * 0.16 + (ziel.groesse * 1.32 * 15.4) / 40, r: (ziel.groesse * 1.32 * 3.6) / 40 }, weg)}
            stauchen={punkt.stauchen}
            wellen={[anteil(t, 2.95, 3.85, ankommen), ...[0, 0.45, 0.9].map((d) => anteil(t, WORT.fehlen + d, WORT.fehlen + d + 1.1, ankommen)), t > 8 && t < 9.8 ? ((t - 8.2) % 0.95) / 0.95 : 0]}
          />
        </>
      )}
    </div>
  );
}

const mitWeg = (p: { x: number; y: number; r: number }, z: { x: number; y: number; r: number }, k: number) => ({ x: misch(p.x, z.x, k), y: misch(p.y, z.y, k), r: misch(p.r, z.r, k) });

/** Das Fragezeichen der Schrift (Stärke 800), aber ohne Punkt. */
function Fragezeichen({ groesse }: { groesse: number }) {
  return (
    <svg width={groesse * 0.503} height={groesse} viewBox="0 -800 503 1000" style={{ display: "inline-block", verticalAlign: "top", overflow: "visible", marginRight: groesse * -0.02 }}>
      <path
        transform="scale(1 -1)"
        fill={F.tinte}
        d="M171 224Q160 224 160 236V275Q160 309 177 334 194 359 219 378 243 399 268 417 293 436 310 456 327 476 327 501 327 527 308 539 289 552 251 552 204 552 187 532 171 511 172 474 172 459 160 459H54Q46 459 43 464 41 468 40 476 37 572 89 619 141 667 254 667 363 667 415 630 467 592 467 519 467 473 450 439 433 405 408 381 384 357 359 338 333 319 316 301 299 283 299 261L298 236Q298 224 287 224Z"
      />
    </svg>
  );
}

/** Beschriftung des Punkts: groß nach der Landung, danach klein am Rand. */
function Arbeit({ punkt, t, hoch, linie }: { punkt: Punkt2; t: number; hoch: boolean; linie: number }) {
  if (t < 2.95 || t > 10.3) return null;
  const da = anteil(t, 3.0, 3.5);
  const rand = anteil(t, 4.4, 5.6, fahren);
  const fort = 1 - anteil(t, 9.65, 9.95, gerade);
  const text = { fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1, whiteSpace: "nowrap" as const };
  if (hoch) {
    return (
      <>
        <div style={{ position: "absolute", left: 76, top: linie - 70, transform: `translateY(calc(-100% + ${(1 - da) * 40}px))`, opacity: da * (1 - anteil(t, 4.3, 4.65, gerade)) }}>
          <div style={{ ...text, fontSize: 138 }}>11 Stunden</div>
          <div style={{ ...text, fontSize: 138, marginTop: 4 }}>zusätzlich</div>
          <div style={{ fontSize: 48, fontWeight: 500, color: F.tinte2, marginTop: 26 }}>Alte Leitung ausgebaut</div>
        </div>
        <div style={{ position: "absolute", left: 76, top: linie + 50, opacity: anteil(t, 5.0, 5.5, gerade) * fort }}>
          <div style={{ ...text, fontSize: 58 }}>11 Stunden zusätzlich</div>
        </div>
        <div style={{ position: "absolute", left: 76, top: linie + 44, fontSize: 42, fontWeight: 600, color: F.tinte2, opacity: da * (1 - anteil(t, 4.3, 4.65, gerade)) }}>26. Oktober</div>
      </>
    );
  }
  const groesse = misch(118, 62, rand);
  return (
    <>
      <div style={{ position: "absolute", left: punkt.x - 24, top: linie - 66, transform: `translateY(calc(-100% + ${(1 - da) * 40}px))`, opacity: da * fort }}>
        <div style={{ ...text, fontSize: groesse }}>11 Stunden zusätzlich</div>
        <div style={{ fontSize: misch(46, 36, rand), fontWeight: 500, color: F.tinte2, marginTop: 16, whiteSpace: "nowrap" }}>Alte Leitung ausgebaut</div>
      </div>
      <div style={{ position: "absolute", left: punkt.x - 24, top: linie + 42, fontSize: 36, fontWeight: 600, color: F.tinte2, opacity: da * fort }}>26. Oktober</div>
    </>
  );
}

/** Die Rechnung, erst groß und lesbar. Am Ende schrumpft sie auf ihren Platz am Halbkreis und wird dort zum Dokumentzeichen. */
function BlattZuKnoten({ t, auf, zu, m, linie, fahrt, luecke, hoch }: { t: number; auf: number; zu: number; m: typeof QUER; linie: number; fahrt: number; luecke: number; hoch: boolean }) {
  const x = m.punktX[0] + 52 * TAG - fahrt;
  const { breite, groesse } = m.blatt;
  const w = 20 * GRAD;
  const ziel = { x: m.radar.x + m.radar.r * Math.cos(w), y: m.radar.y - m.radar.r * Math.sin(w) };
  const fuss = mischPunkt({ x, y: linie - 34 }, { x: ziel.x, y: ziel.y + m.radar.knoten * 0.45 }, zu);
  const klein = Math.exp(misch(0, Math.log((m.radar.knoten * 1.15) / breite), zu));
  const puls = t > 8.2 && t < 9.7 ? ((t - 8.2) % 0.95) / 0.95 : 0;
  return (
    <>
      <div style={{ position: "absolute", left: hoch ? 964 : x, top: linie + (hoch ? 54 : 42), transform: `translateX(${hoch ? -100 : -50}%)`, fontSize: hoch ? 42 : 36, fontWeight: 600, color: F.tinte2, whiteSpace: "nowrap", opacity: auf * (1 - anteil(zu, 0, 0.2, gerade)) }}>17. Dezember</div>
      <div style={{ position: "absolute", left: fuss.x - breite / 2, bottom: `calc(100% - ${fuss.y}px)`, transform: `translateY(${(1 - auf) * 140}px) scale(${klein})`, transformOrigin: "50% 100%", opacity: auf * (1 - anteil(zu, 0.93, 1, gerade)) }}>
        <Rechnungsblatt breite={breite} groesse={groesse} zeilen={anteil(t, 5.75, 7.0, gerade) * 6} luecke={luecke} puls={puls} lueckeText="11 Stunden fehlen" />
      </div>
    </>
  );
}

/** Logo mit Namen: erscheint hinter dem Strahl und wandert danach in die Kopfzeile. */
function Kopfmarke({ t, hoch }: { t: number; hoch: boolean }) {
  const m = zeitstrahlMasse(hoch);
  if (t < 10.5) return null;
  const auf = anteil(t, 10.62, 11.2, fahren);
  const weg = anteil(t, WEG[0], WEG[1], fahren);
  const ziel = kopf(hoch);
  const g = m.marke.groesse;
  const breite = textbreite("RechnungRadar AI", g, 800, -0.015) + (hoch ? 0 : g * 1.68);
  const start = { x: hoch ? 76 : m.marke.x - breite / 2, y: m.marke.y - (hoch ? 0 : g * 0.66) };
  const massstab = misch(1, ziel.groesse / g, weg);
  // Hochkant steht das Zeichen über dem Namen, in der Kopfzeile daneben. Dazwischen wird übergeblendet.
  return (
    <>
      <div style={{ position: "absolute", left: misch(start.x, ziel.x, weg), top: misch(start.y, ziel.y - ziel.groesse * 0.16, weg), transform: `scale(${massstab})`, transformOrigin: "0 0", clipPath: `inset(-20% ${(1 - auf) * 100}% -20% -20%)`, opacity: hoch ? 1 - anteil(t, WEG[0], WEG[0] + 0.3, gerade) : t < WEG[1] ? 1 : 0 }}>
        <Marke groesse={g} untereinander={hoch} punkt={0} />
      </div>
      {hoch && (
        <div style={{ position: "absolute", left: ziel.x, top: ziel.y - ziel.groesse * 0.16, opacity: t < WEG[1] ? anteil(t, WEG[0] + 0.25, WEG[1], gerade) : 0 }}>
          <Marke groesse={ziel.groesse} punkt={0} />
        </div>
      )}
    </>
  );
}

