// Figuren-Bogen: Hilde, Kühlschrank, POV-Hände – renderAt(i) zeigt Ansicht i
import * as THREE from 'three';
import { RoomEnvironment } from './node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { makeMaterials, makeHilde, makeHildeMaterials, updateMalteGeometry, makePovHand } from './characters.js';
import { makeFridge } from './props.js';
await document.fonts.load('700 80px Caveat');
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = 1080, H = 1920;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe9dccb);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(30, W / H, 0.02, 50); scene.add(camera);
// Studio-Hohlkehle
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0xe2d2bd, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.MeshStandardMaterial({ color: 0xead9c4, roughness: 0.95 })); wall.position.set(0, 6, -2.5); wall.receiveShadow = true; scene.add(wall);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0xb89a80, 0.9));
const key = new THREE.DirectionalLight(0xffe2c0, 3.2); key.position.set(2.2, 3.4, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; scene.add(key);
const rim = new THREE.DirectionalLight(0xc8dcff, 2.0); rim.position.set(-2.5, 2.5, -2); scene.add(rim);
const fill = new THREE.PointLight(0xffd8c0, 0.8, 0, 2); fill.position.set(-1.5, 1.4, 2.5); scene.add(fill);

const M = makeMaterials(); const HM = makeHildeMaterials(M);
const hilde = makeHilde(M, HM); scene.add(hilde.root);
hilde.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
const fridge = makeFridge(); scene.add(fridge.root);
const pov = new THREE.Group(); camera.add(pov); const HL = makePovHand(M, true), HR = makePovHand(M, false); pov.add(HL.g, HR.g);

function pose(p) {
  const J = hilde;
  J.root.position.set(p.x ?? 0, 0, p.z ?? 0); J.root.rotation.y = p.ry ?? 0;
  J.torso.rotation.set(p.lean ?? 0.04, p.twist ?? 0, p.tilt ?? 0);
  J.head.rotation.set(p.hp ?? 0, p.hy ?? 0, p.hr ?? 0);
  const arm = (k, a) => { J['sh' + k].rotation.set(...(a.sh || [0, 0, 0])); J['el' + k].rotation.set(...(a.el || [0, 0, 0])); J['wr' + k].rotation.set(...(a.wr || [0, 0, 0])); J['hand' + k].update(a.curl ?? 0.25); };
  arm('L', p.armL || { sh: [0.05, 0, 0.18], el: [-0.35, 0, 0] });
  arm('R', p.armR || { sh: [0.05, 0, -0.18], el: [-0.35, 0, 0] });
  for (const k of ['L', 'R']) { J['leg' + k].rotation.set(0, 0, 0); J['knee' + k].rotation.set(0, 0, 0); J['ank' + k].rotation.set(0, (k === 'L' ? 0.25 : -0.25), 0); }
  const smile = p.smile ?? 0.7;
  J.eyes.forEach(e => e.set({ blink: p.blink ?? 0, gazeX: p.eyeX ?? 0, gazeY: p.eyeY ?? 0, squint: smile * 0.45 }));
  updateMalteGeometry(J, { jaw: p.jaw ?? 0, smile, brow: p.brow ?? 0.2, furrow: 0 });
}
const VIEWS = [
  // 0: Hilde neben dem Kühlschrank, tätschelt ihn (Hero-Shot)
  () => { fridge.root.visible = true; fridge.root.position.set(0.86, 0, 0.12); fridge.root.rotation.y = -0.2; fridge.root.scale.setScalar(0.86); fridge.freezerHinge.rotation.y = 0; pov.visible = false;
    pose({ x: -0.18, z: 0.0, ry: 0.15, hy: 0.05, armL: { sh: [-0.3, 0, 1.62], el: [0, 0, -0.2], wr: [0, 0, -0.15], curl: 0.05 }, smile: 0.9, eyeX: -0.2 });
    camera.position.set(0.2, 1.7, 5.4); camera.fov = 30; camera.lookAt(0.3, 0.8, 0); },
  // 1: Gesicht nah
  () => { fridge.root.visible = false; pov.visible = false; pose({ ry: 0.3, hy: -0.1, smile: 0.85, jaw: 0.15 });
    camera.position.set(0.25, 1.62, 1.15); camera.fov = 26; camera.lookAt(0.0, 1.57, 0); },
  // 2: frontal (Turnaround 1)
  () => { fridge.root.visible = false; pov.visible = false; pose({ ry: 0, smile: 0.6 }); camera.position.set(0, 0.9, 4.4); camera.fov = 30; camera.lookAt(0, 0.85, 0); },
  // 3: Seite
  () => { fridge.root.visible = false; pov.visible = false; pose({ ry: Math.PI / 2, smile: 0.6 }); camera.position.set(0, 0.9, 4.4); camera.fov = 30; camera.lookAt(0, 0.85, 0); },
  // 4: Rücken (Lockenwickler)
  () => { fridge.root.visible = false; pov.visible = false; pose({ ry: Math.PI * 0.85, smile: 0.6 }); camera.position.set(0, 1.7, 2.0); camera.fov = 28; camera.lookAt(0, 1.45, 0); },
  // 5: Kühlschrank allein
  () => { hilde.root.visible = false; fridge.root.visible = true; pov.visible = false; fridge.root.scale.setScalar(1); fridge.root.position.set(0, 0, 0); fridge.root.rotation.y = -0.45; fridge.freezerHinge.rotation.y = 0;
    camera.position.set(0.2, 1.0, 4.0); camera.fov = 30; camera.lookAt(0, 0.78, 0); },
  // 6: POV – deine Hand (Mond-Armband) am Griff
  () => { hilde.root.visible = false; fridge.root.visible = true; pov.visible = true; fridge.root.scale.setScalar(1); fridge.root.position.set(0, 0, 0); fridge.root.rotation.y = 0;
    camera.position.set(0.05, 1.45, 1.05); camera.fov = 62; camera.lookAt(0.2, 1.08, 0.3);
    HL.g.visible = true; HL.g.position.set(-0.02, -0.16, -0.42);
    { const z = V(0.35, 0.15, -1).normalize().negate(), y = V(0.9, 0.1, 0.3).negate(); y.addScaledVector(z, -y.dot(z)).normalize(); const x = new THREE.Vector3().crossVectors(y, z); HL.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
    HL.hand.update(0.75, { thumbCurl: 0.5 });
    HR.g.visible = false; },
  // 7: Meme-Pose „Stecker bleibt drin.“ – erhobener Zeigefinger
  () => { fridge.root.visible = false; pov.visible = false;
    pose({ ry: 0.25, hy: -0.15, hp: -0.05, armR: { sh: [-0.35, 0, -0.35], el: [-2.0, 0.3, 0], wr: [0, -0.3, 0], curl: 0.9 }, smile: 0.4, brow: 0.6, eyeX: -0.1 });
    hilde.handR.update(0.95, { point: true });
    camera.position.set(0.3, 1.35, 2.3); camera.fov = 30; camera.lookAt(0.0, 1.3, 0); },
];
window.renderAt = (i) => { hilde.root.visible = true; VIEWS[Math.round(i)](); camera.updateProjectionMatrix(); renderer.render(scene, camera); };
window.READY = true;
