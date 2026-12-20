// TÜR 4 – Part 1 · Nightnotes · prozedurale 3D-Szene (three.js)
// Alles deterministisch: renderAt(t) zeichnet exakt den Frame zur Zeit t (Sekunden).
import * as THREE from 'three';
import { RoundedBoxGeometry } from './node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';

const TL = await (await fetch('timeline.json')).json();
const W = 1080, H = 1920;

// ---------- Helfer ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => x * x * (3 - 2 * x);
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (t, a, b) => smooth(seg(t, a, b));
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(4711);
// glattes, deterministisches "Handkamera"-Rauschen
const wob = (t, s = 1) => (Math.sin(t * 1.7 * s + 1.3) * 0.5 + Math.sin(t * 2.9 * s + 0.4) * 0.3 + Math.sin(t * 5.3 * s + 2.1) * 0.2);
// Keyframe-Interpolation [[t, value], ...] (value: Zahl oder Array)
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) {
      const k = smooth((t - t0) / (t1 - t0));
      return Array.isArray(v0) ? v0.map((x, j) => lerp(x, v1[j], k)) : lerp(v0, v1, k);
    }
  }
  return keys[keys.length - 1][1];
}

// ---------- Renderer ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0d14);
const camera = new THREE.PerspectiveCamera(72, W / H, 0.02, 60);
scene.add(camera);

// ---------- Materialien ----------
function makeGrad(steps) {
  const d = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
const GRAD = makeGrad([70, 135, 200, 255]);
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o });
const outlineCache = {};
function outlineMat(th) {
  const key = th.toFixed(4);
  if (outlineCache[key]) return outlineCache[key];
  const m = new THREE.MeshBasicMaterial({ color: 0x16110d, side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${key};`); };
  m.customProgramCacheKey = () => 'ol' + key;
  return (outlineCache[key] = m);
}
function ol(mesh, th = 0.006) { const o = new THREE.Mesh(mesh.geometry, outlineMat(th)); mesh.add(o); return mesh; }
function mesh(geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, outline = 0, shadow = true, recv = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  m.castShadow = shadow; m.receiveShadow = recv;
  if (outline) ol(m, outline);
  return m;
}
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const noiseFill = (g, w, h, base, amp, n = 4000) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = (rnd() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3); }
};

// Texturen
const texWood = canvasTex(512, 512, (g, w, h) => {
  const cols = ['#8a5a36', '#7d5130', '#93633d', '#835634', '#7a4e2d'];
  const pw = w / 4;
  for (let i = 0; i < 4; i++) {
    let y = -rnd() * 200;
    while (y < h) { const len = 180 + rnd() * 200; g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(i * pw, y, pw, len);
      for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(40,20,8,${0.08 + rnd() * 0.1})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); const xx = i * pw + rnd() * pw; g.moveTo(xx, y); g.bezierCurveTo(xx + 6, y + len * .3, xx - 6, y + len * .6, xx + 3, y + len); g.stroke(); }
      g.fillStyle = 'rgba(30,15,5,.55)'; g.fillRect(i * pw, y, pw, 3); y += len; }
    g.fillStyle = 'rgba(30,15,5,.6)'; g.fillRect(i * pw, 0, 3, h);
  }
}, [1.2, 5]);
const texWall = canvasTex(512, 512, (g, w, h) => noiseFill(g, w, h, '#e6d8c0', 0.06, 9000), [2, 2]);
const texWallBlue = canvasTex(512, 512, (g, w, h) => noiseFill(g, w, h, '#8ea3b5', 0.07, 9000), [2, 2]);
const texKnit = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2f5b3e'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 8, 0, 3, h); }
  for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(0, y, w, 2); }
}, [3, 3]);
const texHoodie = canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#1f5f66', 0.08, 3000), [2, 2]);
const texCard = canvasTex(512, 512, (g, w, h) => {
  noiseFill(g, w, h, '#b7895a', 0.08, 5000);
  g.fillStyle = 'rgba(210,190,150,.85)'; g.fillRect(0, h * 0.44, w, h * 0.12); // Klebeband
  g.fillStyle = '#3a2a1a'; g.font = 'bold 44px Inter'; g.fillText('ZIMMER', 60, 120); g.font = 'bold 30px Inter'; g.fillText('ZERBRECHLICH ↑', 60, 400);
});
const texTiles = canvasTex(512, 512, (g, w, h) => {
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#5d6670' : '#6c7580'; g.fillRect(i * 64, j * 64, 64, 64); }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
}, [3, 3]);
const texMoon = canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#fff7e0'; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2a50'; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#ffc83a'; g.beginPath(); g.arc(120, 130, 72, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff7e0'; g.beginPath(); g.arc(150, 112, 64, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2a2a50'; g.beginPath(); g.arc(88, 120, 6, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2a50'; g.lineWidth = 5; g.beginPath(); g.arc(96, 150, 14, 0.3, 1.9); g.stroke();
  const star = (x, y, r) => { g.fillStyle = '#ffc83a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); };
  star(190, 70, 20); star(200, 170, 14);
});
const texRules = canvasTex(512, 640, (g, w, h) => {
  g.fillStyle = '#fbf7ea'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b9d3ea'; g.lineWidth = 2; for (let y = 120; y < h; y += 70) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#1b2a4a'; g.font = '900 66px Inter'; g.save(); g.translate(60, 95); g.rotate(-0.02); g.fillText('WG-REGELN', 0, 0); g.restore();
  g.font = '700 44px Inter';
  g.save(); g.translate(46, 220); g.rotate(0.01); g.fillText('1. Spülen', 0, 0); g.restore();
  g.save(); g.translate(46, 330); g.rotate(-0.012); g.fillText('2. Kein Besuch', 0, 0); g.fillText('    nach 22 Uhr', 0, 52); g.restore();
  g.fillStyle = '#c4161c'; g.font = '900 50px Inter';
  g.save(); g.translate(40, 520); g.rotate(-0.025); g.fillText('3. TÜR 4', 0, 0); g.fillText('    BLEIBT ZU.', 0, 60);
  g.strokeStyle = '#c4161c'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 80); g.bezierCurveTo(140, 92, 300, 70, 420, 86); g.stroke(); g.restore();
});
const texPhoto = canvasTex(256, 300, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#9ec6dc'; g.fillRect(16, 16, w - 32, 220);
  g.fillStyle = '#d9a3b0'; g.beginPath(); g.ellipse(128, 250, 80, 90, 0, Math.PI, 0); g.fill(); // Strickjacke
  g.fillStyle = '#f0c8a8'; g.beginPath(); g.arc(128, 120, 46, 0, 7); g.fill();
  g.fillStyle = '#f4f4f4'; g.beginPath(); g.arc(128, 104, 50, Math.PI, 0); g.fill(); g.fillRect(78, 100, 16, 50); g.fillRect(162, 100, 16, 50);
  g.strokeStyle = '#333'; g.lineWidth = 4; g.beginPath(); g.arc(112, 122, 12, 0, 7); g.stroke(); g.beginPath(); g.arc(144, 122, 12, 0, 7); g.stroke();
  g.fillStyle = '#333'; g.font = '700 24px Inter'; g.fillText('Mama ♥', 80, 286);
});
const texNote = canvasTex(512, 380, (g, w, h) => {
  noiseFill(g, w, h, '#f3ecd6', 0.05, 2500);
  g.strokeStyle = 'rgba(120,100,70,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2 + 4, h); g.stroke(); // Knick
  g.fillStyle = '#2a2622';
  const shaky = (txt, x, y, size) => { let cx = x; for (const ch of txt) { g.save(); g.translate(cx, y + (rnd() - .5) * 10); g.rotate((rnd() - .5) * 0.22); g.font = `900 ${size * (0.92 + rnd() * .16)}px Inter`; g.fillText(ch, 0, 0); const wch = g.measureText(ch).width; g.restore(); cx += wch + 4; } };
  shaky('HILF MIR.', 70, 150, 76); shaky('ER SCHLÄFT.', 30, 290, 70);
});
const texLock = canvasTex(300, 620, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b2350'); gr.addColorStop(1, '#05060f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,240,200,.9)'; g.beginPath(); g.arc(210, 430, 40, 0, 7); g.fill(); g.fillStyle = '#0b1030'; g.beginPath(); g.arc(228, 418, 36, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '600 24px Inter'; g.fillText('So., 21. Dezember', w / 2, 90);
  g.font = '800 92px Inter'; g.fillText('03:12', w / 2, 190);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(60, 560, 30, 0, 7); g.fill(); g.beginPath(); g.arc(240, 560, 30, 0, 7); g.fill();
});
const texNameplate = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#d8c28a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2010'; g.font = '800 46px Inter'; g.textAlign = 'center'; g.fillText('KRANZ', w / 2, 64); });

// Grundmaterialien
const M = {
  wood: toon(0xffffff, { map: texWood }),
  wall: toon(0xffffff, { map: texWall }),
  wainscot: toon(0xb9c4a8),
  ceiling: toon(0xefe6d6),
  door: toon(0xf4f1ea),
  frame: toon(0xe9e3d6),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.85, roughness: 0.32 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc8a24a, metalness: 0.9, roughness: 0.3 }),
  dark: toon(0x1c1a1a),
  blueWall: toon(0xffffff, { map: texWallBlue }),
  tiles: toon(0xffffff, { map: texTiles }),
  skin: toon(0xdca687),
  skinDark: toon(0xd49e82),
  glove: toon(0xffd21a, { emissive: 0x000000 }),
  knit: toon(0xffffff, { map: texKnit }),
  pants: toon(0x7c7f87),
  sock: toon(0xf2f2f2),
  slide: toon(0x222222),
  hair: toon(0xa47e3c),
  eyeW: toon(0xffffff),
  iris: toon(0x55728c),
  pupil: new THREE.MeshBasicMaterial({ color: 0x0d0d0d }),
  hl: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  mouth: toon(0x4a1717),
  lip: toon(0x8e4a40),
  teeth: toon(0xffffff),
  hoodie: toon(0xffffff, { map: texHoodie }),
  jeans: toon(0x2e3a52),
  shoe: toon(0xe8e8e8),
  card: toon(0x8a6a4a, { map: texCard }),
  nurse: toon(0x6fb0d6),
  fridge: toon(0xf2f4f5),
  cabinet: toon(0x6f8f7a),
  counter: toon(0xd8cbb5),
  sofa: toon(0x7a4b5a),
  blanket: toon(0x55606a),
  pillow: toon(0xe7e0d2),
  rug: toon(0x8d3d3d),
  bed: toon(0xd5d0c6),
  phoneCase: toon(0xa8d4ff),
  red: toon(0xd7263d),
};

// ---------- Licht ----------
const hemi = new THREE.HemisphereLight(0xfff1de, 0x3a2c22, 1.0); scene.add(hemi);
function plight(c, i, x, y, z, dist = 9) { const l = new THREE.PointLight(c, i, dist, 2); l.position.set(x, y, z); scene.add(l); return l; }
const lampA = plight(0xffd7a0, 8, 0, 2.55, -1.4);
const lampC = plight(0xffd7a0, 8, 0, 2.55, -7.4);
const keySpot = new THREE.SpotLight(0xffe2b8, 30, 12, 1.05, 0.6, 2); keySpot.position.set(0, 2.7, -4.4); keySpot.target.position.set(0, 0, -5.2);
keySpot.castShadow = true; keySpot.shadow.mapSize.set(1024, 1024); keySpot.shadow.bias = -0.0008; scene.add(keySpot, keySpot.target);
const stairLight = plight(0x9cc8ff, 4, 0.6, 2.7, 3.2, 8);
const kitchenLight = plight(0xfff0d8, 9, -2.3, 2.5, -2.0, 7);
const readLamp = plight(0xffb066, 0, 2.3, 1.45, -7.9, 7);
const moonLight = plight(0x5a7cff, 0, 3.2, 1.8, -8.9, 6);
const roomLight = plight(0xffe4c0, 5, 2.2, 2.4, -3.2, 6);
const flash = new THREE.SpotLight(0xeaf2ff, 0, 14, 0.5, 0.75, 1.6);
flash.castShadow = true; flash.shadow.mapSize.set(1024, 1024); flash.shadow.bias = -0.0006;
camera.add(flash); flash.position.set(-0.08, -0.08, -0.12); camera.add(flash.target); flash.target.position.set(0.0, -0.05, -2);
const handFill = new THREE.PointLight(0xbcd0ff, 0, 1.4, 2); handFill.position.set(0, 0.15, 0.05); camera.add(handFill);
const floorSpot = new THREE.SpotLight(0xcfe0ff, 0, 6, 0.5, 0.6, 1.5); floorSpot.position.set(0.15, 0.06, -8.25); floorSpot.target.position.set(1.0, 1.7, -7.4); scene.add(floorSpot, floorSpot.target);

// ---------- Welt ----------
const world = new THREE.Group(); scene.add(world);
const HALL_W = 1.8, HALL_H = 2.8, HALL_END = -9.0;
// Wand entlang Z mit Öffnungen: openings = [[zCenter, width], ...]
function wallZ(x, z0, z1, openings, mat = M.wall, inward = 1) {
  const g = new THREE.Group();
  const cuts = openings.map(([c, w]) => [c + w / 2, c - w / 2]).sort((a, b) => b[0] - a[0]);
  let cur = z0; const parts = [];
  for (const [a, b] of cuts) { parts.push([cur, a]); cur = b; } parts.push([cur, z1]);
  for (const [a, b] of parts) { const len = a - b; if (len <= 0.01) continue;
    g.add(mesh(new THREE.BoxGeometry(0.1, HALL_H, len), mat, { x, y: HALL_H / 2, z: (a + b) / 2, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.02, 0.95, len), M.wainscot, { x: x + inward * 0.055, y: 0.475, z: (a + b) / 2, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.04, 0.05, len), M.frame, { x: x + inward * 0.07, y: 0.97, z: (a + b) / 2, shadow: false })); }
  for (const [c, w] of openings) { g.add(mesh(new THREE.BoxGeometry(0.1, HALL_H - 2.1, w), mat, { x, y: 2.1 + (HALL_H - 2.1) / 2, z: c, shadow: false }));
    // Zarge
    g.add(mesh(new THREE.BoxGeometry(0.16, 0.08, w + 0.16), M.frame, { x, y: 2.12, z: c, outline: 0.004 }));
    g.add(mesh(new THREE.BoxGeometry(0.16, 2.12, 0.08), M.frame, { x, y: 1.06, z: c + w / 2 + 0.04, outline: 0.004 }));
    g.add(mesh(new THREE.BoxGeometry(0.16, 2.12, 0.08), M.frame, { x, y: 1.06, z: c - w / 2 - 0.04, outline: 0.004 })); }
  world.add(g); return g;
}
function doorPanel(w = 0.86, h = 2.04, mat = M.door) {
  const g = new THREE.Group();
  const p = mesh(new RoundedBoxGeometry(w, h, 0.045, 2, 0.01), mat, { x: w / 2, y: h / 2, outline: 0.005 });
  g.add(p);
  // Kassetten
  for (const yy of [0.55, 1.45]) g.add(mesh(new THREE.BoxGeometry(w * 0.7, 0.62, 0.012), toon(0xe7e2d8), { x: w / 2, y: yy, z: 0.027, shadow: false }));
  const knob = mesh(new THREE.SphereGeometry(0.028, 16, 12), M.brass, { x: w - 0.08, y: 1.02, z: 0.05 }); g.add(knob);
  const knob2 = knob.clone(); knob2.position.z = -0.05; g.add(knob2);
  return g;
}
// Boden + Decke Flur
world.add(mesh(new THREE.PlaneGeometry(HALL_W, 9.4), M.wood, { rx: -Math.PI / 2, y: 0, z: -4.5, shadow: false }));
world.add(mesh(new THREE.PlaneGeometry(HALL_W, 9.4), M.ceiling, { rx: Math.PI / 2, y: HALL_H, z: -4.5, shadow: false }));
// Linke Wand: Küche (z=-2.0, offen), Bad (z=-4.6, Tür zu)
wallZ(-HALL_W / 2, 0, HALL_END, [[-2.0, 0.9]], M.wall, 1);
// Rechte Wand: dein Zimmer (z=-3.0, Tür offen), Wohnzimmer (z=-7.4, offen)
wallZ(HALL_W / 2, 0, HALL_END, [[-3.0, 0.9], [-7.4, 1.0]], M.wall, -1);
// Bad-Tür (geschlossen, an linker Wand)
{ const d = doorPanel(); d.rotation.y = Math.PI / 2; d.position.set(-HALL_W / 2 + 0.06, 0, -4.17); world.add(d);
  world.add(mesh(new THREE.BoxGeometry(0.06, 2.12, 1.02), M.frame, { x: -HALL_W / 2 + 0.06, y: 1.06, z: -4.6, outline: 0.004 })); }
// Zimmertür (offen, nach innen)
{ const d = doorPanel(); d.position.set(HALL_W / 2, 0, -2.57); d.rotation.y = -Math.PI * 0.62; world.add(d); }
// Lampen-Schirme
for (const z of [-1.4, -4.4, -7.4]) { world.add(mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.35), M.dark, { y: HALL_H - 0.17, z, shadow: false }));
  const shade = mesh(new THREE.SphereGeometry(0.14, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xfff4dc, { emissive: 0xffd59a, emissiveIntensity: 0.9, side: THREE.DoubleSide }), { y: HALL_H - 0.42, z, rx: 0, shadow: false });
  shade.rotation.x = Math.PI; shade.position.y = HALL_H - 0.28; shade.userData.lamp = true; world.add(shade); }
const lampShades = world.children.filter(c => c.userData.lamp);

// --- TÜR 4 (Ende des Flurs) ---
const endWall = mesh(new THREE.BoxGeometry(HALL_W, HALL_H, 0.1), M.wall, { y: HALL_H / 2, z: HALL_END - 0.05, shadow: false }); world.add(endWall);
world.add(mesh(new THREE.BoxGeometry(HALL_W, 0.95, 0.02), M.wainscot, { y: 0.475, z: HALL_END + 0.005, shadow: false }));
const door4 = new THREE.Group(); door4.position.set(-0.45, 0, HALL_END + 0.03); world.add(door4);
{ door4.add(doorPanel(0.9, 2.05));
  const fz = 0.03;
  door4.add(mesh(new THREE.BoxGeometry(1.06, 0.08, 0.08), M.frame, { x: 0.45, y: 2.09, z: fz, outline: 0.004 }));
  door4.add(mesh(new THREE.BoxGeometry(0.08, 2.13, 0.08), M.frame, { x: -0.04, y: 1.065, z: fz, outline: 0.004 }));
  door4.add(mesh(new THREE.BoxGeometry(0.08, 2.13, 0.08), M.frame, { x: 0.94, y: 1.065, z: fz, outline: 0.004 }));
  // Mond-Aufkleber
  door4.add(mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshToonMaterial({ map: texMoon, transparent: true, gradientMap: GRAD }), { x: 0.45, y: 1.58, z: 0.04, shadow: false }));
  // Schieberiegel
  door4.add(mesh(new THREE.BoxGeometry(0.2, 0.05, 0.02), M.metal, { x: 0.8, y: 1.25, z: 0.035 }));
  door4.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 12), M.metal, { x: 0.86, y: 1.25, z: 0.05, rz: Math.PI / 2 }));
  door4.add(mesh(new THREE.BoxGeometry(0.06, 0.07, 0.03), M.metal, { x: 1.0, y: 1.25, z: 0.04 }));
  // Vorhängeschloss
  const lock = new THREE.Group(); lock.position.set(0.95, 1.2, 0.075); door4.add(lock);
  lock.add(mesh(new RoundedBoxGeometry(0.07, 0.06, 0.025, 2, 0.008), M.brass, { y: -0.03, outline: 0.003 }));
  lock.add(mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16, Math.PI), M.metal, { y: 0.0 }));
  door4.userData.lock = lock;
  // Spalt unter der Tür (dunkel)
  door4.add(mesh(new THREE.PlaneGeometry(0.88, 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 }), { x: 0.45, y: 0.006, z: 0.03, shadow: false }));
}
// Glanzpunkt am Schloss (Szene 1)
const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(.25, 'rgba(255,230,160,.6)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,255,240,.9)'; g.fillRect(30, 0, 4, 64); g.fillRect(0, 30, 64, 4); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
glint.position.set(0.5, 1.19, HALL_END + 0.12); glint.scale.set(0.16, 0.16, 1); world.add(glint);

// --- Eingang + Treppenhaus (z > 0) ---
{ const fw = new THREE.Group(); world.add(fw);
  fw.add(mesh(new THREE.BoxGeometry(0.45, HALL_H, 0.12), M.wall, { x: -0.69, y: HALL_H / 2, z: 0.05, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(0.45, HALL_H, 0.12), M.wall, { x: 0.69, y: HALL_H / 2, z: 0.05, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(0.95, HALL_H - 2.1, 0.12), M.wall, { y: 2.1 + 0.35, z: 0.05, shadow: false }));
  // Treppenhausseite (blau)
  fw.add(mesh(new THREE.BoxGeometry(3.2, HALL_H, 0.02), M.blueWall, { x: -2.1, y: HALL_H / 2, z: 0.12, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(3.2, HALL_H, 0.02), M.blueWall, { x: 2.1, y: HALL_H / 2, z: 0.12, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(1.0, 0.7, 0.02), M.blueWall, { y: 2.45, z: 0.12, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(1.1, 0.09, 0.1), toon(0x5a3a28), { y: 2.12, z: 0.13, outline: 0.004 }));
  fw.add(mesh(new THREE.BoxGeometry(0.09, 2.12, 0.1), toon(0x5a3a28), { x: -0.52, y: 1.06, z: 0.13, outline: 0.004 }));
  fw.add(mesh(new THREE.BoxGeometry(0.09, 2.12, 0.1), toon(0x5a3a28), { x: 0.52, y: 1.06, z: 0.13, outline: 0.004 }));
  fw.add(mesh(new THREE.PlaneGeometry(0.2, 0.075), toon(0xffffff, { map: texNameplate }), { x: 0.78, y: 1.45, z: 0.135, shadow: false }));
  fw.add(mesh(new THREE.PlaneGeometry(6, 5), M.tiles, { rx: -Math.PI / 2, y: 0, z: 2.5, shadow: false }));
  fw.add(mesh(new THREE.PlaneGeometry(6, 5), toon(0xc9d2da), { rx: Math.PI / 2, y: 2.9, z: 2.5, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(0.02, HALL_H + 0.2, 5), M.blueWall, { x: -2.2, y: 1.5, z: 2.5, shadow: false }));
  // Geländer
  for (let i = 0; i < 9; i++) fw.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.95), M.dark, { x: 1.0 + i * 0.12, y: 0.47, z: 1.6, shadow: false }));
  fw.add(mesh(new THREE.BoxGeometry(1.2, 0.06, 0.08), toon(0x5a3a28), { x: 1.5, y: 0.97, z: 1.6 }));
  // Neonröhre
  fw.add(mesh(new THREE.BoxGeometry(0.9, 0.05, 0.08), toon(0xe8f4ff, { emissive: 0xcfe6ff, emissiveIntensity: 1.2 }), { y: 2.86, z: 2.0, shadow: false }));
  // Fußmatte
  fw.add(mesh(new THREE.BoxGeometry(0.8, 0.015, 0.5), toon(0x6b4a2a), { y: 0.008, z: 0.55 }));
}
const frontDoor = doorPanel(0.95, 2.08, toon(0x6b4630)); frontDoor.position.set(-0.475, 0, 0.06); world.add(frontDoor);

// --- Küche (links, z -0.9 .. -3.3) ---
{ const k = new THREE.Group(); world.add(k);
  k.add(mesh(new THREE.PlaneGeometry(2.8, 2.6), toon(0xd9d2c4), { rx: -Math.PI / 2, x: -2.3, y: 0.001, z: -2.1, shadow: false }));
  k.add(mesh(new THREE.PlaneGeometry(2.8, 2.6), M.ceiling, { rx: Math.PI / 2, x: -2.3, y: HALL_H, z: -2.1, shadow: false }));
  k.add(mesh(new THREE.BoxGeometry(2.8, HALL_H, 0.1), M.wall, { x: -2.3, y: HALL_H / 2, z: -3.4, shadow: false }));
  k.add(mesh(new THREE.BoxGeometry(2.8, HALL_H, 0.1), M.wall, { x: -2.3, y: HALL_H / 2, z: -0.8, shadow: false }));
  k.add(mesh(new THREE.BoxGeometry(0.1, HALL_H, 2.6), M.wall, { x: -3.7, y: HALL_H / 2, z: -2.1, shadow: false }));
  // Kühlschrank an der Rückwand
  const fr = new THREE.Group(); fr.position.set(-2.55, 0, -3.05); k.add(fr);
  fr.add(mesh(new RoundedBoxGeometry(0.66, 1.85, 0.62, 3, 0.05), M.fridge, { y: 0.925, outline: 0.006 }));
  fr.add(mesh(new THREE.BoxGeometry(0.6, 0.006, 0.02), toon(0xbfc5c9), { y: 1.25, z: 0.315, shadow: false }));
  fr.add(mesh(new THREE.BoxGeometry(0.03, 0.45, 0.04), M.metal, { x: 0.26, y: 1.5, z: 0.34 }));
  fr.add(mesh(new THREE.PlaneGeometry(0.2, 0.25), toon(0xffffff, { map: texRules }), { x: -0.04, y: 1.5, z: 0.313, rz: 0.03, shadow: false }));
  fr.add(mesh(new THREE.SphereGeometry(0.016, 12, 8), M.red, { x: -0.04, y: 1.615, z: 0.322 }));
  fr.add(mesh(new THREE.PlaneGeometry(0.09, 0.105), toon(0xffffff, { map: texPhoto }), { x: 0.17, y: 1.62, z: 0.313, rz: -0.12, shadow: false }));
  fr.add(mesh(new THREE.SphereGeometry(0.012, 12, 8), toon(0x2a6df4), { x: 0.17, y: 1.67, z: 0.321 }));
  fr.add(mesh(new THREE.BoxGeometry(0.06, 0.04, 0.01), toon(0xffb000), { x: -0.2, y: 1.15, z: 0.318 }));
  // Zeile
  for (let i = 0; i < 3; i++) { k.add(mesh(new THREE.BoxGeometry(0.6, 0.86, 0.6), M.cabinet, { x: -1.6 - i * 0.62 + 1.5 - 1.5, y: 0.43, z: -3.05, outline: 0.004 })); }
  k.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), M.dark, { x: -10 })); // Platzhalter
  k.add(mesh(new THREE.BoxGeometry(0.62, 0.86, 1.8), M.cabinet, { x: -3.33, y: 0.43, z: -1.9, outline: 0.004 }));
  k.add(mesh(new THREE.BoxGeometry(0.66, 0.04, 1.84), M.counter, { x: -3.33, y: 0.88, z: -1.9 }));
  k.add(mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 20), toon(0xf2f2f2), { x: -3.3, y: 0.99, z: -1.5 })); // Topf
  k.add(mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 16), toon(0xffd21a), { x: -3.3, y: 0.95, z: -2.3 })); // Tasse
}
// --- Dein Zimmer (rechts, z -2.3 .. -4.0) ---
{ const r = new THREE.Group(); world.add(r);
  r.add(mesh(new THREE.PlaneGeometry(2.8, 1.9), M.wood, { rx: -Math.PI / 2, x: 2.3, y: 0.001, z: -3.15, shadow: false }));
  r.add(mesh(new THREE.BoxGeometry(2.8, HALL_H, 0.1), M.wall, { x: 2.3, y: HALL_H / 2, z: -4.1, shadow: false }));
  r.add(mesh(new THREE.BoxGeometry(2.8, HALL_H, 0.1), M.wall, { x: 2.3, y: HALL_H / 2, z: -2.2, shadow: false }));
  r.add(mesh(new THREE.BoxGeometry(0.1, HALL_H, 1.9), M.wall, { x: 3.7, y: HALL_H / 2, z: -3.15, shadow: false }));
  r.add(mesh(new THREE.PlaneGeometry(2.8, 1.9), M.ceiling, { rx: Math.PI / 2, x: 2.3, y: HALL_H, z: -3.15, shadow: false }));
  r.add(mesh(new RoundedBoxGeometry(1.0, 0.35, 1.9, 2, 0.05), M.bed, { x: 3.1, y: 0.2, z: -3.15, outline: 0.004 }));
  for (let i = 0; i < 2; i++) r.add(mesh(new THREE.BoxGeometry(0.45, 0.35, 0.4), M.card, { x: 1.4 + i * 0.5, y: 0.18 + i * 0.36, z: -3.6, ry: i * 0.3, outline: 0.004 }));
}
// --- Wohnzimmer (rechts, z -6.6 .. -9.2) ---
const living = new THREE.Group(); world.add(living);
{ const L = living;
  L.add(mesh(new THREE.PlaneGeometry(3.2, 2.8), M.wood, { rx: -Math.PI / 2, x: 2.5, y: 0.001, z: -7.8, shadow: false }));
  L.add(mesh(new THREE.PlaneGeometry(3.2, 2.8), M.ceiling, { rx: Math.PI / 2, x: 2.5, y: HALL_H, z: -7.8, shadow: false }));
  L.add(mesh(new THREE.BoxGeometry(3.2, HALL_H, 0.1), M.wall, { x: 2.5, y: HALL_H / 2, z: -9.2, shadow: false }));
  L.add(mesh(new THREE.BoxGeometry(3.2, HALL_H, 0.1), M.wall, { x: 2.5, y: HALL_H / 2, z: -6.4, shadow: false }));
  L.add(mesh(new THREE.BoxGeometry(0.1, HALL_H, 2.8), M.wall, { x: 4.1, y: HALL_H / 2, z: -7.8, shadow: false }));
  L.add(mesh(new THREE.BoxGeometry(1.8, 0.01, 1.3), M.rug, { x: 2.4, y: 0.005, z: -7.6 }));
  // Fenster mit Mondlicht
  L.add(mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshBasicMaterial({ color: 0x24346e }), { x: 4.04, y: 1.55, z: -7.8, ry: -Math.PI / 2, shadow: false }));
  // Schlafsofa
  const s = new THREE.Group(); s.position.set(3.55, 0, -7.8); L.add(s);
  s.add(mesh(new RoundedBoxGeometry(0.9, 0.4, 2.0, 2, 0.06), M.sofa, { y: 0.25, outline: 0.005 }));
  s.add(mesh(new RoundedBoxGeometry(0.25, 0.55, 2.0, 2, 0.06), M.sofa, { x: 0.35, y: 0.6, outline: 0.005 }));
  s.add(mesh(new RoundedBoxGeometry(0.42, 0.14, 0.32, 2, 0.05), M.pillow, { x: -0.05, y: 0.52, z: -0.75 }));
  // Leselampe
  const lp = new THREE.Group(); lp.position.set(2.3, 0, -8.6); L.add(lp);
  lp.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4), M.dark, { y: 0.7 }));
  lp.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 20), M.dark, { y: 0.015 }));
  const shade = mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.25, 20, 1, true), toon(0xf3e2c0, { side: THREE.DoubleSide, emissive: 0xffb066, emissiveIntensity: 0 }), { y: 1.45 });
  lp.add(shade); living.userData.shade = shade;
}
// Schläfer auf dem Sofa (Nacht)
const sleeper = new THREE.Group(); sleeper.position.set(3.5, 0, -7.8); world.add(sleeper);
sleeper.add(mesh(new THREE.CapsuleGeometry(0.22, 1.2, 6, 12), M.blanket, { y: 0.55, rx: Math.PI / 2, sx: 1.2, sz: 1, outline: 0.005 }));
sleeper.add(mesh(new THREE.SphereGeometry(0.13, 16, 12), M.hair, { y: 0.62, z: -0.72 }));
sleeper.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), M.hair, { y: 0.72, z: -0.82 }));

// ---------- Figur: MALTE ----------
function capsule(r, len, mat, o = {}) { return mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat, { outline: 0.005, ...o }); }
function makeHandFingers(mat, scale = 1, outline = 0.003) {
  const hand = new THREE.Group(); const fingers = [];
  hand.add(mesh(new RoundedBoxGeometry(0.09 * scale, 0.1 * scale, 0.042 * scale, 2, 0.015 * scale), mat, { y: -0.055 * scale, outline }));
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group(); f.position.set((-0.032 + i * 0.0215) * scale, -0.1 * scale, 0); hand.add(f);
    f.add(mesh(new THREE.CapsuleGeometry(0.011 * scale, (0.045 - Math.abs(i - 1.5) * 0.006) * scale, 4, 8), mat, { y: -0.03 * scale, outline }));
    fingers.push(f);
  }
  const th = new THREE.Group(); th.position.set(0.045 * scale, -0.05 * scale, 0.01 * scale); th.rotation.z = 0.7; hand.add(th);
  th.add(mesh(new THREE.CapsuleGeometry(0.012 * scale, 0.04 * scale, 4, 8), mat, { y: -0.028 * scale, outline }));
  return { hand, fingers, thumb: th };
}
function makeMalte() {
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.93; root.add(hips);
  const J = { root, hips };
  // Beine
  for (const s of [1, -1]) {
    const leg = new THREE.Group(); leg.position.set(0.1 * s, 0, 0); hips.add(leg);
    leg.add(capsule(0.072, 0.34, M.pants, { y: -0.23 }));
    const knee = new THREE.Group(); knee.position.y = -0.46; leg.add(knee);
    knee.add(capsule(0.06, 0.32, M.pants, { y: -0.2 }));
    knee.add(mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.08, 12), M.sock, { y: -0.42 }));
    knee.add(mesh(new RoundedBoxGeometry(0.11, 0.035, 0.26, 2, 0.012), M.slide, { y: -0.455, z: 0.05, outline: 0.003 }));
    knee.add(mesh(new THREE.SphereGeometry(0.048, 12, 10), M.sock, { y: -0.43, z: 0.06, sz: 1.5, sy: 0.6 }));
    J[s > 0 ? 'legL' : 'legR'] = leg; J[s > 0 ? 'kneeL' : 'kneeR'] = knee;
  }
  // Oberkörper
  const torso = new THREE.Group(); hips.add(torso); J.torso = torso;
  torso.add(capsule(0.175, 0.34, M.knit, { y: 0.3, sx: 1.08, sz: 0.74 }));
  torso.add(mesh(new THREE.TorusGeometry(0.075, 0.025, 8, 20), M.knit, { y: 0.56, rx: Math.PI / 2 })); // Kragen
  const chest = new THREE.Group(); chest.position.y = 0.56; torso.add(chest); J.chest = chest;
  chest.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 12), M.skin, { y: 0.05 }));
  // Arme
  for (const s of [1, -1]) {
    const sh = new THREE.Group(); sh.position.set(0.2 * s, -0.02, 0); chest.add(sh);
    sh.add(capsule(0.058, 0.22, M.knit, { y: -0.15 }));
    const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
    el.add(capsule(0.052, 0.2, M.knit, { y: -0.13 }));
    const wr = new THREE.Group(); wr.position.y = -0.28; el.add(wr);
    wr.add(mesh(new THREE.CylinderGeometry(0.058, 0.07, 0.07, 14), M.glove, { y: 0.0, outline: 0.004 }));
    const hf = makeHandFingers(M.glove, 1.08, 0.004); wr.add(hf.hand); hf.hand.position.y = -0.02;
    const k = s > 0 ? 'L' : 'R';
    J['sh' + k] = sh; J['el' + k] = el; J['wr' + k] = wr; J['fing' + k] = hf;
  }
  // Kopf
  const head = new THREE.Group(); head.position.y = 0.12; chest.add(head); J.head = head;
  const skull = mesh(new THREE.SphereGeometry(0.15, 32, 24), M.skin, { y: 0.15, sx: 0.92, sy: 1.12, sz: 0.95, outline: 0.006 }); head.add(skull);
  const face = new THREE.Group(); face.position.y = 0.15; head.add(face); J.face = face;
  // Bartschatten
  face.add(mesh(new THREE.SphereGeometry(0.1515, 24, 12, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.58, Math.PI * 0.27), M.skinDark, { sx: 0.92, sy: 1.12, sz: 0.95, shadow: false }));
  // Augen
  J.lids = []; J.irises = [];
  for (const s of [1, -1]) {
    const eye = new THREE.Group(); eye.position.set(0.056 * s, 0.03, 0.118); face.add(eye);
    const ew = mesh(new THREE.SphereGeometry(0.044, 20, 16), M.eyeW, { sy: 1.18, sz: 0.62 }); eye.add(ew);
    const ir = new THREE.Group(); eye.add(ir);
    ir.add(mesh(new THREE.SphereGeometry(0.03, 16, 12), M.iris, { z: 0.018, sz: 0.5, shadow: false }));
    ir.add(mesh(new THREE.SphereGeometry(0.016, 12, 10), M.pupil, { z: 0.029, sz: 0.4, shadow: false }));
    ir.add(mesh(new THREE.SphereGeometry(0.0065, 8, 6), M.hl, { x: 0.008, y: 0.01, z: 0.034, shadow: false }));
    const lid = mesh(new THREE.SphereGeometry(0.0468, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.skin, { shadow: false });
    lid.scale.set(1, 1.18, 0.66); eye.add(lid);
    // Augenringe
    eye.add(mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 16, Math.PI * 0.8), toon(0xc28f86), { y: -0.012, z: 0.012, rz: Math.PI * 1.1, shadow: false }));
    J.lids.push(lid); J.irises.push(ir);
    // Brauen
    face.add(mesh(new THREE.CapsuleGeometry(0.009, 0.05, 4, 8), M.hair, { x: 0.058 * s, y: 0.1, z: 0.13, rz: Math.PI / 2 + 0.12 * s, shadow: false }));
    // Ohren
    face.add(mesh(new THREE.SphereGeometry(0.03, 12, 10), M.skin, { x: 0.138 * s, y: 0.0, sz: 0.6, outline: 0.003 }));
  }
  face.add(mesh(new THREE.SphereGeometry(0.023, 14, 10), M.skin, { y: -0.01, z: 0.15, outline: 0.003 }));
  // Mund
  const smile = mesh(new THREE.TorusGeometry(0.052, 0.0075, 6, 20, Math.PI * 0.8), M.lip, { y: -0.04, z: 0.126, rz: Math.PI + Math.PI * 0.1, shadow: false });
  face.add(smile); J.smile = smile;
  const inner = new THREE.Group(); inner.position.set(0, -0.085, 0.118); face.add(inner); J.mouthInner = inner;
  inner.add(mesh(new THREE.SphereGeometry(0.035, 16, 12), M.mouth, { sx: 1.25, sz: 0.45, shadow: false }));
  inner.add(mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), M.teeth, { y: 0.022, z: 0.014, shadow: false }));
  // Haare
  head.add(mesh(new THREE.SphereGeometry(0.158, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.4), M.hair, { y: 0.16, sx: 0.93, sy: 1.12, sz: 0.97, rx: -0.12, outline: 0.005 }));
  head.add(mesh(new THREE.SphereGeometry(0.157, 28, 18, Math.PI, Math.PI, 0, Math.PI * 0.62), M.hair, { y: 0.15, sx: 0.93, sy: 1.12, sz: 0.97, ry: Math.PI / 2 * 0 , outline: 0.004 }));
  head.add(mesh(new THREE.SphereGeometry(0.068, 18, 14), M.hair, { y: 0.35, z: -0.06, outline: 0.004 }));
  for (const s of [1, -1]) {
    const c = new THREE.CatmullRomCurve3([V(0.03 * s, 0.31, 0.12), V(0.06 * s, 0.26, 0.145), V(0.075 * s, 0.2, 0.15), V(0.07 * s, 0.15, 0.148)]);
    head.add(mesh(new THREE.TubeGeometry(c, 12, 0.008, 6), M.hair, { outline: 0.002, shadow: false }));
  }
  return J;
}
const malte = makeMalte(); world.add(malte.root);

function setMaltePose(p) {
  const J = malte;
  J.root.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); J.root.rotation.y = p.ry ?? 0;
  J.hips.position.y = 0.93 + (p.bob ?? 0);
  J.torso.rotation.set(p.lean ?? 0, p.twist ?? 0, p.tilt ?? 0);
  J.head.rotation.set(p.hp ?? 0, p.hy ?? 0, p.hr ?? 0);
  const arm = (k, a) => { J['sh' + k].rotation.set(...(a.sh || [0, 0, 0])); J['el' + k].rotation.set(...(a.el || [0, 0, 0])); J['wr' + k].rotation.set(...(a.wr || [0, 0, 0]));
    const c = a.curl ?? 0.2; J['fing' + k].fingers.forEach((f, i) => f.rotation.x = c * 1.5 * (i === 1 && a.point ? 0 : 1)); J['fing' + k].thumb.rotation.x = c * 0.8; };
  arm('L', p.armL || { sh: [0, 0, 0.12], el: [-0.25, 0, 0] });
  arm('R', p.armR || { sh: [0, 0, -0.12], el: [-0.25, 0, 0] });
  const w = p.walk ?? 0, wa = p.walkAmp ?? 0;
  J.legL.rotation.x = Math.sin(w) * wa; J.legR.rotation.x = -Math.sin(w) * wa;
  J.kneeL.rotation.x = Math.max(0, -Math.sin(w + 0.6)) * wa * 1.4; J.kneeR.rotation.x = Math.max(0, Math.sin(w + 0.6)) * wa * 1.4;
  // Mund + Lider
  const o = p.mouth ?? 0; J.mouthInner.scale.set(1, 0.08 + o * 1.0, 1); J.mouthInner.visible = o > 0.03;
  J.smile.scale.set(1 + (p.smileW ?? 0.1), 1, 1);
  const blink = p.blink ?? 0; J.lids.forEach(l => l.rotation.x = lerp(-0.55, 1.45, blink));
  J.irises.forEach(ir => { ir.position.x = (p.eyeX ?? 0) * 0.012; ir.position.y = (p.eyeY ?? 0) * 0.01; });
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function headToCamera(weight) { // Kopf-Gier/Neigung Richtung Kamera
  malte.root.updateMatrixWorld(true);
  malte.head.getWorldPosition(_v); const dir = camera.position.clone().sub(_v);
  malte.chest.getWorldQuaternion(_q); dir.applyQuaternion(_q.invert());
  const yaw = clamp(Math.atan2(dir.x, dir.z), -1.3, 1.3), pitch = -Math.atan2(dir.y - 0.15, Math.hypot(dir.x, dir.z));
  malte.head.rotation.y = lerp(malte.head.rotation.y, yaw, weight);
  malte.head.rotation.x = lerp(malte.head.rotation.x, clamp(pitch, -0.6, 0.6), weight);
}

// ---------- Figur: DU (3rd Person, Szene 8) ----------
const du = new THREE.Group(); world.add(du);
const DU = {};
{ const hips = new THREE.Group(); hips.position.y = 0.42; du.add(hips);
  for (const s of [1, -1]) { // gehockte Beine
    const th = capsule(0.07, 0.3, M.jeans, { x: 0.11 * s, y: 0.05, z: 0.16, rx: Math.PI / 2 - 0.25 }); hips.add(th);
    const sh = capsule(0.06, 0.3, M.jeans, { x: 0.12 * s, y: -0.17, z: 0.33, rx: -0.15 }); hips.add(sh);
    hips.add(mesh(new RoundedBoxGeometry(0.12, 0.08, 0.26, 2, 0.03), M.shoe, { x: 0.12 * s, y: -0.38, z: 0.38, outline: 0.004 }));
  }
  const torso = new THREE.Group(); torso.rotation.x = 0.55; hips.add(torso); DU.torso = torso;
  torso.add(capsule(0.17, 0.3, M.hoodie, { y: 0.27, sx: 1.05, sz: 0.85 }));
  const head = new THREE.Group(); head.position.y = 0.58; torso.add(head); DU.head = head;
  head.add(mesh(new THREE.SphereGeometry(0.135, 24, 18), M.hoodie, { sy: 1.1, outline: 0.006 }));
  head.add(mesh(new THREE.SphereGeometry(0.105, 20, 14), new THREE.MeshBasicMaterial({ color: 0x07090c }), { z: 0.055, sy: 1.05, shadow: false }));
  head.add(mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 24), M.hoodie, { z: 0.075, sy: 1.1, outline: 0.003 }));
  for (const s of [1, -1]) { const a = capsule(0.055, 0.3, M.hoodie, { x: 0.17 * s, y: 0.32, z: 0.14, rx: -1.25, rz: -0.25 * s }); torso.add(a);
    torso.add(mesh(new THREE.SphereGeometry(0.035, 12, 10), M.skin, { x: 0.1 * s, y: 0.26, z: 0.36 })); }
  const pn = mesh(new THREE.PlaneGeometry(0.2, 0.14), toon(0xffffff, { map: texNote, side: THREE.DoubleSide }), { y: 0.3, z: 0.4, rx: -0.6, shadow: false }); torso.add(pn);
}

// ---------- POV-Hände (an der Kamera) ----------
const pov = new THREE.Group(); camera.add(pov);
function makePovHand(left) {
  const g = new THREE.Group();
  const s = left ? -1 : 1;
  const sleeve = mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.34, 18, 1, true), M.hoodie, { rx: Math.PI / 2, z: 0.19, outline: 0.004 });
  sleeve.material = M.hoodie; g.add(sleeve);
  g.add(mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 20), M.hoodie, { z: 0.025, outline: 0.003 }));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.06, 14), M.skin, { rx: Math.PI / 2, z: 0.0 }));
  const hf = makeHandFingers(M.skin, 1.0, 0.0025);
  hf.hand.rotation.x = -Math.PI / 2; // Finger zeigen nach -z, Handfläche nach -y
  hf.hand.position.z = -0.01; g.add(hf.hand);
  hf.hand.scale.x = s; // Spiegeln für linke Hand (Daumen innen)
  if (left) { // Armband mit Mond-Anhänger
    g.add(mesh(new THREE.TorusGeometry(0.035, 0.007, 8, 24), M.dark, { z: 0.005 }));
    g.add(mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.003, 16), M.metal, { y: -0.044, z: 0.008, rx: Math.PI / 2 }));
  }
  return { g, hf };
}
const HL = makePovHand(true), HR = makePovHand(false);
pov.add(HL.g, HR.g);
function setHand(H, p) {
  H.g.visible = p.vis ?? true;
  H.g.position.set(p.x, p.y, p.z); H.g.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'XYZ');
  const c = p.curl ?? 0.15; H.hf.fingers.forEach(f => f.rotation.x = c * 1.6); H.hf.thumb.rotation.x = c * 1.0;
}
// Karton (Szene 1–3)
const box = new THREE.Group(); pov.add(box);
box.add(mesh(new RoundedBoxGeometry(0.5, 0.3, 0.36, 2, 0.01), M.card, { outline: 0.004 }));
box.add(mesh(new THREE.BoxGeometry(0.5, 0.005, 0.37), toon(0x9b7448), { y: 0.152, shadow: false }));
{ const k = new THREE.Group(); k.position.set(0.06, 0.15, -0.02); box.add(k); // Pflegekittel
  k.add(mesh(new RoundedBoxGeometry(0.2, 0.08, 0.14, 3, 0.03), M.nurse, { y: 0.02, rz: 0.15, outline: 0.003 }));
  k.add(mesh(new THREE.BoxGeometry(0.05, 0.018, 0.004), toon(0xffffff), { x: 0.03, y: 0.065, z: 0.072, rz: 0.15, shadow: false })); // Namensschild
  k.add(mesh(new THREE.ConeGeometry(0.035, 0.05, 3), toon(0xffffff), { x: -0.02, y: 0.065, z: 0.06, rx: Math.PI, rz: 0.15, sz: 0.2, shadow: false })); // Kragen
  k.add(mesh(new RoundedBoxGeometry(0.07, 0.15, 0.05, 2, 0.02), M.nurse, { x: -0.08, y: 0.07, z: 0.04, rz: 0.5, outline: 0.003 })); }
// Handy (Szene 5–6)
const phone = new THREE.Group(); camera.add(phone);
phone.add(mesh(new RoundedBoxGeometry(0.075, 0.155, 0.011, 3, 0.008), M.phoneCase, { outline: 0.003 }));
const screen = mesh(new THREE.PlaneGeometry(0.066, 0.142), new THREE.MeshBasicMaterial({ map: texLock }), { z: 0.0062, shadow: false }); phone.add(screen);
// Zettel
const noteFolded = mesh(new THREE.PlaneGeometry(0.1, 0.13), toon(0xf3ecd6, { side: THREE.DoubleSide }), { rx: -Math.PI / 2, y: 0.004, outline: 0.002 });
world.add(noteFolded);
const noteHeld = new THREE.Group(); camera.add(noteHeld);
const noteL = new THREE.Group(), noteR = new THREE.Group(); noteHeld.add(noteL, noteR);
{ const texL = texNote.clone(); texL.repeat.set(0.5, 1); texL.offset.set(0, 0); texL.needsUpdate = true;
  const texR = texNote.clone(); texR.repeat.set(0.5, 1); texR.offset.set(0.5, 0); texR.needsUpdate = true;
  noteL.add(mesh(new THREE.PlaneGeometry(0.11, 0.165), new THREE.MeshBasicMaterial({ map: texL, side: THREE.DoubleSide }), { x: -0.055, shadow: false }));
  noteR.add(mesh(new THREE.PlaneGeometry(0.11, 0.165), new THREE.MeshBasicMaterial({ map: texR, side: THREE.DoubleSide }), { x: 0.055, shadow: false })); }

// ---------- Partikel ----------
const dustGeo = new THREE.BufferGeometry(); const DN = 260; const dpos = new Float32Array(DN * 3); const dseed = [];
for (let i = 0; i < DN; i++) dseed.push([rnd(), rnd(), rnd(), rnd()]);
dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.0035, transparent: true, opacity: 0.35, depthWrite: false })); camera.add(dust);
const drips = []; for (let i = 0; i < 5; i++) { const d = mesh(new THREE.SphereGeometry(0.009, 8, 6), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.85 }), { shadow: false }); world.add(d); drips.push(d); }

// ---------- Overlays ----------
const $ = id => document.getElementById(id);
const titleEl = $('title'), subEl = $('sub'), nightEl = $('night'), partEl = $('part'), endEl = $('end'), fadeEl = $('fade');
const grainC = $('grain'), grainG = grainC.getContext('2d'), grainImg = grainG.createImageData(270, 480);
let lastSubKey = '';
function updateOverlays(t) {
  // Titelkarte 0–10.9 (Pop-in 0–0.3, Pop-out 10.75–10.9)
  const ti = ease(t, 0, 0.3) * (1 - seg(t, 10.75, 10.9));
  titleEl.style.opacity = ti; titleEl.style.transform = `scale(${0.85 + 0.15 * ti})`;
  // Badges ab 14.45
  const b = ease(t, 14.45, 14.7) * (t < 30.4 ? 1 : 0);
  nightEl.style.opacity = b; partEl.style.opacity = b;
  nightEl.style.transform = partEl.style.transform = `scale(${0.7 + 0.3 * b})`;
  // Untertitel
  let line = null;
  for (const l of TL.lines) if (t >= l.start - 0.05 && t <= l.start + l.dur + 0.25) line = l;
  if (!line || t >= 30.4) { if (lastSubKey) { subEl.innerHTML = ''; lastSubKey = ''; } }
  else {
    let cur = 0; line.words.forEach((w, i) => { if (t >= w.t) cur = i; });
    const key = line.id + ':' + cur;
    if (key !== lastSubKey) {
      const col = line.speaker === 'malte' ? '#FFD21F' : '#FFFFFF';
      subEl.innerHTML = line.words.map((w, i) => `<span style="color:${col};${i === cur ? 'transform:scale(1.12);' : ''}${i > cur ? 'opacity:.5;' : ''}">${w.w}</span>`).join(' ');
      lastSubKey = key;
    }
    const pop = ease(t, line.start - 0.05, line.start + 0.1); subEl.style.transform = `scale(${0.9 + 0.1 * pop})`; subEl.style.opacity = pop;
  }
  // Endkarte
  if (t >= 30.4) { endEl.style.display = 'flex'; const k = ease(t, 30.4, 30.7); endEl.style.opacity = k;
    [...endEl.children].forEach((c, i) => { const kk = ease(t, 30.45 + i * 0.12, 30.75 + i * 0.12); c.style.transform = `scale(${0.6 + 0.4 * kk})`; c.style.opacity = kk; }); }
  else endEl.style.display = 'none';
  // Schwarzblende Zeitsprung (14.15–14.45) + harter Schnitt vor Endkarte
  let f = 0; if (t > 14.1 && t < 14.5) f = 1 - Math.abs(t - 14.3) / 0.2; f = clamp(f);
  if (t > 30.39 && t < 30.42) f = 1;
  fadeEl.style.opacity = f;
  // Körnung (seeded pro Frame)
  const r = mulberry32(Math.floor(t * 30) + 99); const d = grainImg.data;
  for (let i = 0; i < d.length; i += 4) { const v = r() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  grainG.putImageData(grainImg, 0, 0);
}

// ---------- Kamera + Szenen ----------
function camLook(pos, target, fov = 72, roll = 0) {
  camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(target);
  camera.rotateZ(roll); camera.fov = fov; camera.updateProjectionMatrix();
}
function lip(t, id) { const l = TL.lines.find(x => x.id === id); if (!l) return 0; const i = Math.floor((t - l.start) * TL.fps); return (i >= 0 && i < l.env.length) ? l.env[i] : 0; }
function malteMouth(t) { let m = 0; for (const id of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']) m = Math.max(m, lip(t, id)); return m; }
function blinkAt(t, times) { let b = 0; for (const bt of times) b = Math.max(b, 1 - Math.abs(t - bt) / 0.08); return clamp(b); }

const HAND_HIDE = { vis: false, x: 0, y: -1, z: 0 };
function setDay(isDay) {
  hemi.intensity = isDay ? 1.0 : 0.06; hemi.color.set(isDay ? 0xfff1de : 0x4a5a9a);
  lampA.intensity = isDay ? 8 : 0; lampC.intensity = isDay ? 8 : 0; keySpot.intensity = isDay ? 30 : 0;
  kitchenLight.intensity = isDay ? 9 : 0; roomLight.intensity = isDay ? 5 : 0; stairLight.intensity = isDay ? 10 : 0;
  lampShades.forEach(s => s.material.emissiveIntensity = isDay ? 0.9 : 0.0);
  scene.background.set(isDay ? 0x0b0d14 : 0x020308);
}

function renderAt(tIn) {
  const t = Math.min(tIn, 30.38);
  const night = t >= 14.3;
  setDay(!night);
  flash.intensity = 0; handFill.intensity = 0; floorSpot.intensity = 0; readLamp.intensity = 0; moonLight.intensity = 0; living.userData.shade.material.emissiveIntensity = 0;
  M.glove.emissive.set(0x000000); M.eyeW.emissive?.set?.(0x000000);
  sleeper.visible = false; du.visible = false; box.visible = false; phone.visible = false; noteFolded.visible = false; noteHeld.visible = false; dust.visible = false; glint.visible = false;
  drips.forEach(d => d.visible = false);
  setHand(HL, HAND_HIDE); setHand(HR, HAND_HIDE);
  frontDoor.rotation.y = -Math.PI * 0.55; malte.root.visible = true;
  door4.userData.lock.rotation.z = 0;
  let mp = { x: 0, z: -9.6, ry: 0 }; // Standard: versteckt hinter Tür 4
  const mouth = malteMouth(t);

  if (t < 3.6) { // ===== S1 EINZUG =====
    const k = ease(t, 0.0, 0.9);
    frontDoor.rotation.y = -Math.PI * 0.55 * k;
    const hb = Math.sin(t * 2.2) * 0.006;
    camLook(V(0.02 + wob(t) * 0.01, 1.58 + hb, 1.75 - ease(t, 0.3, 3.6) * 0.35), V(0, 1.45, -6), 66, wob(t, 0.7) * 0.01);
    const wave = Math.sin((t - 0.6) * 9) * 0.45 * ease(t, 0.6, 1.0) * (1 - ease(t, 2.6, 3.0));
    mp = { x: 0.05, z: -0.55, ry: 0, lean: -0.05, armR: { sh: [-0.2, 0, -2.55 * ease(t, 0.45, 0.9) * (1 - ease(t, 2.7, 3.2)) - 0.1], el: [-0.2, 0, wave], curl: 0.05 },
      armL: { sh: [0.05, 0, 0.15], el: [-0.35, 0, 0], curl: 0.3 }, mouth, smileW: 0.25, blink: blinkAt(t, [2.9]), hp: -0.08 };
    setMaltePose(mp);
    // Tropfen vom Handschuh
    malte.root.updateMatrixWorld(true); malte.wrR.getWorldPosition(_v);
    drips.forEach((d, i) => { const ph = ((t * 1.3 + i * 0.37) % 1); d.visible = t > 0.6; d.position.set(_v.x + (i - 2) * 0.012, _v.y - 0.12 - ph * ph * 1.2, _v.z + 0.02); d.material.opacity = 0.85 * (1 - ph); });
    box.visible = true; box.position.set(0.0, -0.53 + Math.sin(t * 2.2) * 0.008, -0.62); box.rotation.set(0.12, 0.05, 0.02);
    setHand(HL, { x: -0.255, y: -0.5, z: -0.62, rz: Math.PI / 2, rx: 0.1, curl: 0.35 });
    setHand(HR, { x: 0.255, y: -0.5, z: -0.62, rz: -Math.PI / 2, rx: 0.1, curl: 0.35 });
    glint.visible = true; const gl = 0.5 + 0.5 * Math.sin(t * 5.5); glint.scale.set(0.1 + 0.08 * gl, 0.1 + 0.08 * gl, 1);
  }
  else if (t < 7.4) { // ===== S2 TOUR =====
    const u = t - 3.6;
    const cz = lerp(1.25, -4.6, ease(t, 3.6, 6.4));
    const step = (t - 3.6) * 9.5; const walking = 1 - ease(t, 6.2, 6.6);
    const lookX = kf(t, [[3.6, 0], [4.2, -1.4], [4.6, -1.4], [4.9, 0], [5.15, 1.2], [5.55, 1.2], [5.9, 0], [7.4, 0]]);
    camLook(V(Math.sin(step * 0.5) * 0.012 * walking, 1.58 + Math.abs(Math.sin(step * 0.5)) * 0.022 * walking, cz), V(lookX, 1.45, cz - 3), 70, Math.sin(step * 0.5) * 0.008 * walking);
    const mz = lerp(-0.4, -6.3, ease(t, 3.6, 6.6)); const mx = lerp(0.0, 0.5, ease(t, 5.8, 6.8));
    const pointK = kf(t, [[3.6, 0], [3.8, 1], [5.5, 1], [5.9, 0]]);
    const pointDir = kf(t, [[3.6, 0], [4.0, 1], [4.6, 1], [4.9, 0], [5.1, -1], [5.6, -1]]);
    mp = { x: mx, z: mz, ry: lerp(0, -0.35, ease(t, 5.9, 6.8)), walk: step, walkAmp: 0.35 * walking, bob: Math.abs(Math.sin(step)) * 0.015 * walking,
      armL: { sh: [-0.4 * pointK * (pointDir < 0 ? 0.3 : 1), 0, 0.12 + 1.2 * pointK * Math.max(0, pointDir)], el: [-0.2, 0, 0], curl: 0.6, point: true },
      armR: { sh: [-0.4 * pointK * (pointDir > 0 ? 0.3 : 1), 0, -0.12 - 1.2 * pointK * Math.max(0, -pointDir)], el: [-0.2, 0, 0], curl: 0.6, point: true },
      mouth, smileW: 0.25, blink: blinkAt(t, [4.4, 6.9]), hp: -0.12 };
    setMaltePose(mp); headToCamera(0.8 * (1 - ease(t, 5.9, 6.4)));
    box.visible = true; box.position.set(0.0, -0.6 + Math.abs(Math.sin(step * 0.5)) * 0.01, -0.6); box.rotation.set(0.25, 0, 0);
    setHand(HL, { x: -0.255, y: -0.57, z: -0.6, rz: Math.PI / 2, rx: 0.25, curl: 0.35 });
    setHand(HR, { x: 0.255, y: -0.57, z: -0.6, rz: -Math.PI / 2, rx: 0.25, curl: 0.35 });
  }
  else if (t < 10.9) { // ===== S3 TÜR 4 =====
    const cz = lerp(-4.6, -6.9, ease(t, 7.4, 10.9));
    const roll = 0.085 * ease(t, 8.4, 9.2);
    camLook(V(wob(t) * 0.006, 1.57, cz), V(0.12, 1.32, -9.0), lerp(70, 58, ease(t, 7.4, 10.9)), roll);
    const knock = (tk) => Math.exp(-Math.pow((t - tk) / 0.05, 2));
    const kn = knock(7.75) + knock(7.98);
    const walkIn = ease(t, 7.4, 7.7);
    mp = { x: lerp(0.5, 0.66, walkIn), z: lerp(-6.4, -8.45, walkIn), ry: -0.55, walk: (t - 7.4) * 10, walkAmp: 0.3 * (1 - walkIn),
      armR: { sh: [0.35, 0.7, -1.2 - kn * 0.12], el: [-0.75 - kn * 0.4, 0, 0], curl: 0.95 },
      armL: { sh: [0, 0, 0.12], el: [-0.25, 0, 0], curl: 0.3 }, mouth, smileW: 0.35, blink: 0, hp: 0, eyeX: 0, eyeY: 0 };
    setMaltePose(mp); headToCamera(ease(t, 8.0, 8.6));
    // Flackern
    const fl = (t > 9.55 && t < 9.75) ? (Math.sin(t * 160) > 0 ? 0.15 : 1) : 1;
    lampC.intensity = 8 * fl; lampShades[2].material.emissiveIntensity = 0.9 * fl;
    box.visible = true; box.position.set(0, -0.68, -0.6); box.rotation.set(0.3, 0, 0);
    setHand(HL, { x: -0.255, y: -0.65, z: -0.6, rz: Math.PI / 2, rx: 0.3, curl: 0.35 });
    setHand(HR, { x: 0.255, y: -0.65, z: -0.6, rz: -Math.PI / 2, rx: 0.3, curl: 0.35 });
  }
  else if (t < 14.3) { // ===== S4 REGEL DREI =====
    const zoom = ease(t, 11.05, 11.35);
    camLook(V(-2.6 + wob(t) * 0.004, 1.47, -2.25), V(-2.63, lerp(1.47, 1.415, zoom), -2.8), lerp(48, 30, zoom), 0.0);
    const tap = (tk) => Math.exp(-Math.pow((t - tk) / 0.06, 2));
    const tp = tap(13.05) + tap(13.35);
    const lean = ease(t, 11.6, 12.4);
    mp = { x: lerp(-1.75, -2.22, lean), z: -2.58, ry: lerp(-1.2, -1.45, lean), lean: 0.12 * lean, tilt: 0.1 * lean,
      armR: { sh: [-1.1 * ease(t, 12.4, 12.8), 0.6, -0.1], el: [-0.15 + tp * -0.25, 0, 0], curl: 0.7, point: true },
      armL: { sh: [0, 0, 0.12], el: [-0.3, 0, 0], curl: 0.3 }, mouth, smileW: 0.3, blink: blinkAt(t, [12.2]), hp: -0.15 };
    setMaltePose(mp); headToCamera(0.9 * lean);
  }
  else if (t < 18.4) { // ===== S5 NACHT 1 · 03:12 =====
    flash.intensity = kf(t, [[14.3, 12], [16.0, 12], [16.9, 0.75]]); handFill.intensity = 0.45; moonLight.intensity = 3; sleeper.visible = true; dust.visible = true; malte.root.visible = false;
    const walkK = ease(t, 15.0, 16.9); const walking = seg(t, 15.0, 16.8) > 0 && t < 16.8 ? 1 : 0;
    const step = (t - 15) * 8;
    const pos = V(lerp(0.55, 0.05, ease(t, 14.6, 15.6)), 1.52 + Math.abs(Math.sin(step * 0.5)) * 0.018 * walking, lerp(-3.0, -7.85, walkK));
    const look = V(lerp(-0.4, 0.0, ease(t, 14.6, 15.4)) + kf(t, [[15.9, 0], [16.2, 0.9], [16.5, 0.9], [16.8, 0]]) + 0.12 * ease(t, 16.7, 17.1), lerp(1.3, 1.36, ease(t, 16.8, 17.1)), pos.z - 2);
    camLook(V(pos.x + wob(t) * 0.006, pos.y, pos.z), look, 70, Math.sin(step * 0.5) * 0.008 * walking);
    // Handy-Lockscreen zuerst nah, dann als Lampe gesenkt
    const up = 1 - ease(t, 15.0, 15.5);
    phone.visible = true;
    phone.position.set(lerp(-0.2, -0.06, up), lerp(-0.3, -0.12, up), lerp(-0.42, -0.3, up)); phone.rotation.set(lerp(-1.1, 0, up), lerp(0.2, 0, up), 0);
    setHand(HL, { x: phone.position.x - 0.01, y: phone.position.y - 0.06, z: phone.position.z + 0.02, rx: lerp(-0.7, -Math.PI / 2 + 0.2, up), ry: lerp(0, Math.PI, up), rz: 0, curl: 0.7 });
    // Rechte Hand klopft zweimal (17.3 / 17.55)
    const knock = (tk) => Math.exp(-Math.pow((t - tk) / 0.05, 2));
    const kn = knock(17.3) + knock(17.55); const raise = ease(t, 16.9, 17.15) * (1 - ease(t, 17.9, 18.3));
    setHand(HR, { vis: raise > 0.01, x: 0.12, y: lerp(-0.5, -0.04, raise), z: lerp(-0.45, -0.68, raise) - kn * 0.16, rz: -Math.PI / 2, rx: 0.35, curl: 1.0 });
  }
  else if (t < 21.9) { // ===== S6 ANTWORT =====
    flash.intensity = kf(t, [[18.4, 0.75], [19.5, 0.75], [20.2, 0.5]]); handFill.intensity = 0.45; moonLight.intensity = 3; sleeper.visible = true; dust.visible = true; malte.root.visible = false;
    const jolt = Math.exp(-Math.pow((t - 18.9) / 0.15, 2)) * 0.01 + Math.exp(-Math.pow((t - 19.15) / 0.15, 2)) * 0.01;
    const down = ease(t, 19.45, 20.15);
    camLook(V(0.05 + wob(t) * 0.004 + jolt, lerp(1.52, 0.52, down), lerp(-7.85, -8.0, down)), V(lerp(0.17, 0.02, down), lerp(1.36, 0.02, down), lerp(-9.85, -8.95, down)), 70, 0);
    phone.visible = true; phone.position.set(-0.2, -0.3, -0.42); phone.rotation.set(-1.1, 0.2, 0);
    setHand(HL, { x: -0.21, y: -0.36, z: -0.4, rx: -0.7, rz: 0, curl: 0.7 });
    noteFolded.visible = true; const sl = ease(t, 19.9, 21.2);
    noteFolded.position.set(0.05, 0.004, lerp(-9.02, -8.62, sl)); noteFolded.rotation.z = 0.25 * sl;
    const reach = ease(t, 21.1, 21.7);
    setHand(HR, { vis: reach > 0.01, x: lerp(0.25, 0.04, reach), y: lerp(-0.55, -0.3, reach), z: lerp(-0.3, -0.5, reach), rx: -0.9, curl: 0.25 * (1 - reach) + 0.5 * ease(t, 21.6, 21.85) });
  }
  else if (t < 26.6) { // ===== S7 DER ZETTEL =====
    flash.intensity = kf(t, [[21.9, 0.45], [24.5, 0.45], [25.6, 0.75]]); handFill.intensity = 0.35; moonLight.intensity = 3; sleeper.visible = true; dust.visible = true; malte.root.visible = false;
    const tiltUp = ease(t, 24.5, 25.6);
    camLook(V(0.03 + wob(t, 1.6) * 0.004, 0.52, -8.0), V(0.02, lerp(0.15, 1.35, tiltUp), -8.95), 66, 0);
    const unf = ease(t, 22.0, 22.7);
    noteHeld.visible = true; const tr = Math.sin(t * 23) * 0.002 + Math.sin(t * 31) * 0.0015;
    noteHeld.position.set(tr, lerp(-0.1, 0.035, ease(t, 21.9, 22.4)) - tiltUp * 0.62, -0.34); noteHeld.rotation.set(0.05 - tiltUp * 0.6, 0, tr * 4);
    noteL.rotation.y = lerp(-2.6, 0, unf); noteR.rotation.y = 0;
    setHand(HL, { x: -0.115 + tr, y: noteHeld.position.y - 0.085, z: -0.31, rx: -Math.PI / 2, ry: Math.PI, rz: -0.2, curl: 0.45 });
    setHand(HR, { x: 0.115 + tr, y: noteHeld.position.y - 0.085, z: -0.31, rx: -Math.PI / 2, ry: Math.PI, rz: 0.2, curl: 0.45 });
    phone.visible = false;
  }
  else { // ===== S8 ALLES OKAY? =====
    readLamp.intensity = 14 * ease(t, 26.6, 26.75); living.userData.shade.material.emissiveIntensity = 1.4 * ease(t, 26.6, 26.75);
    moonLight.intensity = 2; hemi.intensity = 0.22; floorSpot.intensity = 9;
    flash.intensity = 0;
    const push = ease(t, 26.6, 30.4);
    const cpos = V(lerp(-0.45, -0.3, push), lerp(0.42, 0.48, push), lerp(-8.88, -8.7, push));
    camLook(cpos, V(0.95, 1.45, -7.45), lerp(56, 46, push), 0);
    du.visible = true; du.position.set(0.18, 0, -8.2); du.scale.setScalar(0.92);
    const turn = ease(t, 26.9, 27.3);
    du.rotation.y = lerp(Math.PI, Math.PI - 2.35, turn * 0.5); DU.head.rotation.y = lerp(0, 0.9, turn);
    // Malte im Wohnzimmerdurchgang, Gegenlicht
    M.glove.emissive.set(0x3a2a00);
    mp = { x: 1.0, z: -7.4, ry: -Math.PI / 2 - 0.55, lean: -0.03,
      armL: { sh: [-0.1, 0, 0.9], el: [-1.3, 0, 0], curl: 0.4 }, // Hand am Türrahmen
      armR: { sh: [0, 0, -0.1], el: [-0.2, 0, 0], curl: 0.4 },
      mouth, smileW: 0.3 + 0.15 * ease(t, 28.2, 28.6), blink: 0, hp: 0.0, hr: 0.18 * ease(t, 27.9, 28.4) };
    setMaltePose(mp); headToCamera(0.85);
    // Blick sinkt auf den Zettel
    const drop = ease(t, 27.8, 28.2) * (1 - ease(t, 29.3, 29.7)); malte.irises.forEach(ir => ir.position.y = -0.01 * drop);
    sleeper.visible = false;
  }
  // Staub im Lichtkegel
  if (dust.visible) { for (let i = 0; i < DN; i++) { const s = dseed[i]; dpos[i * 3] = (s[0] - 0.5) * 0.5 + Math.sin(t * 0.3 + s[3] * 6) * 0.03; dpos[i * 3 + 1] = (s[1] - 0.5) * 0.5 - 0.05 + Math.sin(t * 0.25 + s[2] * 6) * 0.04; dpos[i * 3 + 2] = -0.4 - s[2] * 1.6; } dustGeo.attributes.position.needsUpdate = true; }
  renderer.render(scene, camera);
  updateOverlays(tIn);
}
window.renderAt = renderAt;
await document.fonts.ready;
renderAt(0);
window.READY = true;
