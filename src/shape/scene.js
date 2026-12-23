// 3D scene for the CD and shape page: the tool, plus magnified blocks of channel holes whose
// shape is the live model. Each step puts its own subject on stage (see show()).
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './shape.glb?url';
import { profile, PITCH_NM, ORDERS, LAMBDAS } from './model.js';

export const WZ = 12;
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
  ['xray_flight', { color: 0x9fc4ff, roughness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }],
  ['xray_source', { color: 0xd94a4a, roughness: 0.4, metalness: 0.4 }],
  ['xray_tube', { color: 0x30363f, roughness: 0.4, metalness: 0.6 }],
  ['xray_detector', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['xray_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

const WALL_MIN = 30;           // nm, thinner than this is drawn red, as in the panel [assumed]

/** A tube following the hole profile: rings of vertices at each depth, centred on the tilted axis.
 *  colour(z, r) gives [r, g, b, a] per ring; grow(z) widens the tube (used for uncertainty). */
function holeGeometry(h, { segs = 28, colour, grow = () => 0 } = {}) {
  const p = profile(h, 50);
  const pos = [], idx = [], col = [];
  p.forEach((s) => {
    const r = s.r + grow(s.z), c = colour?.(s.z, s.r);
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      pos.push((s.x + r * Math.cos(a)) * XS, (h.depth - s.z) * ZS, r * Math.sin(a) * XS);
      if (c) col.push(...c);
    }
  });
  for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * segs + j, b = i * segs + ((j + 1) % segs), c = a + segs, d = b + segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Oxide/nitride layer stripes, tiled so the layer pitch stays put while the stack grows. */
function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#22324e'; g.fillRect(0, 0, 4, 32);
  g.fillStyle = '#3f5f8c'; g.fillRect(0, 0, 4, 14);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const PITCH = PITCH_NM * XS;

/** A cut-open block of nx × nz channel holes standing on its contacts, y = 0 at the hole bottom. */
function makeHoleBlock(nx, nz) {
  const g = new THREE.Group();
  const w = PITCH * nx, d = PITCH * nz;
  const stripes = stripeTexture();
  // only the inside of the far walls is drawn, so the near side is always cut open
  const wall = new THREE.MeshStandardMaterial({ map: stripes, side: THREE.BackSide, roughness: 0.6 });
  const plain = new THREE.MeshStandardMaterial({ color: 0x22324e, side: THREE.BackSide, roughness: 0.7 });
  const none = new THREE.MeshBasicMaterial({ visible: false });
  const box = new THREE.BoxGeometry(w, 1, d);
  const block = new THREE.Mesh(box, [wall, wall, none, plain, wall, wall]);
  block.receiveShadow = true;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x5fd3ff, transparent: true, opacity: 0.6 }));
  const sub = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), new THREE.MeshStandardMaterial({ color: 0x2a303b, roughness: 0.6 }));
  sub.position.y = -0.56; sub.castShadow = true;
  g.add(block, edges, sub);
  const padMat = new THREE.MeshStandardMaterial({ color: 0xc08a3a, metalness: 0.6, roughness: 0.35, emissive: 0x402800 });
  const holeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, transparent: true, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide, emissive: 0x123848 });
  const sleeveMat = new THREE.MeshBasicMaterial({ color: 0xff6b5a, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  const holes = [], sleeves = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = (i - (nx - 1) / 2) * PITCH, z = (j - (nz - 1) / 2) * PITCH;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(30 * XS * 1.4, 30 * XS * 1.4, 0.3, 32), padMat);
    pad.position.set(x, 0.05, z);
    const m = new THREE.Mesh(new THREE.BufferGeometry(), holeMat), s = new THREE.Mesh(new THREE.BufferGeometry(), sleeveMat);
    m.position.set(x, 0.1, z); s.position.copy(m.position);
    m.castShadow = true;
    s.visible = false;
    g.add(pad, m, s); holes.push(m); sleeves.push(s);
  }
  const set = (h, { colour, grow } = {}) => {
    const H = h.depth * ZS;
    block.scale.y = edges.scale.y = H; block.position.y = edges.position.y = H / 2;
    stripes.repeat.set(1, h.depth / 250);
    const geo = holeGeometry(h, { colour: colour ?? ((z, r) => (PITCH_NM - 2 * r < WALL_MIN ? [1, 0.2, 0.3, 1] : [0.12, 0.42, 0.56, 1])) });
    holes[0].geometry.dispose(); holes.forEach((m) => { m.geometry = geo; });
    if (grow) {
      const sg = holeGeometry(h, { grow });
      sleeves[0].geometry.dispose(); sleeves.forEach((m) => { m.geometry = sg; m.visible = true; });
    }
    const last = profile(h, 50).pop();
    const off = Math.abs(last.x) > 25;
    padMat.color.set(off ? 0xd04050 : 0xc08a3a); padMat.emissive.set(off ? 0x501018 : 0x402800);
    return H;
  };
  return { g, set, w, d };
}

export async function buildScene(scene, { detCanvas, sliceCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const detTex = tex(detCanvas);
  const add = (m, to = scene) => { to.add(m); return m; };
  const beamMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const UP = new THREE.Vector3(0, 1, 0);
  const span = (m, a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    m.scale.y = d.length(); m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
  };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const rod = (r, mat, to) => add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 12, 1, true), mat), to);

  // ---- optical CD: white light in, the reflected spectrum out, one ray per colour ----
  const opt = add(new THREE.Group());
  const a = (65 * Math.PI) / 180;
  const hit = v3(0, WZ + 0.05, 0);
  span(rod(0.3, beamMat(glow(0xfff1d6, 2.6), 0.8), opt), v3(-9 * Math.sin(a), WZ + 9 * Math.cos(a), 0), hit);
  const rays = [420, 460, 500, 540, 580, 620, 670].map((l, i) => {
    const c = new THREE.Color().setHSL(Math.max(0, 270 - ((l - 400) / 280) * 270) / 360, 1, 0.5);
    const m = rod(0.12, beamMat(c, 0.8), opt);
    span(m, hit, v3(9 * Math.sin(a), WZ + 9 * Math.cos(a), (i - 3) * 0.42));
    return { m, c, k: LAMBDAS.indexOf(l) };
  });
  const setRays = (spec) => {
    const hi = Math.max(...spec), lo = Math.min(...spec);
    for (const r of rays) { const v = (spec[r.k] - lo) / (hi - lo + 1e-9); r.m.material.color.copy(r.c).multiplyScalar(0.4 + 4 * v); r.m.material.opacity = 0.3 + 0.6 * v; }
  };
  // the unit cell: the real shape (solid) and the model being fitted (wire)
  const cell = add(new THREE.Group());
  cell.position.set(-27, 4.8, 9);
  cell.scale.setScalar(0.68);
  const CX = 0.055, CZ = 0.024, cp = PITCH_NM * CX;     // display units per nm, lateral and vertical
  const slab = add(new THREE.Mesh(new THREE.BoxGeometry(cp * 2, 1, cp * 2), new THREE.MeshPhysicalMaterial({ color: 0x3a5a8a, transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.2 })), cell);
  const cellBase = add(new THREE.Mesh(new THREE.BoxGeometry(cp * 2, 1.4, cp * 2), new THREE.MeshStandardMaterial({ color: 0x2a303b, roughness: 0.6 })), cell);
  cellBase.position.y = -0.7; cellBase.castShadow = true;
  const realMat = new THREE.MeshStandardMaterial({ color: 0x58a0b8, roughness: 0.4, emissive: 0x103040, transparent: true, opacity: 0.5, depthWrite: false });
  const wireMat = new THREE.LineBasicMaterial({ color: 0xffb35c });
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
  const wireGeo = (() => {
    const p = [];
    for (let j = 0; j < 40; j++) for (const y of [-0.5, 0, 0.5]) { const t0 = (j / 40) * 2 * Math.PI, t1 = ((j + 1) / 40) * 2 * Math.PI; p.push(Math.cos(t0) / 2, y, Math.sin(t0) / 2, Math.cos(t1) / 2, y, Math.sin(t1) / 2); }
    for (let j = 0; j < 12; j++) { const t = (j / 12) * 2 * Math.PI; p.push(Math.cos(t) / 2, -0.5, Math.sin(t) / 2, Math.cos(t) / 2, 0.5, Math.sin(t) / 2); }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  })();
  const real = [], wires = [];
  for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) {
    const m = add(new THREE.Mesh(cyl, realMat), cell), w = add(new THREE.LineSegments(wireGeo, wireMat), cell);
    m.position.set(i * cp, 0, j * cp); w.position.copy(m.position); m.castShadow = true;
    real.push(m); wires.push(w);
  }
  const setCell = ({ cd, h, cdModel, hModel, ok }) => {
    slab.scale.y = h * CZ; slab.position.y = (h * CZ) / 2;
    for (const m of real) { m.scale.set(cd * CX, h * CZ, cd * CX); m.position.y = (h * CZ) / 2; }
    for (const m of wires) { m.scale.set(cdModel * CX, hModel * CZ, cdModel * CX); m.position.y = (hModel * CZ) / 2; }
    wireMat.color.copy(ok ? glow(0x6dffb0, 1.6) : glow(0xffb35c, 1.4));
  };

  // ---- X-ray CD: one beam in, a fan of diffraction orders out ----
  const xr = add(new THREE.Group());
  const XC = 0xff5a48;
  const xIn = rod(0.22, beamMat(glow(XC, 4), 0.8), xr);
  span(xIn, v3(0, WZ - 3, 0), hit);
  const spotX = add(new THREE.Mesh(new THREE.CircleGeometry(0.7, 32), beamMat(glow(XC, 4), 0.8)), xr);
  spotX.rotation.x = -Math.PI / 2; spotX.position.copy(hit);
  const orders = [];
  for (let n = -ORDERS; n <= ORDERS; n++) {
    const m = rod(n === 0 ? 0.16 : 0.13, beamMat(XC, 0.5), xr);
    span(m, hit, v3(n * 0.72, WZ + 25, 0));
    orders.push(m);
  }
  const screen = add(new THREE.Mesh(new THREE.PlaneGeometry(13, 13), new THREE.MeshBasicMaterial({ map: detTex })), xr);
  screen.position.set(0, WZ + 30.5, 6.6); screen.rotation.x = 0.12;
  const frame = add(new THREE.Mesh(new THREE.BoxGeometry(14, 14, 0.6), new THREE.MeshStandardMaterial({ color: 0x1a1f28, roughness: 0.4, metalness: 0.5 })), xr);
  frame.position.set(0, WZ + 30.45, 6.2); frame.rotation.x = 0.12;
  /** Light the orders with the scattered intensity at the wafer's present tilt (u = 0..1 over qz). */
  const setOrders = (img, mx, u) => {
    const k = Math.max(0, Math.min(img[0].length - 1, Math.round(u * (img[0].length - 1))));
    orders.forEach((m, i) => {
      const v = i === ORDERS ? 0.6 : Math.max(0, 1 + Math.log10(Math.max(1e-12, img[i][k] / mx)) / 4);
      m.material.color.set(XC).multiplyScalar(0.3 + 5 * v * v); m.material.opacity = 0.12 + 0.85 * v;
    });
  };

  // ---- magnified holes ----
  const big = makeHoleBlock(3, 3);                    // step 1, and beside the X-ray tool in step 3
  add(big.g);
  const trio = add(new THREE.Group());                // step 4: what each method can tell
  const optB = makeHoleBlock(3, 1), xrB = makeHoleBlock(3, 1);
  trio.add(optB.g, xrB.g);
  trio.position.y = -9.5;
  const TS = 1.75, TX = 21;
  optB.g.scale.setScalar(TS); xrB.g.scale.setScalar(TS);
  optB.g.position.x = -TX;
  const sliceTex = tex(sliceCanvas);
  const fib = add(new THREE.Group(), trio);
  fib.position.x = TX; fib.scale.setScalar(TS);
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.7 });
  const cut = new THREE.MeshStandardMaterial({ map: sliceTex, emissive: 0xffffff, emissiveMap: sliceTex, emissiveIntensity: 0.35, roughness: 0.5 });
  const fibBlock = add(new THREE.Mesh(new THREE.BoxGeometry(PITCH * 3, 1, PITCH), [dark, dark, dark, dark, cut, dark]), fib);
  fibBlock.castShadow = true;
  const ion = rod(0.07, beamMat(glow(0x7fb0ff, 2.6), 0.7), fib);

  let stepNow = 0;
  const setHoles = (h, { optSens }) => {
    const H = big.set(h);
    if (stepNow === 0) big.g.scale.setScalar(Math.min(2.2, 29 / H));       // the deepest stacks still fit the view
    L.wall.position.y = H * 0.75;
    const at = (z) => Math.exp((-z / h.depth) * Math.log(1 / Math.max(1e-6, optSens)));
    const cap = (v) => Math.min(38, v);
    optB.set(h, { colour: (z) => { const s = at(z); return [0.12, 0.18 + 0.24 * s, 0.24 + 0.32 * s, 0.1 + 0.9 * s]; }, grow: (z) => cap(0.3 / Math.max(1e-3, at(z))) });
    xrB.set(h);                                     // its ±nm is too thin to draw at this scale
    fibBlock.scale.y = H; fibBlock.position.y = H / 2;
    span(ion, v3(-PITCH * 1.5, H + 5, PITCH / 2 + 0.05), v3(-PITCH * 0.2, H, PITCH / 2 + 0.05));
    sliceTex.needsUpdate = true;
    for (const l of [L.tOpt, L.tX, L.tFib]) l.position.y = -2.6;
  };

  const L = {
    source: label('broadband light in'), spec: label('spectrometer'), cell: label('solid: real shape · wire: model'),
    xsrc: label('X-ray source below the wafer'), det: label('detector'), tilt: label('wafer rocks to read depth'), zoom: label('the holes in the beam, magnified'),
    wall: label('red where the wall is under 30 nm'), pad: label('contact it must hit'),
    tOpt: label('optical CD'), tX: label('X-ray CD'), tFib: label('FIB / TEM slice'), haze: label('red haze: what it cannot tell'),
  };
  L.source.position.set(-16, WZ + 12, 0); L.spec.position.set(16, WZ + 12, 0);
  opt.add(L.source, L.spec);
  cell.add(L.cell); L.cell.position.set(0, 15, 0);
  xr.add(L.xsrc, L.det, L.tilt);
  L.xsrc.position.set(6, WZ - 8, 4); L.det.position.set(8.5, WZ + 30, 6.6); L.tilt.position.set(16, WZ + 1, 4);
  big.g.add(L.wall, L.pad, L.zoom);
  L.wall.position.set(big.w / 2, 8, big.d / 2); L.pad.position.set(-big.w / 2 + PITCH / 2, 0, big.d / 2); L.zoom.position.set(0, -1.8, big.d / 2);
  trio.add(L.tOpt, L.tX, L.tFib, L.haze);
  L.tOpt.position.set(-TX, 0, 5); L.tX.position.set(0, 0, 5); L.tFib.position.set(TX, 0, 5); L.haze.position.set(-TX, 4, 5);

  const show = (i) => {
    stepNow = i;
    const tool = i === 1 || i === 2;
    G.base.visible = G.stage_y.visible = tool;
    G.optical.visible = opt.visible = cell.visible = i === 1;
    G.xray.visible = xr.visible = i === 2;
    G.console.visible = false;
    big.g.visible = i === 0 || i === 2;
    trio.visible = i === 3;
    if (i === 0) { big.g.position.set(0, -9.3, 0); big.g.rotation.set(0, 0, 0); }
    if (i === 2) { big.g.scale.setScalar(1.3); big.g.position.set(-33, 1.5, 11); }
  };
  return { root, G, mats, detTex, xIn, spotX, big, setHoles, setRays, setCell, setOrders, show, L };
}
