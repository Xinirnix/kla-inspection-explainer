// 3D scene for the die sorter. Machine parts come from the Blender GLB; the wafer, the die,
// the IR light and the flashes are built here because the model drives them.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './f260.glb?url';

// Positions from tools/blender/f260.py (Blender x, y, z -> three x, z, -y). 1 unit = 10 mm.
export const X = { frame: -38, bot: -4, swir: 12, lgc: 26, rej: 37, out: 48 };
export const HOLD_Y = 8.0;
export const WAFER_Y = 2.25;
export const TAPE_Y = 0.85;
const CUP_Y = 20 - 10.7 - 0.25;      // nozzle cup bottom at rest

export const MATERIALS = [
  ['cabinet_tower_0', { color: 0x2bd46b, emissive: 0x2bd46b, emissiveIntensity: 0.8, roughness: 0.3 }],
  ['cabinet_tower_1', { color: 0xffb35c, emissive: 0x4a2a00, roughness: 0.3 }],
  ['cabinet_tower_2', { color: 0xff6b8a, emissive: 0x30000a, roughness: 0.3 }],
  ['cabinet_lightbar', { color: 0xffffff, emissive: 0xdfefff, emissiveIntensity: 1.2 }],
  ['cabinet_top', { color: 0x2c333f, roughness: 0.5, metalness: 0.3 }],
  ['cabinet_', { color: 0xd8dde4, roughness: 0.55, metalness: 0.1 }],
  ['table_ejector', { color: 0xb8c0cc, roughness: 0.25, metalness: 0.9 }],
  ['table_', { color: 0x3a4250, roughness: 0.45, metalness: 0.6 }],
  ['frame_ring', { color: 0xb9c1cc, roughness: 0.3, metalness: 0.9 }],
  ['frame_tape', { color: 0x6b7fa8, roughness: 0.6, metalness: 0.0, transparent: true, opacity: 0.5 }],
  ['gantry_rail', { color: 0xb8c0cc, roughness: 0.22, metalness: 0.9 }],
  ['gantry_', { color: 0x2a313c, roughness: 0.45, metalness: 0.6 }],
  ['pick_', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.3 }],
  ['nozzle_cup', { color: 0x1a1d22, roughness: 0.8 }],
  ['nozzle_', { color: 0xb8c0cc, roughness: 0.25, metalness: 0.9 }],
  ['cam_top_ring', { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.3 }],
  ['cam_top_lens', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['cam_top_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['cam_bot_ring', { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.3 }],
  ['cam_bot_lens', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['cam_bot_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['swir_lamp', { color: 0x8a2be2, emissive: 0x6a1bb2, emissiveIntensity: 0.8, roughness: 0.4 }],
  ['swir_lens', { color: 0x2a1030, roughness: 0.1, metalness: 0.6 }],
  ['swir_cam', { color: 0x7d5bd6, roughness: 0.35, metalness: 0.4 }],
  ['swir_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['lgc_cam', { color: 0xffb35c, roughness: 0.35, metalness: 0.4 }],
  ['lgc_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7, transparent: true, opacity: 1 }],
  ['reject_', { color: 0xff6b8a, roughness: 0.6, metalness: 0.0 }],
  ['reel_', { color: 0x2a5ad8, roughness: 0.35, metalness: 0.0, transparent: true, opacity: 0.85 }],
  ['tape_track', { color: 0x1a1d22, roughness: 0.6 }],
  ['tape_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['tray_', { color: 0x1d2a44, roughness: 0.7, metalness: 0.0 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export async function buildScene(scene, { screenCanvas, waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const screenTex = tex(screenCanvas);
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // diced wafer on the tape frame (moves with the frame)
  const waferTex = tex(waferCanvas);
  const wafer = new THREE.Mesh(new THREE.CircleGeometry(15, 128), new THREE.MeshPhysicalMaterial({ map: waferTex, roughness: 0.3, metalness: 0.5, iridescence: 0.5, iridescenceThicknessRange: [300, 500] }));
  wafer.rotation.x = -Math.PI / 2;
  wafer.position.y = 0.05;
  wafer.receiveShadow = true;
  G.frame.add(wafer);

  // the die that travels: silicon body (dark, glossy) + a bright top for the bumps/pads
  const die = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshPhysicalMaterial({ color: 0x3a4660, roughness: 0.25, metalness: 0.6, transparent: true, opacity: 1 }));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ color: 0xd9a35c, roughness: 0.4, metalness: 0.7 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.501;
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.8), new THREE.MeshBasicMaterial({ color: 0xff6b8a }));
  crack.position.set(0.15, 0, 0.502); crack.rotation.z = 0.2; crack.visible = false;
  die.add(body, top, crack);
  body.castShadow = true;
  scene.add(die);

  // IR light paths in the SWIR station (false colour) and a camera flash per station
  const add = (m) => { scene.add(m); return m; };
  const irMat = new THREE.MeshBasicMaterial({ color: 0xb26bff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const ir = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.4, 16, 1, true), irMat));
    m.position.set(X.swir + 2.0 * Math.cos(a), HOLD_Y, -2.0 * Math.sin(a));
    m.rotation.set(0, a, Math.PI / 2);
    ir.push(m);
  }
  const irUp = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.4, 24, 1, true), irMat));
  irUp.position.set(X.swir, HOLD_Y - 2.1, 0);
  const flashMat = () => new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const flash = {
    top: add(new THREE.Mesh(new THREE.ConeGeometry(1.2, 7, 24, 1, true), flashMat())),
    bot: add(new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.4, 24, 1, true), flashMat())),
    lgc: add(new THREE.Mesh(new THREE.ConeGeometry(0.6, 4, 16, 1, true), flashMat())),
  };
  flash.top.position.set(X.frame, WAFER_Y + 3.6, 0);
  flash.bot.position.set(X.bot, HOLD_Y - 1.3, 0); flash.bot.rotation.x = Math.PI;
  flash.lgc.position.set(X.lgc, HOLD_Y - 1.8, 0); flash.lgc.rotation.x = Math.PI;
  flash.lgc.material.color.set(0xffb35c);

  const L = {
    frame: label('diced wafer on tape frame'), top: label('top camera (visible)'), pick: label('picker'),
    bot: label('bottom camera (visible)'), swir: label('SWIR sidewall station'), lgc: label('laser groove module'),
    out: label('tape output'), rej: label('reject bin'), console: label('operator console'),
  };
  L.frame.position.set(X.frame - 10, 3, 14);
  L.top.position.set(X.frame + 3, 15.5, 0);
  L.pick.position.set(X.frame + 6, 24, 0);
  L.bot.position.set(X.bot, 1.5, 6);
  L.swir.position.set(X.swir, 11, 0);
  L.lgc.position.set(X.lgc, 11.5, 0);
  L.out.position.set(X.out, 3, 12);
  L.rej.position.set(X.rej, 3, 5);
  L.console.position.set(-62, 40, 44);
  Object.values(L).forEach((l) => scene.add(l));
  return { root, G, mats, screenTex, waferTex, die, body, crack, ir, irUp, irMat, flash, L, CUP_Y };
}
