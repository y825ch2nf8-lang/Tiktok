// Töne aus dem Rechner statt aus Dateien. Starten erst nach einer Berührung, abschaltbar in den Einstellungen.
import {S} from './store.js';
let ctx = null, step = 0, last = 0;
export function wake() {
  if (!S.sound) return;
  try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch { ctx = null; }
}
function tone(freq, at, len, vol, type = 'triangle') {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + len * .6); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .02);
}
function print(rows) { // Bondrucker: kurze Rauschstöße
  const len = rows * .032, buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (i / ctx.sampleRate) % .032 < .016 ? (Math.random() * 2 - 1) * .05 : 0;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .8; s.connect(f).connect(ctx.destination); s.start();
}
const UP = [523, 587, 659, 784, 880, 1047, 1175, 1319];
const SOUNDS = {
  scan: () => tone(2350, 0, .1, .035, 'square'), // der Piep von der Kasse
  add: () => { const now = Date.now(); step = now - last < 6000 ? Math.min(step + 1, UP.length - 1) : 0; last = now; print(7); tone(UP[step], .03, .16, .07); }, // schnell hintereinander klettert der Ton
  joy: () => [659, 784, 1047].forEach((f, i) => tone(f, .12 + i * .085, .15, .06)),
  over: () => { tone(330, .1, .18, .09); tone(233, .28, .3, .09); },
  receipt: () => print(26),
};
export function play(name) { if (S.sound && ctx && !document.hidden) try { SOUNDS[name](); } catch { /* ohne Ton geht es auch */ } }
