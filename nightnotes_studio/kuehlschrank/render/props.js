// Requisiten: der mintgrüne 80er-Kühlschrank „BRUMMA“
import * as THREE from 'three';
import { RoundedBoxGeometry } from './node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export function makeFridge() {
  const F = { root: new THREE.Group() };
  const mint = new THREE.MeshPhysicalMaterial({ color: 0x9edcc2, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const mintDark = new THREE.MeshPhysicalMaterial({ color: 0x6fae96, roughness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8edf0, metalness: 1, roughness: 0.15 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  const W = 0.64, H = 1.42, D = 0.62;
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 5, 0.07), mint); body.position.y = H / 2 + 0.05; body.castShadow = body.receiveShadow = true; F.root.add(body);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.05, 16), black); f.position.set(x * (W / 2 - 0.06), 0.025, z * (D / 2 - 0.06)); F.root.add(f); }
  // Türen
  const fzH = 0.4, mnH = H - fzH - 0.03;
  const fz = new THREE.Group(); fz.position.set(-W / 2 + 0.01, 0.05 + H - fzH / 2 - 0.01, D / 2); F.root.add(fz); F.freezerHinge = fz;
  const fzDoor = new THREE.Mesh(new RoundedBoxGeometry(W - 0.02, fzH, 0.05, 4, 0.03), mint); fzDoor.position.set(W / 2 - 0.01, 0, 0.02); fzDoor.castShadow = true; fz.add(fzDoor);
  const mn = new THREE.Group(); mn.position.set(-W / 2 + 0.01, 0.05 + mnH / 2 + 0.01, D / 2); F.root.add(mn); F.mainHinge = mn;
  const mnDoor = new THREE.Mesh(new RoundedBoxGeometry(W - 0.02, mnH, 0.05, 4, 0.03), mint); mnDoor.position.set(W / 2 - 0.01, 0, 0.02); mnDoor.castShadow = true; mn.add(mnDoor);
  const seal = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.018, 0.04), mintDark); seal.position.set(0, 0.05 + mnH + 0.02, D / 2 + 0.005); F.root.add(seal);
  // Griffe (Chrom, senkrecht, rechts)
  const handle = (h) => { const g = new THREE.Group(); const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, h, 6, 16), chrome); g.add(bar);
    for (const e of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.05, 12), chrome); st.rotation.x = Math.PI / 2; st.position.set(0, e * h / 2, -0.025); g.add(st); } return g; };
  const h1 = handle(0.16); h1.position.set(W - 0.1, -0.06, 0.08); fz.add(h1);
  const h2 = handle(0.36); h2.position.set(W - 0.1, 0.25, 0.08); mn.add(h2);
  // Logo-Schild
  const logo = tex(512, 160, (g, w, h) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h);
    g.font = 'italic 900 110px "DejaVu Serif", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#5c6b72'; g.strokeText('Brumma', w / 2, h / 2 + 6); const gr = g.createLinearGradient(0, 20, 0, 140); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#aeb8bd'); gr.addColorStop(1, '#f4f6f7'); g.fillStyle = gr; g.fillText('Brumma', w / 2, h / 2 + 6); });
  const lg = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.08), new THREE.MeshStandardMaterial({ map: logo, transparent: true, metalness: 0.6, roughness: 0.3 })); lg.position.set(0.2, mnH / 2 - 0.1, 0.047); mn.add(lg);
  // Magnete
  const mag = (col, shape, x, y, s = 1) => { const m = new THREE.Mesh(shape, new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.3, clearcoat: 1 })); m.position.set(x, y, 0.05); m.scale.setScalar(s); mn.add(m); return m; };
  const heart = new THREE.Shape(); heart.moveTo(0, -0.03); heart.bezierCurveTo(-0.05, 0.0, -0.03, 0.04, 0, 0.02); heart.bezierCurveTo(0.03, 0.04, 0.05, 0.0, 0, -0.03);
  mag(0xe8334a, new THREE.ExtrudeGeometry(heart, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003 }), 0.18, 0.05);
  mag(0xffd23f, new THREE.SphereGeometry(0.025, 16, 12), 0.38, 0.12).scale.set(1.2, 0.8, 0.5);
  const pc = tex(256, 180, (g, w, h) => { g.fillStyle = '#7ec8e3'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4d58d'; g.fillRect(0, h * 0.6, w, h * 0.4); g.fillStyle = '#fff'; g.font = 'bold 34px "DejaVu Sans"'; g.textAlign = 'center'; g.fillText('Grüße aus', w / 2, 55); g.font = 'bold 40px "DejaVu Sans"'; g.fillText('Büsum', w / 2, 100); });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.115), new THREE.MeshStandardMaterial({ map: pc, roughness: 0.8 })); card.position.set(0.12, -0.12, 0.047); card.rotation.z = 0.08; mn.add(card);
  // Klebezettel am Eisfach
  F.noteTex = tex(400, 400, (g, w, h) => { g.fillStyle = '#ffe866'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, 0, w, 50);
    g.fillStyle = '#1d2a8a'; g.font = '700 86px Caveat'; g.textAlign = 'center'; g.save(); g.translate(w / 2, h / 2); g.rotate(-0.06);
    g.fillText('NICHT', 0, -70); g.fillText('ABTAUEN!', 0, 20); g.font = '700 70px Caveat'; g.fillText('– H.', 60, 110); g.restore(); });
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshStandardMaterial({ map: F.noteTex, roughness: 0.9, side: THREE.DoubleSide })); note.position.set(0.26, -0.02, 0.047); note.rotation.z = -0.1; fz.add(note); F.note = note;
  // Kabel + Stecker hinten
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.2, 0.3, -D / 2), V(0.3, 0.1, -D / 2 - 0.1), V(0.45, 0.02, -D / 2 - 0.05), V(0.55, 0.3, -D / 2 - 0.02)]), 30, 0.008, 8), black); F.root.add(cable);
  F.W = W; F.H = H; F.D = D;
  return F;
}
