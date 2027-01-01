import { useBuehne } from "../buehne";
import { AB, ABLAUF, SCHRITTE_AB, WORT } from "../film";
import { ankommen, anteil, fahren, F, gerade, misch, sichtbar, SCHRIFT, type Punkt2 } from "../marke";
import { Fenster, filmOrt, kameraBei, kasten, markeBild, mitte, tipp, type Fahrt, type FensterMass, type Geraet, type Kasten, type Lage } from "../teile/Aufnahme";
import { Schritte, schrittStand } from "../teile/Kopf";
import { Finger, Maus, Tippwelle, wegBei, type Weg } from "../teile/Zeiger";

/** Wann in der App was passiert. Alles andere richtet sich danach. */
const Z = ABLAUF;

/** Wann nach einem Tipp die nächste Seite steht. Die App wechselt sofort, der Film gibt dem Knopf einen Moment. */
const SEITE = { angelegt: Z.anlegen + 0.03, gespeichert: Z.speichern + 0.055, pruefung: Z.pruefung + 0.08 };

const RAHMEN: Record<Geraet, FensterMass> = { breit: { x: 560, y: 96, b: 1280, h: 800 }, handy: { x: 64, y: 420, b: 900, h: 830 } };

const lagen = (g: Geraet): Lage[] => {
  const n = (teil: Lage["teil"], marke: string) => markeBild(g, teil, marke);
  const tb = (teil: Lage["teil"], name: string) => tipp(g, teil, name).bild;
  return [
    { teil: "1-projekt", ab: 0, plan: [[Z.neu - 0.2, n("1-projekt", "start")], [Z.neu, tb("1-projekt", "neu")], [Z.neu + 0.42, n("1-projekt", "fenster")], [Z.anlegen - 0.22, n("1-projekt", "ausgefuellt")], [Z.anlegen, tb("1-projekt", "anlegen")], [Z.anlegen + 0.45, n("1-projekt", "angelegt")]] },
    {
      teil: "2-dokumente",
      ab: Z.dokumente,
      plan: [
        ...(g === "breit"
          ? ([[Z.auswaehlen - 0.05, n("2-dokumente", "leer")], [Z.auswaehlen + 0.1, n("2-dokumente", "darueber")], [Z.fallenlassen, n("2-dokumente", "darueber") + 1]] as Lage["plan"])
          : ([[Z.auswaehlen - 0.2, n("2-dokumente", "leer")], [Z.auswaehlen, tb("2-dokumente", "auswaehlen")], [Z.fallenlassen, tb("2-dokumente", "auswaehlen") + 2]] as Lage["plan"])),
        [Z.erkannt - 0.2, n("2-dokumente", "liest")],
        [Z.erkannt, n("2-dokumente", "erkannt")],
        [Z.weiterUnten - 0.4, n("2-dokumente", "erkannt")],
        [Z.weiterUnten, n("2-dokumente", "weiter-unten")],
        [Z.speichern - 0.15, n("2-dokumente", "weiter-unten") + 1],
        [Z.speichern, tb("2-dokumente", "speichern")],
        [SEITE.gespeichert, tb("2-dokumente", "speichern")],
        [SEITE.gespeichert + 0.001, tb("2-dokumente", "speichern") + 2],
        [Z.speichern + 0.45, n("2-dokumente", "gespeichert")],
      ],
    },
    { teil: "3-pruefung", ab: SEITE.pruefung, blende: 0, plan: [[Z.starten - 0.2, n("3-pruefung", "bereit")], [Z.starten, tb("3-pruefung", "starten")], [Z.starten + 0.2, n("3-pruefung", "laeuft")], [Z.gefunden - 0.07, n("3-pruefung", "fast")], [Z.gefunden, n("3-pruefung", "gefunden")], [Z.radar, n("3-pruefung", "radar")]] },
  ];
};

/** Die Ausschnitte enden immer in einer Lücke zwischen zwei Zeilen, damit am Rand kein Text angeschnitten ist. */
const FAHRT: Record<Geraet, Fahrt> = {
  breit: [
    [0, 0, { x: 560, y: 350, zoom: 1.143 }],
    [22.05, 0.8, { x: 560, y: 350, zoom: 1.92 }],
    [23.55, 0.6, { x: 688, y: 378, zoom: 1.5 }],
    [25.25, 0.6, { x: 560, y: 390, zoom: 1.6 }],
    [28.85, 0.48, { x: 688, y: 442, zoom: 1.55 }],
    [33.7, 0.7, { x: 688, y: 446, zoom: 1.575 }],
  ],
  handy: [
    [0, 0, { x: 195, y: 180, zoom: 2.308 }],
    [21.5, 0.75, { x: 195, y: 607, zoom: 2.308 }],
    // Hochkant springt die Kamera mit der Seite. Sonst läge der Finger kurz auf der Leiste unten statt auf dem nächsten Knopf.
    [SEITE.angelegt, 0, { x: 195, y: 462, zoom: 2.308 }],
    [25.2, 0.5, { x: 195, y: 412, zoom: 2.308 }],
    [26.98, 0.4, { x: 195, y: 389, zoom: 2.308 }],
    [28.2, 0.5, { x: 195, y: 610, zoom: 2.308 }],
    [SEITE.gespeichert, 0, { x: 195, y: 544, zoom: 2.308 }],
    [30.95, 0.55, { x: 195, y: 500, zoom: 2.308 }],
    [33.6, 0.6, { x: 195, y: 544, zoom: 2.308 }],
  ],
};

const ort = (g: Geraet, teil: Lage["teil"], name: string): Punkt2 => tipp(g, teil, name);
const WEGE: Record<Geraet, Weg> = {
  breit: [
    [0, 0, { x: 760, y: 600 }],
    [Z.neu - 0.06, 0.6, ort("breit", "1-projekt", "neu")],
    [22.1, 0.4, { x: 452, y: 288 }],
    [22.45, 0.3, { x: 470, y: 376 }],
    [Z.anlegen - 0.05, 0.4, ort("breit", "1-projekt", "anlegen")],
    // links vom Untertitel, damit die Dateien nichts verdecken
    [23.62, 0.5, { x: 134, y: 607 }],
    [Z.fallenlassen - 0.12, 0.75, { x: 688, y: 545 }],
    [25.5, 0.5, { x: 720, y: 330 }],
    [Z.speichern - 0.08, 0.6, ort("breit", "2-dokumente", "speichern")],
    [Z.pruefung - 0.02, 0.4, mitte(kasten("breit", "2-dokumente", "gespeichert", "knopf"))],
    [Z.starten - 0.05, 0.4, ort("breit", "3-pruefung", "starten")],
    [31.0, 0.5, { x: 1060, y: 560 }],
  ],
  handy: [
    [0, 0, ort("handy", "1-projekt", "neu")],
    [Z.anlegen - 0.4, 0.1, ort("handy", "1-projekt", "anlegen")],
    [Z.auswaehlen - 0.4, 0.1, ort("handy", "2-dokumente", "auswaehlen")],
    [Z.speichern - 0.4, 0.1, ort("handy", "2-dokumente", "speichern")],
    [Z.pruefung - 0.25, 0.1, mitte(kasten("handy", "2-dokumente", "gespeichert", "knopf"))],
    [Z.starten - 0.4, 0.1, ort("handy", "3-pruefung", "starten")],
  ],
};
const TIPPS: Record<Geraet, number[]> = {
  breit: [Z.neu, Z.anlegen, Z.speichern, Z.pruefung + 0.03, Z.starten],
  handy: [Z.neu, Z.anlegen, Z.auswaehlen, Z.speichern, Z.pruefung + 0.03, Z.starten],
};

/** Der Finger wartet schon an der Stelle, an der er gleich tippt. Nur wenn zwei Tipps dicht aufeinander folgen, sieht man ihn wandern. */
const fingerweg = (tippOrt: (w: number) => Punkt2): Weg =>
  TIPPS.handy.map((w, i, alle) => {
    const vorher = i > 0 ? alle[i - 1]! : -1;
    return vorher + 0.4 <= w - 0.5 ? [w - 0.5, 0.01, tippOrt(w)] : [w - 0.1, w - vorher - 0.3, tippOrt(w)];
  });

/** Durchmesser des ausgewählten Punkts im Radar der App, in App-Pixeln (gemessen am letzten Bild). */
const PUNKT_D: Record<Geraet, number> = { breit: 32.7, handy: 24.4 };

/** Wo im letzten Bild der Demo der Punkt „11 Stunden nicht berechnet“ liegt. Von dort hebt er in die nächste Szene ab. */
export function punktInDerApp(hoch: boolean): Punkt2 & { r: number } {
  const g: Geraet = hoch ? "handy" : "breit";
  const k = kameraBei(FAHRT[g], 40);
  return { ...filmOrt(g, RAHMEN[g], k, mitte(kasten(g, "3-pruefung", "radar", "punkt"))), r: (PUNKT_D[g] * k.zoom) / 2 };
}

/** Zeilen der erkannten Dokumente, passend zum gesprochenen Wort. */
const ZEILEN: Array<{ ab: number; marke: string; name: string; text: string }> = [
  { ab: WORT.pdf, marke: "erkannt", name: "zeile1", text: "PDF" },
  { ab: WORT.word, marke: "erkannt", name: "zeile2", text: "Word" },
  { ab: WORT.excel, marke: "weiter-unten", name: "zeile3", text: "Excel" },
  { ab: WORT.email, marke: "weiter-unten", name: "zeile4", text: "E-Mail" },
];

export function Ablauf() {
  const { t, hoch } = useBuehne();
  if (t < AB.ablauf || t > AB.beispiel + 0.6) return null;
  const g: Geraet = hoch ? "handy" : "breit";
  const rahmen = RAHMEN[g];
  const kamera = kameraBei(FAHRT[g], t);
  const klein = anteil(t, Z.klein, Z.klein + 0.6, fahren);
  // Im Hochformat muss das Fenster am Platz sein, bevor darunter der nächste Untertitel erscheint.
  const herein = hoch ? anteil(t, Z.klein + 0.18, Z.klein + 0.95) : anteil(t, Z.klein + 0.28, Z.klein + 1.05);
  const abgang = anteil(t, AB.beispiel - 0.05, AB.beispiel + 0.45, gerade);
  // Wo getippt wird. Am Computer bleibt die Stelle auf dem Knopf, am Handy bleibt sie auf dem Schirm, auch wenn die Seite darunter weiterfährt.
  const tippOrt = (w: number) => filmOrt(g, rahmen, hoch ? kameraBei(FAHRT[g], w) : kamera, wegBei(WEGE[g], w));
  const zeigerOrt = hoch ? wegBei(fingerweg(tippOrt), t) : filmOrt(g, rahmen, kamera, wegBei(WEGE[g], t));
  const stand = schrittStand(t, [SEITE.angelegt + 0.02, SEITE.pruefung, Z.gefunden + 0.5]);

  return (
    <>
      <Schritte t={t} hoch={hoch} auftritt={SCHRITTE_AB} klein={klein} stand={stand} abgang={abgang} />
      {herein > 0 && (
        <div style={{ position: "absolute", inset: 0, opacity: Math.min(anteil(herein, 0, 0.35, gerade), 1 - abgang), transform: `translate${hoch ? "Y" : "X"}(${(1 - herein) * (hoch ? 320 : 520)}px)` }}>
          <Fenster geraet={g} mass={rahmen} kamera={kamera} lagen={lagen(g)} t={t} radius={hoch ? 34 : 24} />
          <Zeilenrahmen t={t} g={g} kamera={kamera} rahmen={rahmen} />
          {TIPPS[g].map((w) => (
            <Tippwelle key={w} ort={tippOrt(w)} t={t} wann={w} groesse={hoch ? 210 : 130} />
          ))}
          <Dateien t={t} hoch={hoch} zeiger={(zeit) => filmOrt(g, rahmen, kameraBei(FAHRT[g], zeit), wegBei(WEGE[g], zeit))} />
          {hoch ? <Finger ort={zeigerOrt} t={t} tipps={TIPPS[g]} /> : <Maus ort={zeigerOrt} t={t} tipps={TIPPS[g]} auf={sichtbar(t, 21.0, 31.3, 0.25, 0.3)} />}
        </div>
      )}
    </>
  );
}

function Zeilenrahmen({ t, g, kamera, rahmen }: { t: number; g: Geraet; kamera: ReturnType<typeof kameraBei>; rahmen: FensterMass }) {
  const auf = sichtbar(t, WORT.pdf - 0.08, Z.speichern - 0.2, 0.18, 0.2);
  if (auf <= 0) return null;
  const orte = ZEILEN.map((z) => kasten(g, "2-dokumente", z.marke, z.name));
  // Beim Rollen der Liste wandert die Zeile mit, danach springt der Rahmen weich zur nächsten.
  const rollen = anteil(t, Z.weiterUnten - 0.4, Z.weiterUnten, gerade);
  const versatz = kasten(g, "2-dokumente", "weiter-unten", "zeile2").y - kasten(g, "2-dokumente", "erkannt", "zeile2").y;
  let k: Kasten = orte[0]!;
  let aktiv = 0;
  ZEILEN.forEach((z, i) => {
    if (i === 0) return;
    const x = anteil(t, z.ab - 0.16, z.ab + 0.08, fahren);
    if (x <= 0) return;
    const von = i === 2 ? { ...k, y: k.y + versatz * rollen } : k;
    const nach = orte[i]!;
    k = { x: misch(von.x, nach.x, x), y: misch(von.y, nach.y, x), b: misch(von.b, nach.b, x), h: misch(von.h, nach.h, x) };
    if (x > 0.5) aktiv = i;
  });
  if (aktiv === 1) k = { ...k, y: k.y + versatz * rollen };
  const oben = filmOrt(g, rahmen, kamera, { x: k.x, y: k.y });
  const gross = g === "handy";
  const wort = anteil(t, ZEILEN[aktiv]!.ab - 0.05, ZEILEN[aktiv]!.ab + 0.25, ankommen);
  return (
    <div style={{ position: "absolute", left: rahmen.x, top: rahmen.y, width: rahmen.b, height: rahmen.h, overflow: "hidden", borderRadius: gross ? 34 : 24, opacity: auf }}>
      <div style={{ position: "absolute", left: oben.x - rahmen.x - 5, top: oben.y - rahmen.y - 5, width: k.b * kamera.zoom + 10, height: k.h * kamera.zoom + 10, boxSizing: "border-box", border: `5px solid ${F.tuerkis500}`, borderRadius: 15 * kamera.zoom, boxShadow: "0 0 0 8px rgba(15,163,163,.16)" }}>
        <div style={{ position: "absolute", right: 34, top: gross ? -40 : -36, transform: `scale(${0.7 + 0.3 * wort})`, transformOrigin: "50% 50%", opacity: wort, background: F.tuerkis600, color: F.weiss, fontFamily: SCHRIFT, fontWeight: 800, fontSize: gross ? 44 : 40, lineHeight: 1, padding: gross ? "12px 22px 14px" : "10px 20px 12px", borderRadius: 14 }}>{ZEILEN[aktiv]!.text}</div>
      </div>
    </div>
  );
}

const DATEIEN = ["PDF", "Word", "Excel", "E-Mail", "PDF"];

/** Die fünf Dateien als Blätter in der Hand, auf dem Weg ins Ablagefeld. */
function Dateien({ t, hoch, zeiger }: { t: number; hoch: boolean; zeiger: (t: number) => Punkt2 }) {
  if (t < 23.3 || t > Z.fallenlassen + 0.4) return null;
  const b = hoch ? 168 : 134;
  return (
    <>
      {DATEIEN.map((name, i) => {
        // Das vorderste Blatt geht voran: quer kommen sie von links, hochkant von rechts.
        const versetzt = t - (hoch ? i : DATEIEN.length - 1 - i) * 0.035;
        const faecher = i - 2;
        const auf = anteil(versetzt, hoch ? 23.98 : 23.42, hoch ? 24.42 : 23.8);
        const hinein = anteil(versetzt, Z.fallenlassen - 0.1, Z.fallenlassen + 0.16, gerade);
        const hand = hoch ? { x: misch(1320, 514, auf), y: 800 } : zeiger(versetzt);
        const x = hand.x + (hoch ? 0 : misch(-430, 0, auf)) + faecher * b * misch(0.66, 0.2, hinein);
        const y = hand.y - (hoch ? 0 : 26) + Math.abs(faecher) * b * 0.09;
        return (
          <div key={i} style={{ position: "absolute", left: x - b / 2, top: y - b * 0.64, width: b, height: b * 1.28, opacity: Math.min(auf * 3, 1) * (1 - hinein), transform: `rotate(${faecher * 6.5 * (1 - hinein)}deg) scale(${misch(1, 0.45, hinein)})` }}>
            <Datei name={name} b={b} />
          </div>
        );
      })}
    </>
  );
}

function Datei({ name, b }: { name: string; b: number }) {
  return (
    <>
      <svg width={b} height={b * 1.28} viewBox="0 0 100 128" style={{ display: "block", overflow: "visible", filter: "drop-shadow(0 12px 16px rgba(11,37,69,.22))" }}>
        <path d="M10 1h58l31 31v86a9 9 0 0 1-9 9H10a9 9 0 0 1-9-9V10a9 9 0 0 1 9-9Z" fill={F.weiss} stroke={F.linieStark} strokeWidth="2" />
        <path d="M68 1v22a9 9 0 0 0 9 9h22" fill={F.flaeche} stroke={F.linieStark} strokeWidth="2" strokeLinejoin="round" />
        <path d="M18 46h64M18 60h46" stroke={F.linie} strokeWidth="6" strokeLinecap="round" />
        <path d="M1 82h98v36a9 9 0 0 1-9 9H10a9 9 0 0 1-9-9Z" fill={F.tuerkis600} />
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: b * 0.82, height: b * 0.45, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SCHRIFT, fontWeight: 800, fontSize: b * 0.27, lineHeight: 1, color: F.weiss }}>{name}</div>
    </>
  );
}
