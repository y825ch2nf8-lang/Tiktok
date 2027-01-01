import { useBuehne } from "../buehne";
import { AB, TIPP, WORT } from "../film";
import { ankommen, anteil, fahren, F, gerade, misch, SCHATTEN, sichtbar, type Punkt2 } from "../marke";
import { Aufnahmebild, bildBei, Fenster, filmOrt, kameraBei, kasten, markeBild, tipp, type Fahrplan, type Fahrt, type FensterMass, type Kasten } from "../teile/Aufnahme";
import { Haken } from "../teile/Belege";
import { Ausschnitt, Karte } from "../teile/Karten";
import { Schritte } from "../teile/Kopf";
import { Punkt } from "../teile/Punkt";
import { Finger, Tippwelle } from "../teile/Zeiger";
import { punktImBeispiel } from "./3-Beispiel";

const T = "4-hinweis" as const;
const Z = { herein: 47.9, wechsel: 54.05, antippen: TIPP, ende: AB.nutzen };

const PLAN: Fahrplan = [
  [48.2, markeBild("handy", T, "hinweis")],
  [48.85, markeBild("handy", T, "stelle")],
  [49.75, markeBild("handy", T, "stelle")],
  [50.28, markeBild("handy", T, "sicherheit")],
  [TIPP - 0.2, markeBild("handy", T, "sicherheit") + 1],
  [TIPP, tipp("handy", T, "bestaetigen").bild],
  // Einen Moment stehen lassen: Man soll sehen, was bestätigt wird, bevor der nächste Hinweis kommt.
  [TIPP + 0.24, tipp("handy", T, "bestaetigen").bild],
  [TIPP + 0.25, tipp("handy", T, "bestaetigen").bild + 1],
  [TIPP + 1.4, markeBild("handy", T, "naechster")],
];

/* ---------- quer: Handy rechts, die Antworten groß daneben ---------- */

const HANDY = { x: 1400, y: 60, b: 398, rand: 12 };
const HANDY_ZOOM = HANDY.b / 390;
const inHandy = (k: Kasten): Kasten => ({ x: HANDY.x + HANDY.rand + k.x * HANDY_ZOOM, y: HANDY.y + HANDY.rand + k.y * HANDY_ZOOM, b: k.b * HANDY_ZOOM, h: k.h * HANDY_ZOOM });

const ANTWORTEN = [
  { datei: "antwort-stelle", ab: WORT.stelle, marke: "stelle", name: "stelle", original: { b: 316, h: 130 }, hoehe: 130, y: 96 },
  { datei: "antwort-betrag", ab: WORT.betrag, marke: "sicherheit", name: "betrag", original: { b: 316, h: 100 }, hoehe: 100, y: 430 },
  { datei: "antwort-sicherheit", ab: WORT.sicher, marke: "sicherheit", name: "sicherheit", original: { b: 316, h: 153 }, hoehe: 53, y: 704 },
] as const;
const ANTWORT = { x: 570, breite: 640, polster: 30 };

const LEISTE = kasten("handy", T, "sicherheit", "leiste");
const GROSS = { x: 88, y: 286, massstab: 1190 / LEISTE.b };
/** Meldung nach dem Bestätigen, dunkel oben im Bild. */
const MELDUNG: Kasten = { x: 12, y: 8, b: 366, h: 52 };

/* ---------- hochkant: Fenster mit Kamera ---------- */

const RAHMEN: FensterMass = { x: 64, y: 420, b: 900, h: 830 };
/** Auch hier endet jeder Ausschnitt in einer Lücke zwischen zwei Zeilen. */
const FAHRT: Fahrt = [
  [0, 0, { x: 195, y: 440, zoom: 2.308 }],
  [48.85, 0.6, { x: 195, y: 431, zoom: 2.308 }],
  [50.28, 0.53, { x: 195, y: 390, zoom: 2.308 }],
  [54.6, 0.6, { x: 195, y: 640, zoom: 2.308 }],
  [TIPP + 0.6, 0.5, { x: 195, y: 171, zoom: 2.42 }],
];
/** Abstand des Rahmens: um einen Textblock mehr als um einen Knopf. */
const LUFT = { text: 22, knopf: 10 };

/** Rahmen um das, was gerade genannt wird, in Pixeln der App. */
function rahmenBei(t: number): Kasten {
  const s = kasten("handy", T, "stelle", "stelle");
  const nach = (a: Kasten, b: Kasten, x: number): Kasten => ({ x: misch(a.x, b.x, x), y: misch(a.y, b.y, x), b: misch(a.b, b.b, x), h: misch(a.h, b.h, x) });
  let k = nach(s, kasten("handy", T, "sicherheit", "betrag"), anteil(t, 49.75, 50.28, fahren));
  const sicher = kasten("handy", T, "sicherheit", "sicherheit");
  k = nach(k, { ...sicher, h: 44 }, anteil(t, WORT.sicher - 0.25, WORT.sicher + 0.15, fahren));
  return knopfRahmen(t, k);
}

function knopfRahmen(t: number, vorher: Kasten): Kasten {
  const k = (name: string) => kasten("handy", T, "sicherheit", name);
  const stationen: Array<[number, Kasten]> = [
    [WORT.bestaetigen, k("bestaetigen")],
    [WORT.ablehnen, k("ablehnen")],
    [WORT.unklar, k("unklar")],
    [58.7, k("bestaetigen")],
  ];
  let jetzt = vorher;
  for (const [ab, ziel] of stationen) {
    const x = anteil(t, ab - 0.2, ab + 0.12, fahren);
    if (x > 0) jetzt = { x: misch(jetzt.x, ziel.x, x), y: misch(jetzt.y, ziel.y, x), b: misch(jetzt.b, ziel.b, x), h: misch(jetzt.h, ziel.h, x) };
  }
  return jetzt;
}

const inGross = (k: Kasten): Kasten => ({ x: GROSS.x + (k.x - LEISTE.x) * GROSS.massstab, y: GROSS.y + (k.y - LEISTE.y) * GROSS.massstab, b: k.b * GROSS.massstab, h: k.h * GROSS.massstab });
const amFenster = (t: number, k: Kasten): Kasten => {
  const kam = kameraBei(FAHRT, t);
  const o = filmOrt("handy", RAHMEN, kam, k);
  return { ...o, b: k.b * kam.zoom, h: k.h * kam.zoom };
};

/** Der Punkt springt von Antwort zu Antwort und landet auf „Bestätigen“. */
export function punktBeimEntscheiden(t: number, hoch: boolean): Punkt2 & { r: number } {
  const start = punktImBeispiel(AB.entscheiden, hoch);
  let p = start;
  const weiter = (ab: number, dauer: number, ziel: Punkt2, r: number) => {
    const x = anteil(t, ab - dauer, ab, fahren);
    p = { x: misch(p.x, ziel.x, x), y: misch(p.y, ziel.y, x), r: misch(p.r, r, x) };
  };
  if (hoch) {
    const ecke = (k: Kasten, luft: number) => {
      const o = amFenster(t, k);
      return { x: o.x - luft - 6, y: o.y - luft - 4 };
    };
    weiter(48.85, 0.75, ecke(rahmenBei(Math.min(t, WORT.bestaetigen - 0.21)), LUFT.text), 24);
    const leiste = amFenster(t, LEISTE);
    weiter(Z.wechsel + 0.5, 0.55, { x: leiste.x - 6, y: leiste.y + 50 }, 24);
    weiter(WORT.bestaetigen + 0.1, 0.4, ecke(rahmenBei(t), LUFT.knopf), 24);
    const knopf = amFenster(TIPP, kasten("handy", T, "sicherheit", "bestaetigen"));
    weiter(TIPP + 0.02, 0.3, { x: knopf.x + knopf.b / 2, y: knopf.y + knopf.h * 0.28 }, 26);
    return p;
  }
  ANTWORTEN.forEach((a, i) => weiter(a.ab + (i === 0 ? 0.1 : 0.15), i === 0 ? 0.85 : 0.45, { x: ANTWORT.x, y: a.y + ANTWORT.polster + 16 }, 22));
  weiter(Z.wechsel + 0.5, 0.6, { x: GROSS.x, y: GROSS.y + 66 }, 26);
  const k = inGross(kasten("handy", T, "sicherheit", "bestaetigen"));
  weiter(TIPP + 0.02, 0.35, { x: k.x + k.b / 2, y: k.y + k.h * 0.28 }, 30);
  return p;
}

/** Nach dem Tippen wird aus dem Punkt ein Haken. Hier liegt er, bis der Nutzen beginnt. */
export const hakenNachBestaetigung = (hoch: boolean): Punkt2 & { r: number } => (hoch ? { x: 66, y: 498, r: 42 } : { x: 150, y: 480, r: 62 });

export function Entscheiden() {
  const { t, hoch } = useBuehne();
  if (t < Z.herein || t > Z.ende + 0.3) return null;
  const herein = anteil(t, Z.herein, Z.herein + 0.8);
  const abgang = anteil(t, Z.ende - 0.3, Z.ende + 0.15, gerade);
  const bild = bildBei(PLAN, t);
  const p = punktBeimEntscheiden(t, hoch);
  const haken = anteil(t, TIPP + 0.02, TIPP + 0.4);
  const ablage = hakenNachBestaetigung(hoch);
  const zurAblage = anteil(t, TIPP + 0.3, TIPP + 0.95, fahren);
  const hakenOrt = { x: misch(p.x, ablage.x, zurAblage), y: misch(p.y, ablage.y, zurAblage), r: misch(p.r * 1.6, ablage.r, zurAblage) };

  return (
    <>
      {hoch ? <Hochkant t={t} bild={bild} herein={herein} abgang={abgang} /> : <Quer t={t} bild={bild} herein={herein} abgang={abgang} />}
      {t < TIPP + 0.08 && <Punkt x={p.x} y={p.y} r={p.r} wellen={[48.95, WORT.betrag + 0.15, WORT.sicher + 0.15].map((w) => anteil(t, w, w + 0.7, ankommen))} />}
      {t >= TIPP && t < Z.ende && <Haken groesse={hakenOrt.r * 2} auf={0.4 + 0.6 * haken} farbe={F.mint700} stil={{ position: "absolute", left: hakenOrt.x - hakenOrt.r, top: hakenOrt.y - hakenOrt.r, filter: "drop-shadow(0 12px 18px rgba(11,37,69,.28))" }} />}
    </>
  );
}

interface Teilbild {
  t: number;
  bild: number;
  herein: number;
  abgang: number;
}

function Ring({ k, auf, rand = 5, luft = rand + 5, radius }: { k: Kasten; auf: number; rand?: number; luft?: number; radius: number }) {
  return <div style={{ position: "absolute", left: k.x - luft, top: k.y - luft, width: k.b + luft * 2, height: k.h + luft * 2, boxSizing: "border-box", border: `${rand}px solid ${F.tinte}`, borderRadius: radius + luft, opacity: auf }} />;
}

function Quer({ t, bild, herein, abgang }: Teilbild) {
  const wechsel = anteil(t, Z.wechsel, Z.wechsel + 0.65, fahren);
  const nachTipp = anteil(t, TIPP + 0.25, TIPP + 0.55, gerade);
  const ausschnitt = inHandy(LEISTE);
  const leiste = { x: misch(ausschnitt.x, GROSS.x, wechsel), y: misch(ausschnitt.y, GROSS.y, wechsel), m: misch(HANDY_ZOOM, GROSS.massstab, wechsel) };
  const meldung = anteil(t, TIPP + 0.35, TIPP + 1.0, fahren);
  const klein = inHandy(MELDUNG);
  const gross = { x: 250, y: 392, m: 1020 / MELDUNG.b };
  const ring = inGross(knopfRahmen(t, kasten("handy", T, "sicherheit", "bestaetigen")));
  const finger = { x: ring.x + ring.b / 2, y: ring.y + ring.h * 0.62 };
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - abgang }}>
      <Schritte t={t} hoch={false} auftritt={[Z.herein, Z.herein, Z.herein, Z.herein]} klein={1} stand={3} abgang={anteil(t, Z.wechsel - 0.1, Z.wechsel + 0.25, gerade)} />

      <div style={{ position: "absolute", left: HANDY.x, top: HANDY.y, transform: `translateX(${(1 - herein) * 640}px)`, padding: HANDY.rand, background: F.tinte, borderRadius: 58, boxShadow: SCHATTEN.karte }}>
        <div style={{ position: "relative", width: HANDY.b, height: 800 * HANDY_ZOOM, borderRadius: 46, overflow: "hidden", background: F.seite }}>
          <Aufnahmebild geraet="handy" teil={T} bild={bild} />
        </div>
      </div>

      {/* Drei Antworten lösen sich aus dem Handy und werden groß */}
      {ANTWORTEN.map((a, i) => {
        const auf = anteil(t, a.ab - 0.3, a.ab + 0.4, fahren);
        if (auf <= 0 || wechsel >= 1) return null;
        const von = inHandy(kasten("handy", T, a.marke, a.name));
        const massstab = misch(von.b / ANTWORT.breite, 1, auf);
        const weg = anteil(t, Z.wechsel - 0.05 + i * 0.05, Z.wechsel + 0.3 + i * 0.05, gerade);
        return (
          <div key={a.name} style={{ position: "absolute", left: misch(von.x - ANTWORT.polster * massstab, ANTWORT.x, auf), top: misch(von.y - ANTWORT.polster * massstab, a.y, auf), transform: `scale(${massstab}) translateX(${-60 * weg}px)`, transformOrigin: "0 0", opacity: Math.min(anteil(auf, 0, 0.15, gerade), 1 - weg) }}>
            <Karte datei={a.datei} breite={ANTWORT.breite} original={a.original} hoehe={a.hoehe} polster={ANTWORT.polster} radius={26} />
          </div>
        );
      })}

      {wechsel > 0 && nachTipp < 1 && <Ausschnitt geraet="handy" teil={T} bild={Math.min(bild, tipp("handy", T, "bestaetigen").bild)} bereich={LEISTE} massstab={leiste.m} radius={20} stil={{ left: leiste.x, top: leiste.y, opacity: Math.min(anteil(wechsel, 0, 0.1, gerade), 1 - nachTipp) }} />}
      <Ring k={ring} auf={sichtbar(t, WORT.bestaetigen - 0.12, TIPP + 0.2, 0.15, 0.15)} radius={14 * GROSS.massstab * 0.95} rand={7} />
      <Tippwelle ort={finger} t={t} wann={TIPP} groesse={260} />
      <Finger ort={finger} t={t} tipps={[TIPP]} groesse={118} />

      {meldung > 0 && <Ausschnitt geraet="handy" teil={T} bild={bild} bereich={MELDUNG} massstab={misch(HANDY_ZOOM, gross.m, meldung)} radius={14} stil={{ left: misch(klein.x, gross.x, meldung), top: misch(klein.y, gross.y, meldung), background: F.tinte, opacity: anteil(meldung, 0, 0.1, gerade) }} />}
    </div>
  );
}

function Hochkant({ t, bild, herein, abgang }: Teilbild) {
  const kamera = kameraBei(FAHRT, t);
  const ring = amFenster(t, rahmenBei(t));
  // Nach dem Tippen bleibt der Finger stehen, während die Seite darunter weiterfährt.
  const knopf = amFenster(Math.min(t, TIPP), kasten("handy", T, "sicherheit", "bestaetigen"));
  const finger = { x: knopf.x + knopf.b / 2, y: knopf.y + knopf.h * 0.62 };
  const auf = Math.max(sichtbar(t, WORT.stelle - 0.1, 49.95, 0.2, 0.2), sichtbar(t, 50.15, Z.wechsel + 0.1, 0.2, 0.25), sichtbar(t, WORT.bestaetigen - 0.12, TIPP + 0.15, 0.15, 0.15));
  return (
    <div style={{ position: "absolute", inset: 0, opacity: Math.min(anteil(herein, 0, 0.4, gerade), 1 - abgang), transform: `translateY(${(1 - herein) * 300}px)` }}>
      <Schritte t={t} hoch auftritt={[0, 0, 0, Z.herein]} klein={1} stand={3} abgang={0} />
      <Fenster geraet="handy" mass={RAHMEN} kamera={kamera} lagen={[{ teil: T, plan: [[0, bild], [1, bild]], ab: 0 }]} t={t} radius={34} />
      <Ring k={ring} auf={auf} luft={t < Z.wechsel + 0.5 ? LUFT.text : LUFT.knopf} radius={t < Z.wechsel + 0.5 ? 10 : 26} />
      <Tippwelle ort={finger} t={t} wann={TIPP} groesse={220} />
      <Finger ort={finger} t={t} tipps={[TIPP]} />
    </div>
  );
}

