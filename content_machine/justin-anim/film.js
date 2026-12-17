// THE FILM: "Ich hab Zeit." – cut-paper stop-motion. Every frame is a pure function of t, every beat read from score.js.
// Characters move on twos (12 poses/s) and the paper edges "boil" 6x a second, like hand-moved cutouts under a camera.
(function () {
  const U = globalThis.U, G = globalThis.G, Subs = globalThis.Subs, Shots = globalThis.Shots, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const { ev, L, STEP } = S;
  const W = G.W, H = G.H, SAFE = G.SAFE;
  let VO = null, SUBS = [];
  let BF = 0;                                   // boil frame: changes 6x a second

  // ---------- deterministic randomness ----------
  const hash = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const jit = (seed, i, amp) => (hash(seed, i, BF) - 0.5) * amp;
  const q = (t) => Math.floor(t / STEP + 1e-6) * STEP;            // stop-motion time

  // ---------- cut paper ----------
  const SH = 'rgba(28,18,10,0.30)';
  function piece(ctx, pts, fill, { seed = 1, j = 2.4, sh = 1, sx = 5, sy = 7, alpha = 1 } = {}) {
    const P = pts.map((p, i) => [p[0] + jit(seed, i * 2, j), p[1] + jit(seed, i * 2 + 1, j)]);
    const path = () => { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    ctx.save(); ctx.globalAlpha = alpha;
    if (sh) { ctx.save(); ctx.translate(sx * sh, sy * sh); path(); ctx.fillStyle = SH; ctx.fill(); ctx.restore(); }
    path(); ctx.fillStyle = fill; ctx.fill();
    ctx.restore();
  }
  const rectPts = (x, y, w, h, n = 4) => { const P = []; for (let i = 0; i < n; i++) P.push([x + (w * i) / n, y]); for (let i = 0; i < n; i++) P.push([x + w, y + (h * i) / n]); for (let i = n; i > 0; i--) P.push([x + (w * i) / n, y + h]); for (let i = n; i > 0; i--) P.push([x, y + (h * i) / n]); return P; };
  const ellPts = (cx, cy, rx, ry, n = 28, rot = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; const x = Math.cos(a) * rx, y = Math.sin(a) * ry; return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]; });
  const R = (ctx, x, y, w, h, f, o = {}) => piece(ctx, rectPts(x, y, w, h, Math.max(2, Math.round(Math.max(w, h) / 120))), f, o);
  const E = (ctx, cx, cy, rx, ry, f, o = {}) => piece(ctx, ellPts(cx, cy, rx, ry, o.n || 28, o.rot || 0), f, o);
  const P = (ctx, pts, f, o = {}) => piece(ctx, pts, f, o);
  // a limb: a tapered paper strip from a to b
  function limb(ctx, a, b, w0, w1, f, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    P(ctx, [[a[0] + nx * w0, a[1] + ny * w0], [b[0] + nx * w1, b[1] + ny * w1], [b[0] - nx * w1, b[1] - ny * w1], [a[0] - nx * w0, a[1] - ny * w0]], f, o);
  }
  const txt = (ctx, s, x, y, o) => G.text(ctx, s, x, y, { boil: 0, ...o });

  // ---------- motion helpers ----------
  const spring = (t, t0, a = 1, f = 2.4, d = 6) => { const u = t - t0; return u < 0 ? 0 : a * Math.exp(-d * u) * Math.cos(f * Math.PI * 2 * u); };
  const after = (t, t0, dur) => clamp((t - t0) / dur);
  const pop = (t, t0, dur = 0.25, s = 2.4) => ease.outBack(after(t, t0, dur), s);
  const mouthOf = (who, t) => { const mo = Subs.mouth(VO, t, who); return mo.talking ? mo.open : 0; };
  const blink = (t, seed) => { const p = 2.9 + (seed % 5) * 0.4, u = (t + seed * 0.41) % p; return u < 0.17; };

  // ---------- palette ----------
  const C = {
    skin: '#EFC39C', skinD: '#D9A57C', hair: '#6B4A2A', robe: '#F2A0B8', robeD: '#DE7F9C', pants: '#3A6AA8', sock: '#F6F3EA',
    headset: '#26262E', headsetHi: '#3DE07A', pad: '#1A1A20', ctrl: '#2C2C36', you: '#8A93A6', youOld: '#9A9A9A', youSkin: '#EDC09A',
    wall: '#E9C978', wallS: '#DDB866', floor: '#9C6A43', sofa: '#3E7E6C', sofaL: '#468C78', sofaD: '#356B5C', wood: '#C58A50', woodD: '#A26E3C',
    can: '#2FB5E8', can2: '#B6F23E', ink: '#22202A',
  };

  // ---------- JUSTIN: a cut-paper puppet. origin = hip centre (where he sits) ----------
  // o: { arms:'controller'|'head'|'handheld', mouth, eyes:'smug'|'sad'|'wide', look, legs:true, old:false, snack:false }
  function justin(ctx, t, x, y, s, o = {}) {
    const tq = q(t);
    const arms = o.arms || 'controller', mouth = o.mouth || 0, eyes = o.eyes || 'smug';
    const talkBob = mouth > 0.05 ? Math.sin(tq * 19) * 6 : 0;
    const sway = Math.sin(tq * 1.6) * 4;
    const headDy = -470 + talkBob + (o.headDy || 0);
    const headRot = (o.headRot || 0) + Math.sin(tq * 1.1) * 0.025;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    // legs: out to the coffee table, feet up (socks)
    if (o.legs !== false) {
      limb(ctx, [60, -10], [300, 150], 62, 50, C.pants, { seed: 11 });
      limb(ctx, [-40, 0], [240, 190], 62, 50, '#33609A', { seed: 12 });
      E(ctx, 330, 140, 62, 40, C.sock, { seed: 13, rot: -0.5 }); E(ctx, 275, 185, 62, 40, C.sock, { seed: 14, rot: -0.5 });
    }
    // arms behind the head go BEHIND the body/head
    if (arms === 'head') {
      limb(ctx, [-140, -300], [-230, -520], 52, 44, C.robeD, { seed: 21 }); limb(ctx, [-230, -520], [-90, -590], 44, 38, C.robeD, { seed: 22 });
      limb(ctx, [140, -300], [230, -520], 52, 44, C.robeD, { seed: 23 }); limb(ctx, [230, -520], [90, -590], 44, 38, C.robeD, { seed: 24 });
    }
    // the robe (YOURS)
    P(ctx, [[-150, -340 + sway * 0.3], [150, -340 + sway * 0.3], [205, 20], [-205, 20]], C.robe, { seed: 31 });
    P(ctx, [[-36, -340], [36, -340], [10, -110], [-10, -110]], '#FFFFFF', { seed: 32, sh: 0.3 });                     // lapels / shirt
    P(ctx, [[-150, -340], [-36, -340], [-10, -110], [-80, -60]], C.robeD, { seed: 33, sh: 0.4 });                       // collar fold
    R(ctx, -90, -260, 180, 66, '#FFFFFF', { seed: 34, sh: 0.4 });
    txt(ctx, 'DEINS', 0, -213, { size: 46, align: 'center', fam: 'Bungee', weight: 400, color: '#D2477A' });
    R(ctx, -205, -30, 410, 26, C.robeD, { seed: 35, sh: 0.3 });                                                         // belt
    // head
    ctx.save(); ctx.translate(0, headDy); ctx.rotate(headRot);
    R(ctx, -42, 90, 84, 70, C.skinD, { seed: 40, sh: 0.3 });                                                            // neck
    E(ctx, 0, 0, 128, 145, C.skin, { seed: 41 });
    E(ctx, -128, 10, 22, 34, C.skinD, { seed: 42, sh: 0.3 }); E(ctx, 128, 10, 22, 34, C.skinD, { seed: 43, sh: 0.3 });  // ears (under the cups)
    // hair: messy cut paper
    P(ctx, [[-138, -30], [-128, -110], [-70, -150], [-10, -172], [50, -165], [118, -120], [140, -30], [100, -75], [60, -55], [20, -85], [-20, -60], [-60, -90], [-100, -48]], C.hair, { seed: 44, j: 5 });
    // stubble
    for (let i = 0; i < 46; i++) { const a = hash(i, 7) * Math.PI, rr = 0.45 + hash(i, 9) * 0.5; ctx.fillStyle = 'rgba(80,58,38,0.55)'; ctx.fillRect(Math.cos(a) * 105 * rr - 2, 40 + Math.sin(a) * 85 * rr, 4, 4); }
    // eyes
    const bl = blink(t, 3), lookX = (o.look || 0) * 8;
    for (const sx of [-1, 1]) {
      const ex = sx * 50;
      E(ctx, ex, -10, 34, eyes === 'wide' ? 28 : 21, '#FFFFFF', { seed: 50 + sx, sh: 0.25, n: 18 });
      if (!bl) E(ctx, ex + 5 + lookX, -6, 11, 11, C.ink, { seed: 52 + sx, sh: 0, n: 12 });
      if (bl || eyes === 'smug' || eyes === 'sad') {                 // heavy eyelids
        const lid = bl ? 44 : 17;
        R(ctx, ex - 38, -38, 76, lid, C.skin, { seed: 54 + sx, sh: 0, j: 1 });
        R(ctx, ex - 38, -40 + lid - 6, 76, 6, C.skinD, { seed: 56 + sx, sh: 0, j: 1 });
      }
      // brows
      const by = eyes === 'wide' ? -62 : -44, tilt = eyes === 'sad' ? sx * -10 : eyes === 'smug' ? sx * 4 : 0;
      P(ctx, [[ex - 40, by + tilt], [ex + 40, by - tilt], [ex + 40, by - tilt + 12], [ex - 40, by + tilt + 12]], '#4A3420', { seed: 58 + sx, sh: 0.2, j: 1.2 });
    }
    // nose
    P(ctx, [[0, 0], [14, 34], [-8, 38]], C.skinD, { seed: 60, sh: 0.2 });
    // mouth: smirk when closed, paper hole when talking
    if (mouth > 0.08) {
      const h = 12 + mouth * 46;
      E(ctx, 8, 82, 40 + mouth * 8, h / 2, '#6A2228', { seed: 61, sh: 0.2, n: 16 });
      R(ctx, -22, 82 - h / 2 + 2, 56, 9, '#FFFFFF', { seed: 62, sh: 0, j: 1 });
    } else if (eyes === 'sad') {
      P(ctx, [[-36, 90], [40, 90], [36, 80], [-30, 80]], '#7A2E2E', { seed: 63, sh: 0.2, j: 1 });
    } else {
      P(ctx, [[-40, 92], [52, 72], [56, 82], [-34, 104]], '#7A2E2E', { seed: 64, sh: 0.2, j: 1 });
    }
    // headset
    ctx.save(); ctx.lineWidth = 26; ctx.strokeStyle = C.headset; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -10 + jit(70, 1, 2), 150, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); ctx.restore();
    E(ctx, -150, 12, 34, 52, C.headset, { seed: 71 }); E(ctx, 150, 12, 34, 52, C.headset, { seed: 72 });
    E(ctx, -150, 12, 14, 26, C.headsetHi, { seed: 73, sh: 0 }); E(ctx, 150, 12, 14, 26, C.headsetHi, { seed: 74, sh: 0 });
    limb(ctx, [-150, 40], [-60, 100], 7, 6, C.headset, { seed: 75, sh: 0.4 }); E(ctx, -56, 102, 13, 11, C.headset, { seed: 76, sh: 0.3 });
    ctx.restore();
    // arms in front
    if (arms === 'controller' || arms === 'handheld') {
      const hy = arms === 'handheld' ? -230 : -150, press = Math.round(tq * 12) % 2 ? 3 : -3;
      limb(ctx, [-145, -310], [-185, -150], 50, 44, C.robeD, { seed: 81 }); limb(ctx, [-185, -150], [-70, hy + press], 44, 34, C.robe, { seed: 82 });
      limb(ctx, [145, -310], [185, -150], 50, 44, C.robeD, { seed: 83 }); limb(ctx, [185, -150], [70, hy - press], 44, 34, C.robe, { seed: 84 });
      if (arms === 'controller') {
        P(ctx, [[-110, hy - 30], [110, hy - 30], [140, hy + 30], [80, hy + 60], [30, hy + 20], [-30, hy + 20], [-80, hy + 60], [-140, hy + 30]], C.ctrl, { seed: 85 });
        E(ctx, 70, hy - 4, 11, 11, '#F2C230', { seed: 86, sh: 0 }); E(ctx, 92, hy + 14, 11, 11, '#E0503E', { seed: 87, sh: 0 }); E(ctx, -70, hy, 16, 16, '#55555F', { seed: 88, sh: 0 });
      } else {
        R(ctx, -130, hy - 55, 260, 120, C.ctrl, { seed: 89 }); R(ctx, -70, hy - 40, 140, 90, o.screen || '#5ED0F2', { seed: 90, sh: 0 });
        E(ctx, -100, hy + 5, 16, 16, '#55555F', { seed: 91, sh: 0 }); E(ctx, 100, hy + 5, 12, 12, '#E0503E', { seed: 92, sh: 0 });
      }
      E(ctx, -80, hy + 10 + press, 30, 26, C.skin, { seed: 93, sh: 0.5 }); E(ctx, 80, hy + 10 - press, 30, 26, C.skin, { seed: 94, sh: 0.5 });
    }
    if (o.snack) { P(ctx, [[-60, -90], [60, -100], [70, -70], [-50, -60]], '#E8C07A', { seed: 95 }); for (let i = 0; i < 4; i++) E(ctx, -40 + i * 28, -88, 12, 8, i % 2 ? '#F08A7A' : '#9ED36A', { seed: 96 + i, sh: 0.2 }); }
    ctx.restore();
  }

  // ---------- the room ----------
  function room(ctx, t, mode = 'morning') {
    const night = mode === 'night', later = mode === 'later';
    R(ctx, -40, -40, W + 80, 1360, later ? '#CDB98A' : C.wall, { seed: 100, sh: 0, j: 0 });
    for (let i = 0; i < 9; i++) R(ctx, i * 125 + 40, -40, 34, 1360, later ? '#C1AC7C' : C.wallS, { seed: 101 + i, sh: 0, j: 1 });
    // window
    R(ctx, 650, 270, 330, 300, '#FFFFFF', { seed: 120 });
    R(ctx, 670, 290, 290, 260, night ? '#1D2A55' : '#9FD3F0', { seed: 121, sh: 0, j: 1 });
    if (night) { E(ctx, 890, 360, 36, 36, '#F4F0D0', { seed: 122, sh: 0 }); E(ctx, 875, 352, 30, 30, '#1D2A55', { seed: 123, sh: 0 }); for (let i = 0; i < 6; i++) E(ctx, 700 + hash(i, 3) * 240, 310 + hash(i, 4) * 200, 4, 4, '#FFFFFF', { seed: 124 + i, sh: 0 }); }
    else E(ctx, 870, 360, 46, 46, '#FFE36B', { seed: 130, sh: 0 });
    R(ctx, 812, 290, 8, 260, '#FFFFFF', { seed: 131, sh: 0, j: 1 });
    // clock
    E(ctx, 210, 300, 96, 96, '#FFFFFF', { seed: 140 }); E(ctx, 210, 300, 80, 80, '#F4F0E6', { seed: 141, sh: 0 });
    const hhmm = night ? [21, 48] : [7, 2];
    const ha = ((hhmm[0] % 12) + hhmm[1] / 60) / 12 * Math.PI * 2, ma = hhmm[1] / 60 * Math.PI * 2;
    limb(ctx, [210, 300], [210 + Math.sin(ha) * 46, 300 - Math.cos(ha) * 46], 7, 5, C.ink, { seed: 142, sh: 0.3 });
    limb(ctx, [210, 300], [210 + Math.sin(ma) * 66, 300 - Math.cos(ma) * 66], 5, 3, C.ink, { seed: 143, sh: 0.3 });
    txt(ctx, night ? '21:48' : '7:02', 210, 440, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: C.ink });
    // poster / the framed queue number
    if (later) {
      R(ctx, 370, 330, 230, 270, '#6E4A2C', { seed: 150 }); R(ctx, 388, 348, 194, 234, '#F4EEDC', { seed: 151, sh: 0 });
      txt(ctx, 'WARTE-', 485, 410, { size: 30, align: 'center', fam: 'Bungee', weight: 400, color: C.ink });
      txt(ctx, 'NUMMER', 485, 445, { size: 30, align: 'center', fam: 'Bungee', weight: 400, color: C.ink });
      txt(ctx, '4711', 485, 520, { size: 66, align: 'center', fam: 'Bungee', weight: 400, color: '#C0392B' });
      txt(ctx, 'seit 20 Jahren', 485, 562, { size: 24, align: 'center', fam: 'Inter', weight: 800, color: '#555' });
      // cobwebs
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.5;
      for (const [cx, cy, sx] of [[0, 0, 1], [W, 0, -1]]) { for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.arc(cx, cy, k * 45, sx > 0 ? 0 : Math.PI / 2, sx > 0 ? Math.PI / 2 : Math.PI); ctx.stroke(); } for (let k = 0; k < 5; k++) { const a = (k / 4) * Math.PI / 2 + (sx > 0 ? 0 : Math.PI / 2); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 220, cy + Math.sin(a) * 220); ctx.stroke(); } }
      ctx.restore();
    } else {
      R(ctx, 380, 350, 190, 230, '#F25C54', { seed: 152 });
      ctx.save(); ctx.translate(475, 470); ctx.rotate(-0.05);
      txt(ctx, 'CHILL', 0, -12, { size: 44, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
      txt(ctx, 'MODUS', 0, 40, { size: 44, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
      ctx.restore();
    }
    // floor
    R(ctx, -40, 1250, W + 80, 720, later ? '#8A6448' : C.floor, { seed: 160, sy: -6 });
    // sofa
    R(ctx, 120, 930, 860, 400, C.sofa, { seed: 170 }); R(ctx, 90, 1150, 920, 230, C.sofaL, { seed: 171 });
    R(ctx, 60, 1050, 130, 360, C.sofaD, { seed: 172 }); R(ctx, 910, 1050, 130, 360, C.sofaD, { seed: 173 });
    // the TV on a crate, screen angled to us
    const tvTxt = mode === 'later' ? ['WARTESCHLANGE', 'PLATZ 1'] : mode === 'night' ? ['RUNDE 377', 'NOCH EINE'] : ['RUNDE 312', 'SIEG!'];
    R(ctx, -20, 1120, 250, 200, C.woodD, { seed: 180 });
    P(ctx, [[-30, 870], [240, 900], [240, 1110], [-30, 1130]], '#1E1E26', { seed: 181 });
    const glow = 0.6 + 0.4 * Math.sin(q(t) * 9);
    P(ctx, [[-10, 892], [222, 918], [222, 1090], [-10, 1108]], night ? `rgba(80,200,255,${0.75 + glow * 0.25})` : '#5ED0F2', { seed: 182, sh: 0 });
    ctx.save(); ctx.translate(105, 1000); ctx.rotate(0.06);
    txt(ctx, tvTxt[0], 0, -14, { size: 28, align: 'center', fam: 'Bungee', weight: 400, color: '#13324A' });
    txt(ctx, tvTxt[1], 0, 30, { size: 34, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF', stroke: '#13324A', strokeW: 6 });
    ctx.restore();
    // coffee table + can tower
    R(ctx, 640, 1440, 430, 90, C.wood, { seed: 190 }); R(ctx, 670, 1530, 30, 260, C.woodD, { seed: 191 }); R(ctx, 1010, 1530, 30, 260, C.woodD, { seed: 192 });
    const cans = later ? 14 : night ? 7 : 4;
    for (let i = 0; i < cans; i++) { const col = i % 2, row = Math.floor(i / 2); const cx = 900 + col * 70 + (row % 2) * 30, cy = 1440 - row * 100;
      R(ctx, cx - 30, cy - 96, 60, 96, i % 3 === 2 ? C.can2 : C.can, { seed: 200 + i }); P(ctx, [[cx - 6, cy - 80], [cx + 12, cy - 80], [cx, cy - 52], [cx + 14, cy - 52], [cx - 10, cy - 18], [cx - 2, cy - 44], [cx - 14, cy - 44]], '#FFFFFF', { seed: 230 + i, sh: 0 }); }
    if (night || later) for (let i = 0; i < 22; i++) E(ctx, 260 + hash(i, 1) * 520, 1330 + hash(i, 2) * 160, 9, 6, '#F2B84A', { seed: 260 + i, sh: 0.3 });  // crumbs
  }
  // the morning pot of YOUR cereal
  function cereal(ctx) {
    P(ctx, [[640, 1420], [790, 1420], [772, 1500], [658, 1500]], '#9AA3AD', { seed: 300 }); R(ctx, 626, 1404, 178, 24, '#7E8892', { seed: 301 });
    for (let i = 0; i < 12; i++) E(ctx, 660 + hash(i, 5) * 110, 1410 + hash(i, 6) * 10, 10, 7, '#F5B642', { seed: 302 + i, sh: 0.2 });
  }

  // ---------- YOU (POV): hands from below ----------
  function phoneHand(ctx, t, shake) {
    ctx.save(); ctx.translate(250 + shake, 1640); ctx.rotate(-0.12);
    limb(ctx, [-60, 420], [0, 80], 95, 80, C.you, { seed: 400 });
    E(ctx, 0, 40, 90, 70, C.youSkin, { seed: 401 });
    R(ctx, -100, -230, 200, 330, '#1B1B22', { seed: 402 }); R(ctx, -84, -212, 168, 290, '#E85D5D', { seed: 403, sh: 0 });
    txt(ctx, 'WECKER', 0, -130, { size: 28, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
    txt(ctx, '7:02', 0, -60, { size: 56, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
    E(ctx, -88, 20, 34, 28, C.youSkin, { seed: 404, sh: 0.5 });
    ctx.restore();
  }
  function letterHand(ctx, t, k, shake) {
    ctx.save(); ctx.translate(310 + shake, lerp(2100, 1560, ease.outBack(k, 1.6))); ctx.rotate(-0.08);
    limb(ctx, [-80, 460], [0, 120], 95, 80, C.you, { seed: 410 });
    R(ctx, -190, -150, 380, 250, '#F7F3E8', { seed: 411 });
    R(ctx, -170, -130, 120, 46, '#3A5A8A', { seed: 412, sh: 0 }); txt(ctx, 'AMT', -110, -97, { size: 34, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
    E(ctx, 110, -70, 62, 50, 'rgba(200,40,40,0.18)', { seed: 413, sh: 0 });
    txt(ctx, '2019', 110, -58, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: '#B8322E' });
    for (let i = 0; i < 3; i++) R(ctx, -160, -10 + i * 30, 250 - i * 40, 10, '#C9C2B0', { seed: 414 + i, sh: 0 });
    E(ctx, -150, 90, 70, 52, C.youSkin, { seed: 418, sh: 0.5 });
    ctx.restore();
  }
  function coffeeHand(ctx, t) {
    const tq = q(t);
    ctx.save(); ctx.translate(300, 1650 + Math.sin(tq * 30) * 3); ctx.rotate(-0.06);
    limb(ctx, [-70, 420], [0, 80], 95, 80, C.youOld, { seed: 420 });
    E(ctx, 0, 40, 90, 70, '#E3B998', { seed: 421 });
    for (let i = 0; i < 4; i++) R(ctx, -50, 10 + i * 18, 100, 4, 'rgba(150,100,70,0.5)', { seed: 422 + i, sh: 0, j: 1 });   // wrinkles
    P(ctx, [[-90, -130], [90, -130], [76, 40], [-76, 40]], '#FFFFFF', { seed: 426 }); E(ctx, 106, -50, 32, 46, '#FFFFFF', { seed: 427 }); E(ctx, 106, -50, 16, 28, C.floor, { seed: 428, sh: 0 });
    txt(ctx, '#1 MITARBEITER', 0, -50, { size: 22, align: 'center', fam: 'Inter', weight: 800, color: '#C0392B' });
    for (let i = 0; i < 3; i++) { const yy = -170 - ((tq * 60 + i * 40) % 120); E(ctx, -30 + i * 30 + Math.sin(tq * 3 + i) * 10, yy, 14, 20, 'rgba(255,255,255,0.5)', { seed: 429 + i, sh: 0 }); }
    ctx.restore();
  }

  // ---------- overlays ----------
  function stamp(ctx, t, t0, s, x, y, { size = 110, color = '#FFE24A', rot = -0.07 } = {}) {
    if (t < t0) return;
    const k = pop(t, t0, 0.17, 3.4);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot + jit(500, 1, 0.02)); ctx.scale(k, k);
    // a torn paper strip behind the words
    ctx.font = G.font(size, 'Bungee', 400); const w = ctx.measureText(s).width + 70;
    P(ctx, [[-w / 2, -size * 0.85], [w / 2, -size * 0.92], [w / 2 + 10, size * 0.35], [-w / 2 - 8, size * 0.42]], '#22202A', { seed: 501, j: 6 });
    txt(ctx, s, 0, 0, { size, align: 'center', fam: 'Bungee', weight: 400, color });
    ctx.restore();
  }
  function form(ctx, t) {                    // the ANTRAG slaps onto the screen
    const t0 = ev.antrag; if (t < t0 || t > ev.night) return;
    const k = ease.outBack(after(t, t0, 0.1), 2);
    ctx.save(); ctx.translate(540, 700); ctx.rotate(0.05); ctx.scale(k, k);
    R(ctx, -330, -260, 660, 520, '#FBF8EE', { seed: 520 });
    txt(ctx, 'ANTRAG', 0, -180, { size: 64, align: 'center', fam: 'Bungee', weight: 400, color: '#2A3A5A' });
    const row = (y, a, b) => { R(ctx, -280, y - 34, 40, 40, '#FFFFFF', { seed: 521 + y, sh: 0.3 }); txt(ctx, '✕', -260, y, { size: 38, align: 'center', weight: 900, color: '#C0392B' });
      txt(ctx, a, -220, y - 6, { size: 30, fam: 'Inter', weight: 700, color: '#555' }); txt(ctx, b, -220, y + 34, { size: 44, fam: 'Inter', weight: 800, color: C.ink }); };
    row(-80, 'Wohnsituation:', 'Sofa (Kumpel)');
    row(40, 'Beruf:', 'Profi-Zocker (in Ausb.)');
    if (t >= ev.antrag) { const sk = ease.outBack(after(t, ev.antrag + 0.1, 0.12), 3);
      ctx.save(); ctx.translate(140, 190); ctx.rotate(-0.22); ctx.scale(sk * 1, sk * 1); ctx.globalAlpha = 0.9;
      ctx.lineWidth = 9; ctx.strokeStyle = '#C0392B'; ctx.strokeRect(-190, -52, 380, 104);
      txt(ctx, 'GENEHMIGT', 0, 26, { size: 64, align: 'center', fam: 'Bungee', weight: 400, color: '#C0392B' }); ctx.restore(); }
    ctx.restore();
  }
  function gameBox(ctx, t, t0, l1, l2, y = 640) {    // a chunky in-game message box
    if (t < t0) return;
    const k = after(q(t), t0, 0.15);
    ctx.save(); ctx.translate(540, y); ctx.scale(1, k);
    R(ctx, -420, -110, 840, 220, '#101020', { seed: 540 }); R(ctx, -404, -94, 808, 188, '#1E2A5A', { seed: 541, sh: 0 });
    txt(ctx, l1, 0, -18, { size: 50, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
    txt(ctx, l2, 0, 52, { size: 50, align: 'center', fam: 'Bungee', weight: 400, color: '#FF5A6A' });
    ctx.restore();
  }
  function titleCard(ctx, t) {
    if (t > ev.catch1 - 0.1) return;
    const k = pop(q(t), 0.1, 0.3);
    ctx.save(); ctx.translate(540, SAFE.y + 80); ctx.rotate(-0.02); ctx.scale(k, k);
    R(ctx, -440, -70, 880, 170, '#FFFFFF', { seed: 560 });
    txt(ctx, 'POV: Jeder hat einen Justin.', 0, -4, { size: 50, align: 'center', fam: 'Inter', weight: 800, color: C.ink });
    txt(ctx, 'Du bist sein Sofa.', 0, 60, { size: 50, align: 'center', fam: 'Inter', weight: 800, color: '#D2477A' });
    ctx.restore();
  }
  function tagSticker(ctx, t) {
    if (t < ev.catch1 + 1.4 || t > ev.night) return;
    const k = pop(q(t), ev.catch1 + 1.4, 0.25);
    ctx.save(); ctx.translate(540, SAFE.y + 70); ctx.rotate(0.03); ctx.scale(k, k);
    R(ctx, -330, -52, 660, 104, '#FFE24A', { seed: 570 });
    txt(ctx, 'MARKIER DEINEN JUSTIN ↓', 0, 16, { size: 42, align: 'center', fam: 'Bungee', weight: 400, color: C.ink });
    ctx.restore();
  }

  // ---------- shots ----------
  const youTalking = (t) => mouthOf('ich', t) > 0.05;
  function morningShot(ctx, t) {
    room(ctx, t, 'morning'); cereal(ctx);
    const c1 = t >= ev.catch1;
    justin(ctx, t, 560, 1260, 1, { arms: c1 && t < L.l03_ich.at ? 'head' : t >= L.l04_justin.at - 0.1 ? 'head' : 'controller', mouth: mouthOf('justin', t), eyes: t < ev.catch1 && t > 1.2 ? 'wide' : 'smug', look: t < 1.2 ? 1 : 0 });
    const sh = youTalking(t) ? Math.sin(q(t) * 40) * 7 : 0;
    phoneHand(ctx, t, sh);
  }
  function nightShot(ctx, t) {
    room(ctx, t, 'night');
    // the letter on the table, under a can (after "Die haben auch Zeit.")
    const canOn = t >= ev.catch2 + 0.25;
    if (canOn) { R(ctx, 700, 1405, 170, 40, '#F7F3E8', { seed: 600 }); txt(ctx, 'AMT', 745, 1436, { size: 22, align: 'center', fam: 'Bungee', weight: 400, color: '#3A5A8A' });
      const dk = ease.outBack(after(q(t), ev.catch2 + 0.15, 0.12), 2); R(ctx, 760, 1405 - 96 * dk, 60, 96 * dk, C.can, { seed: 601 }); }
    // TV glow on everything
    ctx.save(); ctx.fillStyle = 'rgba(20,30,80,0.32)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const reach = t >= ev.catch2 && t < ev.catch2 + 0.35;
    justin(ctx, t, 560, 1260, 1, { arms: t >= ev.catch2 + 0.4 ? 'head' : 'controller', mouth: mouthOf('justin', t), eyes: 'smug', look: reach ? 1 : 0 });
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(150, 1000, 50, 150, 1000, 700); g.addColorStop(0, 'rgba(60,160,255,0.20)'); g.addColorStop(1, 'rgba(60,160,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    if (!canOn) letterHand(ctx, t, after(t, ev.brief - 0.2, 0.25), youTalking(t) ? Math.sin(q(t) * 40) * 7 : 0);
  }
  function laterShot(ctx, t) {
    room(ctx, t, 'later');
    justin(ctx, t, 560, 1260, 1, { arms: 'controller', mouth: mouthOf('justin', t), eyes: t >= ev.dran ? 'wide' : 'smug' });
    coffeeHand(ctx, t);
    // the queue counter on the TV: 3… 2… 1 … and back to 4711
    if (t >= ev.dran - 0.3) {
      const n = t < ev.dran + 0.5 ? Math.max(1, 3 - Math.floor((t - ev.dran + 0.3) / 0.27)) : 4711;
      const k = pop(q(t), ev.dran - 0.3, 0.2);
      ctx.save(); ctx.translate(540, 640); ctx.scale(k, k);
      R(ctx, -300, -100, 600, 200, '#101020', { seed: 620 }); R(ctx, -286, -86, 572, 172, n === 4711 ? '#5A1E2A' : '#1E2A5A', { seed: 621, sh: 0 });
      txt(ctx, 'DEIN PLATZ:', 0, -24, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
      txt(ctx, String(n), 0, 56, { size: 76, align: 'center', fam: 'Bungee', weight: 400, color: n === 4711 ? '#FF5A6A' : '#7CF29A' });
      ctx.restore();
    }
  }
  function graveShot(ctx, t) {
    const tq = q(t);
    R(ctx, -40, -40, W + 80, H + 80, '#1E2440', { seed: 700, sh: 0, j: 0 });
    E(ctx, 840, 300, 70, 70, '#C9CBD8', { seed: 701, sh: 0 });
    for (let i = 0; i < 5; i++) E(ctx, 150 + i * 220, 360 + (i % 2) * 40, 160, 70, '#2E3558', { seed: 702 + i, sh: 0 });   // clouds
    P(ctx, [[-40, 1150], [300, 1060], [700, 1100], [1120, 1040], [1120, 1960], [-40, 1960]], '#2F4A36', { seed: 710 });
    for (let i = 0; i < 4; i++) { const gx = 90 + i * 300 + (i > 1 ? 120 : 0); if (i === 1 || i === 2) continue; R(ctx, gx - 60, 960, 120, 160, '#5A5E6E', { seed: 711 + i }); }
    // YOUR stone
    P(ctx, [[260, 1250], [260, 760], [330, 680], [750, 680], [820, 760], [820, 1250]], '#8C909E', { seed: 720 });
    txt(ctx, 'HIER RUHST', 540, 810, { size: 54, align: 'center', fam: 'Bungee', weight: 400, color: '#3A3D48' });
    txt(ctx, 'DU.', 540, 880, { size: 72, align: 'center', fam: 'Bungee', weight: 400, color: '#3A3D48' });
    txt(ctx, 'MUSSTE NOCH', 540, 980, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: '#3A3D48' });
    txt(ctx, 'KURZ WAS.', 540, 1030, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: '#3A3D48' });
    P(ctx, [[180, 1250], [900, 1250], [960, 1420], [120, 1420]], '#3F2E22', { seed: 721 });   // the mound
    for (let i = 0; i < 5; i++) E(ctx, 200 + i * 150, 1255, 30, 16, ['#E85D5D', '#F2C230', '#FFFFFF'][i % 3], { seed: 722 + i, sh: 0.4 });  // flowers
    justin(ctx, t, 560, 1700, 0.8, { arms: 'handheld', mouth: mouthOf('justin', t), eyes: t < L.l09_justin.at ? 'sad' : 'smug', legs: false, snack: true, screen: t >= ev.left ? '#5A1E2A' : '#5ED0F2' });
    // rain: paper strips falling on twos
    ctx.save(); ctx.fillStyle = 'rgba(190,210,255,0.55)';
    for (let i = 0; i < 70; i++) { const x = hash(i, 31) * W, sp = 900 + hash(i, 32) * 500; const y = ((tq * sp + hash(i, 33) * H) % (H + 200)) - 100; ctx.save(); ctx.translate(x, y); ctx.rotate(0.18); ctx.fillRect(-2, 0, 4, 42); ctx.restore(); }
    ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(10,14,40,0.18)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    if (t < ev.y2049) gameBox(ctx, t, ev.left, 'SPIELER 2 HAT', 'DAS SPIEL VERLASSEN.', 560);
  }
  function pollShot(ctx, t) {
    room(ctx, t, 'morning'); cereal(ctx);
    justin(ctx, t, 560, 1260, 1, { arms: t >= ev.catch3 ? 'head' : 'controller', mouth: mouthOf('justin', t), eyes: 'smug' });
    ctx.save(); ctx.fillStyle = 'rgba(20,16,30,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const qk = pop(q(t), ev.poll + 0.1, 0.25);
    ctx.save(); ctx.translate(540, SAFE.y + 90); ctx.scale(qk, qk);
    txt(ctx, 'WER LEBT RICHTIG?', 0, 0, { size: 78, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF', stroke: C.ink, strokeW: 12 });
    ctx.restore();
    const card = (i, label, col, letter) => {
      const k = pop(q(t), ev.poll + 0.3 + i * 0.15, 0.25);
      ctx.save(); ctx.translate(i ? 800 : 280, SAFE.y + 330); ctx.rotate(i ? 0.04 : -0.04); ctx.scale(k, k);
      R(ctx, -175, -120, 350, 240, col, { seed: 800 + i });
      E(ctx, -130, -90, 46, 46, '#FFFFFF', { seed: 802 + i }); txt(ctx, letter, -130, -72, { size: 52, align: 'center', fam: 'Bungee', weight: 400, color: col });
      txt(ctx, label, 0, 36, { size: 70, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
      ctx.restore();
    };
    card(0, 'JUSTIN', '#D2477A', 'A'); card(1, 'DU', '#3A6AA8', 'B');
    txt(ctx, 'ODER', 540, SAFE.y + 350, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: '#FFE24A' });
    const fk = pop(q(t), ev.catch3 + 0.3, 0.3);
    ctx.save(); ctx.translate(540, SAFE.y + SAFE.h - 170); ctx.scale(fk, fk);
    R(ctx, -270, -58, 540, 116, '#FF2D55', { seed: 820 });
    txt(ctx, '+ FOLGEN · TEIL 2', 0, 18, { size: 46, align: 'center', fam: 'Bungee', weight: 400, color: '#FFFFFF' });
    ctx.restore();
  }

  // ---------- cameras (stop-motion: the camera also moves on twos) ----------
  const Q = (cam) => (s) => cam({ ...s, t: q(s.t) });
  const punch = (t0, amt = 0.08) => (s) => ({ zoom: 1 + amt * Math.max(0, spring(s.t, t0, 1, 1.3, 5)) });
  const film = Shots.film([
    { at: 0, draw: morningShot, cam: Q(Shots.combine(punch(ev.catch1, 0.1), (s) => { const z = ease.outCubic(after(s.t, ev.bademantel - 0.15, 0.25)) * (1 - ease.inOutCubic(after(s.t, ev.catch1 - 0.12, 0.2))); return { zoom: 1 + 0.45 * z, y: -10 * z, x: 20 * z }; }, Shots.shake(14, ev.antrag, 6))) },
    { at: ev.night, draw: nightShot, in: 'wipe', cam: Q(Shots.combine(punch(ev.catch2, 0.09), (s) => { const z = ease.outCubic(after(s.t, ev.brief, 0.3)) * (1 - ease.inOutCubic(after(s.t, ev.catch2 - 0.1, 0.25))); return { zoom: 1 + 0.18 * z, y: 120 * z }; })) },
    { at: ev.jump, draw: laterShot, in: 'flash', cam: Q(Shots.combine(Shots.shake(20, ev.jump, 6), punch(ev.dran, 0.07))) },
    { at: ev.grave, draw: graveShot, in: 'wipe', cam: Q(Shots.combine(Shots.push(1.0, 1.07), Shots.shake(10, ev.left, 6))) },
    { at: ev.poll, draw: pollShot, in: 'wipe', cam: Q(Shots.combine(punch(ev.catch3, 0.06), Shots.push(1.0, 1.03))) },
  ]);

  const STAMPS = [
    [ev.catch1, L.l03_ich.at - 0.05, 'ICH HAB ZEIT.', SAFE.y + 230, {}],
    [ev.catch2, ev.jump, 'DIE HABEN AUCH ZEIT.', SAFE.y + 230, { size: 80 }],
    [ev.jump, ev.jump + 0.95, '20 JAHRE SPÄTER', 900, { size: 92, color: '#FFFFFF' }],
    [ev.flip, ev.left - 0.05, 'DU HATTEST NIE ZEIT.', SAFE.y + 200, { size: 78, color: '#FFFFFF' }],
    [ev.y2049, ev.poll, 'KOMMT 2049.', SAFE.y + 200, { size: 96, color: '#FFE24A', rot: 0.05 }],
  ];
  const noCaps = [[ev.catch1, L.l03_ich.at - 0.05], [ev.catch2, ev.jump + 0.95], [ev.flip, ev.left], [ev.y2049, ev.poll], [ev.poll, S.DURATION + 1]];
  Studio.film({
    post: { vignette: 0.3, grain: 0.06, paper: 0.55 },
    fadeOut: 0.3,
    async init() {
      VO = await Studio.loadJSON('out/voice.json');
      SUBS = Subs.fromVoice(VO, { maxWords: 4, hold: 0.25 });
    },
    draw(ctx, t) {
      BF = Math.floor(t * 6);
      film(ctx, t);
      titleCard(ctx, t); tagSticker(ctx, t); form(ctx, t);
      for (const [t0, t1, s, y, o] of STAMPS) if (t >= t0 && t < t1) stamp(ctx, t, t0, s, 540, y, o);
      if (!noCaps.some(([a, b]) => t >= a && t < b)) Subs.draw(ctx, t, SUBS, { style: 'pop', y: SAFE.y + SAFE.h - 30 });
    },
  });
})();
