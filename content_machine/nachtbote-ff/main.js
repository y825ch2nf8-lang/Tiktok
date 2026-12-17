// Nach 22 Uhr – Der Nachtbote · Stilprobe "Found Footage + Wärmebild"
// Handyaufnahme durch den Türspion (three.js-Treppenhaus, 540×960) → DOF + Bloom → Camcorder-Pass (vhs.js) → 1080×1920.
// Twist-Moment: Umschalten auf Wärmebild – alles im Treppenhaus ist warm, nur der Bote nicht.
import * as THREE from 'three';
import { makePost } from '/core/three/post.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clamp, seg, ss, lerp, hash, vnoise } from '/core/lib.js';
import { VHS } from './vhs.js';
import { drawOSD } from './osd.js';

for (const f of ["40px InterB", "40px InterBold", "40px Mono"]) await document.fonts.load(f);
const W = 1080, H = 1920, SW = 540, SH = 960;
const T = { tear: [2.0, 2.45], thermal: 2.3, dur: 4 };

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0, 0, 0);
const camera = new THREE.PerspectiveCamera(120, SW / SH, .03, 60); camera.rotation.order = 'YXZ';
const post = makePost(renderer, scene, camera, SW, SH, { ssaa: 1, ao: true, aoRadius: .4, aoAmt: .7 });
post.bloom.strength = .55; post.bloom.radius = .5; post.bloom.threshold = .95;
post.vig.uniforms.amt.value = 0; post.dof.maxCoc = 6;
const osdCv = document.createElement('canvas'); osdCv.width = SW; osdCv.height = SH;
const osdTex = new THREE.CanvasTexture(osdCv); osdTex.minFilter = osdTex.magFilter = THREE.LinearFilter; osdTex.generateMipmaps = false;
const vhs = new ShaderPass(VHS);
vhs.uniforms.tOSD.value = osdTex; vhs.uniforms.res.value = [W, H]; vhs.uniforms.src.value = [SW, SH];
post.composer.addPass(vhs);

// ————— Texturen (prozedural) —————
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const R = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
function grime(x, w, h, n, a) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(40,32,20,${a * R()})`; const r = 4 + R() * 40; x.beginPath(); x.ellipse(R() * w, R() * h, r * 2, r, 0, 0, 7); x.fill(); } }
// Wand: unten Ölfarbe graugrün bis 1,35 m, Trennstrich, oben gebrochenes Weiß; Höhe 2,75 m auf 1024 px
const wallTex = cv(512, 1024, (x, w, h) => {
  const yb = h * (1 - 1.35 / 2.75);
  x.fillStyle = '#c9c3ad'; x.fillRect(0, 0, w, yb);
  x.fillStyle = '#5f6b58'; x.fillRect(0, yb, w, h - yb);
  x.fillStyle = '#3b4236'; x.fillRect(0, yb - 3, w, 6);
  grime(x, w, h, 120, .05);
  for (let i = 0; i < 18; i++) { x.fillStyle = 'rgba(60,50,30,.10)'; x.fillRect(R() * w, yb + R() * 30, 2 + R() * 4, 30 + R() * 120); }   // Laufspuren
  x.fillStyle = 'rgba(30,25,15,.18)'; x.fillRect(0, h - 26, w, 26);   // Sockel schmutzig
});
wallTex.wrapS = THREE.RepeatWrapping;
const floorTex = cv(512, 512, (x, w, h) => {
  x.fillStyle = '#8b8375'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) { const g = 60 + R() * 140; x.fillStyle = `rgb(${g},${g * .95},${g * .88})`; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }   // Terrazzo
  grime(x, w, h, 40, .06);
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(3, 3);
const doorTex = cv(256, 512, (x, w, h) => {
  x.fillStyle = '#6e4a2c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(30,18,8,${.1 + R() * .15})`; x.lineWidth = 1 + R() * 2; x.beginPath(); const xx = R() * w; x.moveTo(xx, 0); x.bezierCurveTo(xx + 8, h * .3, xx - 8, h * .6, xx + 4, h); x.stroke(); }
  x.strokeStyle = 'rgba(20,12,5,.5)'; x.lineWidth = 4; x.strokeRect(26, 30, w - 52, h * .4); x.strokeRect(26, h * .5, w - 52, h * .42);
  x.fillStyle = '#d8d2bf'; x.fillRect(w * .3, h * .43, w * .4, 22); x.fillStyle = '#222'; x.font = 'bold 15px InterBold'; x.textAlign = 'center'; x.fillText('BEHRENS', w / 2, h * .43 + 17);
});
// Der Bote (Billboard): Kapuze, Gesicht schwarz mit zwei Lichtpunkten, Warnweste mit Reflexstreifen, Paket mit rotem X
const BW = 768, BH = 1048;
function drawBote(x, w, h, mode) {
  const body = mode === 'mask' ? '#fff' : '#17181c';
  const P = (a, b) => [a * w, b * h];
  x.fillStyle = body;
  // Schultern/Torso
  x.beginPath(); x.moveTo(...P(.04, 1)); x.bezierCurveTo(...P(.02, .62), ...P(.08, .44), ...P(.3, .38));
  x.lineTo(...P(.7, .38)); x.bezierCurveTo(...P(.92, .44), ...P(.98, .62), ...P(.96, 1)); x.closePath(); x.fill();
  // Kapuze
  x.beginPath(); x.moveTo(...P(.28, .42)); x.bezierCurveTo(...P(.24, .2), ...P(.32, .03), ...P(.5, .03));
  x.bezierCurveTo(...P(.68, .03), ...P(.76, .2), ...P(.72, .42)); x.closePath(); x.fill();
  if (mode === 'mask') return;
  // Kapuzenfalten
  x.strokeStyle = 'rgba(70,72,80,.6)'; x.lineWidth = 6;
  x.beginPath(); x.moveTo(...P(.33, .38)); x.bezierCurveTo(...P(.3, .2), ...P(.38, .08), ...P(.5, .07)); x.stroke();
  // Gesicht: schwarzes Loch
  x.fillStyle = '#000'; x.beginPath(); x.ellipse(...P(.5, .22), w * .13, h * .12, 0, 0, 7); x.fill();
  // zwei Lichtpunkte (Lampe spiegelt sich in den Augen)
  x.fillStyle = 'rgba(220,230,255,.85)'; for (const ex of [.455, .545]) { x.beginPath(); x.ellipse(...P(ex, .205), 5, 4, 0, 0, 7); x.fill(); }
  // Warnweste
  x.fillStyle = '#c4d82e';
  x.beginPath(); x.moveTo(...P(.14, 1)); x.lineTo(...P(.16, .5)); x.lineTo(...P(.3, .4)); x.lineTo(...P(.43, .4)); x.lineTo(...P(.5, .52));
  x.lineTo(...P(.57, .4)); x.lineTo(...P(.7, .4)); x.lineTo(...P(.84, .5)); x.lineTo(...P(.86, 1)); x.closePath(); x.fill();
  x.fillStyle = '#d6d6cf'; for (const yy of [.6, .7]) x.fillRect(...P(.15, yy), w * .7, h * .03);
  x.fillRect(...P(.31, .4), w * .05, h * .2); x.fillRect(...P(.64, .4), w * .05, h * .2);
  // Arme
  x.fillStyle = '#121317';
  x.beginPath(); x.moveTo(...P(.1, .5)); x.bezierCurveTo(...P(.04, .65), ...P(.08, .8), ...P(.24, .82)); x.lineTo(...P(.28, .74)); x.bezierCurveTo(...P(.18, .7), ...P(.18, .6), ...P(.2, .5)); x.fill();
  x.beginPath(); x.moveTo(...P(.9, .5)); x.bezierCurveTo(...P(.96, .65), ...P(.92, .8), ...P(.76, .82)); x.lineTo(...P(.72, .74)); x.bezierCurveTo(...P(.82, .7), ...P(.82, .6), ...P(.8, .5)); x.fill();
  // Paket
  const bx = .25, by = .6, bw = .5, bh = .3;
  const g = x.createLinearGradient(0, by * h, 0, (by + bh) * h); g.addColorStop(0, '#b48852'); g.addColorStop(1, '#7c5a32');
  x.fillStyle = g; x.fillRect(bx * w, by * h, bw * w, bh * h);
  x.fillStyle = '#9a7442'; x.fillRect(bx * w, by * h, bw * w, h * .02);
  x.strokeStyle = '#c3201b'; x.lineWidth = 22; x.beginPath(); x.moveTo(...P(bx, by)); x.lineTo(...P(bx + bw, by + bh)); x.moveTo(...P(bx + bw, by)); x.lineTo(...P(bx, by + bh)); x.stroke();
  x.fillStyle = '#efece2'; x.fillRect(...P(.5, .645), w * .2, h * .07);
  x.fillStyle = '#111'; x.font = `bold ${h * .018}px Mono`; x.fillText('ABSENDER: DU', ...P(.508, .67)); x.fillText('WHG 3', ...P(.508, .7));
  // Handschuhe
  x.fillStyle = '#0a0a0c'; for (const hx of [.24, .76]) { x.beginPath(); x.ellipse(...P(hx, .78), w * .045, h * .05, 0, 0, 7); x.fill(); }
}
const boteTex = cv(BW, BH, (x, w, h) => drawBote(x, w, h, 'color'));
const boteMask = cv(BW, BH, (x, w, h) => drawBote(x, w, h, 'mask'));
const boteEmis = cv(BW, BH, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#9a9a92'; for (const yy of [.6, .7]) x.fillRect(.15 * w, yy * h, .7 * w, .03 * h); x.fillRect(.31 * w, .4 * h, .05 * w, .2 * h); x.fillRect(.64 * w, .4 * h, .05 * w, .2 * h); x.fillStyle = '#000'; x.fillRect(.2 * w, .58 * h, .6 * w, .34 * h); });
// Frau Behrens im Türspalt: im normalen Bild fast unsichtbar (Gegenlicht), im Wärmebild leuchtend
const behTex = cv(256, 512, (x, w, h) => {
  x.fillStyle = '#fff';
  x.beginPath(); x.ellipse(w * .5, h * .2, w * .2, h * .09, 0, 0, 7); x.fill();
  for (const [cx, cy] of [[.36, .12], [.5, .09], [.64, .12], [.42, .07], [.58, .07]]) { x.beginPath(); x.arc(cx * w, cy * h, w * .07, 0, 7); x.fill(); }   // Lockenwickler
  x.beginPath(); x.moveTo(w * .4, h * .28); x.lineTo(w * .6, h * .28); x.bezierCurveTo(w * .95, h * .34, w * .95, h * .7, w * .9, h); x.lineTo(w * .1, h); x.bezierCurveTo(w * .05, h * .7, w * .05, h * .34, w * .4, h * .28); x.fill();
});

// ————— Treppenhaus —————
const thermalList = [];
function add(mesh, heat) { mesh.userData.heat = heat; mesh.userData.mat = mesh.material; thermalList.push(mesh); scene.add(mesh); return mesh; }
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .9, metalness: 0 }, o));
function wall(w, h, mat, pos, rotY, heat = .17) {
  const g = new THREE.PlaneGeometry(w, h); const m = mat.clone(); if (m.map) { m.map = m.map.clone(); m.map.repeat.set(w / 1.4, 1); m.map.needsUpdate = true; }
  const mesh = new THREE.Mesh(g, m); mesh.position.set(...pos); mesh.rotation.y = rotY; return add(mesh, heat);
}
const wallMat = std({ map: wallTex });
const CH = 2.75;
const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.2), std({ map: floorTex, roughness: .6 })), .13); floor.rotation.x = -Math.PI / 2; floor.position.set(.2, 0, -1.7);
const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.4), std({ color: '#bdb8a8' })), .23); ceil.rotation.x = Math.PI / 2; ceil.position.set(-.3, CH, -1.7);
// Rückwand mit Türöffnung (Tür Behrens: x .1..1.05, Höhe 2.05)
const dx0 = .1, dx1 = 1.05, dh = 2.05, ZB = -3.6;
wall(dx0 + 1.2, CH, wallMat, [(dx0 - 1.2) / 2, CH / 2, ZB], 0);
wall(1.8 - dx1, CH, wallMat, [(dx1 + 1.8) / 2, CH / 2, ZB], 0);
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(dx1 - dx0, CH - dh), std({ color: '#c9c3ad' })); m.position.set((dx0 + dx1) / 2, dh + (CH - dh) / 2, ZB); add(m, .19); }
wall(4.2, CH, wallMat, [1.8, CH / 2, -1.7], -Math.PI / 2);   // rechte Wand
wall(1.2, CH, wallMat, [-1.2, CH / 2, ZB], 0);
// Türrahmen + angelehnte Tür (öffnet nach innen, Spalt rechts ~14 cm)
const frameMat = std({ color: '#3a2a1c' });
for (const [w, h, x, y] of [[.06, dh, dx0 - .03, dh / 2], [.06, dh, dx1 + .03, dh / 2], [dx1 - dx0 + .12, .06, (dx0 + dx1) / 2, dh + .03]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .08), frameMat); m.position.set(x, y, ZB + .02); add(m, .17); }
const pivot = new THREE.Group(); pivot.position.set(dx0, 0, ZB); scene.add(pivot);
const leaf = new THREE.Mesh(new THREE.BoxGeometry(dx1 - dx0 - .02, dh - .02, .04), [frameMat, frameMat, frameMat, frameMat, std({ map: doorTex }), frameMat]);
leaf.position.set((dx1 - dx0) / 2, dh / 2, 0); pivot.add(leaf); leaf.userData.heat = .2; leaf.userData.mat = leaf.material; thermalList.push(leaf);
pivot.rotation.y = .8;   // nach innen aufgeschwungen
const knob = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), std({ color: '#b39a5a', metalness: .8, roughness: .35 })); knob.position.set(dx1 - dx0 - .1, 1.02, .04); pivot.add(knob);
// Wohnung Behrens hinter dem Spalt: dunkler Flur, warmes Licht ganz hinten
const roomMat = std({ color: '#4a3a2a' });
const rb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 2.4), new THREE.MeshStandardMaterial({ color: '#4a3826', side: THREE.BackSide, roughness: 1 }));
rb.position.set(.6, 1.2, ZB - 1.21); add(rb, .45);
const warm = new THREE.PointLight('#ffb36b', 2.2, 4, 2); warm.position.set(.6, 1.8, ZB - 2.2); scene.add(warm);
const beh = new THREE.Mesh(new THREE.PlaneGeometry(.55, 1.1), new THREE.MeshStandardMaterial({ color: '#0d0a08', alphaMap: behTex, transparent: true, alphaTest: .5, roughness: 1 }));
beh.position.set(.9, 1.22, ZB - .32); add(beh, .93);
// Treppe nach unten links + Geländer
const stepMat = std({ map: floorTex, roughness: .7 });
for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, .17, .28), stepMat); m.position.set(-1.65, -.085 - i * .17, -.75 - i * .28); add(m, .12 - i * .01); }
const lw = new THREE.Mesh(new THREE.PlaneGeometry(4.2, CH + 1.6), wallMat.clone()); lw.material.map = wallTex.clone(); lw.material.map.repeat.set(3, 1); lw.material.map.needsUpdate = true; lw.position.set(-2.2, (CH - 1.6) / 2, -1.7); lw.rotation.y = Math.PI / 2; add(lw, .15);
const railMat = std({ color: '#2b211a', roughness: .5 });
{ const g = new THREE.CylinderGeometry(.025, .025, 3.0, 8); const m = new THREE.Mesh(g, railMat); m.position.set(-1.08, .95 - .8, -1.9); m.rotation.x = -Math.PI / 2 + .55; add(m, .22); }
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.018, .92, .018), std({ color: '#1d1d1d', metalness: .5, roughness: .5 })); m.position.set(-1.08, .46 - i * .16, -.6 - i * .29); add(m, .2); }
// Heizkörper rechts + Lichtschalter mit orangem Glimmpunkt
const rad = new THREE.Mesh(new THREE.BoxGeometry(.08, .55, 1.0), std({ color: '#d8d4c8', roughness: .5 })); rad.position.set(1.74, .45, -2.4); add(rad, .66);
const sw = new THREE.Mesh(new THREE.BoxGeometry(.02, .1, .08), std({ color: '#e8e4da' })); sw.position.set(1.78, 1.12, -.9); add(sw, .3);
const glow = new THREE.Mesh(new THREE.SphereGeometry(.009, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.4, .2) })); glow.position.set(1.765, 1.12, -.9); add(glow, .45);
// Deckenlampe (Milchglas-Kugel), kaltes flackerndes Licht
const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.12, 1.22) });
const lamp = add(new THREE.Mesh(new THREE.SphereGeometry(.16, 20, 12, 0, 7, 0, Math.PI / 2), lampMat), 1.0); lamp.rotation.x = Math.PI; lamp.position.set(.05, CH, -.95);
const cold = new THREE.PointLight('#d9e4ff', 2.3, 0, 2); cold.position.set(.05, CH - .25, -.95); scene.add(cold);
scene.add(new THREE.HemisphereLight('#4a5560', '#15120e', .12));
// Fußmatte vor der eigenen Tür
const mat = new THREE.Mesh(new THREE.PlaneGeometry(.9, .55), std({ color: '#3d3329' })); mat.rotation.x = -Math.PI / 2; mat.position.set(0, .005, -.35); add(mat, .15);
// Der Bote
const bote = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), std({ map: boteTex, alphaMap: boteMask, alphaTest: .5, transparent: true, emissiveMap: boteEmis, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: .35, roughness: .8 }));
bote.position.set(-.2, 1.3, -1.55); bote.userData.isBote = true; add(bote, .02);
// Wärmeschatten unter Behrens' Tür (warme Luft aus der Wohnung)
const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .6), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0 })); spill.rotation.x = -Math.PI / 2; spill.position.set(.6, .01, ZB + .3); add(spill, .34);

let thermalOn = false;
const heatMat = new Map();
function setThermal(on) {
  if (on === thermalOn) return; thermalOn = on;
  renderer.toneMapping = on ? THREE.NoToneMapping : THREE.NeutralToneMapping;
  for (const m of thermalList) {
    if (!on) { m.material = m.userData.mat; continue; }
    const h = m.userData.heat; let hm;
    if (m === bote) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), alphaMap: boteMask, alphaTest: .5, transparent: true });
    else if (m === beh) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), alphaMap: behTex, alphaTest: .5, transparent: true });
    else if (m === spill) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), transparent: true, opacity: .5 });
    else if (m === rb) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), side: THREE.BackSide });
    else hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h) });
    m.material = hm;
  }
  scene.background.setScalar(0);
  cold.visible = warm.visible = !on;
}

// ————— Handkamera am Türspion —————
const nz = (t, f, s) => vnoise(t * f + s * 17.3) - .5;
function camPose(t) {
  const fear = .4 + .6 * seg(t, 0, 3);
  return { x: nz(t, .7, 1) * .006, y: 1.58 + nz(t, .9, 2) * .005, z: .02,
    yaw: nz(t, .8, 3) * .02 + nz(t, 6, 4) * .004 * fear, pitch: .06 + nz(t, .9, 5) * .015 + nz(t, 7, 6) * .003 * fear, roll: nz(t, .5, 7) * .03 };
}
function flicker(t) {   // Lampe: kurze Aussetzer
  let g = 1; for (const f of [.62, 1.37, 1.45]) if (t > f && t < f + .07) g = .08; return g * (.97 + .03 * Math.sin(t * 100));
}

const ov = document.getElementById('ov'), ox = ov.getContext('2d');
function box608(text, y, size = 44, it = false) {
  ox.font = `${size}px Mono`; ox.textBaseline = 'middle'; ox.textAlign = 'left';
  const w = ox.measureText(text).width + size * 1.2, x0 = Math.round((W - w) / 2), rh = size * 1.3;
  ox.fillStyle = '#000'; ox.fillRect(x0, y - rh / 2, w, rh);
  ox.fillStyle = '#f2f2f2'; ox.save(); ox.translate(x0 + size * .6, y + 2); if (it) ox.transform(1, 0, -.2, 1, 0, 0); ox.fillText(text, 0, 0); ox.restore();
}
function hook(text, y, col = '#fff') {
  ox.font = '76px InterB'; ox.textAlign = 'center'; ox.textBaseline = 'middle';
  ox.lineJoin = 'round'; ox.lineWidth = 16; ox.strokeStyle = '#000'; ox.strokeText(text, W / 2, y);
  ox.fillStyle = col; ox.fillText(text, W / 2, y); ox.textAlign = 'left';
}

function render(t) {
  const th = t >= T.thermal;
  setThermal(th);
  const cp = camPose(t);
  camera.position.set(cp.x, cp.y, cp.z); camera.rotation.set(cp.pitch, cp.yaw, cp.roll); camera.updateMatrixWorld();
  const g = flicker(t); cold.intensity = 2.3 * g; lampMat.color.setRGB(1.05 * g, 1.12 * g, 1.22 * g);
  post.dof.focus = th ? 3 : .8; post.dof.aper = th ? 1.5 : .6;
  post.bloom.strength = th ? .35 : .55;
  const u = vhs.uniforms, F = Math.floor(t * 30);
  u.frame.value = F;
  u.tint.value = th ? [1, 1, 1] : [.94, 1.0, 1.08];
  u.expo.value = th ? 1 : 1.05 + .5 * (1 - g);
  u.gain.value = th ? .03 : .06 + .06 * (1 - g);
  u.thermal.value = th ? 1 : 0;
  u.track.value = Math.max(0, Math.min(seg(t, T.tear[0], T.tear[0] + .08), 1 - seg(t, T.tear[1] - .25, T.tear[1])));
  u.roll.value = t > T.tear[0] && t < T.tear[1] ? (hash(F * .7) - .5) * .1 : 0;
  drawOSD(osdCv, {
    t, rec: true, recBlink: true, bat: 1,
    mode: th ? 'WÄRMEBILD' : 'NACHT', modeCol: th ? '#ffd23a' : '#f4f4ee',
    clock: th ? '23:48:03' : '23:47:12', date: '17.12.2026',
    cross: th ? { cx: 270, cy: 470, val: '-2,1°C', crossCol: '#8fd0ff' } : null, scale: th,
  });
  osdTex.needsUpdate = true;
  post.composer.render();
  ox.clearRect(0, 0, W, H);
  ox.font = '30px InterBold'; ox.fillStyle = 'rgba(255,255,255,.8)'; ox.textAlign = 'left'; ox.fillText('NACH 22 UHR · TEIL 1', 120, 1445);
  if (!th && t < T.tear[0]) { hook('Es klingelt. 23:47.', 450); box608('Du hast nichts bestellt.', 560, 42, true); }
  if (th) { hook('Er hat keine', 430); hook('Körperwärme.', 520, '#8fd0ff'); box608('[WÄRMEBILD AN]', 625, 40); }
}

window.DUR = T.dur; window.render = render; window.dbg = { camera, scene, vhs, bote, beh };
render(0);
window.READY = true;
