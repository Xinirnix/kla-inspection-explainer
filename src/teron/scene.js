// 3D scene for the reticle inspection page. The reticle is built here so its pattern and material
// follow the live model. Each step has its own subject: mask over wafer, image comparison, the
// scanning tool, and an open pod with the wafers printed meanwhile.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './teron.glb?url';
import { FIELD } from './model.js';

export const RZ = 8;

export const MATERIALS = [
  ['base_granite', { color: 0x1b2029, roughness: 0.85, metalness: 0.05 }],
  ['base_iso', { color: 0x2a303b, roughness: 0.5, metalness: 0.5 }],
  ['base_lamp', { color: 0x262c36, roughness: 0.4, metalness: 0.5 }],
  ['base_condenser', { color: 0x10141a, roughness: 0.1, metalness: 0.5 }],
  ['base_', { color: 0x76828f, roughness: 0.5, metalness: 0.25 }],
  ['stage_x_pin', { color: 0xffb35c, roughness: 0.4, metalness: 0.4 }],
  ['stage_', { color: 0x3a4250, roughness: 0.45, metalness: 0.65 }],
  ['head_objective', { color: 0x1b1f26, roughness: 0.25, metalness: 0.8 }],
  ['head_sensor', { color: 0x5fd3ff, roughness: 0.45, metalness: 0.3 }],
  ['head_reflect', { color: 0x9b6bff, roughness: 0.4, metalness: 0.3 }],
  ['head_', { color: 0xe7ebf0, roughness: 0.4, metalness: 0.2 }],
  ['pod_plate', { color: 0x9aa3b4, roughness: 0.3, metalness: 0.8 }],
  ['pod_pin', { color: 0xffb35c, roughness: 0.4, metalness: 0.4 }],
  ['pod_port', { color: 0x3a4250, roughness: 0.5, metalness: 0.4 }],
  ['podlid_shell', { color: 0x9fc4ff, roughness: 0.1, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }],
  ['podlid_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['pod_', { color: 0x9aa3b4, roughness: 0.35, metalness: 0.7 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

export const N_PATCH = 36;
/** Field centres on the wafer, mm, in the order the scanner steps them (serpentine). */
export const FIELDS = (() => {
  const out = [];
  for (let j = 5; j >= -6; j--) {
    const row = [];
    for (let i = -6; i <= 6; i++) {
      const x = i * FIELD.w, y = j * FIELD.h + FIELD.h / 2;
      if ([[-13, -16.5], [13, -16.5], [-13, 16.5], [13, 16.5]].filter(([a, b]) => (x + a) ** 2 + (y + b) ** 2 < 147 ** 2).length >= 2) row.push([x, y]);
    }
    out.push(...(j % 2 ? row.reverse() : row));
  }
  return out;
})();

export async function buildScene(scene, { maskCanvas, waferCanvas, scanCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const add = (m, to = scene) => { to.add(m); return m; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, ...o });
  const beam = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  // the 6-inch reticle: 152 x 152 x 6.35 mm, one copy per step, sharing the live pattern
  const maskTex = tex(maskCanvas);
  const topMat = new THREE.MeshStandardMaterial({ map: maskTex, roughness: 0.3, metalness: 0.25, emissive: 0xffffff, emissiveMap: maskTex, emissiveIntensity: 0.3 });
  const sideMat = new THREE.MeshPhysicalMaterial({ color: 0x8fb0c8, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.6 });
  const makeReticle = (to) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.635, 15.2), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]), to);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const reticle = makeReticle(G.stage_x);
  reticle.position.y = 7.0 + 0.32;
  const setType = (euv) => { sideMat.color.set(euv ? 0x4a5468 : 0x8fb0c8); sideMat.opacity = euv ? 1 : 0.6; };

  // ---- step 1: mask above the wafer it prints, both to scale (4x reduction) ----
  const print = add(new THREE.Group());
  const MY = 21, WY = -9;
  makeReticle(print).position.y = MY;
  const waferTex = tex(waferCanvas);
  const disc = add(new THREE.Mesh(new THREE.CircleGeometry(15, 120), new THREE.MeshStandardMaterial({ map: waferTex, roughness: 0.35, metalness: 0.3, emissive: 0xffffff, emissiveMap: waferTex, emissiveIntensity: 0.35 })), print);
  disc.rotation.x = -Math.PI / 2; disc.position.y = WY + 0.15; disc.receiveShadow = true;
  add(new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 0.3, 120), std(0x5a6371, { metalness: 0.6 })), print).position.y = WY - 0.05;
  add(new THREE.Mesh(new THREE.CylinderGeometry(16.5, 17, 2, 96), std(0x2b313c, { metalness: 0.7, roughness: 0.35 })), print).position.y = WY - 1.2;
  // the light: a 4:1 pyramid from the patterned area to the field being exposed
  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
  coneGeo.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const coneMat = beam(0x9b6bff, 0.14);
  const cone = add(new THREE.Mesh(coneGeo, coneMat), print); cone.frustumCulled = false;
  const flash = add(new THREE.Mesh(new THREE.PlaneGeometry(FIELD.w / 10, FIELD.h / 10), beam(glow(0x9b6bff, 3), 0.8)), print);
  flash.rotation.x = -Math.PI / 2;
  const defRay = add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 8), beam(glow(0xff4a68, 4), 0.9)), print);
  const defDot = add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshBasicMaterial({ color: glow(0xff4a68, 2.5) })), print);
  const dots = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial({ color: glow(0xff4a68, 2) }), FIELDS.length), print);
  dots.frustumCulled = false;
  const M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const span = (m, a, b) => { const d = new THREE.Vector3().subVectors(b, a); m.scale.y = d.length(); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); };
  /** k: field being exposed, all earlier ones are printed. def: defect position in the field, mm. */
  const setPrint = (k, { prints, def, euv }) => {
    const [fx, fy] = FIELDS[k], p = coneGeo.attributes.position;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
      p.setXYZ(i, a * 5.2, MY - 0.35, b * 6.6);
      p.setXYZ(i + 4, fx / 10 + a * FIELD.w / 20, WY + 0.17, -fy / 10 + b * FIELD.h / 20);
    });
    p.needsUpdate = true;
    const c = euv ? 0x9b6bff : 0x6fc8ff;
    coneMat.color.set(c); flash.material.color.copy(glow(c, 3));
    flash.position.set(fx / 10, WY + 0.2, -fy / 10);
    const top = new THREE.Vector3(def[0] * 0.4, MY + 0.35, -def[1] * 0.4);
    defDot.position.copy(top);
    defRay.visible = prints;
    span(defRay, top.clone().setY(MY - 0.35), new THREE.Vector3((fx + def[0]) / 10, WY + 0.2, -(fy + def[1]) / 10));
    dots.count = prints ? k + 1 : 0;
    for (let i = 0; i < dots.count; i++) dots.setMatrixAt(i, M.makeTranslation((FIELDS[i][0] + def[0]) / 10, WY + 0.2, -(FIELDS[i][1] + def[1]) / 10));
    dots.instanceMatrix.needsUpdate = true;
  };

  // ---- step 2: image, reference and difference as relief maps, one block per pixel ----
  const relief = add(new THREE.Group());
  relief.position.y = -8;
  const CELL = 0.5, TW = N_PATCH * CELL, TX = [-21, 0, 21];
  const blocks = add(new THREE.InstancedMesh(new THREE.BoxGeometry(CELL * 0.96, 1, CELL * 0.96), std(0xffffff, { roughness: 0.45 }), N_PATCH * N_PATCH * 3), relief);
  blocks.castShadow = blocks.receiveShadow = true; blocks.frustumCulled = false;
  for (const x of TX) { const b = add(new THREE.Mesh(new THREE.BoxGeometry(TW + 1, 1.2, TW + 1), std(0x232b3a, { roughness: 0.7 })), relief); b.position.set(x, -0.62, 0); b.receiveShadow = true; }
  const truth = add(new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.1, 8, 48), new THREE.MeshBasicMaterial({ color: glow(0xffffff, 1.6) })), relief);
  truth.rotation.x = Math.PI / 2; truth.position.set(TX[2] + (0.05 * N_PATCH + 0.5) * CELL, 5.6, 0.25);
  const sweep = add(new THREE.Mesh(new THREE.PlaneGeometry(TW + 1, 6), beam(0x5fd3ff, 0.16)), relief);
  sweep.position.y = 3;
  const cLow = new THREE.Color(0x1f2c44), cMask = new THREE.Color(0x7f8fd8), cRef = new THREE.Color(0xc08a4a), cQuiet = new THREE.Color(0x2c4a6a), cHit = new THREE.Color(3.2, 0.5, 0.8), cc = new THREE.Color();
  const setRelief = (panels, cut) => {
    let n = 0;
    panels.forEach((arr, p) => arr.forEach((v, i) => {
      const x = i % N_PATCH, y = Math.floor(i / N_PATCH);
      const hit = p === 2 && v > cut;
      const h = p === 2 ? 0.15 + Math.min(1.6, v) * 5 : 0.3 + Math.max(0, Math.min(1.3, v)) * 2.2;
      M.makeScale(1, h, 1).setPosition(TX[p] + (x - N_PATCH / 2 + 0.5) * CELL, h / 2, (y - N_PATCH / 2 + 0.5) * CELL);
      blocks.setMatrixAt(n, M);
      blocks.setColorAt(n++, p === 2 ? (hit ? cHit : cQuiet) : cc.copy(cLow).lerp(p ? cRef : cMask, Math.max(0, Math.min(1, v))));
    }));
    blocks.instanceMatrix.needsUpdate = blocks.instanceColor.needsUpdate = true;
  };

  // ---- step 3: beams on the tool, and the part of the mask already scanned ----
  const transBeam = add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 2.6, 24, 1, true), beam(glow(0x6fc8ff, 2), 0.35)));
  transBeam.position.set(0, 5.8, 0);
  const reflBeam = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 24, 1, true), beam(glow(0x9b6bff, 2), 0.35)));
  reflBeam.position.set(0, RZ + 0.5, 0);
  const spot = add(new THREE.Mesh(new THREE.CircleGeometry(0.7, 32), beam(glow(0xffffff, 3), 0.7)));
  spot.rotation.x = -Math.PI / 2; spot.position.set(0, 7.68, 0);
  const scanTex = tex(scanCanvas);
  const scan = add(new THREE.Mesh(new THREE.PlaneGeometry(10.4, 13.2), beam(0xffffff, 0.75)), G.stage_x);
  scan.material.map = scanTex; scan.rotation.x = -Math.PI / 2; scan.position.y = 7.66;

  // ---- step 4: open pod with the mask, and the wafers that leave the scanner ----
  const fab = add(new THREE.Group());
  const PODX = -13;
  G.pod.position.set(PODX, -12, 0); G.podlid.position.set(PODX, -12, 0);
  const podMask = makeReticle(fab); podMask.position.set(PODX, -12 + 7.4, 0);
  const TOPY = -12 + 7.72;
  const NP = 40, partMat = new THREE.MeshBasicMaterial({ color: glow(0xff4a68, 2.4) });
  const parts = Array.from({ length: NP }, () => { const m = add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), partMat), fab); m.visible = false; return m; });
  const check = add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 15), beam(glow(0x6dffb0, 3), 0.8)), fab);
  check.rotation.x = -Math.PI / 2; check.position.y = TOPY + 0.05;
  const curtain = add(new THREE.Mesh(new THREE.PlaneGeometry(15, 6), beam(0x6dffb0, 0.25)), fab);
  curtain.rotation.y = Math.PI / 2; curtain.position.y = TOPY + 3;
  const NW = 9, track = [];
  for (const z of [-4.5, 4.5]) { const r = add(new THREE.Mesh(new THREE.BoxGeometry(46, 0.8, 0.8), std(0x6b7385, { metalness: 0.7 })), fab); r.position.set(24, -10.6, z); r.castShadow = true; }
  for (let i = 0; i < NW; i++) {
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.25, 64), std(0x2a5a8a, { roughness: 0.3, metalness: 0.4 })), fab);
    m.castShadow = m.receiveShadow = true; track.push(m);
  }

  const L = {
    mask: label('reticle, 4× the field'), field: label('one field per flash, to scale'), def: label('one defect'),
    img: label('image of the mask'), ref: label('reference'), diff: label('difference: red = over the threshold'), truth: label('the real defect'),
    reticle: label('6-inch reticle (photomask)'), head: label('high-NA imaging optics'), trans: label('transmitted light (optical masks)'), refl: label('reflected light (EUV masks)'),
    pod: label('reticle pod, open'), part: label('particles on the mask'), wafers: label('wafers printed: red carry the repeater'), clock: label(''),
  };
  print.add(L.mask, L.field, L.def);
  L.mask.position.set(7.6, MY, 7.6); L.field.position.set(0, WY - 1, 16.5); L.def.position.set(-7, MY + 1.6, -7);
  relief.add(L.img, L.ref, L.diff, L.truth);
  L.truth.position.copy(truth.position).add(new THREE.Vector3(0, 1.6, 0));
  [L.img, L.ref, L.diff].forEach((l, i) => l.position.set(TX[i], -1.6, TW / 2 + 0.6));
  G.stage_x.add(L.reticle); L.reticle.position.set(-6, 7.4, 8);
  G.head.add(L.head, L.refl); L.head.position.set(4, 7, 0); L.refl.position.set(-11, 15.5, 0);
  add(L.trans); L.trans.position.set(3, 2.4, 5);
  fab.add(L.pod, L.part, L.wafers, L.clock);
  L.pod.position.set(PODX - 4, 9, 0); L.part.position.set(PODX, TOPY, 8); L.wafers.position.set(24, -11, 7); L.clock.position.set(24, -1, 0);

  const show = (i) => {
    print.visible = i === 0; relief.visible = i === 1; fab.visible = i === 3;
    for (const k of ['base', 'stage_y', 'head']) G[k].visible = i === 2;
    spot.visible = i === 2;
    G.pod.visible = G.podlid.visible = i === 3;
    G.console.visible = false;
  };
  return { root, G, mats, maskTex, waferTex, scanTex, reticle, setType, setPrint, setRelief, sweep, TW, transBeam, reflBeam, parts, track, check, curtain, PODX, TOPY, show, L };
}
