// THE SOUND: cheerful lift muzak that dies at the jolt, then a low drone, hum, a heartbeat and the real voices.
//   node song.js   (STEMS=1 writes stems)
const fs = require('fs');
const path = require('path');
const { SR, Bus, reverb } = require('./engine/audio/dsp');
const I = require('./engine/audio/instruments');
const MIX = require('./engine/audio/mix');
const { mouthTrack } = require('./engine/audio/voice');
const sc = require('./score');
const { DURATION, m, ev, L } = sc;

const N = Math.ceil(DURATION * SR);
const bus = () => new Bus(N);
const muzak = bus(), drone = bus(), hum = bus(), fx = bus(), beat = bus(), verb = bus(), voice = bus();
const hz = (n) => 440 * Math.pow(2, (m(n) - 69) / 12);

// ---------- lift muzak (music box + e-piano), bright and wrong; it slows and dies at the jolt ----------
const tune = ['E5', 'G5', 'C6', 'B5', 'G5', 'A5', 'F5', 'D5', 'E5', 'G5', 'C6', 'E6'];
tune.forEach((n, k) => {
  const tt = 0.05 + k * 0.16; if (tt > ev.jolt) return;
  muzak.addMono(I.musicBox(m(n), { decay: 1.0, seed: 3 + k }), tt, 0.22, 0.2);
  if (k % 4 === 0) muzak.addMono(I.epiano(m(n) - 12, 0.5), tt, 0.12, -0.2);
});
muzak.addMono(I.pulse(m('C5'), 0.5, { duty: 0.5, slide: -14, decay: 3 }), ev.jolt - 0.05, 0.08);   // the tape-stop

// ---------- drone + hum from the jolt on; it lifts at the reveal, cuts out at the dark ----------
const droneEnd = ev.dark;
for (const [n, g] of [['A1', 0.16], ['E2', 0.1], ['A2', 0.06]]) {
  const p = I.padNote(m(n), droneEnd - ev.jolt, { cutoff: 700, attack: 1.2, release: 0.3, seed: m(n) });
  drone.addStereo(p.L, p.R, ev.jolt, g);
}
{ const p = I.strings(m('F4'), ev.countdown - ev.reveal + 0.2, { attack: 0.6, bright: 0.6 }); drone.addStereo(p.L, p.R, ev.reveal, 0.07); }
{ const p = I.strings(m('C4'), ev.countdown - ev.reveal + 0.2, { attack: 0.6, bright: 0.6, seed: 2 }); drone.addStereo(p.L, p.R, ev.reveal, 0.07); }
hum.addMono(I.noiseSweep(DURATION, 140, 120, { q: 3, shape: (x) => Math.min(1, x * 30, (1 - x) * 30), pink: true, seed: 9 }), 0, 0.22);
// the poll: drone returns, quieter
for (const n of ['A1', 'E2']) { const p = I.padNote(m(n), DURATION - ev.poll, { cutoff: 600, attack: 0.8, seed: 40 + m(n) }); drone.addStereo(p.L, p.R, ev.poll, 0.09); }

// ---------- heartbeat: starts at the phone, speeds up in the countdown, stops in the dark ----------
let hb = ev.ring;
while (hb < ev.dark - 0.2) { beat.addMono(I.heartbeat(), hb, 0.5); hb += hb < ev.countdown ? 0.95 : 0.62; }
for (let k = 0; k < 4; k++) beat.addMono(I.heartbeat(), ev.poll + 0.4 + k * 0.85, 0.32);

// ---------- SFX ----------
for (const p of [...ev.press, ...ev.press2]) fx.addMono(I.woodTick(1.6), p, 0.35, 0.3);       // the plastic button
fx.addMono(I.subBoom(1.4, 70, 30), ev.jolt, 0.7);                                             // the jolt
fx.addMono(I.thud(80, 0.12), ev.jolt, 0.6);
fx.addMono(I.crash(4), ev.jolt + 0.02, 0.06);
fx.addMono(I.bell(hz('E6'), 0.9), ev.ding, 0.22); fx.addMono(I.bell(hz('C6'), 1.2), ev.ding + 0.2, 0.2);    // ding-dong
fx.addMono(I.noiseSweep(0.9, 300, 1200, { q: 0.8, seed: 5 }), ev.doors, 0.22);                 // the doors slide open
fx.addMono(I.thud(120, 0.06), ev.doors + 0.85, 0.3);
const jingle = (t0, n, seed) => { for (let k = 0; k < n; k++) fx.addMono(I.ting(96 + ((k * 7 + seed) % 9), { gap: 0.03, seed: seed + k }), t0 + k * 0.07, 0.06, 0.2); };
jingle(ev.catchB1 - 0.1, 6, 1); jingle(ev.key - 0.15, 5, 11); jingle(ev.catchB2 + 0.4, 6, 21);
for (let k = 0; k < 3; k++) fx.addMono(I.pulse(m('A1'), 0.32, { duty: 0.5 }), ev.ring + k * 0.45, 0.16);   // the phone buzzes
fx.addMono(I.subBoom(1.0, 55, 40), ev.netz, 0.35);
fx.addMono(I.noiseSweep(0.7, 2000, 600, { q: 1, seed: 7 }), ev.reveal - 0.05, 0.16);           // a door creaks open
fx.addMono(I.timpani(m('A1'), { decay: 1.4 }), ev.catchB2 + 0.02, 0.5);                       // sting on her "Da bist du ja"
for (let k = 0; k < 5; k++) fx.addMono(I.woodTick(1.0), ev.countdown + 0.3 + k * ((ev.dark - ev.countdown) / 5), 0.3, -0.2);   // door countdown
fx.addMono(I.tvClick(), ev.dark, 0.5);                                                        // lights out
fx.addMono(I.subBoom(1.8, 50, 26), ev.dark + 0.02, 0.5);
fx.addMono(I.bell(hz('C6'), 1.4), ev.poll + 0.05, 0.14);

// ---------- the voice (Oma's call goes through a telephone band) ----------
const words = (id) => JSON.parse(fs.readFileSync(path.join(__dirname, sc.lines.find((l) => l.id === id).file.replace(/\.mp3$/, '.words.json')), 'utf8')).words;
function telephone(x) {
  const hp = Math.exp(-2 * Math.PI * 450 / SR), lp = Math.exp(-2 * Math.PI * 3000 / SR);
  let a = 0, b = 0, prev = 0; const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { a = hp * (a + x[i] - prev); prev = x[i]; b = (1 - lp) * a + lp * b; y[i] = Math.tanh(b * 2.2) * 0.75; }
  return y;
}
const voLines = [];
for (const l of sc.lines) {
  const b = MIX.loadAudio(path.join(__dirname, l.file));
  let s = 0, c = 0; for (let i = 0; i < b.n; i++) { const x = b.L[i]; if (Math.abs(x) > 0.01) { s += x * x; c++; } }
  const whisper = l.id === 'l11_aufzug' ? 1.15 : 1;
  const g = c ? Math.min(4, 0.12 / Math.sqrt(s / c)) * whisper : 0;
  let mono = new Float32Array(b.n); for (let i = 0; i < b.n; i++) mono[i] = (b.L[i] + b.R[i]) * 0.5 * g;
  if (l.id === 'l06_oma') mono = telephone(mono);
  const send = l.who === 'aufzug' ? 0.5 : 0.15;
  voice.addMono(mono, l.fileAt, 1);
  verb.addMono(mono, l.fileAt, send);
  voLines.push({ t: +l.at.toFixed(3), end: +l.done.toFixed(3), text: l.text, who: l.who, words: words(l.id).map(([w, a, e]) => ({ w, t: +(l.fileAt + a).toFixed(3), end: +(l.fileAt + e).toFixed(3) })) });
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'voice.json'), JSON.stringify({ engine: 'elevenlabs', lines: voLines, mouth: mouthTrack(voice, sc.FPS) }));

// ---------- mix ----------
MIX.gate(drone, ev.dark, ev.poll - 0.02, 0.01);
MIX.gate(hum, ev.dark, ev.poll - 0.02, 0.01);
MIX.duck([muzak, drone], voice, { depth: 0.4 });
const room = reverb(verb, { room: 0.7, damp: 0.4 });
const stems = { muzak, drone, hum, beat, fx, voice, verb: room };
const GAIN = { muzak: 0.8, drone: 0.9, hum: 0.6, beat: 0.65, fx: 1, voice: 2.2, verb: 0.35 };
const mix = MIX.mixdown(stems, GAIN, { stemDir: process.env.STEMS ? path.join(__dirname, 'out') : null });
MIX.highpass(mix, 30);
MIX.fadeOut(mix, DURATION - 0.5, DURATION);
const res = MIX.master(mix, 0.8, undefined, { lufs: process.env.LUFS ? +process.env.LUFS : -14 });
MIX.writeWav(path.join(__dirname, 'out', 'music.wav'), mix);
console.log(`out/music.wav  ${DURATION.toFixed(1)}s  ${res.lufs.toFixed(1)} LUFS  voice: elevenlabs (${voLines.length} lines)`);
