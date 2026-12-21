// TÜR 4 – Part 1 · Nightnotes · prozedurale 3D-Szene (three.js)
// Alles deterministisch: renderAt(t) zeichnet exakt den Frame zur Zeit t (Sekunden).
import * as THREE from 'three';
import { RoundedBoxGeometry } from './node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from './node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from './node_modules/three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './node_modules/three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from './node_modules/three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from './node_modules/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './node_modules/three/examples/jsm/postprocessing/OutputPass.js';
import { makeMaterials, makeMalte as makeMalte2, updateMalteGeometry, makeDuCrouch, makePovHand as makePovHand2, makeHand, STYLE } from './characters.js';
import { ShaderPass } from './node_modules/three/examples/jsm/postprocessing/ShaderPass.js';
const Q = new URLSearchParams(location.search);
const PS2 = Q.get('style') === 'ps2'; // Retro-Game-Look: Low-Poly, gemalt, satte Farben
if (PS2) { STYLE.lp = 0.28; document.getElementById('stage').classList.add('ps2'); }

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
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const USE_AO = Q.get('ao') !== '0';
const gtao = new GTAOPass(scene, camera, W, H);
gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 12 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
gtao.blendIntensity = 0.9;
if (USE_AO) composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.22, 0.5, 0.96); composer.addPass(bloom);
composer.addPass(new OutputPass());
if (PS2) composer.addPass(new ShaderPass({ // gemalter Look: Kuwahara-Filter + Farb-Grade
  uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; varying vec2 vUv;
    void main(){ const int R = 4; vec3 m[4]; vec3 s[4];
      for (int k=0;k<4;k++){ m[k]=vec3(0.); s[k]=vec3(0.); }
      for (int j=-R;j<=0;j++) for (int i=-R;i<=0;i++){
        vec3 c; c=texture2D(tDiffuse,vUv+vec2(i,j)*px*2.0).rgb; m[0]+=c; s[0]+=c*c;
        c=texture2D(tDiffuse,vUv+vec2(-i,j)*px*2.0).rgb; m[1]+=c; s[1]+=c*c;
        c=texture2D(tDiffuse,vUv+vec2(i,-j)*px*2.0).rgb; m[2]+=c; s[2]+=c*c;
        c=texture2D(tDiffuse,vUv+vec2(-i,-j)*px*2.0).rgb; m[3]+=c; s[3]+=c*c; }
      float n = float((R+1)*(R+1)); float best = 1e9; vec3 col = vec3(0.);
      for (int k=0;k<4;k++){ vec3 mu = m[k]/n; vec3 v = abs(s[k]/n - mu*mu); float sv = v.r+v.g+v.b; if (sv < best){ best = sv; col = mu; } }
      float l = dot(col, vec3(.299,.587,.114)); col = mix(vec3(l), col, 1.32);
      l = dot(col, vec3(.299,.587,.114)); col += mix(vec3(-0.02, 0.01, 0.05), vec3(0.06, 0.02, -0.04), smoothstep(0.2, 0.8, l)); col *= vec3(1.04, 1.0, 0.95);
      col = pow(col, vec3(0.95));
      gl_FragColor = vec4(clamp(col,0.,1.),1.); }`
}));

// ---------- Materialien ----------
function makeGrad(steps) {
  const d = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
const GRAD = makeGrad([70, 135, 200, 255]);
const toon = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...o });
const outlineCache = {};
function outlineMat(th) {
  const key = th.toFixed(4);
  if (outlineCache[key]) return outlineCache[key];
  const m = new THREE.MeshBasicMaterial({ color: 0x16110d, side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${key};`); };
  m.customProgramCacheKey = () => 'ol' + key;
  return (outlineCache[key] = m);
}
function ol(mesh, th = 0.006) { return mesh; } // v2: keine Cartoon-Outlines mehr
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
// gemalte Pinselstrich-Textur (Retro-Look)
function paintTex(base, cols, n, repeat, horiz = false) {
  return canvasTex(512, 512, (g, w, h) => { const r = mulberry32(77 + n);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 60, a = horiz ? (r() - 0.5) * 0.3 : (r() - 0.5) * 0.6 + Math.PI / 2 * (r() < 0.5 ? 1 : 0);
      g.strokeStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.25 + r() * 0.35; g.lineWidth = 6 + r() * 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 10, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.globalAlpha = 1; }, repeat);
}
const texWall = PS2 ? paintTex('#ead3ad', ['#f6e2bd', '#d8b98d', '#f0d6a4', '#e2c294'], 900, [2, 2]) : canvasTex(512, 512, (g, w, h) => noiseFill(g, w, h, '#e6d8c0', 0.06, 9000), [2, 2]);
const texWallBlue = PS2 ? paintTex('#7e9fc0', ['#94b5d6', '#6a8bb0', '#a5c0dc'], 900, [2, 2]) : canvasTex(512, 512, (g, w, h) => noiseFill(g, w, h, '#8ea3b5', 0.07, 9000), [2, 2]);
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
// Zettel v3: herausgerissene, vergilbte Heftseite, zweimal gefaltet, zittrige Bleistiftschrift
await Promise.all(['700 80px "Pixelify"', '80px "Reenie"', '80px "NanumPen"', '700 80px "Caveat"'].map(f => document.fonts.load(f)));
const texNote = canvasTex(1024, 760, (g, w, h) => {
  const r = mulberry32(1312);
  // Papierform mit gerissener Oberkante + leicht unregelmäßigen Rändern
  g.clearRect(0, 0, w, h);
  g.beginPath(); g.moveTo(6, 34);
  for (let x = 6; x <= w - 6; x += 9) g.lineTo(x, 22 + r() * 22 + Math.sin(x * 0.03) * 6);
  g.lineTo(w - 4, h - 8); for (let x = w - 4; x >= 6; x -= 40) g.lineTo(x, h - 4 - r() * 5); g.closePath();
  g.save(); g.clip();
  const pg = g.createRadialGradient(w * 0.45, h * 0.5, 60, w * 0.5, h * 0.5, w * 0.62);
  pg.addColorStop(0, '#f2ead2'); pg.addColorStop(0.7, '#e9ddbb'); pg.addColorStop(1, '#d6c59a');
  g.fillStyle = pg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14000; i++) { const v = (r() - 0.5) * 0.07; g.fillStyle = v > 0 ? `rgba(255,255,245,${v})` : `rgba(90,70,30,${-v})`; g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5); }
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(120,95,50,${0.03 + r() * 0.05})`; g.lineWidth = 1; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 8); g.stroke(); }
  // Lineatur + roter Rand
  g.strokeStyle = 'rgba(70,115,190,.42)'; g.lineWidth = 2.2;
  for (let y = 118; y < h - 20; y += 62) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.01 + y) * 1.2); g.stroke(); }
  g.strokeStyle = 'rgba(205,60,60,.5)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(96, 0); g.lineTo(98, h); g.stroke();
  // Wasser-/Teefleck
  const st = g.createRadialGradient(830, 610, 10, 830, 610, 95); st.addColorStop(0, 'rgba(150,110,50,.0)'); st.addColorStop(0.82, 'rgba(150,110,50,.10)'); st.addColorStop(0.95, 'rgba(130,90,40,.22)'); st.addColorStop(1, 'rgba(130,90,40,0)');
  g.fillStyle = st; g.beginPath(); g.ellipse(830, 610, 100, 84, 0.3, 0, 7); g.fill();
  // Radierspuren (grau verwischt) unter der Schrift
  for (const [x, y, rw] of [[300, 250, 230], [620, 470, 180]]) { const e = g.createRadialGradient(x, y, 5, x, y, rw); e.addColorStop(0, 'rgba(80,80,90,.10)'); e.addColorStop(1, 'rgba(80,80,90,0)'); g.fillStyle = e; g.beginPath(); g.ellipse(x, y, rw, rw * 0.35, -0.05, 0, 7); g.fill(); }
  // Bleistiftschrift: zittrig, nachgezogen, mit Graphit-Korn
  const ink = document.createElement('canvas'); ink.width = w; ink.height = h; const k = ink.getContext('2d');
  k.fillStyle = '#26262c'; k.textBaseline = 'alphabetic';
  const write = (txt, x, y, size, grow, tilt) => { let cx = x; [...txt].forEach((ch, i) => {
      const sz = size * (0.9 + r() * 0.2) * (1 + grow * i / txt.length); k.font = `${sz}px "Reenie"`;
      const dy = (r() - 0.5) * 12 + i * tilt; const rot = (r() - 0.5) * 0.2;
      for (let pass = 0; pass < 3; pass++) { k.save(); k.translate(cx + (r() - 0.5) * 2.4, y + dy + (r() - 0.5) * 2.4); k.rotate(rot + (r() - 0.5) * 0.03); k.globalAlpha = pass ? 0.55 : 1; k.fillText(ch, 0, 0); k.restore(); }
      cx += k.measureText(ch).width * 0.96 + (ch === ' ' ? 10 : 3); });
    return cx; };
  write('HILF MIR.', 170, 300, 185, 0.1, 1.2);
  const endX = write('ER SCHLÄFT.', 120, 555, 172, 0.12, 2.0);
  // zittrige Unterstreichung
  k.strokeStyle = '#26262c'; k.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) { k.lineWidth = pass ? 4 : 7; k.globalAlpha = pass ? 0.6 : 0.9; k.beginPath(); k.moveTo(130, 620 + pass * 7);
    for (let x = 130; x < endX - 20; x += 14) k.lineTo(x, 620 + pass * 7 + Math.sin(x * 0.07) * 3 + (r() - 0.5) * 5 + (x - 130) * 0.03); k.stroke(); }
  k.globalAlpha = 1;
  // Graphit-Korn: Löcher in die Striche stanzen
  k.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26000; i++) { k.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.6})`; k.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 1.5); }
  k.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.25; g.filter = 'blur(2.5px)'; g.drawImage(ink, 3, 4); g.filter = 'none'; g.globalAlpha = 1; // Verwischung
  g.drawImage(ink, 0, 0);
  // Falz senkrecht (Mitte) + waagerecht, Knitter-Schattierung
  const fold = (x0, y0, x1, y1, nx, ny) => { const L = 26;
    const gr = g.createLinearGradient((x0 + x1) / 2 - nx * L, (y0 + y1) / 2 - ny * L, (x0 + x1) / 2 + nx * L, (y0 + y1) / 2 + ny * L);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.46, 'rgba(70,50,20,.16)'); gr.addColorStop(0.5, 'rgba(60,40,15,.38)'); gr.addColorStop(0.53, 'rgba(255,255,240,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(Math.min(x0, x1) - L, Math.min(y0, y1) - L, Math.abs(x1 - x0) + 2 * L, Math.abs(y1 - y0) + 2 * L); };
  fold(w / 2, 0, w / 2 + 6, h, 1, 0); fold(0, h / 2 + 10, w, h / 2 - 4, 0, 1);
  for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, a = r() * 6.28, l = 40 + r() * 140;
    g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,240' : '80,60,25'},${0.05 + r() * 0.08})`; g.lineWidth = 1 + r() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  // dunklere Ränder (Schmutz/Alter)
  const vg = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.66); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(90,60,20,.28)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
  g.restore();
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
const sun = new THREE.DirectionalLight(0xffc68a, 0); sun.position.set(7, 5.2, -3.2); sun.target.position.set(0, 0, -4.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 25 }); sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
const stairLight = plight(0x9cc8ff, 4, 0.6, 2.7, 3.2, 8);
const kitchenLight = plight(0xfff0d8, 9, -2.3, 2.5, -2.0, 7);
const readLamp = plight(0xffb066, 0, 2.3, 1.45, -7.9, 7);
const moonLight = plight(0x5a7cff, 0, 3.2, 1.8, -8.9, 6);
const roomLight = plight(0xffe4c0, 5, 2.2, 2.4, -3.2, 6);
const roomMoon = plight(0x6f8cff, 0, 2.4, 1.7, -3.75, 4.5);     // Mondlicht im Zimmer (Nacht)
const hallLeak = plight(0xffd7a0, 0, -0.72, 1.5, -3.6, 1.8);     // Flurlicht, durch den Türspalt sichtbar
const gapSpill = plight(0xffcf96, 0, 1.15, 0.5, -3.35, 1.3);      // schwacher Lichtschein im Zimmer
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
const roomDoor = doorPanel(); roomDoor.position.set(HALL_W / 2, 0, -2.57); roomDoor.rotation.y = -Math.PI * 0.62; world.add(roomDoor);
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
  door4.add(mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: texMoon, transparent: true, roughness: 0.6 }), { x: 0.45, y: 1.58, z: 0.04, shadow: false }));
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
  fr.add(mesh(new THREE.PlaneGeometry(0.2, 0.25), toon(0xb4b4b4, { map: texRules }), { x: -0.04, y: 1.5, z: 0.313, rz: 0.03, shadow: false }));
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
  r.add(mesh(new RoundedBoxGeometry(1.9, 0.35, 1.0, 2, 0.05), M.bed, { x: 2.72, y: 0.2, z: -3.56, outline: 0.004 }));
  for (let i = 0; i < 2; i++) r.add(mesh(new THREE.BoxGeometry(0.45, 0.35, 0.4), M.card, { x: 1.55 + i * 0.12, y: 0.18 + i * 0.36, z: -2.52, ry: i * 0.3, outline: 0.004 }));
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
const M2 = makeMaterials();
// --- Zimmer v3: Fenster mit Mond, Bettdecke, Kissen, Lichtkeil am Boden ---
const roomX = new THREE.Group(); world.add(roomX);
{ roomX.add(mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ color: 0x1d2a5c }), { x: 2.2, y: 1.55, z: -4.04, shadow: false }));
  for (const [w, h, x, y] of [[0.9, 0.05, 2.2, 2.07], [0.9, 0.05, 2.2, 1.03], [0.05, 1.05, 1.77, 1.55], [0.05, 1.05, 2.63, 1.55], [0.84, 0.03, 2.2, 1.55], [0.03, 1.0, 2.2, 1.55]])
    roomX.add(mesh(new THREE.BoxGeometry(w, h, 0.04), M.frame, { x, y, z: -4.03, shadow: false }));
  roomX.add(mesh(new THREE.CircleGeometry(0.07, 24), new THREE.MeshBasicMaterial({ color: 0xdfe6ff }), { x: 2.38, y: 1.84, z: -4.035, shadow: false }));
  // Bettdecke: verbeulte Fläche über dem Bett
  const dg = new THREE.PlaneGeometry(1.08, 1.55, 40, 60); dg.rotateX(-Math.PI / 2); const p = dg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const ex = Math.abs(x) / 0.54;
    let y = 0.1 * Math.exp(-Math.pow(x / 0.28, 2)) * smooth(clamp((z + 0.75) / 0.4)) + 0.012 * Math.sin(z * 14 + x * 6) + 0.008 * Math.sin(x * 21 - z * 9);
    y -= smooth(clamp((ex - 0.78) / 0.22)) * 0.2; p.setY(i, y); }
  dg.computeVertexNormals();
  roomX.add(mesh(dg, toon(0x50607e, { side: THREE.DoubleSide }), { x: 2.55, y: 0.42, z: -3.56, ry: -Math.PI / 2 }));
  roomX.add(mesh(new RoundedBoxGeometry(0.62, 0.13, 0.36, 3, 0.06), M.pillow, { x: 3.42, y: 0.44, z: -3.56, ry: Math.PI / 2 }));
}
const wedgeMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
{ const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.7, -0.25); sh.lineTo(1.7, 0.35); sh.lineTo(0, 0.07); sh.closePath();
  const wg = new THREE.ShapeGeometry(sh); wg.rotateX(-Math.PI / 2);
  const wedge = new THREE.Mesh(wg, wedgeMat); wedge.position.set(0.95, 0.004, -3.42); roomX.add(wedge); }
// Handschuhe auf dem Beistelltisch (Wohnzimmer)
const glovesTable = new THREE.Group(); glovesTable.position.set(2.72, 0, -8.15); world.add(glovesTable);
{ glovesTable.add(mesh(new RoundedBoxGeometry(0.46, 0.035, 0.42, 2, 0.01), M.wood, { y: 0.46 }));
  for (const [x, z] of [[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]]) glovesTable.add(mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.45, 8), M.dark, { x, y: 0.225, z }));
  [[-0.08, 0.02, 0.5], [0.09, -0.04, -0.9]].forEach(([x, z, ry], i) => { const h = makeHand(M2g(), { glove: true, scale: 1.12 }); h.update(0.12 + i * 0.1, { spread: 0.2 });
    const b = new THREE.Group(); b.position.set(x, 0.495, z); b.rotation.set(0, ry, 0); h.g.rotation.x = 0; b.add(h.g);
    if (i) h.g.scale.x = -1; glovesTable.add(b); }); }
function M2g() { return M2.glove; }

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
const malte = makeMalte2(M2); world.add(malte.root);
malte.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

function setMaltePose(p) {
  const J = malte;
  J.root.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); J.root.rotation.y = p.ry ?? 0;
  J.hips.position.y = 0.93 + (p.bob ?? 0);
  J.torso.rotation.set(p.lean ?? 0, p.twist ?? 0, p.tilt ?? 0);
  J.head.rotation.set(p.hp ?? 0, p.hy ?? 0, p.hr ?? 0);
  const arm = (k, a) => { J['sh' + k].rotation.set(...(a.sh || [0, 0, 0])); J['el' + k].rotation.set(...(a.el || [0, 0, 0])); J['wr' + k].rotation.set(...(a.wr || [0, 0, 0]));
    J['hand' + k].update(a.curl ?? 0.2, { point: !!a.point }); };
  arm('L', p.armL || { sh: [0, 0, 0.12], el: [-0.25, 0, 0] });
  arm('R', p.armR || { sh: [0, 0, -0.12], el: [-0.25, 0, 0] });
  const w = p.walk ?? 0, wa = p.walkAmp ?? 0;
  J.legL.rotation.x = Math.sin(w) * wa; J.legR.rotation.x = -Math.sin(w) * wa;
  J.kneeL.rotation.x = Math.max(0, -Math.sin(w + 0.6)) * wa * 1.4; J.kneeR.rotation.x = Math.max(0, Math.sin(w + 0.6)) * wa * 1.4;
  J.ankL.rotation.x = -J.legL.rotation.x - J.kneeL.rotation.x * 0.6; J.ankR.rotation.x = -J.legR.rotation.x - J.kneeR.rotation.x * 0.6;
  // Gesicht: Kiefer aus Lip-Sync, Lächeln, Lider, Blick
  const o = clamp(p.mouth ?? 0), smile = clamp((p.smileW ?? 0.1) * 2.2);
  J._P = { jaw: clamp(o * 1.05), smile, brow: p.brow ?? 0.15 * o, furrow: p.furrow ?? 0 };
  const blink = p.blink ?? 0;
  J.eyes.forEach(e => e.set({ blink, gazeX: p.eyeX ?? 0, gazeY: p.eyeY ?? 0, squint: smile * 0.45 }));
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

const skinHand = new THREE.MeshPhysicalMaterial({ color: 0xe2a98a, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xff7a5a), emissive: 0x1a0805, emissiveIntensity: 0.3 });
const gloveMeshes = []; for (const wr of [malte.wrL, malte.wrR]) wr.traverse(o => { if (o.isMesh) gloveMeshes.push([o, o.geometry.type === 'LatheGeometry']); });
function setGloves(on) { for (const h of [malte.handL, malte.handR]) h.g.scale.setScalar(on ? 1 : 0.84); for (const [o, isCuff] of gloveMeshes) { if (isCuff) o.visible = on; else o.material = on ? M2.glove : skinHand; } }
// ---------- Figur: DU (3rd Person, Szene 8) ----------
const DU = makeDuCrouch(M2); const du = DU.root; world.add(du);
const duNote = mesh(new THREE.PlaneGeometry(0.09, 0.11), toon(0xe2d6b4, { side: THREE.DoubleSide }), { shadow: false }); du.add(duNote);
du.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

// ---------- POV-Hände (an der Kamera) ----------
const pov = new THREE.Group(); camera.add(pov);
const HL = makePovHand2(M2, true), HR = makePovHand2(M2, false);
pov.add(HL.g, HR.g);
const _hx = new THREE.Vector3(), _hy = new THREE.Vector3(), _hz = new THREE.Vector3(), _hm = new THREE.Matrix4();
function setHand(H, p) {
  H.g.visible = p.vis ?? true;
  H.g.position.set(p.x, p.y, p.z);
  if (p.fwd) { // Fingerrichtung + Handflächen-Normale (Kamera-Raum)
    _hz.set(...p.fwd).normalize().negate(); _hy.set(...p.palm).negate(); _hy.addScaledVector(_hz, -_hy.dot(_hz)).normalize();
    _hx.crossVectors(_hy, _hz); _hm.makeBasis(_hx, _hy, _hz); H.g.quaternion.setFromRotationMatrix(_hm);
  } else H.g.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'XYZ');
  if (H.g.visible) H.hand.update(p.curl ?? 0.15, { thumbCurl: p.thumb ?? (p.curl ?? 0.15) * 0.7, spread: p.spread ?? 0 });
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
const noteFolded = mesh(new THREE.PlaneGeometry(0.1, 0.13), toon(0xe2d6b4, { side: THREE.DoubleSide }), { rx: -Math.PI / 2, y: 0.004, outline: 0.002 });
world.add(noteFolded);
const noteHeld = new THREE.Group(); camera.add(noteHeld);
const noteL = new THREE.Group(), noteR = new THREE.Group(); noteHeld.add(noteL, noteR);
{ const texL = texNote.clone(); texL.repeat.set(0.5, 1); texL.offset.set(0, 0); texL.needsUpdate = true;
  const texR = texNote.clone(); texR.repeat.set(0.5, 1); texR.offset.set(0.5, 0); texR.needsUpdate = true;
  noteL.add(mesh(new THREE.PlaneGeometry(0.11, 0.165), new THREE.MeshBasicMaterial({ map: texL, side: THREE.DoubleSide, alphaTest: 0.4, color: 0xe6e0d4 }), { x: -0.055, shadow: false }));
  noteR.add(mesh(new THREE.PlaneGeometry(0.11, 0.165), new THREE.MeshBasicMaterial({ map: texR, side: THREE.DoubleSide, alphaTest: 0.4, color: 0xe6e0d4 }), { x: 0.055, shadow: false })); }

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
let lastBadge = '';
// Untertitel in 1–3-Wort-Häppchen (Schlüsselwort farbig)
const CHUNKS = [];
for (const l of TL.subs) { let cur = [];
  const flush = () => { if (cur.length) CHUNKS.push({ speaker: l.speaker, words: cur, start: cur[0].t, end: l.end }); cur = []; };
  l.words.forEach(w => { cur.push(w); if (cur.length >= 3 || /[.,!?…“]$/.test(w.w)) flush(); }); flush(); }
CHUNKS.forEach((c, i) => { const n = CHUNKS[i + 1]; if (n && n.start < c.end) c.end = n.start; });
const KNOCKS = [[11.65, 11.88, 0], [20.15, 20.38, 0], [22.95, 23.41, 1], [36.55, 36.75, 1], [37.45, 37.7, 2], [47.75, 47.97, 0]];
const sfxEl = $('sfx'), flashW = $('flashW'), glEl = $('gl');
let lastSfx = '';
function updateOverlays(tIn) {
  const END = 50.6, LOOP = 52.4;
  const t = tIn;
  const tail = t >= LOOP;
  // Titelkarte 0–6.0
  const ti = tail ? 0 : ease(t, 0, 0.3) * (1 - seg(t, 5.85, 6.0));
  titleEl.style.opacity = ti; titleEl.style.transform = `scale(${0.85 + 0.15 * ti})`;
  // Badges
  let txt = '', bk = 0;
  if (t >= 6.0 && t < 18.0) { txt = 'HEUTE MITTAG'; bk = ease(t, 6.0, 6.25); }
  else if (t >= 18.4 && t < 26.3) { txt = 'NACHT 1 · 01:47'; bk = ease(t, 18.4, 18.65); }
  else if (t >= 26.3 && t < END) { txt = 'NACHT 1 · 03:12'; bk = ease(t, 26.3, 26.55); }
  if (txt !== lastBadge) { nightEl.textContent = txt; const dayB = txt === 'HEUTE MITTAG';
    nightEl.style.background = dayB ? 'rgba(60,38,8,.85)' : 'rgba(10,18,40,.82)'; nightEl.style.color = dayB ? '#ffd27a' : '#9fc6ff'; nightEl.style.borderColor = dayB ? '#ffd27a' : '#9fc6ff'; lastBadge = txt; }
  nightEl.style.opacity = bk; nightEl.style.transform = `scale(${0.7 + 0.3 * bk})`;
  const pb = ease(t, 6.0, 6.25) * (t < END ? 1 : 0); partEl.style.opacity = pb; partEl.style.transform = `scale(${0.7 + 0.3 * pb})`;
  // Untertitel-Häppchen
  let ch = null;
  if (t < END) for (const c of CHUNKS) if (t >= c.start - 0.03 && t <= c.end + 0.12) ch = c;
  if (!ch) { if (lastSubKey) { subEl.innerHTML = ''; lastSubKey = ''; } }
  else {
    let cur = 0; ch.words.forEach((w, i) => { if (t >= w.t) cur = i; });
    const key = ch.start + ':' + cur;
    if (key !== lastSubKey) {
      const base = ch.speaker === 'malte' ? '#FFD21F' : '#FFFFFF', acc = ch.speaker === 'malte' ? '#FFFFFF' : '#FF4D5E';
      let ki = 0; ch.words.forEach((w, i) => { if (w.w.replace(/[^\p{L}]/gu, '').length > ch.words[ki].w.replace(/[^\p{L}]/gu, '').length) ki = i; });
      subEl.innerHTML = ch.words.map((w, i) => `<span style="color:${i === ki && ch.words.length > 1 ? acc : base};${i === cur ? 'transform:scale(1.1);' : ''}${i > cur ? 'opacity:0;' : ''}">${w.w}</span>`).join(' ');
      lastSubKey = key;
    }
    const pop = ease(t, ch.start - 0.03, ch.start + 0.07); subEl.style.transform = `scale(${0.82 + 0.18 * pop})`; subEl.style.opacity = pop;
  }
  // KLOPF-Texte
  let sfx = '', sk = 0, col = '#fff';
  for (const [k1, k2, kind] of KNOCKS) if (t >= k1 - 0.02 && t < k2 + 0.55) { const w = kind === 1 ? 'klopf.' : kind === 2 ? 'KLOPF!' : 'KLOPF.'; sfx = t >= k2 - 0.02 ? w + ' ' + w : w; sk = 1 - seg(t, k2 + 0.35, k2 + 0.55); col = kind === 2 ? '#FF4D5E' : '#fff'; }
  if (sfx !== lastSfx) { sfxEl.textContent = sfx; sfxEl.style.color = col; lastSfx = sfx; }
  sfxEl.style.opacity = sfx ? sk : 0;
  // Erinnerungs-Look + weißer Blitz
  const sh = shotAt(t);
  const mem = !tail && sh && sh.mem;
  glEl.style.filter = mem ? 'sepia(.5) saturate(.75) brightness(1.1) contrast(1.06) blur(0.6px)' : 'none';
  let wf = 0; for (const s of SHOTS) if (s.mem) wf = Math.max(wf, clamp(1 - Math.abs(t - s.a) / 0.09), clamp(1 - Math.abs(t - s.b) / 0.09) * 0.7);
  flashW.style.opacity = tail ? 0 : wf * 0.85;
  // Endkarte (Split-Screen A/B)
  if (t >= END && !tail) { endEl.style.display = 'block'; endEl.style.opacity = 1;
    const ka = ease(t, END, END + 0.25), kb = ease(t, END + 0.12, END + 0.37), km = ease(t, END + 0.35, END + 0.55), kh = ease(t, END + 0.6, END + 0.85);
    endEl.children[0].style.transform = `translateX(${(1 - ka) * -100}%)`; endEl.children[1].style.transform = `translateX(${(1 - kb) * 100}%)`;
    endEl.children[2].style.transform = `scale(${0.5 + 0.5 * km})`; endEl.children[2].style.opacity = km; endEl.children[3].style.opacity = kh; }
  else endEl.style.display = 'none';
  // Schwarzblenden
  const dip = (c, r) => clamp(1 - Math.abs(t - c) / r);
  let f = Math.max(dip(5.97, 0.14), dip(18.15, 0.25), dip(26.2, 0.2), dip(29.25, 0.2));
  if (t > END - 0.02 && t < END + 0.02) f = 1;
  if (t > LOOP - 0.03 && t < LOOP + 0.03) f = 1;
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
function malteMouth(t) { let m = 0; for (const id of ['m1s', 'm2', 'm3', 'm4', 'm5', 'm6']) m = Math.max(m, lip(t, id)); return m; }
function blinkAt(t, times) { let b = 0; for (const bt of times) b = Math.max(b, 1 - Math.abs(t - bt) / 0.08); return clamp(b); }

const HAND_HIDE = { vis: false, x: 0, y: -1, z: 0 };
function setDay(isDay) {
  hemi.intensity = isDay ? 1.0 : 0.06; hemi.color.set(isDay ? 0xfff1de : 0x4a5a9a);
  lampA.intensity = isDay ? 8 : 0; lampC.intensity = isDay ? 8 : 0; keySpot.intensity = isDay ? 30 : 0;
  kitchenLight.intensity = isDay ? 9 : 0; roomLight.intensity = isDay ? 5 : 0; stairLight.intensity = isDay ? 10 : 0;
  lampShades.forEach(s => s.material.emissiveIntensity = isDay ? 0.9 : 0.0);
  scene.background.set(isDay ? 0x0b0d14 : 0x020308);
  scene.environmentIntensity = isDay ? 0.3 : 0.03;
  sun.intensity = PS2 && isDay ? 5.5 : 0;
  if (PS2 && isDay) { lampA.intensity *= 0.55; lampC.intensity *= 0.55; keySpot.intensity *= 0.45; hemi.color.set(0xbcd4ff); hemi.groundColor.set(0x6a4a2a); hemi.intensity = 0.8; }
}

function flashbackOld(t, mouth) { // alte S2–S4 (Zeit um 3.9 s verschoben)
  let mp;
  if (false) {}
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
    setHand(HL, { x: -0.262, y: -0.53, z: -0.48, fwd: [0.1, -0.35, -1], palm: [1, 0, 0], curl: 0.4 });
    setHand(HR, { x: 0.262, y: -0.53, z: -0.48, fwd: [-0.1, -0.35, -1], palm: [-1, 0, 0], curl: 0.4 });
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
    setHand(HL, { x: -0.262, y: -0.61, z: -0.48, fwd: [0.1, -0.4, -1], palm: [1, 0, 0], curl: 0.4 });
    setHand(HR, { x: 0.262, y: -0.61, z: -0.48, fwd: [-0.1, -0.4, -1], palm: [-1, 0, 0], curl: 0.4 });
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
}
function noteOld(t) { // alte S6–S7 (Zeit um 18.6 s verschoben)
  if (false) {}
  else if (t < 21.9) { // ===== S6 ANTWORT =====
    flash.intensity = kf(t, [[18.4, 0.75], [19.5, 0.75], [20.2, 0.5]]); handFill.intensity = 0.45; moonLight.intensity = 3; dust.visible = true; malte.root.visible = false;
    const jolt = Math.exp(-Math.pow((t - 18.9) / 0.15, 2)) * 0.01 + Math.exp(-Math.pow((t - 19.15) / 0.15, 2)) * 0.01;
    const down = ease(t, 19.45, 20.15);
    camLook(V(0.05 + wob(t) * 0.004 + jolt, lerp(1.52, 0.52, down), lerp(-7.85, -8.0, down)), V(lerp(0.17, 0.02, down), lerp(1.36, 0.02, down), lerp(-9.85, -8.95, down)), 70, 0);
    phone.visible = true; phone.position.set(-0.2, -0.3, -0.42); phone.rotation.set(-1.1, 0.2, 0);
    setHand(HL, { x: -0.2, y: -0.335, z: -0.35, fwd: [0.15, 0.35, -1], palm: [0.15, 1, 0.3], curl: 0.75, thumb: 0.5 });
    noteFolded.visible = true; const sl = ease(t, 19.9, 21.2);
    noteFolded.position.set(0.05, 0.004, lerp(-9.02, -8.62, sl)); noteFolded.rotation.z = 0.25 * sl;
    const reach = ease(t, 21.1, 21.7);
    setHand(HR, { vis: reach > 0.01, x: lerp(0.25, 0.05, reach), y: lerp(-0.55, -0.3, reach), z: lerp(-0.25, -0.4, reach), fwd: [-0.1, -0.7, -0.7], palm: [0, -0.7, 0.7], curl: 0.2 * (1 - reach) + 0.55 * ease(t, 21.6, 21.85), spread: 0.4 });
  }
  else if (t < 26.6) { // ===== S7 DER ZETTEL =====
    flash.intensity = kf(t, [[21.9, 0.45], [24.5, 0.45], [25.6, 0.75]]); handFill.intensity = 0.35; moonLight.intensity = 3; dust.visible = true; malte.root.visible = false;
    const tiltUp = 0;
    camLook(V(0.03 + wob(t, 1.6) * 0.004, 0.52, -8.0), V(0.02, lerp(0.15, 1.35, tiltUp), -8.95), 66, 0);
    const unf = ease(t, 22.0, 22.7);
    noteHeld.visible = true; const tr = Math.sin(t * 23) * 0.002 + Math.sin(t * 31) * 0.0015;
    noteHeld.position.set(tr, lerp(-0.1, 0.035, ease(t, 21.9, 22.4)) - tiltUp * 0.62, -0.375); noteHeld.rotation.set(0.05 - tiltUp * 0.6, 0, tr * 4);
    noteL.rotation.y = lerp(-2.6, 0, unf); noteR.rotation.y = 0;
    const nb = noteHeld.position.y - 0.08 * Math.cos(tiltUp * 0.6); const nz = -0.375 - 0.08 * Math.sin(tiltUp * 0.6) * 0;
    setHand(HL, { x: -0.13 + tr, y: nb - 0.03, z: nz - 0.016, fwd: [0.75, 1, -0.1 - tiltUp * 0.6], palm: [0.3, -0.2, 1], curl: 0.04, thumb: 0.35 });
    setHand(HR, { x: 0.13 + tr, y: nb - 0.03, z: nz - 0.016, fwd: [-0.75, 1, -0.1 - tiltUp * 0.6], palm: [-0.3, -0.2, 1], curl: 0.04, thumb: 0.35 });
    phone.visible = false;
  }
}

const BED_POS = V(3.4, 0.68, -3.58), BED_LOOK = V(0.9, 0.82, -3.12);
function bedCam(t, push = 0, extra = V(0, 0, 0)) {
  const br = Math.sin(t * 1.6) * 0.006;
  const pos = BED_POS.clone().add(V(-0.12 * push, br + 0.05 * push, 0.02 * push));
  camLook(pos, BED_LOOK.clone().add(extra).add(V(0, wob(t, 0.3) * 0.015, wob(t, 0.4) * 0.02)), 64 - 10 * push, 0.04);
}
function nightRoom() { hemi.intensity = 0.05; roomMoon.intensity = 2.6; scene.environmentIntensity = 0.02; }
function sleepingMalte(t) { // liegt auf dem Sofa, Gesicht zur Kamera, atmet
  const br = Math.sin(t * 1.9);
  setMaltePose({ x: 3.42, y: 0.6, z: -6.9, ry: 0, lean: 0.015 * br, armL: { sh: [0.05, 0, 0.1], el: [-0.15, 0, 0], curl: 0.4 }, armR: { sh: [0.05, 0, -0.1], el: [-0.15, 0, 0], curl: 0.4 },
    mouth: 0.08 + 0.04 * br, smileW: 0.0, blink: 1, hp: 0.1, hy: -0.75 });
  malte.root.rotation.x = -Math.PI / 2;
  sleeper.visible = true; sleeper.children[1].visible = sleeper.children[2].visible = false;
  const bl = sleeper.children[0]; bl.position.set(-0.08, 0.6 + 0.006 * br, 0.28); bl.scale.set(1.25, 0.75, 1);
}

// ---------- v4 Schnittliste: Close-ups, Erinnerungs-Blitze ----------
const HEADP = () => { malte.root.updateMatrixWorld(true); return malte.head.getWorldPosition(new THREE.Vector3()).add(V(0, 0.06, 0)); };
const NOTEP = () => noteFolded.getWorldPosition(new THREE.Vector3());
const SHOTS = [
  { a: 1.0, b: 2.55, cam: [3.05, 0.85, -3.25], look: [2.25, 1.5, -4.05], fov: 46, hide: 1 },          // Fenster mit Mond
  { a: 3.65, b: 4.6, mem: t => 8.6 + (t - 3.65) * 0.4 },                                              // Erinnerung: Tür 4 + Malte
  { a: 8.25, b: 8.95, cam: [0.55, 1.5, -3.2], look: [-0.88, 1.0, -4.6], fov: 58, hide: 1 },          // Bad
  { a: 8.95, b: 9.8, cam: [0.75, 1.6, -2.75], look: [2.9, 0.6, -3.6], fov: 50, hide: 1 },              // dein Zimmer
  { a: 12.3, b: 12.75, tgt: () => V(0.5, 1.19, -8.95), size: 0.4 },                                    // Vorhängeschloss
  { a: 12.75, b: 14.2, tgt: HEADP, size: 0.55 },                                                       // „Ist nur Abstellraum.“
  { a: 15.85, b: 16.6, tgt: HEADP, size: 0.95 },                                                        // „Darum so billig.“
  { a: 19.0, b: 20.05, tgt: () => V(1.05, 0.95, -3.4), size: 1.25 },                                    // Schatten im Türspalt
  { a: 22.55, b: 23.7, mem: t => 7.55 + (t - 22.55) * 0.5 },                                           // Erinnerung: Malte klopft
  { a: 24.3, b: 26.3, tgt: () => V(1.05, 1.0, -3.4), size: t => lerp(1.9, 1.15, ease(t, 24.3, 26.3)) }, // „Wer klopft …?“
  { a: 27.9, b: 28.85, tgt: () => V(1.0, 1.0, -3.3), size: 1.7, hide: 1 },
  { a: 31.5, b: 32.2, tgt: () => HEADP().add(V(0, -0.06, 0.25)), size: 1.15, hide: 1 },                                                // schlafendes Gesicht
  { a: 32.2, b: 32.9, tgt: () => V(2.72, 0.5, -8.15), size: 0.55, hide: 1 },                            // Handschuhe
  { a: 34.7, b: 35.6, tgt: () => V(0.5, 1.2, -8.95), size: 0.5 },                                      // Schloss im Taschenlampenlicht
  { a: 38.4, b: 39.6, tgt: NOTEP, size: 0.4, hide: 1 },                                                // Zettel unter der Tür
  { a: 41.7, b: 42.95, fovMul: 0.78 },                                                                 // „Er schläft.“ näher
  { a: 43.6, b: 44.7, cam: [0.03, 0.35, -8.25], look: [0.0, 1.55, -8.97], fov: 62, hide: 1 },           // Tür 4 von unten
  { a: 45.35, b: 45.85, tgt: () => V(3.1, 0.55, -8.0), size: 1.3 },                                    // leeres Sofa + Handschuhe
  { a: 47.4, b: 48.15, tgt: () => { malte.root.updateMatrixWorld(true); return malte.wrR.getWorldPosition(new THREE.Vector3()); }, size: 0.8 },                                    // nackte Hand klopft
  { a: 48.15, b: 49.1, tgt: HEADP, size: 0.55 },                                                       // „…Ist nur“
];
const shotAt = t => SHOTS.find(s => t >= s.a && t < s.b);
function applyShot(sh, t) {
  if (!sh || sh.mem) return;
  if (sh.hide) { setHand(HL, HAND_HIDE); setHand(HR, HAND_HIDE); phone.visible = false; box.visible = false; noteHeld.visible = false; }
  if (sh.cam) { camLook(V(...sh.cam).add(V(wob(t) * 0.004, wob(t, 1.3) * 0.003, 0)), V(...sh.look), sh.fov, 0); return; }
  if (sh.fovMul) { camera.fov *= sh.fovMul; camera.updateProjectionMatrix(); return; }
  const tg = sh.tgt(); const d = camera.position.distanceTo(tg); const size = typeof sh.size === 'function' ? sh.size(t) : sh.size;
  tg.add(V(wob(t, 0.9) * 0.006 * d, wob(t, 1.2) * 0.004 * d, 0));
  camLook(camera.position.clone(), tg, 2 * Math.atan(size / 2 / d) * 180 / Math.PI, 0);
}
function renderAt(tIn) {
  const t = tIn >= 52.4 ? 0.0 : Math.min(tIn, 50.58); // Loop-Ende: zurück ins Bett
  const day = t >= 6.0 && t < 18.2;
  setDay(day);
  flash.intensity = 0; handFill.intensity = 0; floorSpot.intensity = 0; readLamp.intensity = 0; moonLight.intensity = 0; living.userData.shade.material.emissiveIntensity = 0;
  roomMoon.intensity = 0; hallLeak.intensity = 0; gapSpill.intensity = 0; wedgeMat.opacity = 0;
  M2.glove.emissive.set(0x000000);
  sleeper.visible = false; du.visible = false; box.visible = false; phone.visible = false; noteFolded.visible = false; noteHeld.visible = false; dust.visible = false; glint.visible = false;
  drips.forEach(d => d.visible = false);
  setHand(HL, HAND_HIDE); setHand(HR, HAND_HIDE);
  frontDoor.rotation.y = -Math.PI * 0.55; malte.root.visible = true; malte.root.rotation.x = 0; setGloves(true);
  roomDoor.rotation.y = day ? -Math.PI * 0.62 : Math.PI / 2 - 0.42;
  { const bl = sleeper.children[0]; bl.position.set(0, 0.55, 0); bl.scale.set(1.2, 1, 1); sleeper.children[1].visible = sleeper.children[2].visible = true; }
  door4.userData.lock.rotation.z = 0;
  let mp = { x: 0, z: -9.6, ry: 0 }; // Standard: versteckt hinter Tür 4
  const mouth = malteMouth(t);
  setMaltePose(mp);

  const SH = shotAt(t);
  if (SH && SH.mem) { setDay(true); roomDoor.rotation.y = -Math.PI * 0.62; flashbackOld(SH.mem(t), 0); }
  else if (t < 6.0) { // ===== S0 BETT – ERSTE NACHT =====
    nightRoom(); malte.root.visible = false;
    bedCam(t, 0.35 * ease(t, 0, 6), V(0, 0, 0));
  }
  else if (t < 7.5) { // ===== S1 EINZUG (Rückblende) =====
    const u = t - 6.0;
    frontDoor.rotation.y = -Math.PI * 0.55 * ease(u, 0, 0.45);
    const hb = Math.sin(t * 2.2) * 0.006;
    camLook(V(0.02 + wob(t) * 0.01, 1.58 + hb, 1.75 - ease(u, 0, 1.5) * 0.35), V(0, 1.45, -6), 66, wob(t, 0.7) * 0.01);
    const wave = Math.sin(u * 9) * 0.45 * ease(u, 0.2, 0.45);
    mp = { x: 0.05, z: -0.55, ry: 0, lean: -0.05, armR: { sh: [-0.2, 0, -2.55 * ease(u, 0.05, 0.4) - 0.1], el: [-0.2, 0, wave], curl: 0.05 },
      armL: { sh: [0.05, 0, 0.15], el: [-0.35, 0, 0], curl: 0.3 }, mouth, smileW: 0.25, blink: blinkAt(t, [7.3]), hp: -0.08 };
    setMaltePose(mp);
    malte.root.updateMatrixWorld(true); malte.wrR.getWorldPosition(_v);
    drips.forEach((d, i) => { const ph = ((t * 1.3 + i * 0.37) % 1); d.visible = u > 0.3; d.position.set(_v.x + (i - 2) * 0.012, _v.y - 0.12 - ph * ph * 1.2, _v.z + 0.02); d.material.opacity = 0.85 * (1 - ph); });
    box.visible = true; box.position.set(0.0, -0.53 + Math.sin(t * 2.2) * 0.008, -0.62); box.rotation.set(0.12, 0.05, 0.02);
    setHand(HL, { x: -0.262, y: -0.47, z: -0.5, fwd: [0.1, -0.25, -1], palm: [1, 0, 0], curl: 0.4 });
    setHand(HR, { x: 0.262, y: -0.47, z: -0.5, fwd: [-0.1, -0.25, -1], palm: [-1, 0, 0], curl: 0.4 });
    glint.visible = true; const gl = 0.5 + 0.5 * Math.sin(t * 5.5); glint.scale.set(0.1 + 0.08 * gl, 0.1 + 0.08 * gl, 1);
  }
  else if (t < 18.2) { // ===== S2–S4 (Rückblende) =====
    flashbackOld(t - 3.9, mouth);
  }
  else if (t < 26.3) { // ===== S5 BETT · 01:47 – Flurlicht, Schritte, zweimal Klopfen =====
    nightRoom();
    const on = ease(t, 18.68, 18.74) * (1 - ease(t, 20.68, 20.74));
    // Malte läuft am Spalt vorbei (Schatten-Dips)
    const wz = lerp(-1.6, -6.2, seg(t, 18.9, 20.05)); const walkOn = t > 18.9 && t < 20.05;
    const dip = walkOn ? 1 - 0.75 * Math.exp(-Math.pow((wz + 3.35) / 0.3, 2)) : 1;
    hallLeak.intensity = 7 * on * dip; gapSpill.intensity = 0.9 * on * dip; wedgeMat.opacity = 0.16 * on * dip;
    if (walkOn) { const st = (t - 18.9) * 9; setMaltePose({ x: 0.1, z: wz, ry: Math.PI, walk: st, walkAmp: 0.32, bob: Math.abs(Math.sin(st)) * 0.015 }); }
    else malte.root.visible = false;
    const look = 0.55 * ease(t, 18.75, 19.3);
    bedCam(t, 0.35 + 0.25 * ease(t, 21.0, 26.0), V(0, 0.05 * look, -0.2 * look));
  }
  else if (t < 29.3) { // ===== S6 BETT · 03:12 – Handy =====
    nightRoom(); malte.root.visible = false;
    const rise = ease(t, 28.85, 29.3);
    bedCam(t, 0.45, V(0, 0.2 * rise, 0));
    camera.position.y += 0.25 * rise; camera.position.x -= 0.2 * rise;
    phone.visible = true; handFill.intensity = 0.5; roomMoon.intensity = 2.0;
    const py = -0.03 - 0.3 * ease(t, 28.6, 29.0);
    phone.position.set(0.0, py, -0.46); phone.rotation.set(0.05, 0.08, 0.03);
    setHand(HL, { x: -0.005, y: py - 0.16, z: -0.46 - 0.016, fwd: [0.1, 1, -0.1], palm: [0.1, -0.05, 1], curl: 0.12, thumb: 0.2 });
  }
  else if (t < 37.0) { // ===== S7 FLUR · 03:12 – schlafender Malte, Tür 4, Klopfen =====
    flash.intensity = kf(t, [[29.3, 12], [30.8, 12], [31.2, 3.5], [32.9, 3.5], [33.5, 6], [35.3, 0.75]]); handFill.intensity = 0.45; moonLight.intensity = 3; dust.visible = true;
    sleepingMalte(t);
    const walkK = ease(t, 29.4, 31.2); const walkK2 = ease(t, 33.4, 35.2);
    const walking = (t > 29.4 && t < 31.1) || (t > 33.5 && t < 35.1) ? 1 : 0;
    const step = (t - 29.4) * 8;
    const pos = V(lerp(0.55, 0.05, ease(t, 29.3, 30.2)), 1.52 + Math.abs(Math.sin(step * 0.5)) * 0.018 * walking, lerp(-3.0, -7.2, walkK) + lerp(0, -0.65, walkK2));
    const side = ease(t, 30.9, 31.4) * (1 - ease(t, 33.0, 33.5));
    const fwdLook = V(lerp(-0.3, 0.12, ease(t, 29.3, 30.2)), 1.3, pos.z - 2);
    const sofaLook = V(3.4, 0.72, -7.75);
    const look = fwdLook.clone().lerp(sofaLook, side);
    look.y = lerp(look.y, 1.36, ease(t, 34.8, 35.4) * (1 - side));
    camLook(V(pos.x + wob(t) * 0.006, pos.y, pos.z), look, lerp(70, 62, side), Math.sin(step * 0.5) * 0.008 * walking);
    phone.visible = true;
    phone.position.set(-0.2, -0.3, -0.42); phone.rotation.set(-1.1, 0.2, 0);
    setHand(HL, { x: -0.2, y: -0.335, z: -0.35, fwd: [0.15, 0.35, -1], palm: [0.15, 1, 0.3], curl: 0.75, thumb: 0.5 });
    const knock = (tk) => Math.exp(-Math.pow((t - tk) / 0.05, 2));
    const kn = knock(36.55) + knock(36.75); const raise = ease(t, 36.05, 36.35) * (1 - ease(t, 36.8, 37.0));
    setHand(HR, { vis: raise > 0.01, x: 0.12, y: lerp(-0.5, -0.06, raise), z: lerp(-0.4, -0.58, raise) - kn * 0.12, fwd: [-0.15, 0.25, -1], palm: [-1, 0, -0.15], curl: 1.0, thumb: 0.9 });
  }
  else if (t < 44.7) { // ===== S8 DER ZETTEL =====
    noteOld(t - 18.6);
  }
  else if (t < 46.1) { // ===== S9 SOFA LEER – Licht geht hinter dir an =====
    moonLight.intensity = 3; dust.visible = true; malte.root.visible = false;
    sleeper.visible = true; sleeper.children[1].visible = sleeper.children[2].visible = false;
    { const bl = sleeper.children[0]; bl.position.set(-0.05, 0.5, 0.55); bl.scale.set(1.35, 0.45, 0.55); bl.rotation.z = 0.0; }
    const pan = ease(t, 44.72, 45.35);
    const on = ease(t, 45.88, 45.95);
    flash.intensity = lerp(0.75, 4, pan); handFill.intensity = 0.3;
    lampA.intensity = 8 * on; keySpot.intensity = 30 * on; lampShades[0].material.emissiveIntensity = 0.9 * on; lampShades[1].material.emissiveIntensity = 0.9 * on; hemi.intensity = 0.06 + 0.3 * on;
    const pos = V(lerp(0.03, 0.15, pan), lerp(0.52, 0.66, pan), lerp(-8.0, -7.62, pan));
    const tgt = V(0.02, 0.15, -8.95).lerp(V(3.45, 0.6, -7.85), pan);
    const jolt = Math.exp(-Math.pow((t - 45.95) / 0.08, 2)) * 0.012;
    camLook(V(pos.x + wob(t, 1.4) * 0.004, pos.y + jolt, pos.z), tgt, lerp(66, 58, pan), 0);
    noteHeld.visible = pan < 0.6; noteHeld.position.set(0, 0.035 - pan * 0.5, -0.375); noteL.rotation.y = 0; noteR.rotation.y = 0; noteHeld.rotation.set(0.05, 0, 0);
    const nb = noteHeld.position.y - 0.08;
    setHand(HL, { vis: pan < 0.6, x: -0.13, y: nb - 0.03, z: -0.391, fwd: [0.75, 1, -0.1], palm: [0.3, -0.2, 1], curl: 0.04, thumb: 0.35 });
    setHand(HR, { vis: pan < 0.6, x: 0.13, y: nb - 0.03, z: -0.391, fwd: [-0.75, 1, -0.1], palm: [-0.3, -0.2, 1], curl: 0.04, thumb: 0.35 });
  }
  else { // ===== S10 MALTE STEHT HINTER DIR – ohne Handschuhe =====
    lampA.intensity = 8; keySpot.intensity = 30; lampShades[0].material.emissiveIntensity = 0.9; lampShades[1].material.emissiveIntensity = 0.9;
    moonLight.intensity = 2; hemi.intensity = 0.3; floorSpot.intensity = 9; floorSpot.target.position.set(0.6, 1.55, -6.75);
    sleeper.visible = true; sleeper.children[1].visible = sleeper.children[2].visible = false;
    { const bl = sleeper.children[0]; bl.position.set(-0.05, 0.5, 0.55); bl.scale.set(1.35, 0.45, 0.55); }
    const push = ease(t, 46.1, 50.6);
    camLook(V(lerp(-0.42, -0.3, push), lerp(0.42, 0.47, push), lerp(-8.78, -8.62, push)), V(0.7, 1.32, -6.8), lerp(56, 47, push), 0);
    du.visible = true; du.position.set(0.24, 0, -8.24); du.scale.setScalar(0.88);
    const turn = ease(t, 46.15, 46.5);
    du.rotation.y = lerp(Math.PI, Math.PI - 1.7, turn); DU.head.rotation.y = lerp(0, 0.85, turn);
    duNote.position.set(0.1, 0.42, -0.16); duNote.rotation.set(0.3, 0.4, 0.2); duNote.visible = turn > 0.3;
    setGloves(false);
    const knock = (tk) => Math.exp(-Math.pow((t - tk) / 0.05, 2));
    const kn = knock(47.75) + knock(47.97); const raise = ease(t, 47.35, 47.6) * (1 - ease(t, 48.4, 48.9));
    mp = { x: 0.58, z: -6.72, ry: Math.PI + 0.12, lean: -0.03,
      armR: { sh: [lerp(0, 0.35, raise), lerp(0, 0.7, raise), lerp(-0.1, -1.2, raise) - kn * 0.12], el: [lerp(-0.2, -0.75, raise) - kn * 0.4, 0, 0], curl: lerp(0.35, 0.95, raise) },
      armL: { sh: [0, 0, 0.12], el: [-0.25, 0, 0], curl: 0.35 },
      mouth, smileW: 0.3 + 0.15 * ease(t, 48.6, 49.2), blink: blinkAt(t, [46.3, 49.6]), hp: 0.0, hr: 0.15 * ease(t, 48.3, 48.8) };
    setMaltePose(mp); headToCamera(0.85);
    const drop = ease(t, 47.25, 47.55) * (1 - ease(t, 48.3, 48.6)); malte.eyes.forEach(e => e.set({ blink: 0, gazeX: 0, gazeY: -0.9 * drop, squint: 0.3 }));
  }
  applyShot(SH, t);
  // Staub im Lichtkegel
  if (dust.visible) { for (let i = 0; i < DN; i++) { const s = dseed[i]; dpos[i * 3] = (s[0] - 0.5) * 0.5 + Math.sin(t * 0.3 + s[3] * 6) * 0.03; dpos[i * 3 + 1] = (s[1] - 0.5) * 0.5 - 0.05 + Math.sin(t * 0.25 + s[2] * 6) * 0.04; dpos[i * 3 + 2] = -0.4 - s[2] * 1.6; } dustGeo.attributes.position.needsUpdate = true; }
  if (Q.get('cam')) { const c = Q.get('cam').split(',').map(Number); camLook(V(c[0], c[1], c[2]), V(c[3], c[4], c[5]), c[6] || 30, 0); }
  if (Q.get('nohud')) { for (const id of ['title', 'sub', 'night', 'part']) $(id).style.visibility = 'hidden'; }
  if (malte.root.visible && malte._P) updateMalteGeometry(malte, malte._P);
  composer.render();
  updateOverlays(tIn);
}
if (PS2) { const seen = new Set(); scene.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; for (const m of [].concat(o.material)) if (!seen.has(m)) { seen.add(m); m.flatShading = true; if (m.roughness !== undefined) m.roughness = Math.max(m.roughness, 0.7); m.clearcoat = 0; m.needsUpdate = true; } }); }
window.renderAt = renderAt;
await document.fonts.ready;
renderAt(0);
window.READY = true;
