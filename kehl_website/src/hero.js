// Der Bar-Container: klappt auf, Kamera fährt an die Theke, Spritz wird eingeschenkt, zwei Gläser stoßen an.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeStage, loopWhileVisible, paint, glass, lathe, logoShape, clamp, seg, smooth, lerp, outBack, calm, DISPLAY, SCRIPT } from './kit.js';

const W = 6, H = 2.6, D = 2.4, FRONT = D / 2;
const OPEN = { x0: -2.15, x1: 2.15, y0: 1.12, y1: 2.4 };

const steel = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.52, metalness: 0.35, side: THREE.DoubleSide });
const frame = new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.5, metalness: 0.4 });
const black = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.55 });
const white = new THREE.MeshStandardMaterial({ color: 0xd9d3c8, roughness: 0.6 });
const gold = new THREE.MeshStandardMaterial({ color: 0xd8a84a, roughness: 0.28, metalness: 0.9 });
const wood = new THREE.MeshStandardMaterial({ roughness: 0.55 });

function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}

// Trapezblech wie am echten Container
function corrugated(w, h, mat = steel, pitch = 0.27, depth = 0.055) {
  const n = Math.max(1, Math.round(w / pitch)), s = w / n, line = [];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + i * s;
    line.push([x, 0], [x + s * 0.3, 0], [x + s * 0.45, -depth], [x + s * 0.85, -depth]);
  }
  line.push([w / 2, 0]);
  const v = [], uv = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    v.push(a[0], 0, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], 0, a[1], b[0], h, b[1], a[0], h, a[1]);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

const smoothed = (pts, from, n) => {                // Kelch als weiche Kurve statt Knicke
  const c = new THREE.CatmullRomCurve3(pts.slice(from).map(p => new THREE.Vector3(p[0], p[1], 0)));
  return [...pts.slice(0, from), ...c.getPoints(n).map(v => [v.x, v.y])];
};
const GLASS = smoothed([[0, 0], [0.036, 0.001], [0.038, 0.004], [0.012, 0.008], [0.0045, 0.018], [0.004, 0.085], [0.012, 0.096], [0.034, 0.113], [0.047, 0.138], [0.05, 0.16], [0.047, 0.19], [0.0415, 0.226]], 5, 26);
const bowlR = y => {                              // Innenradius des Kelchs auf Höhe y
  for (let i = 5; i < GLASS.length - 1; i++) {
    const [a, b] = [GLASS[i], GLASS[i + 1]];
    if (y <= b[1]) return Math.max(0.002, lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))) - 0.0022);
  }
  return 0.039;
};
const BOTTLE = [[0, 0], [0.036, 0], [0.038, 0.006], [0.038, 0.17], [0.034, 0.195], [0.016, 0.225], [0.0125, 0.24], [0.0125, 0.295], [0.0145, 0.297], [0.0145, 0.31], [0, 0.31]];

function makeSpritz() {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(lathe(GLASS, 56), glass({ opacity: 0.09 }));
  cup.renderOrder = 5;
  const tint = paint(4, 128, (c, w, h) => {
    const k = c.createLinearGradient(0, h, 0, 0);
    k.addColorStop(0, '#d32405'); k.addColorStop(0.4, '#ff4d08'); k.addColorStop(1, '#ff9a1c');
    c.fillStyle = k; c.fillRect(0, 0, w, h);
  });
  const liquid = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({
    map: tint, emissive: 0xffffff, emissiveMap: tint, emissiveIntensity: 0.3, roughness: 0.08, transparent: true, opacity: 0.8, side: THREE.DoubleSide,
  }));
  liquid.renderOrder = 3;
  const ice = [];
  const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xfff3e2, roughness: 0.12, transparent: true, opacity: 0.5, envMapIntensity: 1.6 });
  [[-0.016, 0.137, 0.01, 0.3], [0.017, 0.146, -0.006, 1.1], [-0.008, 0.168, -0.012, 2.0], [0.012, 0.183, 0.012, 0.7]].forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(0.027, 0.027, 0.027, 3, 0.005), iceMat);
    m.userData = { y, r }; m.position.set(x, y, z); m.rotation.set(r, r * 1.7, r * 0.6); m.renderOrder = 4;
    ice.push(m); g.add(m);
  });
  const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.005, 40), [
    new THREE.MeshStandardMaterial({ color: 0xf58a12, roughness: 0.6 }), ...[0, 1].map(() => new THREE.MeshStandardMaterial({ map: orangeSlice(), roughness: 0.5 })),
  ]);
  slice.rotation.set(Math.PI / 2, 0, 0.3); slice.position.set(0.043, 0.212, 0); slice.castShadow = true;
  g.add(cup, liquid, slice);
  let level = -1;
  const setLevel = t => {
    if (Math.abs(t - level) < 0.002) return;
    level = t;
    liquid.visible = t > 0.01;
    if (!liquid.visible) return;
    const y0 = 0.0975, y1 = lerp(y0, 0.2, t), pts = [[0.0001, y0]];
    for (let i = 0; i <= 20; i++) { const y = lerp(y0, y1, i / 20); pts.push([bowlR(y), y]); }
    pts.push([0.0001, y1]);
    liquid.geometry.dispose();
    liquid.geometry = lathe(pts, 40);
  };
  const setIce = t => ice.forEach((m, i) => {
    const k = seg(t, i * 0.16, i * 0.16 + 0.5);
    m.visible = k > 0;
    m.position.y = m.userData.y + 0.3 * (1 - k) * (1 - k) + 0.012 * Math.sin(k * Math.PI);
    m.rotation.x = m.userData.r + (1 - k) * 3;
  });
  const setSlice = t => { slice.visible = t > 0; slice.position.y = 0.212 + 0.16 * (1 - outBack(t)); slice.rotation.z = 0.3 + (1 - t) * 2; };
  g.traverse(o => { if (o === cup || o === liquid) o.castShadow = true; });
  return { g, setLevel, setIce, setSlice, top: () => (level <= 0 ? 0.1 : lerp(0.0975, 0.2, level)) };
}

function orangeSlice() {
  return paint(256, 256, c => {
    c.translate(128, 128);
    const disc = (r, f) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = f; c.fill(); };
    disc(128, '#f28a10'); disc(116, '#ffe9c2');
    for (let i = 0; i < 10; i++) {
      c.save(); c.rotate(i * Math.PI / 5); c.beginPath(); c.moveTo(0, -12);
      c.lineTo(28, -88); c.quadraticCurveTo(0, -122, -28, -88); c.closePath(); c.fillStyle = '#ff9d1f'; c.fill(); c.restore();
    }
  });
}

function script(text, w, h, size, color, glow) {
  return paint(w, h, c => {
    c.font = `400 ${size}px ${SCRIPT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (glow) { c.shadowColor = glow; for (const b of [60, 26, 12]) { c.shadowBlur = b; c.fillStyle = color; c.fillText(text, w / 2, h / 2); } }
    c.shadowBlur = 0; c.fillStyle = color; c.lineWidth = glow ? 3 : 2; c.strokeStyle = glow ? '#fff6cf' : color;
    c.fillText(text, w / 2, h / 2); c.strokeText(text, w / 2, h / 2);
  });
}

function buildContainer() {
  const root = new THREE.Group();
  wood.map = paint(1024, 128, (c, w, h) => {
    c.fillStyle = '#c8935c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(${i % 3 ? '110,66,30' : '240,200,150'},${0.08 + (i % 5) * 0.035})`; c.lineWidth = 1 + (i % 3);
      const y = (i * 37.7) % h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 9, w * 0.6, y - 9, w, y + 4); c.stroke();
    }
  });

  // Hülle
  const lowW = OPEN.x1 - OPEN.x0;
  const add = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
  add(corrugated(lowW, OPEN.y0 - 0.12), 0, 0.12, FRONT);
  const side = (W - lowW) / 2 - 0.1;
  add(corrugated(side, H - 0.24), OPEN.x0 - side / 2, 0.12, FRONT);
  add(corrugated(side, H - 0.24), OPEN.x1 + side / 2, 0.12, FRONT);
  add(corrugated(D, H - 0.24), -W / 2 + 0.03, 0.12, 0, -Math.PI / 2);
  add(corrugated(D, H - 0.24), W / 2 - 0.03, 0.12, 0, Math.PI / 2);
  add(corrugated(W, H - 0.24), 0, 0.12, -FRONT, Math.PI);
  for (const z of [FRONT, -FRONT]) { box(W, 0.14, 0.12, frame, 0, 0.07, z, root); box(W, 0.13, 0.12, frame, 0, H - 0.065, z, root); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    box(0.14, H, 0.14, frame, x * (W / 2 - 0.05), H / 2, z * (FRONT - 0.01), root);
    for (const y of [0.09, H - 0.09]) box(0.2, 0.18, 0.18, black, x * (W / 2 - 0.05), y, z * (FRONT - 0.01), root);
  }
  box(W - 0.1, 0.06, D - 0.05, frame, 0, H - 0.05, 0, root);
  box(W - 0.1, 0.06, D - 0.05, black, 0, 0.1, 0, root);
  for (const x of [OPEN.x0, OPEN.x1]) box(0.06, OPEN.y1 - OPEN.y0, 0.1, frame, x, (OPEN.y0 + OPEN.y1) / 2, FRONT, root);

  // Innenraum
  const back = -0.05;
  const inner = new THREE.MeshStandardMaterial({ color: 0x4b4252, roughness: 0.6, side: THREE.DoubleSide });
  const wall = add(corrugated(lowW + 0.2, H - 0.3, inner, 0.18, 0.03), 0, 0.15, back), fridges = [];
  for (const x of [-1, 1]) box(0.04, H - 0.3, 1.2, inner, x * (lowW / 2 + 0.06), H / 2, 0.55, root);
  box(lowW, 0.04, 0.42, white, 0, 1.0, 0.18, root);

  // Weißes Regal, zwei Kühlschränke
  const shelf = new THREE.Group(); root.add(shelf); shelf.position.set(0, 1.02, 0.12);
  box(1.72, 0.76, 0.02, white, 0, 0.38, -0.12, shelf);
  for (const y of [0, 0.38, 0.76]) box(1.76, 0.035, 0.26, white, 0, y, 0, shelf);
  for (let i = 0; i < 5; i++) box(0.035, 0.76, 0.26, white, -0.86 + i * 0.43, 0.38, 0, shelf);
  const cool = new THREE.MeshBasicMaterial({ color: 0xbfdcec });
  for (const x of [-1.42, 1.42]) {
    const fr = new THREE.Group(); root.add(fr); fridges.push(fr);
    box(0.74, 1.72, 0.3, black, x, 1.05, 0.12, fr);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.0), new THREE.MeshStandardMaterial({ color: 0x2b3338, emissive: 0x9db8c6, emissiveIntensity: 0.16, roughness: 0.4 }));
    p.position.set(x, 1.4, 0.275); fr.add(p);
    for (const y of [1.06, 1.38, 1.7]) box(0.62, 0.012, 0.09, cool, x, y, 0.32, fr);
    for (const s of [-1, 1]) box(0.03, 1.02, 0.12, black, x + s * 0.325, 1.4, 0.33, fr);
  }

  // Flaschen im Regal und in den Kühlschränken
  const spots = [];
  const tone = [0xff7a1c, 0xe8452a, 0x7cc7a8, 0xa33a40, 0xffa033, 0x2f3336];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) spots.push([-0.785 + c * 0.43 + i * 0.09, 1.04 + r * 0.38, 0.14 + (i % 2) * 0.05, tone[(c + r * 2 + (i > 1 ? 1 : 0)) % 6], 0.98]);
  for (const x of [-1.42, 1.42]) for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) spots.push([x - 0.25 + i * 0.1, 1.066 + r * 0.32, 0.33, r === 0 ? 0x3c5a34 : r === 1 ? 0x5b1d28 : 0xd9b45a, 0.9]);
  const bottles = new THREE.InstancedMesh(lathe(BOTTLE, 14), new THREE.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, envMapIntensity: 1.1 }), spots.length);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.05, 12), black, spots.length);
  const tags = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0388, 0.0388, 0.075, 14, 1, true, -1.3, 2.6), new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.8 }), spots.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color();
  spots.forEach(([x, y, z, k, s], i) => {
    Sc.setScalar(s);
    bottles.setMatrixAt(i, M.compose(P.set(x, y, z), Q, Sc)); bottles.setColorAt(i, col.setHex(k));
    caps.setMatrixAt(i, M.compose(P.set(x, y + 0.29 * s, z), Q, Sc));
    tags.setMatrixAt(i, M.compose(P.set(x, y + 0.095 * s, z), Q, Sc));
  });
  root.add(bottles, caps, tags);

  // Gläser kopfüber unter der Decke
  const n = 22, rows = 3;
  const hang = new THREE.InstancedMesh(lathe(GLASS, 16), glass({ opacity: 0.12 }), n * rows);
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  for (let r = 0; r < rows; r++) {
    box(lowW - 0.5, 0.012, 0.02, gold, 0, 2.345, 0.62 + r * 0.17, root);
    for (let i = 0; i < n; i++) hang.setMatrixAt(r * n + i, M.compose(P.set(-1.78 + i * 0.17, 2.345, 0.62 + r * 0.17), flip, Sc.setScalar(1.12)));
  }
  root.add(hang);

  // Neon
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.44), new THREE.MeshBasicMaterial({ map: script('Vino & Spritz Bar', 1024, 256, 124, '#ffe169', '#ffb400'), transparent: true, toneMapped: false, depthWrite: false }));
  neon.position.set(0, 2.03, 0.16); root.add(neon);

  // Menütafeln, Logo, Pampasgras
  const menu = paint(256, 340, (c, w, h) => {
    c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h); c.fillStyle = '#24272a'; c.textAlign = 'center';
    c.font = `800 38px ${DISPLAY}`; c.fillText('Vino & Spritz', w / 2, 56);
    for (let i = 0; i < 9; i++) { c.fillStyle = i % 4 ? '#a8a69f' : '#f26f21'; c.fillRect(34, 88 + i * 25, i % 4 ? 130 + (i * 31) % 46 : 84, 6); if (i % 4) c.fillRect(204, 88 + i * 25, 20, 6); }
  });
  for (const x of [-1, 1]) {
    box(0.5, 0.66, 0.05, black, x * 2.53, 1.62, FRONT + 0.03, root);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.6), new THREE.MeshStandardMaterial({ map: menu, roughness: 0.7 }));
    p.position.set(x * 2.53, 1.62, FRONT + 0.057); root.add(p);
  }
  const logo = logoShape();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 64), [black, new THREE.MeshStandardMaterial({
    roughness: 0.6, map: paint(512, 512, (c, w) => {
      c.fillStyle = '#2c3035'; c.fillRect(0, 0, w, w); c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.arc(256, 256, 236, 0, 7); c.stroke();
      c.fillStyle = '#fff'; c.save(); c.translate(98, 86); c.scale(0.68, 0.68); if (logo) c.fill(logo, 'evenodd'); c.restore();
      c.font = `700 46px ${DISPLAY}`; c.textAlign = 'center'; c.letterSpacing = '4px'; c.fillText('KEHL-EVENT.DE', 256, 370);
    }),
  }), black]);
  disc.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'XYZ'); disc.position.set(0, 0.62, FRONT + 0.03); disc.castShadow = true; root.add(disc);

  const reed = new THREE.MeshStandardMaterial({ color: 0xd9bd97, roughness: 1 });
  const plume = lathe([[0, 0], [0.012, 0.03], [0.026, 0.09], [0.022, 0.16], [0.008, 0.23], [0, 0.25]], 8);
  const vases = [];
  for (const x of [-1.88, 1.88]) {
    const v = new THREE.Group(); vases.push(v); v.position.set(x, OPEN.y0 + 0.05, FRONT + 0.1); root.add(v);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.062, 0.26, 20), gold); pot.position.y = 0.13; pot.castShadow = true; v.add(pot);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Group(), a = i * 2.4, t = 0.12 + (i % 3) * 0.13;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 4), reed), f = new THREE.Mesh(plume, reed);
      stem.position.y = 0.08; f.position.y = 0.13; f.castShadow = true; s.add(stem, f);
      s.position.y = 0.22; s.rotation.set(Math.cos(a) * t, 0, Math.sin(a) * t); v.add(s);
    }
  }

  // Bewegliche Teile
  const hatch = new THREE.Group(); hatch.position.set(0, OPEN.y1 + 0.02, FRONT + 0.04); root.add(hatch);
  const lid = corrugated(lowW + 0.08, 1.3); lid.position.y = -1.3; hatch.add(lid);
  for (const y of [-0.03, -1.28]) box(lowW + 0.12, 0.06, 0.07, frame, 0, y, -0.02, hatch);
  for (const x of [-1, 1]) box(0.06, 1.3, 0.07, frame, x * (lowW / 2 + 0.03), -0.65, -0.02, hatch);
  const led = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false });
  for (const y of [-0.35, -0.9]) box(lowW - 0.5, 0.025, 0.02, led, 0, y, -0.075, hatch).castShadow = false;
  const struts = [-1, 1].map(s => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8), new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.3 }));
    m.userData.x = s * (lowW / 2 - 0.06); root.add(m); return m;
  });
  const counter = new THREE.Group(); counter.position.set(0, OPEN.y0 + 0.02, FRONT - 0.12); root.add(counter);
  box(lowW + 0.16, 0.055, 0.56, wood, 0, 0, 0.26, counter);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.01, 0.27), [black, black, new THREE.MeshStandardMaterial({
    roughness: 0.9, map: paint(1376, 432, (c, w, h) => {
      c.fillStyle = '#1b1c1e'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2c2f';
      for (let x = 14; x < w; x += 22) for (let y = 14; y < h; y += 22) { c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
      c.fillStyle = '#1b1c1e'; c.fillRect(60, 250, 560, 150); c.textBaseline = 'middle';
      c.fillStyle = '#f26f21'; c.font = `700 104px ${DISPLAY}`; c.fillText('KEHL´S', 84, 330); c.fillStyle = '#fff'; c.font = `900 124px ${DISPLAY}`; c.fillText('GIN', 400, 330);
    }),
  }), black, black, black]);
  mat.position.set(0.1, 0.033, 0.34); mat.receiveShadow = true; counter.add(mat);

  const sign = new THREE.Group(); sign.position.set(0, H, FRONT - 0.02); root.add(sign);
  const slate = new THREE.MeshStandardMaterial({ color: 0x5d6f90, roughness: 0.7 });
  box(1.85, 0.46, 0.04, slate, 0, 0.24, 0, sign);
  const st = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.46), new THREE.MeshStandardMaterial({ map: script('Vino & Spritz Bar', 1024, 256, 126, '#ffffff'), transparent: true, roughness: 0.7 }));
  st.position.set(0, 0.25, 0.022); sign.add(st);

  const lamp = new THREE.PointLight(0xffc27a, 0, 5, 1.6); lamp.position.set(0, 2.2, 0.75); root.add(lamp);
  const lamp2 = new THREE.PointLight(0xffa24d, 0, 3.4, 1.6); lamp2.position.set(0.7, 1.75, 0.62); root.add(lamp2);

  // Plakat an der Stirnwand
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.86), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.12, map: paint(620, 860, (c, w, h) => {
    c.fillStyle = '#f26f21'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffc24a'; c.beginPath(); c.arc(w / 2, 330, 215, 0, 7); c.fill();
    for (const [gx, col, rot] of [[215, '#8f2f39', 0.12], [405, '#e8452a', -0.12]]) {
      c.save(); c.translate(gx, 330); c.rotate(rot); c.fillStyle = '#fff4e4'; c.beginPath(); c.moveTo(-88, -150); c.bezierCurveTo(-112, 20, -60, 90, -7, 96); c.lineTo(-7, 250); c.lineTo(-62, 268); c.lineTo(62, 268); c.lineTo(7, 250); c.lineTo(7, 96); c.bezierCurveTo(60, 90, 112, 20, 88, -150); c.fill();
      c.fillStyle = col; c.beginPath(); c.moveTo(-90, -50); c.bezierCurveTo(-86, 40, -50, 80, 0, 82); c.bezierCurveTo(50, 80, 86, 40, 90, -50); c.fill(); c.restore();
    }
    c.fillStyle = '#17191b'; c.font = `900 150px ${DISPLAY}`; c.textAlign = 'center'; c.fillText('Prost.', w / 2, 792);
  }) }));
  art.rotation.y = -Math.PI / 2; art.position.set(lowW / 2 + 0.035, 1.72, 0.5); root.add(art);

  // violettes Licht wie im echten Container
  const purple = [-1.95, 1.95].map(x => { const l = new THREE.PointLight(0xa62bff, 0, 3.2, 1.5); l.position.set(x, 1.75, 0.45); root.add(l); return l; });
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const setOpen = t => {                                       // 0 = zu, 1 = offen
    const h = outBack(seg(t, 0, 0.62)), c = outBack(seg(t, 0.42, 0.8)), s = outBack(seg(t, 0.55, 0.95)), l = seg(t, 0.3, 0.95);
    hatch.rotation.x = -h * 1.68;
    counter.rotation.x = (1 - c) * 1.5; mat.visible = c > 0.5; counter.visible = c > 0.06; vases.forEach(v => { v.visible = c > 0.7; v.scale.setScalar(clamp((c - 0.7) / 0.3, 0.01, 1)); });
    sign.rotation.x = -(1 - s) * 1.45;
    const flick = l < 1 ? (Math.sin(l * 70) > -0.2 ? l : l * 0.25) : 1;
    neon.material.opacity = flick; lamp.intensity = 9 * l; lamp2.intensity = 3 * l; purple.forEach(q => { q.intensity = 2.6 * l; }); led.color.setHex(0xffd9a0).multiplyScalar(0.15 + 1.2 * l);
    struts.forEach(m => {
      m.visible = h > 0.04;
      a.set(m.userData.x, 1.62, FRONT - 0.04);
      const k = 0.78, r = hatch.rotation.x;
      b.set(m.userData.x, hatch.position.y - Math.cos(r) * k, hatch.position.z - Math.sin(r) * k);
      const len = a.distanceTo(b);
      m.scale.y = len; m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
    });
  };
  const backdrop = [wall, shelf, neon, bottles, caps, tags, ...fridges];
  return { root, setOpen, counter, mat, backdrop, lights: [lamp, lamp2, ...purple], purple };
}


// Der Platz: Pflaster, Häuserzeile, Bäume, Lichterketten, Stehtische und Gäste
function buildPlaza() {
  const near = new THREE.Group(), out = new THREE.Group();            // out = nur zu sehen, wenn man aus der Bar hinausschaut
  const pave = paint(1024, 1024, (c, w) => {
    c.fillStyle = '#a8410f'; c.fillRect(0, 0, w, w);
    for (let r = 0; r < 32; r++) for (let i = -1; i < 16; i++) {
      const k = Math.sin(r * 91.7 + i * 37.3) * 0.5 + 0.5;
      c.fillStyle = `rgb(${186 + k * 34},${74 + k * 22},${20 + k * 14})`;
      c.beginPath(); c.roundRect(i * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28, 5); c.fill();
    }
  });
  pave.wrapS = pave.wrapT = THREE.RepeatWrapping; pave.repeat.set(15, 15);
  const fade = paint(512, 512, (c, w) => {
    const g = c.createRadialGradient(256, 256, 60, 256, 256, 256);
    g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#ddd'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, w);
  });
  fade.colorSpace = THREE.NoColorSpace;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(24, 64), new THREE.MeshStandardMaterial({ map: pave, alphaMap: fade, transparent: true, roughness: 0.78, envMapIntensity: 0.5 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -2; near.add(ground);

  const street = (tone, lit, seed) => paint(2048, 420, (c, w, h) => {
    const rnd = n => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5; return v - Math.floor(v); };
    for (let x = -20, i = 0; x < w; i++) {
      const bw = 110 + rnd(i) * 90, bh = 150 + rnd(i + 50) * 110, y = h - bh, kind = Math.floor(rnd(i + 9) * 3);
      c.fillStyle = tone; c.beginPath(); c.moveTo(x, h); c.lineTo(x, y);
      if (kind === 0) c.lineTo(x + bw / 2, y - 80);
      else if (kind === 1) { for (let s = 1; s < 5; s++) { c.lineTo(x + bw * (s - 0.3) / 10, y - (s - 1) * 22); c.lineTo(x + bw * (s - 0.3) / 10, y - s * 22); } for (let s = 4; s > 0; s--) { c.lineTo(x + bw - bw * (s - 0.3) / 10, y - s * 22); c.lineTo(x + bw - bw * (s - 0.3) / 10, y - (s - 1) * 22); } }
      else { c.lineTo(x + 18, y - 46); c.lineTo(x + bw - 18, y - 46); }
      c.lineTo(x + bw, y); c.lineTo(x + bw, h); c.fill();
      for (let fy = y + 22; fy < h - 50; fy += 48) for (let fx = x + 20; fx < x + bw - 26; fx += 34) if (rnd(fx + fy * 3) > 0.5) { c.fillStyle = lit; c.beginPath(); c.roundRect(fx, fy, 15, 25, [7, 7, 0, 0]); c.fill(); }
      x += bw + 3;
    }
  });
  const row = (tex, w, h, y, z, parent, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    m.position.set(0, y + h / 2, z); m.rotation.y = ry; m.renderOrder = -4; parent.add(m); return m;
  };
  const houses = [row(street('#e4611a', '#ffb35c', 1), 30, 4.4, -0.2, -17, near)]; houses[0].renderOrder = -5;
  houses.push(row(street('#c94d10', '#ffc46b', 2), 24, 3.5, -0.2, -11, near));
  row(street('#7a2b0c', '#ffcf7d', 3), 34, 7, -0.2, 19, out, Math.PI);

  // Bäume
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a1c0a, roughness: 1 }), leaf = new THREE.MeshStandardMaterial({ color: 0x8a3510, roughness: 1 });
  const blob = new THREE.IcosahedronGeometry(1, 3);
  const tree = (x, z, s, parent) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.9, 8), bark); t.position.y = 0.95; t.castShadow = true; g.add(t);
    [[0, 2.5, 0, 0.95], [-0.6, 2.15, 0.2, 0.62], [0.62, 2.2, -0.1, 0.66], [0.1, 3.15, 0.1, 0.6]].forEach(([a, b, c, r]) => { const m = new THREE.Mesh(blob, leaf); m.position.set(a, b, c); m.scale.set(r, r * 0.88, r); m.castShadow = true; g.add(m); });
  };
  tree(-5.2, -3.6, 0.8, near); tree(5.4, -4.4, 0.86, near); tree(-7.4, -6.5, 0.95, near); tree(8, -7, 0.9, near);
  tree(-6.5, 9, 1.3, out); tree(5.6, 10.5, 1.4, out); tree(0.8, 14, 1.3, out);

  // Lichterketten
  const strings = [[[-3, 2.72, 1.1], [-7, 2.5, 0.4], near], [[3, 2.72, 1.1], [7, 2.5, 0.4], near], [[-3, 2.72, -1.1], [-7, 3.0, -5], near], [[3, 2.72, -1.1], [7, 3.0, -5], near],
    [[-7, 3.3, 4.6], [7, 3.0, 5.4], out], [[-8, 3.5, 7.6], [8, 3.7, 7], out], [[-9, 4.2, 10.5], [9, 3.9, 11], out], [[-3, 2.72, 1.1], [-6, 3.2, 9], out], [[3, 2.72, 1.1], [6.4, 3.4, 9], out]];
  const wire = new THREE.LineBasicMaterial({ color: 0x3a1608, transparent: true }), chains = [];
  for (const parent of [near, out]) {
    const pts = [];
    strings.filter(s => s[2] === parent).forEach(([a, b]) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), n = Math.round(A.distanceTo(B) / 0.48), line = [];
      for (let i = 0; i <= n; i++) { const t = i / n, v = A.clone().lerp(B, t); v.y -= Math.sin(t * Math.PI) * A.distanceTo(B) * 0.075; line.push(v); if (i && i < n) pts.push(v); }
      const cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), wire); parent.add(cable); if (parent === near) chains.push(cable);
    });
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(parent === near ? 0.045 : 0.062, 10, 8), new THREE.MeshBasicMaterial({ color: parent === near ? new THREE.Color(1.7, 1.15, 0.5) : new THREE.Color(2.5, 1.05, 0.22) }), pts.length), M = new THREE.Matrix4();
    pts.forEach((v, i) => m.setMatrixAt(i, M.makeTranslation(v.x, v.y - 0.06, v.z))); parent.add(m); if (parent === near) chains.push(m);
  }

  // Stehtische und Gäste
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1c1a1b, roughness: 0.85 });
  const husse = lathe([[0.3, 0], [0.12, 0.45], [0.14, 0.75], [0.36, 1.06], [0.37, 1.1], [0, 1.1]], 28);
  const bar = (x, z, parent) => { const m = new THREE.Mesh(husse, cloth); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; parent.add(m); };
  bar(-4.5, -0.9, near); bar(4.4, -0.7, near); bar(5.6, 0.2, near); bar(-1.9, 4.4, out); bar(1.7, 5.1, out); bar(-0.4, 7.4, out);
  const wear = [0x2a3a52, 0xe9e2d6, 0x9c2f36, 0x1f2225, 0xd9a441, 0x5b7d6d], skin = [0xe2b08d, 0x9a6546, 0xc98e66, 0x6b4530], hair = [0x2a1a12, 0x6b4324, 0x17120f, 0xb98a4e];
  const torso = lathe([[0, 0.72], [0.17, 0.74], [0.18, 0.95], [0.21, 1.25], [0.19, 1.4], [0.07, 1.47], [0.055, 1.55], [0, 1.55]], 18), legs = new THREE.CylinderGeometry(0.075, 0.055, 0.78, 10), head = new THREE.SphereGeometry(0.105, 18, 14);
  [[-2.5, 4.2], [-1.4, 4.75], [-1.75, 3.75], [1.15, 5.3], [2.25, 4.85], [1.75, 5.75], [-0.9, 7.2], [0.15, 7.7], [3.7, 7], [-4, 6.6], [-3.5, 6.9], [4.2, 7.3]].forEach(([x, z], i) => {
    const g = new THREE.Group(), cl = new THREE.MeshStandardMaterial({ color: wear[i % 6], roughness: 0.9 }), pants = new THREE.MeshStandardMaterial({ color: i % 2 ? 0x1c2230 : 0x3a3029, roughness: 0.9 });
    const t = new THREE.Mesh(torso, cl), h = new THREE.Mesh(head, new THREE.MeshStandardMaterial({ color: skin[i % 4], roughness: 0.7 })), k = new THREE.Mesh(head, new THREE.MeshStandardMaterial({ color: hair[(i * 3) % 4], roughness: 1 }));
    t.scale.z = 0.72; h.position.y = 1.66; h.scale.set(0.9, 1.15, 0.95); k.position.set(0, 1.7, 0.025); k.scale.set(1, 1.1, 0.98); g.add(t, h, k);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(legs, pants); l.position.set(s * 0.085, 0.39, 0); g.add(l); const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.42, 4, 8), cl); a.position.set(s * 0.21, 1.13, -0.08); a.rotation.set(i % 3 === s + 1 ? -0.9 : -0.25, 0, s * 0.14); g.add(a); }
    g.position.set(x, 0, z); g.rotation.y = i * 1.9; g.scale.setScalar(0.96 + (i % 4) * 0.035); out.add(g);
  });
  return { near, out, chains, houses };
}

export function initHero(section, canvas, captions, title, { farewell = null, onLand = () => {} } = {}) {
  const { renderer, scene, camera, size, fit } = makeStage(canvas, { shadows: true });
  renderer.toneMappingExposure = 1.05;
  const sun = new THREE.DirectionalLight(0xffe2bd, 2.7);
  sun.position.set(-4.5, 6.5, 6.5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(innerWidth < 700 ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6, bottom: -5, near: 1, far: 24 });
  scene.add(sun);

  const { root, setOpen, counter, mat, backdrop, lights } = buildContainer();
  const { near: plaza, out, chains, houses } = buildPlaza();
  scene.add(root, plaza, out);
  const soft = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 4.6), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false, map: paint(512, 276, (c, w, h) => { c.filter = 'blur(22px)'; c.fillStyle = 'rgba(50,12,0,.9)'; c.fillRect(74, 62, w - 148, h - 128); }),
  }));
  soft.rotation.x = -Math.PI / 2; soft.position.set(0.12, 0.006, 0.1); soft.renderOrder = -1; scene.add(soft);
  // Kran: vier Ketten an den Ecken
  const crane = new THREE.Group(); root.add(crane);
  const chain = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.6, metalness: 0.6 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const from = new THREE.Vector3(x * 2.9, H, z * 1.1), to = new THREE.Vector3(0, H + 3, 0), m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, from.distanceTo(to), 6), chain);
    m.position.copy(from).add(to).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()); crane.add(m);
  }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 14, 8), chain); rope.position.y = H + 10; crane.add(rope);
  const puff = paint(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,196,148,1)'); g.addColorStop(0.45, 'rgba(255,190,140,.5)'); g.addColorStop(1, 'rgba(255,186,134,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const dust = Array.from({ length: 22 }, (_, i) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }));
    const s = i % 2 ? 1 : -1; m.userData = { x: -3 + (i / 21) * 6, z: s * 1.25, s }; scene.add(m); return m;
  });

  // Drinks: eigene Gruppe, zur Innenseite gedreht
  const top = OPEN.y0 + 0.058, G = new THREE.Vector3(0.1, top, FRONT + 0.2);
  const set = new THREE.Group(); set.position.copy(G); set.rotation.y = Math.PI; scene.add(set);
  const one = makeSpritz(), two = makeSpritz();
  two.setLevel(0.94); two.setIce(1); two.setSlice(1);
  one.g.rotation.order = two.g.rotation.order = 'ZYX'; one.g.rotation.y = -2.5; two.g.rotation.y = -0.6;
  const bottle = new THREE.Group();
  const body = new THREE.Mesh(lathe(BOTTLE, 40), new THREE.MeshPhysicalMaterial({ color: 0xff5a14, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.93, emissive: 0xff4a00, emissiveIntensity: 0.2 }));
  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.0387, 0.0387, 0.09, 40, 1, true), new THREE.MeshStandardMaterial({
    roughness: 0.75, map: paint(1024, 380, (c, w, h) => {
      c.fillStyle = '#f7f0e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8380c'; c.fillRect(0, 0, w, 34); c.fillRect(0, h - 34, w, 34);
      c.font = `400 170px ${SCRIPT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const x of [0.25, 0.75]) c.fillText('Spritz', w * x, h * 0.52);
    }),
  }));
  body.position.y = -0.31; tag.position.y = -0.22; bottle.add(body, tag);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0022, 1, 10), new THREE.MeshStandardMaterial({ color: 0xff7a1c, emissive: 0xff5a00, emissiveIntensity: 0.6, roughness: 0.1, transparent: true, opacity: 0.9 }));
  const drops = Array.from({ length: 26 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.0022 + (i % 4) * 0.0009, 8, 6), stream.material), a = i * 2.39996;
    m.userData.v = new THREE.Vector3(Math.cos(a) * (0.05 + (i % 5) * 0.022), 0.13 + (i % 7) * 0.03, Math.sin(a) * 0.07); return m;
  });
  set.add(one.g, two.g, bottle, stream, ...drops);

  // Tiefenunschärfe mit runden Lichtpunkten: Hintergrund klein rendern, unscharf zeichnen, Theke und Gläser scharf darüber
  const NEAR = 1;
  [counter, set].forEach(o => o.traverse(m => m.layers.set(NEAR)));
  scene.traverse(o => { if (o.isLight) o.layers.enable(NEAR); });
  const far = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), tiny = new THREE.WebGLRenderTarget(1, 1);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene();
  const lens = new THREE.ShaderMaterial({
    uniforms: { map: { value: far.texture }, r: { value: new THREE.Vector2() }, lod: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 r; uniform float lod; varying vec2 u;
      void main(){ vec4 s = vec4(0.); float n = 0.;
        for (int i = 0; i < 64; i++) { float f = float(i), a = f * 2.39996, d = sqrt((f + .5) / 64.); vec4 c = min(textureLod(map, u + vec2(cos(a), sin(a)) * d * r, lod), vec4(9.)); float w = 1. + max(max(c.r, c.g) - 1., 0.) * .8; s += c * w; n += w; }
        gl_FragColor = s / n;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens); quad.frustumCulled = false; quadScene.add(quad);
  const all = () => { camera.layers.set(0); camera.layers.enable(NEAR); };
  const draw = amount => {
    renderer.shadowMap.autoUpdate = true;
    all();
    if (amount <= 0.001) { renderer.render(scene, camera); return; }
    const w = Math.round(size.w * 0.7), h = Math.round(size.h * 0.7);
    if (far.width !== w || far.height !== h) far.setSize(w, h);
    renderer.setRenderTarget(tiny); renderer.render(scene, camera);                    // aktualisiert nur die Schatten
    renderer.shadowMap.autoUpdate = false;
    camera.layers.set(0); renderer.setRenderTarget(far); renderer.clear(); renderer.render(scene, camera);
    const k = amount * 0.034; lens.uniforms.r.value.set(k / Math.max(size.a, 0.6), k); lens.uniforms.lod.value = amount * Math.log2(Math.max(1, h * k * 0.26));
    renderer.setRenderTarget(null); renderer.render(quadScene, flat);
    renderer.autoClear = false; renderer.clearDepth(); camera.layers.set(NEAR); renderer.render(scene, camera); renderer.autoClear = true;
  };

  // Kamerafahrt: Position plus Blickrichtung (Gier/Nick), damit sie sich im Container umdrehen kann
  const tan = Math.tan(THREE.MathUtils.degToRad(14));
  const look = (p, a, turn = 0) => {
    const dx = a[0] - p[0], dy = a[1] - p[1], dz = a[2] - p[2], flatD = Math.hypot(dx, dz);
    let yaw = Math.atan2(dx, -dz); if (turn && yaw < 0) yaw += Math.PI * 2;
    return { p, yaw, pitch: Math.atan2(dy, flatD), reach: Math.hypot(flatD, dy) };
  };
  const shots = () => {
    const wide = size.a > 1, fitW = wide ? 8.5 : lerp(4.9, 6.6, clamp((size.a - 0.45) / 0.5));
    const dist = Math.max(fitW / (2 * tan * size.a), wide ? 12.6 : 0), vis = 2 * tan * dist, nr = wide ? 1.55 : 1.75, x = G.x, z = G.z;
    return [
      look([-dist * 0.3, 1.7 + dist * 0.035, dist * 0.95], [0, 1.35 + vis * (wide ? 0.06 : lerp(0.1, 0.035, clamp((size.a - 0.47) / 0.1))), 0]),
      look([wide ? 4.4 : 4.6, 1.5, wide ? 8.2 : 8.6], wide ? [-2.95, 1.6, 0.6] : [0.1, 2.35, 0.6]),
      look([0, 1.78, wide ? 3.9 : 5.2], [0, 1.8, 0]),
      look([-1.25, 1.72, 0.92], wide ? [1.0, 1.72, 0.02] : [1.6, 1.84, 0.3]),
      look([x + (wide ? 0.22 : 0), top + 0.25, z - nr], [x + (wide ? 0.28 : 0), top + (wide ? 0.17 : 0.27), z], 1),
      look([x + (wide ? 0.08 : -0.06), top + 0.2, z - nr * (wide ? 0.92 : 1)], [x + (wide ? 0.2 : -0.06), top + (wide ? 0.2 : 0.29), z], 1),
    ];
  };
  const KEYS = [0, 0.17, 0.31, 0.45, 0.62, 0.9];
  const range = [[0.09, 0.212], [0.35, 0.51], [0.585, 0.8], [0.85, 1.2]];
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; } }, { passive: true });

  let intro = calm ? 1 : 0, cur = null;
  const readScroll = () => { const r = section.getBoundingClientRect(), len = r.height - innerHeight; return calm || len < 10 ? 0 : clamp(-r.top / len); };
  const night = section.querySelector('.night');

  // Ruckelt es, sinkt die Auflösung stufenweise
  let slow = 0, ratio = renderer.getPixelRatio();
  const pace = dt => {
    slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 45 && ratio > 1) { slow = 0; ratio = Math.max(1, ratio - 0.4); renderer.setPixelRatio(ratio); }
  };

  // Schluss der Seite: dieselbe Bühne zieht nach unten um, die Klappe geht zu und der Kran holt den Container ab
  const home = canvas.parentNode, after = canvas.nextSibling;
  let leaving = false, gone = null, landed = false;
  if (farewell && !calm) new IntersectionObserver(([e]) => {
    if (e.isIntersecting === leaving) return;
    leaving = e.isIntersecting; gone = null; cur = null;
    if (leaving) farewell.firstElementChild.append(canvas); else home.insertBefore(canvas, after);
  }, { rootMargin: '60% 0px 0px 0px' }).observe(farewell);
  const dusk = new THREE.Color(0xff9c6b), day = sun.color.clone();
  const depart = dt => {
    const r = farewell.getBoundingClientRect(), goal = clamp(-r.top / Math.max(1, r.height - innerHeight));
    gone = gone === null ? goal : gone + (goal - gone) * (1 - Math.exp(-dt * 6));
    const q = gone, lift = seg(q, 0.5, 0.97), y = (size.a > 1 ? 7.5 : 10) * lift * lift;
    root.position.y = y; root.rotation.z = Math.sin(lift * 15) * 0.022 * lift; root.rotation.y = -0.16 * smooth(lift);
    crane.visible = q > 0.24; crane.position.y = 9 * Math.pow(1 - seg(q, 0.24, 0.48), 2);
    setOpen(1 - seg(q, 0.04, 0.42));
    soft.material.opacity = clamp(1 - y / 4);
    dust.forEach(m => { m.visible = false; });
    set.visible = out.visible = false; mat.rotation.y = 0;
    backdrop.forEach(m => { m.visible = true; }); plaza.children.forEach(m => { m.visible = true; });
    // Die Lichterketten hängen am Container: sie gehen aus und sind weg, bevor er abhebt
    chains.forEach(m => { m.visible = q < 0.4; }); houses.forEach(m => m.material.color.setRGB(0.42, 0.24, 0.3));
    sun.color.copy(dusk); sun.intensity = 0.95; scene.environmentIntensity = 0.36;
    const A = shots()[0]; camera.position.set(-A.p[0], A.p[1], A.p[2]);
    camera.lookAt(0, A.p[1] + Math.sin(A.pitch) * A.reach, 0);
    draw(0);
  };

  loopWhileVisible(canvas, (dt, t) => {
    fit(); pace(dt);
    if (leaving) { depart(dt); return; }
    set.visible = intro > 0.86; sun.color.copy(day); houses.forEach(m => m.material.color.set(0xffffff));
    const target = readScroll();
    cur = cur === null ? target : cur + (target - cur) * (1 - Math.exp(-dt * 6));
    const p = cur;
    intro = Math.min(1, intro + dt / 3.6); if (p > 0.08) intro = 1;

    if (!landed && intro > 0.45) { landed = true; if (intro < 1) onLand(); }

    // Anlieferung: schwebt ein, setzt auf, klappt auf
    const fall = seg(intro, 0.02, 0.44), y = 6.5 * Math.pow(1 - fall, 2.2), thump = seg(intro, 0.44, 0.56);
    root.position.y = y + (thump > 0 && thump < 1 ? Math.sin(thump * Math.PI) * 0.05 : 0);
    root.rotation.z = Math.sin(intro * 26) * 0.02 * (1 - fall); root.rotation.y = 0.1 * (1 - fall);
    crane.position.y = 9 * Math.pow(seg(intro, 0.48, 0.8), 2); crane.visible = intro < 0.8;
    soft.material.opacity = clamp(1 - y / 5);
    dust.forEach(m => { const d = seg(intro, 0.43, 0.68), u = m.userData; m.visible = d > 0 && d < 1; m.position.set(u.x * (1 + d * 0.16), 0.1 + d * 0.3, u.z + u.s * d * 1.1); m.scale.setScalar(0.4 + d * 2.1); m.material.opacity = 0.34 * (1 - d); });
    setOpen(seg(intro, 0.52, 1));

    // Kamera
    const S = shots();
    let k = 0; while (k < S.length - 2 && p > KEYS[k + 1]) k++;
    const A = S[k], B = S[k + 1], e = smooth(seg(p, KEYS[k], KEYS[k + 1]));
    const yaw = lerp(A.yaw, B.yaw, e), pitch = lerp(A.pitch, B.pitch, e), reach = lerp(A.reach, B.reach, e);
    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
    const px = lerp(A.p[0], B.p[0], e), py = lerp(A.p[1], B.p[1], e), pz = lerp(A.p[2], B.p[2], e);
    const cx = Math.sin(yaw) * Math.cos(pitch), cy = Math.sin(pitch), cz = -Math.cos(yaw) * Math.cos(pitch);
    const tx = px + cx * reach, ty = py + cy * reach, tz = pz + cz * reach;
    const sway = (mouse.sx * 0.13 + (calm ? 0 : Math.sin(t * 0.45) * 0.01)) * reach;
    camera.position.set(px + Math.cos(yaw) * sway, py - mouse.sy * 0.05 * reach, pz + Math.sin(yaw) * sway);
    camera.lookAt(tx, ty, tz);
    const inside = p > 0.47;
    out.visible = p > 0.4; plaza.children.forEach(m => { if (m.renderOrder < -3) m.visible = !inside; });
    backdrop.forEach(m => { m.visible = p < 0.565; });                                  // steht sonst im Rücken der Kamera im Bild
    mat.rotation.y = inside ? Math.PI : 0;
    const close = smooth(seg(p, 0.47, 0.6));
    scene.environmentIntensity = 0.55 - 0.1 * close; sun.intensity = 2.7 - 1.5 * close; lights[0].intensity *= 1 - 0.35 * close;
    if (night) night.style.opacity = smooth(seg(p, 0.3, 0.6));

    // Einschenken
    one.setIce(seg(p, 0.56, 0.63));
    const tilt = smooth(seg(p, 0.6, 0.65)) * (1 - smooth(seg(p, 0.75, 0.785))), gone = seg(p, 0.75, 0.81), come = seg(p, 0.57, 0.64);
    bottle.visible = p > 0.565 && p < 0.815;
    bottle.position.set(0.016 + 0.35 * (1 - smooth(come)) + 0.5 * smooth(gone), 0.262 + 0.05 * (1 - tilt), 0); bottle.rotation.z = lerp(0.5, 1.92, tilt);
    const flow = seg(p, 0.65, 0.745); one.setLevel(flow * 0.94);
    stream.visible = tilt > 0.96 && flow < 1;
    if (stream.visible) { const y1 = bottle.position.y, y0 = one.top(), wob = 1 + Math.sin(t * 40) * 0.08; stream.scale.set(wob, y1 - y0, wob); stream.position.set(0.008, (y0 + y1) / 2, 0); }
    one.setSlice(seg(p, 0.77, 0.81));

    // Anstoßen
    const inn = smooth(seg(p, 0.81, 0.87)), lean = Math.sin(seg(p, 0.87, 0.915) * Math.PI / 2), bounce = calm ? 0 : Math.sin(seg(p, 0.915, 0.95) * Math.PI) * 0.01;
    one.g.position.set(-bounce, 0.05 * lean, 0); one.g.rotation.z = -0.2 * lean;
    two.g.visible = inn > 0; two.g.position.set(lerp(0.75, 0.24, inn) - 0.074 * lean + bounce, 0.05 * lean, 0); two.g.rotation.z = 0.2 * lean;
    const burst = seg(p, 0.912, 0.99);
    drops.forEach(m => { m.visible = burst > 0 && burst < 1; const v = m.userData.v, q = burst * 1.15; m.position.set(0.083 + v.x * q * 2, 0.25 + v.y * q * 1.6 - 0.36 * q * q, v.z * q); });

    // Text
    if (!calm) {
      const off = seg(p, 0.015, 0.09);
      [...title.children].forEach((n, i) => { n.style.opacity = 1 - off; n.style.transform = `translateY(${(i ? 6 : -12) * off}vh)`; n.style.visibility = off >= 1 ? 'hidden' : ''; });
      captions.forEach((c, i) => {
        const [a, b] = range[i], o = smooth(seg(p, a, a + 0.035)) * (1 - smooth(seg(p, b - 0.03, b)));
        c.style.opacity = o; c.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        c.style.transform = `translateY(${(1 - smooth(seg(p, a, a + 0.045))) * 46 - smooth(seg(p, b - 0.035, b)) * 46}px)`;
      });
      section.classList.toggle('inside', p > 0.25);
    }
    draw(close);
  });
}
