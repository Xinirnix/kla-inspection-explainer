// 3D scene for the laser-scanning (Voyager / Puma) inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import { PLATFORM_MATERIALS, COLUMN_MATERIALS } from '../bbp/scene.js';
import { COMMON_MATERIALS, patternedWafer, planarUV, lightShape, halo, screenOn } from '../bbp/wafer.js';
import glbUrl from './voyager.glb?url';

export const WZ = 6;            // wafer surface height
export const R = 15;            // wafer radius
export const LD = 24;           // laser head distance from the spot
export const FOURIER_Y = WZ + 15;
export const PUPIL_R = 2.65;    // radius of the collected light in the Fourier plane
const SENSOR_Y = WZ + 25;

export const MATERIALS = [
  ...PLATFORM_MATERIALS,
  ['laser_head', { color: 0x343c49, roughness: 0.4, metalness: 0.5 }],
  ['laser_fins', { color: 0x59636f, roughness: 0.4, metalness: 0.8 }],
  ['laser_expander', { color: 0xb9c1cc, roughness: 0.25, metalness: 0.9 }],
  ['laser_', { color: 0x5a6371, roughness: 0.4, metalness: 0.6 }],
  ['dump_mouth', { color: 0x59636f, roughness: 0.4, metalness: 0.8 }],
  ['dump_', { color: 0x20252e, roughness: 0.7, metalness: 0.3 }],
  ['fourier_mask', { color: 0x000000, roughness: 0.6 }],
  ['fourier_ring', { color: 0xc2ccd8, roughness: 0.25, metalness: 0.95 }],
  ['fourier_housing', { color: 0x39424f, roughness: 0.35, metalness: 0.75 }],
  ...COLUMN_MATERIALS,
  ...COMMON_MATERIALS,
];

const canvasTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export async function buildScene(scene, { screenCanvas, waferCanvas, pupilCanvas, keyLight }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = screenOn(G, screenCanvas);
  const wafer = patternedWafer(G.wafer.getObjectByProperty('isMesh', true), R, waferCanvas, keyLight.position);
  wafer.tint.set(0xc6e4b4);          // resist, false colour

  // the Fourier-plane mask shows the live pupil picture, unlit
  const maskMesh = G.fourier.getObjectByName('fourier_mask');
  planarUV(maskMesh, 3.0);
  const pupilTex = canvasTex(pupilCanvas);
  maskMesh.material = new THREE.MeshBasicMaterial({ map: pupilTex, transparent: true, opacity: 0.96, side: THREE.DoubleSide });

  // ---- light paths: 266 nm drawn in false-colour violet ----
  const setBeam = (m, from, to) => {
    m.scale.set(1, from.distanceTo(to), 1);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  };
  // unit-length beam: hot core in a soft sleeve
  const beam = (r) => {
    const core = lightShape([[r * 0.5, -0.5], [r * 0.5, 0.5]], 0x9b6bff, 0.9, 4);
    core.add(lightShape([[r * 1.8, -0.5], [r * 1.8, 0.5]], 0x9b6bff, 0.16, 1.6));
    scene.add(core);
    return core;
  };
  const incident = beam(0.24);
  const specular = beam(0.24);
  // light scattered by the defect fills the whole lens and the whole pupil
  const cone = lightShape([[0.02, 0.02], [1.65, 2.3], [2.4, 4.3], [PUPIL_R, 5.7], [PUPIL_R, 14.9]], 0x4dffa0, 0.1, 1.5);
  cone.position.y = WZ;
  scene.add(cone);
  const relay = lightShape([[PUPIL_R, 15.1], [PUPIL_R, 19.8], [1.5, 23.9], [0.15, 25]], 0x4dffa0, 0.1, 1.5);
  relay.position.y = WZ;
  scene.add(relay);
  const spot = halo(0xcbb4ff, 2, 0.8, 2.2);
  spot.position.set(0, WZ + 0.06, 0);
  scene.add(spot);

  // diffraction orders of the pattern: one thin ray each, from the spot through the lens to the mask
  const rayGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({ color: glow(0xa070ff, 2.6), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  const rays = new THREE.InstancedMesh(rayGeo, rayMat, 600);
  rays.frustumCulled = false;
  rays.renderOrder = 2;
  scene.add(rays);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), Dv = new THREE.Vector3();
  function setRays(orders, NA, filter) {
    let n = 0;
    const seg = (r) => {
      Dv.copy(B).sub(A);
      const len = Dv.length();
      if (n >= 600 || len < 1e-4) return;
      Q.setFromUnitVectors(UP, Dv.divideScalar(len));
      rays.setMatrixAt(n++, M.compose(A.clone().add(B).multiplyScalar(0.5), Q, new THREE.Vector3(r, len, r)));
      A.copy(B);
    };
    for (const o of orders) {
      if (o.specular && !o.collected) continue;       // that one is the mirror beam
      const c = Math.sqrt(Math.max(0, 1 - o.u * o.u - o.v * o.v));
      A.set(0, WZ, 0);
      if (!o.collected) { B.set(o.u, c, -o.v).multiplyScalar(5.5).add(A); seg(0.022); continue; }
      const r = o.specular ? 0.16 : 0.07, x = (o.u / NA) * PUPIL_R, z = (-o.v / NA) * PUPIL_R;
      B.set((o.u / c) * 2.4, WZ + 2.4, (-o.v / c) * 2.4); seg(r);
      B.set(x, WZ + 5.7, z); seg(r);
      B.set(x, FOURIER_Y, z); seg(r);
      if (filter) continue;                            // blocked by its dot on the mask
      B.set(x, WZ + 19.8, z); seg(r);
      B.set(x * 0.57, WZ + 23.9, z * 0.57); seg(r);
      B.set(x * 0.05, SENSOR_Y, z * 0.05); seg(r);
    }
    rays.count = n;
    rays.instanceMatrix.needsUpdate = true;
  }

  const L = {
    wafer: label('EUV resist wafer, after develop'), stage: label('XY stage on granite'), laser: label('oblique laser'),
    dump: label('mirror reflection → beam dump'), obj: label('collection objective, cut open'), fourier: label('Fourier-plane mask'), orders: label('pattern orders'),
    sensor: label('sensor: 30 % higher QE'),
  };
  L.wafer.position.set(-10, WZ + 0.5, 12); scene.add(L.wafer);
  L.stage.position.set(18, 3, 18); scene.add(L.stage);
  L.obj.position.set(5.5, WZ + 5, 0); scene.add(L.obj);
  L.orders.position.set(-5.5, WZ + 10, 1); scene.add(L.orders);
  L.fourier.position.set(7, FOURIER_Y + 1.2, 0); scene.add(L.fourier);
  L.sensor.position.set(6.5, SENSOR_Y + 3, 2); scene.add(L.sensor);
  scene.add(L.laser, L.dump);

  return { root, G, mats, screenTex, wafer, pupilTex, incident, specular, cone, relay, rays, setRays, spot, setBeam, L };
}
