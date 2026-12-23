// 3D scene for the broadband-plasma patterned-wafer inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './bbp.glb?url';

export const WZ = 6;            // wafer surface height
export const R = 15;            // wafer radius (units of 10 mm)
const SPLIT_Y = WZ + 22.6;
const SENSOR_Y = WZ + 32.5;
const LAMP_X = -20.4;

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['wafer_disc', { physical: true, color: 0xffffff, roughness: 0.22, metalness: 0.55, iridescence: 0.7, iridescenceThicknessRange: [280, 520] }],
  ['column_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['column_spare', { color: 0x2a303b, roughness: 0.3, metalness: 0.8 }],
  ['column_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['illuminator_', { color: 0xc7ced8, roughness: 0.35, metalness: 0.4 }],
  ['lamp_bulb', { color: 0xffffff, emissive: 0xc8b8ff, emissiveIntensity: 3 }],
  ['lamp_window', { color: 0x9b7bff, emissive: 0x6b4bff, emissiveIntensity: 1.5 }],
  ['lamp_housing', { color: 0x30363f, roughness: 0.5, metalness: 0.4, transparent: true, opacity: 1 }],
  ['lamp_', { color: 0x30363f, roughness: 0.5, metalness: 0.4 }],
  ['filter_wheel_glass', { color: 0x8ad8ff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.55, emissive: 0x113344 }],
  ['filter_wheel_', { color: 0x2a303b, roughness: 0.35, metalness: 0.7 }],
  ['sensor_', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

/** False colour for a wavelength: deep UV is drawn violet, the visible end blue-cyan. */
export function bandColor(lambda) {
  const t = Math.max(0, Math.min(1, (lambda - 190) / (450 - 190)));
  return new THREE.Color().setHSL(0.78 - 0.24 * t, 0.9, 0.62);
}

export async function buildScene(scene, { screenCanvas, waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // wafer: planar UVs from position, die-grid texture drawn by the page
  const waferMesh = G.wafer.getObjectByProperty('isMesh', true) ?? G.wafer.children[0];
  const geo = waferMesh.geometry;
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / (2 * R) + 0.5; uv[2 * i + 1] = 0.5 - pos.getZ(i) / (2 * R); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const waferTex = new THREE.CanvasTexture(waferCanvas);
  waferTex.colorSpace = THREE.SRGBColorSpace;
  waferTex.anisotropy = 8;
  const wm = mats.get('wafer_disc')[0];
  wm.map = waferTex;

  // ---- light path (false colour) ----
  const beamMat = () => new THREE.MeshBasicMaterial({ color: 0x9b7bff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const beam = (from, to, r) => {
    const len = from.distanceTo(to);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20, 1, true), beamMat());
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    scene.add(m);
    return m;
  };
  const beams = [
    beam(new THREE.Vector3(LAMP_X, SPLIT_Y, 0), new THREE.Vector3(-0.3, SPLIT_Y, 0), 0.7),      // lamp -> splitter
    beam(new THREE.Vector3(0, SPLIT_Y, 0), new THREE.Vector3(0, WZ + 0.02, 0), 0.5),           // splitter -> wafer
    beam(new THREE.Vector3(0.0, WZ + 0.02, 0), new THREE.Vector3(0, SENSOR_Y, 0), 0.32),       // wafer -> sensor (image)
  ];
  beams[2].material.opacity = 0.35;
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, WZ + 0.03, 0);
  scene.add(spot);
  const plasma = new THREE.PointLight(0xc8b8ff, 30, 14, 2);
  plasma.position.set(-25, SPLIT_Y, 0);
  scene.add(plasma);

  // ---- labels ----
  const L = {
    wafer: label('patterned wafer: identical dies'), stage: label('XY stage on granite'), lamp: label('broadband plasma light source'),
    wheel: label('wavelength-band filter [assumed form]'), split: label('beam splitter'), obj: label('objective (NA)'),
    sensor: label('low-noise sensor'), console: label('operator console'),
  };
  L.wafer.position.set(-10, WZ + 0.5, 12); scene.add(L.wafer);
  L.stage.position.set(18, 3, 18); scene.add(L.stage);
  L.lamp.position.set(-25, SPLIT_Y + 8.5, 0); scene.add(L.lamp);
  L.wheel.position.set(-17, SPLIT_Y + 7, 3); scene.add(L.wheel);
  L.split.position.set(4.5, SPLIT_Y + 2, 0); scene.add(L.split);
  L.obj.position.set(3.5, WZ + 3, 2); scene.add(L.obj);
  L.sensor.position.set(5, SENSOR_Y + 2, 0); scene.add(L.sensor);
  L.console.position.set(52, 30, 36); scene.add(L.console);

  return { root, G, mats, screenTex, waferTex, beams, spot, plasma, L };
}
