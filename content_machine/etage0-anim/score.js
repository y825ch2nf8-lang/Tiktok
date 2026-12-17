// ETAGE 0 – Teil 1 (9:16, ~40 s). POV: Du drückst 7. Der Aufzug fährt auf Etage 0.
// Ink-line first-person thriller: the camera is your eyes, your hands are in frame, the lens bends like a fisheye.
// The real ElevenLabs takes set the clock; every cut, ding and flicker is read from here.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const { m, makeClock, makeChords } = MU;

  const FPS = 30;
  const FORMAT = '9:16';
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = makeClock({ bpm: 70, offset: 0 });
  const { T, BEAT } = clock;

  const TAKES = '../assets/voice_takes/pov_etage0_teil1/';
  // lead/end = first word start / last word end inside each take (from the ElevenLabs word timings)
  const raw = [
    { id: 'l01_ich', who: 'ich', lead: 0.40, end: 3.04, gap: 0.0, text: 'Moment… ich hab Sieben gedrückt!' },
    { id: 'l02_aufzug', who: 'aufzug', lead: 0.09, end: 2.81, gap: 0.45, text: 'Etage null. Bitte aussteigen.' },
    { id: 'l03_bodo', who: 'bodo', lead: 0.32, end: 1.76, gap: 1.15, text: 'Da bist du ja.' },
    { id: 'l04_ich', who: 'ich', lead: 0.08, end: 3.04, gap: 0.35, text: 'Ich wollte nur Kuchen. Bei Oma, Siebter.' },
    { id: 'l05_bodo', who: 'bodo', lead: 0.24, end: 3.60, gap: 0.3, text: 'Weiß ich. Die wohnt jetzt hier unten.' },
    { id: 'l06_oma', who: 'oma', lead: 0.24, end: 2.64, gap: 1.05, text: 'Steig nicht aus! Ich bin oben!' },
    { id: 'l07_ich', who: 'ich', lead: 0.16, end: 2.72, gap: 0.3, text: 'Oma? Ich hab hier gar kein Netz…' },
    { id: 'l08_oma', who: 'oma2', lead: 0.22, end: 3.04, gap: 1.0, text: 'Da bist du ja, Schatz! Kuchen ist warm.' },
    { id: 'l09_aufzug', who: 'aufzug', lead: 0.16, end: 2.72, gap: 0.85, text: 'Letzte Chance. Bitte aussteigen.' },
    { id: 'l10_ich', who: 'ich', lead: 0.32, end: 2.00, gap: 0.2, text: 'Ich wollte nur Kuchen!' },
    { id: 'l11_aufzug', who: 'aufzug', lead: 0.16, end: 3.28, gap: 0.55, text: 'Tür zu heißt: weiter runter.' },
    { id: 'poll_ich', who: 'ich', lead: 0.08, end: 4.32, gap: 1.1, text: 'Aussteigen oder Tür zu? Schreib\'s in die Kommentare – bevor sie zugeht.' },
  ];
  let t = 0.35;
  const lines = raw.map((r) => { t += r.gap; const at = t; t = at + (r.end - r.lead); return { ...r, file: TAKES + r.id + '.mp3', at, done: t, fileAt: at - r.lead }; });
  const L = Object.fromEntries(lines.map((l) => [l.id, l]));
  const word = (id, ws) => L[id].at + (ws - L[id].lead);
  const DURATION = +(lines[lines.length - 1].done + 1.3).toFixed(2);

  const ev = {
    press: [0.08, word('l01_ich', 1.92), word('l01_ich', 2.24)],      // thumb hammers the 7
    toK: 0.55, to0: 1.05,                                              // display: E → K → 0 (red)
    jolt: 1.05,                                                        // the car stops hard
    ding: L.l02_aufzug.at - 0.32,                                      // ding before the announcement
    doors: L.l03_bodo.at - 1.0,                                        // doors open: Bodo, far too close
    catchB1: L.l03_bodo.at,                                            // "Da bist du ja." #1
    key: word('l05_bodo', 1.6),                                        // holds up the key with the red 0
    ring: L.l06_oma.at - 0.95,                                         // phone vibrates: Oma Hilde calling
    netz: word('l07_ich', 1.72),                                       // "kein Netz" – the camera tilts to KEIN NETZ
    reveal: L.l08_oma.at - 0.85,                                       // a door opens behind Bodo: Oma with the cake
    catchB2: L.l08_oma.at,                                             // "Da bist du ja, Schatz!" – Bodo's line in her mouth
    countdown: L.l09_aufzug.at - 0.7,                                  // look back at the panel: TÜR SCHLIESST IN 5
    press2: [word('l10_ich', 0.32), word('l10_ich', 0.92), word('l10_ich', 1.24)],
    dark: L.l11_aufzug.at - 0.08,                                      // lights go out, the whisper
    poll: L.poll_ich.at - 0.75,                                        // end card
  };
  const S = { lift: [0, ev.doors], hall: [ev.doors, ev.ring], phone: [ev.ring, ev.reveal], reveal: [ev.reveal, ev.countdown], count: [ev.countdown, ev.poll], poll: [ev.poll, DURATION] };

  const { chords, chordAt } = makeChords(clock, {
    Am: { notes: ['A3', 'C4', 'E4'], bass: 'A1' }, F: { notes: ['A3', 'C4', 'F4'], bass: 'F1' },
    Dm: { notes: ['A3', 'D4', 'F4'], bass: 'D2' }, E: { notes: ['G#3', 'B3', 'E4'], bass: 'E1' },
  }, Array.from({ length: 14 }, (_, b) => [b, 0, 4, ['Am', 'F', 'Dm', 'E'][b % 4]]));

  const markers = {
    jolt: { t: ev.jolt, sync: 'av' },
    doors: { t: ev.doors, sync: 'v' },
    ring: { t: ev.ring, sync: 'v' },
    reveal: { t: ev.reveal, sync: 'v' },
    countdown: { t: ev.countdown, sync: 'v' },
    dark: { t: ev.dark, sync: 'av' },
    poll: ev.poll,
  };

  const SCORE = { FPS, FORMAT, W, H, SAFE, DURATION, clock, T, BEAT, S, m, chords, chordAt, ev, lines, L, markers, STYLE: 'flat' };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
