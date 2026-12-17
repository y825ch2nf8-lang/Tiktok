// THE SONG: lazy lo-fi bed (Justin's whole life), chiptune game blips, the real ElevenLabs takes on top.
//   node song.js   (STEMS=1 writes stems)
const fs = require('fs');
const path = require('path');
const { SR, Bus, reverb } = require('./engine/audio/dsp');
const I = require('./engine/audio/instruments');
const MIX = require('./engine/audio/mix');
const Genre = require('./engine/audio/genres');
const { mouthTrack } = require('./engine/audio/voice');
const sc = require('./score');
const { T, BEAT, DURATION, m, ev, clock, chordAt, L } = sc;

const N = Math.ceil(DURATION * SR);
const bus = () => new Bus(N);
const drums = bus(), bass = bus(), pad = bus(), keys = bus(), fx = bus(), game = bus(), verb = bus(), voice = bus(), rain = bus();
const bars = Math.ceil(DURATION / (BEAT * 4)) + 1;

// ---------- the bed: lo-fi the whole time; it dies at the cemetery and comes back for the end card ----------
Genre.play('lofi', { clock, from: 0, to: bars, chordAt, buses: { drums, bass, pad, keys }, gain: 0.75 });

// ---------- the game Justin never stops playing (chip blips, quiet, panned like the TV) ----------
const blips = ['A5', 'C6', 'E6', 'A6', 'G5', 'B5', 'D6', 'G6'];
const gameOn = (tt) => tt < ev.grave || tt > ev.poll;
for (let i = 0; i * BEAT / 2 < DURATION; i++) {
  const tt = i * BEAT / 2; if (!gameOn(tt)) continue;
  if (i % 3 === 0) game.addMono(I.pulse(m(blips[i % 8]), 0.07, { duty: 0.25, decay: 18 }), tt, 0.06, 0.45);
}
// victory jingle on the TV at the start (RUNDE 312 – SIEG!)
['C6', 'E6', 'G6', 'C7'].forEach((n, k) => game.addMono(I.pulse(m(n), 0.09, { duty: 0.5, decay: 10 }), 0.05 + k * 0.08, 0.16, 0.3));

// ---------- SFX ----------
fx.addMono(I.pop(2400), ev.bademantel, 0.28);
fx.addMono(I.paperFwip(1.3), ev.catch1 - 0.05, 0.45);            // arms snap behind the head
fx.addMono(I.thud(110, 0.08), ev.catch1 + 0.08, 0.4);             // feet hit the table
fx.addMono(I.thwack(), ev.antrag, 0.42);                          // the stamp on the form
fx.addMono(I.paperFwip(0.8), ev.night - 0.04, 0.5);               // paper wipe to night
fx.addMono(I.tvClick(), ev.night + 0.02, 0.3);
fx.addMono(I.paperFwip(1.6), ev.brief, 0.35);                     // the letter slides out
fx.addMono(I.thud(140, 0.06), ev.catch2 + 0.25, 0.35);            // can placed on the letter
fx.addMono(I.ting(m('E6')), ev.catch2 + 0.3, 0.12);
fx.addMono(I.subBoom(1.2, 70, 30), ev.jump, 0.55);                // 20 JAHRE SPÄTER
fx.addMono(I.crash(3), ev.jump, 0.16);
['C6', 'D6', 'E6', 'G6'].forEach((n, k) => game.addMono(I.pulse(m(n), 0.05, { decay: 20 }), ev.dran - 0.3 + k * 0.07, 0.14)); // queue counter
game.addMono(I.pulse(m('C5'), 0.35, { duty: 0.5, slide: -12, decay: 3 }), ev.dran + 0.5, 0.16);   // …and back to 4711
fx.addMono(I.paperFwip(0.7), ev.grave - 0.04, 0.5);
fx.addMono(I.bwomp(), ev.left, 0.32);                             // SPIELER 2 HAT DAS SPIEL VERLASSEN
['G4', 'E4', 'C4'].forEach((n, k) => game.addMono(I.pulse(m(n), 0.18, { duty: 0.5, decay: 6 }), ev.left + 0.05 + k * 0.17, 0.15));
fx.addMono(I.ting(m('A5')), ev.y2049, 0.16);
fx.addMono(I.paperFwip(1.1), ev.poll - 0.04, 0.45);
fx.addMono(I.thud(110, 0.08), ev.catch3 + 0.08, 0.35);
// rain at the cemetery
const rainLen = ev.poll - ev.grave + 0.4;
const r = I.noiseSweep(rainLen, 3200, 2600, { q: 0.6, shape: (x) => Math.min(1, x * 8, (1 - x) * 6), pink: true, seed: 77 });
rain.addMono(r, ev.grave, 0.09, 0);
for (const n of ['D3', 'F3', 'A3']) { const p = I.padNote(m(n), ev.poll - ev.grave, { seed: m(n) }); pad.addStereo(p.L, p.R, ev.grave, 0.05); }

// ---------- the voice ----------
const words = (id) => JSON.parse(fs.readFileSync(path.join(__dirname, sc.lines.find((l) => l.id === id).file.replace(/\.mp3$/, '.words.json')), 'utf8')).words;
const voLines = [];
for (const l of sc.lines) {
  const b = MIX.loadAudio(path.join(__dirname, l.file));
  let s = 0, c = 0; for (let i = 0; i < b.n; i++) { const x = b.L[i]; if (Math.abs(x) > 0.01) { s += x * x; c++; } }
  const g = c ? Math.min(4, 0.12 / Math.sqrt(s / c)) * (l.id === 'l08_justin' ? 0.85 : 1) : 0;
  const mono = new Float32Array(b.n); for (let i = 0; i < b.n; i++) mono[i] = (b.L[i] + b.R[i]) * 0.5 * g;
  voice.addMono(mono, l.fileAt, 1);
  voLines.push({ t: +l.at.toFixed(3), end: +l.done.toFixed(3), text: l.text, who: l.who, words: words(l.id).map(([w, a, e]) => ({ w, t: +(l.fileAt + a).toFixed(3), end: +(l.fileAt + e).toFixed(3) })) });
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'voice.json'), JSON.stringify({ engine: 'elevenlabs', lines: voLines, mouth: mouthTrack(voice, sc.FPS) }));

// ---------- mix ----------
const music = [drums, bass, pad, keys, game];
for (const b of [drums, bass, keys]) MIX.gate(b, ev.grave, ev.poll - 0.05, 0.01);   // silence at the grave, back for the end card
MIX.duck(music, voice, { depth: 0.55 });
const room = reverb(verb, { room: 0.4, damp: 0.5 });
const stems = { drums, bass, pad, keys, game, fx, rain, voice, verb: room };
const GAIN = { drums: 0.5, bass: 0.5, pad: 0.7, keys: 0.55, game: 0.8, fx: 1, rain: 1, voice: 2.2, verb: 0.3 };
const mix = MIX.mixdown(stems, GAIN, { stemDir: process.env.STEMS ? path.join(__dirname, 'out') : null });
MIX.highpass(mix, 30);
MIX.fadeOut(mix, DURATION - 0.5, DURATION);
const res = MIX.master(mix, 0.8, undefined, { lufs: process.env.LUFS ? +process.env.LUFS : -14 });
MIX.writeWav(path.join(__dirname, 'out', 'music.wav'), mix);
console.log(`out/music.wav  ${DURATION.toFixed(1)}s  ${res.lufs.toFixed(1)} LUFS  voice: elevenlabs (${voLines.length} lines)`);
