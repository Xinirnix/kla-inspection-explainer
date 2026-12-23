// 3D scene for the wafer-level-packaging inspector. The wafer is generated here because its
// warped shape is part of the live model.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './kronos.glb?url';

export const WZ = 6;
export const R = 15;
export const EXAG = 40;           // vertical exaggeration of the bow in 3D
export const UM = 1 / 10000;      // 1 unit = 10 mm

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['base_zrail', { color: 0x3a4250, roughness: 0.4, metalness: 0.7 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['frame_ring', { color: 0xb9c1cc, roughness: 0.3, metalness: 0.9 }],
  ['frame_tape', { color: 0x6b7fa8, roughness: 0.6, metalness: 0.0, transparent: true, opacity: 0.55 }],
  ['head_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['head_af', { color: 0xffb35c, roughness: 0.4, metalness: 0.3, emissive: 0x3a2000 }],
  ['head_camera', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['head_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

/** Polar-grid disc so the bow can bend it. */
function waferGeometry(rings = 36, segs = 120) {
  const pos = [], uv = [], idx = [];
  pos.push(0, 0, 0); uv.push(0.5, 0.5);
  for (let i = 1; i <= rings; i++) for (let j = 0; j < segs; j++) {
    const r = (i / rings) * R, a = (j / segs) * Math.PI * 2;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    pos.push(x, 0, z); uv.push(x / (2 * R) + 0.5, 0.5 - z / (2 * R));
  }
  const id = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * segs + (j % segs));
  for (let j = 0; j < segs; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
    idx.push(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i + 1, j));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export async function buildScene(scene, { screenCanvas, waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const screenTex = tex(screenCanvas);
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  const waferTex = tex(waferCanvas);
  const wafer = new THREE.Mesh(waferGeometry(), new THREE.MeshPhysicalMaterial({ map: waferTex, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide, iridescence: 0.4, iridescenceThicknessRange: [300, 500] }));
  wafer.castShadow = wafer.receiveShadow = true;
  wafer.position.y = WZ - 0.05;
  G.stage_x.add(wafer);

  const bow = (bowUm, stepUm = 0) => {
    const p = wafer.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r2 = (x * x + z * z) / (R * R);
      // diced: each die sits a little higher or lower on the tape [assumed pattern]
      const die = stepUm ? (((Math.floor(x / 1.0) * 7 + Math.floor(z / 1.0) * 13) % 5) - 2) / 2 * stepUm : 0;
      p.setY(i, (bowUm * r2 + die) * UM * EXAG);
    }
    p.needsUpdate = true;
    wafer.geometry.computeVertexNormals();
  };

  const add = (m) => { scene.add(m); return m; };
  const light = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })));
  light.rotation.x = Math.PI;

  const L = {
    head: label('high-resolution optics'), af: label('autofocus sensor'), wafer: label('packaging wafer: RDL, pillars, bumps'),
    frame: label('tape frame (diced wafer)'), stage: label('XY stage'), console: label('operator console'),
  };
  L.stage.position.set(18, 3, 18);
  L.head.position.set(5, WZ + 15, 0);
  L.af.position.set(5.5, WZ + 7, 2);
  L.frame.position.set(-19, WZ + 1, 6);
  L.wafer.position.set(-8, WZ + 1.2, 12);
  L.console.position.set(52, 30, 36);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, waferTex, wafer, bow, light, L };
}
