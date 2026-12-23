// 3D scene for the broadband-plasma patterned-wafer inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import { COMMON_MATERIALS, patternedWafer, lightShape, halo, screenOn } from './wafer.js';
import glbUrl from './bbp.glb?url';

export const WZ = 6;            // wafer surface height
export const R = 15;            // wafer radius (units of 10 mm)
const SPLIT_Y = WZ + 22.7;
const SENSOR_Y = WZ + 32.4;
const BULB_X = -28.5, WINDOW_X = -20.3;

export const PLATFORM_MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.75, metalness: 0.05 }],
  ['base_frame', { color: 0x12161e, roughness: 0.6, metalness: 0.4 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_cable', { color: 0x12151b, roughness: 0.7, metalness: 0.1 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.45, metalness: 0.9 }],
  ['base_', { color: 0x5b6675, roughness: 0.5, metalness: 0.3 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_mirror', { color: 0xc8d6e6, roughness: 0.38, metalness: 1 }],
  ['stage_cable', { color: 0x12151b, roughness: 0.7, metalness: 0.1 }],
  ['stage_rail', { color: 0x9aa4b2, roughness: 0.3, metalness: 0.9 }],
  ['stage_', { color: 0x3a4250, roughness: 0.42, metalness: 0.65 }],
];
export const COLUMN_MATERIALS = [
  ['column_boltring', { color: 0x59636f, roughness: 0.35, metalness: 0.9 }],
  ['column_objective', { color: 0x2b323d, roughness: 0.32, metalness: 0.8, side: THREE.DoubleSide }],
  ['column_turret', { color: 0x8d98a7, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }],
  ['column_spare', { color: 0x2a303b, roughness: 0.3, metalness: 0.8 }],
  ['column_', { color: 0xaeb8c5, roughness: 0.42, metalness: 0.35, side: THREE.DoubleSide }],
  ['sensor_', { color: 0x3f9fc4, roughness: 0.45, metalness: 0.35 }],
  ['sensorfin', { color: 0x59636f, roughness: 0.4, metalness: 0.8 }],
  ['sensorport', { color: 0xc79a4a, roughness: 0.3, metalness: 0.9 }],
];
const MATERIALS = [
  ...PLATFORM_MATERIALS, ...COLUMN_MATERIALS,
  ['mirror_plate', { color: 0xbfe4ff, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }],
  ['mirror_lamp', { color: 0xd9c9a0, roughness: 0.22, metalness: 1, side: THREE.DoubleSide }],
  ['illuminator_wheel', { color: 0x2a303b, roughness: 0.4, metalness: 0.7 }],
  ['illuminator_', { color: 0x9aa4b2, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide }],
  ['lamp_bulb', { color: 0xcfe0ff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }],
  ['lamp_fins', { color: 0x59636f, roughness: 0.4, metalness: 0.8 }],
  ['lamp_stem', { color: 0xc2ccd8, roughness: 0.3, metalness: 0.9 }],
  ['lamp_window', { color: 0x8d98a7, roughness: 0.3, metalness: 0.85 }],
  ['lamp_', { color: 0x3a424f, roughness: 0.5, metalness: 0.4 }],
  ['filter_wheel_glass', { color: 0x8ad8ff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.6, depthWrite: false }],
  ['filter_wheel_rings', { color: 0xc2ccd8, roughness: 0.3, metalness: 0.9 }],
  ['filter_wheel_', { color: 0x353d4a, roughness: 0.35, metalness: 0.75 }],
  ...COMMON_MATERIALS,
];

/** False colour for a wavelength: deep UV is drawn violet, the visible end blue-cyan. */
export function bandColor(lambda) {
  const t = Math.max(0, Math.min(1, (lambda - 190) / (450 - 190)));
  return new THREE.Color().setHSL(0.78 - 0.27 * t, 0.95, 0.6);
}

export async function buildScene(scene, { screenCanvas, waferCanvas, bands, keyLight }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = screenOn(G, screenCanvas);
  const wafer = patternedWafer(G.wafer.getObjectByProperty('isMesh', true), R, waferCanvas, keyLight.position);

  // each filter glass has the colour of its band
  const glasses = [];
  G.filter_wheel.traverse((o) => { const k = /filter_wheel_glass_(\d)/.exec(o.name); if (k && o.isMesh) glasses[+k[1]] = o; });
  glasses.forEach((o, k) => { const c = bandColor(bands[k]); o.material.color.copy(c); o.material.emissive.copy(c).multiplyScalar(0.35); });

  // ---- light path (false colour): plasma -> mirror -> filter -> relay -> splitter -> objective -> wafer -> sensor ----
  const add = (m) => { scene.add(m); return m; };
  const alongX = (pts, o) => { const m = add(lightShape(pts, 0xffffff, o)); m.rotation.z = -Math.PI / 2; m.position.set(0, SPLIT_Y, 0); return m; };
  // before the filter the light is broadband: white
  const raw = [alongX([[0.35, BULB_X], [3.2, BULB_X + 1.6], [1.35, WINDOW_X], [1.05, -17.4]], 0.05)];
  const beams = [
    alongX([[1.05, -17], [1.25, -13.4], [0.75, -8.6], [1.0, -4.4], [1.0, 0]], 0.17),
    add(lightShape([[0.02, WZ + 0.02], [0.72, WZ + 1.5], [1.1, WZ + 2.35], [1.3, WZ + 3.25], [1.2, WZ + 4.2], [1.2, WZ + 13.1], [1.0, WZ + 14], [1.0, SPLIT_Y]], 0xffffff, 0.17)),
  ];
  // the image comes back up through the same lenses, drawn as a thin bright core
  const image = [add(lightShape([[0.02, WZ + 0.02], [0.3, WZ + 1.5], [0.42, WZ + 4.2], [0.42, WZ + 14], [0.36, SPLIT_Y], [0.5, WZ + 28.7], [0.12, SENSOR_Y]], 0xffffff, 0.22))];
  const spot = halo(0xffffff, 1.6, 0.9, 2.5);
  spot.position.set(0, WZ + 0.06, 0);
  scene.add(spot);
  // the plasma itself: a hot core in the bulb with a wide halo
  const core = add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), new THREE.MeshBasicMaterial({ color: glow(0xe6dcff, 7) })));
  core.position.set(BULB_X, SPLIT_Y, 0);
  core.scale.set(0.8, 1.25, 0.8);
  const corona = halo(0xc3b0ff, 5, 0.55, 1.6);
  corona.position.copy(core.position);
  scene.add(corona);
  const plasma = new THREE.PointLight(0xc8b8ff, 30, 12, 2);
  plasma.position.set(BULB_X + 0.6, SPLIT_Y, 2);
  scene.add(plasma);

  // ---- labels ----
  const L = {
    wafer: label('patterned wafer: identical dies'), stage: label('XY stage on granite'), lamp: label('broadband plasma light source'),
    wheel: label('wavelength-band filter [assumed form]'), split: label('beam splitter'), obj: label('objective (NA), cut open'),
    sensor: label('low-noise sensor'), spot: label('optical spot'),
  };
  L.wafer.position.set(-10, WZ + 0.5, 12); scene.add(L.wafer);
  L.stage.position.set(18, 3, 18); scene.add(L.stage);
  L.lamp.position.set(-27, SPLIT_Y - 6.6, 5); scene.add(L.lamp);
  L.wheel.position.set(-14, SPLIT_Y + 8.6, 0); scene.add(L.wheel);
  L.split.position.set(5.6, SPLIT_Y, 2); scene.add(L.split);
  L.obj.position.set(5.6, WZ + 3.6, 0); scene.add(L.obj);
  L.sensor.position.set(6, SENSOR_Y + 3, 3); scene.add(L.sensor);
  L.spot.position.set(2.6, WZ + 0.2, 1.5); scene.add(L.spot);

  return { root, G, mats, screenTex, wafer, beams, image, raw, spot, core, corona, plasma, L };
}
