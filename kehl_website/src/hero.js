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
  const low = add(corrugated(lowW, OPEN.y0 - 0.12), 0, 0.12, FRONT);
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
  const inner = new THREE.MeshStandardMaterial({ color: 0x34302f, roughness: 0.85, side: THREE.DoubleSide });
  add(corrugated(lowW + 0.2, H - 0.3, inner, 0.18, 0.03), 0, 0.15, back);
  for (const x of [-1, 1]) box(0.04, H - 0.3, 1.2, inner, x * (lowW / 2 + 0.06), H / 2, 0.55, root);
  box(lowW, 0.04, 0.42, white, 0, 1.0, 0.18, root);

  // Weißes Regal, zwei Kühlschränke
  const shelf = new THREE.Group(); root.add(shelf); shelf.position.set(0, 1.02, 0.12);
  box(1.72, 0.76, 0.02, white, 0, 0.38, -0.12, shelf);
  for (const y of [0, 0.38, 0.76]) box(1.76, 0.035, 0.26, white, 0, y, 0, shelf);
  for (let i = 0; i < 5; i++) box(0.035, 0.76, 0.26, white, -0.86 + i * 0.43, 0.38, 0, shelf);
  const cool = new THREE.MeshBasicMaterial({ color: 0xbfdcec });
  for (const x of [-1.42, 1.42]) {
    box(0.74, 1.72, 0.3, black, x, 1.05, 0.12, root);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.0), new THREE.MeshStandardMaterial({ color: 0x2b3338, emissive: 0x9db8c6, emissiveIntensity: 0.16, roughness: 0.4 }));
    p.position.set(x, 1.4, 0.275); root.add(p);
    for (const y of [1.06, 1.38, 1.7]) box(0.62, 0.012, 0.09, cool, x, y, 0.32, root);
    for (const s of [-1, 1]) box(0.03, 1.02, 0.12, black, x + s * 0.325, 1.4, 0.33, root);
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
  for (const x of [-1.88, 1.88]) {
    const v = new THREE.Group(); v.position.set(x, OPEN.y0 + 0.05, FRONT + 0.1); root.add(v);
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

  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const setOpen = t => {                                       // 0 = zu, 1 = offen
    const h = outBack(seg(t, 0, 0.62)), c = outBack(seg(t, 0.42, 0.8)), s = outBack(seg(t, 0.55, 0.95)), l = seg(t, 0.3, 0.95);
    hatch.rotation.x = -h * 1.68;
    counter.rotation.x = (1 - c) * 1.5; mat.visible = c > 0.5;
    sign.rotation.x = -(1 - s) * 1.45;
    const flick = l < 1 ? (Math.sin(l * 70) > -0.2 ? l : l * 0.25) : 1;
    neon.material.opacity = flick; lamp.intensity = 9 * l; lamp2.intensity = 3 * l; led.color.setHex(0xffd9a0).multiplyScalar(0.15 + 1.2 * l);
    struts.forEach(m => {
      a.set(m.userData.x, 1.62, FRONT - 0.04);
      const k = 0.78, r = hatch.rotation.x;
      b.set(m.userData.x, hatch.position.y - Math.cos(r) * k, hatch.position.z - Math.sin(r) * k);
      const len = a.distanceTo(b);
      m.scale.y = len; m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
    });
  };
  const front = [counter, disc, low];
  return { root, setOpen, front, lights: [lamp, lamp2] };
}

export function initHero(section, canvas, captions, title) {
  const { renderer, scene, camera, size, fit } = makeStage(canvas, { shadows: true });
  renderer.toneMappingExposure = 1.05;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xfff1de, 2.6);
  sun.position.set(-4.5, 6.5, 6.5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(size.w < 700 ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -4, near: 1, far: 22 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShadowMaterial({ color: 0x6b1f00, opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const { root, setOpen, front, lights } = buildContainer();
  scene.add(root);
  // weicher Kontaktschatten unter dem Container
  const soft = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 4.6), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false, map: paint(512, 276, (c, w, h) => {
      c.filter = 'blur(22px)'; c.fillStyle = 'rgba(70,18,0,.8)'; c.fillRect(74, 62, w - 148, h - 128);
    }),
  }));
  soft.rotation.x = -Math.PI / 2; soft.position.set(0.12, 0.004, 0.1); scene.add(soft);

  // Drinks auf der Theke
  const top = OPEN.y0 + 0.058, G = new THREE.Vector3(0.1, top, FRONT + 0.2);
  const one = makeSpritz(), two = makeSpritz();
  one.g.position.copy(G); two.setLevel(0.94); two.setIce(1); two.setSlice(1);
  one.g.rotation.order = two.g.rotation.order = 'ZYX'; one.g.rotation.y = -2.5; two.g.rotation.y = -0.6;
  scene.add(one.g, two.g);
  const bottle = new THREE.Group();
  const body = new THREE.Mesh(lathe(BOTTLE, 40), new THREE.MeshPhysicalMaterial({ color: 0xff5a14, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.93, emissive: 0xff4a00, emissiveIntensity: 0.16 }));
  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.0387, 0.0387, 0.09, 40, 1, true), new THREE.MeshStandardMaterial({
    roughness: 0.75, map: paint(1024, 380, (c, w, h) => {
      c.fillStyle = '#f7f0e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8380c'; c.fillRect(0, 0, w, 34); c.fillRect(0, h - 34, w, 34);
      c.font = `400 170px ${SCRIPT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const x of [0.25, 0.75]) c.fillText('Spritz', w * x, h * 0.52);
    }),
  }));
  body.position.y = -0.31; tag.position.y = -0.31 + 0.09; bottle.add(body, tag); scene.add(bottle);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0022, 1, 10), new THREE.MeshStandardMaterial({ color: 0xff7a1c, emissive: 0xff5a00, emissiveIntensity: 0.5, roughness: 0.1, transparent: true, opacity: 0.9 }));
  scene.add(stream);
  const drops = Array.from({ length: 26 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.0022 + (i % 4) * 0.0009, 8, 6), stream.material);
    const a = i * 2.39996; m.userData.v = new THREE.Vector3(Math.cos(a) * (0.05 + (i % 5) * 0.022), 0.13 + (i % 7) * 0.03, Math.sin(a) * 0.07);
    scene.add(m); return m;
  });

  // Tiefenunschärfe: Hintergrund klein rendern, weichzeichnen, Theke und Gläser scharf darüber
  const NEAR = 1;
  [...front, one.g, two.g, bottle, stream, ...drops].forEach(o => o.traverse(m => m.layers.set(NEAR)));
  scene.traverse(o => { if (o.isLight) o.layers.enable(NEAR); });
  lights.forEach(l => l.layers.enable(NEAR));
  const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  const far = rt(), pong = rt(), tiny = new THREE.WebGLRenderTarget(1, 1);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene();
  const blur = final => new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, step: { value: new THREE.Vector2() }, dim: { value: 1 } }, depthTest: false, depthWrite: false, transparent: false, blending: THREE.NoBlending, toneMapped: final,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 step; uniform float dim; varying vec2 u;
      void main(){ vec4 s = vec4(0.); float n = 0.;
        for (int i = -10; i <= 10; i++) { float f = float(i), w = exp(-f * f / 42.); s += min(texture2D(map, u + step * f), vec4(6.)) * w; n += w; }
        gl_FragColor = s / n; ${final ? 'gl_FragColor.rgb *= dim;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>' : ''} }`,
  });
  const passA = blur(false), passB = blur(true), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), passA);
  quad.frustumCulled = false; quadScene.add(quad);
  const draw = amount => {
    renderer.shadowMap.autoUpdate = true;
    if (amount <= 0.001) { camera.layers.set(0); camera.layers.enable(NEAR); renderer.render(scene, camera); return; }
    const w = Math.round(size.w * 0.6), h = Math.round(size.h * 0.6);
    if (far.width !== w || far.height !== h) { far.setSize(w, h); pong.setSize(w, h); }
    camera.layers.set(0); camera.layers.enable(NEAR);
    renderer.setRenderTarget(tiny); renderer.render(scene, camera);            // aktualisiert nur die Schatten
    renderer.shadowMap.autoUpdate = false;
    camera.layers.set(0); renderer.setRenderTarget(far); renderer.clear(); renderer.render(scene, camera);
    const r = amount * 0.0019 * Math.max(1, size.a > 1 ? 1 : 1.1);
    quad.material = passA; passA.uniforms.map.value = far.texture; passA.uniforms.step.value.set(0, r * Math.max(1, size.a)); renderer.setRenderTarget(pong); renderer.render(quadScene, flat);
    quad.material = passB; passB.uniforms.map.value = pong.texture; passB.uniforms.step.value.set(r * Math.max(1, 1 / size.a), 0); passB.uniforms.dim.value = 1 - 0.3 * amount;
    renderer.setRenderTarget(null); renderer.render(quadScene, flat);
    renderer.autoClear = false; renderer.clearDepth(); camera.layers.set(NEAR); renderer.render(scene, camera); renderer.autoClear = true;
  };

  // Kamerafahrt
  const pos = new THREE.Vector3(), aim = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpA = new THREE.Vector3();
  const tan = Math.tan(THREE.MathUtils.degToRad(14));
  const shots = () => {
    const wide = size.a > 1, fitW = wide ? 8.5 : lerp(4.9, 6.6, clamp((size.a - 0.45) / 0.5));
    const dist = Math.max(fitW / (2 * tan * size.a), wide ? 12.6 : 0), vis = 2 * tan * dist;
    const near = wide ? 1.55 : 1.75;
    return [
      { p: [-dist * 0.3, 1.7 + dist * 0.035, dist * 0.95], a: [0, 1.35 + vis * (wide ? 0.045 : 0.1), 0] },
      { p: [wide ? 4.4 : 4.6, 1.5, wide ? 8.2 : 8.6], a: wide ? [-2.95, 1.6, 0.6] : [0.1, 2.35, 0.6] },
      { p: [G.x - (wide ? 0.2 : 0), top + 0.27, G.z + near], a: [G.x - (wide ? 0.27 : 0), top + (wide ? 0.16 : 0.27), G.z] },
      { p: [G.x + (wide ? 0.0 : 0.06), top + 0.2, G.z + near * (wide ? 0.92 : 1)], a: [G.x - (wide ? 0.2 : -0.06), top + (wide ? 0.19 : 0.29), G.z] },
    ];
  };
  const KEYS = [0, 0.27, 0.5, 0.86];
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; } }, { passive: true });

  let intro = calm ? 1 : 0, cur = null;
  const range = [[0.13, 0.36], [0.44, 0.73], [0.79, 1.2]];
  const readScroll = () => {
    const r = section.getBoundingClientRect(), len = r.height - innerHeight;
    return calm || len < 10 ? 0 : clamp(-r.top / len);
  };

  loopWhileVisible(canvas, (dt, t) => {
    fit();
    const target = readScroll();
    cur = cur === null ? target : cur + (target - cur) * (1 - Math.exp(-dt * 7));
    const p = cur;
    intro = Math.min(1, intro + dt / 2.3);
    setOpen(Math.max(intro, seg(p, 0, 0.1)));

    const S = shots();
    let k = KEYS.findIndex((v, i) => p <= (KEYS[i + 1] ?? 9)); if (k < 0) k = KEYS.length - 1;
    const A = S[k], B = S[Math.min(k + 1, S.length - 1)], e = k === S.length - 1 ? 0 : smooth(seg(p, KEYS[k], KEYS[k + 1]));
    pos.set(...A.p).lerp(tmpP.set(...B.p), e); aim.set(...A.a).lerp(tmpA.set(...B.a), e);
    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
    const reach = pos.distanceTo(aim), idle = calm ? 0 : Math.sin(t * 0.45) * 0.012;
    pos.x += (mouse.sx * 0.16 + idle) * reach; pos.y += -mouse.sy * 0.05 * reach;
    pos.z += (1 - smooth(intro)) * 1.6;
    camera.position.copy(pos); camera.lookAt(aim);

    // Einschenken
    one.setIce(seg(p, 0.4, 0.5));
    const tilt = smooth(seg(p, 0.46, 0.53)) * (1 - smooth(seg(p, 0.67, 0.72))), gone = seg(p, 0.67, 0.76), come = seg(p, 0.42, 0.52);
    bottle.visible = p > 0.41 && p < 0.77;
    bottle.position.set(G.x + 0.016 + 0.35 * (1 - smooth(come)) + 0.5 * smooth(gone), G.y + 0.262 + 0.05 * (1 - tilt), G.z);
    bottle.rotation.z = lerp(0.5, 1.92, tilt);
    const flow = seg(p, 0.53, 0.66);
    one.setLevel(flow * 0.94);
    const pouring = tilt > 0.96 && flow < 1;
    stream.visible = pouring;
    if (pouring) {
      const y1 = bottle.position.y, y0 = G.y + one.top(), wob = 1 + Math.sin(t * 40) * 0.08;
      stream.scale.set(wob, y1 - y0, wob); stream.position.set(G.x + 0.008, (y0 + y1) / 2, G.z);
    }
    one.setSlice(seg(p, 0.69, 0.75));

    // Anstoßen
    const inn = smooth(seg(p, 0.74, 0.82)), hit = seg(p, 0.82, 0.88), lean = Math.sin(clamp(hit) * Math.PI * 0.5), bounce = calm ? 0 : Math.sin(clamp(seg(p, 0.88, 0.93)) * Math.PI) * 0.01;
    one.g.position.set(G.x, G.y + 0.05 * lean, G.z); one.g.rotation.z = -0.2 * lean;
    two.g.visible = inn > 0;
    two.g.position.set(G.x + lerp(0.75, 0.24, inn) - (0.24 - 0.166) * lean + bounce, G.y + 0.05 * lean, G.z); two.g.rotation.z = 0.2 * lean;
    one.g.position.x -= bounce;
    const burst = seg(p, 0.875, 0.985);
    drops.forEach(m => {
      m.visible = burst > 0 && burst < 1;
      const v = m.userData.v, q = burst * 1.15;
      m.position.set(G.x + 0.083 + v.x * q * 2, G.y + 0.25 + v.y * q * 1.6 - 0.36 * q * q, G.z + v.z * q);
    });

    // Text
    if (!calm) {
      const out = seg(p, 0.02, 0.12);
      [...title.children].forEach((n, i) => { n.style.opacity = 1 - out; n.style.transform = `translateY(${(i ? 6 : -12) * out}vh)`; n.style.visibility = out >= 1 ? 'hidden' : ''; });
      captions.forEach((c, i) => {
        const [a, b] = range[i], o = smooth(seg(p, a, a + 0.045)) * (1 - smooth(seg(p, b - 0.035, b)));
        c.style.opacity = o; c.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        c.style.transform = `translateY(${(1 - smooth(seg(p, a, a + 0.06))) * 46 - smooth(seg(p, b - 0.04, b)) * 46}px)`;
      });
      section.classList.toggle('inside', p > 0.4);
    }
    const close = smooth(seg(p, 0.36, 0.5));
    lights[0].intensity *= 1 - 0.55 * close; scene.environmentIntensity = 0.55 - 0.15 * close;
    draw(close);
  });
}
