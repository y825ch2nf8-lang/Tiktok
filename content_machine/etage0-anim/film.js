// THE FILM: "Etage 0" – an ink-line first-person thriller. The camera is your eyes, your hands are in frame,
// and the whole world is bent through a fisheye. Lines boil 6x a second like redrawn ink. Pure function of t.
(function () {
  const U = globalThis.U, G = globalThis.G, Subs = globalThis.Subs, Shots = globalThis.Shots, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const { ev, L } = S;
  const W = G.W, H = G.H, SAFE = G.SAFE;
  let VO = null, SUBS = [];
  let BF = 0;

  // ---------- deterministic randomness ----------
  const hash = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const jit = (seed, i, amp) => (hash(seed, i, BF) - 0.5) * amp;
  const after = (t, t0, dur) => clamp((t - t0) / dur);
  const spring = (t, t0, a = 1, f = 2.4, d = 6) => { const u = t - t0; return u < 0 ? 0 : a * Math.exp(-d * u) * Math.cos(f * Math.PI * 2 * u); };
  const pop = (t, t0, dur = 0.25, s = 2.2) => ease.outBack(after(t, t0, dur), s);
  const mouthOf = (who, t) => { const mo = Subs.mouth(VO, t, who); return mo.talking ? mo.open : 0; };
  const blink = (t, seed) => { const p = 3.1 + (seed % 5) * 0.37, u = (t + seed * 0.41) % p; return u < 0.15; };
  const pulseAt = (t, times, up = 0.07, down = 0.16) => Math.max(0, ...times.map((p) => (t < p - up || t > p + down ? 0 : t < p ? (t - (p - up)) / up : 1 - (t - p) / down)));

  // ---------- ink ----------
  const INK = '#23201d';
  const path = (ctx, P, close = true) => { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); };
  const wob = (P, seed, j) => P.map((p, i) => [p[0] + jit(seed, i * 2, j), p[1] + jit(seed, i * 2 + 1, j)]);
  function subdiv(P, close, step = 80) {
    const out = [], n = P.length;
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const a = P[i], b = P[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let s = 0; s < k; s++) out.push([a[0] + ((b[0] - a[0]) * s) / k, a[1] + ((b[1] - a[1]) * s) / k]);
    }
    if (!close) out.push(P[n - 1]);
    return out;
  }
  function shape(ctx, P, fill, { seed = 1, lw = 4, j = 2.6, ink = INK, close = true } = {}) {
    const Sd = subdiv(P, close);
    if (fill) { path(ctx, wob(Sd, seed, j * 0.4), close); ctx.fillStyle = fill; ctx.fill(); }
    if (lw > 0) {
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ink;
      path(ctx, wob(Sd, seed + 7, j), close); ctx.lineWidth = lw; ctx.stroke();
      path(ctx, wob(Sd, seed + 13, j), close); ctx.lineWidth = lw * 0.45; ctx.stroke();
    }
  }
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const ell = (cx, cy, rx, ry, n = 22, rot = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]; });
  const ln = (ctx, a, b, seed, lw = 4) => shape(ctx, [a, b], null, { seed, lw, close: false });
  const txt = (ctx, s, x, y, o) => G.text(ctx, s, x, y, { boil: 0, ...o });
  const dim = (ctx, a, color = '0,0,0') => { if (a <= 0) return; ctx.fillStyle = `rgba(${color},${a})`; ctx.fillRect(-600, -600, W + 1200, H + 1200); };

  // ---------- the lights ----------
  // in the lift: they stutter while the car drops (K → 0), go out for a frame at the jolt, then hum dim
  function lightOf(t) {
    if (t >= ev.dark) return 0.06;
    if (t >= ev.jolt && t < ev.jolt + 0.12) return 0.08;
    if (t >= ev.toK && t < ev.jolt - 0.2) { const on = hash(Math.floor(t * 14), 3) > 0.35; return on ? 0.95 : 0.45; }
    if (t >= ev.jolt - 0.2 && t < ev.jolt) return 1;
    if (t >= ev.jolt + 0.12 && t < ev.jolt + 0.6) { const on = hash(Math.floor(t * 14), 5) > 0.3; return on ? 0.8 : 0.5; }
    const k = Math.floor(t / 2.3), u = t - k * 2.3;
    if (t > ev.jolt && hash(k, 9) > 0.55 && u > 1.1 && u < 1.18) return 0.55;
    return t > ev.jolt ? 0.86 : 1;
  }

  // ---------- the lift (one-point perspective) ----------
  const BW = { x0: 250, y0: 480, x1: 830, y1: 1300 };   // back wall
  const DF = { x0: 300, y0: 600, x1: 780, y1: 1300 };   // door frame
  const doorOpen = (t) => (t < ev.doors ? 0 : ease.outCubic(after(t, ev.doors, 0.55)));
  const STAINS = Array.from({ length: 18 }, (_, i) => [hash(i, 1) * W, 200 + hash(i, 2) * 1500, 8 + hash(i, 3) * 28]);
  const LABELS = ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'E', 'K'];

  function displayGlyph(t) { return t < ev.toK ? 'E' : t < ev.to0 ? 'K' : '0'; }
  function liftInterior(ctx, t, lit) {
    shape(ctx, [[0, 0], [W, 0], [BW.x1, BW.y0], [BW.x0, BW.y0]], '#7d7a72', { seed: 11 });
    shape(ctx, [[360, 150], [720, 150], [680, 290], [400, 290]], lit > 0.7 ? '#EEF2DC' : '#8b8a80', { seed: 12 });
    shape(ctx, [[0, 0], [BW.x0, BW.y0], [BW.x0, BW.y1], [0, H]], '#a19e94', { seed: 13 });
    shape(ctx, [[W, 0], [W, H], [BW.x1, BW.y1], [BW.x1, BW.y0]], '#97948a', { seed: 14 });
    shape(ctx, [[0, H], [BW.x0, BW.y1], [BW.x1, BW.y1], [W, H]], '#5f5c55', { seed: 15 });
    for (let i = 1; i < 6; i++) { const u = i / 6, y = H + (BW.y1 - H) * u; ln(ctx, [0 + BW.x0 * u, y], [W + (BW.x1 - W) * u, y], 20 + i, 2.5); }
    ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#4e483e';
    for (const [x, y, r] of STAINS) { if (x > BW.x0 && x < BW.x1 && y > BW.y0 && y < BW.y1) continue; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.restore();
    // handrails
    ln(ctx, [0, 1250], [BW.x0, 1080], 31, 7); ln(ctx, [W, 1250], [BW.x1, 1080], 32, 7);
    // back wall around the door frame
    shape(ctx, [[BW.x0, BW.y0], [BW.x1, BW.y0], [BW.x1, BW.y1], [BW.x0, BW.y1]], '#b3afa3', { seed: 16 });
    // the floor display
    shape(ctx, rect(462, 508, 156, 74), '#151412', { seed: 17, lw: 3 });
    const g = displayGlyph(t), red = g === '0';
    const flashOn = !(t > ev.ding && t < ev.ding + 0.6 && Math.floor((t - ev.ding) * 8) % 2 === 1);
    if (flashOn) txt(ctx, g, 520, 568, { size: 52, fam: 'Bungee', weight: 400, color: red ? '#FF3B2A' : '#F2A33A', align: 'center' });
    if (t > 0.2) txt(ctx, '▼', 588, 562, { size: 30, fam: 'Inter', weight: 800, color: red ? '#FF3B2A' : '#F2A33A', align: 'center' });
    // button panel on the right wall (there is no 0 button)
    shape(ctx, [[880, 760], [1000, 725], [1000, 1320], [880, 1280]], '#c9c4b6', { seed: 18 });
    LABELS.forEach((l, i) => {
      const col = i % 2, row = Math.floor(i / 2), x = 915 + col * 50, y = 795 + row * 68 - col * 8;
      const lit7 = l === '7' && t < ev.jolt;
      shape(ctx, ell(x, y, 16, 20, 12), lit7 ? '#FFE9A8' : '#efece2', { seed: 40 + i, lw: 2.5, j: 1.4 });
      txt(ctx, l, x, y + 6, { size: 16, fam: 'Inter', weight: 800, color: INK, align: 'center' });
    });
  }
  function doors(ctx, t) {
    const o = doorOpen(t), half = (DF.x1 - DF.x0) / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(DF.x0, DF.y0, DF.x1 - DF.x0, DF.y1 - DF.y0); ctx.clip();
    if (o < 1) {
      shape(ctx, rect(DF.x0 - o * half, DF.y0, half, DF.y1 - DF.y0), '#bdb9ad', { seed: 51 });
      shape(ctx, rect(540 + o * half, DF.y0, half, DF.y1 - DF.y0), '#b6b2a6', { seed: 52 });
    }
    ctx.restore();
    shape(ctx, rect(DF.x0, DF.y0, DF.x1 - DF.x0, DF.y1 - DF.y0), null, { seed: 53, lw: 6 });
  }

  // ---------- the corridor behind the doors ----------
  const VP = [540, 905];
  const zc = (z) => ({ y: VP[1] - (VP[1] - DF.y0) * z, fy: VP[1] + (DF.y1 - VP[1]) * z, hw: 240 * z });
  function corridor(ctx, t) {
    const far = zc(0.18);
    shape(ctx, [[DF.x0, DF.y0], [DF.x1, DF.y0], [540 + far.hw, far.y], [540 - far.hw, far.y]], '#6c7069', { seed: 61 });
    shape(ctx, [[DF.x0, DF.y0], [540 - far.hw, far.y], [540 - far.hw, far.fy], [DF.x0, DF.y1]], '#8a8f86', { seed: 62 });
    shape(ctx, [[DF.x1, DF.y0], [DF.x1, DF.y1], [540 + far.hw, far.fy], [540 + far.hw, far.y]], '#80857c', { seed: 63 });
    shape(ctx, [[DF.x0, DF.y1], [540 - far.hw, far.fy], [540 + far.hw, far.fy], [DF.x1, DF.y1]], '#55574f', { seed: 64 });
    // the far end: nothing
    shape(ctx, rect(540 - far.hw, far.y, far.hw * 2, far.fy - far.y), '#1d1d1a', { seed: 65, lw: 2.5 });
    // side doors
    for (const [z0, z1, s] of [[0.78, 0.62, 1], [0.44, 0.36, 2], [0.28, 0.24, 3]]) {
      const a = zc(z0), b = zc(z1);
      for (const side of [-1, 1]) {
        const xa = 540 + side * a.hw, xb = 540 + side * b.hw, top = (zz, c) => c.y + (c.fy - c.y) * 0.18;
        shape(ctx, [[xa, top(z0, a)], [xb, top(z1, b)], [xb, b.fy], [xa, a.fy]], '#3b3d38', { seed: 70 + s * 2 + (side > 0 ? 1 : 0), lw: 2.5 });
      }
    }
    // neon tubes, each with its own stutter
    for (let i = 0; i < 7; i++) {
      const z = 1 / (1 + i * 0.62), c = zc(z), on = hash(i, Math.floor(t * 9)) > (i === 2 ? 0.45 : 0.08);
      const w = 150 * z, h = 12 * z;
      if (on) { ctx.fillStyle = 'rgba(220,245,210,0.18)'; ctx.fillRect(540 - w, c.y + 8 * z, w * 2, 60 * z); }
      shape(ctx, rect(540 - w / 2, c.y + 14 * z, w, h), on ? '#E9F7D8' : '#77796f', { seed: 80 + i, lw: Math.max(1.5, 3 * z), j: 1.2 });
    }
    // the calendar on the left wall: NOVEMBER 1987
    shape(ctx, rect(318, 690, 92, 118), '#efe9d8', { seed: 90, lw: 3 });
    ctx.fillStyle = '#B5362B'; ctx.fillRect(322, 694, 84, 26);
    txt(ctx, 'NOVEMBER', 364, 713, { size: 13, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
    txt(ctx, '1987', 364, 752, { size: 28, fam: 'Bungee', weight: 400, color: INK, align: 'center' });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { ctx.fillStyle = 'rgba(35,32,29,0.45)'; ctx.fillRect(326 + c * 13, 765 + r * 12, 8, 7); }
  }
  // the far door opens: warm light floods the corridor
  function farDoor(ctx, t) {
    if (t < ev.reveal) return 0;
    const o = ease.outCubic(after(t, ev.reveal, 0.3)), c = zc(0.2);
    const x0 = 540 - c.hw * 0.55, x1 = 540 + c.hw * 0.55, y0 = c.y + (c.fy - c.y) * 0.1;
    ctx.save(); ctx.globalAlpha = 0.55 * o; ctx.fillStyle = '#FFC864';
    path(ctx, [[x0, c.fy], [x1, c.fy], [x1 + 250, DF.y1], [x0 - 250, DF.y1]]); ctx.fill(); ctx.restore();
    shape(ctx, rect(x0, y0, (x1 - x0) * o, c.fy - y0), '#FFD98A', { seed: 95, lw: 2.5 });
    return o;
  }

  // ---------- BODO: the man on Etage 0, seen from below, far too close. origin = top of the shoulders ----------
  function bodo(ctx, t, x, y, s, o = {}) {
    const mo = o.mouth || 0, nod = o.nod || 0, tilt = o.tilt || 0;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    // coat
    shape(ctx, [[-230, 0], [230, 0], [300, 900], [-300, 900]], '#62656b', { seed: 101 });
    shape(ctx, [[-60, 0], [0, 170], [60, 0], [40, 0], [0, 110], [-40, 0]], '#4b4d52', { seed: 102, lw: 3 });
    shape(ctx, [[-36, 0], [36, 0], [26, 120], [0, 170], [-26, 120]], '#d7d0c0', { seed: 103, lw: 3 });
    for (const by of [260, 380, 500]) shape(ctx, ell(0, by, 9, 9, 10), '#2e2f33', { seed: 104 + by, lw: 2 });
    // neck + head (seen from below: big jaw, nostrils, little eyes high up)
    ctx.save(); ctx.translate(0, -10 + nod); ctx.rotate(tilt);
    shape(ctx, rect(-58, -60, 116, 70), '#c9a68a', { seed: 110 });
    shape(ctx, ell(-112, -175, 22, 34, 12), '#d4b195', { seed: 111, lw: 3 });
    shape(ctx, ell(112, -175, 22, 34, 12), '#d4b195', { seed: 112, lw: 3 });
    shape(ctx, [[-110, -250], [-100, -330], [-50, -372], [50, -372], [100, -330], [110, -250], [104, -120], [70, -55], [0, -36], [-70, -55], [-104, -120]], '#dcb99c', { seed: 113 });
    shape(ctx, [[-96, -110], [-70, -58], [0, -40], [70, -58], [96, -110], [40, -80], [-40, -80]], '#c79f80', { seed: 114, lw: 0 });   // the underside of the jaw
    // grey side tufts, bald top with one comb-over hair
    shape(ctx, [[-112, -250], [-96, -300], [-80, -250]], '#b9b7b1', { seed: 115, lw: 3 });
    shape(ctx, [[112, -250], [96, -300], [80, -250]], '#b9b7b1', { seed: 116, lw: 3 });
    ln(ctx, [-60, -355], [40, -368], 117, 2);
    // eyes: small, high, staring
    const bl = blink(t, 7);
    for (const ex of [-42, 42]) {
      ln(ctx, [ex - 26, -278 + (ex < 0 ? 4 : -4)], [ex + 26, -278 + (ex < 0 ? -4 : 4)], 120 + ex, 7);
      if (bl) ln(ctx, [ex - 12, -258], [ex + 12, -258], 121 + ex, 4);
      else { shape(ctx, ell(ex, -258, 9, 11, 10), '#141210', { seed: 122 + ex, lw: 0 }); ctx.fillStyle = '#fff'; ctx.fillRect(ex + 2, -263, 4, 4); }
    }
    // nose from below: nostrils
    shape(ctx, [[-24, -200], [24, -200], [34, -168], [0, -158], [-34, -168]], '#cfa98b', { seed: 125, lw: 3 });
    shape(ctx, ell(-13, -170, 7, 5, 8), '#5a3a2a', { seed: 126, lw: 0 });
    shape(ctx, ell(13, -170, 7, 5, 8), '#5a3a2a', { seed: 127, lw: 0 });
    // the smile: far too wide
    if (mo > 0.05) {
      shape(ctx, [[-82, -128], [82, -128], [50, -112 + 34 * mo], [0, -104 + 44 * mo], [-50, -112 + 34 * mo]], '#3a1512', { seed: 128, lw: 3 });
      ctx.fillStyle = '#f2ede0'; ctx.fillRect(-60, -128, 120, 9);
    } else {
      shape(ctx, [[-86, -136], [-50, -118], [0, -112], [50, -118], [86, -136]], null, { seed: 129, lw: 5, close: false });
      ln(ctx, [-86, -136], [-92, -146], 130, 4); ln(ctx, [86, -136], [92, -146], 131, 4);
    }
    ctx.restore();
    ctx.restore();
  }
  // Bodo's hand holding up the key with the red 0
  function keyHand(ctx, t) {
    if (t < ev.key - 0.25 || t > ev.ring + 0.2) return;
    const u = ease.outBack(after(t, ev.key - 0.25, 0.3), 1.6) * (1 - ease.inCubic(after(t, ev.ring - 0.1, 0.3)));
    const x = 600, y = lerp(1500, 1060, u), sw = Math.sin(t * 5) * 0.12;
    shape(ctx, [[x - 40, y - 150], [x + 40, y - 150], [x + 140, y + 600], [x - 160, y + 600]], '#62656b', { seed: 145 });
    shape(ctx, [[x - 60, y - 150], [x + 50, y - 160], [x + 70, y - 90], [x - 50, y - 80]], '#d4b195', { seed: 144 });
    ctx.save(); ctx.translate(x, y - 120); ctx.rotate(sw);
    shape(ctx, ell(0, 0, 26, 26, 14), null, { seed: 141, lw: 6 });
    ln(ctx, [0, 26], [0, 90], 140, 4);
    shape(ctx, [[-12, 90], [12, 90], [10, 230], [30, 240], [30, 262], [8, 256], [8, 282], [-10, 286]], '#B79A52', { seed: 142, lw: 3 });
    ctx.restore();
    ctx.save(); ctx.translate(x + 70, y - 60); ctx.rotate(-sw * 0.6 + 0.08);
    ln(ctx, [-60, -50], [0, 0], 146, 3);
    shape(ctx, [[-10, 0], [110, -4], [116, 120], [-4, 126]], '#D8402F', { seed: 143, lw: 4 });
    txt(ctx, '0', 53, 102, { size: 88, fam: 'Bungee', weight: 400, color: '#FFFFFF', align: 'center' });
    ctx.restore();
  }

  // ---------- OMA (the one on Etage 0). origin = feet ----------
  function oma(ctx, t, x, y, s, o = {}) {
    const mo = o.mouth || 0, bob = o.walk ? Math.abs(Math.sin(t * 7)) * 10 : 0;
    ctx.save(); ctx.translate(x, y - bob); ctx.scale(s, s);
    shape(ctx, [[-70, 0], [-60, -230], [60, -230], [70, 0]], '#4b4a6b', { seed: 201 });                 // skirt
    shape(ctx, [[-95, -230], [-80, -420], [80, -420], [95, -230]], '#94627f', { seed: 202 });          // cardigan
    shape(ctx, [[-20, -420], [0, -300], [20, -420]], '#efe6d6', { seed: 203, lw: 2.5 });
    // tray with plum cake
    shape(ctx, [[-130, -300], [130, -300], [120, -275], [-120, -275]], '#b5b2aa', { seed: 204, lw: 3 });
    shape(ctx, [[-100, -300], [100, -300], [92, -350], [-92, -350]], '#E7B65A', { seed: 205, lw: 3 });
    for (let i = 0; i < 6; i++) shape(ctx, ell(-75 + i * 30, -337, 11, 7, 8), '#6B2E6B', { seed: 206 + i, lw: 1.5, j: 1 });
    shape(ctx, ell(-110, -292, 22, 16, 10), '#efc9a8', { seed: 213, lw: 2.5 });
    shape(ctx, ell(110, -292, 22, 16, 10), '#efc9a8', { seed: 214, lw: 2.5 });
    // head
    shape(ctx, ell(0, -500, 62, 72, 18), '#efc9a8', { seed: 215 });
    shape(ctx, [[-62, -510], [-50, -572], [0, -588], [50, -572], [62, -510], [40, -548], [-40, -548]], '#cfccc5', { seed: 216 });
    shape(ctx, ell(0, -606, 34, 28, 14), '#cfccc5', { seed: 217 });                                    // the bun
    const bl = blink(t, 3);
    for (const ex of [-24, 24]) {
      shape(ctx, ell(ex, -505, 19, 17, 14), null, { seed: 218 + ex, lw: 3 });                           // glasses
      if (bl) ln(ctx, [ex - 8, -505], [ex + 8, -505], 219 + ex, 3);
      else shape(ctx, ell(ex, -505, 5, 6, 8), '#141210', { seed: 220 + ex, lw: 0 });
    }
    ln(ctx, [-6, -505], [6, -505], 221, 2.5);
    shape(ctx, ell(-38, -478, 11, 7, 8), 'rgba(230,120,130,0.6)', { seed: 222, lw: 0 });
    shape(ctx, ell(38, -478, 11, 7, 8), 'rgba(230,120,130,0.6)', { seed: 223, lw: 0 });
    if (mo > 0.05) shape(ctx, ell(0, -462, 16, 4 + 14 * mo, 12), '#3a1512', { seed: 224, lw: 2.5 });
    else shape(ctx, [[-22, -466], [0, -458], [22, -466]], null, { seed: 225, lw: 3.5, close: false });
    ctx.restore();
  }

  // ---------- your hands ----------
  const SLEEVE = '#33415c', SLEEVE_D = '#28344a', SKIN = '#e8b996';
  function pointHand(ctx, tip, wrist, s = 1) {
    const dx = tip[0] - wrist[0], dy = tip[1] - wrist[1], l = Math.hypot(dx, dy) || 1, d = [dx / l, dy / l], n = [-d[1], d[0]];
    const at = (a, b) => [wrist[0] + d[0] * a + n[0] * b, wrist[1] + d[1] * a + n[1] * b];
    shape(ctx, [at(-700, -110 * s), at(20, -75 * s), at(20, 75 * s), at(-700, 130 * s)], SLEEVE, { seed: 301 });
    shape(ctx, [at(0, -78 * s), at(30, -70 * s), at(30, 70 * s), at(0, 78 * s)], SLEEVE_D, { seed: 302, lw: 3 });
    shape(ctx, [at(25, -58 * s), at(l - 95 * s, -52 * s), at(l - 80 * s, 30 * s), at(l - 120 * s, 62 * s), at(25, 58 * s)], SKIN, { seed: 303 });
    shape(ctx, [at(l - 110 * s, -46 * s), at(l, -16 * s), at(l + 4 * s, 2 * s), at(l - 100 * s, 4 * s)], SKIN, { seed: 304, lw: 3.5 });
    ln(ctx, at(l - 150 * s, 10 * s), at(l - 110 * s, 40 * s), 305, 3);
  }
  // phone in your left hand. mode: 'lock' | 'call'
  function phone(ctx, t, cx, cy, s, rot, mode) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
    shape(ctx, [[-240, 360], [-120, 380], [-40, 1500], [-700, 1500]], SLEEVE, { seed: 401 });            // the sleeve
    shape(ctx, [[-200, -400], [200, -400], [200, 400], [-200, 400]], '#141414', { seed: 402, lw: 5 });
    ctx.fillStyle = mode === 'call' ? '#18202e' : '#2b4f77'; ctx.fillRect(-182, -382, 364, 764);
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(-55, -372, 110, 26, 13); ctx.fill();
    txt(ctx, '16:07', -160, -330, { size: 28, fam: 'Inter', weight: 800, color: '#FFFFFF' });
    const red = mode === 'call' && t >= ev.netz;
    txt(ctx, 'KEIN NETZ', 160, -330, { size: red ? 30 : 24, fam: 'Inter', weight: 800, color: red ? '#FF4B3A' : '#9aa3b2', align: 'right' });
    if (red) { const k = pop(t, ev.netz, 0.2); ctx.save(); ctx.globalAlpha = k; shape(ctx, ell(88, -340, 112, 34, 18), null, { seed: 403, lw: 6, ink: '#FF4B3A' }); ctx.restore(); }
    if (mode === 'lock') {
      txt(ctx, '16:04', 0, -170, { size: 92, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.roundRect(-160, -60, 320, 110, 22); ctx.fill();
      txt(ctx, 'Oma Hilde', -138, -16, { size: 26, fam: 'Inter', weight: 800, color: '#111' });
      txt(ctx, 'Kuchen wird kalt!', -138, 22, { size: 22, fam: 'Inter', weight: 700, color: '#333' });
    } else {
      const talking = t >= L.l06_oma.at - 0.4;
      shape(ctx, ell(0, -150, 86, 86, 20), '#F28AB0', { seed: 404, lw: 4 });
      shape(ctx, ell(0, -140, 44, 50, 16), '#efc9a8', { seed: 405, lw: 3 });
      shape(ctx, ell(0, -198, 26, 20, 12), '#cfccc5', { seed: 406, lw: 3 });
      txt(ctx, 'Oma Hilde', 0, 0, { size: 46, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
      const secs = Math.max(0, Math.floor(t - (L.l06_oma.at - 0.4)));
      txt(ctx, talking ? `Anruf · 00:${String(secs).padStart(2, '0')}` : 'ruft an …', 0, 50, { size: 28, fam: 'Inter', weight: 700, color: '#b9c3d6', align: 'center' });
      if (!talking) shape(ctx, ell(100, 250, 52, 52, 18), '#2FBF5A', { seed: 407, lw: 3 });
      shape(ctx, ell(talking ? 0 : -100, 250, 52, 52, 18), '#E0402C', { seed: 408, lw: 3 });
    }
    // your thumb and fingers
    shape(ctx, [[-235, 120], [-180, 90], [-150, 300], [-200, 390], [-250, 380]], SKIN, { seed: 409 });
    shape(ctx, [[195, 60], [235, 70], [238, 130], [198, 128]], SKIN, { seed: 410, lw: 3 });
    shape(ctx, [[195, 150], [235, 160], [236, 215], [198, 214]], SKIN, { seed: 411, lw: 3 });
    ctx.restore();
  }

  // ---------- SHOT 1-4: the lift and what is outside it (one continuous look) ----------
  const PRESS1 = ev.press;
  function liftWorld(ctx, t) {
    const lit = lightOf(t), open = doorOpen(t);
    liftInterior(ctx, t, lit);
    // behind the doors
    if (open > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(DF.x0, DF.y0, DF.x1 - DF.x0, DF.y1 - DF.y0); ctx.clip();
      corridor(ctx, t);
      const fo = farDoor(ctx, t);
      if (t >= ev.reveal && t < ev.reveal + 0.5) { ctx.fillStyle = `rgba(255,214,140,${0.75 * (1 - after(t, ev.reveal, 0.5))})`; ctx.fillRect(DF.x0, DF.y0, DF.x1 - DF.x0, DF.y1 - DF.y0); }
      if (t >= ev.reveal) {
        const w = ease.inOutCubic(after(t, ev.reveal + 0.1, L.l08_oma.done - ev.reveal));
        oma(ctx, t, lerp(540, 450, w), lerp(980, 1200, w), lerp(0.24, 0.62, w), { mouth: mouthOf('oma2', t), walk: w < 1 });
        dim(ctx, 0.1 * (1 - fo));
      }
      const side = ease.inOutCubic(after(t, ev.reveal + 0.05, 0.55));
      const nod = spring(t, ev.catchB2 + 0.05, 16, 1.2, 4) + (t > ev.catchB2 ? 0 : 0);
      bodo(ctx, t, 540 + 300 * side, 960 - Math.sin(t * 1.3) * 4, 1.05, { mouth: mouthOf('bodo', t), nod: Math.max(0, nod), tilt: -0.06 * side + Math.sin(t * 0.9) * 0.02 });
      ctx.restore();
    }
    doors(ctx, t);
    keyHand(ctx, t);
    // your right hand: hammering the 7, then it drops out of view when the doors open
    const p = pulseAt(t, PRESS1, 0.08, 0.18), away = ease.inCubic(after(t, ev.doors - 0.3, 0.4));
    if (away < 1) {
      const tip = [lerp(905, 963, p), lerp(1160, 920, p) + away * 900], wrist = [lerp(985, 1035, p), lerp(1420, 1140, p) + away * 900];
      pointHand(ctx, tip, wrist, 1);
    }
    // the phone in your left hand: low in the lift, held up for the call, then dropped again
    const up = ease.outBack(after(t, ev.ring, 0.14), 1.4) * (1 - ease.outCubic(after(t, ev.reveal, 0.2)));
    const buzz = t > ev.ring && t < L.l06_oma.at - 0.4 ? Math.sin(t * 95) * 7 : 0;
    const mode = t >= ev.ring && t < ev.reveal + 0.2 ? 'call' : 'lock';
    const low = t > ev.reveal ? 200 : 0;
    phone(ctx, t, lerp(230, 540, up) + buzz, lerp(1560 + low, 1050, up), lerp(0.55, 1.0, up), lerp(-0.14, 0, up), mode);
    dim(ctx, 1 - lit);
  }

  // ---------- SHOT 5: the panel. TÜR SCHLIESST IN 5…1, the 7 does nothing, the lights go out ----------
  const TICK0 = ev.countdown + 0.3, TICK = (ev.dark - TICK0) / 5;
  function panelShot(ctx, t) {
    const dark = t >= ev.dark;
    ctx.fillStyle = '#97948a'; ctx.fillRect(-600, -600, W + 1200, H + 1200);
    ln(ctx, [-200, 1500], [1300, 1380], 501, 7);                                                      // handrail
    // the door creeping shut from the left
    const close = after(t, ev.countdown, ev.dark - ev.countdown);
    shape(ctx, rect(-500, -300, 380 + 260 * close, 2600), '#bdb9ad', { seed: 502, lw: 6 });
    shape(ctx, rect(300, 400, 520, 1320), '#c9c4b6', { seed: 503, lw: 5 });
    for (const [x, y] of [[330, 430], [790, 430], [330, 1690], [790, 1690]]) shape(ctx, ell(x, y, 9, 9, 10), '#8f8a7e', { seed: 504 + x + y, lw: 2 });
    // LCD
    shape(ctx, rect(360, 470, 400, 220), '#141412', { seed: 505, lw: 4 });
    const blinkOn = Math.floor(t * 3) % 2 === 0;
    const k = Math.floor((t - TICK0) / TICK), digit = clamp(5 - k, 1, 5);
    if (!dark) {
      if (blinkOn) txt(ctx, '▼ −1', 740, 515, { size: 32, fam: 'Bungee', weight: 400, color: '#FF3B2A', align: 'right' });
      txt(ctx, 'TÜR SCHLIESST IN', 560, 566, { size: 32, fam: 'Inter', weight: 800, color: '#F2A33A', align: 'center' });
      if (t >= TICK0) { const ps = 1 + 0.25 * Math.max(0, 1 - ((t - TICK0) % TICK) / 0.15); ctx.save(); ctx.translate(560, 672); ctx.scale(ps, ps); txt(ctx, String(digit), 0, 0, { size: 110, fam: 'Bungee', weight: 400, color: '#FF3B2A', align: 'center' }); ctx.restore(); }
    }
    // buttons: 2 x 7, no 0
    LABELS.forEach((l, i) => {
      const col = i % 2, row = Math.floor(i / 2), x = 460 + col * 200, y = 790 + row * 118;
      shape(ctx, ell(x, y, 44, 44, 16), '#efece2', { seed: 520 + i, lw: 4, j: 2 });
      txt(ctx, l, x, y + 15, { size: 42, fam: 'Inter', weight: 800, color: INK, align: 'center' });
    });
    // door buttons
    shape(ctx, ell(460, 1610, 44, 44, 16), '#efece2', { seed: 540, lw: 4 }); txt(ctx, '◀▶', 460, 1622, { size: 34, fam: 'Inter', weight: 800, color: INK, align: 'center' });
    shape(ctx, ell(660, 1610, 44, 44, 16), '#efece2', { seed: 541, lw: 4 }); txt(ctx, '▶◀', 660, 1622, { size: 34, fam: 'Inter', weight: 800, color: INK, align: 'center' });
    // your hand on the 7
    const p = pulseAt(t, ev.press2, 0.08, 0.2), come = ease.outCubic(after(t, ev.press2[0] - 0.5, 0.4));
    if (come > 0) pointHand(ctx, [lerp(700, 662, p), lerp(1500 - 400 * come, 912, p * come)], [lerp(860, 840, p), lerp(1900 - 400 * come, 1240, p * come)], 1.25);
    if (dark) {
      dim(ctx, 0.94);
      ctx.save(); ctx.shadowColor = '#FF3B2A'; ctx.shadowBlur = 30;
      if (blinkOn) txt(ctx, '▼ −1', 740, 515, { size: 32, fam: 'Bungee', weight: 400, color: '#FF3B2A', align: 'right' });
      ctx.restore();
    } else dim(ctx, 1 - lightOf(t));
  }

  // ---------- the fisheye: world → offscreen → barrel remap into the frame ----------
  let SRC = null, SX = null, MAP = null, IMG = null, MW = 0, MH = 0;
  function lens(ctx, t, drawWorld) {
    const cv = ctx.canvas, w = cv.width, h = cv.height;
    if (!SRC || MW !== w || MH !== h) {
      SRC = document.createElement('canvas'); SRC.width = w; SRC.height = h; SX = SRC.getContext('2d', { willReadFrequently: true });
      MW = w; MH = h; MAP = new Int32Array(w * h); IMG = ctx.createImageData(w, h);
      const cx = w / 2, cy = h / 2, R = Math.hypot(w / 2, h / 2), a = 0.8, k = 0.2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x - cx) / R, dy = (y - cy) / R, f = a + k * (dx * dx + dy * dy);
        const sx = Math.round(cx + dx * R * f), sy = Math.round(cy + dy * R * f);
        MAP[y * w + x] = sx >= 0 && sy >= 0 && sx < w && sy < h ? sy * w + sx : -1;
      }
    }
    SX.setTransform(G.scale, 0, 0, G.scale, 0, 0); SX.globalAlpha = 1; SX.fillStyle = '#000'; SX.fillRect(0, 0, W, H);
    drawWorld(SX, t);
    const src = new Uint32Array(SX.getImageData(0, 0, w, h).data.buffer), out = new Uint32Array(IMG.data.buffer);
    for (let i = 0; i < out.length; i++) { const j = MAP[i]; out[i] = j < 0 ? 0xff000000 : src[j]; }
    ctx.putImageData(IMG, 0, 0);
  }

  // ---------- cameras ----------
  const punch = (t0, amt = 0.08) => (s) => ({ zoom: 1 + amt * Math.max(0, spring(s.t, t0, 1, 1.3, 5)) });
  function liftCam(s) {
    const t = s.t;
    const hall = ease.inOutCubic(after(t, ev.doors + 0.2, ev.ring - ev.doors));          // slow push toward Bodo
    const keyZ = ease.outCubic(after(t, ev.key - 0.2, 0.3)) * (1 - ease.inOutCubic(after(t, ev.ring - 0.3, 0.3)));
    const netz = ease.outCubic(after(t, ev.netz - 0.12, 0.3)) * (1 - ease.outCubic(after(t, ev.reveal, 0.25)));
    const rev = ease.inOutCubic(after(t, ev.reveal, ev.countdown - ev.reveal));
    const leave = t >= ev.reveal ? 1 : 0;
    return {
      zoom: (1 + 0.12 * hall * (1 - leave) + 0.12 * keyZ + 0.32 * netz + leave * (0.1 + 0.18 * rev)) * (1 + 0.05 * Math.max(0, spring(t, ev.catchB1, 1, 1.3, 5))),
      y: 90 * keyZ - 300 * netz + leave * (-40 * rev),
      x: 0,
    };
  }
  const film = Shots.film([
    { at: 0, draw: liftWorld, cam: Shots.combine(liftCam, Shots.shake(34, ev.jolt, 5), Shots.shake(5, ev.reveal, 4), Shots.handheld(5)) },
    { at: ev.countdown, draw: panelShot, in: 'cut', cam: Shots.combine(Shots.push(1.0, 1.08), Shots.shake(18, ev.countdown, 6), (s) => ({ zoom: 1 + 0.03 * pulseAt(s.t, ev.press2, 0.05, 0.15) }), Shots.shake(22, ev.dark, 6), Shots.handheld(5)) },
  ]);

  // ---------- overlays (not bent by the lens) ----------
  function badge(ctx) {
    ctx.fillStyle = 'rgba(20,20,20,0.82)'; ctx.beginPath(); ctx.roundRect(80, 236, 140, 46, 23); ctx.fill();
    txt(ctx, 'TEIL 1', 150, 268, { size: 24, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
  }
  function titleCard(ctx, t) {
    if (t > 2.95) return;
    const k = pop(t, 0, 0.3), out = after(t, 2.75, 0.2);
    ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(540, 360); ctx.scale(k, k);
    txt(ctx, 'POV: Du drückst 7.', 0, 0, { size: 66, fam: 'Bungee', weight: 400, color: '#FFFFFF', align: 'center', stroke: '#111', strokeW: 12 });
    ctx.restore();
  }
  function notif(ctx, t) {
    const t0 = 3.0, t1 = 6.1; if (t < t0 || t > t1 + 0.3) return;
    const y = 300 - 220 * (1 - ease.outCubic(after(t, t0, 0.3))) - 260 * ease.inCubic(after(t, t1, 0.3));
    ctx.fillStyle = 'rgba(245,245,245,0.95)'; ctx.beginPath(); ctx.roundRect(110, y, 860, 140, 26); ctx.fill();
    ctx.fillStyle = '#F28AB0'; ctx.beginPath(); ctx.arc(170, y + 70, 34, 0, 7); ctx.fill();
    txt(ctx, 'H', 170, y + 82, { size: 32, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
    txt(ctx, 'Oma Hilde', 226, y + 58, { size: 30, fam: 'Inter', weight: 800, color: '#111' });
    txt(ctx, 'jetzt', 930, y + 58, { size: 22, fam: 'Inter', weight: 700, color: '#777', align: 'right' });
    txt(ctx, 'Wo bleibst du? Kuchen wird kalt!', 226, y + 102, { size: 30, fam: 'Inter', weight: 700, color: '#333' });
  }
  function banner(ctx, t) {
    const t0 = L.l08_oma.done - 0.2, t1 = ev.countdown + 1.6; if (t < t0 || t > t1) return;
    const k = pop(t, t0, 0.25), out = after(t, t1 - 0.2, 0.2);
    ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(540, 360); ctx.scale(k, k); ctx.rotate(-0.03);
    ctx.fillStyle = '#FFD23F'; ctx.beginPath(); ctx.roundRect(-380, -52, 760, 92, 14); ctx.fill();
    txt(ctx, 'GLEICH ENTSCHEIDEST DU ↓', 0, 14, { size: 42, fam: 'Bungee', weight: 400, color: '#111', align: 'center' });
    ctx.restore();
  }
  function pollCard(ctx, t) {
    ctx.fillStyle = '#0c0b0b'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(540, 120, 40, 540, 300, 1300); g.addColorStop(0, 'rgba(200,40,30,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // the closed doors, faint, in red light
    ctx.save(); ctx.globalAlpha = 0.25; shape(ctx, rect(300, 520, 240, 1100), '#5a2420', { seed: 601, lw: 4 }); shape(ctx, rect(540, 520, 240, 1100), '#5a2420', { seed: 602, lw: 4 }); ctx.restore();
    badge(ctx);
    const kt = pop(t, ev.poll, 0.3);
    ctx.save(); ctx.translate(540, 440); ctx.scale(kt, kt);
    txt(ctx, 'WAS MACHST DU?', 0, 0, { size: 88, fam: 'Bungee', weight: 400, color: '#FFFFFF', align: 'center', stroke: '#000', strokeW: 10 });
    ctx.restore();
    const beats = [0, 1, 2, 3].map((k) => ev.poll + 0.4 + k * 0.85);
    const hb = 1 + 0.035 * pulseAt(t, beats, 0.03, 0.25);
    const card = (y, t0, col, letter, big, small) => {
      const k = pop(t, t0, 0.3) * hb;
      ctx.save(); ctx.translate(540, y); ctx.scale(k, k);
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-420, -120, 840, 240, 28); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(-320, 0, 62, 0, 7); ctx.fill();
      txt(ctx, letter, -320, 30, { size: 76, fam: 'Bungee', weight: 400, color: col, align: 'center' });
      txt(ctx, big, -220, 10, { size: 70, fam: 'Bungee', weight: 400, color: '#FFFFFF', stroke: '#000', strokeW: 8 });
      txt(ctx, small, -218, 66, { size: 30, fam: 'Inter', weight: 800, color: '#FFFFFF' });
      ctx.restore();
    };
    card(700, ev.poll + 0.2, '#2F7DE1', 'A', 'AUSSTEIGEN', 'zu Bodo und … Oma?');
    card(990, ev.poll + 0.4, '#E0402C', 'B', 'TÜR ZU', 'weiter runter. Etage −1.');
    const kc = pop(t, ev.poll + 0.7, 0.3);
    ctx.save(); ctx.globalAlpha = kc;
    txt(ctx, 'Schreib A oder B in die Kommentare', 540, 1210, { size: 40, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
    txt(ctx, '… bevor sie zugeht.', 540, 1262, { size: 34, fam: 'Inter', weight: 700, color: '#FF8A7A', align: 'center' });
    ctx.restore();
    const kp = pop(t, ev.poll + 1.0, 0.3);
    ctx.save(); ctx.translate(540, 1390); ctx.scale(kp, kp);
    ctx.fillStyle = '#FFD23F'; ctx.beginPath(); ctx.roundRect(-400, -46, 800, 92, 46); ctx.fill();
    txt(ctx, 'TEIL 2: WELCHE OMA IST ECHT?', 0, 15, { size: 38, fam: 'Bungee', weight: 400, color: '#111', align: 'center' });
    ctx.restore();
  }
  const COL = { ich: '#FFFFFF', aufzug: '#9FD3F0', bodo: '#F2C230', oma: '#F28AB0', oma2: '#F28AB0' };
  function captions(ctx, t) {
    if (t >= ev.poll) return;
    const cue = SUBS.find((s) => t >= s.t && t < s.end + 0.15);
    if (!cue) return;
    const c = COL[cue.who] || '#FFFFFF';
    Subs.draw(ctx, t, SUBS, { style: 'pop', y: SAFE.y + SAFE.h - 60, color: c, highlight: c, size: cue.who === 'aufzug' && t >= ev.dark ? 56 : undefined });
  }

  Studio.film({
    post: { vignette: 0.5, grain: 0.07, paper: 0 },
    fadeOut: 0.3,
    async init() {
      VO = await Studio.loadJSON('out/voice.json');
      SUBS = Subs.fromVoice(VO, { maxWords: 4, hold: 0.25 });
    },
    draw(ctx, t) {
      BF = Math.floor(t * 6);
      if (t < ev.poll) {
        lens(ctx, t, film);
        ctx.setTransform(G.scale, 0, 0, G.scale, 0, 0);
        badge(ctx); titleCard(ctx, t); notif(ctx, t); banner(ctx, t);
        captions(ctx, t);
      } else pollCard(ctx, t);
    },
  });
})();
