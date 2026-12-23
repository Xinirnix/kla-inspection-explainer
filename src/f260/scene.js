// 3D scene for the die sorter. Machine parts come from the Blender GLB; the wafer, the die,
// the IR light and the flashes are built here because the model drives them.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import { MATERIALS as MACHINE } from '../icos/scene.js';
import { buildTape, TAPE_FLOOR } from '../icos/tape.js';
import glbUrl from './f260.glb?url';

// Positions from tools/blender/f260.py (Blender x, y, z -> three x, z, -y). 1 unit = 10 mm.
export const X = { frame: -34, top: -44, bot: -7, swir: 3, lgc: 14, rej: 24, tape: 36, trayOut: 47 };
export const HOLD_Y = 8.0;
export const WAFER_Y = 2.25;
export const TAPE_Y = TAPE_FLOOR;
export const TRAY_Y = 2.87;          // top of the output tray
export const BIN_FLOOR = 0.42;
export const DIE_T = 0.08;           // 0.8 mm: a full-thickness 300 mm wafer
const CUP_Y = 22 - 11.45;            // nozzle cup bottom at rest

// Parts that no F260 rule names (cabinet, gantry, tape, trays, console) share the ICOS T3/T7 finish.
export const MATERIALS = [
  ['table_ejector', { color: 0xb8c0cc, roughness: 0.25, metalness: 0.9 }],
  ['table_bolts', { color: 0xaab4c2, roughness: 0.25, metalness: 0.9 }],
  ['table_', { color: 0x67727f, roughness: 0.4, metalness: 0.7 }],
  ['frame_ring', { color: 0xb9c1cc, roughness: 0.28, metalness: 0.95 }],
  ['frame_tape', { color: 0x3a4c70, roughness: 0.55, metalness: 0.0, transparent: true, opacity: 0.6 }],
  ['nozzle_cup', { color: 0x20242b, roughness: 0.75 }],
  ['nozzle_', { color: 0xb8c0cc, roughness: 0.22, metalness: 0.95 }],
  ['cam_top_ring', { color: 0xffffff, emissive: 0xe9f4ff, emissiveIntensity: 0.15, roughness: 0.3 }],
  ['cam_top_barrel', { color: 0x14181f, roughness: 0.3, metalness: 0.7 }],
  ['cam_top_shell', { color: 0x1a1f28, roughness: 0.4, metalness: 0.6 }],
  ['cam_top_', { color: 0x8f9aa9, roughness: 0.35, metalness: 0.65 }],
  ['cam_bot_ring', { color: 0xffffff, emissive: 0xe9f4ff, emissiveIntensity: 0.15, roughness: 0.3 }],
  ['cam_bot_lens', { color: 0x0b1420, roughness: 0.05, metalness: 0.6, emissive: 0x0a2a3a }],
  ['cam_bot_barrel', { color: 0x14181f, roughness: 0.3, metalness: 0.7 }],
  ['cam_bot_shell', { color: 0x1a1f28, roughness: 0.4, metalness: 0.6 }],
  ['cam_bot_', { color: 0x8f9aa9, roughness: 0.35, metalness: 0.65 }],
  ['swir_lens', { color: 0x1a0c2a, roughness: 0.05, metalness: 0.6, emissive: 0x7a3bd0, emissiveIntensity: 0.5 }],
  ['swir_barrel', { color: 0x161a21, roughness: 0.28, metalness: 0.75 }],
  ['swir_ring', { color: 0x6a3cc0, emissive: 0x7a3be0, emissiveIntensity: 0.7 }],
  ['swir_cam', { color: 0x7d8896, roughness: 0.35, metalness: 0.65 }],
  ['swir_', { color: 0x4a5462, roughness: 0.38, metalness: 0.75 }],
  ['lgc_ring', { color: 0xffb35c, emissive: 0xffa040, emissiveIntensity: 1.6 }],
  ['lgc_barrel', { color: 0x161a21, roughness: 0.28, metalness: 0.75 }],
  ['lgc_cam', { color: 0x7d8896, roughness: 0.35, metalness: 0.65 }],
  ['lgc_', { color: 0x4a5462, roughness: 0.38, metalness: 0.75 }],
  ...MACHINE.filter(([k]) => /^(cabinet|gantry|pick|stations|reject|tape|tray|console)/.test(k)),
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

  // the die that travels: silicon body + bumps on top, and a jagged crack in the sidewall
  const die = new THREE.Group();
  const silicon = new THREE.MeshPhysicalMaterial({ color: 0x55617a, roughness: 0.18, metalness: 0.55, transparent: true, opacity: 1, emissive: 0x9a5cff, emissiveIntensity: 0 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), silicon);
  body.castShadow = true;
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: 0xb9a4e8, transparent: true, opacity: 0.8 }));
  const bumps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd9a35c, roughness: 0.3, metalness: 0.8 }), 64);
  {
    const m = new THREE.Matrix4();
    for (let i = 0; i < 64; i++) bumps.setMatrixAt(i, m.makeScale(1, 3.75, 1).setPosition((i % 8 - 3.5) * 0.115, -0.5, (Math.floor(i / 8) - 3.5) * 0.115));
  }
  const jag = [[0.02, 0.5], [-0.012, 0.3], [0.028, 0.12], [-0.004, -0.08], [0.03, -0.27], [0.004, -0.5]];
  const jagGeo = new THREE.BufferGeometry();
  {
    const p = [], idx = [];
    jag.forEach(([x, y], i) => { const w = 0.026 * (1 - 0.5 * i / jag.length); p.push(x - w, y, 0, x + w, y, 0); if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i); });
    jagGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); jagGeo.setIndex(idx);
  }
  const crackMat = new THREE.MeshBasicMaterial({ color: glow(0xff2448, 4), side: THREE.DoubleSide, transparent: true, depthTest: false });
  const crack = new THREE.Group();
  for (const [x, z, ry] of [[0.05, 0.503, 0]]) { const m = new THREE.Mesh(jagGeo, crackMat); m.position.set(x, 0, z); m.rotation.y = ry; m.renderOrder = 3; crack.add(m); }
  crack.visible = false;
  die.add(body, outline, bumps, crack);
  scene.add(die);

  // dies already sorted: on the tape, in the tray, in the reject bin
  const cloud = (n) => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.4 }), n);
    im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true;
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(im);
    return im;
  };
  const outParts = cloud(70), rejParts = cloud(40);
  const tape = buildTape(G.tape);

  const add = (m) => { scene.add(m); return m; };
  const beam = (color, opacity = 0) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  // SWIR light through the die: it enters from the two far lenses and leaves toward the two near ones.
  // Each half is a flat bundle from lens tip (0.88) to the sidewall; the page sets its inner end and brightness.
  const ray = () => {
    const g = new THREE.BoxGeometry(1, 1, 1, 10, 1, 1).translate(0.5, 0, 0);     // x: 0 at the die, 1 at the lens
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const t = p.getX(i); c.fill(0.55 + 0.45 * t, i * 3, i * 3 + 3); p.setY(i, p.getY(i) * (1 + 0.6 * t)); p.setZ(i, p.getZ(i) * (1 - 0.1 * t)); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  };
  const rays = [0, 1, 2, 3].map((k) => {
    const pivot = new THREE.Group();
    pivot.position.set(X.swir, HOLD_Y, 0);
    pivot.rotation.y = (k * Math.PI) / 2;
    const m = new THREE.Mesh(ray(), beam(0xb26bff));
    pivot.add(m); scene.add(pivot);
    return { m, source: k === 1 || k === 2 };
  });
  const dieLight = add(new THREE.PointLight(0xb26bff, 0, 4, 2));
  dieLight.position.set(X.swir, HOLD_Y, 0);
  const closeUp = add(new THREE.SpotLight(0xe6ecff, 0, 14, 0.7, 0.9, 1.2));
  closeUp.position.set(X.swir + 5, HOLD_Y + 4, 2.5); closeUp.target.position.set(X.swir, HOLD_Y, 0); scene.add(closeUp.target);

  // light cones of the visible cameras and the groove module, narrow end at the die
  const cone = (r0, r1, h, color, x, y, up) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, 48, 6, true), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(0.2 + 0.8 * (0.5 - p.getY(i) / h) ** 2, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = add(new THREE.Mesh(g, beam(color)));
    m.position.set(x, y + (up ? -h / 2 : h / 2), 0);
    if (!up) m.rotation.x = Math.PI;
    return m;
  };
  const flash = {
    top: cone(0.5, 1.6, 9.2, 0xcfe8ff, X.top, WAFER_Y, false),
    bot: cone(0.35, 1.35, 1.35, 0xcfe8ff, X.bot, HOLD_Y, true),
    lgc: new THREE.Group(),
  };
  for (const s of [-1, 1]) { const c = cone(0.12, 0.26, 1.7, 0xffb35c, 0, 0, true); const a = new THREE.Group(); a.rotation.z = s * 38 * Math.PI / 180; a.add(c); flash.lgc.add(a); }
  flash.lgc.position.set(X.lgc, HOLD_Y, 0); scene.add(flash.lgc);
  const ringMat = { top: root.getObjectByName('cam_top_ring').material, bot: root.getObjectByName('cam_bot_ring').material };
  const spot = add(new THREE.PointLight(0xffffff, 0, 9, 2));
  const lamp = add(new THREE.PointLight(0xe6f0ff, 750, 160, 1.7));
  lamp.position.set(4, 34, 16);

  const L = {
    frame: label('diced wafer on tape frame'), top: label('top camera (visible)'), pick: label('picker'),
    bot: label('bottom camera (visible)'), swir: label('SWIR sidewall station'), lgc: label('laser groove module'),
    out: label('tape output'), rej: label('reject bin'), die: label(''),
    lin: label('light in'), lout: label('SWIR camera'), body: label('the die: 0.8 mm of silicon'),
  };
  const put = (l, x, y, z, parent = scene) => { l.position.set(x, y, z); parent.add(l); };
  put(L.frame, X.frame + 4, 3, 17); put(L.top, X.top, 21, 0); put(L.pick, 0, 32, 0, G.pick);
  put(L.bot, X.bot, 2.5, 5.5); put(L.swir, X.swir, 2.0, 6); put(L.lgc, X.lgc, 2.5, 5.5);
  put(L.out, X.tape + 3, 1, 5); put(L.rej, X.rej, 1, 6.5); put(L.die, 0, 9, 0, die);
  put(L.lin, X.swir - 0.62, HOLD_Y + 0.12, 0); put(L.lout, X.swir + 0.62, HOLD_Y - 0.2, 0); put(L.body, 0, -2.6, 0, die);
  return { root, G, mats, screenTex, waferTex, die, bumps, outline, silicon, crack, crackMat, outParts, rejParts, tape, rays, dieLight, closeUp, flash, ringMat, spot, L, CUP_Y };
}
