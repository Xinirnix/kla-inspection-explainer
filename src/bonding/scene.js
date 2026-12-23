// 3D scene for the W2W bonding page: a bonder (context), an IR overlay head and a PWG station, plus
// the magnified samples each step needs: pads, a cut silicon stack, a void. All follow the live model.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './bonding.glb?url';

export const WZ = 6;
export const R = 15;
export const EXAG = 140;          // the bow is drawn this many times too large
const BOW = EXAG / 10000;         // display units per µm of bow (1 unit = 10 mm)
export const VOID_AT = [52, 38];  // mm, where the void sits on the wafer map
export const X = { bonder: -34, ir: 0, pwg: 40 };

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['bonder_lowchuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['bonder_', { color: 0xd9dee5, roughness: 0.55, metalness: 0.1 }],
  ['upper_pin', { color: 0xffb35c, roughness: 0.4, metalness: 0.4 }],
  ['upper_chuck', { color: 0x9fc4ff, roughness: 0.15, transparent: true, opacity: 0.16, depthWrite: false }],
  ['upper_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['stage_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['ir_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['ir_focus', { color: 0xffb35c, roughness: 0.4, metalness: 0.3, emissive: 0x3a2000 }],
  ['ir_lamp', { color: 0x7d5bd6, roughness: 0.4, metalness: 0.3 }],
  ['ir_camera', { color: 0x7d5bd6, roughness: 0.45, metalness: 0.3 }],
  ['ir_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['pwg_ref', { color: 0x9fe6ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.1, depthWrite: false }],
  ['pwg_leg_f', { color: 0x3a4250, transparent: true, opacity: 0.15, depthWrite: false }],
  ['pwg_head_f', { color: 0xe7ebf0, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.07, depthWrite: false }],
  ['pwg_head', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['pwg_holder', { color: 0xb9c1cc, roughness: 0.3, metalness: 0.9 }],
  ['pwg_clip', { color: 0x5fd3ff, roughness: 0.4, metalness: 0.3 }],
  ['pwg_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];


/** A wafer with thickness: front, back and rim follow the same bow. */
const T_DISC = 0.4, RINGS = 24, SEGS = 96;
function discGeometry() {
  const pos = [], uv = [], idx = [], per = 1 + RINGS * SEGS;
  for (const y of [0, -T_DISC]) {
    pos.push(0, y, 0); uv.push(0.5, 0.5);
    for (let i = 1; i <= RINGS; i++) for (let j = 0; j < SEGS; j++) {
      const r = (i / RINGS) * R, a = (j / SEGS) * Math.PI * 2, x = r * Math.cos(a), z = r * Math.sin(a);
      pos.push(x, y, z); uv.push(x / (2 * R) + 0.5, 0.5 - z / (2 * R));
    }
  }
  const id = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * SEGS + (j % SEGS));
  const tri = (a, b, c) => idx.push(a, b, c, per + a, per + c, per + b);
  for (let j = 0; j < SEGS; j++) tri(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEGS; j++) { tri(id(i, j), id(i, j + 1), id(i + 1, j + 1)); tri(id(i, j), id(i + 1, j + 1), id(i + 1, j)); }
  for (let j = 0; j < SEGS; j++) { const a = id(RINGS, j), b = id(RINGS, j + 1); idx.push(a, b, per + b, a, per + b, per + a); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const LOW = new THREE.Color(0x2a5cc0), MID = new THREE.Color(0x8fb4cc), HIGH = new THREE.Color(0xe08a30), TMP = new THREE.Color();
/** Bend the disc into a bowl (bow > 0) or dome, coloured by height. Returns the lowest and highest point. */
function bend(mesh, bowUm) {
  const p = mesh.geometry.attributes.position, c = mesh.geometry.attributes.color, per = p.count / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), q = (x * x + z * z) / (R * R), y = bowUm * q * BOW;
    p.setY(i, y - (i < per ? 0 : T_DISC));
    const v = Math.max(-1, Math.min(1, (bowUm * (q - 0.5)) / 100));       // full colour at ±50 µm from the mean plane
    (v > 0 ? TMP.copy(MID).lerp(HIGH, v) : TMP.copy(MID).lerp(LOW, -v)).toArray(c.array, i * 3);
  }
  p.needsUpdate = c.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  return [Math.min(0, bowUm * BOW), Math.max(0, bowUm * BOW)];
}

/** Outline of a wafer map cell grid, so the bend of the surface can be read. */
function gridTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#b4bac4'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = '#4a5468'; g.lineWidth = 3;
  for (let i = 0; i <= 24; i++) { const v = (i / 24) * 1024; g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 1024); g.moveTo(0, v); g.lineTo(1024, v); g.stroke(); }
  return c;
}

export async function buildScene(scene, { mapCanvas, camCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const add = (m, to = scene) => { to.add(m); return m; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, ...o });
  const glass = (color, opacity) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, transparent: true, opacity, depthWrite: false });
  const light = (o) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = (geo, mat, x, y, z, to) => { const m = add(new THREE.Mesh(geo, mat), to); m.position.set(x, y, z); m.castShadow = !mat.transparent; m.receiveShadow = true; return m; };
  const box = (w, h, d, mat, x, y, z, to) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, to);

  // ---- step 1: the same 3 × 3 pads at the wafer centre and at the edge ----
  const pads = add(new THREE.Group());
  pads.position.y = -8;
  const PP = 7, PW = PP / 2, TILE = PP * 3;         // display pitch, pad size (half the pitch), tile width
  const copper = std(0xb8682e, { roughness: 0.35, metalness: 0.8 });
  const tiles = [-16, 16].map((x) => {
    const g = add(new THREE.Group(), pads); g.position.x = x;
    box(TILE, 3, TILE, std(0x26324a, { roughness: 0.6 }), 0, -1.5, 0, g);
    const upper = add(new THREE.Group(), g);
    const mat = std(0x5fd3ff, { roughness: 0.35, metalness: 0.4, emissive: 0x5fd3ff, emissiveIntensity: 0.3 });
    box(TILE, 2.4, TILE, glass(0x7fa8d8, 0.16), 0, 1.2, 0, upper);
    const e = add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE, 2.4, TILE)), new THREE.LineBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.6 })), upper);
    e.position.y = 1.2;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      box(PW, 0.5, PW, copper, i * PP, 0.05, j * PP, g);
      box(PW, 1, PW, mat, i * PP, 0.5, j * PP, upper);
    }
    const l = label(''); l.position.set(0, -2.4, TILE / 2 + 0.2); g.add(l);
    return { g, upper, mat, l };
  });
  const OK = new THREE.Color(0x3fc98a), BAD = new THREE.Color(0xff4a68);
  const setPads = (list, pitchUm) => tiles.forEach((t, i) => {
    const { d, ov, name } = list[i], k = PP / (pitchUm * 1000);
    t.upper.position.x = Math.max(-1.4, Math.min(1.4, d[0] * k / PP)) * PP;
    t.upper.position.z = -Math.max(-1.4, Math.min(1.4, d[1] * k / PP)) * PP;
    t.mat.color.copy(ov > 0.75 ? OK : BAD); t.mat.emissive.copy(t.mat.color);
    t.l.element.textContent = `${name}: ${Math.hypot(...d).toFixed(0)} nm off`;
  });
  const liftPads = (y) => tiles.forEach((t) => { t.upper.position.y = 0.32 + y; });

  // ---- step 2: the two wafers in the bonder ----
  const gridTex = tex(gridTexture());
  const waferMat = () => new THREE.MeshStandardMaterial({ map: gridTex, vertexColors: true, roughness: 0.4, metalness: 0.25, side: THREE.DoubleSide });
  const bonded = add(new THREE.Group());
  bonded.position.x = X.bonder;
  const bottom = add(new THREE.Mesh(discGeometry(), waferMat()), bonded);
  const top = add(new THREE.Mesh(discGeometry(), waferMat()), bonded);
  bottom.castShadow = top.castShadow = true;
  // run-out, shown once both wafers are flat: how far the top pads end up from the bottom ones
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0x6dffb0 });
  const arrows = Array.from({ length: 12 }, (_, i) => {
    const g = add(new THREE.Group(), bonded);
    g.rotation.y = (i / 12) * Math.PI * 2 + 0.13;
    const shaft = mesh(new THREE.BoxGeometry(1, 0.25, 0.4).translate(0.5, 0, 0), arrowMat, 0, 0, 0, g);
    const tip = mesh(new THREE.ConeGeometry(0.6, 1.2, 16).rotateZ(-Math.PI / 2), arrowMat, 0, 0, 0, g);
    return { g, shaft, tip };
  });
  const FACE_LO = 6, FACE_HI = 24.9;                // chuck faces
  /** open 1..0: wafers apart..touching. flat 0..1: free shape..pressed flat. */
  const setBonder = ({ topUm, botUm, edgeNm, open, flat }) => {
    const [bl, bh] = bend(bottom, botUm * (1 - flat));
    const [tl, th] = bend(top, -topUm * (1 - flat));   // flipped face down, so its bow points the other way
    bottom.position.y = FACE_LO + T_DISC - bl;
    // first contact is wherever the two shapes come closest: at the centre or at the rim
    const gap = -topUm * (1 - flat) * BOW - T_DISC - botUm * (1 - flat) * BOW;
    const touch = bottom.position.y + T_DISC + Math.max(0, -(gap + T_DISC)) + 0.03;
    const up = FACE_HI - th;
    top.position.y = touch + (up - touch) * open;
    G.upper.position.y = top.position.y + th - FACE_HI;
    const len = Math.min(8, Math.abs(edgeNm) / 40) * Math.max(0, flat - 0.4) / 0.6, s = Math.sign(edgeNm) || 1;
    arrowMat.color.set(Math.abs(edgeNm) < 100 ? 0x6dffb0 : 0xff5a78);
    for (const a of arrows) {
      a.g.visible = len > 0.15;
      a.shaft.position.set(R + 0.6, top.position.y, 0); a.shaft.scale.x = len;
      a.tip.position.set(R + 0.6 + (s > 0 ? len : 0), top.position.y, 0); a.tip.rotation.y = s > 0 ? 0 : Math.PI;
    }
  };

  // ---- step 3: the bonded pair cut open under the IR objective ----
  const ir = add(new THREE.Group());
  ir.position.y = -11.5;
  const SW = 26, SD = 18, H0 = 5;
  box(SW, H0, SD, std(0x2a3448, { roughness: 0.45, metalness: 0.4 }), 0, H0 / 2, 0, ir);
  const slabMat = glass(0x6a7fa8, 0.26);
  const slab = box(SW, 1, SD, slabMat, 0, 0, 0, ir);
  const slabEdge = add(new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.6 })), ir);
  const bondLine = box(SW + 0.05, 0.3, SD + 0.05, std(0xb8682e, { roughness: 0.4, metalness: 0.6, emissive: 0x3a1c00 }), 0, H0, 0, ir);
  bondLine.castShadow = false;
  const markMat = std(0xffc080, { emissive: 0xffb060, emissiveIntensity: 1 }), markMat2 = std(0x80d8ff, { emissive: 0x5fd3ff, emissiveIntensity: 1 });
  const frame = (r, w, mat, x) => { for (const s of [-1, 1]) { box(2 * r + w, 0.25, w, mat, x, H0 + 0.25, s * r, ir); box(w, 0.25, 2 * r + w, mat, x + s * r, H0 + 0.25, 0, ir); } };
  frame(4, 0.9, markMat, 0); frame(1.7, 0.8, markMat2, 0.35);
  const NSEG = 10;
  const cone = Array.from({ length: NSEG }, () => mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), light(0.5), 0, 0, 0, ir));
  const air = mesh(new THREE.CylinderGeometry(1.3, 2.6, 1, 40, 1, true), light(0.3), 0, 0, 0, ir);
  const camTex = tex(camCanvas);
  const camScreen = mesh(new THREE.PlaneGeometry(13, 13), new THREE.MeshBasicMaterial({ map: camTex }), 23, 9, 2, ir);
  const camFrame = box(14, 14, 0.6, std(0x1a1f28, { metalness: 0.5 }), 23, 9, 1.6, ir);
  camScreen.rotation.y = camFrame.rotation.y = -0.25;
  const IRC = new THREE.Color(0xa066ff);
  const setIr = ({ tSiUm, alphaPerUm, T }) => {
    const h = Math.max(0.8, (tSiUm / 775) * 12), y1 = H0 + 0.1;
    slab.scale.y = slabEdge.scale.y = h; slab.position.y = slabEdge.position.y = y1 + h / 2;
    const rTop = 1.5 + h * 0.22, AIR = 3.2;
    // the beam fades with depth by Beer-Lambert, slice by slice
    cone.forEach((m, k) => {
      const f0 = k / NSEG, f1 = (k + 1) / NSEG, r = (f) => rTop + (1.2 - rTop) * f;
      m.geometry.dispose(); m.geometry = new THREE.CylinderGeometry(r(f0), r(f1), h / NSEG, 40, 1, true);
      m.position.y = y1 + h - (f0 + f1) / 2 * h;
      const I = Math.exp(-alphaPerUm * tSiUm * (f0 + f1) / 2);
      m.material.color.copy(IRC).multiplyScalar(0.05 + 1.6 * I); m.material.opacity = 0.04 + 0.4 * I;
    });
    air.geometry.dispose(); air.geometry = new THREE.CylinderGeometry(rTop + 0.8, rTop, AIR, 40, 1, true);
    air.position.y = y1 + h + AIR / 2; air.material.color.copy(IRC).multiplyScalar(1.6);
    const see = Math.min(1, T / 0.48);
    markMat.emissiveIntensity = markMat2.emissiveIntensity = 0.05 + 1.6 * Math.sqrt(see);
    // the head keeps focus on the interface, so it follows the silicon thickness
    G.ir.scale.setScalar(1.3); G.ir.position.set(0, ir.position.y + y1 + h + AIR - 2.2 * 1.3, 0);
    L.si.position.set(-SW / 2, y1 + h / 2, SD / 2);
  };

  // ---- step 4: the wafer in the PWG, and the void cut open ----
  const mapTex = tex(mapCanvas);
  const pwgWafer = add(new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshBasicMaterial({ map: mapTex, side: THREE.DoubleSide })));
  pwgWafer.position.set(X.pwg, 20, 0);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const ring = mesh(new THREE.TorusGeometry(1.5, 0.12, 8, 48), ringMat, 0, 0, 0);
  ring.castShadow = false;
  const vd = add(new THREE.Group());
  vd.position.set(X.pwg - 36, 3.4, 10);
  const MM = 1.05, SIDE = 30, NG = 60;              // display units per mm, patch side in mm, grid cells
  const S2 = (SIDE * MM) / 2;
  box(S2 * 2, 2, S2 * 2, std(0x2a3448, { roughness: 0.5, metalness: 0.3 }), 0, -1, 0, vd);
  const OFF = [2.6, 1.8];                           // where the void sits inside the middle die, mm
  const dies = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const m = box(10 * MM - 0.35, 0.12, 10 * MM - 0.35, std(0x2a5a8a), (i * 10 - OFF[0]) * MM + OFF[0] * MM, 0.04, j * 10 * MM, vd);
    dies.push({ m, cx: i * 10 - OFF[0], cy: j * 10 - OFF[1] });
  }
  // top wafer, front half cut away: upper face, lower face, cut face
  const sheet = add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide })), vd);
  sheet.castShadow = sheet.receiveShadow = true;
  const particle = mesh(new THREE.SphereGeometry(1, 32, 20), std(0xffb35c, { emissive: 0xff9030, emissiveIntensity: 1.2 }), OFF[0] * MM, 0, OFF[1] * MM, vd);
  const setVoid = ({ rMm, hUm, seen }) => {
    const bump = 0.8 + 1.7 * Math.max(0, Math.log(hUm / 0.02) / Math.log(250));   // height is not to scale
    const zc = OFF[1], tk = 1.1;
    const w = (x, z) => { const q = Math.hypot(x - OFF[0], z - zc) / rMm; return q >= 1 ? 0 : q < 1e-3 ? bump : bump * (1 - q * q + 2 * q * q * Math.log(q)); };
    const pos = [], col = [], idx = [], c = new THREE.Color();
    const zEnd = zc, z0 = -SIDE / 2;
    const push = (x, z, dy, dim) => { const y = w(x, z); pos.push(x * MM, 0.12 + y + dy, z * MM); c.setHSL((205 - 175 * Math.min(1, y / 1.6)) / 360, 0.6, dim); col.push(c.r, c.g, c.b); };
    const N1 = NG + 1;
    for (const [dy, dim] of [[tk, 0.32], [0, 0.2]]) for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) push(-SIDE / 2 + (i / NG) * SIDE, z0 + (zEnd - z0) * (1 - (1 - j / NG) ** 1.6), dy, dim);
    const o = N1 * N1;
    for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const a = j * N1 + i; idx.push(a, a + N1, a + 1, a + 1, a + N1, a + N1 + 1, o + a, o + a + 1, o + a + N1, o + a + 1, o + a + N1 + 1, o + a + N1); }
    const f = pos.length / 3;
    for (const dy of [tk, 0]) for (let i = 0; i <= NG; i++) push(-SIDE / 2 + (i / NG) * SIDE, zEnd, dy, 0.42);
    for (let i = 0; i < NG; i++) idx.push(f + i, f + N1 + i, f + i + 1, f + i + 1, f + N1 + i, f + N1 + i + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    sheet.geometry.dispose(); sheet.geometry = g;
    particle.scale.setScalar(bump / 2); particle.position.y = 0.1 + bump / 2;
    for (const d of dies) {
      const dx = Math.max(0, Math.abs(d.cx) - 5), dy = Math.max(0, Math.abs(d.cy) - 5);
      const hit = Math.hypot(dx, dy) < rMm;
      d.m.material.color.set(hit ? 0xc03a52 : 0x2a5a8a); d.m.material.emissive.set(hit ? 0x7a1020 : 0x000000);
    }
    ring.position.set(X.pwg + VOID_AT[0] / 10, 20 + VOID_AT[1] / 10, 0.2);
    ring.scale.setScalar(Math.max(0.7, (rMm / 10 + 0.5) / 1.5));
    ringMat.color.copy(seen ? glow(0x6dffb0, 2.5) : glow(0xff5a78, 2.5));
    L.found.element.textContent = seen ? 'void found in the map' : 'void here, too thin for the map';
    L.found.position.copy(ring.position).add(new THREE.Vector3(0, 3, 0));
  };

  const L = {
    bonder: label('bonder (context, not a KLA tool)'), top: label('top wafer, face down'), bottom: label('bottom wafer'), exag: label(`bow drawn ×${EXAG}`),
    ir: label('SWIR overlay head (irArcher style)'), mark: label('overlay mark at the interface'), si: label('top wafer, cut open'), cam: label('camera image'),
    pwg: label('wafer geometry (PWG style)'), found: label(''), part: label('trapped particle'), die: label('red: dies lost'),
  };
  L.bonder.position.set(X.bonder + 20, 27, 2); L.top.position.set(X.bonder + R, 22, 5); L.bottom.position.set(X.bonder + R, 5, 6); L.exag.position.set(X.bonder - 6, 14.5, 12);
  G.ir.add(L.ir); L.ir.position.set(5, 12, 0);
  ir.add(L.mark, L.si, L.cam);
  L.mark.position.set(5, H0 + 0.6, SD / 2); L.cam.position.set(23, 1, 3);
  L.pwg.position.set(X.pwg, 37.5, 0);
  vd.add(L.part, L.die); L.part.position.set(OFF[0] * MM, -0.4, 6.5); L.die.position.set(-9, 0.3, 12);
  for (const k of ['bonder', 'top', 'bottom', 'exag', 'pwg', 'found']) scene.add(L[k]);

  const show = (i) => {
    pads.visible = i === 0;
    G.bonder.visible = G.upper.visible = bonded.visible = i === 1;
    ir.visible = G.ir.visible = i === 2;
    G.pwg.visible = pwgWafer.visible = ring.visible = vd.visible = i === 3;
    G.base.visible = i === 1 || i === 3;
    G.stage.visible = G.console.visible = false;
  };
  return { root, G, mats, mapTex, camTex, setPads, liftPads, setBonder, setIr, setVoid, air, show, L };
}
