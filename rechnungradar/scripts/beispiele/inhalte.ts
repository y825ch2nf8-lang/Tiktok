import type { DocumentKind } from "../../src/domain/types";

/**
 * Inhalte der Beispieldokumente. Alle Firmen, Personen, Adressen und Belege sind frei erfunden.
 * Die Abweichungen zwischen Angebot und Rechnung sind Absicht: Genau die soll die Prüfung finden.
 */

/** Bezeichnung, Menge, Einheit, Einzelpreis. Gesamtpreise rechnet das Skript aus. */
export type Item = [description: string, quantity: number, unit: string, price: number] | [description: string, free: string];

export interface PricedDocument {
  format: "pdf" | "docx";
  title: string;
  number: string;
  date: string;
  intro?: string;
  items: Item[];
  closing: string[];
}
export interface MailDocument {
  format: "eml";
  from: string;
  to: string;
  date: string;
  subject: string;
  body: string;
}
export interface SheetDocument {
  format: "xlsx";
  title: string;
  /** Datum, Person, Tätigkeit, Stunden */
  rows: Array<[string, string, string, number]>;
}
export type Content = (PricedDocument | MailDocument | SheetDocument) & { kind: DocumentKind; file: string };

export interface Sender {
  name: string;
  line: string;
}
export interface SampleProject {
  key: string;
  sender: Sender;
  customer: string;
  documents: Content[];
}

const berger: Sender = { name: "Berger Projektbau GmbH", line: "Musterweg 12, 00000 Musterstadt" };
const hellblau: Sender = { name: "Studio Hellblau", line: "Beispielallee 3, 00000 Musterstadt" };
const office = "Jana Berger <jana.berger@berger-projektbau.example>";

export const SAMPLES: SampleProject[] = [
  {
    key: "albers",
    sender: berger,
    customer: "Zahnarztpraxis Dr. Albers",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-118.pdf", title: "Angebot", number: "AN-2026-118", date: "08.09.2026",
        intro: "Umbau der Praxisräume im 1. Obergeschoss",
        items: [
          ["Rückbau Trennwände inkl. Entsorgung", 1, "psch", 2450],
          ["Trockenbauwände doppelt beplankt, gedämmt", 86, "m²", 74.5],
          ["Schallschutztüren liefern und einbauen", 4, "Stk", 1180],
          ["Vinylboden Objektqualität verlegen", 124, "m²", 46],
          ["Sockelleisten montieren", 96, "m", 11.5],
          ["Elektroinstallation Behandlungszimmer", 3, "Stk", 1340],
          ["Malerarbeiten Wände und Decken", 410, "m²", 9.8],
        ],
        closing: ["Zusätzliche Arbeiten werden nach Aufwand mit 62,00 €/Std. berechnet.", "Das Angebot gilt vier Wochen."],
      },
      {
        kind: "order", format: "docx", file: "Auftrag_AB-2026-118.docx", title: "Auftragsbestätigung", number: "AB-2026-118", date: "15.09.2026",
        intro: "Wir bestätigen den Auftrag gemäß unserem Angebot AN-2026-118 vom 08.09.2026 in vollem Umfang.",
        items: [], closing: ["Ausführung ab 21.09.2026. Regiestunden werden mit 62,00 €/Std. berechnet und durch Stundennachweise belegt."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Empfang_und_Flur.eml", from: "Praxis Dr. Albers <praxis@dr-albers.example>", to: office,
        date: "2026-10-02T09:14:00+02:00", subject: "Praxisumbau: Empfang und Flur",
        body: "Guten Morgen Frau Berger,\n\nbeim Rundgang gestern sind uns noch zwei Dinge aufgefallen.\n\nAm Empfang brauchen wir bitte zusätzlich zwei Netzwerkdosen. Bitte bauen Sie außerdem noch eine Revisionsklappe im Flur ein, die 145,00 € dafür sind in Ordnung.\n\nViele Grüße\nPraxis Dr. Albers",
      },
      {
        kind: "change", format: "docx", file: "Nachtrag_1_Roentgenraum.docx", title: "Nachtrag 1", number: "NT-2026-031", date: "06.10.2026",
        intro: "Nachtrag zum Auftrag AB-2026-118",
        items: [["Strahlenschutz-Auskleidung Röntgenraum, Bleieinlage 1 mm", 14, "m²", 168], ["Steckdosenleiste im Labor", 2, "Stk", 135]],
        closing: ["Freigegeben durch die Praxis am 07.10.2026."],
      },
      {
        kind: "timesheet", format: "xlsx", file: "Stundennachweis_Oktober.xlsx", title: "Stundennachweis Regiearbeiten Praxisumbau Albers",
        rows: [
          ["12.10.2026", "M. Krüger", "Leitungen im Röntgenraum umlegen", 6],
          ["13.10.2026", "M. Krüger", "Leitungen im Röntgenraum umlegen", 4.5],
          ["14.10.2026", "S. Yilmaz", "Untergrund im Flur ausgleichen", 7],
          ["16.10.2026", "S. Yilmaz", "Schlitze schließen und spachteln", 5],
        ],
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-204.pdf", title: "Schlussrechnung", number: "RE-2026-204", date: "11.12.2026",
        intro: "Umbau der Praxisräume, Auftrag AB-2026-118",
        items: [
          ["Rückbau Trennwände inkl. Entsorgung", 1, "psch", 2450],
          ["Trockenbauwände doppelt beplankt, gedämmt", 86, "m²", 74.5],
          ["Schallschutztüren geliefert und eingebaut", 3, "Stk", 1180],
          ["Vinylboden Objektqualität verlegt", 124, "m²", 43],
          ["Elektroinstallation Behandlungszimmer", 3, "Stk", 1340],
          ["Malerarbeiten Wände und Decken", 410, "m²", 9.8],
          ["Steckdosenleiste im Labor", 2, "Stk", 135],
          ["Regiestunden laut Nachweis", 14, "Std", 62],
        ],
        closing: ["Zahlbar innerhalb von 14 Tagen ohne Abzug."],
      },
    ],
  },
  {
    key: "kontor",
    sender: berger,
    customer: "Nordlicht Media GmbH",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-097.pdf", title: "Angebot", number: "AN-2026-097", date: "17.08.2026",
        intro: "Ausbau der Büroetage Kontor 7",
        items: [
          ["Glastrennwand mit Tür liefern und montieren", 2, "Stk", 2890],
          ["Akustikdecke montieren", 140, "m²", 58],
          ["Teppichfliesen verlegen", 165, "m²", 36.5],
          ["Netzwerkdose Cat 7 setzen und messen", 24, "Stk", 52],
          ["Teeküche liefern und montieren", 1, "psch", 4350],
          ["Endreinigung", 1, "psch", 480],
          ["Kernbohrungen", "nach Aufwand"],
        ],
        closing: ["Regiestunden werden mit 58,00 €/Std. berechnet."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Teamraum.eml", from: "Tim Harms <t.harms@nordlicht-media.example>", to: office,
        date: "2026-09-14T16:40:00+02:00", subject: "Änderung im Teamraum",
        body: "Hallo Frau Berger,\n\nim Teamraum kommt ein weiterer Tisch dazu. Statt 24 brauchen wir bitte 30 Netzwerkdosen.\n\nDanke und viele Grüße\nTim Harms",
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Reinigung.eml", from: "Tim Harms <t.harms@nordlicht-media.example>", to: office,
        date: "2026-09-21T08:05:00+02:00", subject: "Reinigung nach dem Ausbau",
        body: "Hallo Frau Berger,\n\ndie Endreinigung übernehmen wir selbst, die können Sie weglassen.\n\nViele Grüße\nTim Harms",
      },
      {
        kind: "change", format: "docx", file: "Nachtrag_1_Bodentanks.docx", title: "Nachtrag 1", number: "NT-2026-024", date: "28.09.2026",
        intro: "Nachtrag zum Angebot AN-2026-097",
        items: [["Bodentanks setzen und anschließen", 6, "Stk", 185], ["Folierung der Glastrennwand mit Logo", 2, "Stk", 240]],
        closing: ["Freigegeben durch Tim Harms am 29.09.2026."],
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-171.pdf", title: "Schlussrechnung", number: "RE-2026-171", date: "06.11.2026",
        intro: "Ausbau der Büroetage Kontor 7",
        items: [
          ["Glastrennwand mit Tür geliefert und montiert", 2, "Stk", 2890],
          ["Akustikdecke montiert", 140, "m²", 58],
          ["Teppichfliesen verlegt", 165, "m²", 34.9],
          ["Netzwerkdose Cat 7 gesetzt und gemessen", 24, "Stk", 52],
          ["Teeküche geliefert und montiert", 1, "psch", 4350],
          ["Bodentanks gesetzt und angeschlossen", 4, "Stk", 185],
        ],
        closing: ["Zahlbar innerhalb von 14 Tagen ohne Abzug."],
      },
    ],
  },
  {
    key: "kita",
    sender: berger,
    customer: "Gemeinde Wolkenburg",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-126.pdf", title: "Angebot", number: "AN-2026-126", date: "22.09.2026",
        intro: "Sanierung der Sanitärräume in der Kita Wolkenburg",
        items: [
          ["Sanitärtrennwände demontieren und entsorgen", 1, "psch", 780],
          ["Kinder-WC liefern und montieren", 5, "Stk", 690],
          ["Waschrinne mit vier Armaturen", 2, "Stk", 1480],
          ["Wandfliesen verlegen 20x20", 42, "m²", 68],
          ["Bodenfliesen rutschhemmend R10 verlegen", 24, "m²", 79],
          ["Klemmschutz an Türen montieren", 8, "Stk", 64],
        ],
        closing: ["Regiestunden werden mit 59,00 €/Std. berechnet."],
      },
      {
        kind: "order", format: "docx", file: "Auftrag_Gemeinde_Wolkenburg.docx", title: "Auftrag", number: "GW-2026-77", date: "30.09.2026",
        intro: "Die Gemeinde Wolkenburg beauftragt die Leistungen gemäß Angebot AN-2026-126 vom 22.09.2026.",
        items: [], closing: ["Zusätzliche Arbeiten nur nach vorheriger Freigabe per E-Mail."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Spiegel_und_Leitung.eml", from: "Petra Lang <p.lang@gemeinde-wolkenburg.example>", to: office,
        date: "2026-10-21T11:30:00+02:00", subject: "Kita: Spiegel und alte Leitung",
        body: "Sehr geehrte Frau Berger,\n\nbitte montieren Sie zusätzlich zwei Spiegel in Kinderhöhe.\n\nDie alte Leitung hinter der Vorwand muss raus, das können Sie auf Stundenbasis abrechnen. Hiermit freigegeben.\n\nMit freundlichen Grüßen\nPetra Lang",
      },
      {
        kind: "timesheet", format: "xlsx", file: "Stundennachweis_Kita.xlsx", title: "Stundennachweis Regiearbeiten Kita Wolkenburg",
        rows: [
          ["26.10.2026", "M. Krüger", "Alte Leitung hinter Vorwand ausbauen", 6.5],
          ["27.10.2026", "M. Krüger", "Leitung neu verlegen und abdrücken", 4.5],
        ],
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-211.pdf", title: "Schlussrechnung", number: "RE-2026-211", date: "17.12.2026",
        intro: "Sanierung der Sanitärräume in der Kita Wolkenburg",
        items: [
          ["Sanitärtrennwände demontiert und entsorgt", 1, "psch", 780],
          ["Kinder-WC geliefert und montiert", 5, "Stk", 690],
          ["Waschrinne mit vier Armaturen", 2, "Stk", 1480],
          ["Wandfliesen verlegt 20x20", 38, "m²", 68],
          ["Bodenfliesen rutschhemmend R10 verlegt", 24, "m²", 79],
        ],
        closing: ["Zahlbar innerhalb von 30 Tagen ohne Abzug."],
      },
    ],
  },
  {
    key: "cafe",
    sender: berger,
    customer: "Café Morgenrot GbR",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-131.pdf", title: "Angebot", number: "AN-2026-131", date: "02.11.2026",
        intro: "Umbau des Gastraums",
        items: [
          ["Theke liefern und montieren", 1, "psch", 6900],
          ["Dielenboden abschleifen und ölen", 58, "m²", 34],
          ["Wandverkleidung aus Eiche montieren", 22, "m²", 118],
        ],
        closing: ["Regiestunden werden mit 57,00 €/Std. berechnet."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Thekenbeleuchtung.eml", from: "Lea Winter <hallo@cafe-morgenrot.example>", to: office,
        date: "2026-11-24T18:22:00+01:00", subject: "Licht über der Theke",
        body: "Liebe Frau Berger,\n\nbitte nehmen Sie noch eine Beleuchtung über der Theke dazu, die 620,00 € sind in Ordnung.\n\nHerzliche Grüße\nLea Winter",
      },
      {
        kind: "timesheet", format: "xlsx", file: "Stundennachweis_Cafe.xlsx", title: "Stundennachweis Regiearbeiten Café Morgenrot",
        rows: [
          ["01.12.2026", "S. Yilmaz", "Unebenheiten im Altboden ausgleichen", 5],
          ["02.12.2026", "S. Yilmaz", "Zusätzliche Unterkonstruktion Theke", 4],
        ],
      },
    ],
  },
  {
    key: "lindner",
    sender: berger,
    customer: "Familie Lindner",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-041.pdf", title: "Angebot", number: "AN-2026-041", date: "14.07.2026",
        intro: "Badsanierung im Einfamilienhaus",
        items: [
          ["Demontage Altbad inkl. Entsorgung", 1, "psch", 1850],
          ["Wandfliesen verlegen 30x60", 28, "m²", 64],
          ["Bodenfliesen verlegen 60x60", 9, "m²", 72],
          ["Bodengleiche Dusche einbauen", 1, "Stk", 2380],
          ["Handtuchheizkörper liefern und anschließen", 1, "Stk", 540],
          ["Malerarbeiten Decke", 9, "m²", 18.5],
        ],
        closing: ["Regiestunden werden mit 58,00 €/Std. berechnet."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Steckdose.eml", from: "Sabine Lindner <s.lindner@mail.example>", to: office,
        date: "2026-08-20T19:42:00+02:00", subject: "Bad: noch eine Steckdose",
        body: "Hallo Frau Berger,\n\nkönnten Sie bitte zusätzlich eine zweite Steckdose am Waschtisch setzen?\n\nLiebe Grüße\nSabine Lindner",
      },
      {
        kind: "change", format: "docx", file: "Nachtrag_1_Wandnische.docx", title: "Nachtrag 1", number: "NT-2026-012", date: "12.08.2026",
        intro: "Nachtrag zum Angebot AN-2026-041",
        items: [["Beleuchtete Wandnische in der Dusche", 1, "Stk", 480]],
        closing: ["Freigegeben durch Familie Lindner am 13.08.2026."],
      },
      {
        kind: "timesheet", format: "xlsx", file: "Stundennachweis_August.xlsx", title: "Stundennachweis Regiearbeiten Haus Lindner",
        rows: [
          ["18.08.2026", "M. Krüger", "Estrich ausgleichen", 4.5],
          ["19.08.2026", "M. Krüger", "Rohrleitung versetzen", 7],
        ],
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-087.pdf", title: "Schlussrechnung", number: "RE-2026-087", date: "18.09.2026",
        intro: "Badsanierung im Einfamilienhaus",
        items: [
          ["Demontage Altbad inkl. Entsorgung", 1, "psch", 1850],
          ["Wandfliesen verlegt 30x60", 28, "m²", 64],
          ["Bodenfliesen verlegt 60x60", 9, "m²", 72],
          ["Bodengleiche Dusche eingebaut", 1, "Stk", 2380],
          ["Malerarbeiten Decke", 9, "m²", 18.5],
          ["Regiestunden laut Nachweis", 8, "Std", 58],
        ],
        closing: ["Zahlbar innerhalb von 14 Tagen ohne Abzug."],
      },
    ],
  },
  {
    key: "petersen",
    sender: berger,
    customer: "Blumen Petersen",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-033.pdf", title: "Angebot", number: "AN-2026-033", date: "11.05.2026",
        intro: "Umbau des Ladenlokals",
        items: [
          ["Regalwand nach Maß liefern und montieren", 3, "Stk", 890],
          ["Kassentresen liefern und montieren", 1, "Stk", 2150],
          ["Bodenbeschichtung aufbringen", 46, "m²", 39],
        ],
        closing: ["Regiestunden werden mit 56,00 €/Std. berechnet."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Schaufenster.eml", from: "Ole Petersen <ole@blumen-petersen.example>", to: office,
        date: "2026-06-15T07:50:00+02:00", subject: "Schaufenster",
        body: "Moin Frau Berger,\n\nbitte montieren Sie noch ein Hängesystem im Schaufenster, die 240,00 € passen.\n\nWas würde eine zusätzliche Markise kosten?\n\nBeste Grüße\nOle Petersen",
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-064.pdf", title: "Schlussrechnung", number: "RE-2026-064", date: "17.07.2026",
        intro: "Umbau des Ladenlokals",
        items: [
          ["Regalwand nach Maß geliefert und montiert", 2, "Stk", 890],
          ["Kassentresen geliefert und montiert", 1, "Stk", 2150],
          ["Bodenbeschichtung aufgebracht", 46, "m²", 39],
        ],
        closing: ["Zahlbar innerhalb von 14 Tagen ohne Abzug."],
      },
    ],
  },
  {
    key: "treppenhaus",
    sender: berger,
    customer: "Hausverwaltung Gartenstraße",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-019.pdf", title: "Angebot", number: "AN-2026-019", date: "24.03.2026",
        intro: "Renovierung des Treppenhauses",
        items: [
          ["Malerarbeiten Treppenhaus", 320, "m²", 11.2],
          ["Handlauf aus Edelstahl montieren", 28, "m", 96],
          ["Fluchtwegbeleuchtung nachrüsten", 1, "psch", 1260],
        ],
        closing: ["Regiestunden werden mit 56,00 €/Std. berechnet."],
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-048.pdf", title: "Schlussrechnung", number: "RE-2026-048", date: "19.06.2026",
        intro: "Renovierung des Treppenhauses",
        items: [
          ["Malerarbeiten Treppenhaus", 320, "m²", 11.2],
          ["Handlauf aus Edelstahl montiert", 26, "m", 96],
        ],
        closing: ["Zahlbar innerhalb von 14 Tagen ohne Abzug."],
      },
    ],
  },
  {
    key: "weingut",
    sender: hellblau,
    customer: "Weingut Sonnental",
    documents: [
      {
        kind: "offer", format: "pdf", file: "Angebot_AN-2026-012.pdf", title: "Angebot", number: "AN-2026-012", date: "04.09.2026",
        intro: "Neue Website mit Onlineshop",
        items: [
          ["Konzept und Seitenstruktur", 1, "psch", 2400],
          ["Webdesign Startseite", 1, "Stk", 1900],
          ["Webdesign Unterseiten", 8, "Stk", 320],
          ["Umsetzung Onlineshop", 1, "psch", 5800],
          ["Texterstellung Produktseiten", 8, "Stk", 145],
        ],
        closing: ["Zusätzliche Arbeiten werden nach Aufwand mit 95,00 €/Std. berechnet."],
      },
      {
        kind: "email", format: "eml", file: "E-Mail_Unterseiten.eml", from: "Clara Sonnental <clara@weingut-sonnental.example>", to: "Mara Voss <mara@studio-hellblau.example>",
        date: "2026-10-08T14:10:00+02:00", subject: "Website: Unterseiten und Sprache",
        body: "Hallo Mara,\n\nwir haben das Sortiment erweitert. Statt 8 brauchen wir bitte 11 Unterseiten.\n\nBitte ergänzen Sie außerdem zusätzlich eine englische Sprachversion.\n\nViele Grüße\nClara",
      },
      {
        kind: "timesheet", format: "xlsx", file: "Stundennachweis_Korrekturen.xlsx", title: "Stundennachweis Zusatzaufwand Website Sonnental",
        rows: [
          ["02.11.2026", "M. Voss", "Dritte Korrekturschleife Startseite", 6],
          ["05.11.2026", "J. Ernst", "Zusätzliche Produktfilter im Shop", 7],
          ["09.11.2026", "J. Ernst", "Zusätzliche Produktfilter im Shop", 3],
        ],
      },
      {
        kind: "invoice", format: "pdf", file: "Schlussrechnung_RE-2026-039.pdf", title: "Schlussrechnung", number: "RE-2026-039", date: "04.12.2026",
        intro: "Neue Website mit Onlineshop",
        items: [
          ["Konzept und Seitenstruktur", 1, "psch", 2400],
          ["Webdesign Startseite", 1, "Stk", 1900],
          ["Webdesign Unterseiten", 8, "Stk", 320],
          ["Umsetzung Onlineshop", 1, "psch", 5800],
          ["Texterstellung Produktseiten", 8, "Stk", 145],
          ["Zusatzaufwand laut Stundennachweis", 6, "Std", 95],
        ],
        closing: ["Zahlbar innerhalb von 14 Tagen ohne Abzug."],
      },
    ],
  },
];
