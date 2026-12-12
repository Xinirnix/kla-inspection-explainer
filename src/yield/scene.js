// 3D fab bay: etch tool (the process step), overhead rail with FOUPs, and the inspector.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './yield.glb?url';

export const RAIL_Y = 34;
export const ETCH_X = -34, INSP_X = 30;
export const ETCH_PORT = { y: 11.1, z: 13.5 }, INSP_PORT = { y: 11.1, z: 10.5 };

export const MATERIALS = [
  ['floor_tile', { color: 0x2a3140, roughness: 0.8 }],
  ['floor_', { color: 0x151a23, roughness: 0.9 }],
  ['etch_ch', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['etch_lid', { color: 0x5a6578, roughness: 0.35, metalness: 0.7 }],
  ['etch_port', { color: 0x3a4250, roughness: 0.5, metalness: 0.4 }],
  ['etch_', { color: 0xc9ced6, roughness: 0.5, metalness: 0.2 }],
  ['insp_band', { color: 0x5fd3ff, roughness: 0.4, emissive: 0x5fd3ff, emissiveIntensity: 0.4 }],
  ['insp_window', { color: 0x0a1220, roughness: 0.1, metalness: 0.6 }],
  ['insp_lamp', { color: 0x2a3140, roughness: 0.4, emissive: 0x7cf29a, emissiveIntensity: 0.8 }],
  ['insp_port', { color: 0x3a4250, roughness: 0.5, metalness: 0.4 }],
  ['insp_', { color: 0xe7ebf0, roughness: 0.45, metalness: 0.15 }],
  ['rail_', { color: 0x6b7385, roughness: 0.4, metalness: 0.7 }],
  ['foup_', { color: 0xd9dee5, roughness: 0.35, metalness: 0.1 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

export async function buildScene(scene, { screenCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // each FOUP gets its own shell material so a lot from the bad tool can turn red
  const foups = [];
  for (let i = 0; i < 6; i++) {
    const g = G[`foup_${i}`];
    const shell = new THREE.MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.35, metalness: 0.1 });
    g.traverse((o) => { if (o.isMesh && o.name.includes('shell')) { shell.aoMap = o.material.aoMap; o.material = shell; } });
    foups.push({ g, shell });
  }
  const chamberMats = mats.get('etch_ch') ?? [];
  const lampMats = mats.get('insp_lamp') ?? [];

  const L = {
    etch: label('etch tool (the process step)'), insp: label('patterned-wafer inspector'),
    rail: label('overhead transport with FOUPs (25 wafers each)'), console: label('yield engineer'),
  };
  L.etch.position.set(ETCH_X, 20, 0);
  L.insp.position.set(INSP_X, 24, -2);
  L.rail.position.set(0, RAIL_Y + 3, 14);
  L.console.position.set(4, 28, 34);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, foups, chamberMats, lampMats, L };
}
