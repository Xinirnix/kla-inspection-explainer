// 3D scene for the W2W bonding page: a bonder (context), an IR overlay head and a PWG station.
// The two wafers in the bonder are generated here because their bow is part of the live model.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './bonding.glb?url';

export const WZ = 6;
export const R = 15;
export const EXAG = 40;
export const UM = 1 / 10000;
export const X = { bonder: -34, ir: 0, pwg: 40 };

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['bonder_lowchuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['bonder_', { color: 0xd9dee5, roughness: 0.55, metalness: 0.1 }],
  ['upper_pin', { color: 0xffb35c, roughness: 0.4, metalness: 0.4 }],
  ['upper_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['stage_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['ir_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['ir_focus', { color: 0xffb35c, roughness: 0.4, metalness: 0.3, emissive: 0x3a2000 }],
  ['ir_lamp', { color: 0x7d5bd6, roughness: 0.4, metalness: 0.3 }],
  ['ir_camera', { color: 0x7d5bd6, roughness: 0.45, metalness: 0.3 }],
  ['ir_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['pwg_ref', { color: 0x9fe6ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 }],
  ['pwg_head_f', { color: 0xe7ebf0, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.18 }],
  ['pwg_head', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['pwg_holder', { color: 0xb9c1cc, roughness: 0.3, metalness: 0.9 }],
  ['pwg_clip', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.3 }],
  ['pwg_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

function discGeometry(rings = 24, segs = 96) {
  const pos = [], uv = [], idx = [];
  pos.push(0, 0, 0); uv.push(0.5, 0.5);
  for (let i = 1; i <= rings; i++) for (let j = 0; j < segs; j++) {
    const r = (i / rings) * R, a = (j / segs) * Math.PI * 2;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    pos.push(x, 0, z); uv.push(x / (2 * R) + 0.5, 0.5 - z / (2 * R));
  }
  const id = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * segs + (j % segs));
  for (let j = 0; j < segs; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i + 1, j));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function bend(mesh, bowUm) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, bowUm * ((x * x + z * z) / (R * R)) * UM * EXAG); }
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

export async function buildScene(scene, { screenCanvas, padCanvas, mapCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const screenTex = tex(screenCanvas); screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  const padTex = tex(padCanvas);
  const waferMat = (c) => new THREE.MeshPhysicalMaterial({ color: c, map: padTex, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide, iridescence: 0.4, iridescenceThicknessRange: [300, 500] });
  const bottom = new THREE.Mesh(discGeometry(), waferMat(0xbfc8d8));
  bottom.position.set(X.bonder, WZ + 0.02, 0);
  const top = new THREE.Mesh(discGeometry(), waferMat(0x9fb0c8));
  scene.add(bottom, top);
  const setBows = (topUm, botUm) => { bend(bottom, botUm); bend(top, -topUm); };

  // bonded stack on the IR stage (thick disc) and the wafer standing in the PWG
  const mapTex = tex(mapCanvas);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.16, 96), [new THREE.MeshStandardMaterial({ color: 0x5a6371, roughness: 0.4, metalness: 0.6 }), new THREE.MeshPhysicalMaterial({ color: 0x3a4660, roughness: 0.25, metalness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x3a4660 })]);
  stack.position.set(X.ir, WZ + 0.08, 0);
  scene.add(stack);
  const pwgWafer = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ color: 0xffffff, map: mapTex, emissive: 0xffffff, emissiveMap: mapTex, emissiveIntensity: 0.35, roughness: 0.4, side: THREE.DoubleSide }));
  pwgWafer.position.set(X.pwg, 20, 0);
  scene.add(pwgWafer);

  const beamMat = new THREE.MeshBasicMaterial({ color: 0xb26bff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const irBeam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 24, 1, true), beamMat);
  irBeam.position.set(X.ir, WZ + 1.2, 0);
  scene.add(irBeam);
  const fringeMat = new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const fringes = [];
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 3.6, 64, 1, true), fringeMat); f.rotation.x = Math.PI / 2; f.position.set(X.pwg, 20, s * 2.6); scene.add(f); fringes.push(f); }

  const L = {
    bonder: label('bonder (context, not KLA)'), top: label('top wafer, face down'), bottom: label('bottom wafer'),
    ir: label('SWIR overlay head (irArcher style)'), stack: label('bonded pair: marks at the interface'),
    pwg: label('wafer geometry (PWG style): both faces at once'), console: label('operator console'),
  };
  L.bonder.position.set(X.bonder, 37.5, 0);
  L.top.position.set(X.bonder + 10, 24, 10);
  L.bottom.position.set(X.bonder + 10, WZ + 1, 14);
  L.ir.position.set(X.ir + 5, WZ + 26, 0);
  L.stack.position.set(X.ir + 8, WZ + 1, 14);
  L.pwg.position.set(X.pwg, 38, 0);
  L.console.position.set(72, 30, 36);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, padTex, mapTex, top, bottom, setBows, stack, pwgWafer, irBeam, beamMat, fringeMat, L };
}
