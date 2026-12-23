// 3D scene for the CD and shape page: the tool, plus a magnified block of channel holes whose
// shape is the live model.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './shape.glb?url';
import { profile, PITCH_NM } from './model.js';

export const WZ = 12;
export const R = 15;
export const INSET = new THREE.Vector3(-40, 26, 22);     // where the magnified hole block floats
const ZS = 14 / 8000;          // display units per nm, vertical
const XS = 0.022;              // display units per nm, lateral (≈12x the vertical scale, for visibility)

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['base_shield', { color: 0x30363f, roughness: 0.6, metalness: 0.5 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['tilt_', { color: 0xb9c1cc, roughness: 0.3, metalness: 0.85 }],
  ['wafer_disc', { physical: true, color: 0x3a4660, roughness: 0.3, metalness: 0.6, iridescence: 0.7, iridescenceThicknessRange: [300, 600] }],
  ['optical_arc', { color: 0x2a303b, roughness: 0.4, metalness: 0.6 }],
  ['optical_source_lens', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['optical_spectrometer_lens', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['optical_source', { color: 0xffb35c, roughness: 0.4, metalness: 0.3 }],
  ['optical_spectrometer', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['optical_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['xray_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['xray_source', { color: 0xd94a4a, roughness: 0.4, metalness: 0.4 }],
  ['xray_tube', { color: 0x30363f, roughness: 0.4, metalness: 0.6 }],
  ['xray_detector', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['xray_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

/** A tube following the hole profile: rings of vertices at each depth, centred on the tilted axis. */
function holeGeometry(h, segs = 28) {
  const p = profile(h, 50);
  const pos = [];
  const idx = [];
  p.forEach((s, i) => {
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      pos.push((s.x + s.r * Math.cos(a)) * XS, -s.z * ZS, s.r * Math.sin(a) * XS);
    }
  });
  for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * segs + j, b = i * segs + ((j + 1) % segs), c = a + segs, d = b + segs;
    idx.push(a, c, b, b, c, d);
  }
  // bottom cap
  const last = (p.length - 1) * segs, ctr = pos.length / 3;
  const pb = p[p.length - 1];
  pos.push(pb.x * XS, -pb.z * ZS, 0);
  for (let j = 0; j < segs; j++) idx.push(last + j, ctr, last + ((j + 1) % segs));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export async function buildScene(scene, { screenCanvas, detCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const screenTex = tex(screenCanvas); screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;
  const detTex = tex(detCanvas); detTex.flipY = false;
  for (const m of mats.get('xray_screen')) m.emissiveMap = detTex;

  const add = (m) => { scene.add(m); return m; };
  // beams: white-light oblique (optical) and an X-ray pencil through the wafer
  const beamMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  const optIn = add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 10, 12, 1, true), beamMat(0xfff1d6, 0.5)));
  const optOut = add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 10, 12, 1, true), beamMat(0x9fe6ff, 0.5)));
  const a = (65 * Math.PI) / 180;
  optIn.position.set(-5 * Math.sin(a), WZ + 5 * Math.cos(a), 0); optIn.rotation.z = a;
  optOut.position.set(5 * Math.sin(a), WZ + 5 * Math.cos(a), 0); optOut.rotation.z = -a;
  const xIn = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4, 12, 1, true), beamMat(0xff8a8a, 0.7)));
  xIn.position.set(0, WZ - 2.2, 0);
  const xOut = add(new THREE.Mesh(new THREE.ConeGeometry(2.6, 12.5, 32, 1, true), beamMat(0xff8a8a, 0.18)));
  xOut.position.set(0, WZ + 6.5, 0); xOut.rotation.x = Math.PI;

  // magnified hole block
  const inset = new THREE.Group();
  inset.position.copy(INSET);
  add(inset);
  const pitch = PITCH_NM * XS, depth = 8000 * ZS;
  const block = new THREE.Mesh(new THREE.BoxGeometry(pitch * 3, depth + 0.4, pitch * 3), new THREE.MeshPhysicalMaterial({ color: 0x2a4a7a, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }));
  block.position.y = -depth / 2 - 0.2 + 0.4;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(block.geometry), new THREE.LineBasicMaterial({ color: 0x5fd3ff, transparent: true, opacity: 0.5 }));
  edges.position.copy(block.position);
  inset.add(block, edges);
  // layer stripes on the front face (the alternating oxide/nitride stack of 3D NAND)
  for (let k = 0; k < 24; k++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(pitch * 3, depth / 48), new THREE.MeshBasicMaterial({ color: 0x5fd3ff, transparent: true, opacity: 0.08, depthWrite: false }));
    s.position.set(0, 0.2 - (k + 0.5) * (depth / 24), pitch * 1.5 + 0.01);
    inset.add(s);
  }
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x9fe6ff, emissive: 0x1a5a7a, roughness: 0.35, metalness: 0.1 });
  const holes = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), holeMat);
    m.position.set(i * pitch, 0.4, j * pitch);
    inset.add(m); holes.push(m);
  }
  const setHoles = (h) => { const g = holeGeometry(h); holes.forEach((m) => { m.geometry.dispose(); m.geometry = g; }); };

  const L = {
    optical: label('optical CD head (SpectraShape style)'), source: label('broadband light in'), spec: label('spectrometer'),
    xray: label('X-ray CD (Axion style)'), xsrc: label('X-ray source below the wafer'), det: label('area detector'),
    inset: label('channel holes, magnified (lateral ×12)'), console: label('operator console'),
  };
  L.optical.position.set(0, WZ + 26, 0);
  L.source.position.set(-16, WZ + 9, 0);
  L.spec.position.set(16, WZ + 9, 0);
  L.xray.position.set(6, WZ + 31, 0);
  L.xsrc.position.set(7, WZ - 8, 0);
  L.det.position.set(9, WZ + 27, 0);
  L.inset.position.copy(INSET).add(new THREE.Vector3(0, 2.2, 0));
  L.console.position.set(52, 30, 36);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, detTex, optIn, optOut, xIn, xOut, inset, setHoles, L };
}
