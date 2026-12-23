// 3D scene for the overlay metrology page. Two heads sit on one stage (in reality Archer and ATL
// are separate tools); the page shows one at a time. Steps 1 to 3 swap the stage for a magnified,
// live sample: vias on copper lines, an imaging target, a pair of scatterometry pads.
import * as THREE from 'three';
import { loadModel, applyMaterials, label } from '../shared/viewer.js';
import { LINE_NM, PITCH_NM, VIA_NM } from './model.js';
import glbUrl from './overlay.glb?url';

export const WZ = 6;
export const R = 15;

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.28, metalness: 0.9 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.35, metalness: 0.7 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['wafer_disc', { physical: true, color: 0xa8a8a8, roughness: 0.25, metalness: 0.45, iridescence: 0.7, iridescenceThicknessRange: [300, 600] }],
  ['imaging_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['imaging_camera', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['imaging_lamp', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['imaging_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['wheel_filter', { color: 0x000000, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.2 }],
  ['wheel_', { color: 0x2a303b, roughness: 0.35, metalness: 0.7 }],
  ['scatter_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['scatter_laser', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['scatter_tuner', { color: 0xffb35c, roughness: 0.4, metalness: 0.3 }],
  ['scatter_pupilcam', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['scatter_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

/** Approximate colour of a wavelength (nm) for display; NIR is shown as dim deep red. */
export function lambdaColor(l) {
  let r = 0, g = 0, b = 0;
  if (l < 440) { r = -(l - 440) / 60; b = 1; } else if (l < 490) { g = (l - 440) / 50; b = 1; }
  else if (l < 510) { g = 1; b = -(l - 510) / 20; } else if (l < 580) { r = (l - 510) / 70; g = 1; }
  else if (l < 645) { r = 1; g = -(l - 645) / 65; } else r = 1;
  const f = l > 700 ? Math.max(0.35, 1 - (l - 700) / 300) : l < 420 ? 0.4 + 0.6 * (l - 380) / 40 : 1;
  return new THREE.Color(r * f, g * f, b * f);
}

export async function buildScene(scene, { waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // wafer with the scanner field grid (planar UV over the disc)
  const waferTex = tex(waferCanvas);
  waferTex.flipY = false;
  const disc = root.getObjectByName('wafer_disc');
  if (disc) {
    const pos = disc.geometry.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / (2 * R) + 0.5; uv[2 * i + 1] = pos.getZ(i) / (2 * R) + 0.5; }
    disc.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const m of mats.get('wafer_disc')) { m.map = waferTex; m.needsUpdate = true; }
  }

  const add = (m, to = scene) => { to.add(m); return m; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, ...o });
  const glass = (color, opacity) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, metalness: 0, transparent: true, opacity, depthWrite: false });
  const light = (o) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = (geo, mat, x, y, z, to) => { const m = add(new THREE.Mesh(geo, mat), to); m.position.set(x, y, z); m.castShadow = !mat.transparent; m.receiveShadow = true; return m; };
  const box = (w, h, d, mat, x, y, z, to) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, to);
  /** Stretch a unit-high cylinder between two points: used for every beam. */
  const UP = new THREE.Vector3(0, 1, 0);
  const span = (m, a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    m.scale.y = d.length();
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
  };

  // ---- on the stage: beam and measured spot ----
  const beamMat = light(0.45);
  const stageBeam = add(new THREE.Group());
  const beam = mesh(new THREE.ConeGeometry(0.9, 1.4, 24, 1, true), beamMat, 0, WZ + 0.7, 0, stageBeam);
  const illum = mesh(new THREE.CylinderGeometry(0.35, 0.35, 8, 12, 1, true), beamMat, -6.5, WZ + 12, 0, stageBeam);
  illum.rotation.z = Math.PI / 2;
  const spot = mesh(new THREE.CircleGeometry(0.5, 32), light(0.8), 0, WZ + 0.02, 0, stageBeam);
  spot.rotation.x = -Math.PI / 2;

  // ---- step 1: copper lines of the layer below, vias of the layer above ----
  const NM = 0.3;                                   // display units per nm
  const via = add(new THREE.Group());
  via.position.y = -9;
  const P = PITCH_NM * NM, LW = LINE_NM * NM, LEN = 34;
  box(P * 5, 3, LEN, std(0x232b3a, { roughness: 0.7 }), 0, -1.5, 0, via);
  const copper = std(0xb8682e, { roughness: 0.42, metalness: 0.75 });
  for (let k = -2; k <= 2; k++) {
    box(LW, 4, LEN, copper, k * P, 2, 0, via);
    if (k < 2) box(P - LW - 0.02, 4, LEN - 0.02, std(0x26324a, { roughness: 0.55, metalness: 0 }), (k + 0.5) * P, 2, 0, via);
  }
  const viaTop = add(new THREE.Group(), via);       // everything that moves with the overlay error
  const viaMat = std(0x5fd3ff, { roughness: 0.3, metalness: 0.4, emissive: 0x5fd3ff, emissiveIntensity: 0.35 });
  const rv = (VIA_NM / 2) * NM;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (const z of [-9, 9]) {
    for (let k = -2; k <= 2; k++) {
      mesh(new THREE.CylinderGeometry(rv, rv * 0.92, 7, 40), viaMat, k * P, 7.55, z, viaTop);
      const r = mesh(new THREE.TorusGeometry(rv, 0.09, 8, 48), ringMat, k * P, 4.1, z, via);
      r.rotation.x = Math.PI / 2; r.castShadow = false;
    }
    box(P * 5, 2.6, LW, glass(0xd98a4a, 0.3), 0, 12.3, z, viaTop);
  }

  // ---- step 2: imaging target. Two quadrants resist (on top), two buried under a film ----
  const target = add(new THREE.Group());
  target.position.y = -9;
  box(30, 3, 30, std(0x232b3a, { roughness: 0.7 }), 0, -1.5, 0, target);
  const film = box(29.96, 1, 29.96, glass(0x3a5a8a, 0.35), 0, 0, 0, target);
  const buriedMat = std(0x8a6a3a, { roughness: 0.35, metalness: 0.5, emissive: 0xffb35c, emissiveIntensity: 0 });
  const resistMat = std(0x7fb8c8, { roughness: 0.4, metalness: 0, emissive: 0x1a4a5a });
  const resist = add(new THREE.Group(), target);
  for (const [qx, qz] of [[-1, 1], [1, -1]]) for (let k = -2; k <= 2; k++) {
    box(1.25, 1.1, 11.5, resistMat, qx * 7.2 + k * 2.5, 0.55, qz * 7, resist);
    box(1.25, 0.9, 11.5, buriedMat, -qx * 7.2 + k * 2.5, 0.45, qz * 7, target);
  }
  const fieldMat = light(0.1);
  const fieldBeam = mesh(new THREE.CylinderGeometry(1.7, 11, 1, 48, 1, true), fieldMat, 0, 0, 0, target);

  // ---- step 3: two scatterometry pads, biased +d and -d ----
  const pads = add(new THREE.Group());
  pads.position.y = -9;
  box(46, 3, 18, std(0x232b3a, { roughness: 0.7 }), 0, -1.5, 0, pads);
  const PX = 11.5, pad = [];
  const botMat = std(0xb8682e, { roughness: 0.3, metalness: 0.8 });
  for (const s of [1, -1]) {
    const g = add(new THREE.Group(), pads);
    g.position.x = -s * PX;                         // the +d pad stands on the left
    for (let k = -3; k <= 3; k++) box(1.4, 1.2, 15, botMat, k * 2.8, 0.6, 0, g);
    const stack = box(21, 1, 15.6, glass(0x3a5a8a, 0.3), 0, 0, 0, g);
    const upper = add(new THREE.Group(), g);
    for (let k = -3; k <= 3; k++) box(1.4, 1.1, 15, resistMat, k * 2.8, 0.55, 0, upper);
    const inMat = light(0.7), mats2 = [light(0.5), light(0.5)];
    const cyl = () => new THREE.CylinderGeometry(0.32, 0.32, 1, 16, 1, true);
    const inBeam = mesh(cyl(), inMat, 0, 0, 0, g);
    const orders = mats2.map((m) => mesh(cyl(), m, 0, 0, 0, g));
    const tag = [label('−1'), label('+1')];
    tag.forEach((t) => g.add(t));
    pad.push({ s, g, stack, upper, inMat, inBeam, orders, tag });
  }

  // ---- step 4: one overlay vector per field, riding on the wafer ----
  const arrowGeo = new THREE.BoxGeometry(1, 0.12, 0.2); arrowGeo.translate(0.5, 0, 0);
  const tipGeo = new THREE.ConeGeometry(0.28, 0.6, 12); tipGeo.rotateZ(-Math.PI / 2);
  const makeArrows = (color, k, lift) => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const a = new THREE.InstancedMesh(arrowGeo, m, 120), b = new THREE.InstancedMesh(tipGeo, m, 120);
    a.frustumCulled = b.frustumCulled = false;
    G.wafer.add(a, b);
    const q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), M = new THREE.Matrix4();
    return {
      set visible(v) { a.visible = b.visible = v; },
      set(centres, vecs, col) {
        a.count = b.count = centres.length;
        centres.forEach(([x, y], i) => {
          const len = Math.max(0.05, Math.hypot(...vecs[i]) * k), ang = Math.atan2(vecs[i][1], vecs[i][0]);
          q.setFromAxisAngle(UP, ang);
          p.set(x / 10, lift, -y / 10);
          a.setMatrixAt(i, M.compose(p, q, sc.set(len, 1, 1)));
          p.x += Math.cos(ang) * len; p.z -= Math.sin(ang) * len;
          const t = Math.min(1, len / 0.6);
          b.setMatrixAt(i, M.compose(p, q, sc.set(t, t, t)));
          const c = col(vecs[i]); a.setColorAt(i, c); b.setColorAt(i, c);
        });
        for (const m2 of [a, b]) { m2.instanceMatrix.needsUpdate = true; m2.instanceColor.needsUpdate = true; }
      },
    };
  };
  const NM_ARROW = 0.3;                             // display units per nm of overlay
  const before = makeArrows(0xff6b8a, NM_ARROW, 0.12), after = makeArrows(0x6dffb0, NM_ARROW, 0.3);

  const L = {
    imaging: label('imaging head (Archer 800 style)'), wheel: label('tunable wavelength filter'), scatter: label('scatterometry head (ATL100 style)'),
    laser: label('tunable laser, 1 nm steps'), wafer: label('red: before correction, green: after'),
    via: label('via of the layer above'), line: label('copper line below'), ring: label('ring = perfect landing'),
    resist: label('grating in the resist'), buried: label('buried grating'), film: label('film stack'),
    padP: label('pad biased +d'), padM: label('pad biased −d'),
  };
  L.wafer.position.set(0, 1, 16.5);
  G.wafer.add(L.wafer);
  viaTop.add(L.via); L.via.position.set(P * 2, 9, 9 + rv);
  via.add(L.line, L.ring);
  L.line.position.set(-P * 2, 2, LEN / 2);
  L.ring.position.set(0, 4.2, 9 + rv);
  target.add(L.resist, L.buried, L.film);
  L.buried.position.set(-7.2, 0.5, -14);
  pads.add(L.padP, L.padM);
  L.padP.position.set(-PX, -1.5, 9.2); L.padM.position.set(PX, -1.5, 9.2);
  G.imaging.add(L.imaging, L.wheel);
  L.imaging.position.set(4.5, 17, 0); L.wheel.position.set(-10.5, 17.5, 0);
  G.scatter.add(L.scatter, L.laser);
  L.scatter.position.set(4.5, 14, 0); L.laser.position.set(-14, 12.8, 0);

  // which parts are on stage in each step; the head is raised and enlarged over the magnified samples
  const HEAD = [null, [1.25, -9 + 17], [1.35, -9 + 17.5], [1, WZ]];
  const show = (i) => {
    G.base.visible = G.stage_y.visible = stageBeam.visible = i === 3;
    G.console.visible = false;
    via.visible = i === 0; target.visible = i === 1; pads.visible = i === 2;
    G.imaging.visible = i === 1 || i === 3;
    G.scatter.visible = i === 2;
    if (HEAD[i]) for (const g of [G.imaging, G.scatter]) { g.scale.setScalar(HEAD[i][0]); g.position.set(0, HEAD[i][1], 0); }
  };

  const RED = new THREE.Color(0xff5070), AMB = new THREE.Color(0xffa040), CY = new THREE.Color(0x3fb8e8);
  const setVia = (ovNm, v) => {
    viaTop.position.x = ovNm * NM;
    const c = v.short ? RED : v.area > 0.7 ? CY : AMB;
    viaMat.color.copy(c); viaMat.emissive.copy(c);
    viaMat.emissiveIntensity = v.short ? 1.1 : 0.3;
  };
  const setTarget = ({ filmNm, absorber, cb, ov, color }) => {
    const h = 1.2 + filmNm / 250;                   // display height of the film
    film.scale.y = h; film.position.y = h / 2;
    film.material.color.set(absorber ? 0x11151d : 0x3a5a8a);
    // the film hides the bars as much as the light says: contrast drives both glow and veil
    film.material.opacity = 0.16 + 0.72 * (1 - Math.min(1, cb / 0.7)) ** 1.5;
    buriedMat.emissive.copy(color); buriedMat.emissiveIntensity = 2.6 * cb;
    resist.position.set(ov, h, 0);
    L.resist.position.set(-7.2 + ov, h + 1.4, 13);
    L.film.position.set(15, h * 0.6, 6);
    const top = 17 + 1.4 * HEAD[1][0];
    span(fieldBeam, new THREE.Vector3(0, h, 0), new THREE.Vector3(0, top, 0));
    fieldMat.color.copy(color).multiplyScalar(1.2);
  };
  const setPads = ({ stackNm, ovNm, dNm, Ap, Am, color }) => {
    const h = 3 + (stackNm - 740) / 40;             // drift exaggerated so it can be seen
    for (const p of pad) {
      p.stack.scale.y = h; p.stack.position.y = h / 2;
      p.upper.position.set((p.s * dNm + ovNm) * 0.032, h, 0);
      const A = p.s > 0 ? Ap : Am;
      const hit = new THREE.Vector3(0, h + 1, 0);
      span(p.inBeam, hit, new THREE.Vector3(0, 17.4, 0));
      p.inMat.color.copy(color).multiplyScalar(3);
      p.orders.forEach((o, k) => {
        const dir = k ? 1 : -1;
        const end = new THREE.Vector3(dir * 7.5, h + 10, 4);
        span(o, hit, end);
        const I = Math.max(0.04, 0.5 + dir * A * 2);      // unequal ±1 orders carry the overlay signal
        o.scale.x = o.scale.z = 0.35 + 1.6 * I;
        o.material.color.copy(color).multiplyScalar(0.5 + 3.5 * I);
        o.userData.op = 0.25 + 0.6 * I; o.material.opacity = o.userData.op;
        p.tag[k].position.copy(end).add(new THREE.Vector3(0, 1, 0));
        p.tag[k].element.textContent = `${dir > 0 ? '+1' : '−1'}: ${(I * 100).toFixed(0)}`;
      });
    }
  };
  /** The head visits the two pads in turn; the pad it is not looking at stays lit, but dimly. */
  const movePads = (t) => {
    const u = (t % 5) / 2.5, k = u < 1 ? 0 : 1, e = Math.min(1, (u % 1) / 0.35), s = e * e * (3 - 2 * e);
    G.scatter.position.x = (k ? 1 : -1) * PX * (2 * s - 1);
    pad.forEach((p, i) => { const on = i === k ? s : 1 - s; p.inBeam.visible = on > 0.95; p.orders.forEach((o) => { o.material.opacity = o.userData.op * (0.35 + 0.65 * on); }); });
  };
  const cB = new THREE.Color(0xff6b8a).multiplyScalar(0.7), cOk = new THREE.Color(0x6dffb0), cBad = new THREE.Color(0xffb35c);
  const setArrows = (cs, ov, res) => {
    before.set(cs, ov, () => cB);
    after.visible = res.ok;
    if (res.ok) after.set(cs, res.resid, (r) => (Math.hypot(...r) > 2 ? cBad : cOk));
  };
  return { root, G, mats, waferTex, beam, illum, spot, beamMat, L, show, setVia, setTarget, setPads, movePads, setArrows, fieldMat, pad, target };
}
