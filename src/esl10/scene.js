// 3D scene for the e-beam inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './esl10.glb?url';

export const WZ = 8;
export const R = 15;
const GUN_Y = WZ + 58;

export const MATERIALS = [
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_', { color: 0x1b2029, roughness: 0.8, metalness: 0.1 }],
  ['chamber_pump', { color: 0xb9c1cc, roughness: 0.3, metalness: 0.85 }],
  ['chamber_flange', { color: 0xa7b0bd, roughness: 0.3, metalness: 0.9 }],
  ['chamber_', { color: 0xc9ced6, roughness: 0.35, metalness: 0.75 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['wafer_disc', { physical: true, color: 0xffffff, roughness: 0.22, metalness: 0.55, iridescence: 0.6, iridescenceThicknessRange: [250, 500] }],
  ['column_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['column_lens', { color: 0xc8833a, roughness: 0.35, metalness: 0.9 }],       // copper coils
  ['column_hv', { color: 0xf2f0e8, roughness: 0.5, metalness: 0.0 }],
  ['column_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.25, transparent: true, opacity: 1 }],
  ['detectors_', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.3, emissive: 0x0a3a50 }],
  ['loadlock_window', { color: 0x0a1018, roughness: 0.05, metalness: 0.2 }],
  ['loadlock_', { color: 0xd9dee5, roughness: 0.5, metalness: 0.2 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

const canvasTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export async function buildScene(scene, { screenCanvas, waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = canvasTex(screenCanvas);
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  const waferMesh = G.wafer.getObjectByProperty('isMesh', true);
  const geo = waferMesh.geometry, pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / (2 * R) + 0.5; uv[2 * i + 1] = 0.5 - pos.getZ(i) / (2 * R); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const waferTex = canvasTex(waferCanvas);
  mats.get('wafer_disc')[0].map = waferTex;

  // electron beam (false colour): thin line from the gun, focused by the objective onto the spot
  const add = (m) => { scene.add(m); return m; };
  const bm = (o) => new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  const beamTop = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, GUN_Y - (WZ + 12), 16, 1, true), bm(0.7)));
  beamTop.position.set(0, (GUN_Y + WZ + 12) / 2, 0);
  const beamCone = add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.02, 12, 24, 1, true), bm(0.55)));
  beamCone.position.set(0, WZ + 6, 0);
  const spot = add(new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), bm(0.95)));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, WZ + 0.03, 0);
  // signal electrons flying back up to the detectors
  const sig = add(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0x6dffb0, size: 0.18, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })));
  const NS = 120;
  sig.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
  const sigState = Array.from({ length: NS }, (_, i) => ({ t: i / NS, a: Math.random() * 7, r: 1.6 + Math.random() * 1.6 }));

  const L = {
    gun: label('electron gun (high voltage)'), lens: label('magnetic lenses'), obj: label('objective lens'),
    det: label('signal detectors'), chamber: label('vacuum chamber (cut open)'), wafer: label('patterned wafer'),
    loadlock: label('load lock: wafer in, air out'), console: label('operator console'),
  };
  L.gun.position.set(6, WZ + 63, 0);
  L.lens.position.set(5.5, WZ + 36, 0);
  L.obj.position.set(5, WZ + 9, 0);
  L.det.position.set(4, WZ + 3, 3);
  L.chamber.position.set(12, 4, 26);
  L.wafer.position.set(-9, WZ + 0.5, 12);
  L.loadlock.position.set(-40, 24, 6);
  L.console.position.set(52, 30, 36);
  Object.values(L).forEach((l) => scene.add(l));

  return { root, G, mats, screenTex, waferTex, beamTop, beamCone, spot, sig, sigState, L };
}
