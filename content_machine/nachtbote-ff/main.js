// Nach 22 Uhr – „Der Nachtbote“ Teil 1 · Found Footage + Wärmebild
// Eine einzige Handyaufnahme durch den Türspion (three.js, 540×960) → DOF + Bloom → Camcorder-Pass (vhs.js) → 1080×1920.
// Alle Zeiten kommen aus score.json (score.py), dieselbe Quelle wie die Tonmischung (mix.py).
import * as THREE from 'three';
import { makePost } from '/core/three/post.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { seg, ss, lerp, hash, vnoise, eo, eio } from '/core/lib.js';
import { VHS } from './vhs.js';
import { drawOSD } from './osd.js';

for (const f of ["40px InterB", "40px InterBold", "40px Mono"]) await document.fonts.load(f);
const SC = await (await fetch('./score.json')).json();
const E = SC.ev, L = Object.fromEntries(SC.lines.map(l => [l.id, l]));
const Q = new URLSearchParams(location.search);
const W = 1080, H = 1920, SW = 540, SH = 960;

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0, 0, 0);
const camera = new THREE.PerspectiveCamera(120, SW / SH, .02, 60); camera.rotation.order = 'YXZ';
scene.add(camera);
const post = makePost(renderer, scene, camera, SW, SH, { ssaa: 1, ao: true, aoRadius: .4, aoAmt: .7 });
post.bloom.strength = .55; post.bloom.radius = .5; post.bloom.threshold = .95;
post.vig.uniforms.amt.value = 0; post.dof.maxCoc = 6;
const osdCv = document.createElement('canvas'); osdCv.width = SW; osdCv.height = SH;
const osdTex = new THREE.CanvasTexture(osdCv); osdTex.minFilter = osdTex.magFilter = THREE.LinearFilter; osdTex.generateMipmaps = false;
const vhs = new ShaderPass(VHS);
vhs.uniforms.tOSD.value = osdTex; vhs.uniforms.res.value = [W, H]; vhs.uniforms.src.value = [SW, SH];
post.composer.addPass(vhs);

const outside = new THREE.Group(), inside = new THREE.Group(); scene.add(outside, inside);

// ————— Texturen (prozedural) —————
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cv = (w, h, f) => { const c = cvs(w, h); f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
function mulb(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const R = mulb(7);
function grime(x, w, h, n, a) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(40,32,20,${a * R()})`; const r = 4 + R() * 40; x.beginPath(); x.ellipse(R() * w, R() * h, r * 2, r, 0, 0, 7); x.fill(); } }
const wallTex = cv(512, 1024, (x, w, h) => {
  const yb = h * (1 - 1.35 / 2.75);
  x.fillStyle = '#c9c3ad'; x.fillRect(0, 0, w, yb);
  x.fillStyle = '#5f6b58'; x.fillRect(0, yb, w, h - yb);
  x.fillStyle = '#3b4236'; x.fillRect(0, yb - 3, w, 6);
  grime(x, w, h, 120, .05);
  for (let i = 0; i < 18; i++) { x.fillStyle = 'rgba(60,50,30,.10)'; x.fillRect(R() * w, yb + R() * 30, 2 + R() * 4, 30 + R() * 120); }
  x.fillStyle = 'rgba(30,25,15,.18)'; x.fillRect(0, h - 26, w, 26);
});
wallTex.wrapS = THREE.RepeatWrapping;
const floorTex = cv(512, 512, (x, w, h) => {
  x.fillStyle = '#8b8375'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) { const g = 60 + R() * 140; x.fillStyle = `rgb(${g},${g * .95},${g * .88})`; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
  grime(x, w, h, 40, .06);
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(3, 3);
const doorTex = cv(256, 512, (x, w, h) => {
  x.fillStyle = '#6e4a2c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(30,18,8,${.1 + R() * .15})`; x.lineWidth = 1 + R() * 2; x.beginPath(); const xx = R() * w; x.moveTo(xx, 0); x.bezierCurveTo(xx + 8, h * .3, xx - 8, h * .6, xx + 4, h); x.stroke(); }
  x.strokeStyle = 'rgba(20,12,5,.5)'; x.lineWidth = 4; x.strokeRect(26, 30, w - 52, h * .4); x.strokeRect(26, h * .5, w - 52, h * .42);
  x.fillStyle = '#d8d2bf'; x.fillRect(w * .3, h * .43, w * .4, 22); x.fillStyle = '#222'; x.font = 'bold 15px InterBold'; x.textAlign = 'center'; x.fillText('BEHRENS', w / 2, h * .43 + 17);
});
// Der Bote (Billboard): Kapuze, schwarzes Gesicht mit zwei Lichtpunkten, Warnweste, Paket mit rotem X
const BW = 768, BH = 1048;
function drawBote(x, w, h, mode) {
  const body = mode === 'mask' ? '#fff' : '#17181c';
  const P = (a, b) => [a * w, b * h];
  x.fillStyle = body;
  x.beginPath(); x.moveTo(...P(.04, 1)); x.bezierCurveTo(...P(.02, .62), ...P(.08, .44), ...P(.3, .38));
  x.lineTo(...P(.7, .38)); x.bezierCurveTo(...P(.92, .44), ...P(.98, .62), ...P(.96, 1)); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(...P(.28, .42)); x.bezierCurveTo(...P(.24, .2), ...P(.32, .03), ...P(.5, .03));
  x.bezierCurveTo(...P(.68, .03), ...P(.76, .2), ...P(.72, .42)); x.closePath(); x.fill();
  if (mode === 'mask') return;
  x.strokeStyle = 'rgba(70,72,80,.6)'; x.lineWidth = 6;
  x.beginPath(); x.moveTo(...P(.33, .38)); x.bezierCurveTo(...P(.3, .2), ...P(.38, .08), ...P(.5, .07)); x.stroke();
  x.fillStyle = '#000'; x.beginPath(); x.ellipse(...P(.5, .22), w * .13, h * .12, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(220,230,255,.85)'; for (const ex of [.455, .545]) { x.beginPath(); x.ellipse(...P(ex, .205), 5, 4, 0, 0, 7); x.fill(); }
  x.fillStyle = '#c4d82e';
  x.beginPath(); x.moveTo(...P(.14, 1)); x.lineTo(...P(.16, .5)); x.lineTo(...P(.3, .4)); x.lineTo(...P(.43, .4)); x.lineTo(...P(.5, .52));
  x.lineTo(...P(.57, .4)); x.lineTo(...P(.7, .4)); x.lineTo(...P(.84, .5)); x.lineTo(...P(.86, 1)); x.closePath(); x.fill();
  x.fillStyle = '#d6d6cf'; for (const yy of [.6, .7]) x.fillRect(...P(.15, yy), w * .7, h * .03);
  x.fillRect(...P(.31, .4), w * .05, h * .2); x.fillRect(...P(.64, .4), w * .05, h * .2);
  x.fillStyle = '#121317';
  x.beginPath(); x.moveTo(...P(.1, .5)); x.bezierCurveTo(...P(.04, .65), ...P(.08, .8), ...P(.24, .82)); x.lineTo(...P(.28, .74)); x.bezierCurveTo(...P(.18, .7), ...P(.18, .6), ...P(.2, .5)); x.fill();
  x.beginPath(); x.moveTo(...P(.9, .5)); x.bezierCurveTo(...P(.96, .65), ...P(.92, .8), ...P(.76, .82)); x.lineTo(...P(.72, .74)); x.bezierCurveTo(...P(.82, .7), ...P(.82, .6), ...P(.8, .5)); x.fill();
  const bx = .25, by = .6, bw = .5, bh = .3;
  const g = x.createLinearGradient(0, by * h, 0, (by + bh) * h); g.addColorStop(0, '#b48852'); g.addColorStop(1, '#7c5a32');
  x.fillStyle = g; x.fillRect(bx * w, by * h, bw * w, bh * h);
  x.fillStyle = '#9a7442'; x.fillRect(bx * w, by * h, bw * w, h * .02);
  x.strokeStyle = '#c3201b'; x.lineWidth = 22; x.beginPath(); x.moveTo(...P(bx, by)); x.lineTo(...P(bx + bw, by + bh)); x.moveTo(...P(bx + bw, by)); x.lineTo(...P(bx, by + bh)); x.stroke();
  x.fillStyle = '#efece2'; x.fillRect(...P(.5, .645), w * .2, h * .07);
  x.fillStyle = '#111'; x.font = `bold ${h * .018}px Mono`; x.fillText('ABSENDER: DU', ...P(.508, .67)); x.fillText('WHG 3', ...P(.508, .7));
  x.fillStyle = '#0a0a0c'; for (const hx of [.24, .76]) { x.beginPath(); x.ellipse(...P(hx, .78), w * .045, h * .05, 0, 0, 7); x.fill(); }
}
const boteTex = cv(BW, BH, (x, w, h) => drawBote(x, w, h, 'color'));
const boteMask = cv(BW, BH, (x, w, h) => drawBote(x, w, h, 'mask'));
const boteEmis = cv(BW, BH, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#9a9a92'; for (const yy of [.6, .7]) x.fillRect(.15 * w, yy * h, .7 * w, .03 * h); x.fillRect(.31 * w, .4 * h, .05 * w, .2 * h); x.fillRect(.64 * w, .4 * h, .05 * w, .2 * h); x.fillStyle = '#000'; x.fillRect(.2 * w, .58 * h, .6 * w, .34 * h); });

// ————— Frau Behrens: wird pro Bild neu gezeichnet (Pose, Mund, Schlüssel) —————
const BHW = 384, BHH = 512;
const behCv = cvs(BHW, BHH), behMaskCv = cvs(BHW, BHH);
const behTex = new THREE.CanvasTexture(behCv); behTex.colorSpace = THREE.SRGBColorSpace;
const behMask = new THREE.CanvasTexture(behMaskCv);
function drawBeh(x, o, mask) {
  const w = BHW, h = BHH, cx = w / 2, r = mulb(3);
  x.clearRect(0, 0, w, h);
  const C = (c) => mask ? '#fff' : c;
  const arm = (sx, sy, ang1, len1, ang2, len2, hand) => {   // Ärmel + Unterarm + Hand
    const ex = sx + Math.cos(ang1) * len1, ey = sy + Math.sin(ang1) * len1;
    const hx = ex + Math.cos(ang2) * len2, hy = ey + Math.sin(ang2) * len2;
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = C('#d9ad2c'); x.lineWidth = 30; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex, ey); x.lineTo(hx, hy); x.stroke();
    x.fillStyle = C('#e3b896'); x.beginPath(); x.arc(hx, hy, 12, 0, 7); x.fill();
    x.strokeStyle = C('#e3b896');
    if (hand === 'point') { x.lineWidth = 7; x.beginPath(); x.moveTo(hx, hy); x.lineTo(hx + Math.cos(ang2) * 22, hy + Math.sin(ang2) * 22); x.stroke(); }
    if (hand === 'wave') { x.lineWidth = 6; for (let k = -2; k <= 2; k++) { const a = ang2 + k * .22; x.beginPath(); x.moveTo(hx, hy); x.lineTo(hx + Math.cos(a) * 22, hy + Math.sin(a) * 22); x.stroke(); } }
    return [hx, hy];
  };
  // Morgenmantel (gelb, Frottee)
  x.fillStyle = C('#e6bf34');
  x.beginPath(); x.moveTo(cx - 40, 140); x.lineTo(cx + 40, 140); x.bezierCurveTo(cx + 110, 160, cx + 112, 330, cx + 104, h); x.lineTo(cx - 104, h); x.bezierCurveTo(cx - 112, 330, cx - 110, 160, cx - 40, 140); x.fill();
  if (!mask) {
    x.fillStyle = '#b08a1c'; x.fillRect(cx - 104, 330, 208, 14);
    x.strokeStyle = '#a78318'; x.lineWidth = 5; x.beginPath(); x.moveTo(cx - 36, 142); x.lineTo(cx + 8, 330); x.moveTo(cx + 36, 142); x.lineTo(cx - 6, 300); x.stroke();
    x.fillStyle = '#c99f24'; for (let i = 0; i < 40; i++) x.fillRect(cx - 100 + r() * 200, 160 + r() * 340, 3, 3);
  }
  // Kopf: graues Haar, Lockenwickler, Gesicht, Brille, Mund
  x.fillStyle = C('#9c968e'); x.beginPath(); x.ellipse(cx, 82, 62, 60, 0, 0, 7); x.fill();
  x.fillStyle = C('#e3b896'); x.beginPath(); x.ellipse(cx, 96, 46, 54, 0, 0, 7); x.fill();
  x.fillRect(cx - 18, 140, 36, 18);
  for (const [dx, dy] of [[-48, 40], [-16, 26], [16, 26], [48, 40], [-60, 72], [60, 72]]) { x.fillStyle = C('#e88fb0'); x.beginPath(); x.roundRect(cx + dx - 16, dy - 11, 32, 22, 9); x.fill(); if (!mask) { x.fillStyle = '#b8607f'; x.fillRect(cx + dx - 2, dy - 11, 4, 22); } }
  if (!mask) {
    x.strokeStyle = '#3a2a22'; x.lineWidth = 4;
    for (const ex of [-18, 18]) { x.beginPath(); x.arc(cx + ex, 92, 13, 0, 7); x.stroke(); }
    x.beginPath(); x.moveTo(cx - 5, 92); x.lineTo(cx + 5, 92); x.stroke();
    x.fillStyle = '#1b1410'; for (const ex of [-18, 18]) { x.beginPath(); x.arc(cx + ex + (o.look || 0), 93, 4, 0, 7); x.fill(); }
    x.strokeStyle = '#6d655c'; x.lineWidth = 4;   // Brauen: streng (warnt) oder hochgezogen (zuckersüß)
    for (const s of [-1, 1]) { x.beginPath(); const yIn = o.smile ? 70 : 80, yOut = o.smile ? 74 : 71; x.moveTo(cx + s * 8, yIn); x.lineTo(cx + s * 30, yOut); x.stroke(); }
    x.fillStyle = 'rgba(214,120,110,.35)'; for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 30, 116, 9, 0, 7); x.fill(); }
    const m = o.mouth || 0;
    x.fillStyle = '#5a1f1c';
    if (o.smile) {
      x.beginPath(); x.moveTo(cx - 22, 121); x.quadraticCurveTo(cx, 138 + m * 10, cx + 22, 121); x.quadraticCurveTo(cx, 127 + m * 3, cx - 22, 121); x.fill();
      if (m < .3) { x.fillStyle = '#f4efe6'; x.fillRect(cx - 12, 123, 24, 3); }
    } else { x.beginPath(); x.ellipse(cx, 126, 12, 2 + m * 9, 0, 0, 7); x.fill(); }
  }
  const sL = [cx - 70, 170], sR = [cx + 70, 170];
  if (o.pose === 'point') arm(...sL, Math.PI * .84, 58, Math.PI * (1.02 + .02 * Math.sin(o.t * 3)), 62, 'point');
  else arm(...sL, Math.PI * .58, 70, Math.PI * .5, 60, 'rest');
  let keysAt;
  if (o.pose === 'wave') { arm(...sR, -Math.PI * .22, 58, -Math.PI * .5 + .32 * Math.sin(o.t * 7.5), 56, 'wave'); keysAt = [cx + 88, 320]; }
  else keysAt = arm(...sR, Math.PI * .42, 70, Math.PI * .55, 60, 'rest');
  const kj = o.keys || 0, kx = keysAt[0] + 4, ky = keysAt[1] + 14;   // Schlüsselbund
  x.strokeStyle = C('#c9b26a'); x.lineWidth = 4; x.beginPath(); x.arc(kx, ky, 14, 0, 7); x.stroke();
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (.25 + k * .09) + kj * .5 * Math.sin(o.t * 31 + k * 1.7);
    x.strokeStyle = C(k % 2 ? '#d8d2c4' : '#c9a54a'); x.lineWidth = 5;
    x.beginPath(); x.moveTo(kx + Math.cos(a) * 14, ky + Math.sin(a) * 14); x.lineTo(kx + Math.cos(a) * 40, ky + Math.sin(a) * 40); x.stroke();
  }
}

// ————— Treppenhaus —————
const thermalList = [];
function add(mesh, heat, parent = outside) { mesh.userData.heat = heat; mesh.userData.mat = mesh.material; thermalList.push(mesh); parent.add(mesh); return mesh; }
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .9, metalness: 0 }, o));
function wall(w, h, mat, pos, rotY, heat = .17) {
  const g = new THREE.PlaneGeometry(w, h); const m = mat.clone(); if (m.map) { m.map = m.map.clone(); m.map.repeat.set(w / 1.4, 1); m.map.needsUpdate = true; }
  const mesh = new THREE.Mesh(g, m); mesh.position.set(...pos); mesh.rotation.y = rotY; return add(mesh, heat);
}
const wallMat = std({ map: wallTex });
const CH = 2.75;
const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.2), std({ map: floorTex, roughness: .6 })), .13); floor.rotation.x = -Math.PI / 2; floor.position.set(.2, 0, -1.7);
const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.4), std({ color: '#bdb8a8' })), .23); ceil.rotation.x = Math.PI / 2; ceil.position.set(-.3, CH, -1.7);
const dx0 = .1, dx1 = 1.05, dh = 2.05, ZB = -3.6;
wall(dx0 + 1.2, CH, wallMat, [(dx0 - 1.2) / 2, CH / 2, ZB], 0);
wall(1.8 - dx1, CH, wallMat, [(dx1 + 1.8) / 2, CH / 2, ZB], 0);
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(dx1 - dx0, CH - dh), std({ color: '#c9c3ad' })); m.position.set((dx0 + dx1) / 2, dh + (CH - dh) / 2, ZB); add(m, .19); }
wall(4.2, CH, wallMat, [1.8, CH / 2, -1.7], -Math.PI / 2);
wall(1.2, CH, wallMat, [-1.2, CH / 2, ZB], 0);
const frameMat = std({ color: '#3a2a1c' });
for (const [w, h, x, y] of [[.06, dh, dx0 - .03, dh / 2], [.06, dh, dx1 + .03, dh / 2], [dx1 - dx0 + .12, .06, (dx0 + dx1) / 2, dh + .03]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .08), frameMat); m.position.set(x, y, ZB + .02); add(m, .17); }
const pivot = new THREE.Group(); pivot.position.set(dx0, 0, ZB); outside.add(pivot);
const leaf = new THREE.Mesh(new THREE.BoxGeometry(dx1 - dx0 - .02, dh - .02, .04), [frameMat, frameMat, frameMat, frameMat, std({ map: doorTex }), frameMat]);
leaf.position.set((dx1 - dx0) / 2, dh / 2, 0); pivot.add(leaf); leaf.userData.heat = .2; leaf.userData.mat = leaf.material; thermalList.push(leaf);
const knob = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), std({ color: '#b39a5a', metalness: .8, roughness: .35 })); knob.position.set(dx1 - dx0 - .1, 1.02, .04); pivot.add(knob);
const rb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 2.4), new THREE.MeshStandardMaterial({ color: '#4a3826', side: THREE.BackSide, roughness: 1 }));
rb.position.set(.6, 1.2, ZB - 1.21); add(rb, .45);
const warm = new THREE.PointLight('#ffb36b', 2.2, 4, 2); warm.position.set(.6, 1.8, ZB - 2.2); outside.add(warm);
const beh = new THREE.Mesh(new THREE.PlaneGeometry(.82, 1.1), new THREE.MeshStandardMaterial({ map: behTex, transparent: true, alphaTest: .5, roughness: 1, emissiveMap: behTex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: .22 }));
add(beh, .93);
const stepMat = std({ map: floorTex, roughness: .7 });
for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, .17, .28), stepMat); m.position.set(-1.65, -.085 - i * .17, -.75 - i * .28); add(m, .12 - i * .01); }
const lw = new THREE.Mesh(new THREE.PlaneGeometry(4.2, CH + 1.6), wallMat.clone()); lw.material.map = wallTex.clone(); lw.material.map.repeat.set(3, 1); lw.material.map.needsUpdate = true; lw.position.set(-2.2, (CH - 1.6) / 2, -1.7); lw.rotation.y = Math.PI / 2; add(lw, .15);
const railMat = std({ color: '#2b211a', roughness: .5 });
{ const g = new THREE.CylinderGeometry(.025, .025, 3.0, 8); const m = new THREE.Mesh(g, railMat); m.position.set(-1.08, .95 - .8, -1.9); m.rotation.x = -Math.PI / 2 + .55; add(m, .22); }
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.018, .92, .018), std({ color: '#1d1d1d', metalness: .5, roughness: .5 })); m.position.set(-1.08, .46 - i * .16, -.6 - i * .29); add(m, .2); }
const rad = new THREE.Mesh(new THREE.BoxGeometry(.08, .55, 1.0), std({ color: '#d8d4c8', roughness: .5 })); rad.position.set(1.74, .45, -2.4); add(rad, .66);
const sw = new THREE.Mesh(new THREE.BoxGeometry(.02, .1, .08), std({ color: '#e8e4da' })); sw.position.set(1.78, 1.12, -.9); add(sw, .3);
const glow = new THREE.Mesh(new THREE.SphereGeometry(.009, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.4, .2) })); glow.position.set(1.765, 1.12, -.9); add(glow, .45);
const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.12, 1.22) });
const lamp = add(new THREE.Mesh(new THREE.SphereGeometry(.16, 20, 12, 0, 7, 0, Math.PI / 2), lampMat), 1.0); lamp.rotation.x = Math.PI; lamp.position.set(.05, CH, -.95);
const cold = new THREE.PointLight('#d9e4ff', 2.3, 0, 2); cold.position.set(.05, CH - .25, -.95); outside.add(cold);
const hemi = new THREE.HemisphereLight('#4a5560', '#15120e', .12); outside.add(hemi);
const doormat = new THREE.Mesh(new THREE.PlaneGeometry(.9, .55), std({ color: '#3d3329' })); doormat.rotation.x = -Math.PI / 2; doormat.position.set(0, .005, -.35); add(doormat, .15);
const bote = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), std({ map: boteTex, alphaMap: boteMask, alphaTest: .5, transparent: true, emissiveMap: boteEmis, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: .35, roughness: .8 }));
add(bote, .02);
const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .6), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0 })); spill.rotation.x = -Math.PI / 2; spill.position.set(.6, .01, ZB + .3); add(spill, .34);
// Aufkleber, den der Bote von außen auf den Spion drückt
const stickTex = cv(640, 420, (x, w, h) => {
  x.fillStyle = '#efeadb'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 30; i++) x.fillRect(0, R() * h, w, 1);
  x.fillStyle = '#c3201b'; x.fillRect(0, 0, w, 54); x.fillStyle = '#fff'; x.font = 'bold 34px Mono'; x.textAlign = 'center'; x.fillText('SENDUNG · ZUSTELLUNG', w / 2, 40);
  x.fillStyle = '#111'; x.font = 'bold 62px Mono'; x.fillText('ABSENDER: DU', w / 2, 170);
  x.font = 'bold 40px Mono'; x.fillText('VERSANDT:', w / 2, 262); x.font = 'bold 54px Mono'; x.fillText('MORGEN 23:47', w / 2, 330);
  for (let i = 0; i < 46; i++) { const bw = 2 + (i * 7 % 5); x.fillRect(70 + i * 11, 360, bw, 44); }
});
const sticker = new THREE.Mesh(new THREE.PlaneGeometry(.32, .21), std({ map: stickTex, roughness: .7, emissiveMap: stickTex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: .18 }));
add(sticker, .1);

// ————— Innen: deine Wohnungstür von innen, Dielen, Zettel, deine Hand —————
const plankTex = cv(512, 512, (x, w, h) => {
  for (let i = 0; i < 8; i++) { const g = 90 + R() * 30; x.fillStyle = `rgb(${g + 30},${g},${g * .6})`; x.fillRect(i * 64, 0, 64, h); x.fillStyle = 'rgba(30,18,8,.6)'; x.fillRect(i * 64, 0, 3, h); }
  for (let i = 0; i < 300; i++) { x.strokeStyle = `rgba(60,35,15,${.05 + R() * .1})`; x.beginPath(); const xx = R() * w; x.moveTo(xx, R() * h); x.lineTo(xx + R() * 4 - 2, R() * h); x.stroke(); }
});
plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping; plankTex.repeat.set(2, 2);
const inFloor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), std({ map: plankTex, roughness: .55 })); inFloor.rotation.x = -Math.PI / 2; inFloor.position.set(0, 0, .9); inside.add(inFloor);
const inDoorTex = cv(256, 512, (x, w, h) => {
  x.fillStyle = '#d9d4c6'; x.fillRect(0, 0, w, h); grime(x, w, h, 30, .04);
  x.strokeStyle = 'rgba(0,0,0,.15)'; x.lineWidth = 3; x.strokeRect(24, 24, w - 48, h - 48);
  x.fillStyle = '#7a5c2a'; x.fillRect(w * .3, h * .58, w * .4, 18); x.fillStyle = '#2a1e0e'; x.fillRect(w * .32, h * .58 + 6, w * .36, 6);   // Briefschlitz
});
const inDoor = new THREE.Mesh(new THREE.PlaneGeometry(.95, 2.05), std({ map: inDoorTex })); inDoor.position.set(0, 1.025, -.06); inside.add(inDoor);
const inWall = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.75), std({ color: '#cfc8b6' })); inWall.position.set(0, 1.37, -.08); inside.add(inWall);
const noteCv = cvs(600, 400);
{ const x = noteCv.getContext('2d');
  x.fillStyle = '#f4efe0'; x.fillRect(0, 0, 600, 400);
  x.strokeStyle = 'rgba(80,120,200,.35)'; x.lineWidth = 2; for (let y = 70; y < 400; y += 52) { x.beginPath(); x.moveTo(0, y); x.lineTo(600, y); x.stroke(); }
  x.strokeStyle = 'rgba(200,60,60,.4)'; x.beginPath(); x.moveTo(60, 0); x.lineTo(60, 400); x.stroke();
  // Kuli-Handschrift in Großbuchstaben, das „B“ mit Querstrich oben (dein B)
  const pen = (s, px, py, size, rot) => {
    x.save(); x.translate(px, py); x.rotate(rot); x.font = `${size}px InterBold`; x.fillStyle = '#1d2a6b'; let cx = 0;
    const r = mulb(9);
    for (const ch of s) {
      x.save(); x.translate(cx, (r() - .5) * 5); x.rotate((r() - .5) * .12); x.fillText(ch, 0, 0);
      if (ch === 'B') { x.strokeStyle = '#1d2a6b'; x.lineWidth = 5; x.beginPath(); x.moveTo(-10, -size * .38); x.lineTo(size * .74, -size * .38); x.stroke(); }
      x.restore(); cx += x.measureText(ch).width * .98 + 2;
    }
    x.restore();
  };
  pen('GEH NICHT', 92, 160, 80, -.03);
  pen('ZU BEHRENS.', 78, 278, 74, -.02);
  x.strokeStyle = '#1d2a6b'; x.lineWidth = 4; x.beginPath(); x.moveTo(90, 330); x.bezierCurveTo(250, 345, 400, 318, 540, 334); x.stroke();
  x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 196, 600, 3);   // Falz
}
const noteTex = new THREE.CanvasTexture(noteCv); noteTex.colorSpace = THREE.SRGBColorSpace; noteTex.anisotropy = 8;
const note = new THREE.Mesh(new THREE.PlaneGeometry(.15, .1), std({ map: noteTex, color: new THREE.Color(.3, .3, .3), roughness: .8, side: THREE.DoubleSide })); inside.add(note);
const handTex = cv(256, 320, (x, w, h) => {
  x.fillStyle = '#c99a78';
  x.beginPath(); x.moveTo(w * .55, h); x.bezierCurveTo(w * .5, h * .7, w * .62, h * .48, w * .78, h * .42); x.bezierCurveTo(w * .98, h * .38, w * 1, h * .72, w * .96, h); x.fill();
  x.beginPath(); x.moveTo(w * .7, h * .5); x.bezierCurveTo(w * .5, h * .4, w * .3, h * .3, w * .2, h * .2); x.bezierCurveTo(w * .14, h * .12, w * .26, h * .06, w * .32, h * .14); x.bezierCurveTo(w * .42, h * .26, w * .62, h * .34, w * .82, h * .42); x.fill();
  x.fillStyle = '#e8c9b4'; x.beginPath(); x.ellipse(w * .25, h * .15, 18, 12, -.7, 0, 7); x.fill();
  x.strokeStyle = 'rgba(90,50,30,.35)'; x.lineWidth = 3; x.beginPath(); x.moveTo(w * .62, h * .44); x.quadraticCurveTo(w * .7, h * .6, w * .66, h * .8); x.stroke();
  x.fillStyle = '#20232b'; x.fillRect(w * .52, h * .9, w * .48, h * .1);
});
const hand = new THREE.Mesh(new THREE.PlaneGeometry(.1, .125), std({ map: handTex, color: new THREE.Color(.45, .45, .45), transparent: true, alphaTest: .5, roughness: .7 })); inside.add(hand);
const torch = new THREE.SpotLight('#fff3dc', .9, 4, .75, .7, 2); camera.add(torch); torch.position.set(.02, .02, 0); torch.target.position.set(0, 0, -1); camera.add(torch.target);
inside.add(new THREE.AmbientLight('#1a1d24', .12));

let thermalOn = false;
function setThermal(on) {
  if (on === thermalOn) return; thermalOn = on;
  renderer.toneMapping = on ? THREE.NoToneMapping : THREE.NeutralToneMapping;
  for (const m of thermalList) {
    if (!on) { m.material = m.userData.mat; continue; }
    const h = m.userData.heat; let hm;
    if (m === bote) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), alphaMap: boteMask, alphaTest: .5, transparent: true });
    else if (m === beh) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), alphaMap: behMask, alphaTest: .5, transparent: true });
    else if (m === spill) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), transparent: true, opacity: .5 });
    else if (m === rb) hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h), side: THREE.BackSide });
    else hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(h, h, h) });
    m.material = hm;
  }
  cold.visible = warm.visible = hemi.visible = !on;
}

// ————— Zeit-Helfer —————
const nz = (t, f, s) => vnoise(t * f + s * 17.3) - .5;
const cube = x => x * x * x;
function mouth(t, ids) {   // Mundöffnung aus den ElevenLabs-Wortzeiten
  for (const id of ids) { const l = L[id]; const u = t - l.t; if (u < 0 || u > l.d) continue;
    for (const [, a, b] of l.words) if (u >= a && u < b) { const k = (u - a) / Math.max(.08, b - a); return .35 + .65 * Math.abs(Math.sin(k * Math.PI * Math.max(1, Math.round((b - a) / .16)))); } }
  return 0;
}
const LIGHT_ON = t => t < E.lightOff || t >= E.lightOn;
function flicker(t) {
  if (!LIGHT_ON(t)) return 0;
  let g = 1; for (const f of [.95, 3.35, 3.43, 6.9, 9.6, 9.75, 20.92, 21.0]) if (t > f && t < f + .07) g = .08;
  return g * (.97 + .03 * Math.sin(t * 100));
}
const VIEW_IN = t => t >= E.tiltDown[0] + .3 && t < E.tiltUp[0] + .25;   // innen: Handykamera ohne Spion
const TEARS = [[5.62, 5.78], [10.25, 10.4], [11.22, 11.32], [E.tiltDown[0] + .18, E.tiltDown[0] + .44], [E.tiltUp[0] + .12, E.tiltUp[0] + .38], [E.clockJump, E.clockJump + .12]];

function camPose(t) {
  const fear = .4 + .6 * seg(t, 0, 3) + .6 * seg(t, E.lightOff, E.lightOff + 1) - .5 * seg(t, E.poll, E.poll + 1);
  const jolt = t >= E.slot ? Math.exp(-(t - E.slot) * 9) : 0;
  const p = { x: nz(t, .7, 1) * .006, y: 1.58 + nz(t, .9, 2) * .005, z: .02,
    yaw: nz(t, .8, 3) * .02 + nz(t, 6, 4) * .004 * fear + jolt * .02 * Math.sin(t * 60), pitch: .06 + nz(t, .9, 5) * .015 + nz(t, 7, 6) * .003 * fear + jolt * .03, roll: nz(t, .5, 7) * .03, fov: 120 };
  if (t >= E.tiltDown[0] && t < E.tiltDown[0] + .3) p.pitch -= .6 * eio(seg(t, E.tiltDown[0], E.tiltDown[0] + .3));
  // digitaler Zoom auf Behrens, wenn ihre Tür aufgeht
  const zA = eio(seg(t, E.behDoor[0] + .2, E.behDoor[1] + .4)) * (1 - eio(seg(t, E.lightOff - .2, E.lightOff + .3)));
  const zB = eio(seg(t, E.behOpen[0] + .1, E.behOpen[1] + .5)) * (1 - eio(seg(t, E.poll, E.poll + .8)));
  p.fov = lerp(120, 92, zA); p.yaw -= .12 * zA;
  p.fov = lerp(p.fov, 40, zB); p.yaw -= .17 * zB; p.pitch -= .1 * zB;
  if (t >= E.tiltUp[0] + .25 && t < E.tiltUp[1]) p.pitch += .4 * (1 - eio(seg(t, E.tiltUp[0] + .25, E.tiltUp[1])));
  return p;
}
function camInside(t) {
  const a = E.tiltDown[0] + .3, pk = E.pickup;
  let pitch = lerp(-.7, -1.2, eo(seg(t, a, E.tiltDown[1])));
  pitch = lerp(pitch, -.32, eio(seg(t, pk[0] + .1, pk[1] + .15)));
  pitch = lerp(pitch, .25, eio(seg(t, E.tiltUp[0], E.tiltUp[0] + .25)));
  const tr = .35 + .8 * seg(t, L.g.t, L.g.t + .5);
  return { x: .04 + nz(t, .8, 11) * .01, y: 1.42 + nz(t, .7, 12) * .01, z: .5, yaw: nz(t, .6, 13) * .03 + nz(t, 8, 14) * .004 * tr, pitch: pitch + nz(t, .9, 15) * .02 + nz(t, 9, 16) * .004 * tr, roll: nz(t, .5, 17) * .05, fov: 68 };
}

// ————— Overlay (1080×1920, über dem Band) —————
const ov = document.getElementById('ov'), ox = ov.getContext('2d');
function box608(text, y, size = 44, it = false, a = 1, cx = W / 2) {
  ox.globalAlpha = a; ox.font = `${size}px Mono`; ox.textBaseline = 'middle'; ox.textAlign = 'left';
  const w = ox.measureText(text).width + size * 1.2, x0 = Math.round(cx - w / 2), rh = size * 1.3;
  ox.fillStyle = '#000'; ox.fillRect(x0, y - rh / 2, w, rh);
  ox.fillStyle = '#f2f2f2'; ox.save(); ox.translate(x0 + size * .6, y + 2); if (it) ox.transform(1, 0, -.2, 1, 0, 0); ox.fillText(text, 0, 0); ox.restore();
  ox.globalAlpha = 1;
}
function hook(text, y, col = '#fff', size = 76, a = 1) {
  ox.globalAlpha = a; ox.font = `${size}px InterB`; ox.textAlign = 'center'; ox.textBaseline = 'middle';
  let s = size; while (ox.measureText(text).width > 900 && s > 40) { s -= 2; ox.font = `${s}px InterB`; }
  ox.lineJoin = 'round'; ox.lineWidth = s * .21; ox.strokeStyle = '#000'; ox.strokeText(text, W / 2, y);
  ox.fillStyle = col; ox.fillText(text, W / 2, y); ox.textAlign = 'left'; ox.globalAlpha = 1;
}
const WHO = { bote: 'BOTE', du: 'DU', beh: 'BEHRENS', echo: 'DEINE STIMME (DRAUSSEN)' };
function poll(t) {
  // Klare Entscheidung: Wem glaubst du? Zettel (= drinnen bleiben) oder Behrens (= rübergehen)
  const a = eo(seg(t, E.poll, E.poll + .5));
  ox.fillStyle = `rgba(0,0,0,${.62 * a})`; ox.fillRect(0, 0, W, H);
  const y0 = 600 + 40 * (1 - a);
  hook('WEM GLAUBST DU?', y0, '#fff', 96, a);
  [['DEM ZETTEL', 'Du bleibst in der Wohnung.', '#f4f4ee'], ['BEHRENS', 'Du gehst zu ihr rüber.', '#ffd23a']].forEach(([h1, h2, col], i) => {
    const bw = 740, bh = 170, cx = 510, cy = y0 + 175 + i * 195;
    const k = eo(seg(t, E.poll + .15 + i * .15, E.poll + .55 + i * .15));
    const pulse = 1 + .025 * Math.sin((t - E.poll) * 5 + i * Math.PI) * seg(t, E.poll + 1, E.poll + 1.5);
    ox.globalAlpha = a * k; ox.save(); ox.translate(cx + 60 * (1 - k) * (i ? 1 : -1), cy); ox.scale(pulse, pulse);
    ox.fillStyle = col; ox.beginPath(); ox.roundRect(-bw / 2, -bh / 2, bw, bh, 30); ox.fill();
    ox.lineWidth = 8; ox.strokeStyle = '#000'; ox.stroke();
    ox.fillStyle = '#111'; ox.textAlign = 'center'; ox.textBaseline = 'middle';
    ox.font = '64px InterB'; ox.fillText(h1, 0, -24);
    ox.font = '36px InterBold'; ox.fillText(h2, 0, 40); ox.restore();
  });
  box608('KOMMENTIERE: ZETTEL ODER BEHRENS', y0 + 565, 36, false, a * seg(t, E.poll + .8, E.poll + 1.1), 520);
  ox.globalAlpha = 1;
}
const fmtClock = (t) => { if (t >= E.clockJump) return '23:47:12'; const s = 12 + Math.floor(t); return `23:${47 + Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ————— Bild t —————
function render(t) {
  const inV = VIEW_IN(t);
  const th = !inV && t >= E.thermal[0] && t < E.thermal[1];
  outside.visible = !inV; inside.visible = inV; torch.visible = inV && t >= E.torch;
  setThermal(th);
  const cp = inV ? camInside(t) : camPose(t);
  camera.position.set(cp.x, cp.y, cp.z); camera.rotation.set(cp.pitch, cp.yaw, cp.roll);
  if (camera.fov !== cp.fov) { camera.fov = cp.fov; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  const g = flicker(t); cold.intensity = 2.3 * g; lampMat.color.setRGB(1.05 * g + .02, 1.12 * g + .02, 1.22 * g + .02);
  hemi.intensity = LIGHT_ON(t) ? .12 : .02;
  // Bote: drückt bei „Ist für dich.“ nach vorn, kommt zum Aufkleben ganz nah, geht in die Hocke und ist weg
  const push = Math.max(ss(seg(t, L.a.t, L.a.t + .4)) * (1 - ss(seg(t, L.a.t + L.a.d, L.a.t + L.a.d + .5))), ss(seg(t, L.c.t, L.c.t + .4)) * (1 - ss(seg(t, L.c.t + L.c.d, L.c.t + L.c.d + .5))));
  const st = seg(t, E.sticker[0] - .25, E.sticker[0]) * (1 - seg(t, E.sticker[1] - .1, E.sticker[1] + .4));
  const cr = eio(seg(t, E.crouch[0], E.crouch[1]));
  bote.visible = t < E.crouch[1] + .05;
  bote.position.set(-.2 + nz(t, .3, 21) * .02, lerp(1.3, .1, cr) + nz(t, .4, 22) * .01, lerp(-1.55 + .2 * push + .5 * st, -.5, cr));
  bote.rotation.z = nz(t, .35, 23) * .04 + .05 * push;
  bote.material.emissiveIntensity = LIGHT_ON(t) ? .35 : .04;
  // Aufkleber: von links an die Linse geklatscht, AF rastet ein, fällt nach unten weg
  const sIn = eo(seg(t, E.sticker[0], E.sticker[0] + .16)), sOut = cube(seg(t, E.sticker[1] - .25, E.sticker[1]));
  sticker.visible = t >= E.sticker[0] && t < E.sticker[1];
  sticker.position.set(lerp(-.4, -.005, sIn) + nz(t, 2, 31) * .003, 1.56 + lerp(0, -.35, sOut), -.16);
  sticker.rotation.set(-.06 + .5 * sOut, 0, lerp(.5, -.04, sIn) + .3 * sOut);
  // Behrens: Tür einen Spalt (zeigt auf dich), später weit offen in der Tür (winkt, klimpert)
  const dA = eio(seg(t, E.behDoor[0], E.behDoor[1])), dB = eio(seg(t, E.behOpen[0], E.behOpen[1]));
  pivot.rotation.y = .03 + .77 * dA + .6 * dB;
  beh.visible = dA > .3;
  beh.position.set(lerp(.9, .58, dB), 1.22 - .03 * Math.abs(Math.sin(t * 2.2)) * dB, lerp(ZB - .32, ZB + .18, dB));
  const keys = Math.max(t >= E.keys1 ? Math.exp(-(t - E.keys1) * 2.5) : 0, t >= E.keys2 ? Math.exp(-(t - E.keys2) * 2) : 0, t < E.poll ? dB * .15 : 0);
  const pose = t >= E.behOpen[0] + .2 ? 'wave' : (t >= L.d.t - .3 && t < E.thermal[1]) ? 'point' : 'rest';
  const bo = { t, pose, smile: t >= E.behOpen[0], mouth: mouth(t, ['d', 'e', 'h', 'i', 'j']), keys, look: pose === 'point' ? -4 : 0 };
  drawBeh(behCv.getContext('2d'), bo, false); drawBeh(behMaskCv.getContext('2d'), bo, true);
  behTex.needsUpdate = true; behMask.needsUpdate = true;
  beh.material.emissiveIntensity = LIGHT_ON(t) ? (dB ? .55 : .25) : .1;
  // Innen: Zettel liegt auf der Matte, deine Hand hebt ihn auf und hält ihn dir hin
  if (inV) {
    const pk = E.pickup, pa = eio(seg(t, pk[0], pk[0] + .3)), pb = eio(seg(t, pk[0] + .28, pk[1]));
    const fl = new THREE.Vector3(.06, .004, .14), fq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, .35));
    const hq = camera.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12, .04, .04 + nz(t, 1.3, 41) * .03)));
    const hp = new THREE.Vector3(.004 + nz(t, 1.1, 42) * .004, -.012 + nz(t, 1.2, 43) * .004, -.34).applyMatrix4(camera.matrixWorld);
    note.position.lerpVectors(fl, hp, pb); note.quaternion.slerpQuaternions(fq, hq, pb);
    note.updateMatrixWorld();
    const grip = new THREE.Vector3(.07, -.074, .004).applyMatrix4(note.matrixWorld);
    const below = new THREE.Vector3(.12, -.3, -.35).applyMatrix4(camera.matrixWorld);
    hand.visible = t >= pk[0];
    hand.position.lerpVectors(below, grip, pa); hand.quaternion.copy(note.quaternion);
  }
  // Schärfe: Aufkleber = Nahfokus (pumpt erst, rastet dann ein), Zettel = Nahfokus
  let focus = th ? 3 : (inV ? (t > E.pickup[1] - .1 ? .34 : 1.0) : .9);
  if (st > 0 && !inV) { const u0 = seg(t, E.sticker[0], E.sticker[0] + .5); focus = lerp(focus, u0 < 1 ? lerp(1.2, .3, u0) + .25 * Math.sin((t - E.sticker[0]) * 22) * (1 - u0) : .17, st); }
  if (!inV && t > 2.0 && t < 4.4) focus += .35 * Math.max(0, Math.sin((t - 2) * 7)) * (1 - seg(t, 3.6, 4.4));   // Autofokus pumpt
  post.dof.focus = focus; post.dof.aper = th ? 1.5 : (inV ? .8 : .6);
  post.bloom.strength = th ? .35 : .55;
  const u = vhs.uniforms, F = Math.floor(t * 30);
  u.frame.value = F;
  u.peep.value = inV ? 0 : 1;
  u.tint.value = th ? [1, 1, 1] : [.94, 1.0, 1.08];
  const dark = !inV && !th && !LIGHT_ON(t);
  u.expo.value = th ? 1 : inV ? .95 : (dark ? 2.4 : 1.05 + .5 * (1 - g));
  u.gain.value = inV ? .09 : (th ? .03 : (dark ? .2 : .06 + .06 * (1 - g)));
  u.thermal.value = th ? 1 : 0;
  let tr = 0, rl = 0; for (const [a, b] of TEARS) if (t >= a && t < b) { tr = Math.max(tr, Math.min(seg(t, a, a + .04), 1 - seg(t, b - .06, b))); rl = (hash(F * .7) - .5) * .1; }
  u.track.value = tr; u.roll.value = rl;
  drawOSD(osdCv, {
    t, rec: true, recBlink: true, bat: 1,
    mode: th ? 'WÄRMEBILD' : (inV ? 'LICHT' : 'NACHT'), modeCol: th ? '#ffd23a' : (inV ? '#ffe9b0' : '#f4f4ee'),
    clock: fmtClock(t), date: '17.12.2026',
    cross: th ? { cx: 270, cy: lerp(470, 520, cr), val: t < E.crouch[1] ? '-2,1°C' : 'KEIN ZIEL', crossCol: '#8fd0ff' } : null, scale: th,
    btn: (t >= E.lightOff && t < E.thermal[1]) ? { label: 'WÄRMEBILD', on: t >= E.tap } : null,
  });
  osdTex.needsUpdate = true;
  post.composer.render();

  // ——— Text über dem Band ———
  ox.clearRect(0, 0, W, H);
  if (Q.get('nosub')) return;
  ox.font = '30px InterBold'; ox.fillStyle = 'rgba(255,255,255,.8)'; ox.textAlign = 'left'; ox.textBaseline = 'alphabetic'; ox.fillText('NACH 22 UHR · TEIL 1', 120, 1445);
  // Tipp-Anzeige (Touch der Bildschirmaufnahme) auf der Wärmebild-Taste
  if (t >= E.tap - .05 && t < E.tap + .45) { const k = seg(t, E.tap - .05, E.tap + .45); ox.fillStyle = `rgba(255,255,255,${.55 * (1 - k)})`; ox.beginPath(); ox.arc(TAPX, TAPY, 34 + 30 * k, 0, 7); ox.fill(); }
  if (t < 2.0) { hook('DU HAST NICHTS BESTELLT.', 440); hook('DER ABSENDER BIST DU.', 540, '#ffd23a'); }
  if (t >= E.thermal[0] + .15 && t < E.crouch[0]) { const a = seg(t, E.thermal[0] + .15, E.thermal[0] + .35); hook('ER HAT KEINE', 430, '#fff', 76, a); hook('KÖRPERWÄRME.', 520, '#8fd0ff', 76, a); }
  // Brücke zu „DER ABSENDER BIST DU.“: draußen spricht jemand mit DEINER Stimme
  { const lf = SC.lines.find(l => l.id === 'f'); if (t >= lf.t - .05 && t < E.tiltDown[0] + .3) { const a = seg(t, lf.t - .05, lf.t + .15); hook('ER SPRICHT MIT', 430, '#fff', 76, a); hook('DEINER STIMME.', 520, '#ffd23a', 76, a); } }
  if (t >= E.pickup[1] && t < E.tiltUp[0]) hook('GEH NICHT ZU BEHRENS.', 430, '#fff', 70, seg(t, E.pickup[1], E.pickup[1] + .2));
  if (t >= E.countdown0 && t < E.lightOff) box608(`LICHT AUS IN 00:00:0${Math.min(9, Math.ceil(E.lightOff - t))}`, 440, 40);
  if (t >= E.tiltUp[1] && t < E.poll) box608('GLEICH ENTSCHEIDEST DU ↓', 440, 36, false, seg(t, E.tiltUp[1], E.tiltUp[1] + .3));
  const sfx = [[0, .9, '[KLINGEL]'], [E.keys1, E.keys1 + .8, '[SCHLÜSSEL KLIMPERN]'], [E.lightOff, E.thermal[0], '[KLICK] [LICHT AUS]'], [E.thermal[0], E.thermal[0] + .9, '[WÄRMEBILD AN]'],
    [13.0, 14.2, '[DEIN ATEM]'], [E.slot, E.slot + .8, '[BRIEFSCHLITZ]'], [E.lightOn, E.lightOn + .7, '[KLICK] [LICHT AN]'], [E.keys2, E.keys2 + .6, '[SCHLÜSSEL]']];
  for (const [a, b, s] of sfx) if (t >= a && t < b) box608(s, 1210, 36);
  if (t >= E.poll) poll(t);
  for (const l of SC.lines) if (t >= l.t && t < l.t + l.d + .35) { const s = `${WHO[l.who]}: ${l.cap}`; box608(s, 1290, s.length > 30 ? 34 : s.length > 22 ? 38 : 42, l.who === 'du' || l.who === 'echo', 1, 500); }
}
// Position der Wärmebild-Taste im 1080er-Bild (OSD 540×960 ×2, siehe osd.js btn)
const TAPX = (34 + 67) * 2, TAPY = (Math.round(SH * .56) + 15) * 2;

const T0 = +(Q.get('t0') || 0), T1 = +(Q.get('t1') || SC.dur);   // ?t0=…&t1=… rendert nur einen Ausschnitt neu (Nachdreh)
window.DUR = T1 - T0; window.render = (t) => render(t + T0); window.dbg = { camera, scene, vhs, bote, beh };
render(0);
window.READY = true;
