// 3D scene for the CIRCL all-surface cluster.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './circl.glb?url';

export const L = 20.5;           // robot link length
export const ST = 40;            // wafer station radius
export const MOD_ANG = { front: 339, edge: 53, back: 127, review: 201 }   // tools/blender/circl.py;
export const FOUP_ANG = (Math.atan2(-43, -12.6) * 180) / Math.PI;
export const FOUP_R = 44.8;

export const COLOR = { front: 0x5fd3ff, edge: 0xffb35c, back: 0xb58cff, review: 0x6dffb0 };
const WAFER_MAT = { physical: true, color: 0x7f8b9e, roughness: 0.16, metalness: 0.85 };
export const MATERIALS = [
  ['base_floor', { color: 0x141b26, roughness: 0.8, metalness: 0.1 }],
  ['base_plate', { color: 0x67727f, roughness: 0.35, metalness: 0.8 }],
  ['base_bolts', { color: 0xa7b0bd, roughness: 0.25, metalness: 0.9 }],
  ['base_', { color: 0x39434f, roughness: 0.45, metalness: 0.5 }],
  ['robot_wafer_disc', WAFER_MAT],
  ['robot_hand', { color: 0x232933, roughness: 0.3, metalness: 0.5 }],
  ['robot_cap', { color: 0x4a5462, roughness: 0.3, metalness: 0.8 }],
  ['robot_', { color: 0xc3cad4, roughness: 0.32, metalness: 0.35 }],
  ...Object.entries(COLOR).flatMap(([m, c]) => [
    [`mod_${m}_badge`, { color: c, emissive: c, emissiveIntensity: 0.8 }],
    [`mod_${m}_wafer`, WAFER_MAT],
    [`mod_${m}_wall`, { color: 0x8a94a3, roughness: 0.45, metalness: 0.2 }],
    [`mod_${m}_rim`, { color: 0x1a202a, roughness: 0.4, metalness: 0.5 }],
    [`mod_${m}_floor`, { color: 0x4a5462, roughness: 0.5, metalness: 0.4 }],
    [`mod_${m}_trim`, { color: 0x10141b, roughness: 0.6 }],
    [`mod_${m}_deck`, { color: 0x3a4350, roughness: 0.42, metalness: 0.65 }],
    [`mod_${m}_bolts`, { color: 0xa7b0bd, roughness: 0.25, metalness: 0.9 }],
    [`mod_${m}_chuck`, { color: 0x67727f, roughness: 0.3, metalness: 0.85 }],
    [`mod_${m}_rack`, { color: 0x2a313c, roughness: 0.4, metalness: 0.6 }],
    [`mod_${m}_cable`, { color: 0x0b0e13, roughness: 0.55 }],
  ]),
  ['mod_edge_glass', { color: 0x1a1206, roughness: 0.05, metalness: 0.6, emissive: 0xffa040, emissiveIntensity: 0.7 }],
  ['mod_edge_arc', { color: 0x59657a, roughness: 0.35, metalness: 0.8 }],
  ['mod_edge_cam_0_lens', { color: 0x161a21, roughness: 0.28, metalness: 0.75 }],
  ['mod_edge_cam_1_lens', { color: 0x161a21, roughness: 0.28, metalness: 0.75 }],
  ['mod_edge_cam_2_lens', { color: 0x161a21, roughness: 0.28, metalness: 0.75 }],
  ['mod_edge_cam', { color: 0x8a94a3, roughness: 0.35, metalness: 0.65 }],
  ['mod_back_window', { color: 0xb58cff, emissive: 0xb58cff, emissiveIntensity: 2.5 }],
  ['mod_back_sensor', { color: 0x2a313c, roughness: 0.32, metalness: 0.7 }],
  ['mod_back_rail', { color: 0xa7b0bd, roughness: 0.25, metalness: 0.95 }],
  ['mod_front_lens', { color: 0x161a21, roughness: 0.28, metalness: 0.75 }],
  ['mod_front_head', { color: 0x8a94a3, roughness: 0.35, metalness: 0.65 }],
  ['mod_review_objective', { color: 0x20262f, roughness: 0.25, metalness: 0.8 }],
  ['mod_review_head', { color: 0x8a94a3, roughness: 0.35, metalness: 0.65 }],
  ['mod_', { color: 0x59657a, roughness: 0.4, metalness: 0.7 }],
  ['foup_0_pod', { color: 0x9fc4e8, roughness: 0.55, transparent: true, opacity: 0.2 }],
  ['foup_1_pod', { color: 0x9fc4e8, roughness: 0.55, transparent: true, opacity: 0.2 }],
  ['foup_0_stack', { color: 0x59657a, roughness: 0.6, metalness: 0.3 }],
  ['foup_1_stack', { color: 0x59657a, roughness: 0.6, metalness: 0.3 }],
  ['foup_', { color: 0x6b7686, roughness: 0.45, metalness: 0.3 }],
];

/** Front side of a processed wafer: a die grid with a few shades, seen on every wafer in the cluster. */
function dieTexture() {
  const N = 1024, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), d = 40, R = N / 2;
  g.fillStyle = '#6c7a90'; g.fillRect(0, 0, N, N);
  for (let y = -R % d; y < N; y += d) for (let x = -R % d; x < N; x += d) {
    if ([[x, y], [x + d, y], [x, y + d], [x + d, y + d]].some(([p, q]) => Math.hypot(p - R, q - R) > R - 14)) continue;
    g.fillStyle = '#2f4a78'; g.fillRect(x + 1.5, y + 1.5, d - 3, d - 3);
    g.fillStyle = '#3f6296'; g.fillRect(x + 5, y + 5, 14, 12); g.fillRect(x + 5, y + 21, 14, 13);
    g.fillStyle = '#4a7a9a'; g.fillRect(x + 22, y + 5, 12, 29);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export async function buildScene(scene) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  root.updateMatrixWorld(true);
  // front side with dies on every wafer
  const top = new THREE.CircleGeometry(14.9, 96).rotateX(-Math.PI / 2).translate(0, 0.045, 0);
  const topMat = new THREE.MeshPhysicalMaterial({ map: dieTexture(), roughness: 0.22, metalness: 0.6, iridescence: 0.3, iridescenceThicknessRange: [280, 520] });
  for (const k of ['robot_wafer', 'mod_front_wafer', 'mod_edge_wafer', 'mod_back_wafer', 'mod_review_wafer']) {
    const m = new THREE.Mesh(top, topMat); m.receiveShadow = true; G[k].add(m);
  }

  const beam = (color, opacity) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  /** Light cone along +X from the target (x = 0) to a lens at distance len. */
  const cone = (r0, r1, len, color, opacity) => {
    const g = new THREE.CylinderGeometry(r1, r0, len, 40, 8, true).rotateZ(-Math.PI / 2).translate(len / 2, 0, 0);
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(0.25 + 0.75 * (p.getX(i) / len - 1) ** 2, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return new THREE.Mesh(g, beam(color, opacity));
  };

  // edge module: three cones meet on the edge; the wafer carries a chip and, when it runs, the crack
  const edgeCones = [0, 1, 2].map((k) => { const m = cone(0.05, 0.3, 2.2, 0xffb35c, 0.55); G[`mod_edge_cam_${k}`].add(m); return m; });
  const chip = new THREE.Group();                                   // sits on the rim, +X = outward
  chip.position.x = 15; const chipArm = new THREE.Group(); chipArm.add(chip); G.mod_edge_wafer.add(chipArm);
  const wedge = new THREE.Shape([new THREE.Vector2(0.06, 0.75), new THREE.Vector2(-0.35, 0.4), new THREE.Vector2(-0.6, 0.25), new THREE.Vector2(-1, 0), new THREE.Vector2(-0.5, -0.2), new THREE.Vector2(-0.4, -0.5), new THREE.Vector2(0.06, -0.7)]);
  const notch = new THREE.Mesh(new THREE.ExtrudeGeometry(wedge, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.045, 0), new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.9 }));
  const notchLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(wedge.getPoints().map((v) => new THREE.Vector3(v.x, 0.065, -v.y))), new THREE.LineBasicMaterial({ color: glow(0xffb35c, 2.5) }));
  chip.add(notch, notchLine);
  // crack path from the chip across the wafer, a ribbon revealed by its draw range
  const N = 60, cp = [], ci = [];
  let zz = 0, sd = 7;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647) - 0.5;
  for (let i = 0; i <= N; i++) { const x = -(i / N) * 29.6; zz += rnd() * 0.7; const w = 0.05; cp.push(x, 0.07, zz - w, x, 0.07, zz + w); if (i) ci.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i); }
  const crackGeo = new THREE.BufferGeometry();
  crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); crackGeo.setIndex(ci);
  const crack = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({ color: glow(0xff3a5c, 4), side: THREE.DoubleSide }));
  crack.position.x = 15; chipArm.add(crack);

  // backside module: a sheet of light from the bar to the wafer, the line it draws, and the particle
  const WY = 14 - 0.05;
  const sheetGeo = new THREE.PlaneGeometry(1, 1, 1, 8);
  {
    const p = sheetGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5; p.setXYZ(i, 0, 9.8 + t * (WY - 9.8), p.getX(i)); c.fill(1 - 0.65 * t, i * 3, i * 3 + 3); }
    sheetGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const sheet = new THREE.Mesh(sheetGeo, beam(0xb58cff, 0.4));
  const lineB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 1), new THREE.MeshBasicMaterial({ color: glow(0xb58cff, 5) }));
  lineB.position.y = WY - 0.01;
  G.mod_back_bar.add(sheet, lineB);
  const PART = { x: 4.2, z: -3.4 };                                 // particle position on the wafer
  const particle = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffb35c, emissive: 0xff9a3c, emissiveIntensity: 0.5, roughness: 0.6 }));
  const found = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow(0x6dffb0, 2.5) }));
  const blur = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a70, transparent: true, opacity: 0.45, depthWrite: false }));
  for (const [m, dy] of [[particle, -0.05], [found, -0.12], [blur, -0.045]]) { m.position.set(PART.x, dy, PART.z); G.mod_back_wafer.add(m); }

  // front-side head: a scanning light spot; review: the microscope cone
  const frontCone = cone(0.08, 1.2, 3.4, 0x5fd3ff, 0.45); frontCone.rotation.z = Math.PI / 2; frontCone.position.set(-2.9, 14.05, 0); G.mod_front.add(frontCone);
  const revCone = cone(0.06, 0.36, 5.3, 0x6dffb0, 0.5); revCone.rotation.z = Math.PI / 2; revCone.position.set(-2, 14.05, 0); G.mod_review.add(revCone);

  const lamp = new THREE.PointLight(0xe6f0ff, 1000, 200, 1.7);
  lamp.position.set(0, 60, 10); scene.add(lamp);
  const near = new THREE.SpotLight(0xe6ecff, 0, 80, 0.7, 0.9, 1.4);
  scene.add(near, near.target);

  /** World position of a point given in a module's own frame (Blender axes: +x outward, z up). */
  const at = (m, x, y, z) => G[`mod_${m}`].localToWorld(new THREE.Vector3(x, z, -y));
  const Lb = {
    robot: label('wafer-handling robot'), front: label('front-side inspection'), edge: label('edge: inspection, profile, review'),
    back: label('backside inspection + review'), review: label('optical review + classification'), foup: label('load ports (FOUPs)'),
    cam0: label('top bevel camera'), cam1: label('apex camera'), cam2: label('bottom bevel camera'), chip: label(''),
    bar: label('sensor bar scans the back'), part: label(''), blur: label('red: out of focus in the scanner, true size'),
  };
  const put = (l, p, parent = scene) => { l.position.copy(p); parent.add(l); };
  put(Lb.robot, new THREE.Vector3(0, 15, 0));
  for (const m of ['front', 'edge', 'back', 'review']) put(Lb[m], at(m, 0, 0, 26));
  put(Lb.foup, new THREE.Vector3(0, 27, 48));
  [0, 1, 2].forEach((k) => put(Lb[`cam${k}`], new THREE.Vector3(5.6, k === 2 ? -1.3 : 1.5, 0), G[`mod_edge_cam_${k}`]));
  put(Lb.chip, new THREE.Vector3(-1.4, 1.0, 0), chip);
  put(Lb.bar, new THREE.Vector3(0, 7.2, 8), G.mod_back_bar);
  put(Lb.part, new THREE.Vector3(PART.x, -1.5, PART.z), G.mod_back_wafer);
  put(Lb.blur, new THREE.Vector3(PART.x, 0.6, PART.z), G.mod_back_wafer);
  return { root, G, mats, at, edgeCones, chipArm, chip, crack, crackN: N, sheet, lineB, particle, found, blur, PART, frontCone, revCone, near, L: Lb };
}

/** SCARA pose: wafer centre at radius rw along angle phi (degrees). */
export function pose(G, phiDeg, rw) {
  const r = Math.max(8, Math.min(2 * L - 0.5, rw - 6));
  const al = Math.acos(r / (2 * L));
  const phi = (phiDeg * Math.PI) / 180;
  G.robot_yaw.rotation.set(0, phi - al, 0);
  G.robot_elbow.rotation.set(0, 2 * al, 0);
  G.robot_hand.rotation.set(0, -al, 0);
}
