// „Der Nachtbote“ – Stilprobe im Tusche-Ich-Kamera-Look (wie Etage 0), nachts: kaltes Treppenhauslicht,
// eine warme Lichtkante aus der Tür gegenüber, Fischauge durch den Türspion. Reine Funktion von t.
(function () {
  const U = globalThis.U, G = globalThis.G, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const W = G.W, H = G.H;
  let BF = 0;
  const hash = (a, b = 0, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const jit = (seed, i, amp) => (hash(seed, i, BF) - 0.5) * amp;
  const INK = '#151413';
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
  function glow(ctx, x, y, r, rgb, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // ---------- Treppenhaus nachts (Zentralperspektive) ----------
  const VP = [540, 760];
  function stairwell(ctx, t, o = {}) {
    ctx.fillStyle = '#1d2321'; ctx.fillRect(0, 0, W, H);
    // Rückwand, Decke, Boden
    shape(ctx, rect(300, 420, 480, 700), '#3d4a44', { seed: 11 });
    shape(ctx, [[0, 0], [W, 0], [780, 420], [300, 420]], '#2c3531', { seed: 12 });
    shape(ctx, [[0, H], [W, H], [780, 1120], [300, 1120]], '#3a3630', { seed: 13 });
    for (let i = 1; i < 7; i++) { const y = 1120 + i * i * 22; ln(ctx, [300 - (y - 1120) * 0.9, y], [780 + (y - 1120) * 0.9, y], 30 + i, 2.5); }
    shape(ctx, [[0, 0], [300, 420], [300, 1120], [0, H]], '#323d38', { seed: 14 });
    shape(ctx, [[W, 0], [780, 420], [780, 1120], [W, H]], '#2f3934', { seed: 15 });
    // Treppe nach unten links mit Geländer
    for (let i = 0; i < 6; i++) shape(ctx, [[300 - i * 40, 1120 + i * 70], [420 - i * 40, 1120 + i * 70], [420 - i * 40, 1150 + i * 70], [300 - i * 40, 1150 + i * 70]], '#2a2622', { seed: 40 + i, lw: 2.5 });
    ln(ctx, [140, 980], [330, 760], 50, 7); for (let i = 0; i < 6; i++) ln(ctx, [160 + i * 32, 955 - i * 37], [160 + i * 32, 1130 - i * 30], 51 + i, 3);
    // Tür gegenüber (Behrens), einen Spalt offen → warme Lichtkante
    shape(ctx, rect(840, 470, 200, 560), '#4a3a2c', { seed: 60 });
    const crack = o.crack ?? 0.12;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    shape(ctx, [[840, 470], [840 + 90 * crack, 480], [840 + 90 * crack, 1020], [840, 1030]], 'rgba(255,170,80,0.9)', { seed: 61, lw: 0 });
    glow(ctx, 860, 760, 260, '255,150,60', 0.28);
    ctx.restore();
    shape(ctx, ell(1012, 760, 9, 9, 8), '#b79a52', { seed: 62, lw: 2.5 });
    txt(ctx, 'BEHRENS', 940, 560, { size: 22, fam: 'Inter', weight: 800, color: '#d9c9a8', align: 'center' });
    // Lichtschalter mit Leuchtpunkt (Treppenhaus-Timer)
    shape(ctx, rect(250, 740, 34, 52), '#cfcab8', { seed: 70, lw: 3 });
    glow(ctx, 267, 766, 26, '255,90,40', 0.9);
    // Deckenlampe: kalt, flackert
    const fl = 0.75 + 0.25 * Math.sin(t * 37) * Math.sin(t * 11.3);
    shape(ctx, ell(540, 300, 110, 30, 18), '#e8ecd2', { seed: 80, lw: 3 });
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, 540, 340, 900, '170,210,170', 0.22 * fl); ctx.restore();
    // Kritzel-Schatten (Schraffur) in den Ecken
    ctx.strokeStyle = 'rgba(10,12,11,0.35)'; ctx.lineWidth = 3;
    for (let i = 0; i < 26; i++) { const x = 20 + i * 11; ctx.beginPath(); ctx.moveTo(x, 1300 + jit(90, i, 30)); ctx.lineTo(x + 90, 1900); ctx.stroke(); }
  }

  // ---------- der Nachtbote (Füße = Ursprung) ----------
  function bote(ctx, t, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    shape(ctx, [[-170, 0], [-150, -520], [150, -520], [170, 0]], '#1e2430', { seed: 101 });              // Regenjacke dunkel
    shape(ctx, [[-150, -520], [-120, -760], [120, -760], [150, -520]], '#1e2430', { seed: 102 });
    // giftgrüne Reflektorweste
    shape(ctx, [[-135, -200], [-118, -730], [-40, -760], [0, -600], [40, -760], [118, -730], [135, -200]], '#9BE22F', { seed: 103 });
    for (const yy of [-330, -430]) shape(ctx, rect(-130, yy, 260, 30), '#E9F2F0', { seed: 104 + yy, lw: 3 });
    // Kapuze tief, Gesicht nur Schatten
    shape(ctx, ell(0, -880, 120, 140, 20), '#161b24', { seed: 105 });
    shape(ctx, ell(0, -858, 78, 92, 18), '#06070a', { seed: 106, lw: 2 });
    // zwei winzige Reflexe statt Augen
    ctx.fillStyle = 'rgba(200,230,210,0.7)'; ctx.fillRect(-30, -872, 7, 4); ctx.fillRect(22, -872, 7, 4);
    ctx.restore();
  }
  function paket(ctx, x, y, s, rot, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    shape(ctx, [[-200, -130], [200, -130], [200, 130], [-200, 130]], '#B98A55', { seed: 121 });
    shape(ctx, [[-200, -130], [-150, -175], [250, -175], [200, -130]], '#C99B66', { seed: 122 });
    shape(ctx, [[200, -130], [250, -175], [250, 85], [200, 130]], '#9C7344', { seed: 123 });
    if (!o.open) {
      // rotes X-Klebeband
      ctx.save(); ctx.globalAlpha = 0.95;
      shape(ctx, [[-200, -110], [-170, -130], [200, 110], [170, 130]], '#D63A2F', { seed: 124, lw: 2.5 });
      shape(ctx, [[200, -110], [170, -130], [-200, 110], [-170, 130]], '#D63A2F', { seed: 125, lw: 2.5 });
      ctx.restore();
    }
    if (o.label) {
      shape(ctx, rect(-170, 10, 210, 100), '#F4F1E6', { seed: 126, lw: 3 });
      txt(ctx, 'ABSENDER:', -160, 44, { size: 20, fam: 'Inter', weight: 800, color: '#333' });
      txt(ctx, 'DU', -160, 82, { size: 34, fam: 'Inter', weight: 800, color: '#C62B22' });
      txt(ctx, 'MORGEN 23:47', -160, 104, { size: 17, fam: 'Inter', weight: 800, color: '#333' });
    }
    ctx.restore();
  }

  // ---------- Fischauge (wie Etage 0, stärker gekrümmt für den Türspion) ----------
  let SRC = null, SX = null, MAP = null, IMG = null, MW = 0, MH = 0;
  function lens(ctx, t, drawWorld, a = 0.62, k = 0.55) {
    const cv = ctx.canvas, w = cv.width, h = cv.height;
    if (!SRC || MW !== w || MH !== h) {
      SRC = document.createElement('canvas'); SRC.width = w; SRC.height = h; SX = SRC.getContext('2d', { willReadFrequently: true });
      MW = w; MH = h; MAP = new Int32Array(w * h); IMG = ctx.createImageData(w, h);
      const cx = w / 2, cy = h * 0.42, R = Math.hypot(w / 2, h / 2);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x - cx) / R, dy = (y - cy) / R, f = a + k * (dx * dx + dy * dy);
        const sx = Math.round(cx + dx * R * f), sy = Math.round(cy + dy * R * f);
        MAP[y * w + x] = sx >= 0 && sy >= 0 && sx < w && sy < h ? sy * w + sx : -1;
      }
    }
    SX.setTransform(G.scale, 0, 0, G.scale, 0, 0); SX.fillStyle = '#000'; SX.fillRect(0, 0, W, H);
    drawWorld(SX, t);
    const src = new Uint32Array(SX.getImageData(0, 0, w, h).data.buffer), out = new Uint32Array(IMG.data.buffer);
    for (let i = 0; i < out.length; i++) { const j = MAP[i]; out[i] = j < 0 ? 0xff000000 : src[j]; }
    ctx.putImageData(IMG, 0, 0);
  }

  // ---------- Szene 1: Blick durch den Türspion ----------
  function spionWorld(ctx, t) {
    stairwell(ctx, t, { crack: 0.12 });
    bote(ctx, t, 540, 1420, 0.74);
    // er hält dir das Paket auf Brusthöhe hin, Etikett nach vorn – Kapuze bleibt sichtbar
    paket(ctx, 548, 1010, 0.62, -0.05, { label: true });
    shape(ctx, ell(418, 1040, 30, 26, 12), '#11151c', { seed: 130 });       // Handschuhe
    shape(ctx, ell(690, 1000, 30, 26, 12), '#11151c', { seed: 131 });
  }
  function doorMask(ctx) {
    // deine Wohnungstür von innen, nur das runde Spionloch ist frei
    const cx = 540, cy = 806, r = 470;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = '#2a1f17'; ctx.fill('evenodd'); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, r, 0, Math.PI * 2, true); ctx.clip('evenodd');
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    for (let i = 0; i < 40; i++) { const x = i * 28 + jit(300, i, 8); ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 20, 600, x - 20, 1200, x + 10, H); ctx.stroke(); }
    const g = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.25); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    shape(ctx, ell(cx, cy, r, r, 48), null, { seed: 310, lw: 9 });
    shape(ctx, ell(cx, cy, r + 26, r + 26, 48), null, { seed: 311, lw: 4 });
    // deine Hand flach an der Tür (unten links)
    shape(ctx, [[-60, 1920], [-40, 1460], [140, 1420], [230, 1920]], '#3c3f49', { seed: 320 });
    shape(ctx, ell(110, 1470, 95, 70, 16, -0.2), '#e8b996', { seed: 321 });
    for (let i = 0; i < 4; i++) shape(ctx, ell(48 + i * 42, 1370 - (i === 1 || i === 2 ? 22 : 0), 20, 62, 12, -0.12), '#e8b996', { seed: 322 + i, lw: 3.5 });
  }

  // ---------- Szene 2: Türspalt – der Bote ist weg, im Paket liegt DEIN Schlüssel ----------
  function spaltWorld(ctx, t) {
    ctx.save(); ctx.translate(-330, 0);
    stairwell(ctx, t, { crack: 0.9 });
    // Behrens in ihrer Tür: gelber Morgenmantel, Lockenwickler, riesiger Schlüsselbund
    const x = 900, y = 1040, s = 0.72;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    shape(ctx, [[-110, 0], [-95, -380], [95, -380], [110, 0]], '#8a7322', { seed: 401 });
    ln(ctx, [0, -380], [0, -40], 402, 3);
    shape(ctx, ell(0, -460, 70, 80, 18), '#9c7c66', { seed: 403 });
    shape(ctx, ell(18, -440, 48, 52, 14), 'rgba(20,14,10,0.45)', { seed: 409, lw: 0 });
    for (let i = 0; i < 5; i++) shape(ctx, rect(-62 + i * 26, -560, 22, 34), ['#F28AB0', '#9FD3F0', '#F28AB0', '#9FD3F0', '#F28AB0'][i], { seed: 404 + i, lw: 2.5 });
    for (const ex of [-26, 26]) { shape(ctx, ell(ex, -468, 11, 11, 10), '#f4efe2', { seed: 410 + ex, lw: 2.5 }); shape(ctx, ell(ex - 4, -468, 4, 4, 8), '#141210', { seed: 411 + ex, lw: 0 }); }
    shape(ctx, [[-40, -428], [-20, -416], [0, -413], [20, -416], [40, -428]], null, { seed: 412, lw: 4, close: false });   // zu breites Lächeln
    // ausgestreckter Arm, zeigt auf dich
    shape(ctx, [[-80, -330], [-260, -300], [-262, -262], [-80, -280]], '#8a7322', { seed: 413 });
    shape(ctx, [[-262, -300], [-330, -292], [-330, -276], [-262, -262]], '#9c7c66', { seed: 414, lw: 3 });
    for (let i = 0; i < 7; i++) { ctx.save(); ctx.translate(60 + i * 9, -190 + (i % 3) * 14); ctx.rotate(0.3 * (i - 3)); shape(ctx, rect(-4, 0, 8, 46), '#c9b36a', { seed: 420 + i, lw: 2 }); ctx.restore(); }
    shape(ctx, ell(80, -200, 34, 34, 14), null, { seed: 430, lw: 5 });
    ctx.restore();
    ctx.restore();
  }
  function spaltFg(ctx, t) {
    // deine Tür links im Bild, nur ein Spalt offen; Kette vorgelegt
    shape(ctx, [[-80, -60], [330, -60], [300, 1980], [-80, 1980]], '#2a1f17', { seed: 501 });
    shape(ctx, [[W - 120, -60], [W + 80, -60], [W + 80, 1980], [W - 150, 1980]], '#24201b', { seed: 502 });
    ln(ctx, [300, 1000], [560, 1060], 503, 6); ln(ctx, [560, 1060], [W - 140, 1030], 504, 6);   // Türkette
    // deine Hand hält das offene Paket
    shape(ctx, [[240, 1920], [300, 1560], [520, 1520], [560, 1920]], '#3c3f49', { seed: 510 });
    paket(ctx, 560, 1440, 1.25, 0.08, { open: true });
    // darin: dein Schlüssel mit rotem Anhänger „WHG 3“
    ctx.save(); ctx.translate(560, 1400); ctx.rotate(-0.4);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, 0, 0, 220, '255,230,160', 0.35); ctx.restore();
    shape(ctx, ell(-60, 0, 30, 30, 14), null, { seed: 520, lw: 7 });
    shape(ctx, [[-30, -10], [140, -10], [140, 6], [116, 6], [116, 28], [96, 28], [96, 6], [-30, 10]], '#C8CCD2', { seed: 521, lw: 3 });
    shape(ctx, rect(-170, -40, 90, 70), '#D63A2F', { seed: 522, lw: 3 });
    txt(ctx, 'WHG 3', -125, 4, { size: 22, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
    ctx.restore();
    shape(ctx, ell(330, 1560, 48, 70, 14, 0.3), '#e8b996', { seed: 530 });
    shape(ctx, ell(372, 1468, 22, 44, 10, 0.5), '#e8b996', { seed: 532, lw: 3.5 });
    shape(ctx, [[760, 1920], [770, 1640], [880, 1620], [900, 1920]], '#3c3f49', { seed: 511 });
    shape(ctx, ell(800, 1600, 50, 70, 14, -0.3), '#e8b996', { seed: 531 });
    shape(ctx, ell(760, 1500, 22, 44, 10, -0.5), '#e8b996', { seed: 533, lw: 3.5 });
  }

  // ---------- Overlays (nicht gekrümmt) ----------
  function hud(ctx, t, scene) {
    ctx.fillStyle = 'rgba(12,12,14,0.85)'; ctx.beginPath(); ctx.roundRect(70, 236, 420, 50, 25); ctx.fill();
    txt(ctx, 'NACH 22 UHR · HORROR', 280, 270, { size: 24, fam: 'Inter', weight: 800, color: '#9BE22F', align: 'center' });
    // Uhr wie ein Radiowecker
    ctx.fillStyle = 'rgba(12,12,14,0.85)'; ctx.beginPath(); ctx.roundRect(640, 230, 300, 110, 20); ctx.fill();
    txt(ctx, scene === 1 ? '23:47' : '23:48', 790, 315, { size: 82, fam: 'Bungee', weight: 400, color: '#FF3B30', align: 'center' });
    ctx.fillStyle = 'rgba(12,12,14,0.85)'; ctx.beginPath(); ctx.roundRect(70, 300, 420, 50, 25); ctx.fill();
    txt(ctx, scene === 1 ? 'LICHT AUS IN 00:00:25' : 'LICHT AUS IN 00:00:09', 280, 334, { size: 24, fam: 'Inter', weight: 800, color: '#FFFFFF', align: 'center' });
  }
  function hook(ctx) {
    txt(ctx, 'DU HAST NICHTS BESTELLT.', 510, 1390, { size: 60, fam: 'Bungee', weight: 400, color: '#FFFFFF', align: 'center', stroke: '#111', strokeW: 12 });
    txt(ctx, 'DER ABSENDER BIST DU.', 510, 1480, { size: 66, fam: 'Bungee', weight: 400, color: '#FFD23F', align: 'center', stroke: '#111', strokeW: 12 });
  }
  function sub2(ctx) {
    txt(ctx, 'MACH NICHT', 510, 1180, { size: 80, fam: 'Bungee', weight: 400, color: '#E8C33A', align: 'center', stroke: '#111', strokeW: 12 });
    txt(ctx, 'AUF.', 510, 1270, { size: 80, fam: 'Bungee', weight: 400, color: '#E8C33A', align: 'center', stroke: '#111', strokeW: 12 });
  }

  Studio.film({
    post: { vignette: 0.6, grain: 0.09, paper: 0 },
    fadeOut: 0,
    draw(ctx, t) {
      BF = Math.floor(t * 6);
      if (t < S.ev.spalt) {
        lens(ctx, t, spionWorld);
        ctx.setTransform(G.scale, 0, 0, G.scale, 0, 0);
        doorMask(ctx); hud(ctx, t, 1); hook(ctx);
      } else {
        lens(ctx, t, spaltWorld, 0.82, 0.22);
        ctx.setTransform(G.scale, 0, 0, G.scale, 0, 0);
        spaltFg(ctx, t); hud(ctx, t, 2); sub2(ctx);
      }
    },
  });
})();
