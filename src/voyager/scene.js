// 3D scene for the laser-scanning (Voyager / Puma) inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './voyager.glb?url';

export const WZ = 6;            // wafer surface height
export const R = 15;            // wafer radius
export const LD = 24;           // laser head distance from the spot
export const FOURIER_Y = WZ + 15 + 1.37;
const SENSOR_Y = WZ + 25;

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['wafer_disc', { physical: true, color: 0xffffff, roughness: 0.25, metalness: 0.45, iridescence: 0.8, iridescenceThicknessRange: [300, 600] }],
  ['laser_head', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['laser_expander', { color: 0xb9c1cc, roughness: 0.25, metalness: 0.9 }],
  ['laser_', { color: 0x5a6371, roughness: 0.4, metalness: 0.6 }],
  ['dump_', { color: 0x15181e, roughness: 0.8, metalness: 0.2 }],
  ['column_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['column_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2, transparent: true, opacity: 1 }],
  ['fourier_mask', { color: 0x000000, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['fourier_housing', { color: 0x2a303b, roughness: 0.35, metalness: 0.7, transparent: true, opacity: 1 }],
  ['sensor_', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

function planarUV(mesh, half, axisA = 'x', axisB = 'z') {
  const geo = mesh.geometry, pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const get = { x: (i) => pos.getX(i), y: (i) => pos.getY(i), z: (i) => pos.getZ(i) };
  for (let i = 0; i < pos.count; i++) { uv[2 * i] = get[axisA](i) / (2 * half) + 0.5; uv[2 * i + 1] = 0.5 - get[axisB](i) / (2 * half); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
const canvasTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export async function buildScene(scene, { screenCanvas, waferCanvas, pupilCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = canvasTex(screenCanvas);
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  const waferMesh = G.wafer.getObjectByProperty('isMesh', true);
  planarUV(waferMesh, R);
  const waferTex = canvasTex(waferCanvas);
  mats.get('wafer_disc')[0].map = waferTex;

  // the Fourier-plane mask shows the live pupil picture
  const maskMesh = G.fourier.getObjectByName('fourier_mask') ?? G.fourier.children.find((o) => o.name.startsWith('fourier_mask'));
  const mm = maskMesh.isMesh ? maskMesh : maskMesh.getObjectByProperty('isMesh', true);
  planarUV(mm, 3.0);
  const pupilTex = canvasTex(pupilCanvas);
  pupilTex.flipY = false;
  mats.get('fourier_mask')[0].emissiveMap = pupilTex;

  // ---- light paths: 266 nm drawn in false-colour violet ----
  const beamMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  const beam = (r, c = 0xa07bff, o = 0.6) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 20, 1, true), beamMat(c, o));
    scene.add(m);
    return m;
  };
  const setBeam = (m, from, to) => {
    m.scale.set(1, from.distanceTo(to), 1);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  };
  const incident = beam(0.22);
  const specular = beam(0.22, 0xa07bff, 0.45);
  // scattered light: a cone from the spot up into the objective, opacity follows the defect signal
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 0.05, 2.2, 32, 1, true), beamMat(0x6dffb0, 0.25));
  cone.position.set(0, WZ + 1.1, 0);
  scene.add(cone);
  const relay = beam(0.5, 0x6dffb0, 0.2);
  setBeam(relay, new THREE.Vector3(0, WZ + 2.4, 0), new THREE.Vector3(0, SENSOR_Y, 0));
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), beamMat(0xffffff, 0.9));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, WZ + 0.03, 0);
  scene.add(spot);

  const L = {
    wafer: label('EUV resist wafer, after develop'), stage: label('XY stage on granite'), laser: label('oblique laser'),
    dump: label('mirror reflection → beam dump'), obj: label('collection objective'), fourier: label('Fourier-plane filter'),
    sensor: label('sensor: 30 % higher QE'), console: label('operator console'),
  };
  L.wafer.position.set(-10, WZ + 0.5, 12); scene.add(L.wafer);
  L.stage.position.set(18, 3, 18); scene.add(L.stage);
  L.obj.position.set(4.5, WZ + 4, 0); scene.add(L.obj);
  L.fourier.position.set(6, FOURIER_Y + 1, 0); scene.add(L.fourier);
  L.sensor.position.set(5, SENSOR_Y + 5, 0); scene.add(L.sensor);
  L.console.position.set(52, 30, 36); scene.add(L.console);
  scene.add(L.laser, L.dump);

  return { root, G, mats, screenTex, waferTex, pupilTex, incident, specular, cone, relay, spot, setBeam, L };
}
