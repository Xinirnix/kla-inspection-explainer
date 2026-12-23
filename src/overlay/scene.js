// 3D scene for the overlay metrology page. Two heads sit on one stage (in reality Archer and ATL
// are separate tools); the page shows one at a time.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './overlay.glb?url';

export const WZ = 6;
export const R = 15;

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['wafer_disc', { physical: true, color: 0xffffff, roughness: 0.25, metalness: 0.45, iridescence: 0.7, iridescenceThicknessRange: [300, 600] }],
  ['imaging_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['imaging_camera', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['imaging_lamp', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['imaging_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['wheel_filter', { color: 0x000000, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.2 }],
  ['wheel_', { color: 0x2a303b, roughness: 0.35, metalness: 0.7 }],
  ['scatter_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['scatter_laser', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['scatter_tuner', { color: 0xffb35c, roughness: 0.4, metalness: 0.3 }],
  ['scatter_pupilcam', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['scatter_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

/** Approximate colour of a wavelength (nm) for display; NIR is shown as dim deep red. */
export function lambdaColor(l) {
  let r = 0, g = 0, b = 0;
  if (l < 440) { r = -(l - 440) / 60; b = 1; } else if (l < 490) { g = (l - 440) / 50; b = 1; }
  else if (l < 510) { g = 1; b = -(l - 510) / 20; } else if (l < 580) { r = (l - 510) / 70; g = 1; }
  else if (l < 645) { r = 1; g = -(l - 645) / 65; } else r = 1;
  const f = l > 700 ? Math.max(0.35, 1 - (l - 700) / 300) : l < 420 ? 0.4 + 0.6 * (l - 380) / 40 : 1;
  return new THREE.Color(r * f, g * f, b * f);
}

export async function buildScene(scene, { screenCanvas, waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const screenTex = tex(screenCanvas);
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // wafer with the scanner field grid (planar UV over the disc)
  const waferTex = tex(waferCanvas);
  waferTex.flipY = false;
  const disc = root.getObjectByName('wafer_disc');
  if (disc) {
    const pos = disc.geometry.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / (2 * R) + 0.5; uv[2 * i + 1] = pos.getZ(i) / (2 * R) + 0.5; }
    disc.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const m of mats.get('wafer_disc')) { m.map = waferTex; m.needsUpdate = true; }
  }

  const add = (m) => { scene.add(m); return m; };
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  const beam = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 24, 1, true), beamMat));
  beam.position.set(0, WZ + 0.7, 0);
  const illum = add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 8, 12, 1, true), beamMat));
  illum.rotation.z = Math.PI / 2; illum.position.set(-6.5, WZ + 12, 0);
  const laser = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 12, 1, true), beamMat));
  laser.rotation.z = Math.PI / 2; laser.position.set(-3, WZ + 9, 0);
  const spot = add(new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })));
  spot.rotation.x = -Math.PI / 2; spot.position.set(0, WZ + 0.02, 0);

  const L = {
    imaging: label('imaging head (Archer 800 style)'), wheel: label('tunable wavelength filter'), scatter: label('scatterometry head (ATL100 style)'),
    laser: label('tunable laser, 1 nm steps'), wafer: label('wafer: one target per field'), console: label('operator console'),
  };
  L.imaging.position.set(5, WZ + 22, 0);
  L.wheel.position.set(-10.5, WZ + 17.5, 0);
  L.scatter.position.set(5, WZ + 20, 0);
  L.laser.position.set(-14, WZ + 12.5, 0);
  L.wafer.position.set(-9, WZ + 1, 13);
  L.console.position.set(52, 30, 36);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, waferTex, beam, illum, laser, spot, beamMat, L };
}

