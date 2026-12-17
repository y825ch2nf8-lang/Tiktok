// THE SONG: the real ElevenLabs takes placed from score.js, a bouncy boom-bap bed ducked under them,
// and every cartoon SFX on an event from score.js.   node song.js   (STEMS=1 writes stems)
const fs = require('fs');
const path = require('path');
const { SR, Bus, reverb } = require('./engine/audio/dsp');
const I = require('./engine/audio/instruments');
const MIX = require('./engine/audio/mix');
const Genre = require('./engine/audio/genres');
const { mouthTrack } = require('./engine/audio/voice');
const sc = require('./score');
const { T, BEAT, DURATION, m, ev, clock, chordAt } = sc;

const N = Math.ceil(DURATION * SR);
const bus = () => new Bus(N);
const drums = bus(), bass = bus(), pad = bus(), keys = bus(), fx = bus(), verb = bus(), voice = bus();
const bars = Math.ceil(DURATION / (BEAT * 4)) + 1;

// ---------- the bed: groove all the way, cut dead on the record scratch, soft pad under the whisper ----------
Genre.play('boombap', { clock, from: 0, to: bars, chordAt, buses: { drums, bass, pad, keys }, gain: 0.8 });
// a marimba hook on the off-beats (the "Liegt bei mir" bounce)
const hook = ['C5', 'E5', 'G5', 'E5', 'A4', 'C5', 'E5', 'C5', 'F4', 'A4', 'C5', 'A4', 'G4', 'B4', 'D5', 'B4'];
for (let b = 0; b < bars; b++) for (let k = 0; k < 4; k++) {
  const tt = T(b, k + 0.5); if (tt > DURATION) break;
  keys.addMono(I.marimba(m(hook[(b % 4) * 4 + k]), { decay: 0.25 }), tt, 0.16, k % 2 ? 0.3 : -0.3);
}

// ---------- SFX ----------
fx.addMono(I.pop(1600), ev.notif, 0.35); fx.addMono(I.pop(2200), ev.notif + 0.09, 0.3);  // phone ping
fx.addMono(I.ting(m('A6')), ev.pohlName, 0.25);
fx.addMono(I.boing(), ev.pop, 0.6);                               // Pohl springs out
fx.addMono(I.thud(80, 0.12), ev.pop, 0.5);
fx.addMono(I.crash(2), ev.catch1, 0.22);                          // the catchphrase stab
for (const n of ['C4', 'E4', 'G4', 'C5']) keys.addMono(I.pluck(m(n), { decay: 0.4 }), ev.catch1, 0.18);
fx.addMono(I.paperFwip(1.2), ev.who - 0.02, 0.4);                 // whoosh into the close-up
fx.addMono(I.subBoom(0.7, 70, 36), ev.alles, 0.5);                // the door swings: parcel mountain
sc.boxes.forEach((b, i) => fx.addMono(I.thud(70 + (i % 5) * 14, 0.07, 30 + i), b.t + 0.12, 0.32, (i % 2 ? 0.3 : -0.3)));
for (let i = 0; i < 8; i++) fx.addMono(I.thud(120, 0.05, 60 + i), ev.mira + i * 0.13, 0.14, 0.5);  // running feet
sc.dumpBoxes.forEach((b, i) => fx.addMono(I.thud(90 + i * 10, 0.08, 70 + i), b.t + 0.1, 0.4));
fx.addMono(I.ting(m('E6')), ev.extra, 0.3); fx.addMono(I.ting(m('B6')), ev.extra + 0.08, 0.25);   // ka-ching
fx.addMono(I.crash(2), ev.catch2, 0.22);
for (const n of ['C4', 'E4', 'G4', 'C5']) keys.addMono(I.pluck(m(n), { decay: 0.4 }), ev.catch2, 0.18);
fx.addMono(I.scratch(0.34), ev.scratch, 0.5);                    // everything stops
fx.addMono(I.subBoom(0.9, 60, 30), ev.hoodie, 0.55);              // crash zoom on the hoodie
fx.addMono(I.timpani ? I.timpani(m('C2'), 1.2) : I.tom(70, 0.6), ev.hoodie, 0.4);
fx.addMono(I.noiseSweep(0.8, 3000, 400, { pink: true }), ev.whisper - 0.1, 0.06);
fx.addMono(I.paperFwip(0.9), ev.poll - 0.05, 0.4);
fx.addMono(I.crash(2), ev.catch3, 0.18);
for (const n of ['C4', 'E4', 'G4', 'C5']) keys.addMono(I.pluck(m(n), { decay: 0.5 }), ev.catch3, 0.2);
// a soft pad under the hoodie reveal + whisper
for (const n of ['A3', 'C4', 'E4']) { const p = I.padNote(m(n), ev.poll - ev.hoodie, { seed: m(n) }); pad.addStereo(p.L, p.R, ev.hoodie + 0.3, 0.05); }

// ---------- the voice: the real takes, each levelled to the same loudness ----------
const words = (id) => JSON.parse(fs.readFileSync(path.join(__dirname, sc.lines.find((l) => l.id === id).file.replace(/\.mp3$/, '.words.json')), 'utf8')).words;
const voLines = [];
for (const l of sc.lines) {
  const b = MIX.loadAudio(path.join(__dirname, l.file));
  let s = 0, c = 0; for (let i = 0; i < b.n; i++) { const x = b.L[i]; if (Math.abs(x) > 0.01) { s += x * x; c++; } }
  const g = c ? Math.min(4, 0.12 / Math.sqrt(s / c)) * (l.id === 'l10_pohl' ? 0.8 : 1) : 0;
  const mono = new Float32Array(b.n); for (let i = 0; i < b.n; i++) mono[i] = (b.L[i] + b.R[i]) * 0.5 * g;
  voice.addMono(mono, l.fileAt, 1);
  voLines.push({ t: +l.at.toFixed(3), end: +l.done.toFixed(3), text: l.text, who: l.who, words: words(l.id).map(([w, a, e]) => ({ w, t: +(l.fileAt + a).toFixed(3), end: +(l.fileAt + e).toFixed(3) })) });
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'voice.json'), JSON.stringify({ engine: 'elevenlabs', lines: voLines, mouth: mouthTrack(voice, sc.FPS) }));

// ---------- mix ----------
const music = [drums, bass, pad, keys];
for (const b of [drums, bass, keys]) MIX.gate(b, ev.scratch + 0.05, ev.poll - 0.05, 0.01);   // silence from the scratch to the end card
MIX.duck(music, voice, { depth: 0.6 });
const room = reverb(verb, { room: 0.5, damp: 0.5 });
const stems = { drums, bass, pad, keys, fx, voice, verb: room };
const GAIN = { drums: 0.55, bass: 0.5, pad: 0.8, keys: 0.6, fx: 1, voice: 2.2, verb: 0.3 };
const mix = MIX.mixdown(stems, GAIN, { stemDir: process.env.STEMS ? path.join(__dirname, 'out') : null });
MIX.highpass(mix, 30);
MIX.fadeOut(mix, DURATION - 0.6, DURATION);
const res = MIX.master(mix, 0.8, undefined, { lufs: process.env.LUFS ? +process.env.LUFS : -14 });
MIX.writeWav(path.join(__dirname, 'out', 'music.wav'), mix);
console.log(`out/music.wav  ${DURATION.toFixed(1)}s  ${res.lufs.toFixed(1)} LUFS  voice: elevenlabs (${voLines.length} lines)`);
