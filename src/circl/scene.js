// 3D scene for the CIRCL all-surface cluster.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './circl.glb?url';

export const L = 20.5;           // robot link length
export const ST = 40;            // wafer station radius
export const MOD_ANG = { front: 45, edge: 135, back: 225, review: 315 };
export const FOUP_ANG = (Math.atan2(-46, -16) * 180) / Math.PI;

export const MATERIALS = [
  ['base_floor', { color: 0x0d121b, roughness: 0.9, metalness: 0.0 }],
  ['base_', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['robot_wafer_disc', { physical: true, color: 0x8794a8, roughness: 0.18, metalness: 0.75, iridescence: 0.8, iridescenceThicknessRange: [280, 520] }],
  ['robot_hand', { color: 0x1a1f28, roughness: 0.3, metalness: 0.4 }],
  ['robot_', { color: 0xe7ebf0, roughness: 0.35, metalness: 0.3 }],
  ['mod_front_badge', { color: 0x5fd3ff, emissive: 0x5fd3ff, emissiveIntensity: 0.8 }],
  ['mod_edge_badge', { color: 0xffb35c, emissive: 0xffb35c, emissiveIntensity: 0.8 }],
  ['mod_back_badge', { color: 0xb58cff, emissive: 0xb58cff, emissiveIntensity: 0.8 }],
  ['mod_review_badge', { color: 0x6dffb0, emissive: 0x6dffb0, emissiveIntensity: 0.8 }],
  ['mod_front_wafer', { physical: true, color: 0x8794a8, roughness: 0.18, metalness: 0.75, iridescence: 0.8, iridescenceThicknessRange: [280, 520] }],
  ['mod_edge_wafer', { physical: true, color: 0x8794a8, roughness: 0.18, metalness: 0.75, iridescence: 0.8, iridescenceThicknessRange: [280, 520] }],
  ['mod_back_wafer', { physical: true, transparent: true, opacity: 1, color: 0x8794a8, roughness: 0.18, metalness: 0.75, iridescence: 0.8, iridescenceThicknessRange: [280, 520] }],
  ['mod_review_wafer', { physical: true, color: 0x8794a8, roughness: 0.18, metalness: 0.75, iridescence: 0.8, iridescenceThicknessRange: [280, 520] }],
  ['mod_edge_cam', { color: 0x1b1f26, roughness: 0.3, metalness: 0.7 }],
  ['mod_review_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['mod_back_sensor', { color: 0xb58cff, roughness: 0.4, metalness: 0.3, emissive: 0x2a1650 }],
  ['mod_front_head', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.3 }],
  ['mod_', { color: 0xd9dee5, roughness: 0.5, metalness: 0.15 }],
  ['foup_', { color: 0xc9ced6, roughness: 0.45, metalness: 0.1 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

export async function buildScene(scene, { screenCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // light from the edge cameras and the backside sensor (false colour)
  const add = (m) => { scene.add(m); return m; };
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const backSheet = add(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 30), glow(0xb58cff)));
  const a = (MOD_ANG.back * Math.PI) / 180;
  const R0 = 42 - 2;
  backSheet.position.set(R0 * Math.cos(a), 12.2, -R0 * Math.sin(a));
  backSheet.rotation.order = 'YXZ';
  backSheet.rotation.set(-Math.PI / 2, a, 0);
  const edgeSpot = add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), glow(0xffb35c)));
  const ae = (MOD_ANG.edge * Math.PI) / 180;
  edgeSpot.position.set(55 * Math.cos(ae), 14, -55 * Math.sin(ae));

  const at = (ang, r, y) => { const t = (ang * Math.PI) / 180; return new THREE.Vector3(r * Math.cos(t), y, -r * Math.sin(t)); };
  const Lb = {
    robot: label('wafer-handling robot'), front: label('front-side inspection'), edge: label('edge: inspection, profile, review'),
    back: label('backside inspection + review'), review: label('optical review + classification'), foup: label('load ports (FOUPs)'),
    console: label('operator console'),
  };
  Lb.robot.position.set(0, 20, 0);
  Lb.front.position.copy(at(45, 52, 36));
  Lb.edge.position.copy(at(135, 52, 36));
  Lb.back.position.copy(at(225, 52, 36));
  Lb.review.position.copy(at(315, 52, 36));
  Lb.foup.position.set(0, 34, 50);
  Lb.console.position.set(60, 44, 58);
  Object.values(Lb).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, backSheet, edgeSpot, L: Lb };
}

/** SCARA pose: wafer centre at radius rw along angle phi (degrees). */
export function pose(G, phiDeg, rw) {
  const r = Math.max(8, Math.min(2 * L - 0.5, rw - 6));
  const al = Math.acos(r / (2 * L));
  const phi = (phiDeg * Math.PI) / 180;
  G.robot_yaw.rotation.set(0, phi - al, 0);
  G.robot_elbow.rotation.set(0, 2 * al, 0);
  G.robot_hand.rotation.set(0, -al, 0);
}
