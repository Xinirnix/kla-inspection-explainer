// 3D scene for the e-beam inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import { PLATFORM_MATERIALS } from '../bbp/scene.js';
import { COMMON_MATERIALS, patternedWafer, lightShape, halo, screenOn } from '../bbp/wafer.js';
import glbUrl from './esl10.glb?url';

export const WZ = 8;
export const R = 15;
const LID = 13;                 // chamber lid above the wafer
const CATHODE = LID + 29.2;     // tip of the electron source above the wafer
const LENS1 = LID + 7.6, LENS2 = LID + 19.4;   // condenser lenses

export const MATERIALS = [
  ['base_panel', { color: 0x2d3541, roughness: 0.5, metalness: 0.4 }],
  ['base_vents', { color: 0x07090d, roughness: 0.8, metalness: 0.1 }],
  ['base_frame', { color: 0x1e242e, roughness: 0.6, metalness: 0.3 }],
  ['chamber_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['chamber_boltring', { color: 0x59636f, roughness: 0.35, metalness: 0.9 }],
  ['chamber_seal', { color: 0x0c0f14, roughness: 0.6, metalness: 0 }],
  ['chamber_pump', { color: 0x6b7684, roughness: 0.35, metalness: 0.8 }],
  ['chamber_', { color: 0x9aa4b1, roughness: 0.42, metalness: 0.7, side: THREE.DoubleSide }],
  ...PLATFORM_MATERIALS,
  ['column_boltring', { color: 0x59636f, roughness: 0.35, metalness: 0.9 }],
  ['column_objective', { color: 0x59636f, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }],
  ['column_lens', { color: 0x59636f, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }],
  ['column_', { color: 0xaeb8c5, roughness: 0.4, metalness: 0.45, side: THREE.DoubleSide }],
  ['gun_insulator', { color: 0xe9e4d6, roughness: 0.35, metalness: 0 }],
  ['gun_tip', { color: 0xc2ccd8, roughness: 0.25, metalness: 0.9 }],
  ['gun_', { color: 0xb9b2a0, roughness: 0.45, metalness: 0.1 }],
  ['detectors_', { color: 0x3fb4dd, roughness: 0.35, metalness: 0.4, emissive: 0x06202c }],
  ['loadlock_window', { color: 0x9fdcff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }],
  ['loadlock_fork', { color: 0xc2ccd8, roughness: 0.3, metalness: 0.8 }],
  ['loadlock_', { color: 0x7d8897, roughness: 0.45, metalness: 0.5 }],
  ...COMMON_MATERIALS,
];

export async function buildScene(scene, { screenCanvas, waferCanvas, keyLight }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = screenOn(G, screenCanvas);
  const wafer = patternedWafer(G.wafer.getObjectByProperty('isMesh', true), R, waferCanvas, keyLight.position);
  wafer.tint.set(0xa3b6e8);

  // electron beam (false colour): the magnetic lenses pinch it into crossovers, the objective onto the spot
  const add = (m) => { scene.add(m); return m; };
  const env = [[0.02, 0.02], [0.45, LID * 0.42], [0.62, LID * 0.62], [0.5, LID], [0.16, LID + 2.6], [0.8, LENS1], [0.14, LID + 13.7], [0.85, LENS2], [0.3, LID + 27.5], [0.05, CATHODE]];
  const smooth = new THREE.SplineCurve(env.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(140).map((p) => [Math.max(0.02, p.x), p.y]);
  const beamCore = add(lightShape(smooth.map(([r, y]) => [r * 0.35 + 0.02, y]), 0x59d8ff, 0.8, 3.5));
  const beamSleeve = add(lightShape(smooth, 0x59d8ff, 0.2, 2));
  beamCore.position.y = beamSleeve.position.y = WZ;
  const spot = add(halo(0x9fe9ff, 1, 0.9, 3));
  spot.position.set(0, WZ + 0.05, 0);
  const source = add(halo(0x9fe9ff, 3, 0.8, 2.5));
  source.position.set(0, WZ + CATHODE, 0);
  // packets running down the column show which way the electrons go
  const down = add(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: glow(0xd6f6ff, 4), size: 0.22, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  down.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
  down.frustumCulled = false;
  // signal electrons flying back up to the detectors
  const sig = add(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: glow(0x4dffa0, 3), size: 0.13, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })));
  const NS = 120;
  sig.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
  sig.frustumCulled = false;
  const sigState = Array.from({ length: NS }, (_, i) => ({ t: i / NS, a: Math.random() * 7, r: 1 + Math.random() * 1.6 }));

  const L = {
    gun: label('electron gun (high voltage)'), lens: label('magnetic lenses: iron and copper coils'), obj: label('objective lens'),
    det: label('signal detectors'), chamber: label('vacuum chamber (cut open)'), wafer: label('patterned wafer'),
    loadlock: label('load lock: wafer in, air out'), column: label('electron column'), spot: label('focused spot'),
  };
  L.gun.position.set(7.5, WZ + LID + 32, 0);
  L.lens.position.set(9, WZ + LENS1, 0);
  L.obj.position.set(8, WZ + 9.5, 0);
  L.det.position.set(3.6, WZ + 2.2, 0);
  L.chamber.position.set(18, 4, 26);
  L.wafer.position.set(-9, WZ + 0.5, 12);
  L.loadlock.position.set(-38, 22, 6);
  L.column.position.set(7, WZ + LID + 14, 0);
  L.spot.position.set(1.8, WZ + 0.1, 1.4);
  Object.values(L).forEach((l) => scene.add(l));

  return { root, G, mats, screenTex, wafer, beamCore, beamSleeve, down, spot, source, sig, sigState, CATHODE, L };
}
