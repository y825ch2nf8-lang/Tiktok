// Nightnotes · Figuren v2 („Pixar-Look“): modellierte Köpfe, biegsame Gliedmaßen,
// physikalische Materialien (Haut mit Sheen, Gummihandschuh mit Clearcoat, Wolle, Haare).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => x * x * (3 - 2 * x);
const lerp = (a, b, k) => a + (b - a) * k;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(2026);

function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const gaussDir = (p, c, w) => { const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z; return Math.exp(-(dx * dx + dy * dy + dz * dz) / (w * w)); };
const dirN = (x, y, z) => V(x, y, z).normalize();

// ---------------- Texturen ----------------
// Richtung -> UV einer SphereGeometry (u = phi/2π, v = 1 - θ/π)
function dirToCanvas(d, W, H) { const th = Math.acos(clamp(d.y, -1, 1)); let ph = Math.atan2(d.z, -d.x); if (ph < 0) ph += Math.PI * 2; return [ph / (Math.PI * 2) * W, th / Math.PI * H]; }
function skinTexture(base, { stubble = 0, blush = '#e07a6a', underEye = 0.0 } = {}) {
  return canvasTex(1024, 512, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 7000; i++) { const v = (rnd() - 0.5) * 0.025; g.fillStyle = v > 0 ? `rgba(255,230,210,${v})` : `rgba(120,50,40,${-v})`; g.fillRect(rnd() * W, rnd() * H, 3, 3); }
    const blob = (d, r, col, a) => { const [x, y] = dirToCanvas(d, W, H); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    const bl = blush;
    const rgbaOf = hex => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},A)`; };
    blob(dirN(0.5, -0.2, 0.84), 70, rgbaOf(bl), 0.45); blob(dirN(-0.5, -0.2, 0.84), 70, rgbaOf(bl), 0.45);
    blob(dirN(0, -0.12, 1), 40, rgbaOf(bl), 0.35); // Nasenregion
    blob(dirN(0.6, 0.0, -0.8), 60, rgbaOf(bl), 0.2); blob(dirN(-0.6, 0.0, -0.8), 60, rgbaOf(bl), 0.2);
    if (underEye > 0) { blob(dirN(0.36, -0.03, 0.93), 26, 'rgba(120,70,110,A)', underEye); blob(dirN(-0.36, -0.03, 0.93), 26, 'rgba(120,70,110,A)', underEye); }
    if (stubble > 0) {
      for (let i = 0; i < 900; i++) { // weicher Bartschatten
        const d = dirN((rnd() - 0.5) * 1.5, -0.3 - rnd() * 0.7, 0.25 + rnd() * 0.9);
        if (gaussDir(d, dirN(0, -0.43, 0.9), 0.14) > 0.5 || d.y > -0.3 + 0.1 * Math.abs(d.x) * 0) continue;
        if (d.y > -0.33 && Math.abs(d.x) < 0.25) continue;
        const [x, y] = dirToCanvas(d, W, H); const gr = g.createRadialGradient(x, y, 0, x, y, 22); gr.addColorStop(0, `rgba(120,95,80,${0.028 * stubble})`); gr.addColorStop(1, 'rgba(120,95,80,0)'); g.fillStyle = gr; g.fillRect(x - 22, y - 22, 44, 44);
      }
      for (let i = 0; i < 14000; i++) {
        const d = dirN((rnd() - 0.5) * 1.5, -0.32 - rnd() * 0.7, 0.25 + rnd() * 0.9);
        if (gaussDir(d, dirN(0, -0.43, 0.9), 0.14) > 0.5) continue;
        if (d.y > -0.35 && Math.abs(d.x) < 0.25) continue;
        const [x, y] = dirToCanvas(d, W, H); g.fillStyle = `rgba(80,65,55,${stubble * (0.08 + rnd() * 0.12)})`; g.fillRect(x, y, 1, 1);
      }
    }
  });
}
const irisTex = (col, ring) => canvasTex(256, 256, (g, w, h) => {
  const cx = w / 2, cy = h / 2;
  const gr = g.createRadialGradient(cx, cy, 10, cx, cy, 128); gr.addColorStop(0, '#2a2a2a'); gr.addColorStop(0.25, col); gr.addColorStop(0.8, col); gr.addColorStop(0.93, ring); gr.addColorStop(1, ring);
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 128, 0, 7); g.fill();
  for (let i = 0; i < 240; i++) { const a = rnd() * Math.PI * 2, r0 = 34 + rnd() * 10, r1 = 90 + rnd() * 30; g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 1.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a + 0.05) * r1, cy + Math.sin(a + 0.05) * r1); g.stroke(); }
  for (let i = 0; i < 120; i++) { const a = rnd() * Math.PI * 2, r0 = 40, r1 = 110 * rnd(); g.strokeStyle = `rgba(0,0,0,${0.06 + rnd() * 0.1})`; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke(); }
  g.fillStyle = '#060606'; g.beginPath(); g.arc(cx, cy, 36, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(cx + 26, cy - 30, 15, 12, -0.5, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(cx - 22, cy + 26, 6, 0, 7); g.fill();
});
const bumpTex = (draw, repeat) => canvasTex(256, 256, draw, { srgb: false, repeat });
const knitBump = bumpTex((g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 12) {
    for (const s of [-1, 1]) { const gr = g.createLinearGradient(x + 8 + s * 6, y, x + 8, y + 6); gr.addColorStop(0, '#202020'); gr.addColorStop(1, '#f0f0f0'); g.fillStyle = gr;
      g.beginPath(); g.ellipse(x + 8 + s * 3.5, y + 6, 4, 6.5, s * 0.5, 0, 7); g.fill(); }
  }
}, [10, 10]);
const fabricBump = bumpTex((g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = Math.floor(rnd() * 255); g.fillStyle = `rgba(${v},${v},${v},.25)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }, [4, 4]);
const hairBump = bumpTex((g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { const x = rnd() * w; const v = Math.floor(60 + rnd() * 180); g.strokeStyle = `rgba(${v},${v},${v},.6)`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.6, x + 3, h); g.stroke(); } }, [8, 2]);
const rubberBump = bumpTex((g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { const v = 100 + rnd() * 60; g.fillStyle = `rgba(${v},${v},${v},.25)`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, 7); g.fill(); } }, [3, 3]);

// ---------------- Materialien ----------------
export function makeMaterials() {
  const skinMalte = new THREE.MeshPhysicalMaterial({ map: skinTexture('#e4ad8f', { stubble: 0.6, underEye: 0.22 }), roughness: 0.5, sheen: 0.7, sheenColor: new THREE.Color(0xff7a5a), sheenRoughness: 0.55, emissive: 0x1a0805, emissiveIntensity: 0.3, clearcoat: 0.08, clearcoatRoughness: 0.6 });
  const skinDu = new THREE.MeshPhysicalMaterial({ map: skinTexture('#e8b496'), roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color(0xff8a66), sheenRoughness: 0.55, emissive: 0x2a0a05, emissiveIntensity: 0.4 });
  return {
    skinMalte, skinDu,
    lip: new THREE.MeshPhysicalMaterial({ color: 0xc27b6c, roughness: 0.38, sheen: 0.5, sheenColor: new THREE.Color(0xff8070), clearcoat: 0.3, clearcoatRoughness: 0.4 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x3a0d10, roughness: 0.9 }),
    teeth: new THREE.MeshPhysicalMaterial({ color: 0xf6f0e4, roughness: 0.25, clearcoat: 0.6 }),
    tongue: new THREE.MeshStandardMaterial({ color: 0xa8424a, roughness: 0.6 }),
    sclera: new THREE.MeshPhysicalMaterial({ color: 0xece2d6, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.05 }),
    irisMalte: new THREE.MeshStandardMaterial({ map: irisTex('#5b7f9e', '#1f2d3d'), roughness: 0.4 }),
    cornea: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }),
    lash: new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.8 }),
    hairMalte: new THREE.MeshPhysicalMaterial({ color: 0x9c7638, roughness: 0.48, sheen: 1, sheenColor: new THREE.Color(0xffe2a0), sheenRoughness: 0.35, bumpMap: hairBump, bumpScale: 2.0 }),
    brow: new THREE.MeshPhysicalMaterial({ color: 0x6e5126, roughness: 0.7, sheen: 0.6, sheenColor: new THREE.Color(0xd8b070) }),
    glove: new THREE.MeshPhysicalMaterial({ color: 0xffc914, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, bumpMap: rubberBump, bumpScale: 0.6, emissive: 0x000000 }),
    knit: new THREE.MeshPhysicalMaterial({ color: 0x2e5a3f, roughness: 0.92, sheen: 1, sheenColor: new THREE.Color(0x7fb08f), sheenRoughness: 0.7, bumpMap: knitBump, bumpScale: 1.2 }),
    pants: new THREE.MeshPhysicalMaterial({ color: 0x7a7c84, roughness: 0.95, sheen: 0.25, sheenColor: new THREE.Color(0xc0c0cc), sheenRoughness: 0.8, bumpMap: fabricBump, bumpScale: 0.8 }),
    sock: new THREE.MeshPhysicalMaterial({ color: 0xf0eeea, roughness: 0.95, sheen: 0.8, sheenColor: new THREE.Color(0xffffff), bumpMap: knitBump, bumpScale: 0.8 }),
    slide: new THREE.MeshPhysicalMaterial({ color: 0x1d1d22, roughness: 0.45, clearcoat: 0.4 }),
    hoodie: new THREE.MeshPhysicalMaterial({ color: 0x1d5c63, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0x6fb6bd), sheenRoughness: 0.7, bumpMap: fabricBump, bumpScale: 1.0 }),
    hoodieDark: new THREE.MeshStandardMaterial({ color: 0x070a0c, roughness: 1 }),
    jeans: new THREE.MeshPhysicalMaterial({ color: 0x2d3a55, roughness: 0.9, sheen: 0.5, sheenColor: new THREE.Color(0x8090b0), bumpMap: fabricBump, bumpScale: 1 }),
    shoe: new THREE.MeshPhysicalMaterial({ color: 0xeeeeee, roughness: 0.6, clearcoat: 0.2 }),
    nail: new THREE.MeshPhysicalMaterial({ color: 0xf3c9bc, roughness: 0.2, clearcoat: 1 }),
    bracelet: new THREE.MeshPhysicalMaterial({ color: 0x141414, roughness: 0.85, sheen: 0.5, sheenColor: new THREE.Color(0x555555) }),
    silver: new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 1, roughness: 0.22 }),
  };
}

// Stil-Schalter: lp < 1 = Low-Poly (weniger Segmente, für den Retro-Game-Look)
export const STYLE = { lp: 1 };
const LP = n => STYLE.lp >= 1 ? n : Math.max(3, Math.round(n * STYLE.lp));

// ---------------- Limb: biegsamer Schlauch entlang einer Kurve ----------------
export class Limb {
  constructor(mat, { rings = 22, sides = 20, radius = () => 0.05, ref = V(0, 0, 1) } = {}) {
    rings = Math.max(4, LP(rings)); sides = LP(sides); this.rings = rings; this.sides = sides; this.radius = radius; this.ref = ref.clone();
    const n = rings * (sides + 1);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < rings; i++) for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; uv[k * 2] = j / sides; uv[k * 2 + 1] = i / (rings - 1);
      if (i < rings - 1 && j < sides) { const a = k, b = k + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  update(pts) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const n = this.rings, m = this.sides; const P = [], T = [];
    for (let i = 0; i < n; i++) { const s = i / (n - 1); P.push(curve.getPointAt(s)); T.push(curve.getTangentAt(s).normalize()); }
    let N = this.ref.clone().sub(T[0].clone().multiplyScalar(this.ref.dot(T[0]))); if (N.lengthSq() < 1e-6) N = V(1, 0, 0); N.normalize();
    const B = new THREE.Vector3(), d = new THREE.Vector3(), ax = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (i > 0) { ax.crossVectors(T[i - 1], T[i]); const l = ax.length(); if (l > 1e-7) N.applyAxisAngle(ax.divideScalar(l), Math.asin(clamp(l, -1, 1))); }
      B.crossVectors(T[i], N).normalize();
      const s = i / (n - 1);
      for (let j = 0; j <= m; j++) {
        const a = j / m * Math.PI * 2; d.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        const r = this.radius(s, a); const k = (i * (m + 1) + j) * 3;
        this.pos[k] = P[i].x + d.x * r; this.pos[k + 1] = P[i].y + d.y * r; this.pos[k + 2] = P[i].z + d.z * r;
        this.nor[k] = d.x; this.nor[k + 1] = d.y; this.nor[k + 2] = d.z;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}
const tipRound = (s, start = 0.8) => s < start ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((s - start) / (1 - start), 2)));
const baseRound = (s, end = 0.12) => s > end ? 1 : Math.sqrt(Math.max(0.0, 1 - Math.pow((end - s) / end, 2)));

// ---------------- Hand (rechts; links = gespiegelt) ----------------
// Ursprung = Handgelenk. Finger zeigen nach -z, Handfläche nach -y, Daumen nach -x.
export function makeHand(mat, { nails = null, glove = false, scale = 1 } = {}) {
  const g = new THREE.Group(); const S = scale;
  const palmGeo = new THREE.SphereGeometry(1, LP(36), LP(24)); const p = palmGeo.attributes.position; const GW = glove ? 1.12 : 1;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bx = x * 0.044 * GW, by = y * (y > 0 ? 0.019 : 0.016), bz = z * 0.05;
    const kn = y > 0 ? 0.004 * Math.exp(-Math.pow((z + 0.85) / 0.25, 2)) * (0.6 + 0.4 * Math.cos(x * 9)) : 0; // Knöchel
    p.setXYZ(i, bx * S, (by + kn) * S, (bz - 0.052) * S); }
  palmGeo.computeVertexNormals();
  const palm = new THREE.Mesh(palmGeo, mat); palm.castShadow = true; palm.receiveShadow = true; g.add(palm);
  const F = [ // [x, Länge, Radius]
    [-0.027, 0.074, 0.0108], [-0.009, 0.081, 0.0113], [0.009, 0.076, 0.0108], [0.026, 0.06, 0.0095]];
  const fingers = F.map(([x, len, r], fi) => {
    const wr = glove ? (s, a) => 1.2 * r * S * (1 - 0.12 * s) * tipRound(s, 0.74) * baseRound(s, 0.06) * (1 + 0.06 * Math.exp(-Math.pow((s - 0.45) / 0.06, 2)) * (0.5 + 0.5 * Math.sin(a * 5)))
                      : (s, a) => r * S * (1 - 0.18 * s + 0.05 * Math.exp(-Math.pow((s - 0.38) / 0.07, 2)) + 0.04 * Math.exp(-Math.pow((s - 0.7) / 0.06, 2))) * tipRound(s, 0.8) * baseRound(s, 0.06);
    const L = new Limb(mat, { rings: 30, sides: 16, radius: wr, ref: V(0, 1, 0) }); g.add(L.mesh);
    let nail = null; if (nails) { nail = new THREE.Mesh(new THREE.SphereGeometry(1, LP(14), LP(10)), nails); nail.scale.set(r * 0.78 * S, r * 0.25 * S, r * 1.1 * S); g.add(nail); }
    return { x: x * S, len: len * S, L, nail };
  });
  const thumbR = 0.0125;
  const thumb = new Limb(mat, { rings: 30, sides: 16, radius: (s) => (glove ? 1.2 : 1) * thumbR * S * (1.15 - 0.3 * s) * tipRound(s, 0.74) * baseRound(s, 0.05), ref: V(0, 1, 0) }); g.add(thumb.mesh);
  let thumbNail = null; if (nails) { thumbNail = new THREE.Mesh(new THREE.SphereGeometry(1, LP(14), LP(10)), nails); thumbNail.scale.set(thumbR * 0.8 * S, thumbR * 0.25 * S, thumbR * 1.1 * S); g.add(thumbNail); }
  const _m = new THREE.Matrix4(), _up = V(0, 1, 0);
  function placeNail(nail, a, b, r) { if (!nail) return; const dir = b.clone().sub(a).normalize(); const up = V(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();
    nail.position.copy(b).addScaledVector(dir, -r * 0.6).addScaledVector(up, r * 0.62); _m.lookAt(V(0, 0, 0), dir.clone().negate(), up); nail.quaternion.setFromRotationMatrix(_m); }
  function update(curl = 0.2, { point = false, spread = 0, thumbCurl = null } = {}) {
    fingers.forEach((f, i) => {
      const c = (point && i === 0) ? 0.05 : curl;
      const sp = (i - 1.5) * 0.06 * (1 + spread);
      let dir = V(Math.sin(sp), 0, -Math.cos(sp)); const segs = [0.46, 0.3, 0.24].map(k => k * f.len);
      let q = V(f.x, 0.002 * S, -0.092 * S); const pts = [q.clone().add(V(0, 0, 0.022 * S)), q.clone()];
      const angs = [c * 1.35, c * 1.6, c * 1.1];
      for (let k = 0; k < 3; k++) { dir = dir.clone().applyAxisAngle(V(1, 0, 0), -angs[k]); q = q.clone().addScaledVector(dir, segs[k]); pts.push(q.clone()); }
      f.L.update(pts); placeNail(f.nail, pts[pts.length - 2], pts[pts.length - 1], F[i][2] * S);
    });
    const tc = thumbCurl ?? curl;
    let tdir = V(-0.75, -0.25, -0.6).normalize().applyAxisAngle(V(0, 0, 1), -tc * 0.5).applyAxisAngle(V(0, 1, 0), -tc * 0.6);
    let q = V(-0.033 * S, -0.006 * S, -0.03 * S); const tp = [q.clone().add(V(0.012 * S, 0, 0.012 * S)), q.clone()];
    for (const [l, a] of [[0.032, 0.4], [0.026, 0.5]]) { tdir = tdir.clone().applyAxisAngle(V(0, 1, 0), -tc * a); q = q.clone().addScaledVector(tdir, l * S); tp.push(q.clone()); }
    thumb.update(tp); placeNail(thumbNail, tp[tp.length - 2], tp[tp.length - 1], thumbR * S);
  }
  update(0.2);
  return { g, update };
}

// ---------------- Kopf: modellierte Kugel ----------------
export { mulberry32 };
function makeSculptedHead({ HEAD, sculpt, mat, segs = [96, 72] }) {
  const geo = new THREE.SphereGeometry(1, LP(segs[0]), LP(segs[1]));
  const base = geo.attributes.position.array.slice();
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
  const _p = new THREE.Vector3();
  function update(params) {
    const a = geo.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { _p.set(base[i], base[i + 1], base[i + 2]); const q = sculpt(_p, params); a[i] = q.x * HEAD; a[i + 1] = q.y * HEAD; a[i + 2] = q.z * HEAD; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  }
  const surf = (d, params, off = 0) => sculpt(d.clone().normalize(), params).multiplyScalar(HEAD).addScaledVector(d.clone().normalize(), off);
  return { mesh, update, surf };
}

// Gesichts-Bauteile, die auf der Kopfoberfläche sitzen
function makeMouth(head, M, { width = 0.36, y0 = -0.43 }) {
  const grp = new THREE.Group();
  const NX = 28, NY = 6;
  const mk = (mat, ny = NY) => { const g = new THREE.BufferGeometry(); const n = (NX + 1) * (ny + 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const idx = []; for (let j = 0; j < ny; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; grp.add(m); return m; };
  const inner = mk(M.mouth), teeth = mk(M.teeth, 2), tongue = mk(M.tongue, 2), upper = mk(M.lip, 4), lower = mk(M.lip, 4);
  const toSurf = (x, y, off, params) => { const z = Math.sqrt(Math.max(0.04, 1 - x * x - y * y)); return head.surf(V(x, y, z), params, off); };
  function fill(mesh, ny, fn, params) { const a = mesh.geometry.attributes.position.array; let k = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1, v = j / ny; const [x, y, off] = fn(u, v); const p = toSurf(x, y, off, params); a[k++] = p.x; a[k++] = p.y; a[k++] = p.z; }
    mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.computeVertexNormals(); }
  function update(params) {
    const open = params.jaw ?? 0, smile = params.smile ?? 0.3, w = width * (1 + 0.12 * smile - 0.1 * open);
    const yu = u => y0 + 0.018 + smile * 0.07 * u * u - smile * 0.012 + open * 0.012 * (1 - u * u);
    const yl = u => yu(u) - 0.006 - open * 0.15 * Math.pow(1 - u * u, 0.6) + smile * 0.012 * (1 - u * u) * 0;
    fill(inner, NY, (u, v) => [u * w, lerp(yl(u), yu(u), v), 0.0016], params);
    teeth.visible = tongue.visible = open > 0.04;
    fill(teeth, 2, (u, v) => [u * w * 0.82, lerp(yu(u) - 0.035 * Math.min(1, open * 3) * (1 - u * u), yu(u) - 0.002, v), 0.0019], params);
    fill(tongue, 2, (u, v) => [u * w * 0.6, lerp(yl(u) + 0.004, yl(u) + 0.03 * open * (1 - u * u), v), 0.0018], params);
    const lipT = (u, v, top) => { const th = (top ? 0.022 : 0.032) * (1 - Math.pow(Math.abs(u), 2) * 0.9); const y = top ? lerp(yu(u), yu(u) + th, v) : lerp(yl(u) - th, yl(u), v); return [u * w * (1 + 0.04 * (1 - v)), y, 0.0012 + 0.0032 * Math.sin(Math.PI * v) * (1 - u * u)]; };
    fill(upper, 4, (u, v) => lipT(u, v, true), params); fill(lower, 4, (u, v) => lipT(u, v, false), params);
  }
  return { grp, update };
}
function makeEye(M, irisMat, R) {
  const eye = new THREE.Group(); const ball = new THREE.Group(); eye.add(ball);
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(R, LP(32), LP(24)), M.sclera));
  const ir = new THREE.RingGeometry(0.00001, R * 0.6, 64, 12); const ip = ir.attributes.position;
  for (let i = 0; i < ip.count; i++) { const x = ip.getX(i), y = ip.getY(i); const rr = Math.hypot(x, y) / (R * 0.6); ip.setZ(i, Math.sqrt(Math.max(0, R * R - x * x - y * y)) + 0.00025 - 0.0012 * rr * rr * 0); }
  ir.computeVertexNormals(); ball.add(new THREE.Mesh(ir, irisMat));
  const cornea = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, LP(32), LP(16), 0, Math.PI * 2, 0, 0.75), M.cornea); cornea.rotation.x = Math.PI / 2; ball.add(cornea);
  // Lider
  const upper = new THREE.Group(); eye.add(upper);
  upper.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.07, LP(36), LP(14), 0, Math.PI, 0, Math.PI / 2)));
  const lash = new THREE.Mesh(new THREE.TorusGeometry(R * 1.07, R * 0.045, LP(8), LP(40), Math.PI), M.lash); lash.rotation.x = Math.PI / 2; upper.add(lash);
  const lower = new THREE.Group(); eye.add(lower);
  lower.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.055, LP(36), LP(10), 0, Math.PI, Math.PI * 0.64, Math.PI * 0.36)));
  const lash2 = new THREE.Mesh(new THREE.TorusGeometry(R * 1.055 * Math.sin(Math.PI * 0.64), R * 0.022, LP(6), LP(40), Math.PI), M.lash); lash2.scale.z = 0.6; lash2.rotation.x = Math.PI / 2; lash2.position.y = R * 1.055 * Math.cos(Math.PI * 0.64); lower.add(lash2);
  return { eye, ball, upper, lower, setSkin(mat) { const m = mat.clone(); m.side = THREE.DoubleSide; upper.children[0].material = m; lower.children[0].material = m; },
    set({ blink = 0, gazeX = 0, gazeY = 0, squint = 0, lidTop = 0 }) {
      ball.rotation.set(-gazeY * 0.35, gazeX * 0.45, 0);
      upper.rotation.x = lerp(-0.6 - lidTop * 0.15 + gazeY * -0.15, 1.45, blink);
      lower.rotation.x = 0.12 - squint * 0.3 - blink * 0.1;
    } };
}
function tubeAlong(pts, r0, r1, mat, sides = 10) {
  const L = new Limb(mat, { rings: 16, sides, radius: (s) => lerp(r0, r1, s) * tipRound(s, 0.75) * baseRound(s, 0.2) });
  L.update(pts); return L;
}

// ---------------- MALTE ----------------
export function makeMalte(M) {
  const root = new THREE.Group();
  const J = { root };
  const hips = new THREE.Group(); hips.position.y = 0.93; root.add(hips); J.hips = hips;
  for (const s of [1, -1]) { const leg = new THREE.Group(); leg.position.set(0.1 * s, 0, 0); hips.add(leg); const knee = new THREE.Group(); knee.position.y = -0.46; leg.add(knee); const ank = new THREE.Group(); ank.position.y = -0.43; knee.add(ank);
    const k = s > 0 ? 'L' : 'R'; J['leg' + k] = leg; J['knee' + k] = knee; J['ank' + k] = ank;
    // Fuß: Socke + Badelatsche
    const sock = new THREE.Mesh(new THREE.SphereGeometry(1, LP(24), LP(16)), M.sock); sock.scale.set(0.048, 0.04, 0.1); sock.position.set(0, -0.01, 0.055); sock.castShadow = true; ank.add(sock);
    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16, LP(6), LP(16)), M.slide); sole.rotation.x = Math.PI / 2; sole.scale.set(1.05, 1, 0.3); sole.position.set(0, -0.04, 0.06); sole.castShadow = true; ank.add(sole);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, LP(10), LP(24), Math.PI), M.slide); strap.position.set(0, -0.03, 0.07); strap.scale.set(1.05, 0.9, 1.6); ank.add(strap);
  }
  const torso = new THREE.Group(); hips.add(torso); J.torso = torso;
  // Pulli-Körper (Lathe)
  const prof = [[0.0, -0.11], [0.178, -0.105], [0.184, -0.06], [0.176, 0.04], [0.166, 0.16], [0.172, 0.3], [0.186, 0.42], [0.192, 0.49], [0.17, 0.545], [0.12, 0.585], [0.068, 0.6], [0.0, 0.603]].map(([r, y]) => new THREE.Vector2(r, y));
  const bodyG = new THREE.LatheGeometry(prof, LP(64));
  { const bp = bodyG.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); const r = Math.hypot(x, z); if (r < 0.01) continue; const a = Math.atan2(z, x);
      const fold = 0.0045 * Math.sin(y * 48 + Math.sin(a * 3) * 1.5) * smooth(clamp((0.2 - y) / 0.25)) + 0.003 * Math.sin(a * 5 + y * 20) * smooth(clamp((y - 0.25) / 0.2)) * smooth(clamp((0.5 - y) / 0.1));
      const k = (r + fold) / r; bp.setXYZ(i, x * k, y, z * k); } bodyG.computeVertexNormals(); }
  const body = new THREE.Mesh(bodyG, M.knit); body.scale.z = 0.7; body.castShadow = body.receiveShadow = true; torso.add(body);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.02, LP(12), LP(48)), M.knit); hem.rotation.x = Math.PI / 2; hem.scale.y = 0.7; hem.position.y = -0.088; hem.scale.x = 1.1; torso.add(hem);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.024, LP(12), LP(36)), M.knit); collar.rotation.x = Math.PI / 2; collar.position.y = 0.585; torso.add(collar);
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, LP(28), LP(18)), M.pants); pelvis.scale.set(0.15, 0.11, 0.1); pelvis.position.y = -0.02; pelvis.castShadow = true; hips.add(pelvis);
  const chest = new THREE.Group(); chest.position.y = 0.56; torso.add(chest); J.chest = chest;
  for (const s of [1, -1]) {
    const sh = new THREE.Group(); sh.position.set(0.178 * s, -0.045, 0); chest.add(sh);
        const el = new THREE.Group(); el.position.y = -0.31; sh.add(el);
    const wr = new THREE.Group(); wr.position.y = -0.28; el.add(wr);
    // Handschuh: Stulpe + Hand
    const cuffG = new THREE.LatheGeometry([[0.041, 0.07], [0.042, 0.02], [0.046, -0.03], [0.05, -0.062], [0.047, -0.07]].map(([r, y]) => new THREE.Vector2(r, y)), LP(32));
    const cuff = new THREE.Mesh(cuffG, M.glove); cuff.castShadow = true; wr.add(cuff);
    const mirror = new THREE.Group(); mirror.scale.x = s > 0 ? -1 : 1; wr.add(mirror);
    const base = new THREE.Group(); base.rotation.set(-Math.PI / 2, Math.PI / 2, 0, 'YXZ'); base.position.y = -0.055; mirror.add(base);
    const hand = makeHand(M.glove, { glove: true, scale: 1.12 }); base.add(hand.g);
    const k = s > 0 ? 'L' : 'R'; J['sh' + k] = sh; J['el' + k] = el; J['wr' + k] = wr; J['hand' + k] = hand;
  }
  // Gliedmaßen als biegsame Schläuche (im root-Raum)
  const sleeve = (s, a) => baseRound(s, 0.1) * (0.064 - 0.016 * s + 0.004 * Math.exp(-Math.pow((s - 0.5) / 0.08, 2)) * Math.sin(a * 3 + 1)) * (1 + 0.05 * Math.exp(-Math.pow((s - 0.9) / 0.06, 2)) * (0.6 + 0.4 * Math.sin(a * 6)));
  const legR = (s, a) => baseRound(s, 0.06) * (0.074 - 0.012 * s + 0.006 * Math.exp(-Math.pow((s - 0.92) / 0.05, 2)) * (0.5 + 0.5 * Math.sin(a * 4 + s * 30)) + 0.003 * Math.exp(-Math.pow((s - 0.5) / 0.05, 2)) * Math.sin(a * 2)) ;
  J.armLimbL = new Limb(M.knit, { rings: 26, sides: 24, radius: sleeve, ref: V(0, 0, 1) }); J.armLimbR = new Limb(M.knit, { rings: 26, sides: 24, radius: sleeve, ref: V(0, 0, 1) });
  J.legLimbL = new Limb(M.pants, { rings: 26, sides: 24, radius: legR, ref: V(0, 0, 1) }); J.legLimbR = new Limb(M.pants, { rings: 26, sides: 24, radius: legR, ref: V(0, 0, 1) });
  J.neck = new Limb(M.skinMalte, { rings: 8, sides: 20, radius: (s) => 0.052 - 0.006 * s, ref: V(0, 0, 1) });
  for (const L of [J.armLimbL, J.armLimbR, J.legLimbL, J.legLimbR, J.neck]) root.add(L.mesh);
  // ---- Kopf ----
  const headJ = new THREE.Group(); headJ.position.y = 0.06; chest.add(headJ); J.head = headJ;
  const HEAD = 0.158;
  const EYE_D = [dirN(0.37, 0.1, 0.92), dirN(-0.37, 0.1, 0.92)];
  const sculpt = (p, P = {}) => {
    const jaw = P.jaw ?? 0, smile = P.smile ?? 0.3;
    const q = V(p.x * 0.9, p.y * (p.y < 0 ? 0.97 : 1.07), p.z * 0.96);
    const low = smooth(clamp((-p.y - 0.12) / 0.9));
    q.x *= 1 - 0.16 * low; q.z += 0.05 * low * Math.max(0, p.z);
    // Kinn
    q.addScaledVector(p, 0.05 * gaussDir(p, dirN(0, -0.8, 0.6), 0.3));
    // Wangen (heben sich beim Lächeln)
    for (const s of [1, -1]) {
      q.addScaledVector(p, (0.06 + 0.035 * smile) * gaussDir(p, dirN(0.52 * s, -0.2 + 0.08 * smile, 0.82), 0.27));
      q.addScaledVector(p, -0.085 * gaussDir(p, dirN(0.37 * s, 0.1, 0.92), 0.16)); // Augenhöhle
      q.addScaledVector(p, 0.035 * gaussDir(p, dirN(0.36 * s, 0.31, 0.88), 0.18)); // Brauenbogen
      q.addScaledVector(p, 0.022 * gaussDir(p, dirN(0.36 * s, -0.07, 0.93), 0.08)); // Tränensäcke
      q.addScaledVector(p, -0.012 * smile * gaussDir(p, dirN(0.3 * s, -0.36, 0.9), 0.06)); // Lachfalte
    }
    q.addScaledVector(p, 0.05 * gaussDir(p, dirN(0, 0.3, -0.9), 0.55)); // Hinterkopf
    q.addScaledVector(p, -0.012 * gaussDir(p, dirN(0, -0.4, 0.9), 0.12)); // Mundlinie
    // Nase: Rücken + Spitze + Nasenflügel, direkt modelliert
    if (p.z > 0.6) {
      const ny = p.y, nx = p.x;
      const ridge = Math.exp(-Math.pow(nx / 0.06, 2)) * smooth(clamp((0.2 - ny) / 0.3)) * smooth(clamp((ny + 0.19) / 0.06));
      q.addScaledVector(p, 0.17 * ridge * (0.35 + 0.65 * smooth(clamp((0.15 - ny) / 0.3))));
      q.addScaledVector(p, 0.12 * gaussDir(p, dirN(0, -0.13, 1), 0.07));
      for (const s of [1, -1]) q.addScaledVector(p, 0.065 * gaussDir(p, dirN(0.075 * s, -0.16, 1), 0.05));
      q.addScaledVector(p, -0.025 * gaussDir(p, dirN(0, -0.215, 1), 0.04)); // Nasenlöcher-Schatten / Philtrum
    }
    // Kiefer öffnen
    if (jaw > 0 && p.y < -0.39 && p.z > 0) { const w = smooth(clamp((-0.39 - p.y) / 0.2)) * smooth(clamp(p.z / 0.5)); q.y -= jaw * 0.13 * w; q.z -= jaw * 0.02 * w; }
    return q;
  };
  const head = makeSculptedHead({ HEAD, sculpt, mat: M.skinMalte, segs: [160, 120] });
  const hc = new THREE.Group(); hc.position.y = 0.165; headJ.add(hc); J.headCenter = hc;
  hc.add(head.mesh);
  // Ohren
  for (const s of [1, -1]) { const ear = new THREE.Group(); const e = new THREE.Mesh(new THREE.SphereGeometry(1, LP(24), LP(16)), M.skinMalte); e.scale.set(0.014, 0.036, 0.026); ear.add(e);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, LP(8), LP(24), Math.PI * 1.4), M.skinMalte); rim.rotation.set(0, Math.PI / 2, Math.PI * 0.3); rim.scale.set(1, 1.5, 1); rim.position.x = 0.004 * s; ear.add(rim);
    ear.position.set(0.136 * s, -0.005, -0.01); ear.rotation.y = 0.25 * s; hc.add(ear); }
  // Augen
  const eyeR = 0.031;
  J.eyes = EYE_D.map(d => { const e = makeEye(M, M.irisMalte, eyeR); e.setSkin(M.skinMalte); hc.add(e.eye); e.dir = d; return e; });
  // Brauen
  J.brows = [1, -1].map(s => { const L = new Limb(M.brow, { rings: 16, sides: 10, radius: (t) => lerp(0.0062, 0.0032, t) * tipRound(t, 0.7) * baseRound(t, 0.25) }); L.mesh.scale.set(1, 1, 1); hc.add(L.mesh); L.side = s; return L; });
  // Mund
  const mouth = makeMouth(head, M, { width: 0.29, y0: -0.395 }); hc.add(mouth.grp);
  // Haare
  const hairGeo = new THREE.SphereGeometry(1, LP(160), LP(90), 0, Math.PI * 2, 0, Math.PI * 0.7); const hairBase = hairGeo.attributes.position.array.slice();
  const hair = new THREE.Mesh(hairGeo, M.hairMalte); hair.castShadow = true; hc.add(hair);
  const bun = new THREE.Group(); hc.add(bun);
  { const bg = new THREE.SphereGeometry(0.062, LP(40), LP(30)); const bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const v = V(bp.getX(i), bp.getY(i), bp.getZ(i)); const a = Math.atan2(v.z, v.x); const k = 1 + 0.07 * Math.sin(a * 3 + v.y * 90) ; v.multiplyScalar(k); bp.setXYZ(i, v.x, v.y * 0.85, v.z); }
    bg.computeVertexNormals(); const b = new THREE.Mesh(bg, M.hairMalte); b.castShadow = true; bun.add(b);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, LP(8), LP(24)), M.slide); tie.rotation.x = Math.PI / 2 + 0.5; tie.position.y = -0.035; bun.add(tie); }
  // Strähnen: verjüngte Locken über der Schale -> unordentlicher Look
  const lockR = mulberry32(77); const locks = new THREE.Group(); hc.add(locks);
  { const P0 = { jaw: 0, smile: 0.3 };
    const onHead = (d, off) => sculpt(d.clone().normalize(), P0).multiplyScalar(HEAD).addScaledVector(d.clone().normalize(), off);
    for (let i = 0; i < 46; i++) {
      // Start nahe Scheitel/Dutt, Ziel Richtung Stirn/Seiten/Nacken
      const az = lockR() * Math.PI * 2; const front = Math.cos(az) > 0.3; 
      const d0 = dirN(Math.sin(az) * 0.25, 0.92, Math.cos(az) * 0.25 - 0.1);
      const el = front ? 0.38 + lockR() * 0.12 : 0.05 + lockR() * 0.3;
      const d2 = dirN(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      if (d2.z > 0.55 && Math.abs(d2.x) < 0.45 && d2.y < 0.5) d2.y = 0.5; // nicht ins Gesicht
      const d1 = d0.clone().lerp(d2, 0.5).normalize();
      const th = 0.011 + lockR() * 0.009;
      const pts = [onHead(d0, 0.006), onHead(d1, 0.02 + lockR() * 0.008), onHead(d2, 0.016), onHead(d2.clone().add(V((lockR() - 0.5) * 0.1, -0.12, 0)), 0.008 + lockR() * 0.008)];
      const L = new Limb(M.hairMalte, { rings: 14, sides: 9, radius: (t, a) => th * (1 - 0.85 * t) * baseRound(t, 0.12) * (1 + 0.25 * Math.cos(a * 2)), ref: d1 });
      L.update(pts); L.mesh.castShadow = true; locks.add(L.mesh);
    } }
  function updateHair(P) {
    const a = hairGeo.attributes.position.array; const p = new THREE.Vector3();
    for (let i = 0; i < a.length; i += 3) { p.set(hairBase[i], hairBase[i + 1], hairBase[i + 2]);
      const th = Math.acos(clamp(p.y, -1, 1)); const front = Math.max(0, p.z) * (1 - Math.abs(p.x) * 0.6);
      const side = Math.abs(p.x); const thMax = lerp(lerp(Math.PI * 0.6, Math.PI * 0.52, side), Math.PI * 0.27, smooth(clamp(front * 1.3)));
      const inside = th > thMax ? smooth(clamp((th - thMax) / 0.09)) : 0;
      const ph = Math.atan2(p.z, p.x); const groove = Math.pow(0.5 + 0.5 * Math.sin(ph * 26 + th * 5), 2.2);
      const q = sculpt(p, P); const off = (0.012 + 0.012 * groove * (1 - inside) + 0.012 * Math.max(0, p.y)) * (1 - inside) - 0.02 * inside;
      q.multiplyScalar(HEAD).addScaledVector(p, off);
      a[i] = q.x; a[i + 1] = q.y; a[i + 2] = q.z; }
    hairGeo.attributes.position.needsUpdate = true; hairGeo.computeVertexNormals();
    const top = sculpt(dirN(0, 0.75, -0.66), P).multiplyScalar(HEAD + 0.02); bun.position.copy(top).add(V(0, 0.045, -0.01));
  }
  // Gesichtsteile positionieren
  function placeFace(P) {
    J.eyes.forEach(e => { e.eye.position.copy(head.surf(e.dir, P, 0)).addScaledVector(e.dir, -eyeR * 0.62); });
    const browUp = P.brow ?? 0;
    J.brows.forEach(L => { const s = L.side; const pts = [];
      for (let k = 0; k < 5; k++) { const t = k / 4; const x = lerp(0.16, 0.52, t) * s; const y = 0.3 + browUp * 0.06 + 0.05 * Math.sin(Math.PI * (t * 0.9 + 0.05)) - (P.furrow ?? 0) * 0.05 * (1 - t);
        pts.push(head.surf(V(x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))), P, 0.007)); }
      L.update(pts); });
  }
  J.face = { head, mouth, updateHair, placeFace };
  J.params = { jaw: 0, smile: 0.3, brow: 0 };
  return J;
}

// Nach dem Posen: Gliedmaßen + Gesicht neu aufbauen
const _a = new THREE.Vector3();
export function updateMalteGeometry(J, P) {
  J.root.updateMatrixWorld(true);
  const loc = (obj, off = V(0, 0, 0)) => { _a.copy(off); obj.localToWorld(_a); return J.root.worldToLocal(_a.clone()); };
  for (const k of ['L', 'R']) {
    const sh = loc(J['sh' + k]), el = loc(J['el' + k]), wr = loc(J['wr' + k], V(0, 0.03, 0));
    const inS = loc(J.chest, V((k === 'L' ? 1 : -1) * 0.12, -0.04, 0));
    J['armLimb' + k].update([inS, sh, sh.clone().lerp(el, 0.5), el, el.clone().lerp(wr, 0.5), wr]);
    const hip = loc(J['leg' + k], V(-0.02 * (k === 'L' ? 1 : -1), 0.07, 0)), h0 = loc(J['leg' + k]), kn = loc(J['knee' + k]), an = loc(J['ank' + k], V(0, 0.02, 0));
    J['legLimb' + k].update([hip, h0, h0.clone().lerp(kn, 0.5), kn, kn.clone().lerp(an, 0.5), an]);
  }
  const n0 = loc(J.chest, V(0, -0.02, -0.01)), n1 = loc(J.head, V(0, 0.07, 0.0));
  J.neck.update([n0, n0.clone().lerp(n1, 0.5), n1]);
  const fp = { jaw: P.jaw, smile: P.smile, brow: P.brow, furrow: P.furrow };
  J.face.head.update(fp); J.face.mouth.update(fp); J.face.placeFace(fp); J.face.updateHair(fp);
}

// ---------------- DU in 3rd Person (gehockt, Kapuze auf) ----------------
export function makeDuCrouch(M) {
  const root = new THREE.Group(); const D = { root };
  const prof = [[0.0, -0.03], [0.15, -0.02], [0.17, 0.08], [0.175, 0.22], [0.185, 0.34], [0.16, 0.44], [0.1, 0.5], [0.0, 0.51]].map(([r, y]) => new THREE.Vector2(r, y));
  const hips = new THREE.Group(); hips.position.y = 0.42; root.add(hips);
  const torso = new THREE.Group(); torso.rotation.x = 0.55; hips.add(torso); D.torso = torso;
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, LP(40)), M.hoodie); body.scale.z = 0.8; body.castShadow = true; torso.add(body);
  const head = new THREE.Group(); head.position.y = 0.58; torso.add(head); D.head = head;
  const hoodG = new THREE.SphereGeometry(0.14, LP(40), LP(30)); const hp = hoodG.attributes.position;
  for (let i = 0; i < hp.count; i++) { const v = V(hp.getX(i), hp.getY(i), hp.getZ(i)); const f = v.z > 0.06 ? -0.03 * smooth(clamp((v.z - 0.06) / 0.08)) : 0; v.z += f; v.y *= 1.1; v.x *= 1 + 0.02 * Math.sin(v.y * 60); hp.setXYZ(i, v.x, v.y, v.z); }
  hoodG.computeVertexNormals(); const hood = new THREE.Mesh(hoodG, M.hoodie); hood.castShadow = true; head.add(hood);
  const hole = new THREE.Mesh(new THREE.SphereGeometry(0.098, LP(24), LP(18)), M.hoodieDark); hole.position.z = 0.04; hole.scale.set(1, 1.15, 0.9); head.add(hole);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.022, LP(12), LP(36)), M.hoodie); rim.position.z = 0.085; rim.scale.y = 1.15; head.add(rim);
  const limbs = [];
  for (const s of [1, -1]) {
    const thigh = new Limb(M.jeans, { rings: 18, sides: 18, radius: (t) => 0.075 - 0.012 * t });
    thigh.update([V(0.1 * s, 0.42, 0.0), V(0.11 * s, 0.46, 0.18), V(0.12 * s, 0.44, 0.33)]); root.add(thigh.mesh);
    const shin = new Limb(M.jeans, { rings: 18, sides: 18, radius: (t) => 0.064 - 0.01 * t + 0.006 * Math.exp(-Math.pow((t - 0.9) / 0.06, 2)) });
    shin.update([V(0.12 * s, 0.44, 0.33), V(0.125 * s, 0.24, 0.36), V(0.125 * s, 0.07, 0.34)]); root.add(shin.mesh);
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.15, LP(8), LP(16)), M.shoe); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1, 1, 0.8); shoe.position.set(0.125 * s, 0.045, 0.4); shoe.castShadow = true; root.add(shoe);
    const arm = new Limb(M.hoodie, { rings: 18, sides: 18, radius: (t) => 0.06 - 0.012 * t });
    arm.update([V(0.18 * s, 0.4, 0.0), V(0.2 * s, 0.25, 0.1), V(0.11 * s, 0.22, 0.32)]); torso.add(arm.mesh);
  }
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshStandardMaterial({ color: 0xf3ecd6, side: THREE.DoubleSide, roughness: 0.9 })); note.position.set(0, 0.25, 0.36); note.rotation.x = -0.6; torso.add(note);
  return D;
}

// ---------------- POV-Hand (Kamera-Raum) ----------------
export function makePovHand(M, left) {
  const g = new THREE.Group();
  const sleeve = new Limb(M.hoodie, { rings: 22, sides: 24, radius: (s, a) => (0.048 + 0.008 * s) * (1 + 0.05 * Math.exp(-Math.pow(s / 0.1, 2)) * (0.6 + 0.4 * Math.sin(a * 7)) + 0.012 * Math.sin(a * 3 + s * 9) * s), ref: V(0, 1, 0) });
  sleeve.update([V(0, 0, 0.01), V(0, -0.005, 0.12), V(0, -0.03, 0.26), V(0, -0.07, 0.4)]); g.add(sleeve.mesh);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.012, LP(12), LP(32)), M.hoodie); cuff.position.z = 0.012; g.add(cuff);
  const wrist = new Limb(M.skinDu, { rings: 10, sides: 22, radius: (s) => 0.031 + 0.006 * s, ref: V(0, 1, 0) }); wrist.update([V(0, 0, 0.03), V(0, 0, 0.0), V(0, 0, -0.02)]); g.add(wrist.mesh);
  const mirror = new THREE.Group(); mirror.scale.x = left ? -1 : 1; g.add(mirror);
  const hand = makeHand(M.skinDu, { nails: M.nail }); hand.g.position.z = -0.008; mirror.add(hand.g);
  if (left) {
    const tg = new THREE.TorusGeometry(0.036, 0.0055, LP(10), LP(64)); const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const v = V(tp.getX(i), tp.getY(i), tp.getZ(i)); const a = Math.atan2(v.y, v.x); const k = 1 + 0.06 * Math.sin(a * 40); v.x *= k; v.y *= k; tp.setXYZ(i, v.x, v.y, v.z); }
    tg.computeVertexNormals(); const br = new THREE.Mesh(tg, M.bracelet); br.position.z = 0.004; g.add(br);
    const sh = new THREE.Shape(); sh.absarc(0, 0, 0.009, Math.PI * 0.25, Math.PI * 1.75, false); sh.absarc(0.004, 0, 0.007, Math.PI * 1.65, Math.PI * 0.35, true);
    const moon = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0018, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2 }), M.silver);
    moon.position.set(0, -0.046, 0.006); moon.rotation.z = -Math.PI / 2; g.add(moon);
  }
  return { g, hand };
}

// ================= HILDE (Kühlschrank-Story) =================
// ~75 Jahre, rund, Lockenwickler, Brille an Kette, geblümte Kittelschürze, rosa Plüsch-Hausschuhe.
function floralTex() {
  return canvasTex(1024, 1024, (g, W, H) => {
    g.fillStyle = '#3f5fa8'; g.fillRect(0, 0, W, H);
    const r = mulberry32(5);
    const flower = (x, y, s, col) => { g.fillStyle = col; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.42, s * 0.3, a, 0, 7); g.fill(); }
      g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(x, y, s * 0.24, 0, 7); g.fill(); };
    for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H; g.strokeStyle = '#2f7d4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y + 10, x + 30 * (r() - 0.5) + 10, y + 34); g.stroke(); }
    for (let i = 0; i < 230; i++) flower(r() * W, r() * H, 16 + r() * 16, ['#f6f2ea', '#ff8fb1', '#ffb3c8', '#f6f2ea'][i % 4]);
  }, { repeat: [3, 3] });
}
function wrinkleSkin(base) {
  return canvasTex(1024, 512, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { const v = (rnd() - 0.5) * 0.03; g.fillStyle = v > 0 ? `rgba(255,235,220,${v})` : `rgba(120,60,50,${-v})`; g.fillRect(rnd() * W, rnd() * H, 3, 3); }
    const rgba = (n, a) => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
    const blob = (d, rad, n, a) => { const [x, y] = dirToCanvas(d, W, H); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, rgba(n, a)); gr.addColorStop(1, rgba(n, 0)); g.fillStyle = gr; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); };
    for (const s of [1, -1]) { blob(dirN(0.5 * s, -0.2, 0.84), 80, 0xe8707a, 0.55); blob(dirN(0.36 * s, -0.05, 0.93), 26, 0x8a5a6a, 0.25); }
    blob(dirN(0, -0.12, 1), 40, 0xe07a6a, 0.3);
    // Falten: Stirn, Krähenfüße, Nasolabial
    g.strokeStyle = 'rgba(120,60,55,0.35)'; g.lineWidth = 2.2;
    const line = (pts) => { g.beginPath(); pts.forEach((d, i) => { const [x, y] = dirToCanvas(d, W, H); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    for (let k = 0; k < 3; k++) { const y = 0.46 + k * 0.07; line([dirN(-0.4, y, 0.85), dirN(-0.15, y + 0.02, 0.95), dirN(0.15, y + 0.02, 0.95), dirN(0.4, y, 0.85)]); }
    for (const s of [1, -1]) for (let k = -1; k <= 1; k++) line([dirN(0.6 * s, 0.1 + k * 0.05, 0.78), dirN(0.68 * s, 0.1 + k * 0.08, 0.7)]);
    for (const s of [1, -1]) line([dirN(0.16 * s, -0.2, 0.97), dirN(0.26 * s, -0.33, 0.92), dirN(0.3 * s, -0.46, 0.84)]);
  });
}
export function makeHildeMaterials(M) {
  const skin = new THREE.MeshPhysicalMaterial({ map: wrinkleSkin('#eebfa6'), roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xff8a70), sheenRoughness: 0.6, emissive: 0x220a06, emissiveIntensity: 0.3 });
  return {
    skin,
    apron: new THREE.MeshPhysicalMaterial({ map: floralTex(), roughness: 0.75, sheen: 0.4, sheenColor: new THREE.Color(0xbfd0ff), bumpMap: fabricBump, bumpScale: 0.6 }),
    piping: new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: 0.7 }),
    blouse: new THREE.MeshPhysicalMaterial({ color: 0xc9a8d8, roughness: 0.85, sheen: 0.8, sheenColor: new THREE.Color(0xf0dcff), bumpMap: fabricBump, bumpScale: 0.8 }),
    tights: new THREE.MeshPhysicalMaterial({ color: 0xd9a98e, roughness: 0.6, sheen: 0.5, sheenColor: new THREE.Color(0xffd0b8) }),
    slipper: new THREE.MeshPhysicalMaterial({ color: 0xff8fc0, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xffd6ea), sheenRoughness: 0.9, bumpMap: knitBump, bumpScale: 2 }),
    hair: new THREE.MeshPhysicalMaterial({ color: 0xc9c3cf, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0xf4eeff), sheenRoughness: 0.4, bumpMap: hairBump, bumpScale: 2.5 }),
    curler: new THREE.MeshPhysicalMaterial({ color: 0xff5fa2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
    curler2: new THREE.MeshPhysicalMaterial({ color: 0x5fc8ff, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
    frame: new THREE.MeshPhysicalMaterial({ color: 0x8a2d4a, roughness: 0.3, clearcoat: 1 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.12, clearcoat: 1, depthWrite: false }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9b05a, metalness: 1, roughness: 0.3 }),
    lip: new THREE.MeshPhysicalMaterial({ color: 0xd2607a, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    iris: new THREE.MeshStandardMaterial({ map: irisTex('#6d8a6a', '#2a3a2a'), roughness: 0.4 }),
    brow: new THREE.MeshPhysicalMaterial({ color: 0xa79fa8, roughness: 0.7 }),
  };
}
export function makeHilde(M0, H) {
  const M = { ...M0, lip: H.lip };
  const root = new THREE.Group(); const J = { root };
  const hips = new THREE.Group(); hips.position.y = 0.86; root.add(hips); J.hips = hips;
  for (const s of [1, -1]) { const leg = new THREE.Group(); leg.position.set(0.095 * s, 0, 0); hips.add(leg); const knee = new THREE.Group(); knee.position.y = -0.43; leg.add(knee); const ank = new THREE.Group(); ank.position.y = -0.4; knee.add(ank);
    const k = s > 0 ? 'L' : 'R'; J['leg' + k] = leg; J['knee' + k] = knee; J['ank' + k] = ank;
    // Plüsch-Hausschuh mit Bommel
    const sg = new THREE.SphereGeometry(1, LP(28), LP(18)); const sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const v = V(sp.getX(i), sp.getY(i), sp.getZ(i)); const f = 1 + 0.05 * Math.sin(v.x * 40) * Math.sin(v.z * 37) * Math.sin(v.y * 31); sp.setXYZ(i, v.x * f, v.y * f, v.z * f); }
    sg.computeVertexNormals();
    const sl = new THREE.Mesh(sg, H.slipper); sl.scale.set(0.068, 0.05, 0.125); sl.position.set(0, -0.025, 0.05); sl.castShadow = true; ank.add(sl);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, LP(18), LP(14)), H.slipper); pom.position.set(0, 0.025, 0.13); pom.scale.set(1, 0.8, 1); ank.add(pom);
  }
  const torso = new THREE.Group(); hips.add(torso); J.torso = torso;
  // Kittelschürze: rundlicher Oberkörper
  const prof = [[0.0, -0.11], [0.215, -0.105], [0.235, -0.04], [0.245, 0.06], [0.236, 0.16], [0.216, 0.25], [0.222, 0.33], [0.232, 0.39], [0.215, 0.46], [0.18, 0.515], [0.125, 0.55], [0.07, 0.565], [0.0, 0.568]].map(([r, y]) => new THREE.Vector2(r, y));
  const bodyG = new THREE.LatheGeometry(prof, LP(64));
  const body = new THREE.Mesh(bodyG, H.apron); body.scale.z = 0.8; body.castShadow = body.receiveShadow = true; torso.add(body);
  // Rock der Kittelschürze (am Becken, damit er beim Vorbeugen nicht mitkippt)
  const skirtG = new THREE.LatheGeometry([[0.24, -0.49], [0.262, -0.47], [0.255, -0.4], [0.242, -0.25], [0.228, -0.1], [0.215, 0.0], [0.0, 0.0]].map(([r, y]) => new THREE.Vector2(r, y)), LP(64));
  { const p = skirtG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x); const k = 1 + 0.03 * Math.sin(a * 9) * smooth(clamp(-y / 0.45)); p.setXYZ(i, x * k, y, z * k); } skirtG.computeVertexNormals(); }
  const skirt = new THREE.Mesh(skirtG, H.apron); skirt.position.y = -0.06; skirt.scale.z = 0.82; skirt.castShadow = skirt.receiveShadow = true; hips.add(skirt);
  const hemS = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, LP(8), LP(64)), H.piping); hemS.rotation.x = Math.PI / 2; hemS.scale.y = 0.82; hemS.position.y = -0.535; hips.add(hemS);
  // Taschen + Knopfleiste
  for (const s of [1, -1]) { const pk = new THREE.Mesh(new RoundedPocket(), H.apron); pk.position.set(0.11 * s, -0.17, 0.205); pk.rotation.y = 0.3 * s; hips.add(pk);
    const pe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.012, 0.012), H.piping); pe.position.set(0.11 * s, -0.115, 0.212); pe.rotation.y = 0.3 * s; hips.add(pe); }
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.011, LP(12), LP(8)), H.piping); b.position.set(0, 0.45 - i * 0.1, 0); b.scale.z = 0.5; torso.add(b); J['btn' + i] = b; }
  // Knöpfe auf die Oberfläche setzen
  for (let i = 0; i < 6; i++) { const y = 0.45 - i * 0.1; let r = 0.2; for (let k = 0; k < prof.length - 1; k++) if (y >= prof[k].y && y <= prof[k + 1].y) { r = lerp(prof[k].x, prof[k + 1].x, (y - prof[k].y) / (prof[k + 1].y - prof[k].y)); } J['btn' + i].position.z = r * 0.8 + 0.004; }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, LP(12), LP(36)), H.piping); collar.rotation.x = Math.PI / 2; collar.position.y = 0.56; torso.add(collar);
  const chest = new THREE.Group(); chest.position.y = 0.54; torso.add(chest); J.chest = chest;
  for (const s of [1, -1]) {
    const sh = new THREE.Group(); sh.position.set(0.19 * s, -0.05, 0); chest.add(sh);
    const el = new THREE.Group(); el.position.y = -0.26; sh.add(el);
    const wr = new THREE.Group(); wr.position.y = -0.23; el.add(wr);
    const mirror = new THREE.Group(); mirror.scale.x = s > 0 ? -1 : 1; wr.add(mirror);
    const base = new THREE.Group(); base.rotation.set(-Math.PI / 2, Math.PI / 2, 0, 'YXZ'); base.position.y = 0.012; mirror.add(base);
    const hand = makeHand(H.skin, { nails: H.lip, scale: 1.12 }); base.add(hand.g);
    const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.07, LP(6), LP(18)), H.skin); wrist.position.y = -0.0; wrist.scale.z = 0.8; wrist.castShadow = true; wr.add(wrist);
    const cuffB = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.012, LP(8), LP(24)), H.blouse); cuffB.rotation.x = Math.PI / 2; cuffB.position.y = 0.045; wr.add(cuffB);
    const k = s > 0 ? 'L' : 'R'; J['sh' + k] = sh; J['el' + k] = el; J['wr' + k] = wr; J['hand' + k] = hand;
  }
  const sleeve = (s, a) => baseRound(s, 0.1) * (0.078 - 0.03 * s) * (1 + 0.04 * Math.sin(a * 4 + s * 14));
  const legR = (s) => baseRound(s, 0.06) * (0.072 - 0.024 * s + 0.012 * Math.exp(-Math.pow((s - 0.35) / 0.2, 2)));
  J.armLimbL = new Limb(H.blouse, { rings: 26, sides: 24, radius: sleeve }); J.armLimbR = new Limb(H.blouse, { rings: 26, sides: 24, radius: sleeve });
  J.legLimbL = new Limb(H.tights, { rings: 26, sides: 24, radius: legR }); J.legLimbR = new Limb(H.tights, { rings: 26, sides: 24, radius: legR });
  J.neck = new Limb(H.skin, { rings: 8, sides: 20, radius: (s) => 0.066 - 0.006 * s });
  for (const L of [J.armLimbL, J.armLimbR, J.legLimbL, J.legLimbR, J.neck]) root.add(L.mesh);
  // ---- Kopf: rund, weiche Wangen, kleine Knubbelnase, leichtes Doppelkinn ----
  const headJ = new THREE.Group(); headJ.position.y = 0.0; chest.add(headJ); J.head = headJ;
  const HEAD = 0.152;
  const EYE_D = [dirN(0.36, 0.1, 0.93), dirN(-0.36, 0.1, 0.93)];
  const sculpt = (p, P = {}) => {
    const jaw = P.jaw ?? 0, smile = P.smile ?? 0.4;
    const q = V(p.x * 0.97, p.y * (p.y < 0 ? 0.95 : 1.0), p.z * 0.97);
    const low = smooth(clamp((-p.y - 0.2) / 0.8));
    q.x *= 1 + 0.06 * low; // Hängebäckchen
    q.addScaledVector(p, 0.06 * gaussDir(p, dirN(0, -0.85, 0.5), 0.28)); // Doppelkinn
    for (const s of [1, -1]) {
      q.addScaledVector(p, (0.085 + 0.04 * smile) * gaussDir(p, dirN(0.5 * s, -0.22 + 0.08 * smile, 0.83), 0.3));
      q.addScaledVector(p, -0.07 * gaussDir(p, dirN(0.36 * s, 0.1, 0.93), 0.15));
      q.addScaledVector(p, 0.02 * gaussDir(p, dirN(0.36 * s, 0.3, 0.88), 0.18));
      q.addScaledVector(p, 0.03 * gaussDir(p, dirN(0.36 * s, -0.08, 0.93), 0.08)); // Tränensäcke
      q.addScaledVector(p, -0.016 * smile * gaussDir(p, dirN(0.3 * s, -0.36, 0.9), 0.06));
    }
    q.addScaledVector(p, -0.012 * gaussDir(p, dirN(0, -0.4, 0.9), 0.12));
    if (p.z > 0.6) {
      const ridge = Math.exp(-Math.pow(p.x / 0.07, 2)) * smooth(clamp((0.12 - p.y) / 0.25)) * smooth(clamp((p.y + 0.18) / 0.06));
      q.addScaledVector(p, 0.1 * ridge);
      q.addScaledVector(p, 0.15 * gaussDir(p, dirN(0, -0.12, 1), 0.085)); // Knubbelnase
      for (const s of [1, -1]) q.addScaledVector(p, 0.07 * gaussDir(p, dirN(0.085 * s, -0.15, 1), 0.055));
      q.addScaledVector(p, -0.025 * gaussDir(p, dirN(0, -0.215, 1), 0.04));
    }
    if (jaw > 0 && p.y < -0.39 && p.z > 0) { const w = smooth(clamp((-0.39 - p.y) / 0.2)) * smooth(clamp(p.z / 0.5)); q.y -= jaw * 0.12 * w; q.z -= jaw * 0.02 * w; }
    return q;
  };
  const head = makeSculptedHead({ HEAD, sculpt, mat: H.skin, segs: [160, 120] });
  const hc = new THREE.Group(); hc.position.y = 0.17; headJ.add(hc); J.headCenter = hc; hc.add(head.mesh);
  for (const s of [1, -1]) { const ear = new THREE.Group(); const e = new THREE.Mesh(new THREE.SphereGeometry(1, LP(24), LP(16)), H.skin); e.scale.set(0.015, 0.04, 0.027); ear.add(e);
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.008, LP(12), LP(8)), H.piping); pearl.position.set(0.004 * s, -0.035, 0.005); ear.add(pearl);
    ear.position.set(0.14 * s, -0.01, -0.01); ear.rotation.y = 0.25 * s; hc.add(ear); }
  const eyeR = 0.029;
  J.eyes = EYE_D.map(d => { const e = makeEye(M, H.iris, eyeR); e.setSkin(H.skin); hc.add(e.eye); e.dir = d; return e; });
  J.brows = [1, -1].map(s => { const L = new Limb(H.brow, { rings: 16, sides: 10, radius: (t) => lerp(0.005, 0.0028, t) * tipRound(t, 0.7) * baseRound(t, 0.25) }); hc.add(L.mesh); L.side = s; return L; });
  const mouth = makeMouth(head, M, { width: 0.27, y0: -0.4 }); hc.add(mouth.grp);
  // Brille (große runde Gläser) + Goldkette
  const glasses = new THREE.Group(); hc.add(glasses); J.glasses = glasses;
  const rimG = new THREE.TorusGeometry(0.043, 0.0055, LP(10), LP(40));
  const lensG = new THREE.CircleGeometry(0.043, LP(32));
  for (const s of [1, -1]) { const r = new THREE.Mesh(rimG, H.frame); r.position.set(0.056 * s, 0.015, 0.168); r.rotation.y = 0.12 * s; glasses.add(r);
    const l = new THREE.Mesh(lensG, H.lens); l.position.copy(r.position); l.rotation.copy(r.rotation); glasses.add(l);
    const arm = tubeAlong([V(0.098 * s, 0.02, 0.16), V(0.14 * s, 0.025, 0.08), V(0.145 * s, 0.01, -0.01)], 0.004, 0.004, H.frame, 8); glasses.add(arm.mesh); }
  const bridge = tubeAlong([V(-0.016, 0.022, 0.176), V(0, 0.03, 0.182), V(0.016, 0.022, 0.176)], 0.004, 0.004, H.frame, 8); glasses.add(bridge.mesh);
  for (const s of [1, -1]) { const ch = tubeAlong([V(0.1 * s, 0.0, 0.16), V(0.128 * s, -0.09, 0.09), V(0.085 * s, -0.19, 0.02), V(0.0, -0.215, -0.075)], 0.0018, 0.0018, H.gold, 6); glasses.add(ch.mesh); }
  // Haare: graue Lockenkappe + Lockenwickler
  const hairGeo = new THREE.SphereGeometry(1, LP(140), LP(90), 0, Math.PI * 2, 0, Math.PI * 0.8); const hairBase = hairGeo.attributes.position.array.slice();
  const hair = new THREE.Mesh(hairGeo, H.hair); hair.castShadow = true; hc.add(hair);
  const curlers = new THREE.Group(); hc.add(curlers);
  const crR = mulberry32(31);
  const P0 = { jaw: 0, smile: 0.4 };
  const onHead = (d, off) => sculpt(d.clone().normalize(), P0).multiplyScalar(HEAD).addScaledVector(d.clone().normalize(), off);
  const rows = [[0.0, 0.98, 0.2], [0.0, 0.85, 0.5], [0.0, 0.72, -0.25], [0.0, 0.55, -0.7]];
  rows.forEach(([x0, y, z], ri) => { const n = ri === 0 ? 3 : 4;
    for (let i = 0; i < n; i++) { const xx = (i - (n - 1) / 2) * 0.42; const d = dirN(xx, y, z);
      const c = new THREE.Group(); c.position.copy(onHead(d, 0.03));
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.07, LP(18), 1, false), (i + ri) % 3 === 0 ? H.curler2 : H.curler);
      cyl.rotation.z = Math.PI / 2; c.add(cyl);
      for (const e of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, LP(6), LP(18)), H.piping); ring.rotation.y = Math.PI / 2; ring.position.x = 0.03 * e; c.add(ring); }
      const hairRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.05, LP(18)), H.hair); hairRoll.rotation.z = Math.PI / 2; c.add(hairRoll);
      c.lookAt(c.position.clone().add(d)); c.rotateX(Math.PI / 2); c.rotation.z += (crR() - 0.5) * 0.3;
      curlers.add(c); } });
  // Seitliche Löckchen
  for (let i = 0; i < 26; i++) { const az = (crR() - 0.5) * Math.PI * 1.6 + Math.PI; const el = -0.05 + crR() * 0.35; const side = crR() > 0.5 ? 1 : -1;
    const d = dirN(Math.sin(az) * Math.cos(el) * (crR() > 0.4 ? 1 : 0.7) * side, Math.sin(el), Math.cos(az) * Math.cos(el));
    if (d.z > 0.35) continue;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.022 + crR() * 0.008, LP(14), LP(10)), H.hair); b.position.copy(onHead(d, 0.012)); curlers.add(b); }
  function updateHair(P) {
    const a = hairGeo.attributes.position.array; const p = new THREE.Vector3();
    for (let i = 0; i < a.length; i += 3) { p.set(hairBase[i], hairBase[i + 1], hairBase[i + 2]);
      const th = Math.acos(clamp(p.y, -1, 1)); const front = Math.max(0, p.z) * (1 - Math.abs(p.x) * 0.6);
      const back = Math.max(0, -p.z); const thMax = lerp(lerp(Math.PI * 0.58, Math.PI * 0.76, smooth(clamp(back * 1.4))), Math.PI * 0.3, smooth(clamp(front * 1.3)));
      const inside = th > thMax ? smooth(clamp((th - thMax) / 0.09)) : 0;
      const curl = 0.5 + 0.5 * Math.sin(p.x * 38) * Math.sin(p.y * 41) * Math.sin(p.z * 36);
      const q = sculpt(p, P); const off = (0.014 + 0.014 * curl) * (1 - inside) - 0.02 * inside;
      q.multiplyScalar(HEAD).addScaledVector(p, off); a[i] = q.x; a[i + 1] = q.y; a[i + 2] = q.z; }
    hairGeo.attributes.position.needsUpdate = true; hairGeo.computeVertexNormals();
  }
  function placeFace(P) {
    J.eyes.forEach(e => { e.eye.position.copy(head.surf(e.dir, P, 0)).addScaledVector(e.dir, -eyeR * 0.62); });
    const browUp = P.brow ?? 0;
    J.brows.forEach(L => { const s = L.side; const pts = [];
      for (let k = 0; k < 5; k++) { const t = k / 4; const x = lerp(0.15, 0.5, t) * s; const y = 0.31 + browUp * 0.06 + 0.06 * Math.sin(Math.PI * (t * 0.9 + 0.05)) - (P.furrow ?? 0) * 0.05 * (1 - t);
        pts.push(head.surf(V(x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))), P, 0.006)); }
      L.update(pts); });
  }
  J.face = { head, mouth, updateHair, placeFace };
  J.params = { jaw: 0, smile: 0.4, brow: 0 };
  return J;
}
class RoundedPocket extends THREE.BufferGeometry { constructor() { super(); const g = new THREE.BoxGeometry(0.1, 0.1, 0.012, 2, 2, 1); this.copy(g); } }
