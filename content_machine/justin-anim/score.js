// ICH HAB ZEIT. (9:16, ~30 s) – POV: Jeder hat einen Justin. Du bist sein Sofa.
// Cut-paper stop-motion look. The real ElevenLabs takes set the clock; every cut, stamp and hit is read from here.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const { m, makeClock, makeChords } = MU;

  const FPS = 30;
  const FORMAT = '9:16';
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = makeClock({ bpm: 96, offset: 0 });
  const { T, BEAT } = clock;
  const STEP = 1 / 12;                         // stop-motion: characters move on twos (12 poses a second)

  const TAKES = '../assets/voice_takes/pov_justin_zeit/';
  const raw = [
    { id: 'l01_ich', who: 'ich', lead: 0.16, end: 4.48, gap: 0.0, text: 'Justin! Montag, sieben Uhr – in MEINEM Bademantel?!' },
    { id: 'l02_justin', who: 'justin', lead: 0.31, end: 1.44, gap: 0.35, text: 'Ich hab Zeit.' },
    { id: 'l03_ich', who: 'ich', lead: 0.08, end: 3.12, gap: 0.4, text: 'Du wohnst seit vier Monaten auf meinem Sofa!' },
    { id: 'l04_justin', who: 'justin', lead: 0.24, end: 1.92, gap: 0.2, text: 'Steht auch so im Antrag.' },
    { id: 'l05_ich', who: 'ich', lead: 0.08, end: 1.84, gap: 0.7, text: 'Da ist ein Brief vom Amt!' },
    { id: 'l06_justin', who: 'justin', lead: 0.48, end: 2.08, gap: 0.3, text: 'Die haben auch Zeit.' },
    { id: 'l07_justin', who: 'justin', lead: 0.16, end: 1.68, gap: 1.1, text: 'Gleich bin ich dran.' },
    { id: 'l08_justin', who: 'justin', lead: 0.32, end: 1.84, gap: 1.0, text: 'Du hattest nie Zeit.' },
    { id: 'l09_justin', who: 'justin', lead: 0.16, end: 3.6, gap: 0.55, text: 'Beileid vom Amt kommt 2049.' },
    { id: 'poll_justin', who: 'justin', lead: 0.16, end: 4.24, gap: 0.9, text: 'Justin oder du? Schreib\'s in die Kommentare – ich hab Zeit.' },
  ];
  let t = 0.3;
  const lines = raw.map((r) => { t += r.gap; const at = t; t = at + (r.end - r.lead); return { ...r, file: TAKES + r.id + '.mp3', at, done: t, fileAt: at - r.lead }; });
  const L = Object.fromEntries(lines.map((l) => [l.id, l]));
  const word = (id, ws) => L[id].at + (ws - L[id].lead);
  const DURATION = +(lines[lines.length - 1].done + 1.1).toFixed(2);

  const ev = {
    tv: 0.0,                                  // the TV flashes "RUNDE 312 – SIEG!"
    bademantel: word('l01_ich', 3.44),        // "Bademantel?!" – zoom on DEINS
    catch1: L.l02_justin.at,                  // "Ich hab Zeit." #1 – arms behind the head, feet up
    antrag: word('l04_justin', 1.12),         // the form slaps onto the screen
    night: L.l05_ich.at - 0.55,               // cut: 21:48
    brief: word('l05_ich', 0.64),             // the letter (stamped 2019) – under the energy can
    catch2: L.l06_justin.at,                  // "Die haben auch Zeit."
    jump: L.l07_justin.at - 1.0,              // stamp: 20 JAHRE SPÄTER
    dran: word('l07_justin', 1.04),           // "dran." – the queue counter ticks to 1… and back to 4711
    grave: L.l08_justin.at - 0.85,            // cut: the cemetery in the rain
    flip: L.l08_justin.at,                    // "Du hattest nie Zeit."
    left: L.l08_justin.done + 0.05,           // handheld: SPIELER 2 HAT DAS SPIEL VERLASSEN
    y2049: word('l09_justin', 1.64),          // "2049."
    poll: L.poll_justin.at - 0.6,             // end card (back to 7:02 – the loop)
    catch3: word('poll_justin', 3.2),         // "…ich hab Zeit."
  };

  const S = {
    morning: [0, ev.night], night: [ev.night, ev.jump], later: [ev.jump, ev.grave], grave: [ev.grave, ev.poll], poll: [ev.poll, DURATION],
  };

  const { chords, chordAt } = makeChords(clock, {
    Dm: { notes: ['D4', 'F4', 'A4'], bass: 'D2' }, Bb: { notes: ['D4', 'F4', 'Bb4'], bass: 'Bb1' },
    F: { notes: ['C4', 'F4', 'A4'], bass: 'F2' }, C: { notes: ['C4', 'E4', 'G4'], bass: 'C2' },
  }, Array.from({ length: 14 }, (_, b) => [b, 0, 4, ['Dm', 'Bb', 'F', 'C'][b % 4]]));

  const markers = {
    catch1: { t: ev.catch1, sync: 'v' },
    antrag: { t: ev.antrag, sync: 'av' },
    night: { t: ev.night, sync: 'v' },
    catch2: { t: ev.catch2, sync: 'v' },
    jump: { t: ev.jump, sync: 'av' },
    grave: { t: ev.grave, sync: 'v' },
    flip: ev.flip,
    left: { t: ev.left, sync: 'a' },
    poll: ev.poll,
  };

  const SCORE = { FPS, FORMAT, W, H, SAFE, DURATION, clock, T, BEAT, S, m, chords, chordAt, ev, lines, L, markers, STEP, STYLE: 'flat' };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
