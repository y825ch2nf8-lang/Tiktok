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
// Rückwand mit Aussparung für die Tür (x 1.55 … 2.75, bis y 2.3)
for (const [x0, x1] of [[-3.5, 1.55], [2.75, 3.5]]) {
  const w = x1 - x0, cx = (x0 + x1) / 2, tt = tileTex.clone(); tt.repeat.set(6 * w / 7, 2); tt.needsUpdate = true;
  mesh(new THREE.PlaneGeometry(w, 1.5), noLine(toon('#ffffff', { map: tt })), [cx, .75, -2.4], scene, false);
  mesh(new THREE.PlaneGeometry(w, .8), noLine(toon('#f2c98a')), [cx, 1.9, -2.4], scene, false);
  box(w, .06, .04, toon('#8a5a32'), [cx, 1.5, -2.38]);
}
mesh(new THREE.PlaneGeometry(7, .9), noLine(toon('#f2c98a')), [0, 2.75, -2.4], scene, false);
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
// Türblatt dreht um das linke Scharnier (x 1.59) nach außen
const door = new THREE.Group(); door.position.set(1.59, 0, -2.36); scene.add(door);
mesh(new THREE.PlaneGeometry(1.12, 2.22), noLine(toon('#bfe3ef', { transparent: true, opacity: .85, side: THREE.DoubleSide })), [.56, 1.15, 0], door, false);
box(.05, 2.22, .04, woodD, [1.1, 1.15, 0], door); box(1.12, .05, .04, woodD, [.56, .05, 0], door);
box(.03, .14, .03, toon('#d9b23c'), [1.0, 1.1, .03], door);
mesh(new THREE.PlaneGeometry(1.2, 2.3), noLine(toon('#f7e7b8')), [2.15, 1.15, -2.5], scene, false); // Licht draußen
const openTex = ctex(256, 96, (g, w, h) => { g.fillStyle = '#d93b3b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '64px InterB'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OFFEN', w / 2, h / 2 + 3); });
box(.46, .18, .02, toon('#d93b3b'), [.56, 1.55, .06], door); mesh(new THREE.PlaneGeometry(.44, .16), noLine(new THREE.MeshBasicMaterial({ map: openTex })), [.56, 1.55, .075], door, false);
mesh(new THREE.ConeGeometry(.06, .09, 12, 1, true), toon('#e3b43a', { side: THREE.DoubleSide }), [1.7, 2.18, -2.25]);
// ---------- Vorderfront (neuer Anfang: du kommst von draußen rein) ----------
// Fassade bei z 3.4 mit Eingangstür (x -0.6 … 0.6) und zwei Schaufenstern; wirft keinen Schatten nach innen.
const facade = toon('#e8cc98'), facadeD = toon('#b98a52');
const FZ = 3.4;
for (const [x0, x1, y0, y1] of [[-4, -2.2, 0, 3.6], [-2.2, -0.85, 0, .8], [-2.2, -0.85, 2.2, 3.6], [-0.85, -0.6, 0, 3.6], [-0.6, 0.6, 2.3, 3.6],
  [0.6, 0.85, 0, 3.6], [0.85, 2.2, 0, .8], [0.85, 2.2, 2.2, 3.6], [2.2, 4, 0, 3.6]])
  mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, .12), facade, [(x0 + x1) / 2, (y0 + y1) / 2, FZ], scene, false);
for (const sx of [-1, 1]) {
  mesh(new THREE.PlaneGeometry(1.35, 1.4), noLine(toon('#cfeaf2', { transparent: true, opacity: .28, depthWrite: false })), [sx * 1.525, 1.5, FZ + .02], scene, false);
  box(1.45, .08, .2, facadeD, [sx * 1.525, .8, FZ + .06]).castShadow = false; // Fensterbank
}
box(1.36, .1, .16, woodD, [0, 2.35, FZ + .02]).castShadow = false;
const fSign = new THREE.Group(); fSign.position.set(0, 2.92, FZ + .08); scene.add(fSign);
box(2.7, .5, .06, toon('#6b3f20'), [0, 0, 0], fSign).castShadow = false;
mesh(new THREE.PlaneGeometry(2.6, .47), noLine(new THREE.MeshBasicMaterial({ map: signTex })), [0, 0, .035], fSign, false);
// Markise über den Schaufenstern (rot-creme gestreift)
const awnTex = ctex(512, 64, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#f4ead2' : '#d6453a'; g.fillRect(i * 32, 0, 32, h); } });
for (const sx of [-1, 1]) { const a = mesh(new THREE.BoxGeometry(1.6, .03, .55), toon('#ffffff', { map: awnTex }), [sx * 1.525, 2.42, FZ + .3], scene, false); a.rotation.x = .38; }
// Gehweg draußen
const paveTex = ctex(256, 256, (g, w, h) => { g.fillStyle = '#a9a39a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a847b'; g.lineWidth = 4; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } }, [8, 4]);
mesh(new THREE.PlaneGeometry(10, 5), noLine(toon('#ffffff', { map: paveTex })), [0, .004, FZ + 2.56], scene, false).rotation.x = -Math.PI / 2;
// Eingangstür: Scharnier links (x -0.6), öffnet nach innen
const fdoor = new THREE.Group(); fdoor.position.set(-0.6, 0, FZ); scene.add(fdoor);
mesh(new THREE.PlaneGeometry(1.12, 2.22), noLine(toon('#cfeaf2', { transparent: true, opacity: .35, depthWrite: false, side: THREE.DoubleSide })), [.6, 1.15, 0], fdoor, false);
box(.06, 2.28, .05, woodD, [1.17, 1.15, 0], fdoor); box(.06, 2.28, .05, woodD, [.03, 1.15, 0], fdoor);
box(1.2, .07, .05, woodD, [.6, .04, 0], fdoor); box(1.2, .07, .05, woodD, [.6, 2.26, 0], fdoor);
box(.04, .32, .04, toon('#d9b23c'), [1.04, 1.05, .05], fdoor);
const fOpen = ctex(256, 96, (g, w, h) => { g.fillStyle = '#d93b3b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '64px InterB'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OFFEN', w / 2, h / 2 + 3); });
mesh(new THREE.PlaneGeometry(.44, .16), noLine(new THREE.MeshBasicMaterial({ map: fOpen })), [.6, .78, .04], fdoor, false);
const fBell = new THREE.Group(); fBell.position.set(.35, 2.27, FZ - .12); scene.add(fBell);
mesh(new THREE.ConeGeometry(.06, .09, 12, 1, true), toon('#e3b43a', { side: THREE.DoubleSide }), [0, -.08, 0], fBell);
// Beistelltisch hinter der Theke – Kurts Koffer steht schon gepackt da (Vorahnung)
box(.6, .06, .45, wood, [0.05, .92, -1.75]); for (const [dx, dz] of [[-.25, -.18], [.25, -.18], [-.25, .18], [.25, .18]]) box(.05, .9, .05, woodD, [0.05 + dx, .45, -1.75 + dz]);
const shelfCase = new THREE.Group(); shelfCase.position.set(0.05, 1.11, -1.75); shelfCase.rotation.y = .25; scene.add(shelfCase);
mesh(new RoundedBoxGeometry(.42, .3, .13, 3, .03), toon('#8a3b2a'), [0, 0, 0], shelfCase);
box(.43, .025, .135, toon('#5a2418'), [0, .03, 0], shelfCase);
mesh(new THREE.TorusGeometry(.045, .012, 6, 14, Math.PI), toon('#2a2a2a'), [0, .15, 0], shelfCase);
box(.07, .09, .005, toon('#ffffff'), [.12, .02, .07], shelfCase); // Kofferanhänger
// Brötchen, das Biggi dir auf die Theke legt
const myRoll = mesh(new THREE.SphereGeometry(.07, 14, 10), roll, [0, 1.06, .42]); myRoll.scale.set(1.15, .7, .95);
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
  P.legs = [];
  for (const s of [-1, 1]) { const l = limb(.08, .74, pants); l.position.set(s * .1, .9, 0); P.g.add(l); box(.13, .08, .24, toon(o.shoe), [0, -.92, .05], l); P.legs.push(l); }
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

// Koffer in Kurts linker Hand (nur am Ende)
const kase = new THREE.Group(); kurt.arms[0].hand.add(kase); kase.position.set(0, -.2, 0); kase.rotation.x = 1.75; // hängt nach unten, wenn der Unterarm waagrecht ist
mesh(new RoundedBoxGeometry(.42, .3, .13, 3, .03), toon('#8a3b2a'), [0, -.06, 0], kase);
box(.43, .025, .135, toon('#5a2418'), [0, -.03, 0], kase);
mesh(new THREE.TorusGeometry(.045, .012, 6, 14, Math.PI), toon('#2a2a2a'), [0, .09, 0], kase);
for (const sx of [-1, 1]) box(.03, .03, .14, toon('#d9b23c'), [sx * .14, .07, 0], kase);
// Konfetti-Schnipsel werden im Overlay gezeichnet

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

// Drück-Hand (neuer Anfang): flache Hand drückt die Glastür auf
const pushG = new THREE.Group(); camera.add(pushG);
mesh(new THREE.SphereGeometry(.05, 14, 10), pskin, [0, 0, 0], pushG).scale.set(1.05, 1.15, .42);
for (let i = 0; i < 4; i++) { const f = mesh(new THREE.CapsuleGeometry(.012, .05, 4, 8), pskin, [-.034 + i * .023, .075 + (i === 1 || i === 2 ? .008 : 0), 0], pushG); f.rotation.z = (i - 1.5) * .06; }
const pth = mesh(new THREE.CapsuleGeometry(.014, .04, 4, 8), pskin, [-.062, .01, .01], pushG); pth.rotation.z = .9;
const psl = mesh(new THREE.CapsuleGeometry(.05, .34, 6, 12), toon('#3C6E9E'), [.08, -.2, .12], pushG); psl.rotation.set(.7, 0, -.4);

// ---------- Drehbuch (Zeiten in s, aus den echten Takes: assets/voice_takes/story_baeckerei1) ----------
const LINES = [[0.35, 1.649, "biggi", [["Darf's", 0.35, 0.702], ["noch", 0.702, 0.937], ["was", 0.937, 1.113], ["sein?", 1.113, 1.348]]], [1.774, 3.335, "kurt", [["Ja.", 1.774, 2.149], ["Für", 2.503, 2.718], ["dich:", 2.718, 3.006]]], [3.335, 4.455, "kurt", [["die", 3.335, 3.547], ["Bäckerei.", 3.547, 4.11]]], [4.455, 5.588, "kurt", [["Geschenkt!", 4.455, 5.135]]], [6.353, 7.707, "ich", [["Moment", 6.353, 6.775], ["…", 6.966, 7.202], ["was?!", 7.202, 7.555]]], [7.707, 9.609, "ich", [["Für", 7.707, 8.005], ["ein", 8.005, 8.302], ["Brötchen?!", 8.302, 9.096]]], [9.6, 12.403, "kurt", [["Jeden", 9.6, 10.074], ["Morgen", 10.074, 10.643], ["sagst", 10.643, 11.116], ["nur", 11.116, 11.401], ["du", 11.401, 11.59], ["Danke.", 11.59, 12.064]]], [12.403, 14.426, "kurt", [["Hauptsache", 12.403, 13.329], ["knusprig!", 13.329, 14.07]]], [14.45, 16.1, "biggi", [["Zwanzig", 14.45, 15.247], ["Jahre!", 15.247, 15.816]]], [16.1, 17.996, "biggi", [["Mir", 16.1, 16.288], ["hast", 16.288, 16.538], ["du", 16.538, 16.663], ["sie", 16.663, 16.85], ["versprochen!", 16.85, 17.538]]], [18.05, 20.159, "kurt", [["Hauptsache", 18.05, 19.039], ["knusprig.", 19.039, 19.83]]], [20.25, 21.73, "biggi", [["Darf's", 20.25, 20.685], ["noch", 20.685, 20.976], ["was", 20.976, 21.193], ["sein?", 21.193, 21.484]]], [21.73, 23.796, "biggi", [["Mein", 21.73, 21.991], ["Lebenstraum", 21.991, 22.708], ["vielleicht?", 22.708, 23.36]]], [23.85, 26.087, "kurt", [["Ab", 23.85, 24.06], ["drei", 24.06, 24.48], ["Uhr", 24.48, 24.795], ["backst", 24.795, 25.426], ["du.", 25.426, 25.636]]], [26.087, 27.971, "kurt", [["Hauptsache", 26.087, 26.787], ["…", 27.162, 27.333], ["weg!", 27.333, 27.59]]], [28.3, 29.748, "biggi", [["Darf", 28.3, 28.539], ["ICH", 28.539, 28.718], ["noch", 28.718, 28.957], ["was", 28.957, 29.137], ["sein?", 29.137, 29.376]]], [29.748, 31.219, "biggi", [["Ab", 29.748, 29.883], ["in", 29.883, 30.018], ["die", 30.018, 30.221], ["Kommentare!", 30.221, 30.898]]]];
const DUR = 32.4, GESCHENKT = 4.455, POLL = 28.2; // Zeiten der Hauptszene (ab Ende des Anfangs)
// Neuer Anfang (0 … OFF): du kommst rein, bestellst, zahlst. Danach läuft die Hauptszene mit t - OFF.
const OFF = 4.75, TOTAL = OFF + DUR;
const INTRO_LINES = [[0.334, 1.218, "ich", [["Morgen,", 0.334, 0.6], ["Biggi!", 0.636, 1.018]]], [1.218, 2.5, "ich", [["Ein", 1.218, 1.291], ["Brötchen,", 1.364, 1.827], ["wie", 2.018, 2.091], ["immer.", 2.236, 2.42]]],
  [2.5, 4.45, "biggi", [["Fünfundvierzig", 2.5, 3.093], ["Cent,", 3.241, 3.759], ["Schätzchen.", 3.833, 4.407]]], [4.45, OFF + .3, "ich", [["Danke!", 4.45, 5.05]]]];
const SHOTS = [ // Kamera-Pos von→bis, Blickziel, fov; crash = schneller Ruck nach vorn
  { t0: 0, t1: 5.6, a: [0.05, 1.64, 2.45], b: [0.05, 1.62, 2.2], look: [0.0, 1.36, -0.6], fov: 60, coins: true },
  { t0: 5.6, t1: 9.55, a: [0.32, 1.62, 1.6], b: [0.34, 1.62, 1.45], look: [0.42, 1.55, -0.6], fov: 54, bon: true, crash: true },
  { t0: 9.55, t1: 14.4, a: [0.36, 1.42, 1.2], b: [0.38, 1.45, 0.98], look: [0.42, 1.64, -0.55], fov: 50 },
  { t0: 14.4, t1: 18.0, a: [-0.45, 1.6, 1.45], b: [-0.5, 1.6, 1.25], look: [-0.62, 1.55, -0.6], fov: 52, crash: true },
  { t0: 18.0, t1: 20.2, a: [0.36, 1.6, 1.22], b: [0.36, 1.6, 1.22], look: [0.42, 1.6, -0.55], fov: 50 },
  { t0: 20.2, t1: 23.8, a: [-0.55, 1.63, 1.05], b: [-0.57, 1.63, 0.93], look: [-0.62, 1.63, -0.55], fov: 48, crash: true },
  { t0: 23.8, t1: POLL, a: [0.45, 1.6, 1.2], b: [1.05, 1.8, 2.6], look: [0.42, 1.58, -0.55], lookB: [1.75, 1.15, -1.8], fov: 58 },
  { t0: POLL, t1: DUR, a: [-0.1, 1.62, 1.75], b: [-0.12, 1.62, 1.6], look: [-0.25, 1.45, -0.6], fov: 56 },
];
const talking = (who, t, L0 = LINES) => L0.some(L => L[2] === who && L[3].some(w => t >= w[1] - .03 && t < w[2]));
const shakeAt = (t, t0, d, a) => (t >= t0 && t < t0 + d ? (1 - seg(t, t0, t0 + d)) * a : 0);
// Kurts Abgang: Wegpunkte [t, x, z]
const WALK = [[26.15, 0.42, -0.55], [26.9, 1.75, -0.75], [27.45, 2.15, -1.6], [27.75, 2.15, -2.1], [28.15, 2.15, -3.0]];
function walkPos(t) {
  if (t <= WALK[0][0]) return [WALK[0][1], WALK[0][2], 0];
  for (let i = 1; i < WALK.length; i++) if (t <= WALK[i][0]) {
    const [a, b] = [WALK[i - 1], WALK[i]], k = seg(t, a[0], b[0]);
    return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), Math.atan2(b[1] - a[1], b[2] - a[2])];
  }
  const z = WALK[WALK.length - 1]; return [z[1], z[2], Math.PI];
}

function renderMain(t) {
  const S = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1], shot = SHOTS.indexOf(S);
  const k = S.lookB ? eio(seg(t, S.t0 + 1.4, S.t0 + 3.4)) * .92 + seg(t, S.t0, S.t1) * .08 : eio(seg(t, S.t0, S.t1)), crash = S.crash ? eo(seg(t, S.t0, S.t0 + .22)) : 1;
  const p = S.a.map((v, i) => lerp(v, S.b[i], k));
  p[2] += (1 - crash) * .6;
  const sh = shakeAt(t, GESCHENKT, .45, .014) + shakeAt(t, 14.4, .4, .016) + shakeAt(t, 20.2, .3, .008);
  camera.position.set(p[0] + Math.sin(t * 61) * sh, p[1] + Math.sin(t * 1.3) * .004 + Math.cos(t * 53) * sh, p[2]);
  camera.fov = S.fov; camera.updateProjectionMatrix(); camera.lookAt(...(S.lookB ? S.look.map((v, i) => lerp(v, S.lookB[i], eio(seg(t, S.t0 + 1.4, S.t0 + 3.4)))) : S.look));
  const breathe = s => 1 + Math.sin(t * 2.2 + s) * .006;
  const pk = a => eo(seg(t, a, a + .12));
  // ---- Biggi
  biggi.g.visible = [0, 3, 5, 6, 7].includes(shot);
  biggi.g.position.set(shot === 0 || shot === 6 ? -0.6 : shot === 7 ? -0.25 : -0.62, 0, -0.55);
  biggi.g.rotation.y = shot === 0 || shot === 6 ? .25 : .05;
  biggi.body.scale.y = breathe(0);
  if (t < 14.4) setPose(biggi, 'hips', 'offer'); // Pose schließt an den Anfang an
  else if (t < 20.2) setPose(biggi, 'down', 'point', pk(14.4), ['hips', 'offer']);
  else if (t < 23.8) setPose(biggi, 'hips', 'offer', pk(20.2), ['down', 'point']);
  else if (t < POLL) setPose(biggi, 'hips', 'hips', pk(23.8), ['hips', 'offer']);
  else setPose(biggi, 'down', 'point', pk(POLL + .1), ['hips', 'hips']);
  const bEx = t < GESCHENKT ? 'happy' : t < 14.4 ? 'shocked' : t < 20.2 ? 'angry' : t < 27.4 ? 'sly' : t < POLL ? 'shocked' : 'sly';
  biggi.head.rotation.set(t >= 14.4 && t < 20.2 ? .06 : 0, shot === 6 && t > 26.2 ? .45 : Math.sin(t * .9) * .05, talking('biggi', t) ? Math.sin(t * 6) * .03 : 0);
  setFace(biggi, bEx, talking('biggi', t), t);
  // ---- Kurt
  kurt.g.visible = [0, 1, 2, 4, 6].includes(shot);
  const wp = walkPos(t), walking = shot === 6 && t > WALK[0][0];
  if (walking) { kurt.g.position.set(wp[0], 0, wp[1]); kurt.g.rotation.y = wp[2]; }
  else { kurt.g.position.set(shot === 0 ? 0.62 : shot === 6 ? 0.42 : 0.42, 0, -0.55); kurt.g.rotation.y = shot === 0 ? -.25 : shot === 6 ? -.35 : -.08; }
  kurt.g.visible = kurt.g.visible && !(walking && wp[1] < -2.55);
  const stride = walking && t < WALK[WALK.length - 1][0] ? Math.sin((t - WALK[0][0]) * 13) : 0;
  kurt.legs.forEach((l, i) => l.rotation.x = (i ? 1 : -1) * stride * .45);
  kurt.g.position.y = walking ? Math.abs(stride) * .025 : 0;
  kurt.body.scale.y = breathe(1.3);
  if (t < 1.65) setPose(kurt, 'down', 'up');
  else if (t < GESCHENKT) setPose(kurt, 'down', 'offer', pk(1.65), ['down', 'up']);
  else if (t < 9.6) setPose(kurt, 'up', 'up', pk(GESCHENKT), ['down', 'offer']);
  else if (t < 12.4) setPose(kurt, 'down', 'offer', pk(9.6), ['up', 'up']);
  else if (t < 18.0) setPose(kurt, 'down', 'flex', pk(12.4), ['down', 'offer']);
  else if (t < 23.8) setPose(kurt, 'down', 'up', pk(18.0), ['down', 'flex']);
  else if (walking) { setPose(kurt, 'hold', 'down'); kurt.arms[1].sh.rotation.x = -stride * .4; }
  else setPose(kurt, 'hold', 'down', pk(23.8), ['down', 'up']);
  kase.visible = t >= 23.8; keys.visible = t < 23.8; shelfCase.visible = t < 23.8; pushG.visible = false; fdoor.rotation.y = 0;
  const kEx = t < 9.6 ? 'happy' : t < 18 ? 'sly' : t < 23.8 ? 'happy' : 'sly';
  kurt.head.rotation.set(t >= 23.8 && t < 26.1 ? .12 : 0, Math.sin(t * .8 + 1) * .05, talking('kurt', t) ? Math.sin(t * 5) * .03 : 0);
  kurt.body.rotation.x = t >= 23.8 && t < 26.1 ? .12 : 0; // beugt sich zum Flüstern vor
  setFace(kurt, kEx, talking('kurt', t), t + 1.1);
  // ---- Tür
  door.rotation.y = 1.25 * eo(seg(t, 27.25, 27.6)) * (1 - eio(seg(t, 28.0, 28.4)));
  // ---- POV-Hände
  pov.visible = shot <= 1; bonG.visible = !!S.bon; coinG.visible = !!S.coins;
  coinG.position.set(.07, .045 + Math.sin(t * 1.9) * .003 - (t > 1.65 ? eo(seg(t, 1.65, 2.05)) * .02 : 0), -.05); coinG.rotation.set(.95, -.25, .08);
  const up = shot === 0 ? 1 : eo(seg(t, S.t0 + .05, S.t0 + .4)); // Einstellung 0 schließt an den Anfang an: Hand ist schon oben
  const jolt = shot === 1 ? shakeAt(t, 5.6, .3, .02) : 0;
  pov.scale.setScalar(.82); pov.position.set(-.04 + jolt * Math.sin(t * 70), -.185 - (1 - up) * .2 + Math.sin(t * 2.1) * .003, -.42); pov.rotation.set(-.32, .12, .06 + Math.sin(t * 1.7) * .01);
  const blurred = t >= POLL || Q.get('poll') === '1';
  renderer.domElement.style.filter = blurred ? 'blur(10px) brightness(.5)' : 'none';
  renderer.domElement.style.transform = blurred ? 'scale(1.03)' : 'none'; // keine dunklen Ränder vom Weichzeichner
  effect.render(scene, camera);
  drawOverlay(t + OFF);
}

// ---------- Neuer Anfang: draußen → Tür auf → rein → bestellen → zahlen ----------
function renderIntro(t) {
  // Kamera: von draußen ran (0 … 1.0), Tür aufdrücken, rein und zur Theke laufen (1.05 … 2.65), dann wie Einstellung 0
  const END = SHOTS[0].a, LOOK = SHOTS[0].look;
  const zA = lerp(6.4, 4.05, eio(seg(t, 0, 1.0))), zB = lerp(4.05, END[2], eio(seg(t, 1.05, 2.65)));
  const z = t < 1.05 ? zA : zB, walk = seg(t, .05, 2.65) * (1 - seg(t, 2.4, 2.65));
  const ph = t * 11.5, bob = Math.abs(Math.sin(ph)) * .022 * walk, sway = Math.sin(ph) * .01 * walk;
  const push = shakeAt(t, .78, .25, .006);
  camera.position.set(END[0] + sway + Math.sin(t * 61) * push, END[1] - .015 * walk + bob + Math.sin(t * 1.3) * .004, z);
  camera.fov = SHOTS[0].fov; camera.updateProjectionMatrix();
  camera.lookAt(LOOK[0] + sway * 2, lerp(1.5, LOOK[1], eio(seg(t, .4, 2.8))), LOOK[2]);
  // Tür + Glöckchen
  const dOpen = eo(seg(t, .72, 1.15)); fdoor.rotation.y = 1.5 * dOpen;
  fBell.rotation.z = Math.sin((t - .8) * 22) * .5 * Math.exp(-Math.max(0, t - .8) * 2.2) * (t > .8 ? 1 : 0);
  door.rotation.y = 0;
  // Drück-Hand: kommt hoch, drückt die Tür (0.5 … 1.25), verschwindet beim Reingehen
  const hu = eo(seg(t, .45, .78)) * (1 - eio(seg(t, 1.05, 1.35)));
  pushG.visible = hu > .01; pushG.scale.setScalar(.62); pushG.position.set(.075, -.075 - (1 - hu) * .22, -.42 + eo(seg(t, .72, .95)) * -.05); pushG.rotation.set(.08, -.1, .05);
  // Münzhand ab „Fünfundvierzig Cent“, bei „Danke!“ ein Stück nach vorn (zahlen)
  const cu = eo(seg(t, 2.75, 3.15)), give = eo(seg(t, 4.35, 4.6)) * (1 - eo(seg(t, 4.6, OFF)) * .6);
  pov.visible = cu > .01; bonG.visible = false; coinG.visible = true;
  coinG.position.set(.07, .045 + Math.sin(t * 1.9) * .003 + give * .01, -.05 - give * .03); coinG.rotation.set(.95, -.25, .08);
  pov.scale.setScalar(.82); pov.position.set(-.04, -.185 - (1 - cu) * .2 + Math.sin(t * 2.1) * .003, -.42); pov.rotation.set(-.32, .12, .06 + Math.sin(t * 1.7) * .01);
  // Brötchen: Biggi legt es auf die Theke (2.55 … 3.0)
  const rk = eio(seg(t, 2.55, 3.0)); myRoll.visible = t > 2.5;
  myRoll.position.set(lerp(-0.42, 0, rk), lerp(1.3, 1.06, rk) + Math.sin(rk * Math.PI) * .12, lerp(-0.25, .42, rk));
  // Figuren wie in Einstellung 0
  const breathe = s => 1 + Math.sin(t * 2.2 + s) * .006, pk = a => eo(seg(t, a, a + .15));
  biggi.g.visible = true; biggi.g.position.set(-0.6, 0, -0.55); biggi.g.rotation.y = .25; biggi.body.scale.y = breathe(0);
  if (t < 0.5) setPose(biggi, 'down', 'down');
  else if (t < 2.45) setPose(biggi, 'down', 'up', pk(.5), ['down', 'down']);                // winkt dir zu
  else if (t < 3.1) setPose(biggi, 'down', 'offer', pk(2.45), ['down', 'up']);              // legt das Brötchen hin
  else setPose(biggi, 'hips', 'offer', pk(3.1), ['down', 'offer']);
  biggi.arms[1].el.rotation.x += t > .5 && t < 2.45 ? Math.sin(t * 9) * .25 : 0;
  biggi.head.rotation.set(0, Math.sin(t * .9) * .05, talking('biggi', t, INTRO_LINES) ? Math.sin(t * 6) * .03 : 0);
  setFace(biggi, 'happy', talking('biggi', t, INTRO_LINES), t);
  kurt.g.visible = true; kurt.g.position.set(0.62, 0, -0.55); kurt.g.rotation.y = -.25; kurt.body.scale.y = breathe(1.3);
  kurt.legs.forEach(l => l.rotation.x = 0); kurt.g.position.y = 0; kurt.body.rotation.x = 0;
  if (t < 4.35) { setPose(kurt, 'flex', 'flex'); for (const A of kurt.arms) A.el.rotation.x += Math.sin(t * 7 + A.s) * .18; } // knetet grinsend im Hintergrund
  else setPose(kurt, 'down', 'up', pk(4.35), ['flex', 'flex']); // holt die Schlüssel raus (Anschluss an die Hauptszene)
  kurt.head.rotation.set(0, Math.sin(t * .8 + 1) * .05 - .15, 0);
  setFace(kurt, 'sly', false, t + 1.1);
  kase.visible = false; keys.visible = t >= 4.35; shelfCase.visible = true;
  renderer.domElement.style.filter = 'none'; renderer.domElement.style.transform = 'none';
  effect.render(scene, camera);
  drawOverlay(t);
}
function render(t) { if (t < OFF) renderIntro(t); else renderMain(t - OFF); }

// ---------- Overlay: Titelkarte, Untertitel, Umfrage ----------
const ov = document.getElementById('ov').getContext('2d');
function outlined(txt, x, y, size, fill, font = 'InterB', lw = 12) {
  ov.font = `${size}px ${font}`; ov.lineJoin = 'round'; ov.lineWidth = lw; ov.strokeStyle = '#111'; ov.strokeText(txt, x, y); ov.fillStyle = fill; ov.fillText(txt, x, y);
}
function titleCard(t) { // globale Zeit: bleibt bis kurz vor „Geschenkt!“
  const tEnd = OFF + GESCHENKT; const a = eo(seg(t, 0, .3)) * (1 - seg(t, tEnd - .3, tEnd)); if (a <= 0) return;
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
function subtitle(t, L0 = LINES) {
  const L = L0.find(l => t >= l[0] && t < l[1]); if (!L) return;
  const c = CH[L[2]], pop = 1 + (1 - eo(seg(t, L[0], L[0] + .12))) * .25;
  ov.save(); ov.translate(540, 1250); ov.scale(pop, pop); ov.letterSpacing = '1px';
  // Sprecher-Name klein darüber, damit klar ist, wer redet
  ov.textAlign = 'center'; outlined(c.name.toUpperCase(), 0, -78, 34, c.color, 'InterB', 8);
  // Wörter einzeln: gesprochene in Sprecherfarbe, aktives Wort etwas größer
  ov.font = '58px InterB'; const sp = ov.measureText(' ').width + 16;
  const ws = L[3].map(w => ({ w, wd: (ov.font = '58px InterB', ov.measureText(w[0]).width) }));
  const tot = ws.reduce((a, b) => a + b.wd, 0) + sp * (ws.length - 1);
  const fit = Math.min(1, 900 / tot); ov.scale(fit, fit); // nie breiter als 900 px (Sicherheitszone)
  let x = -tot / 2; ov.textAlign = 'left';
  for (const { w, wd } of ws) {
    const act = t >= w[1] && t < w[2] + .05, said = t >= w[1];
    ov.save(); ov.translate(x + wd / 2, 0); if (act) ov.scale(1.08, 1.08);
    ov.textAlign = 'center'; outlined(w[0], 0, 0, 58, said ? c.color : '#ffffff', 'InterB', 11); ov.restore();
    x += wd + sp;
  }
  ov.restore();
}
// Handlungs-Zeile: was gerade passiert (Lektion: jeder Beat braucht Text im Bild)
const ACTIONS = [[4.455, 5.6, 'Kurt schenkt dir die Schlüssel'], [5.6, 9.5, 'Auf dem Bon: Wert 400.000 €'], [14.4, 16.0, 'Biggi arbeitet hier seit 20 Jahren'], [26.1, POLL, 'Kurt geht – mit Koffer. Für immer.']];
function actionLine(t) {
  const A = ACTIONS.find(a => t >= a[0] && t < a[1]); if (!A) return;
  const a = eo(seg(t, A[0], A[0] + .2)) * (1 - seg(t, A[1] - .15, A[1]));
  ov.save(); ov.globalAlpha = a; ov.font = '38px InterBold'; ov.textAlign = 'center';
  const w = ov.measureText(A[2]).width + 56;
  ov.fillStyle = 'rgba(20,20,24,.82)'; ov.beginPath(); ov.roundRect(540 - w / 2, 1340, w, 64, 32); ov.fill();
  ov.fillStyle = '#ffe9a8'; ov.fillText(A[2], 540, 1385); ov.restore();
}
// Konfetti bei „Geschenkt!“ (deterministisch aus hash)
function confetti(t) {
  const d = t - GESCHENKT; if (d < 0 || d > 1.6) return;
  const cols = ['#ff4a6e', '#ffd12e', '#4ac6ff', '#7be36a', '#ffffff', '#c78bff'];
  for (let i = 0; i < 160; i++) {
    const side = i % 2 ? 1 : -1, vx = side * (-(250 + hash(i) * 700)), vy = -(1300 + hash(i + 7) * 1100);
    const x = (side > 0 ? 1080 : 0) + vx * d, y = 1650 + vy * d + 1500 * d * d;
    const r = d * (4 + hash(i + 3) * 10) + i;
    ov.save(); ov.translate(x, y); ov.rotate(r); ov.scale(1, Math.cos(r * 1.7));
    ov.fillStyle = cols[i % cols.length]; ov.globalAlpha = 1 - seg(d, 1.2, 1.6); ov.fillRect(-16, -9, 32, 18); ov.restore();
  }
}
// Umfrage genau wie Kasse Teil 1 (fcm/story/render.py poll): Bild dahinter weich + dunkel,
// „WAS WÜRDEST DU TUN?“ federt rein, A (blau) von links, B (rot) von rechts, „ODER“ gelb, CTA pulsiert.
const backE = x => { x = clamp(x, 0, 1); const c = 1.70158; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
function shadowText(txt, x, y, size, fill, lw) {
  ov.save(); ov.font = `${size}px InterB`; ov.textAlign = 'center'; ov.textBaseline = 'middle'; ov.lineJoin = 'round';
  ov.filter = 'blur(3px)'; ov.fillStyle = ov.strokeStyle = 'rgba(0,0,0,.6)'; ov.lineWidth = lw * 2; ov.strokeText(txt, x + 4, y + 6); ov.fillText(txt, x + 4, y + 6);
  ov.filter = 'none'; ov.lineWidth = lw * 2; ov.strokeStyle = '#100e14'; ov.strokeText(txt, x, y); ov.fillStyle = fill; ov.fillText(txt, x, y);
  ov.restore();
}
const POLL_A = 'BÄCKEREI BEHALTEN', POLL_B = 'BIGGI GEBEN';
function poll(t) {
  const lt = t - POLL;
  const k = .6 + .4 * backE(lt / .3);
  ov.font = '104px InterB'; const qf = Math.min(1, (W - 60) / (ov.measureText('WAS WÜRDEST DU TUN?').width + 22)) * k;
  ov.save(); ov.translate(540, H * .27); ov.scale(qf, qf); shadowText('WAS WÜRDEST DU TUN?', 0, 0, 104, '#ffffff', 11); ov.restore();
  [['A', '#2e6ce6', .42, POLL_A], ['B', '#de3434', .58, POLL_B]].forEach(([key, col, y, txt], i) => {
    if (lt < .35 + i * .25) return;
    const u = backE((lt - .35 - i * .25) / .35), bw = 930, bh = 165;
    const x = 540 - bw / 2 + (1 - u) * (i ? W : -W), yy = H * y - bh / 2;
    ov.save(); ov.translate(x, yy);
    ov.fillStyle = 'rgba(10,10,14,.47)'; ov.beginPath(); ov.roundRect(6, 18, bw, bh, 44); ov.fill();
    ov.fillStyle = col; ov.strokeStyle = '#100e14'; ov.lineWidth = 7; ov.beginPath(); ov.roundRect(0, 0, bw, bh, 44); ov.fill(); ov.stroke();
    ov.fillStyle = '#fff'; ov.lineWidth = 6; ov.beginPath(); ov.arc(85, bh / 2, 58, 0, 7); ov.fill(); ov.stroke();
    ov.fillStyle = col; ov.font = '74px InterB'; ov.textAlign = 'center'; ov.textBaseline = 'middle'; ov.fillText(key, 85, bh / 2 + 3);
    let fs = 70; ov.font = `${fs}px InterB`; while (ov.measureText(txt).width > bw - 220 && fs > 40) { fs -= 4; ov.font = `${fs}px InterB`; }
    ov.lineWidth = 6; ov.lineJoin = 'round'; ov.strokeText(txt, 175 + (bw - 175) / 2, bh / 2 + 3); ov.fillStyle = '#fff'; ov.fillText(txt, 175 + (bw - 175) / 2, bh / 2 + 3);
    ov.restore();
  });
  if (lt > .75) shadowText('ODER', 540, H * .5, 76, '#ffd43b', 9);
  if (lt > 1.2) { const pz = 1 + .04 * Math.sin(lt * 6); ov.save(); ov.translate(540, H * .69); ov.scale(pz, pz); shadowText('Schreib es in die Kommentare', 0, 0, 58, '#ffffff', 7); ov.restore(); }
}
function introPill(tg) { // „7:00 UHR · WIE JEDEN MORGEN“ unter der Titelkarte
  const a = eo(seg(tg, .35, .65)) * (1 - seg(tg, OFF - .25, OFF)); if (a <= 0) return;
  ov.save(); ov.globalAlpha = a; ov.font = '38px InterB'; ov.textAlign = 'center'; ov.letterSpacing = '3px';
  const txt = '7:00 UHR · WIE JEDEN MORGEN', w = ov.measureText(txt).width + 64;
  ov.fillStyle = 'rgba(20,20,24,.82)'; ov.beginPath(); ov.roundRect(540 - w / 2, 500, w, 70, 35); ov.fill();
  ov.fillStyle = '#ffe9a8'; ov.fillText(txt, 540, 548); ov.restore();
}
function drawOverlay(tg) { // tg = globale Zeit; Hauptszene läuft in t = tg - OFF
  const t = tg - OFF;
  ov.clearRect(0, 0, W, H);
  if (Q.get('clean') === '1') return; // für das Cover
  if (t >= 0) confetti(t);
  if (t >= POLL || Q.get('poll') === '1') { poll(Math.max(t, Q.get('poll') === '1' ? POLL + 2 : t)); return; }
  titleCard(tg);
  if (t < 0) { introPill(tg); subtitle(tg, INTRO_LINES); } else { actionLine(t); subtitle(t); }
}

const T0 = +(Q.get('t0') || 0), T1 = +(Q.get('t1') || TOTAL);
window.DUR = T1 - T0; window.render = t => render(t + T0); window.dbg = { camera, scene, kurt, biggi };
render(T0);
window.READY = true;
