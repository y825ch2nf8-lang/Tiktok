// Bäckerei Teil 1 im 3D-Toon-Look: Ich-Perspektive, Toon-Schattierung + schwarze Konturen (OutlineEffect),
// deine Hand hält den Bon, Untertitel in Sprecherfarbe, Wegweiser-Umfrage am Ende. Reine Funktion von t.
import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { seg, lerp, eo, eio, hash, clamp } from '/core/lib.js';

const W = 1080, H = 1920;
const Q = new URLSearchParams(location.search);
await document.fonts.load('100px InterB'); await document.fonts.load('100px InterBold');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);
const effect = new OutlineEffect(renderer, { defaultThickness: +(Q.get('ol') || 0.013), defaultColor: [0.003, 0.002, 0.002], defaultAlpha: 1 });
const scene = new THREE.Scene(); scene.background = new THREE.Color('#f3dcb0');
const camera = new THREE.PerspectiveCamera(58, W / H, 0.03, 100); scene.add(camera);

// ---------- Materialien ----------
const grad = (() => { const t = new THREE.DataTexture(new Uint8Array([92, 168, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
const noLine = m => { m.userData.outlineParameters = { visible: false }; return m; };
const line = (m, k) => { m.userData.outlineParameters = { thickness: k }; return m; };
function ctex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t;
}
function mesh(geo, mat, p = [0, 0, 0], parent = scene, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}
const box = (w, h, d, mat, p, par) => mesh(new THREE.BoxGeometry(w, h, d), mat, p, par);

// ---------- Licht ----------
scene.add(new THREE.HemisphereLight('#fff6e6', '#9a6a40', 1.05));
const sun = new THREE.DirectionalLight('#fff1d6', 3.1); sun.position.set(-3, 5, 4); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: .5, far: 20 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; scene.add(sun);

// ---------- Raum ----------
const floorTex = ctex(512, 512, (g, w, h) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = ['#b07b4a', '#a8723f', '#b98552', '#a06b3c'][i % 4]; g.fillRect(0, i * 64, w, 64);
    g.strokeStyle = '#5a3a22'; g.lineWidth = 4; g.strokeRect(-2, i * 64, w + 4, 64);
    const off = hash(i) * w; g.beginPath(); g.moveTo(off, i * 64); g.lineTo(off, i * 64 + 64); g.stroke(); }
}, [3, 4]);
mesh(new THREE.PlaneGeometry(8, 8), noLine(toon('#ffffff', { map: floorTex })), [0, 0, 0], scene, false).rotation.x = -Math.PI / 2;
const tileTex = ctex(512, 512, (g, w, h) => {
  g.fillStyle = '#d9cbb0'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 5 === 0 ? '#e9f0ea' : '#f6f3ea'; g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); }
}, [6, 2]);
const back = mesh(new THREE.PlaneGeometry(7, 1.5), noLine(toon('#ffffff', { map: tileTex })), [0, .75, -2.4], scene, false);
mesh(new THREE.PlaneGeometry(7, 1.7), noLine(toon('#f2c98a')), [0, 2.35, -2.4], scene, false);
box(7, .06, .04, toon('#8a5a32'), [0, 1.5, -2.38]);
for (const s of [-1, 1]) { const sw = mesh(new THREE.PlaneGeometry(6, 3.2), noLine(toon('#f2c98a')), [s * 3.3, 1.6, 0.6], scene, false); sw.rotation.y = -s * Math.PI / 2; }
mesh(new THREE.PlaneGeometry(7, 6), noLine(toon('#fbe9c8')), [0, 3.2, 0.5], scene, false).rotation.x = Math.PI / 2;

// Schild „BÄCKEREI KURT“
const signTex = ctex(1024, 192, (g, w, h) => {
  g.fillStyle = '#7a4a26'; g.fillRect(0, 0, w, h); g.fillStyle = '#8e5a30'; for (let i = 0; i < 6; i++) g.fillRect(0, i * 32 + 4, w, 12);
  g.fillStyle = '#fff3d6'; g.font = '120px InterB'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 14; g.strokeStyle = '#3a2210'; g.strokeText('BÄCKEREI KURT', w / 2, h / 2 + 6); g.fillText('BÄCKEREI KURT', w / 2, h / 2 + 6);
});
box(2.9, .56, .1, toon('#6b3f20'), [-0.4, 2.62, -2.33]);
mesh(new THREE.PlaneGeometry(2.8, .52), noLine(new THREE.MeshBasicMaterial({ map: signTex })), [-0.4, 2.62, -2.27], scene, false);

// Brotregal
const wood = toon('#9c6638'), woodD = toon('#6e4322'), crust = toon('#c98a45'), crustD = toon('#a86a2c'), roll = toon('#e0a85c');
box(3.2, 1.7, .4, woodD, [-0.7, 1.4, -2.2]);
for (const y of [.75, 1.3, 1.85]) box(3.2, .06, .5, wood, [-0.7, y, -2.05]);
for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
  const x = -2.1 + i * .55, y = [.78, 1.33, 1.88][r];
  if ((r + i) % 3 === 0) { box(.42, .14, .3, toon('#b47a3c'), [x, y + .1, -2.0]); for (let k = 0; k < 3; k++) mesh(new THREE.SphereGeometry(.07, 12, 8), roll, [x - .12 + k * .12, y + .2, -2.0]).scale.set(1, .7, 1); }
  else { const l = mesh(new THREE.CapsuleGeometry(.09, .22, 6, 12), (i + r) % 2 ? crust : crustD, [x, y + .1, -2.0]); l.rotation.z = Math.PI / 2; l.rotation.y = hash(i * 7 + r) * .5 - .25; l.scale.set(1, 1, .8); }
}
// Tür rechts mit „OFFEN“ und Glöckchen
box(.08, 2.3, .1, wood, [1.55, 1.15, -2.33]); box(.08, 2.3, .1, wood, [2.75, 1.15, -2.33]); box(1.28, .08, .1, wood, [2.15, 2.3, -2.33]);
mesh(new THREE.PlaneGeometry(1.12, 2.22), noLine(toon('#bfe3ef', { transparent: true, opacity: .85 })), [2.15, 1.15, -2.36], scene, false);
const openTex = ctex(256, 96, (g, w, h) => { g.fillStyle = '#d93b3b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '64px InterB'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OFFEN', w / 2, h / 2 + 3); });
box(.46, .18, .02, toon('#d93b3b'), [2.15, 1.55, -2.3]); mesh(new THREE.PlaneGeometry(.44, .16), noLine(new THREE.MeshBasicMaterial({ map: openTex })), [2.15, 1.55, -2.285], scene, false);
mesh(new THREE.ConeGeometry(.06, .09, 12, 1, true), toon('#e3b43a', { side: THREE.DoubleSide }), [1.7, 2.18, -2.25]);
// Hängelampen
for (const x of [-1.3, .9]) {
  box(.012, .5, .012, toon('#333'), [x, 2.95, -0.2]);
  const sh = mesh(new THREE.ConeGeometry(.22, .2, 16, 1, true), toon('#2f5d50', { side: THREE.DoubleSide }), [x, 2.62, -0.2]);
  mesh(new THREE.SphereGeometry(.07, 12, 8), noLine(new THREE.MeshBasicMaterial({ color: '#fff4c4' })), [x, 2.52, -0.2], scene, false);
}

// Theke + Vitrine
const plank = ctex(512, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#a7703e' : '#b37b47'; g.fillRect(i * 64, 0, 64, h); g.fillStyle = '#5e3a1e'; g.fillRect(i * 64, 0, 4, h); } }, [4, 1]);
box(4.8, .95, .7, toon('#ffffff', { map: plank }), [0, .475, .25]);
box(4.9, .06, .78, toon('#e7c79a'), [0, .98, .25]);
const glass = line(toon('#dff3f6', { transparent: true, opacity: .22, depthWrite: false }), .005);
box(2.4, .42, .62, glass, [-1.05, 1.22, .25]).castShadow = false;
box(2.38, .03, .6, toon('#f2efe6'), [-1.05, 1.03, .25]);
for (let i = 0; i < 9; i++) {
  const x = -2.05 + i * .25, k = i % 3;
  if (k === 0) { const p = mesh(new THREE.TorusGeometry(.06, .022, 8, 18), toon('#8a4a1c'), [x, 1.08, .35]); p.rotation.x = -Math.PI / 2 + .3; }
  else if (k === 1) { const c = mesh(new THREE.TorusGeometry(.065, .03, 8, 14, Math.PI * 1.2), toon('#e3a24b'), [x, 1.08, .2]); c.rotation.x = -Math.PI / 2; }
  else mesh(new THREE.SphereGeometry(.065, 12, 8), roll, [x, 1.09, .3]).scale.set(1, .65, 1);
}
// Kasse + Kreidetafel
box(.42, .22, .34, toon('#3a3d46'), [1.45, 1.12, .15]); box(.3, .16, .03, toon('#9fe0b8'), [1.45, 1.32, .05]).rotation.x = -.3;
const chalk = ctex(512, 384, (g, w, h) => {
  g.fillStyle = '#2f4a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5a32'; g.lineWidth = 28; g.strokeRect(0, 0, w, h);
  g.fillStyle = '#f4f1e6'; g.textAlign = 'center'; g.font = '62px InterB'; g.fillText('BRÖTCHEN', w / 2, 150); g.font = '96px InterB'; g.fillStyle = '#ffd34a'; g.fillText('0,45 €', w / 2, 270);
});
const cb = new THREE.Group(); cb.position.set(2.05, 1.01, .28); cb.rotation.y = -.35; scene.add(cb);
box(.5, .38, .03, toon('#8a5a32'), [0, .19, 0], cb); mesh(new THREE.PlaneGeometry(.47, .35), noLine(new THREE.MeshBasicMaterial({ map: chalk })), [0, .19, .017], cb, false);

// ---------- Figuren ----------
const POSES = { // rechter Arm: Schulter [x,z], Ellbogen [x,z]; linker Arm spiegelt z
  down: [[0, .08], [-.12, 0]], hips: [[.15, .62], [0, -1.95]], offer: [[-1.15, .12], [-.45, 0]], point: [[-1.5, -.05], [0, 0]],
  flex: [[0, 1.35], [0, 1.65]], hold: [[-.55, -.25], [-1.75, 0]], up: [[-.2, .35], [0, 2.1]],
};
function limb(r, len, mat) { const pv = new THREE.Group(); const m = mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat, [0, -len / 2, 0], pv); return pv; }
function person(o) {
  const P = { g: new THREE.Group(), o }; scene.add(P.g);
  const skin = toon(o.skin), top = toon(o.top), pants = toon(o.pants), hair = toon(o.hair_c);
  for (const s of [-1, 1]) { const l = limb(.08, .74, pants); l.position.set(s * .1, .9, 0); P.g.add(l); box(.13, .08, .24, toon(o.shoe), [0, -.92, .05], l); }
  P.body = new THREE.Group(); P.g.add(P.body);
  const t = mesh(new THREE.CapsuleGeometry(.2, .42, 6, 16), top, [0, 1.2, 0], P.body); t.scale.set(1, 1, .72);
  if (o.apron) { const a = box(.34, .6, .03, toon(o.apron), [0, 1.05, .145], P.body); }
  if (o.collar) for (const s of [-1, 1]) box(.1, .08, .03, toon(o.collar), [s * .06, 1.47, .13], P.body).rotation.z = s * .5;
  mesh(new THREE.CylinderGeometry(.055, .06, .12, 10), skin, [0, 1.52, 0], P.body);
  P.head = new THREE.Group(); P.head.position.set(0, 1.66, 0); P.body.add(P.head);
  mesh(new THREE.SphereGeometry(.125, 24, 18), skin, [0, 0, 0], P.head).scale.set(1, 1.1, 1);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(.026, 8, 6), skin, [s * .125, -.005, 0], P.head);
  P.eyes = []; P.brows = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * .045, .018, .105); P.head.add(e);
    mesh(new THREE.SphereGeometry(.027, 14, 10), noLine(toon('#ffffff')), [0, 0, 0], e, false).scale.set(1, 1.15, .45);
    mesh(new THREE.SphereGeometry(.015, 10, 8), noLine(new THREE.MeshBasicMaterial({ color: o.iris })), [0, -.002, .011], e, false).scale.set(1, 1, .4);
    const pu = mesh(new THREE.SphereGeometry(.008, 8, 6), noLine(new THREE.MeshBasicMaterial({ color: '#111' })), [0, -.002, .016], e, false);
    P.eyes.push({ e, pu });
    const b = box(.05, .011, .012, noLine(toon(o.brow || '#5a4632')), [s * .047, .062, .118], P.head); b.castShadow = false; P.brows.push(b);
  }
  mesh(new THREE.SphereGeometry(.02, 10, 8), skin, [0, -.012, .127], P.head).scale.set(1, 1.1, 1);
  P.mouth = mesh(new THREE.SphereGeometry(.03, 14, 10), noLine(toon('#6b2430')), [0, -.058, .113], P.head, false);
  P.smile = mesh(new THREE.TorusGeometry(.026, .006, 6, 16, Math.PI), noLine(toon('#5a1f28')), [0, -.05, .118], P.head, false); P.smile.rotation.z = Math.PI;
  if (o.mustache) for (const s of [-1, 1]) { const m = mesh(new THREE.CapsuleGeometry(.017, .05, 4, 8), toon(o.mustache), [s * .032, -.036, .122], P.head); m.rotation.z = Math.PI / 2 + s * .35; }
  if (o.glasses) { const gm = toon('#2a2a33'); for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(.04, .0065, 8, 24), gm, [s * .047, .016, .128], P.head); box(.025, .006, .006, gm, [0, .02, .13], P.head); }
  if (o.hair === 'toque') {
    const cap = mesh(new THREE.SphereGeometry(.131, 20, 14, 0, Math.PI * 2, 0, Math.PI * .55), hair, [0, .006, -.005], P.head); cap.scale.set(1, 1.08, 1); cap.rotation.x = -.6;
    const hat = toon('#ffffff');
    mesh(new THREE.CylinderGeometry(.145, .138, .07, 20), toon('#f1f1ee'), [0, .1, 0], P.head);
    mesh(new THREE.CylinderGeometry(.18, .146, .2, 12), hat, [0, .23, 0], P.head);
    mesh(new THREE.SphereGeometry(.19, 12, 8), hat, [0, .34, 0], P.head).scale.set(1, .42, 1);
  } else if (o.hair === 'bun') {
    const cap = mesh(new THREE.SphereGeometry(.134, 20, 14, 0, Math.PI * 2, 0, Math.PI * .6), hair, [0, .01, -.008], P.head); cap.scale.set(1.02, 1.1, 1.04); cap.rotation.x = -.55;
    mesh(new THREE.SphereGeometry(.085, 14, 10), hair, [0, .17, -.04], P.head); mesh(new THREE.SphereGeometry(.06, 12, 8), hair, [0, .26, -.05], P.head);
    for (const s of [-1, 1]) mesh(new THREE.CapsuleGeometry(.025, .09, 4, 8), hair, [s * .118, -.03, .02], P.head);
  }
  P.arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * .245, 1.43, 0); P.body.add(sh);
    mesh(new THREE.CapsuleGeometry(.06, .27, 6, 12), top, [0, -.17, 0], sh);
    const el = new THREE.Group(); el.position.y = -.34; sh.add(el);
    mesh(new THREE.CapsuleGeometry(.054, .25, 6, 12), o.rolled ? skin : top, [0, -.15, 0], el);
    const hand = new THREE.Group(); hand.position.y = -.32; el.add(hand);
    mesh(new THREE.SphereGeometry(.058, 12, 10), skin, [0, 0, 0], hand).scale.set(1, 1.15, .8);
    P.arms.push({ s, sh, el, hand });
  }
  return P;
}
function setPose(P, l, r, k = 1, prev) {
  for (const A of P.arms) {
    const key = A.s < 0 ? l : r, p = POSES[key], q = POSES[prev ? (A.s < 0 ? prev[0] : prev[1]) : key];
    const m = (i, j) => lerp(q[i][j], p[i][j], k);
    A.sh.rotation.set(m(0, 0), 0, A.s * m(0, 1)); A.el.rotation.set(m(1, 0), 0, A.s * m(1, 1));
  }
}
const EXPR = { happy: [.012, .3, 1], shocked: [.03, 0, 0], angry: [-.004, -.45, 0], sly: [.01, .25, 1] }; // brauen-y, brauen-winkel, lächeln
function setFace(P, ex, talk, t) {
  const [by, ba, sm] = EXPR[ex];
  P.brows.forEach((b, i) => { const s = i ? 1 : -1; b.position.y = .062 + by + (ex === 'sly' && s > 0 ? .012 : 0); b.rotation.z = s * -ba * (ex === 'happy' ? -.5 : 1); });
  const open = talk ? .35 + .65 * Math.abs(Math.sin(t * 17 + Math.sin(t * 5.3) * 2)) : (ex === 'shocked' ? .8 : 0);
  P.mouth.visible = open > .05 || !sm; P.smile.visible = !P.mouth.visible;
  P.mouth.scale.set(ex === 'shocked' ? .8 : 1.15, .18 + open * .75, .5);
  const blink = (t % 3.1) < .09 ? .1 : 1; P.eyes.forEach(E => { E.e.scale.set(1, (ex === 'shocked' ? 1.25 : 1) * blink, 1); E.pu.scale.setScalar(ex === 'shocked' ? .7 : 1); });
}

const CH = {
  biggi: { name: 'Biggi', color: '#FF8FC2' }, kurt: { name: 'Kurt', color: '#FFE08A' }, ich: { name: 'Du', color: '#FFFFFF' },
};
const kurt = person({ skin: '#F0C2A0', hair: 'toque', hair_c: '#E8E8E4', iris: '#4A6A8A', top: '#FAFAF7', apron: '#F0E4C8', pants: '#3A3A44', shoe: '#2A2A2A', mustache: '#F4F4F0', brow: '#d8d8d2', rolled: true });
const biggi = person({ skin: '#F4C7A1', hair: 'bun', hair_c: '#E6C35C', iris: '#4A7A5A', top: '#F06AA8', collar: '#FFFFFF', pants: '#2E3446', shoe: '#F2F2F2', glasses: true, brow: '#b08a3a' });
// Schlüsselbund in Kurts rechter Hand
const keys = new THREE.Group(); kurt.arms[1].hand.add(keys); keys.position.set(0, -.09, .03);
mesh(new THREE.TorusGeometry(.035, .006, 6, 18), toon('#d9b23c'), [0, 0, 0], keys);
for (let i = 0; i < 3; i++) { const k = box(.016, .075, .006, toon(['#d9b23c', '#c7c7c7', '#b98b2e'][i]), [-.02 + i * .02, -.05, 0], keys); k.rotation.z = (i - 1) * .35; }

// ---------- POV-Hand mit Bon (Kamera-Raum) ----------
const bonTex = ctex(420, 760, (g, w, h) => {
  g.fillStyle = '#fbfaf4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2b2b'; g.textAlign = 'center';
  g.font = '44px InterB'; g.fillText('BÄCKEREI KURT', w / 2, 80); g.fillRect(30, 108, w - 60, 4);
  g.textAlign = 'left'; g.font = '33px InterBold';
  g.fillText('1x Brötchen', 30, 175); g.textAlign = 'right'; g.fillText('0,45', w - 30, 175);
  g.textAlign = 'left'; g.fillText('1x Bäckerei+Haus', 30, 235); g.textAlign = 'right'; g.fillText('0,00', w - 30, 235);
  g.fillStyle = '#d32f2f'; g.font = '40px InterB'; g.textAlign = 'center'; g.fillText('WERT 400.000 €', w / 2, 330);
  g.fillStyle = '#2b2b2b'; g.setLineDash([10, 8]); g.lineWidth = 3; g.beginPath(); g.moveTo(30, 380); g.lineTo(w - 30, 380); g.stroke();
  g.font = '36px InterB'; g.fillText('SUMME', w / 2, 450); g.font = '92px InterB'; g.fillText('0,45 €', w / 2, 560);
  g.font = '26px InterBold'; g.fillStyle = '#777'; g.fillText('Danke! Bis morgen :)', w / 2, 660);
});
const pov = new THREE.Group(); camera.add(pov);
const bonG = new THREE.Group(); pov.add(bonG);
box(.13, .235, .002, toon('#fbfaf4'), [0, 0, -.0015], bonG);
mesh(new THREE.PlaneGeometry(.13, .235), noLine(new THREE.MeshBasicMaterial({ map: bonTex })), [0, 0, 0], bonG, false);
const pskin = toon('#F2C29B');
const hand = new THREE.Group(); bonG.add(hand); hand.position.set(-.01, -.12, -.012);
mesh(new THREE.SphereGeometry(.05, 14, 10), pskin, [0, 0, 0], hand).scale.set(1.15, .9, .55);
const thumb = mesh(new THREE.CapsuleGeometry(.014, .045, 4, 8), pskin, [.02, .03, .022], hand); thumb.rotation.z = -.6;
for (let i = 0; i < 3; i++) mesh(new THREE.CapsuleGeometry(.012, .03, 4, 8), pskin, [-.045 + i * .028, .035, -.01], hand);
const sleeve = mesh(new THREE.CapsuleGeometry(.05, .34, 6, 12), toon('#3C6E9E'), [-.12, -.27, .04], hand); sleeve.rotation.z = -.62; sleeve.rotation.x = .3;

// Münzhand (Einstellung 1): 20 + 20 + 5 Cent auf der offenen Hand
const coinG = new THREE.Group(); pov.add(coinG);
mesh(new THREE.SphereGeometry(.05, 16, 12), pskin, [0, 0, 0], coinG).scale.set(1.25, .42, 1.35);
for (let i = 0; i < 4; i++) { const f = mesh(new THREE.CapsuleGeometry(.0125, .045, 4, 8), pskin, [-.035 + i * .023, .004, -.07], coinG); f.rotation.x = Math.PI / 2 - .25; }
const th = mesh(new THREE.CapsuleGeometry(.014, .04, 4, 8), pskin, [.065, .006, -.01], coinG); th.rotation.set(Math.PI / 2, 0, -.9);
const gold = toon('#e8b93a'), copper = toon('#c8743a');
[[-.02, .021, .0, gold], [.018, .025, -.012, gold], [.0, .03, .02, copper]].forEach(([x, y, z, m], i) => { const c = mesh(new THREE.CylinderGeometry(i < 2 ? .022 : .018, i < 2 ? .022 : .018, .005, 20), m, [x, y + i * .004, z], coinG); c.rotation.z = (i - 1) * .12; });
const sl2 = mesh(new THREE.CapsuleGeometry(.05, .34, 6, 12), toon('#3C6E9E'), [.03, -.03, .22], coinG); sl2.rotation.x = Math.PI / 2 - .2;

// ---------- Drehbuch (Zeiten in s) ----------
const LINES = [ // [von, bis, wer, text]
  [0.25, 1.75, 'biggi', "Darf's noch was sein?"],
  [1.9, 2.95, 'kurt', 'Ja. Für dich: die Bäckerei.'], [2.95, 3.6, 'kurt', 'Geschenkt!'],
  [3.8, 4.9, 'ich', 'Moment … was?!'], [4.9, 5.8, 'ich', 'Für ein Brötchen?!'],
  [6.0, 7.3, 'kurt', 'Jeden Morgen sagst nur du Danke.'], [7.3, 8.3, 'kurt', 'Hauptsache knusprig!'],
  [8.5, 9.5, 'biggi', 'Zwanzig Jahre!'], [9.5, 10.8, 'biggi', 'Mir hast du sie versprochen!'],
];
const DUR = 11.4;
const SHOTS = [ // [von, Kamera-Pos von→bis, Blickziel, fov]
  { t0: 0, t1: 3.7, a: [0.05, 1.64, 2.45], b: [0.05, 1.62, 2.2], look: [0.0, 1.36, -0.6], fov: 60 },
  { t0: 3.7, t1: 8.4, a: [0.32, 1.62, 1.6], b: [0.34, 1.62, 1.45], look: [0.42, 1.55, -0.6], fov: 54, bon: true },
  { t0: 8.4, t1: DUR, a: [-0.45, 1.6, 1.45], b: [-0.48, 1.6, 1.3], look: [-0.62, 1.55, -0.6], fov: 54 },
];
const talking = (who, t) => LINES.some(L => L[2] === who && t >= L[0] && t < L[1] - .12);

function render(t) {
  const poll = Q.get('poll') === '1';
  const S = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  const k = eio(seg(t, S.t0, S.t1)), crash = S.bon ? eo(seg(t, S.t0, S.t0 + .25)) : 1;
  const p = S.a.map((v, i) => lerp(v, S.b[i], k));
  if (S.bon) p[2] += (1 - crash) * .6;
  const shake = t >= 2.95 && t < 3.35 ? (1 - seg(t, 2.95, 3.35)) * .012 : 0;
  camera.position.set(p[0] + Math.sin(t * 61) * shake, p[1] + Math.sin(t * 1.3) * .004 + Math.cos(t * 53) * shake, p[2]);
  camera.fov = S.fov; camera.updateProjectionMatrix(); camera.lookAt(...S.look);
  // Figuren
  const shot = SHOTS.indexOf(S);
  biggi.g.visible = shot !== 1; kurt.g.visible = shot !== 2;
  biggi.g.position.set(shot === 0 ? -0.6 : -0.62, 0, -0.55); biggi.g.rotation.y = shot === 0 ? .25 : .05;
  kurt.g.position.set(shot === 0 ? 0.62 : 0.42, 0, -0.55); kurt.g.rotation.y = shot === 0 ? -.25 : -.08;
  const breathe = s => 1 + Math.sin(t * 2.2 + s) * .006;
  biggi.body.scale.y = breathe(0); kurt.body.scale.y = breathe(1.3);
  // Posen (mit 0,12 s Übergang wie Pose-to-Pose)
  const pk = (a) => eo(seg(t, a, a + .12));
  if (t < 0.25) setPose(biggi, 'down', 'down'); else if (t < 8.5) setPose(biggi, 'hips', 'offer', pk(.25), ['down', 'down']);
  else setPose(biggi, 'down', 'point', pk(8.5), ['hold', 'hold']);
  if (t < 1.9) setPose(kurt, 'down', 'up'); else if (t < 7.3) setPose(kurt, 'down', 'offer', pk(1.9), ['down', 'up']);
  else setPose(kurt, 'down', 'flex', pk(7.3), ['down', 'offer']);
  biggi.head.rotation.set(t >= 8.5 ? .06 : 0, Math.sin(t * .9) * .05, talking('biggi', t) ? Math.sin(t * 6) * .03 : 0);
  kurt.head.rotation.set(0, Math.sin(t * .8 + 1) * .05, talking('kurt', t) ? Math.sin(t * 5) * .03 : 0);
  setFace(biggi, t < 1.9 ? 'happy' : t < 8.5 ? 'shocked' : 'angry', talking('biggi', t), t);
  setFace(kurt, t < 6 ? 'happy' : 'sly', talking('kurt', t), t + 1.1);
  // Bon in der Hand
  pov.visible = !poll && shot < 2; bonG.visible = !!S.bon; coinG.visible = shot === 0;
  coinG.position.set(.07, .045 + Math.sin(t * 1.9) * .003 + (t > 1.9 ? -eo(seg(t, 1.9, 2.3)) * .02 : 0), -.05); coinG.rotation.set(.95, -.25, .08);
  const up = eo(seg(t, S.t0 + .05, S.t0 + .4));
  pov.scale.setScalar(.82); pov.position.set(-.04, -.185 - (1 - up) * .2 + Math.sin(t * 2.1) * .003, -.42); pov.rotation.set(-.32, .12, .06 + Math.sin(t * 1.7) * .01);
  effect.render(scene, camera);
  drawOverlay(t, poll);
}

// ---------- Overlay: Titelkarte, Untertitel, Umfrage ----------
const ov = document.getElementById('ov').getContext('2d');
function outlined(txt, x, y, size, fill, font = 'InterB', lw = 12) {
  ov.font = `${size}px ${font}`; ov.lineJoin = 'round'; ov.lineWidth = lw; ov.strokeStyle = '#111'; ov.strokeText(txt, x, y); ov.fillStyle = fill; ov.fillText(txt, x, y);
}
function titleCard(t) {
  const a = eo(seg(t, 0, .3)) * (1 - seg(t, 3.3, 3.6)); if (a <= 0) return;
  const y = 236 - (1 - a) * 300, x = 54, w = 972, h = 236;
  ov.save(); ov.globalAlpha = Math.min(1, a * 1.5);
  ov.fillStyle = 'rgba(22,24,28,.94)'; ov.beginPath(); ov.roundRect(x, y, w, h, 26); ov.fill();
  ov.strokeStyle = '#c9b43a'; ov.lineWidth = 4; ov.stroke();
  ov.fillStyle = '#ffd34a'; ov.beginPath(); ov.arc(x + 48, y + 50, 22, 0, 7); ov.fill(); ov.fillStyle = '#222'; ov.font = '30px InterB'; ov.textAlign = 'center'; ov.fillText('€', x + 48, y + 61);
  ov.textAlign = 'left'; ov.fillStyle = '#fff'; ov.font = '36px InterB'; ov.fillText('Bäckerei Kurt', x + 86, y + 63);
  ov.fillStyle = '#9aa0a6'; ov.font = '28px InterBold'; ov.textAlign = 'right'; ov.fillText('jetzt', x + w - 28, y + 60);
  ov.textAlign = 'left'; ov.fillStyle = '#ffd34a'; ov.beginPath(); ov.moveTo(x + 28, y + 88); ov.lineTo(x + 148, y + 88); ov.lineTo(x + 170, y + 110); ov.lineTo(x + 148, y + 132); ov.lineTo(x + 28, y + 132); ov.fill();
  ov.fillStyle = '#1a1a1a'; ov.font = '32px InterB'; ov.fillText('POV', x + 48, y + 122);
  ov.font = '44px InterB'; ov.fillStyle = '#fff'; ov.fillText('Du zahlst 45 Cent', x + 28, y + 182);
  ov.fillText('und kriegst ', x + 28, y + 222 - 2 + 6); const wd = ov.measureText('und kriegst ').width; ov.fillStyle = '#ff4a4a'; ov.fillText('die Bäckerei.', x + 28 + wd, y + 226);
  ov.restore();
}
function subtitle(t) {
  const L = LINES.find(l => t >= l[0] && t < l[1]); if (!L) return;
  const c = CH[L[2]], pop = 1 + (1 - eo(seg(t, L[0], L[0] + .12))) * .25;
  ov.save(); ov.translate(540, 1250); ov.scale(pop, pop); ov.textAlign = 'center';
  ov.letterSpacing = '1px'; outlined(L[3], 0, 0, 56, c.color, 'InterB', 10);
  ov.restore();
}
function arrowSign(x, y, w, h, dir, title, sub, icon) {
  ov.save(); ov.translate(x, y);
  ov.beginPath(); const tip = 46;
  if (dir < 0) { ov.moveTo(tip, 0); ov.lineTo(w, 0); ov.lineTo(w, h); ov.lineTo(tip, h); ov.lineTo(0, h / 2); }
  else { ov.moveTo(0, 0); ov.lineTo(w - tip, 0); ov.lineTo(w, h / 2); ov.lineTo(w - tip, h); ov.lineTo(0, h); }
  ov.closePath(); ov.fillStyle = '#ffd12e'; ov.fill(); ov.lineWidth = 8; ov.strokeStyle = '#141414'; ov.stroke();
  const ix = dir < 0 ? tip + 20 : 26; icon(ix, 22);
  ov.textAlign = 'left'; ov.fillStyle = '#141414'; ov.font = '50px InterB'; ov.fillText(title, ix + 104, 74);
  ov.font = '30px InterBold'; ov.fillStyle = '#5a4a10'; ov.fillText(sub, ix + 106, 118);
  ov.restore();
}
function poll(t) {
  ov.fillStyle = 'rgba(0,0,0,.28)'; ov.fillRect(0, 0, W, H);
  ov.fillStyle = '#7a4a26'; ov.strokeStyle = '#141414'; ov.lineWidth = 8; ov.beginPath(); ov.rect(510, 640, 60, 760); ov.fill(); ov.stroke();
  ov.save(); ov.translate(540, 560); ov.rotate(-.03);
  ov.fillStyle = '#d7262b'; ov.beginPath(); ov.roundRect(-400, -130, 800, 260, 22); ov.fill(); ov.lineWidth = 10; ov.stroke();
  ov.strokeStyle = '#fff'; ov.lineWidth = 5; ov.beginPath(); ov.roundRect(-382, -112, 764, 224, 14); ov.stroke();
  ov.textAlign = 'center'; outlined('BACKEN ODER', 0, -12, 88, '#ffffff', 'InterB', 10); outlined('ABGEBEN?', 0, 84, 88, '#ffd12e', 'InterB', 10);
  ov.restore();
  arrowSign(88, 760, 820, 150, -1, 'ICH NEHM SIE', 'Du wirst Bäcker – ab 3 Uhr früh', (x, y) => { // Schlüssel
    ov.strokeStyle = '#141414'; ov.lineWidth = 12; ov.beginPath(); ov.arc(x + 30, y + 52, 22, 0, 7); ov.stroke(); ov.beginPath(); ov.moveTo(x + 52, y + 52); ov.lineTo(x + 96, y + 52); ov.lineTo(x + 96, y + 70); ov.stroke(); });
  ov.save(); ov.translate(540, 958); ov.fillStyle = '#141414'; ov.beginPath(); ov.roundRect(-80, -34, 160, 64, 12); ov.fill(); ov.fillStyle = '#fff'; ov.font = '38px InterB'; ov.textAlign = 'center'; ov.fillText('ODER', 0, 13); ov.restore();
  arrowSign(176, 1020, 820, 150, 1, 'BIGGI KRIEGT SIE', 'Du schenkst sie ihr weiter', (x, y) => { // Herz
    ov.fillStyle = '#e8457a'; ov.strokeStyle = '#141414'; ov.lineWidth = 6; ov.beginPath(); ov.moveTo(x + 46, y + 96);
    ov.bezierCurveTo(x - 10, y + 56, x + 14, y + 6, x + 46, y + 34); ov.bezierCurveTo(x + 78, y + 6, x + 102, y + 56, x + 46, y + 96); ov.fill(); ov.stroke(); });
  ov.textAlign = 'center'; outlined('Schreib NEHMEN oder BIGGI', 540, 1290, 50, '#ffffff', 'InterB', 11);
}
function drawOverlay(t, isPoll) {
  ov.clearRect(0, 0, W, H);
  if (isPoll) { poll(t); return; }
  titleCard(t); subtitle(t);
}

const T0 = +(Q.get('t0') || 0), T1 = +(Q.get('t1') || DUR);
window.DUR = T1 - T0; window.render = t => render(t + T0); window.dbg = { camera, scene, kurt, biggi };
render(T0);
window.READY = true;
