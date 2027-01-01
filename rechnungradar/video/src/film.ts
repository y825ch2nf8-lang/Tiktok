/**
 * Der Zeitplan. Alle Zeiten in Sekunden ab Filmbeginn.
 * Die Musik läuft mit 90 Schlägen je Minute, jeder Abschnitt beginnt auf einem Takt.
 */
const TAKT = (60 / 90) * 4;
const takt = (n: number) => n * TAKT;

export const AB = {
  frage: takt(0),
  radar: takt(4),
  ablauf: takt(7),
  beispiel: takt(13),
  entscheiden: takt(18),
  nutzen: takt(23),
  schluss: takt(26),
  ende: takt(29.5),
} as const;

export interface Satz {
  /** Beginn im Film. */
  film: number;
  /** Ausschnitt aus ton/sprecher.mp3. */
  von: number;
  bis: number;
  /** Untertitel mit ihrem Beginn in sprecher.mp3. */
  teile: Array<[ab: number, text: string]>;
  /** Der Satz steht schon groß im Bild, deshalb kein zweites Mal als Untertitel. */
  imBild?: boolean;
}

/** Der Sprechertext, in 18 Stücke geschnitten. Wer eine Pause ändern will, ändert nur „film“. */
export const SPRECHER = {
  frage: { film: 0.35, von: 0, bis: 1.6, teile: [[0, "„Können Sie das noch schnell mitmachen?“"]], imBild: true },
  natuerlich: { film: 2.45, von: 1.98, bis: 3.2, teile: [[1.98, "Natürlich können Sie."]] },
  wochen: { film: 4.55, von: 3.7, bis: 5.75, teile: [[3.7, "Wochen später schreiben Sie die Rechnung."]] },
  arbeit: { film: 7.15, von: 6.18, bis: 8.8, teile: [[6.18, "Und genau diese Arbeit steht nicht darauf."]] },
  radar: {
    film: 10.9,
    von: 9.86,
    bis: 17.0,
    teile: [
      [9.86, "RechnungRadar AI vergleicht Angebot, Auftrag,"],
      [13.3, "Änderungen und Rechnung"],
      [14.6, "und zeigt Ihnen, was darauf fehlen könnte."],
    ],
  },
  schritte: { film: 18.95, von: 17.74, bis: 19.25, teile: [[17.74, "Das geht in vier Schritten."]] },
  projekt: { film: 20.95, von: 19.66, bis: 21.2, teile: [[19.66, "Sie legen ein Projekt an."]] },
  dokumente: {
    film: 23.3,
    von: 21.64,
    bis: 26.7,
    teile: [
      [21.64, "Sie fügen Ihre Dokumente hinzu,"],
      [23.62, "ob PDF, Word, Excel oder E-Mail."],
    ],
  },
  pruefung: { film: 28.9, von: 27.08, bis: 29.3, teile: [[27.08, "Und Sie starten die KI-Prüfung."]] },
  beispiel: { film: 35.0, von: 30.16, bis: 31.62, teile: [[30.16, "Ein Beispiel aus der Demo:"]] },
  mail: {
    film: 36.9,
    von: 32.04,
    bis: 36.2,
    teile: [
      [32.04, "Per E-Mail gibt der Kunde zusätzliche Arbeit frei,"],
      [34.95, "auf Stundenbasis."],
    ],
  },
  stunden: { film: 41.5, von: 36.58, bis: 39.05, teile: [[36.58, "Im Stundennachweis stehen elf Stunden."]] },
  keine: { film: 44.45, von: 39.36, bis: 41.5, teile: [[39.36, "Auf der Rechnung steht keine einzige."]] },
  sehen: {
    film: 48.45,
    von: 42.2,
    bis: 47.25,
    teile: [
      [42.2, "Sie sehen die Stelle im Dokument,"],
      [43.98, "den möglichen Betrag"],
      [45.0, "und wie sicher der Hinweis ist."],
    ],
  },
  entscheiden: {
    film: 54.15,
    von: 47.64,
    bis: 52.55,
    teile: [
      [47.64, "Und dann entscheiden Sie:"],
      [49.1, "bestätigen, ablehnen oder als unklar markieren."],
    ],
  },
  nutzen: {
    film: 61.7,
    von: 53.33,
    bis: 59.3,
    teile: [
      [53.33, "So prüfen Sie weniger von Hand,"],
      [55.34, "behalten alle Projekte im Blick"],
      [56.9, "und vergessen weniger auf der Rechnung."],
    ],
  },
  name: { film: 69.95, von: 59.8, bis: 61.55, teile: [[59.8, "RechnungRadar AI."]], imBild: true },
  claim: { film: 72.15, von: 61.92, bis: 64.6, teile: [[61.92, "Was vereinbart war, gehört auf die Rechnung."]], imBild: true },
} satisfies Record<string, Satz>;

/** Wann ein Wort aus sprecher.mp3 im Film zu hören ist. */
const wort = (satz: keyof typeof SPRECHER, quelle: number) => SPRECHER[satz].film + quelle - SPRECHER[satz].von;

export const WORT = {
  natuerlich: wort("natuerlich", 2.0),
  wochen: wort("wochen", 3.7),
  rechnungSchreiben: wort("wochen", 5.1),
  nichtDarauf: wort("arbeit", 7.5),
  name: wort("radar", 9.86),
  angebot: wort("radar", 11.64),
  auftrag: wort("radar", 12.52),
  aenderungen: wort("radar", 13.35),
  rechnung: wort("radar", 14.02),
  fehlen: wort("radar", 15.68),
  pdf: wort("dokumente", 23.8),
  word: wort("dokumente", 24.7),
  excel: wort("dokumente", 25.4),
  email: wort("dokumente", 26.0),
  starten: wort("pruefung", 27.6),
  kiPruefung: wort("pruefung", 28.2),
  zusaetzlich: wort("mail", 33.25),
  stundenbasis: wort("mail", 34.9),
  elf: wort("stunden", 37.9),
  keine: wort("keine", 40.4),
  stelle: wort("sehen", 42.7),
  betrag: wort("sehen", 44.15),
  sicher: wort("sehen", 45.7),
  entscheiden: wort("entscheiden", 47.9),
  bestaetigen: wort("entscheiden", 49.2),
  ablehnen: wort("entscheiden", 50.1),
  unklar: wort("entscheiden", 51.2),
  vonHand: wort("nutzen", 53.5),
  projekte: wort("nutzen", 55.5),
  vergessen: wort("nutzen", 57.3),
  schlussName: wort("name", 59.8),
  claim: wort("claim", 61.92),
} as const;

/**
 * Zeitpunkte, an denen im Bild etwas passiert. Szenen und Klänge lesen dieselben Werte,
 * damit ein Klick auch dort zu hören ist, wo er zu sehen ist.
 */
export const SCHRITTE_AB = [18.78, 19.1, 19.42, 19.74] as const;

export const ABLAUF = {
  klein: 20.5,
  neu: 21.6,
  anlegen: 22.98,
  dokumente: 23.42,
  auswaehlen: 23.95,
  fallenlassen: 24.55,
  erkannt: 25.2,
  weiterUnten: 26.98,
  speichern: 28.32,
  pruefung: 28.98,
  starten: 30.2,
  gefunden: 32.95,
  radar: 34.55,
} as const;

export const BEISPIEL = { ab: 34.6, frei: 36.75, zurMail: 36.95, zuStunden: 41.55, zurRechnung: 44.55, faellt: WORT.keine, ende: AB.entscheiden } as const;

/** Das Tippen auf „Bestätigen“, auf dem zweiten Schlag von Takt 23. */
export const TIPP = takt(22.25);

/** Der orange Punkt landet als Satzzeichen hinter dem letzten Wort, auf der Eins des letzten Klangs. */
export const LANDUNG = takt(28);

export interface Untertitel {
  von: number;
  bis: number;
  text: string;
  imBild: boolean;
}

/** Untertitel mit Filmzeiten. Jeder bleibt stehen, bis der nächste kommt, höchstens aber 0,45 s nach dem letzten Wort. */
export const UNTERTITEL: Untertitel[] = Object.values(SPRECHER as Record<string, Satz>).flatMap((satz) =>
  satz.teile.map(([ab, text], i) => {
    const naechster = satz.teile[i + 1];
    return { von: satz.film + ab - satz.von, bis: satz.film + (naechster ? naechster[0] : satz.bis + 0.25) - satz.von, text, imBild: satz.imBild ?? false };
  }),
);

export const DAUER = AB.ende;
