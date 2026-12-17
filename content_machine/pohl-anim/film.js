// THE FILM: "Liegt bei mir." – every frame a pure function of t, every beat read from score.js.
// Lip-sync and captions come from out/voice.json, which song.js builds from the real ElevenLabs takes.
(function () {
  const U = globalThis.U, G = globalThis.G, Ch = globalThis.Ch, Subs = globalThis.Subs, Shots = globalThis.Shots, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const { ev, L } = S;
  const W = G.W, H = G.H, SAFE = G.SAFE;
  let VO = null, SUBS = [];

  // ---------- the cast ----------
  const POHL = { outfit: 'suit', robe: '#7B4FA6', shirt: '#2FA36B', bottoms: 'pants', pants: '#8A7A62', skin: '#F0C7A0', hairStyle: 'bald', hair: '#B9B3A8', facialHair: 'mustache', glasses: 'round', glassesColor: '#8A5A1E', build: 'broad', shoes: '#FF7A1A' };
  const POHL_HOODIE = { ...POHL, outfit: 'hoodie', shirt: '#2FA36B', print: '' };
  const MIRA = { outfit: 'shirt', shirt: '#1F7A7A', bottoms: 'pants', pants: '#24414A', skin: '#C98A62', hairStyle: 'ponytail', hair: '#2B211E', headwear: 'cap', headwearColor: '#FF8A1F', shoes: '#F4F1EA', build: 'slim' };
  const YOU_SKIN = '#EDC09A';
  globalThis.CAST = { pohl: POHL, pohlHoodie: POHL_HOODIE, mira: MIRA };

  // ---------- motion helpers ----------
  // decaying spring: 0 at rest, amplitude a right after t0
  const spring = (t, t0, a = 1, f = 2.4, d = 6) => { const u = t - t0; return u < 0 ? 0 : a * Math.exp(-d * u) * Math.cos(f * Math.PI * 2 * u); };
  // squash on landing: returns [sx, sy]
  const squash = (t, t0, k = 0.22) => { const v = spring(t, t0, k, 2.2, 7); return [1 + v, 1 - v]; };
  const breathe = (t, ph = 0) => 1 + 0.012 * Math.sin(t * 2.3 + ph);
  const blinkAt = (t, seed) => { const p = 2.6 + (seed % 7) * 0.31, u = (t + seed * 0.37) % p; return u < 0.12 ? 1 : 0; };
  const mouthOf = (who, t) => { const mo = Subs.mouth(VO, t, who); return mo.talking ? mo : null; };
  const talking = (who, t) => !!mouthOf(who, t);
  const inLine = (id, t) => t >= L[id].at - 0.05 && t <= L[id].done + 0.1;
  const after = (t, t0, dur) => clamp((t - t0) / dur);
  const pop = (t, t0, dur = 0.28, s = 2.4) => ease.outBack(after(t, t0, dur), s);

  // Pohl's signature: one hand on the hip, the other points at his door. snapped in with an overshoot
  function signature(t, t0, side = 1) {
    const k = pop(t, t0, 0.22, 3);
    const wig = spring(t, t0 + 0.22, 10, 3, 5);
    return { handL: [lerp(-40, -78, k), lerp(-150, -170, k)], handR: [lerp(40, 190 * side, k), lerp(-170, -360 + wig, k)] };
  }
  const isSig = (t, t0) => t >= t0 - 0.02;

  // ---------- props ----------
  const BOXC = ['#C99A62', '#D7AE74', '#B8854F', '#E0BB82'];
  function parcel(ctx, x, y, w, h, rot, c, seed, { sx = 1, sy = 1 } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy);
    const col = BOXC[Math.floor(c * 4) % 4];
    G.rrect(ctx, -w / 2, -h, w, h, 6, { fill: col, lw: 4, seed, hatch: { color: 'rgba(90,50,20,0.13)', gap: 11 } });
    G.rrect(ctx, -w * 0.09, -h, w * 0.18, h, 2, { fill: 'rgba(240,228,200,0.85)', lw: 0, seed: seed + 1 });   // tape
    G.rrect(ctx, w * 0.16, -h * 0.62, w * 0.24, h * 0.28, 2, { fill: '#F6F2E8', lw: 2.5, seed: seed + 2 });     // label
    ctx.restore();
  }
  // a row house with the door "14"
  function door14(ctx, x, y, open = 0, seed = 10) {
    G.rrect(ctx, x - 150, y - 430, 300, 430, 8, { fill: '#3B3550', lw: 6, seed });                     // frame shadow
    if (open > 0) { // inside: the dark hall
      G.rrect(ctx, x - 130, y - 410, 260, 410, 4, { fill: '#2A2236', lw: 4, seed: seed + 1 });
    }
    ctx.save(); ctx.translate(x - 130, y - 410); ctx.scale(1 - open * 0.82, 1);
    G.rrect(ctx, 0, 0, 260, 410, 6, { fill: '#2E6E8E', lw: 6, seed: seed + 2 });
    G.rrect(ctx, 30, 30, 200, 150, 6, { fill: '#286080', lw: 4, seed: seed + 3 });
    G.rrect(ctx, 30, 210, 200, 170, 6, { fill: '#286080', lw: 4, seed: seed + 4 });
    G.ellipse(ctx, 225, 220, 12, 12, { fill: '#E2B84A', lw: 3, seed: seed + 5 });
    ctx.restore();
    G.rrect(ctx, x - 52, y - 520, 104, 70, 10, { fill: '#E2B84A', lw: 4, seed: seed + 6 });             // brass plate
    G.text(ctx, '14', x, y - 468, { size: 54, align: 'center', fam: 'Bungee', weight: 400, color: '#3B2A10' });
    G.rrect(ctx, x - 170, y - 6, 340, 30, 6, { fill: '#8E6444', lw: 4, seed: seed + 7 });                // the doorstep
    G.rrect(ctx, x - 110, y - 2, 220, 18, 4, { fill: '#C9A063', lw: 3, seed: seed + 8 });                // doormat
  }
  function houseFront(ctx, x, y, w, h, col, seed) {
    G.rrect(ctx, x, y, w, h, 4, { fill: col, lw: 5, seed, hatch: { color: 'rgba(80,40,20,0.10)', gap: 12 } });
    G.poly(ctx, [[x - 30, y + 6], [x + w / 2, y - 240], [x + w + 30, y + 6]], { fill: '#B4553E', lw: 5, seed: seed + 1, step: 40 });
    for (let k = 0; k < 2; k++) {
      const wx = x + 60 + k * (w - 260);
      G.rrect(ctx, wx, y + 90, 140, 170, 6, { fill: '#9CC6DA', lw: 5, seed: seed + 3 + k });
      G.line(ctx, [[wx + 70, y + 94], [wx + 70, y + 256]], { lw: 4, seed: seed + 6 + k });
      G.rrect(ctx, wx - 10, y + 258, 160, 18, 4, { fill: '#F2EEE4', lw: 3, seed: seed + 8 + k });
      ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(wx + 14, y + 104, 22, 140); ctx.restore();
    }
  }
  function hedge(ctx, x, y, w, seed) {
    for (let i = 0; i < Math.ceil(w / 90); i++) G.ellipse(ctx, x + 45 + i * 90, y + Math.sin(i * 1.7) * 8, 70, 62, { fill: i % 2 ? '#4E9A4A' : '#5DAE55', lw: 4.5, seed: seed + i });
    G.rrect(ctx, x, y, w, 90, 10, { fill: '#4E9A4A', lw: 4.5, seed: seed + 50 });
  }
  function sky(ctx, top = '#8FCBEA', bot = '#D9F0F7') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(-600, -600, W + 1200, H + 1200);
  }
  function cloud(ctx, x, y, s, seed) { for (const [dx, dy, r] of [[0, 0, 60], [60, -20, 70], [125, 5, 55]]) G.ellipse(ctx, x + dx * s, y + dy * s, r * s, r * 0.8 * s, { fill: '#FFFFFF', lw: 3.5, seed: seed + dx }); }
  // the whole street at Pohl's: house, door 14, hedge, pavement. dx = parallax shift
  function pohlStreet(ctx, t, { open = 0, dx = 0 } = {}) {
    sky(ctx);
    cloud(ctx, 120 + t * 6 + dx * 0.2, 330, 1, 900); cloud(ctx, 720 + t * 4 + dx * 0.2, 250, 0.8, 910);
    houseFront(ctx, -80 + dx * 0.6, 640, 1240, 860, '#F1D9A8', 100);
    door14(ctx, 540 + dx * 0.6, 1500, open, 200);
    hedge(ctx, -60 + dx, 1380, 400, 300); hedge(ctx, 760 + dx, 1390, 420, 340);
    G.rrect(ctx, -400, 1500, W + 800, 520, 0, { fill: '#C8C2B4', lw: 5, seed: 400, hatch: { color: 'rgba(60,50,40,0.09)', gap: 16 } });
    for (let i = -2; i < 8; i++) G.line(ctx, [[i * 220 + dx, 1500], [i * 220 - 120 + dx, 2000]], { color: 'rgba(60,50,40,0.25)', lw: 3, seed: 410 + i });
  }
  // the parcel mountain beside the door, box i lands at boxes[i].t
  function mountain(ctx, t, x0, y0, s = 1, all = false) {
    ctx.save(); ctx.translate(x0, y0); ctx.scale(s, s);
    S.boxes.forEach((b, i) => {
      const land = b.t + 0.12; if (!all && t < b.t) return;
      const fall = all ? 1 : clamp((t - b.t) / 0.12);
      const yy = -b.row * 78 - lerp(900, 0, ease.inQuad(fall));
      const [sx, sy] = all ? [1, 1] : squash(t, land, 0.25);
      parcel(ctx, b.x, yy, b.w, b.h, b.rot * (all ? 1 : fall), b.c, 1000 + i * 7, { sx, sy });
    });
    ctx.restore();
  }

  // ---------- your hand (POV) ----------
  function yourHand(ctx, x, y, rot, t, { phone = true, notifK = 1 } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    G.limb(ctx, [[260, 900], [120, 420], [30, 120]], { color: '#8A93A6', lw: 150 });               // sleeve (grey tee)
    G.ellipse(ctx, 10, 330, 200, 150, { fill: YOU_SKIN, lw: 6, seed: 60 });   // palm, behind the phone
    if (phone) {
      G.rrect(ctx, -230, -470, 460, 860, 54, { fill: '#1E1E26', lw: 7, seed: 50 });
      G.rrect(ctx, -205, -440, 410, 800, 40, { fill: '#F4F6FA', lw: 3, seed: 51 });
      G.rrect(ctx, -60, -430, 120, 26, 13, { fill: '#1E1E26', lw: 0, seed: 52 });
      G.text(ctx, '09:41', 0, -360, { size: 46, align: 'center', fam: 'Bungee', weight: 400, color: '#2A2A38' });
      // the delivery notification card, slides in with an overshoot
      const k = notifK;
      ctx.save(); ctx.translate(0, lerp(-260, 0, k)); ctx.globalAlpha = clamp(k * 2);
      G.rrect(ctx, -185, -300, 370, 330, 26, { fill: '#FFFFFF', lw: 4, seed: 53 });
      parcel(ctx, -120, -170, 80, 64, -0.06, 0.4, 54);
      G.text(ctx, 'ZUGESTELLT', 40, -228, { size: 34, align: 'center', fam: 'Bungee', weight: 400, color: '#2FA36B' });
      G.text(ctx, 'Abgegeben bei:', 40, -175, { size: 30, align: 'center', color: '#55556A', weight: 700 });
      const pk = t >= ev.pohlName ? 1 + spring(t, ev.pohlName, 0.35, 2.5, 6) : 1;
      ctx.save(); ctx.translate(0, -70); ctx.scale(pk, pk); ctx.rotate(-0.05 * (pk - 1) * 4);
      G.text(ctx, 'POHL', 0, 0, { size: 96, align: 'center', fam: 'Bungee', weight: 400, color: t >= ev.pohlName ? '#E0503E' : '#2A2A38', stroke: '#FFFFFF', strokeW: 6 });
      ctx.restore();
      ctx.restore();
    }
    // the fingers wrapping the left edge and the thumb on the right edge
    for (let f = 0; f < 3; f++) G.rrect(ctx, -262, 200 + f * 62, 70, 52, 26, { fill: YOU_SKIN, lw: 5, seed: 61 + f });
    G.rrect(ctx, 196, 180, 70, 120, 34, { fill: YOU_SKIN, lw: 5, seed: 65 });
    ctx.restore();
  }

  // ---------- Pohl, with all the life layered on top of Ch.person ----------
  function pohl(ctx, t, o) {
    const style = t >= ev.hoodie ? POHL_HOODIE : POHL;
    const mo = mouthOf('pohl', t);
    const talk = !!mo;
    const bob = talk ? Math.sin(t * 13) * 0.025 : 0;
    Ch.person(ctx, {
      pose: 'stand', style, seed: 950, look: 0.15, blink: blinkAt(t, 3), eyes: 'normal', brows: 'neutral',
      mouth: mo || 'smirk', headRot: bob + (o.headRot || 0), sy: breathe(t) * (o.sy || 1), ...o,
      ...(o.mouth && !mo ? { mouth: o.mouth } : {}),
    });
  }
  function mira(ctx, t, o) {
    const mo = mouthOf('mira', t);
    Ch.person(ctx, { pose: 'stand', style: MIRA, seed: 1300, look: -0.2, blink: blinkAt(t, 5), mouth: mo || 'grin', brows: 'neutral', sy: breathe(t, 1) * (o.sy || 1), headRot: mo ? Math.sin(t * 11) * 0.03 : 0, ...o, ...(o.mouth && !mo ? { mouth: o.mouth } : {}) });
  }

  // a big catchphrase stamp
  function stamp(ctx, t, t0, txt, x, y, { size = 132, color = '#FFD23F', rot = -0.08 } = {}) {
    if (t < t0) return;
    const k = pop(t, t0, 0.2, 3.2);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot + spring(t, t0, 0.05, 2, 5)); ctx.scale(k, k);
    G.text(ctx, txt, 0, 0, { size, align: 'center', fam: 'Bungee', weight: 400, color, stroke: '#2A2320', strokeW: 16 });
    ctx.restore();
  }
  // speed lines for the crash zoom
  function speedLines(ctx, cx, cy, a, n = 40, seed = 1) {
    ctx.save(); ctx.globalAlpha = a;
    for (let i = 0; i < n; i++) { const an = (i / n) * Math.PI * 2 + G.rnd(i, seed) * 0.1, r0 = 380 + G.rnd(i, seed + 1) * 200; G.line(ctx, [[cx + Math.cos(an) * r0, cy + Math.sin(an) * r0], [cx + Math.cos(an) * 1500, cy + Math.sin(an) * 1500]], { color: '#2A2320', lw: 4 + G.rnd(i, seed + 2) * 6, seed: seed + i }); }
    ctx.restore();
  }

  // ================= SHOTS =================
  // 1. HOOK: your hand, your phone, door 14 across the street
  function hookShot(ctx, t) {
    pohlStreet(ctx, t, { dx: 0 });
    ctx.save(); ctx.fillStyle = 'rgba(30,30,50,0.10)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const k = ease.outBack(after(t, ev.notif, 0.4), 1.8);
    const shake = t >= ev.pohlName ? spring(t, ev.pohlName, 14, 4, 6) : 0;
    yourHand(ctx, 540 + shake, 1080 + lerp(500, 0, ease.outCubic(after(t, 0, 0.35))) + Math.sin(t * 1.7) * 8, -0.06 + Math.sin(t * 1.3) * 0.01, t, { notifK: k });
    // the title, top of the safe area
    G.decor(() => {
      const tk = ease.outBack(after(t, 0.15, 0.35), 2);
      ctx.save(); ctx.translate(540, SAFE.y + 70); ctx.scale(tk, tk);
      G.rrect(ctx, -430, -60, 860, 150, 22, { fill: '#FFFFFF', lw: 5, seed: 70 });
      G.text(ctx, 'POV: Dein Paket liegt beim', 0, -2, { size: 50, align: 'center', weight: 800, color: '#2A2320' });
      G.text(ctx, 'Nachbarn – den keiner kennt', 0, 58, { size: 50, align: 'center', weight: 800, color: '#2A2320' });
      ctx.restore();
    });
  }
  // 2. REVEAL: Pohl springs up from behind the hedge, right next to you
  function revealShot(ctx, t) {
    sky(ctx);
    cloud(ctx, 160, 300, 1.1, 900);
    houseFront(ctx, -260, 520, 1500, 1000, '#F1D9A8', 100);
    const air = after(t, ev.pop, 0.3);
    const land = ev.pop + 0.3;
    const y = t < land ? 2080 - Math.sin(Math.PI * air) * 260 + (1 - air) * 600 : 2080;
    const [sx, sy] = t < land ? [0.88, 1.16] : squash(t, land, 0.2);
    const sig = isSig(t, ev.catch1) ? signature(t, ev.catch1) : { handL: [-60, -120], handR: [70, -130] };
    if (t >= ev.catch1) G.rays(ctx, 540, 1000, { n: 26, r0: 150, r1: 1500, color: 'rgba(255,210,63,0.55)', lw: 22, spin: (t - ev.catch1) * 0.4 });
    pohl(ctx, t, { x: 560, y, s: 2.35, sx, sy, ...sig, look: 0.3, mouth: t < land ? 'o' : 'smirk', brows: t >= ev.catch1 ? 'up' : 'neutral' });
    hedge(ctx, -80, 1640, 1250, 700);
    G.rrect(ctx, -100, 1730, W + 200, 400, 0, { fill: '#4E9A4A', lw: 0, seed: 720 });
    // leaves flying off the hedge when he pops up
    for (let i = 0; i < 12; i++) { const a = t - ev.pop; if (a < 0 || a > 1.2) continue; const vx = (G.rnd(i, 3) - 0.5) * 900, vy = -500 - G.rnd(i, 4) * 500; G.ellipse(ctx, 540 + vx * a, 1660 + vy * a + 1400 * a * a, 16, 9, { fill: '#5DAE55', lw: 3, seed: 730 + i }); }
    // your phone drops out of frame at the bottom (you lower it)
    const dk = ease.inCubic(after(t, ev.pop - 0.05, 0.3));
    if (dk < 1) yourHand(ctx, 540, 1200 + dk * 1300, -0.06 - dk * 0.3, t, { notifK: 1 });
  }
  // 3. WHO: close on Pohl in his doorway; on ALLES the door swings open and the mountain pours out
  function whoShot(ctx, t) {
    const open = ease.outBack(after(t, ev.alles, 0.22), 1.6);
    pohlStreet(ctx, t, { open: clamp(open) });
    mountain(ctx, t, 230, 1500, 1.05);
    mountain(ctx, t + 0.03, 860, 1500, 0.95);
    const lean = Math.sin(clamp((t - ev.who) / 0.6) * Math.PI) * 0.05;
    const glasses = inLine('l04_pohl', t) && t < ev.alles; // he pushes his glasses up on "Pohl."
    const k = after(t, L.l04_pohl.at, 0.2);
    const hands = glasses ? { handL: [-60, -130], handR: [lerp(70, 40, k), lerp(-130, -470, k)] } : (t >= ev.alles ? { handL: [-150, -360], handR: [150, -360] } : { handL: [-60, -125], handR: [70, -130] });
    const jump = t >= ev.alles ? -Math.max(0, Math.sin(Math.PI * after(t, ev.alles, 0.35))) * 70 : 0;
    pohl(ctx, t, { x: 540, y: 1540 + jump, s: 1.55, rot: lean, ...hands, eyes: t >= ev.alles ? 'happy' : 'normal', brows: t >= ev.alles ? 'up' : 'neutral' });
  }
  // 4. STREET: Mira sprints in, dumps 42 parcels on Pohl; "Klingeln kostet extra."; catchphrase #2
  function streetShot(ctx, t) {
    pohlStreet(ctx, t, { open: 1, dx: 0 });
    mountain(ctx, t, 230, 1500, 1.05, true);
    mountain(ctx, t, 860, 1500, 0.95, true);
    // Pohl, left of centre
    const dumped = S.dumpBoxes.filter((b) => t >= b.t + 0.1).length;
    const loadSq = dumped ? squash(t, S.dumpBoxes[Math.min(dumped, 5) - 1].t + 0.1, 0.12)[1] * (1 - dumped * 0.012) : 1;
    const sig2 = isSig(t, ev.catch2) ? signature(t, ev.catch2, -1) : null;
    const carry = { handL: [-110, -170], handR: [110, -170] };
    const pHands = sig2 || (dumped ? carry : { handL: [-60, -125], handR: [70, -130] });
    pohl(ctx, t, { x: 380, y: 1760, s: 1.3, sy: loadSq, ...pHands, look: 0.5, brows: sig2 ? 'up' : dumped ? 'worried' : 'neutral', eyes: inLine('l06_ich', t) ? 'happy' : 'normal' });
    // the boxes in Pohl's arms (after the dump) – a wobbly stack
    if (dumped) for (let i = 0; i < dumped && !sig2; i++) if (i < 3) parcel(ctx, 380 + Math.sin(t * 6 + i) * 6 * i, 1760 - 1.3 * 150 - i * 56, 120, 56, Math.sin(t * 5 + i) * 0.04 * i, i * 0.27, 1500 + i * 9);
    if (sig2) for (let i = 0; i < 5; i++) parcel(ctx, 230 + (i % 2) * 70, 1770 - Math.floor(i / 2) * 64, 110, 62, (i - 2) * 0.03, i * 0.27, 1500 + i * 9);
    // Mira: runs in from the right, skids to a stop, then talks
    const arrive = ev.mira + 0.55;
    const run = t < arrive;
    const mx = run ? lerp(1400, 760, ease.outCubic(after(t, ev.mira, 0.55))) : 760;
    const [msx, msy] = run ? [1, 1] : squash(t, arrive, 0.18);
    const hold = t < ev.dump; // still holding her stack
    const extraK = t >= ev.extra && t < ev.catch2;
    const mHands = hold ? { handL: [-105, -170], handR: [105, -170] } : extraK ? { handL: [-60, -125], handR: [70 + Math.sin(t * 30) * 8, -400] } : { handL: [-80, -150], handR: [80, -150] };
    const w = run ? Ch.walk(t, { x0: 1400, speed: -1200, t0: ev.mira, stride: 260 }) : null;
    mira(ctx, t, { x: mx, y: 1760, s: 1.25, sx: -msx, sy: msy, rot: run ? 0.12 : spring(t, arrive, 0.08, 1.6, 5), pose: run ? 'walk' : 'stand', walk: w ? Math.abs(w.walk) : 0, ...mHands, eyes: extraK ? 'happy' : 'normal', look: 1, mouth: run ? 'open' : null });
    // Mira's stack (before the dump) and the flying parcels (the dump arc)
    if (hold) for (let i = 0; i < 3; i++) parcel(ctx, mx + Math.sin(t * 9 + i) * 4, 1760 - 1.25 * 150 - i * 54, 115, 52, Math.sin(t * 8 + i) * 0.05, i * 0.27, 1500 + i * 9);
    S.dumpBoxes.forEach((b) => { const k = after(t, b.t, 0.1); if (k <= 0 || k >= 1) return; parcel(ctx, lerp(760, 380, k), lerp(1460, 1460 - b.i * 64, k) - Math.sin(Math.PI * k) * 160, 120, 62, k * 1.5, b.i * 0.27, 1500 + b.i * 9); });
    // ka-ching on "extra."
    if (extraK) { const a = t - ev.extra; for (let i = 0; i < 3; i++) { const k = pop(t, ev.extra + i * 0.08, 0.25); ctx.save(); ctx.translate(760 + 120 + i * 60, 1760 - 1.25 * 420 - i * 70 - a * 60); ctx.scale(k, k); G.text(ctx, '€', 0, 0, { size: 90, align: 'center', fam: 'Bungee', weight: 400, color: '#FFD23F', stroke: '#2A2320', strokeW: 10 }); ctx.restore(); } }
    // your anger: red throb at the edges
    if (inLine('l06_ich', t)) { ctx.save(); ctx.globalAlpha = 0.18 + 0.1 * Math.sin(t * 20); const g = ctx.createRadialGradient(540, 960, 500, 540, 960, 1300); g.addColorStop(0, 'rgba(224,80,62,0)'); g.addColorStop(1, 'rgba(224,80,62,1)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  // 5. HOODIE: freeze, record scratch, crash zoom on the green hoodie
  function hoodieShot(ctx, t) {
    const frozenT = Math.min(t, ev.scratch);
    streetShot(ctx, t < ev.hoodie ? frozenT : frozenT);
    if (t < ev.hoodie) { // the freeze: everything greys
      ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = 'hsl(0,0%,50%)'; ctx.globalAlpha = 0.85; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  }
  function hoodieZoom(ctx, t) {
    pohlStreet(ctx, t, { open: 1 });
    mountain(ctx, t, 230, 1500, 1.05, true); mountain(ctx, t, 860, 1500, 0.95, true);
    // he tugs the cardigan off: the green hoodie (it was there all along, under the jacket)
    pohl(ctx, t, { x: 540, y: 2300, s: 2.6, handL: [-90, -330], handR: [90, -330], eyes: 'normal', brows: 'up', mouth: 'smirk', look: 0 });
    speedLines(ctx, 540, 1350, clamp(1 - (t - ev.hoodie) / 0.6) * 0.8, 44, 5);
  }
  // 6. WHISPER: extreme close-up, he leans into the lens
  function whisperShot(ctx, t) {
    ctx.fillStyle = '#2A2236'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(560, 900, 100, 560, 900, 900); g.addColorStop(0, 'rgba(255,200,120,0.55)'); g.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const lean = ease.inOutCubic(after(t, ev.whisper - 0.2, 1.4));
    pohl(ctx, t, { x: 540, y: 3000 + lean * 260, s: 4.3 + lean * 0.5, handL: [-60, -120], handR: [70, -120], headX: lean * 10, look: 0, brows: 'up', eyes: 'normal' });
    // little "psst" letters drifting off his mouth
    for (let i = 0; i < 3; i++) { const a = t - ev.whisper - 0.3 - i * 0.25; if (a < 0) continue; ctx.save(); ctx.globalAlpha = clamp(1 - a / 1.2); G.text(ctx, 'psst', 820 + a * 90, 1180 - a * 160 - i * 40, { size: 44, align: 'center', weight: 800, color: '#F6F0E2' }); ctx.restore(); }
  }
  // 7. POLL: Pohl with his mountain; the vote; catchphrase #3
  function pollShot(ctx, t) {
    pohlStreet(ctx, t, { open: 1 });
    mountain(ctx, t, 230, 1500, 1.05, true); mountain(ctx, t, 860, 1500, 0.95, true);
    ctx.save(); ctx.fillStyle = 'rgba(20,16,30,0.45)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const sig = isSig(t, ev.catch3) ? signature(t, ev.catch3) : { handL: [-60, -125], handR: [70, -130] };
    const hop = t >= ev.catch3 ? -Math.max(0, Math.sin(Math.PI * after(t, ev.catch3, 0.3))) * 50 : 0;
    pohl(ctx, t, { x: 540, y: 1560 + hop, s: 1.15, ...sig, brows: 'up' });
    const q = pop(t, ev.poll + 0.1, 0.3);
    ctx.save(); ctx.translate(540, SAFE.y + 80); ctx.scale(q, q);
    G.text(ctx, 'HOODIE ZURÜCKHOLEN?', 0, 0, { size: 70, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF', stroke: '#2A2320', strokeW: 10 });
    ctx.restore();
    const card = (i, label, col, letter) => {
      const k = pop(t, ev.poll + 0.3 + i * 0.15, 0.3);
      const wob = Math.sin(t * 3 + i) * 0.01;
      ctx.save(); ctx.translate(540, SAFE.y + 250 + i * 190); ctx.scale(k, k); ctx.rotate(wob);
      G.rrect(ctx, -400, -70, 800, 140, 28, { fill: col, lw: 7, seed: 90 + i });
      G.ellipse(ctx, -320, 0, 48, 48, { fill: '#FFFFFF', lw: 5, seed: 95 + i });
      G.text(ctx, letter, -320, 18, { size: 54, align: 'center', fam: 'Bungee', weight: 400, color: col });
      G.text(ctx, label, 50, 20, { size: 58, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF', stroke: '#2A2320', strokeW: 8 });
      ctx.restore();
    };
    card(0, 'JA, HEUTE NACHT', '#2F6FE0', 'A');
    card(1, 'LIEGT BEI IHM', '#E0503E', 'B');
    const fk = pop(t, ev.catch3 + 0.6, 0.3);
    ctx.save(); ctx.translate(540, SAFE.y + SAFE.h - 70); ctx.scale(fk * (1 + 0.04 * Math.sin(t * 8)), fk * (1 + 0.04 * Math.sin(t * 8)));
    G.rrect(ctx, -250, -55, 500, 110, 55, { fill: '#FF2D55', lw: 6, seed: 99 });
    G.text(ctx, '+ FOLGEN · TEIL 2', 0, 18, { size: 46, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
    ctx.restore();
  }

  // ---------- cameras ----------
  const punch = (t0, amt = 0.1, dur = 0.25) => (s) => { const k = s.t >= t0 ? spring(s.t, t0, 1, 1.2, 5) : 0; return { zoom: 1 + amt * Math.max(0, k) }; };
  const film = Shots.film([
    { at: 0, draw: hookShot, cam: Shots.combine(Shots.handheld(5), Shots.shake(16, ev.pohlName, 6)) },
    { at: ev.pop, draw: revealShot, in: 'whip', cam: Shots.combine(Shots.push(1.0, 1.06), Shots.shake(26, ev.catch1, 6), Shots.shake(14, ev.pop + 0.3, 6)) },
    { at: ev.who, draw: whoShot, in: 'cut', cam: (s) => { const back = ease.outCubic(clamp((s.t - ev.alles) / 0.5)); return { zoom: lerp(1.45, 1.0, back) + spring(s.t, ev.alles, 0.04, 2, 5), y: lerp(230, 0, back) }; } },
    { at: ev.mira, draw: streetShot, in: 'cut', cam: Shots.combine(Shots.shake(12, ev.dump + 0.1, 6), (s) => {
      const toMira = ease.inOutCubic(clamp((s.t - L.l07_mira.at + 0.3) / 0.4)) * (1 - ease.inOutCubic(clamp((s.t - ev.catch2 + 0.25) / 0.3)));
      const toPohl = ease.outCubic(clamp((s.t - ev.catch2 + 0.25) / 0.3));
      return { zoom: 1 + 0.25 * toMira + 0.3 * toPohl + Math.max(0, spring(s.t, ev.catch2, 0.06, 1.5, 5)), x: -180 * toMira + 120 * toPohl, y: 140 * toMira + 130 * toPohl };
    }) },
    { at: ev.scratch, draw: hoodieShot, in: 'cut', cam: (s) => ({ zoom: 1.3, x: 120, y: 130 }) },
    { at: ev.hoodie, draw: hoodieZoom, in: 'flash', cam: Shots.combine(Shots.shake(30, ev.hoodie, 6), (s) => ({ zoom: 1 + 0.25 * ease.outExpo(clamp((s.t - ev.hoodie) / 0.15)) })) },
    { at: ev.whisper, draw: whisperShot, in: 'cut', cam: Shots.push(1.0, 1.1) },
    { at: ev.poll, draw: pollShot, in: 'whip', cam: Shots.combine(Shots.shake(14, ev.catch3, 6), Shots.push(1.0, 1.03)) },
  ]);

  const STAMPS = [
    [ev.catch1, ev.who, 'LIEGT BEI MIR.', SAFE.y + 160, { size: 112 }],
    [ev.alles, ev.mira, 'ALLES.', SAFE.y + 170, { size: 150, color: '#FF8A1F' }],
    [ev.dump - 0.3, ev.angry, '42 PAKETE!', SAFE.y + 170, { size: 120, color: '#FF8A1F', rot: 0.06 }],
    [ev.catch2, ev.scratch, 'LIEGT BEI MIR.', SAFE.y + 160, { size: 112 }],
    [ev.scratch + 0.05, ev.hoodie, 'MOMENT …', SAFE.y + 170, { size: 120, color: '#FFFFFF' }],
    [ev.hoodie, ev.whisper, 'MEIN HOODIE?!', SAFE.y + 170, { size: 120, color: '#2FA36B' }],
    [ev.catch3, S.DURATION + 1, 'LIEGT BEI MIR.', 880, { size: 110 }],
  ];
  // captions: skipped while a catchphrase stamp is on screen (the stamp IS the caption)
  const stampWindows = [[ev.catch1, ev.who], [ev.catch2, ev.scratch], [ev.poll, S.DURATION + 1], [ev.scratch, ev.whisper]];
  Studio.film({
    post: { vignette: 0.28, grain: 0.05, paper: 0.35 },
    fadeOut: 0.4,
    async init() {
      VO = await Studio.loadJSON('out/voice.json');
      SUBS = Subs.fromVoice(VO, { maxWords: 4, hold: 0.3 });
    },
    draw(ctx, t) {
      film(ctx, t);
      for (const [t0, t1, txt, y, o] of STAMPS) if (t >= t0 && t < t1) stamp(ctx, t, t0, txt, 540, y, o);
      if (!stampWindows.some(([a, b]) => t >= a && t < b)) Subs.draw(ctx, t, SUBS, { style: 'pop', y: SAFE.y + SAFE.h - 30 });
    },
  });
})();
