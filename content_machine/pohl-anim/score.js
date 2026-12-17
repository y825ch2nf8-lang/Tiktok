// LIEGT BEI MIR. (9:16, ~29 s) – POV: Dein Paket liegt beim Nachbarn, den keiner kennt.
// Herr Pohl nimmt ALLES an. Auch deinen Hoodie. Dialogue-driven comic escalation:
// the real ElevenLabs takes set the clock; every cut, pop, thump and stamp is read from here.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const { m, makeClock, makeChords } = MU;

  const FPS = 30;
  const FORMAT = '9:16';
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = makeClock({ bpm: 128, offset: 0 });
  const { T, BEAT } = clock;

  // the takes: lead = first word start in the file, end = last word end (from *.words.json)
  const TAKES = '../assets/voice_takes/pov_pohl_kurz/';
  const raw = [
    { id: 'l01_ich', who: 'ich', lead: 0.32, end: 4.0, gap: 0.0, text: 'Mein Hoodie liegt bei „POHL“?! Wer ist Pohl?!' },
    { id: 'l02_pohl', who: 'pohl', lead: 0.40, end: 1.76, gap: 0.55, text: 'Liegt bei mir.' },
    { id: 'l03_ich', who: 'ich', lead: 0.24, end: 2.08, gap: 0.45, text: 'Wer … sind Sie?!' },
    { id: 'l04_pohl', who: 'pohl', lead: 0.08, end: 2.40, gap: 0.12, text: 'Pohl. Ich nehm ALLES an.' },
    { id: 'l05_mira', who: 'mira', lead: 0.24, end: 2.80, gap: 0.45, text: 'Zweiundvierzig Pakete, Herr Pohl!' },
    { id: 'l06_ich', who: 'ich', lead: 0.08, end: 2.00, gap: 0.12, text: 'Warum klingeln Sie nie?!' },
    { id: 'l07_mira', who: 'mira', lead: 0.16, end: 2.24, gap: 0.12, text: 'Klingeln kostet extra.' },
    { id: 'l08_pohl', who: 'pohl', lead: 0.64, end: 1.92, gap: 0.2, text: 'Liegt bei mir.' },
    { id: 'l09_ich', who: 'ich', lead: 0.16, end: 2.80, gap: 0.5, text: 'Moment … ist das MEIN Hoodie?!' },
    { id: 'l10_pohl', who: 'pohl', lead: 0.24, end: 1.84, gap: 0.25, text: 'Ich trag ihn nur ein.' },
    { id: 'poll_pohl', who: 'pohl', lead: 0.32, end: 4.40, gap: 0.7, text: 'Teil zwei? Liegt bei mir. Folgen und kommentieren!' },
  ];
  let t = 0.3;
  const lines = raw.map((r) => { t += r.gap; const at = t; t = at + (r.end - r.lead); return { ...r, file: TAKES + r.id + '.mp3', at, done: t, fileAt: at - r.lead }; });
  const L = Object.fromEntries(lines.map((l) => [l.id, l]));
  const word = (id, ws) => L[id].at + (ws - L[id].lead); // a word's start in film time
  const DURATION = +(lines[lines.length - 1].done + 1.3).toFixed(2);

  const ev = {
    notif: 0.05,                            // the phone buzzes, notification slides in
    pohlName: word('l01_ich', 1.48),        // "„Pohl“?!" – the name on the screen pulses
    pop: L.l02_pohl.at - 0.32,              // Pohl springs out of the hedge/door
    catch1: L.l02_pohl.at,                  // "Liegt bei mir." #1 + gesture + sting
    who: L.l03_ich.at,                      // close-up of Pohl
    alles: word('l04_pohl', 1.52),          // "ALLES" – the door swings open: parcel mountain
    mira: L.l05_mira.at - 0.55,             // Mira sprints in
    dump: word('l05_mira', 1.2),            // she dumps her stack into Pohl's arms
    angry: L.l06_ich.at,
    extra: word('l07_mira', 1.64),          // "extra." – the money-finger rub + ka-ching
    catch2: L.l08_pohl.at,                  // "Liegt bei mir." #2
    scratch: L.l09_ich.at - 0.32,           // record scratch, freeze
    hoodie: word('l09_ich', 1.76),          // "MEIN" – crash zoom on the green hoodie
    whisper: L.l10_pohl.at,                 // extreme close-up whisper
    poll: L.poll_pohl.at - 0.5,             // end card
    catch3: word('poll_pohl', 1.76),        // "Liegt bei mir." #3 on the end card
  };
  // the parcel mountain: each box lands on a 16th after ALLES, stacking up (seeded, shared with the audio)
  const rnd = U.mulberry32(42);
  const boxes = [];
  for (let i = 0; i < 18; i++) {
    const col = i % 4, row = Math.floor(i / 4);
    boxes.push({ t: ev.alles + 0.05 + i * 0.055, x: -150 + col * 100 + (rnd() - 0.5) * 22, row, w: 92 + rnd() * 30, h: 70 + rnd() * 26, rot: (rnd() - 0.5) * 0.18, c: rnd() });
  }
  // Mira's dump: 5 boxes into Pohl's arms
  const dumpBoxes = [0, 1, 2, 3, 4].map((i) => ({ t: ev.dump + i * 0.07, i }));

  const S = {
    hook: [0, ev.pop], reveal: [ev.pop, ev.who], who: [ev.who, ev.mira], street: [ev.mira, ev.scratch],
    hoodie: [ev.scratch, ev.whisper], whisper: [ev.whisper, ev.poll], poll: [ev.poll, DURATION],
  };

  const { chords, chordAt } = makeChords(clock, {
    C: { notes: ['E4', 'G4', 'C5'], bass: 'C2' }, Am: { notes: ['E4', 'A4', 'C5'], bass: 'A1' },
    F: { notes: ['F4', 'A4', 'C5'], bass: 'F2' }, G: { notes: ['D4', 'G4', 'B4'], bass: 'G2' },
  }, Array.from({ length: 18 }, (_, b) => [b, 0, 4, ['C', 'Am', 'F', 'G'][b % 4]]));

  const markers = {
    pop: { t: ev.pop, sync: 'av' },
    catch1: { t: ev.catch1, sync: 'v' },
    alles: { t: ev.alles, sync: 'av' },
    dump: { t: ev.dump, sync: 'av' },
    extra: ev.extra,
    catch2: ev.catch2,
    scratch: { t: ev.scratch, sync: 'av' },
    hoodie: { t: ev.hoodie, sync: 'v' },
    whisper: ev.whisper,
    poll: ev.poll,
  };

  // captions come from the takes' word times (built into out/voice.json by song.js)
  const SCORE = { FPS, FORMAT, W, H, SAFE, DURATION, clock, T, BEAT, S, m, chords, chordAt, ev, lines, L, boxes, dumpBoxes, markers, STYLE: 'paper' };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
