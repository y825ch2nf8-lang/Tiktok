// Drei Kehl´s-Gin-Flaschen auf einem Drehteller. Auswahl dreht den Teller, Ziehen dreht die Flasche.
import * as THREE from 'three';
import { makeStage, loopWhileVisible, paint, glass, lathe, logoShape, clamp, calm, DISPLAY, TEXT } from './kit.js';

const OUT = [[0, 0], [0.43, 0], [0.485, 0.025], [0.5, 0.08], [0.5, 1.28], [0.485, 1.42], [0.43, 1.55], [0.33, 1.65], [0.215, 1.715], [0.165, 1.79], [0.155, 1.9], [0.155, 2.2], [0.185, 2.215], [0.185, 2.29], [0.15, 2.3]];
const IN = f => [[0.0001, 0.09], [0.43, 0.09], [0.462, 0.13], [0.462, 1.27], [0.445, 1.4], [0.395, 1.5], [f, 1.56], [0.0001, 1.56]];

const KINDS = [
  { base: '#2f2d2d', band: '#ee7430', name: '#ee7430', mid: 'DRY', midC: '#fff', foot: 'GERMAN DRY GIN', footC: '#2f2d2d', vol: '42% Vol.', liquid: 0xe9f1f2, o: 0.16, cork: 0x2a2624 },
  { base: '#79cbb0', band: '#474d4d', name: '#e8552f', mid: 'DRY', midC: '#fff', foot: 'mediterranean', footC: '#79cbb0', vol: '42% Vol.', liquid: 0xe4f3ee, o: 0.16, cork: 0x2a2624 },
  { base: '#a53f45', band: '#373f74', name: '#fff', mid: 'SLOE', midC: '#33233a', foot: 'GERMAN SLOE GIN', footC: '#fff', vol: '34% Vol.', liquid: 0x5e0c17, o: 0.86, cork: 0x2a2624 },
];

function label(k, i) {
  const logo = logoShape();
  return paint(2048, 860, (c, w, h) => {
    c.fillStyle = k.base; c.fillRect(0, 0, w, h);
    c.fillStyle = k.band; c.fillRect(0, 0, w, 46); c.fillRect(0, h - 128, w, 128);
    const x = w / 2;
    // Ranken links und rechts
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      c.save(); c.translate(x + s * 560, h - 150); c.scale(s, 1);
      for (let b = 0; b < 4; b++) {
        c.strokeStyle = i === 1 ? '#3d7f69' : i === 2 ? '#6d2230' : '#55504e'; c.lineWidth = 6;
        c.beginPath(); c.moveTo(b * 34, 0); c.quadraticCurveTo(30 + b * 40, -130 - b * 24, 10 + b * 78, -270 - (b % 2) * 90); c.stroke();
        for (let n = 1; n < 6; n++) {
          const px = b * 34 + n * (4 + b * 7), py = -n * (44 + (b % 2) * 15);
          c.beginPath(); c.fillStyle = n % 2 ? (i === 1 ? '#d9583a' : i === 2 ? '#2c2a55' : '#ee7430') : c.strokeStyle;
          c.ellipse(px + (n % 2 ? 24 : -20), py, n % 2 ? 13 : 24, n % 2 ? 13 : 9, 0.6, 0, 7); c.fill();
        }
      }
      c.restore();
    }
    c.fillStyle = i === 0 ? '#f1ebe2' : '#2c2f33';
    if (logo) { c.save(); c.translate(x - 74, 60); c.scale(0.32, 0.32); c.fill(logo, 'evenodd'); c.restore(); }
    for (const s of [-1, 1]) { c.strokeStyle = c.fillStyle; c.lineWidth = 3; c.beginPath(); c.moveTo(x + s * 100, 122); c.bezierCurveTo(x + s * 190, 70, x + s * 260, 160, x + s * 400, 108); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = k.name; c.font = `500 176px ${TEXT}`; c.letterSpacing = '10px'; c.fillText('KEHL´S', x, 318);
    c.fillStyle = k.midC; c.font = `600 ${i === 2 ? 92 : 62}px ${TEXT}`; c.letterSpacing = '4px'; c.fillText(k.mid, x, i === 2 ? 404 : 386);
    c.letterSpacing = '6px'; c.font = `800 290px ${DISPLAY}`;
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillText('GIN', x + 9, 640); c.fillStyle = '#fff'; c.fillText('GIN', x, 632);
    c.letterSpacing = '0px'; c.font = `500 56px ${TEXT}`; c.fillStyle = i === 1 ? '#24423a' : '#f4eee4';
    c.fillText('500 ml', x - 340, 690); c.fillText(k.vol, x + 340, 690);
    c.fillStyle = k.footC; c.letterSpacing = '6px'; c.font = `600 74px ${TEXT}`; c.fillText(k.foot, x, h - 39);
  });
}

export function initGin(section, canvas, buttons, panels) {
  const { renderer, scene, camera, size, fit } = makeStage(canvas, { shadows: true });
  scene.environmentIntensity = 0.95;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 5, 4.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); sun.shadow.radius = 6; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), new THREE.ShadowMaterial({ opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const table = new THREE.Group(); scene.add(table);
  const R = 1.25;
  const bottles = KINDS.map((k, i) => {
    const g = new THREE.Group(), a = i * Math.PI * 2 / 3;
    g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    const liquid = new THREE.Mesh(lathe(IN(0.33), 56), new THREE.MeshPhysicalMaterial({ color: k.liquid, roughness: 0.05, transparent: true, opacity: k.o, envMapIntensity: 1.2, depthWrite: false }));
    liquid.renderOrder = 1;
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.505, 0.505, 0.92, 72, 1, true, -2.19, 4.38), new THREE.MeshStandardMaterial({ map: label(k, i), roughness: 0.62, side: THREE.FrontSide }));
    wrap.position.y = 0.74; wrap.castShadow = true; wrap.renderOrder = 3;
    const back = new THREE.Mesh(wrap.geometry, new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.9, side: THREE.BackSide }));
    back.position.y = 0.74; back.renderOrder = 0;
    const shell = new THREE.Mesh(lathe(OUT, 72), glass({ opacity: 0.05, envMapIntensity: 1.7 }));
    shell.renderOrder = 2; shell.castShadow = true;
    const cork = new THREE.Mesh(lathe([[0, 2.06], [0.13, 2.06], [0.13, 2.3], [0.215, 2.302], [0.222, 2.32], [0.222, 2.48], [0.21, 2.5], [0, 2.5]], 40), new THREE.MeshStandardMaterial({ color: k.cork, roughness: 0.5 }));
    cork.castShadow = true;
    const spin = new THREE.Group(); spin.add(back, liquid, shell, wrap, cork); g.add(spin); table.add(g);
    return { g, spin, twist: 0 };
  });

  let now = 1, angle = -now * Math.PI * 2 / 3, goal = angle, drag = null, vel = 0;
  const pick = i => {
    let d = (now - i) * Math.PI * 2 / 3;
    if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    goal += d; now = i; vel = calm ? 0 : 5;
    section.dataset.kind = i;
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    panels.forEach((p, n) => { p.hidden = n !== i; });
  };
  buttons.forEach((b, i) => b.addEventListener('click', () => i !== now && pick(i)));
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, moved: 0, t: e.clientX }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const d = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(d); vel = d * 0.6; bottles[now].twist += d * 0.011; });
  const end = e => {
    if (!drag) return;
    if (drag.moved < 6) {                                      // Tippen auf eine hintere Flasche holt sie nach vorn
      const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5;
      if (Math.abs(x) > 0.12) pick((now + (x > 0 ? 1 : 2)) % 3);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', () => { drag = null; });

  const tan = Math.tan(THREE.MathUtils.degToRad(14));
  loopWhileVisible(canvas, (dt, t) => {
    fit();
    angle += (goal - angle) * (calm ? 1 : 1 - Math.exp(-dt * 5));
    table.rotation.y = angle;
    bottles.forEach((b, i) => {
      if (i === now) { if (!drag) { b.twist += vel * dt; vel *= Math.exp(-dt * 3); b.twist += (Math.round(b.twist / (Math.PI * 2)) * Math.PI * 2 - b.twist) * (1 - Math.exp(-dt * 1.6)); } }
      else b.twist *= Math.exp(-dt * 3);
      b.spin.rotation.y = -angle - i * Math.PI * 2 / 3 * 0 + b.twist + (calm || i !== now ? 0 : Math.sin(t * 0.7) * 0.16);
    });
    const dist = Math.max(3.1 / (2 * tan), 3.5 / (2 * tan * size.a));
    camera.position.set(0, 1.75 + dist * 0.06, dist + 1.0); camera.lookAt(0, 1.2, 0);
    renderer.render(scene, camera);
  });
  pick(1);
}
