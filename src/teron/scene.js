// 3D scene for the reticle inspection page. The reticle itself is built here so its pattern and
// material follow the live model (EUV vs optical, dies per field).
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './teron.glb?url';

export const RZ = 8;

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_lamp', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['base_condenser', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_pin', { color: 0xffb35c, roughness: 0.4, metalness: 0.4 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['head_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['head_sensor', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['head_reflect', { color: 0x9b6bff, roughness: 0.4, metalness: 0.3 }],
  ['head_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['pod_shell', { color: 0x2a3a5a, roughness: 0.3, metalness: 0.3 }],
  ['pod_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

export async function buildScene(scene, { screenCanvas, maskCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const screenTex = tex(screenCanvas); screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // the 6-inch reticle: 152 x 152 x 6.35 mm
  const maskTex = tex(maskCanvas);
  const topMat = new THREE.MeshPhysicalMaterial({ map: maskTex, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 1 });
  const sideMat = new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, roughness: 0.05, metalness: 0, transmission: 0.6, transparent: true, opacity: 0.7 });
  const reticle = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.635, 15.2), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  reticle.position.y = 7.0 + 0.32;
  G.stage_x.add(reticle);
  const setType = (euv) => {
    topMat.metalness = euv ? 0.75 : 0.3; topMat.roughness = euv ? 0.12 : 0.2;
    sideMat.color.set(euv ? 0x4a5468 : 0xcfe8ff); sideMat.transmission = euv ? 0 : 0.6;
  };

  const add = (m) => { scene.add(m); return m; };
  const beam = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  const transBeam = add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 2.6, 24, 1, true), beam(0x9fe6ff, 0.35)));
  transBeam.position.set(0, 5.8, 0);
  const reflBeam = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 24, 1, true), beam(0x9b6bff, 0.35)));
  reflBeam.position.set(0, RZ + 1.4, 0);

  const L = {
    reticle: label('6-inch reticle (photomask)'), head: label('high-NA imaging optics'), trans: label('transmitted light (optical masks)'),
    refl: label('reflected light (EUV masks)'), pod: label('reticle pod'), console: label('operator console'),
  };
  L.reticle.position.set(-9, 8, 9);
  L.head.position.set(5, RZ + 15, 0);
  L.trans.position.set(6, 3, 6);
  L.refl.position.set(-8, RZ + 14, 0);
  L.pod.position.set(-24, 11, 16);
  L.console.position.set(38, 30, 30);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, maskTex, reticle, setType, transBeam, reflBeam, L };
}
