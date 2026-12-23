// 3D scene for the packaged-IC inspector. Machine parts come from the Blender GLB; the parts,
// solder balls, laser light and flashes are built here because the model drives them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './icos.glb?url';
import { buildTape, TAPE_FLOOR } from './tape.js';
import { BALL_D_MM } from './model.js';

// Positions from tools/blender/icos.py (Blender x, y, z -> three x, z, -y). 1 unit = 10 mm.
export const X = { tray: -38, s3d: -13, s2d: 0, side: 4.8, rej: [14.5, 20, 25.5], tape: 36, trayOut: 47, reel: 60 };
export const HOLD_Y = 9.0;           // ball plane height while a part is shown to a camera
export const NOZZLE_DX = 2.4;        // nozzle spacing = tray pocket pitch = tape pitch [assumed]
export const ROW_DZ = 2.5;           // tray row pitch [assumed]
export const COLS = 12, ROWS = 5;    // pockets per tray [assumed]
export const CUP_Y = 22 - 11.45;     // nozzle cup bottom, local to the nozzle group at rest
export const DEV_T = 0.12;           // body thickness
const BALL_DROP = 0.03;              // a part stands on its solder balls
export const TRAY_TOP = 3.67 + BALL_DROP;      // where parts rest in the input tray
export const OUT_TOP = 2.87 + BALL_DROP;       // and in the output tray
export const TAPE_Y = TAPE_FLOOR + BALL_DROP;        // and in a tape pocket
export const BIN_FLOOR = 0.42;
export const MM = 0.1;               // scene units per mm

export const MATERIALS = [
  ['cabinet_tower_0', { color: 0x2bd46b, emissive: 0x2bd46b, emissiveIntensity: 1.6, roughness: 0.3 }],
  ['cabinet_tower_1', { color: 0x6a4312, emissive: 0x2a1800, roughness: 0.3 }],
  ['cabinet_tower_2', { color: 0x5e1f2c, emissive: 0x200008, roughness: 0.3 }],
  ['cabinet_lightbar', { color: 0xffffff, emissive: 0xcfe4ff, emissiveIntensity: 1.7 }],
  ['cabinet_top', { color: 0x464e5a, roughness: 0.5, metalness: 0.3 }],
  ['cabinet_holes', { color: 0x04060a, roughness: 0.9 }],
  ['cabinet_wall', { color: 0x323b49, roughness: 0.6, metalness: 0.25 }],
  ['cabinet_duct', { color: 0x141a23, roughness: 0.6, metalness: 0.2 }],
  ['cabinet_rails', { color: 0xaab4c2, roughness: 0.25, metalness: 0.9 }],
  ['cabinet_trim', { color: 0x161b24, roughness: 0.4, metalness: 0.4 }],
  ['cabinet_', { color: 0x98a2b0, roughness: 0.5, metalness: 0.15 }],
  ['gantry_rail', { color: 0xb8c0cc, roughness: 0.2, metalness: 0.95 }],
  ['gantry_chain', { color: 0x0f1319, roughness: 0.6 }],
  ['gantry_', { color: 0x333d4c, roughness: 0.42, metalness: 0.6 }],
  ['pick_accent', { color: 0x5fd3ff, emissive: 0x5fd3ff, emissiveIntensity: 2.2 }],
  ['pick_drives', { color: 0x1b212b, roughness: 0.35, metalness: 0.5 }],
  ['pick_', { color: 0x98a4b4, roughness: 0.32, metalness: 0.65 }],
  ['nozzles_cup', { color: 0x20242b, roughness: 0.75 }],
  ['nozzles_hose', { color: 0x3a8fb5, roughness: 0.35, transparent: true, opacity: 0.7 }],
  ['nozzles_', { color: 0xb8c0cc, roughness: 0.22, metalness: 0.95 }],
  ['stations_plate', { color: 0x67727f, roughness: 0.38, metalness: 0.75 }],
  ['stations_bolts', { color: 0xaab4c2, roughness: 0.25, metalness: 0.9 }],
  ['stations_cable', { color: 0x0b0e13, roughness: 0.55 }],
  ['tray_in_elevator', { color: 0x4a5462, roughness: 0.4, metalness: 0.7 }],
  ['tray_in_guide', { color: 0xb8c0cc, roughness: 0.3, metalness: 0.8 }],
  ['tray_out_elevator', { color: 0x4a5462, roughness: 0.4, metalness: 0.7 }],
  ['tray_', { color: 0x2c3340, roughness: 0.62, metalness: 0.0 }],           // JEDEC trays: dark carbon-filled plastic
  ['station3d_laser_lens', { color: 0xff3b3b, emissive: 0xff2020, emissiveIntensity: 5 }],
  ['station3d_lens', { color: 0x0b1420, roughness: 0.05, metalness: 0.6, emissive: 0x0a2a3a }],
  ['station3d_barrel', { color: 0x14181f, roughness: 0.3, metalness: 0.7 }],
  ['station3d_cam', { color: 0x8f9aa9, roughness: 0.35, metalness: 0.6 }],
  ['station3d_laser', { color: 0x222934, roughness: 0.35, metalness: 0.6 }],
  ['station3d_', { color: 0x5b6675, roughness: 0.32, metalness: 0.8 }],
  ['station2d_ring', { color: 0xffffff, emissive: 0xe9f4ff, emissiveIntensity: 0.15, roughness: 0.3 }],
  ['station2d_lens', { color: 0x0b1420, roughness: 0.05, metalness: 0.6, emissive: 0x0a2a3a }],
  ['station2d_barrel', { color: 0x14181f, roughness: 0.3, metalness: 0.7 }],
  ['station2d_shell', { color: 0x1a1f28, roughness: 0.4, metalness: 0.6 }],
  ['station2d_', { color: 0x8f9aa9, roughness: 0.35, metalness: 0.65 }],
  ['station_side_mirror', { color: 0xeef3f8, roughness: 0.02, metalness: 1.0 }],
  ['station_side_lens', { color: 0x0b1420, roughness: 0.05, metalness: 0.6, emissive: 0x0a2a3a }],
  ['station_side_barrel', { color: 0x14181f, roughness: 0.3, metalness: 0.7 }],
  ['station_side_frame', { color: 0x2b333f, roughness: 0.35, metalness: 0.7 }],
  ['station_side_', { color: 0x8f9aa9, roughness: 0.35, metalness: 0.65 }],
  ['reject_plate', { color: 0x67727f, roughness: 0.4, metalness: 0.7 }],
  ['reject_tag', { color: 0xff6b8a, emissive: 0xff4468, emissiveIntensity: 0.4 }],
  ['reject_', { color: 0x333c49, roughness: 0.55, metalness: 0.05 }],
  ['tape_reel_flange', { color: 0x24508c, roughness: 0.35, transparent: true, opacity: 0.45, depthWrite: false }],
  ['tape_reel_wound', { color: 0x15181e, roughness: 0.5 }],
  ['tape_reel_hub', { color: 0x274f8c, roughness: 0.35 }],
  ['tape_cover_flange', { color: 0xcfd8e4, roughness: 0.3, transparent: true, opacity: 0.45 }],
  ['tape_cover_roll', { color: 0x9fc4d8, roughness: 0.25 }],
  ['tape_track', { color: 0x67727f, roughness: 0.35, metalness: 0.75 }],
  ['tape_shoe', { color: 0xc98a3a, roughness: 0.3, metalness: 0.7 }],
  ['tape_', { color: 0x8f9aa9, roughness: 0.35, metalness: 0.65 }],
  ['device_mold', { color: 0x23272e, roughness: 0.75, metalness: 0.0 }],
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
  const noz = [0, 1, 2, 3].map((i) => G[`noz_${i}`]);
  for (let i = 0; i < 4; i++) {
    const d = makeDevice();
    d.position.set(0, CUP_Y - DEV_T, 0);
    noz[i].add(d);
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
  const body = mergeGeometries(parts.map((p) => {
    const g = p.g.clone(), c = p.mat.color;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  }));
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 });
  const partCloud = (n) => {
    const im = new THREE.InstancedMesh(body, bodyMat, n);
    im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(im);
    return im;
  };
  const trayParts = partCloud(COLS * ROWS);
  const outParts = partCloud(COLS * ROWS);
  const rejParts = partCloud(80);

  const tape = buildTape(G.tape);

  // ---- laser: a glowing sheet that fans out from the projector, and the line it draws on the balls ----
  const beam = (color, opacity) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const LASER_TOP = 6.4;
  const fanGeo = new THREE.PlaneGeometry(1, 1, 24, 12);
  {
    const p = fanGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, t = p.getY(i) + 0.5;          // u across the line, t from projector to part
      p.setXYZ(i, 0, LASER_TOP + t * (HOLD_Y - LASER_TOP), u * (0.75 + 0.2 * t));
      c.fill((1 - Math.abs(u) ** 6) * (0.25 + 0.75 * (1 - t) ** 2 + 0.35 * t ** 6), i * 3, i * 3 + 3);
    }
    fanGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const fan = new THREE.Mesh(fanGeo, beam(0xff2a2a, 0.4));
  fan.position.x = X.s3d;
  scene.add(fan);
  const LINE_N = 700, LINE_W = 0.016;
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_N * 6), 3));
  {
    const idx = [];
    for (let i = 0; i < LINE_N - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    lineGeo.setIndex(idx);
  }
  const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: glow(0xff3a30, 7), side: THREE.DoubleSide }));
  line.position.x = X.s3d;
  line.frustumCulled = false;
  scene.add(line);
  /** Bend the laser line over the surface: height(z) is how far the part hangs below the substrate, null = no part. */
  const setLine = (height) => {
    const p = lineGeo.attributes.position;
    for (let i = 0; i < LINE_N; i++) {
      const z = -0.76 + (1.52 * i) / (LINE_N - 1), h = height(z);
      const y = HOLD_Y + 0.03 - (h ?? 0) - 0.004;
      p.setXYZ(2 * i, -LINE_W / 2, y, z);
      p.setXYZ(2 * i + 1, LINE_W / 2, y, z);
    }
    p.needsUpdate = true;
  };
  const lineGlow = new THREE.PointLight(0xff3030, 3, 5, 2);
  lineGlow.position.set(X.s3d, HOLD_Y - 0.5, 0);
  scene.add(lineGlow);
  // what each camera sees: a faint sheet from the line down to its lens, it swings with the camera
  const viewGeo = new THREE.PlaneGeometry(1, 1, 1, 10);
  {
    const p = viewGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i);                              // 0 at the line, 1 at the lens
      p.setXYZ(i, 0, -t * 3.2, p.getX(i) * (1.5 - 1.05 * t));
      c.fill(0.25 + 0.75 * t, i * 3, i * 3 + 3);
    }
    viewGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const views = ['l', 'r'].map((k) => { const m = new THREE.Mesh(viewGeo, beam(0x5fd3ff, 0.14)); G[`cam3d_${k}`].add(m); return m; });

  // ---- work light inside the machine ----
  const lamp = new THREE.PointLight(0xe6f0ff, 750, 160, 1.7);
  lamp.position.set(8, 34, 16);
  scene.add(lamp);

  // ---- soft lamps under the parts, so the bottom side reads while it is being shown ----
  const underL = new THREE.SpotLight(0xdbe8ff, 0, 30, 0.6, 0.8, 1.2);
  underL.position.set(X.s3d + 5, 1.5, 11); underL.target.position.set(X.s3d, HOLD_Y, 0);
  scene.add(underL, underL.target);

  // ---- ring lights (2D): a cone of light from each ring to the part, and the flash itself ----
  const cone = (rRing, yRing, color) => {
    const g = new THREE.CylinderGeometry(0.55, rRing, HOLD_Y - yRing, 64, 8, true);
    const p = g.attributes.position, c = new Float32Array(p.count * 3), H = HOLD_Y - yRing;
    for (let i = 0; i < p.count; i++) c.fill(0.12 + 0.88 * (0.5 - p.getY(i) / H) ** 2, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, beam(color, 0));
    m.position.set(X.s2d, (HOLD_Y + yRing) / 2, 0);
    scene.add(m);
    return m;
  };
  const coneLow = cone(1.75, 7.6, 0xbfe2ff), coneHigh = cone(1.0, 6.2, 0xfff0d0);
  const flash2d = new THREE.PointLight(0xffffff, 0, 7, 2);
  flash2d.position.set(X.s2d, 7.2, 0.6);
  scene.add(flash2d);
  // side view: light leaves each side of the part, turns down at the mirror and reaches the lens
  const sideRays = new THREE.Group();
  sideRays.position.set(X.side, 0, 0);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.y = (k * Math.PI) / 2;
    const q = (pts, cs) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cs.flatMap((v) => [v, v, v]), 3));
      g.setIndex([0, 1, 2, 1, 3, 2]);
      return new THREE.Mesh(g, beam(0x8fdcff, 0.6));
    };
    const y = HOLD_Y + 0.09;
    arm.add(q([[0.75, y, -0.7], [0.75, y, 0.7], [1.12, y, -0.7], [1.12, y, 0.7]], [1, 1, 1, 1]));
    arm.add(q([[1.12, y, -0.7], [1.12, y, 0.7], [0.3, 5.6, -0.2], [0.3, 5.6, 0.2]], [0.9, 0.9, 0.35, 0.35]));
    sideRays.add(arm);
  }
  scene.add(sideRays);
  const flashSide = new THREE.PointLight(0x9fdcff, 0, 6, 2);
  flashSide.position.set(X.side, HOLD_Y - 1.2, 0);
  scene.add(flashSide);

  // ---- surface-defect marker on the hero part (underside, so the up-looking cameras see it) ----
  const defectMark = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffb35c }));
  carried[0].add(defectMark);
  const defectRing = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.25, 48), new THREE.MeshBasicMaterial({ color: 0x6dffb0, side: THREE.DoubleSide }));
  defectRing.rotation.x = Math.PI / 2;
  carried[0].add(defectRing);

  const ringMat = { low: root.getObjectByName('station2d_ring_low').material, high: root.getObjectByName('station2d_ring_high').material };

  // ---- labels ----
  const L = {
    tray: label('input trays (JEDEC)'), pick: label('pick head · 4 nozzles = 4 rows per cycle'),
    st3: label('3D'), st2: label('2D'), stS: label('sides'), out: label('to tape or tray'),
    laser: label('laser line'), cam3: label('camera view [assumed layout]'),
    s2d: label('2D camera · SPECTRUM+ colour'), low: label('dark-field ring'), high: label('bright-field ring'), side: label('side view by 4 mirrors (5S) [assumed layout]'),
    tape: label('T7: carrier tape'), seal: label('cover tape sealer'), reel: label('13-inch reel'), trayOut: label('T3: output tray'),
    rej0: label('3D / balls'), rej1: label('surface'), rej2: label('body edge'), rejAll: label('reject bins by defect type [assumed]'),
  };
  const put = (l, x, y, z, parent = scene) => { l.position.set(x, y, z); parent.add(l); };
  put(L.tray, X.tray - 6, 4.5, 8); put(L.pick, 0, 33, 0, G.pick);
  put(L.st3, X.s3d, 3, 7); put(L.st2, X.s2d - 1, 3, 7); put(L.stS, X.side + 1.5, 3, 7); put(L.out, X.tape + 2, 3, 7);
  put(L.laser, X.s3d, 7.3, 0.95); put(L.cam3, 0.1, -1.9, 0, G.cam3d_r);
  put(L.s2d, X.s2d, 3.0, 2.2); put(L.low, X.s2d - 1.9, 7.5, 0.6); put(L.high, X.s2d - 1.2, 6.1, 0.9); put(L.side, X.side, 10.0, 0.4);
  put(L.tape, X.tape, 0.6, 4); put(L.seal, X.tape + 8.4, 5.6, 2.4); put(L.reel, X.reel, 17.3, 3); put(L.trayOut, X.trayOut, 3, 9);
  X.rej.forEach((x, k) => put(L[`rej${k}`], x, 1.4, 4.4)); put(L.rejAll, X.rej[1], 6, -3.5);

  return { root, G, mats, screenTex, noz, carried, balls, trayParts, outParts, rejParts, tape, fan, line, setLine, lineGlow, views, underL, coneLow, coneHigh, ringMat, flash2d, sideRays, flashSide, defectMark, defectRing, L };
}

export const BALL_R = (BALL_D_MM / 2) * MM;
