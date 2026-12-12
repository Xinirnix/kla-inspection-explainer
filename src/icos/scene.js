// 3D scene for the packaged-IC inspector. Machine parts come from the Blender GLB; the parts,
// solder balls, laser light and flashes are built here because the model drives them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import glbUrl from './icos.glb?url';
import { BALL_D_MM } from './model.js';

// Positions from tools/blender/icos.py (Blender x, y, z -> three x, z, -y). 1 unit = 10 mm.
export const X = { tray: -52, s3d: -22, s2d: 0, side: 18, out: 52, rej: 36 };
export const HOLD_Y = 9.0;           // ball plane height while a part is shown to a camera
export const NOZZLE_DX = 2.4;        // nozzle spacing
const CUP_Y = 22 - 11.2 - 0.25;      // nozzle cup bottom, local to the nozzle group at rest
export const DEV_T = 0.12;           // body thickness
export const TRAY_TOP = 3.12;        // top tray surface
export const TAPE_Y = 0.8;
export const MM = 0.1;               // scene units per mm

export const MATERIALS = [
  ['cabinet_tower_0', { color: 0x2bd46b, emissive: 0x2bd46b, emissiveIntensity: 0.8, roughness: 0.3 }],
  ['cabinet_tower_1', { color: 0xffb35c, emissive: 0x4a2a00, roughness: 0.3 }],
  ['cabinet_tower_2', { color: 0xff6b8a, emissive: 0x30000a, roughness: 0.3 }],
  ['cabinet_lightbar', { color: 0xffffff, emissive: 0xdfefff, emissiveIntensity: 1.2 }],
  ['cabinet_top', { color: 0x2c333f, roughness: 0.5, metalness: 0.3 }],
  ['cabinet_', { color: 0xd8dde4, roughness: 0.55, metalness: 0.1 }],
  ['gantry_rail', { color: 0xb8c0cc, roughness: 0.22, metalness: 0.9 }],
  ['gantry_', { color: 0x2a313c, roughness: 0.45, metalness: 0.6 }],
  ['pick_', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.3 }],
  ['nozzles_cup', { color: 0x1a1d22, roughness: 0.8 }],
  ['nozzles_', { color: 0xb8c0cc, roughness: 0.25, metalness: 0.9 }],
  ['tray_in_elevator', { color: 0x3a4250, roughness: 0.5, metalness: 0.6 }],
  ['tray_in_guide', { color: 0xb8c0cc, roughness: 0.3, metalness: 0.8 }],
  ['tray_', { color: 0x1d2a44, roughness: 0.7, metalness: 0.0 }],           // JEDEC trays: dark carbon-filled plastic
  ['station3d_laser_lens', { color: 0xff3b3b, emissive: 0xff2020, emissiveIntensity: 1.5 }],
  ['station3d_lens', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['station3d_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['station2d_ring', { color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.3 }],
  ['station2d_lens', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['station2d_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['station_side_mirror', { color: 0xeef3f8, roughness: 0.02, metalness: 1.0 }],
  ['station_side_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['reject_', { color: 0xff6b8a, roughness: 0.6, metalness: 0.0 }],
  ['tape_reel', { color: 0x2a5ad8, roughness: 0.35, metalness: 0.0, transparent: true, opacity: 0.85 }],
  ['tape_cover', { color: 0xdfe6ee, roughness: 0.3 }],
  ['tape_track', { color: 0x1a1d22, roughness: 0.6 }],
  ['tape_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['device_mold', { color: 0x15171b, roughness: 0.75, metalness: 0.0 }],
  ['device_substrate', { color: 0x1f5a3a, roughness: 0.5, metalness: 0.1 }],
  ['device_pin1', { color: 0x9aa3b4, roughness: 0.4, metalness: 0.4 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

export async function buildScene(scene, screenCanvas) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);

  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  // ---- one device body geometry (merged from the GLB parts) for instancing ----
  G.device.updateMatrixWorld(true);
  const parts = [];
  const devMeshes = [];
  G.device.traverse((o) => { if (o.isMesh) devMeshes.push(o); });
  const inv = new THREE.Matrix4().copy(G.device.matrixWorld).invert();
  for (const m of devMeshes) {
    const g = m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    parts.push({ g, mat: m.material });
  }
  G.device.visible = false;

  // a carried device = cloned meshes (keeps per-part materials) + its balls
  const makeDevice = () => {
    const grp = new THREE.Group();
    for (const p of parts) { const m = new THREE.Mesh(p.g, p.mat); m.castShadow = true; grp.add(m); }
    return grp;
  };

  // ---- the four carried parts hang under the nozzle cups ----
  const carried = [];
  for (let i = 0; i < 4; i++) {
    const d = makeDevice();
    d.position.set((i - 1.5) * NOZZLE_DX, CUP_Y - DEV_T, 0);
    G.nozzles.add(d);
    carried.push(d);
  }

  // ---- solder balls on every carried part (the hero is nozzle 0) ----
  const ballGeo = new THREE.SphereGeometry(1, 16, 10);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.85 });
  const balls = carried.map((d) => {
    const im = new THREE.InstancedMesh(ballGeo, ballMat, 420);
    im.count = 0;
    im.castShadow = true;
    im.frustumCulled = false;
    d.add(im);
    return im;
  });

  // ---- devices waiting in the input tray, and placed ones in tape / output tray ----
  const body = mergeGeometries(parts.map((p) => p.g));
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.55, metalness: 0.1 });
  const trayParts = new THREE.InstancedMesh(body, bodyMat, 70);
  trayParts.castShadow = true;
  scene.add(trayParts);
  const outParts = new THREE.InstancedMesh(body, bodyMat, 40);
  scene.add(outParts);
  const rejParts = new THREE.InstancedMesh(body, bodyMat, 24);
  scene.add(rejParts);

  // ---- laser line fan at the 3D station (a sheet of red light) ----
  const fanGeo = new THREE.PlaneGeometry(1, 1);
  const fan = new THREE.Mesh(fanGeo, new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.25, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  fan.rotation.y = Math.PI / 2;         // sheet in the YZ plane: the line runs across the part (Z)
  const LASER_TOP = 6.45;
  fan.scale.set(2.2, HOLD_Y - LASER_TOP, 1);
  fan.position.set(X.s3d, (HOLD_Y + LASER_TOP) / 2, 0);
  scene.add(fan);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 1.8), new THREE.MeshBasicMaterial({ color: 0xff6060 }));
  line.position.set(X.s3d, HOLD_Y, 0);
  scene.add(line);
  const lineGlow = new THREE.PointLight(0xff3030, 3, 6, 2);
  lineGlow.position.set(X.s3d, HOLD_Y - 0.3, 0);
  scene.add(lineGlow);

  // ---- ring-light flash (2D) and side-view flash ----
  const flash2d = new THREE.PointLight(0xffffff, 0, 8, 2);
  flash2d.position.set(X.s2d, 7.2, 0);
  scene.add(flash2d);
  const flashSide = new THREE.PointLight(0x9fdcff, 0, 8, 2);
  flashSide.position.set(X.side, HOLD_Y - 1, 0);
  scene.add(flashSide);

  // ---- surface-defect marker on the hero part (underside, so the up-looking cameras see it) ----
  const defectMark = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffb35c }));
  carried[0].add(defectMark);
  const defectRing = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.16, 32), new THREE.MeshBasicMaterial({ color: 0x6dffb0, side: THREE.DoubleSide }));
  defectRing.rotation.x = Math.PI / 2;
  carried[0].add(defectRing);

  // ---- labels ----
  const L = {
    tray: label('input tray (JEDEC)'), pick: label('pick head · 4 nozzles = 4 rows per cycle'),
    s3d: label('3D metrology · laser + 2 cameras [assumed layout]'), s2d: label('2D · SPECTRUM+ colour, ring lights'),
    side: label('side inspection · 4 mirrors (5S)'), tape: label('T7: tape + reel'), trayOut: label('T3: output tray'),
    rej: label('reject bins'), console: label('operator console'),
  };
  L.tray.position.set(X.tray, 6.5, 6); scene.add(L.tray);
  L.pick.position.set(0, 29, 0); G.pick.add(L.pick);
  L.s3d.position.set(X.s3d, 2.5, 5.5); scene.add(L.s3d);
  L.s2d.position.set(X.s2d, 2.5, 5.5); scene.add(L.s2d);
  L.side.position.set(X.side, 2.5, 5.5); scene.add(L.side);
  L.tape.position.set(X.out, 26, 34); scene.add(L.tape);
  L.trayOut.position.set(X.out, 4, 0); scene.add(L.trayOut);
  L.rej.position.set(X.rej, 3.5, 7); scene.add(L.rej);
  L.console.position.set(-78, 46, 40); scene.add(L.console);

  return { root, G, mats, screenTex, carried, balls, trayParts, outParts, rejParts, fan, line, lineGlow, flash2d, flashSide, defectMark, defectRing, L };
}

export const BALL_R = (BALL_D_MM / 2) * MM;
