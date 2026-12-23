// Gemeinsame Bausteine für beide 3D-Szenen
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const seg = (p, a, b) => clamp((p - a) / (b - a));
export const smooth = t => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const outBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const DISPLAY = '"Big Shoulders", "Arial Narrow", sans-serif';
export const TEXT = '"Hanken Grotesk", Arial, sans-serif';
export const SCRIPT = 'Sacramento, cursive';

export function makeStage(canvas, { shadows = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 80);
  const size = { w: 1, h: 1, a: 1 };
  const fit = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    if (w === size.w && h === size.h) return;
    Object.assign(size, { w, h, a: w / h });
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  return { renderer, scene, camera, size, fit };
}

// Nur rechnen, solange die Szene zu sehen ist
export function loopWhileVisible(el, tick) {
  let on = false, last = 0;
  const run = now => {
    if (!on) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    tick(dt, now / 1000);
    requestAnimationFrame(run);
  };
  new IntersectionObserver(([e]) => {
    const was = on;
    on = e.isIntersecting;
    if (on && !was) { last = performance.now(); requestAnimationFrame(run); }
  }, { rootMargin: '80px' }).observe(el);
}

export function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Glas: in der Mitte fast unsichtbar, am Rand und auf Glanzlichtern sichtbar
export function glass(opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.07,
    envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false, ...opts,
  });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4);
      float shine = clamp(dot(totalSpecular, vec3(0.45)), 0.0, 1.0);
      diffuseColor.a = clamp(opacity + rim * 0.62 + shine * 0.8, 0.0, 1.0);
      #include <opaque_fragment>`);
  };
  return m;
}

export const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);

export function logoShape() {
  const p = document.querySelector('#kehl-logo path');
  return p ? new Path2D(p.getAttribute('d')) : null;
}
