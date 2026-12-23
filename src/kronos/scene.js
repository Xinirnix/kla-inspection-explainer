// 3D scene for the wafer-level-packaging inspector. The wafer is generated here because its
// warped shape is part of the live model.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './kronos.glb?url';

export const WZ = 6;
export const R = 15;
export const EXAG = 40;           // vertical exaggeration of the bow in 3D
export const UM = 1 / 10000;      // 1 unit = 10 mm

export const MATERIALS = [
  ['base_granite', { color: 0x2a313c, roughness: 0.6, metalness: 0.1 }],
  ['base_iso', { color: 0x39434f, roughness: 0.5, metalness: 0.5 }],
  ['base_rail', { color: 0xa7b0bd, roughness: 0.25, metalness: 0.95 }],
  ['base_motor', { color: 0x1a1f28, roughness: 0.4, metalness: 0.6 }],
  ['base_bolts', { color: 0xa7b0bd, roughness: 0.25, metalness: 0.9 }],
  ['base_zrail', { color: 0x67727f, roughness: 0.3, metalness: 0.85 }],
  ['base_panel', { color: 0x59657a, roughness: 0.45, metalness: 0.3 }],
  ['base_', { color: 0x39434f, roughness: 0.5, metalness: 0.35 }],
  ['stage_x_chuck', { color: 0x2b313c, roughness: 0.3, metalness: 0.75 }],
  ['stage_x', { color: 0x67727f, roughness: 0.38, metalness: 0.75 }],
  ['stage_y_rail', { color: 0xa7b0bd, roughness: 0.25, metalness: 0.95 }],
  ['stage_bolts', { color: 0xa7b0bd, roughness: 0.25, metalness: 0.9 }],
  ['stage_', { color: 0x4a5462, roughness: 0.42, metalness: 0.7 }],
  ['frame_ring', { color: 0xb9c1cc, roughness: 0.28, metalness: 0.95 }],
  ['frame_tape', { color: 0x4a5f8c, roughness: 0.6, metalness: 0.0, transparent: true, opacity: 0.55 }],
  ['head_objective_glass', { color: 0x0b1a26, roughness: 0.04, metalness: 0.6, emissive: 0x2fa8d8, emissiveIntensity: 0.8 }],
  ['head_objective_ring', { color: 0x5fd3ff, emissive: 0x5fd3ff, emissiveIntensity: 0.9, roughness: 0.4 }],
  ['head_objective', { color: 0x9aa5b3, roughness: 0.22, metalness: 0.9 }],
  ['head_spare', { color: 0x8892a0, roughness: 0.25, metalness: 0.9 }],
  ['head_turret', { color: 0x20262f, roughness: 0.3, metalness: 0.7 }],
  ['head_tube', { color: 0x20262f, roughness: 0.3, metalness: 0.65 }],
  ['head_afarm', { color: 0x4a5462, roughness: 0.4, metalness: 0.7 }],
  ['head_af', { color: 0xc98a3a, roughness: 0.35, metalness: 0.5, emissive: 0x241300 }],
  ['head_camera_plug', { color: 0x14181f, roughness: 0.4, metalness: 0.5 }],
  ['head_camera', { color: 0x7d8896, roughness: 0.35, metalness: 0.65 }],
  ['head_lamp', { color: 0x4a5462, roughness: 0.32, metalness: 0.8 }],
  ['head_', { color: 0x67727f, roughness: 0.38, metalness: 0.6 }],
  ['console_screen', { color: 0x000000, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 }],
  ['console_', { color: 0x1a1f28, roughness: 0.4, metalness: 0.5 }],
];

/** Polar-grid disc so the bow can bend it. */
function waferGeometry(rings = 36, segs = 120) {
  const pos = [], uv = [], idx = [];
  pos.push(0, 0, 0); uv.push(0.5, 0.5);
  for (let i = 1; i <= rings; i++) for (let j = 0; j < segs; j++) {
    const r = (i / rings) * R, a = (j / segs) * Math.PI * 2;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    pos.push(x, 0, z); uv.push(x / (2 * R) + 0.5, 0.5 - z / (2 * R));
  }
  const id = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * segs + (j % segs));
  for (let j = 0; j < segs; j++) idx.push(0, id(1, j + 1), id(1, j));
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
    idx.push(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i + 1, j));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export async function buildScene(scene, { screenCanvas, waferCanvas }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const screenTex = tex(screenCanvas);
  screenTex.flipY = false;
  for (const m of mats.get('console_screen')) m.emissiveMap = screenTex;

  const waferTex = tex(waferCanvas);
  const wafer = new THREE.Mesh(waferGeometry(), new THREE.MeshPhysicalMaterial({ map: waferTex, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide, iridescence: 0.25, iridescenceThicknessRange: [300, 500] }));
  wafer.castShadow = wafer.receiveShadow = true;
  wafer.position.y = WZ - 0.05;
  G.stage_x.add(wafer);

  const bow = (bowUm, stepUm = 0) => {
    const p = wafer.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r2 = (x * x + z * z) / (R * R);
      // diced: each die sits a little higher or lower on the tape [assumed pattern]
      const die = stepUm ? (((Math.floor(x / 1.0) * 7 + Math.floor(z / 1.0) * 13) % 5) - 2) / 2 * stepUm : 0;
      p.setY(i, (bowUm * r2 + die) * UM * EXAG);
    }
    p.needsUpdate = true;
    wafer.geometry.computeVertexNormals();
  };

  const add = (m) => { scene.add(m); return m; };
  const beam = (color, opacity) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  /** Open cone of light hanging down from y = 0: r0 at the top, r1 at depth 1 (scale.y sets the length). */
  const cone = (r0, r1, color, opacity) => {
    const g = new THREE.CylinderGeometry(r0, r1, 1, 48, 10, true).translate(0, -0.5, 0);
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const t = -p.getY(i); c.fill(0.3 + 0.7 * t ** 2, i * 3, i * 3 + 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return new THREE.Mesh(g, beam(color, opacity));
  };
  // objective light, and the autofocus beam that meets it on the wafer; both hang on the head
  const light = cone(0.5, 0.07, 0x9fe6ff, 0.55);
  light.position.y = 1.38;
  const afBeam = cone(0.16, 0.05, 0xffb35c, 0.7);
  afBeam.position.set(3.3, 3.65, 0.2); afBeam.rotation.z = -Math.atan2(3.3, 3.65);
  afBeam.scale.y = Math.hypot(3.3, 3.65);
  G.head.add(light, afBeam);
  const spot = add(new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow(0x9fe6ff, 3), transparent: true })));
  const work = add(new THREE.PointLight(0xe6f0ff, 420, 120, 1.7));
  work.position.set(-14, 34, 24);

  // ---- step 3: the spot under the lens, magnified. Lines, spaces and defect are at one common scale. ----
  const zoom = new THREE.Group();
  scene.add(zoom);
  const TW = 8, TD = 5.2, TY = WZ + 1.9;              // tile size and height
  const slab = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.3, TD), new THREE.MeshStandardMaterial({ color: 0x1b2942, roughness: 0.55, metalness: 0.1 }));
  slab.position.y = TY - 0.15; slab.receiveShadow = slab.castShadow = true;
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: glow(0x5fd3ff, 1.6) }));
  rim.position.copy(slab.position);
  const cues = new THREE.BufferGeometry();
  cues.setAttribute('position', new THREE.Float32BufferAttribute([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => [x * TW / 2, TY - 0.3, z * TD / 2, x * 0.12, WZ, z * 0.12]), 3));
  zoom.add(slab, rim, new THREE.LineSegments(cues, new THREE.LineBasicMaterial({ color: 0x5fd3ff, transparent: true, opacity: 0.35 })));
  const copper = new THREE.MeshStandardMaterial({ color: 0xd98a4a, roughness: 0.3, metalness: 0.85 });
  const bar = new THREE.BoxGeometry(1, 0.34, 1);
  const bars = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(bar, copper); m.castShadow = m.receiveShadow = true; m.position.y = TY + 0.17; zoom.add(m); return m; });
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 24), copper);
  blob.castShadow = true;
  const residueMat = new THREE.MeshPhysicalMaterial({ color: 0x9fc0e8, roughness: 0.15, transparent: true, opacity: 0.6 });
  const mark = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6dffb0 }));
  zoom.add(blob, mark);
  /** Lay out copper lines (width = space = ls µm) with the defect in the middle; returns units per µm. */
  const showRdl = ({ ls, size, type, caught }) => {
    const s = TW / Math.max(8, ls * 6);
    const w = ls * s;
    bars.forEach((m) => { m.visible = false; });
    let k = 0;
    const line = (x0, x1, z0, z1) => {
      const a = Math.max(-TW / 2, x0), b = Math.min(TW / 2, x1);
      if (b - a < 0.01 || z1 - z0 < 0.01 || k >= bars.length) return;
      const m = bars[k++]; m.visible = true;
      m.scale.set(b - a, 1, z1 - z0); m.position.x = (a + b) / 2; m.position.z = (z0 + z1) / 2;
    };
    const d = Math.max(0.05, Math.min(TD * 0.95, size * s));
    for (let j = -5; j <= 5; j++) {
      const x0 = -1.5 * w + 2 * w * j;                          // line j = 0 lies left of the middle space
      if (type === 'open' && j === 0 && d >= w * 0.8) { line(x0, x0 + w, -TD / 2, -d / 2); line(x0, x0 + w, d / 2, TD / 2); }
      else if (type === 'open' && j === 0) { line(x0, x0 + w - d, -TD / 2, TD / 2); line(x0 + w - d, x0 + w, -TD / 2, -d / 2); line(x0 + w - d, x0 + w, d / 2, TD / 2); }
      else line(x0, x0 + w, -TD / 2, TD / 2);
    }
    blob.visible = type !== 'open';
    blob.material = type === 'residue' ? residueMat : copper;
    const h = Math.min(0.55, 0.12 + d * 0.5);
    blob.scale.set(d, h, d);
    const x = type === 'open' ? -0.5 * w - d / 2 : type === 'short' ? -0.5 * w + d / 2 : 0;
    blob.position.set(x, TY + h * 0.3, 0);
    const r = Math.max(0.34, d * 0.75);
    mark.scale.set(r, 1, r); mark.position.set(x, TY + 0.42, 0);
    mark.material.color.copy(caught ? glow(0x6dffb0, 2) : glow(0xff5a80, 2.5));
    zoom.position.x = -x;                                      // the lens stands over the defect
    return s;
  };

  const L = {
    head: label('high-resolution optics'), af: label('autofocus sensor'), wafer: label('packaging wafer: RDL, pillars, bumps'),
    frame: label('tape frame (diced wafer)'), stage: label('XY stage'), obj: label('objective'), zoom: label(''), cu: label('copper line'), defect: label('defect'),
  };
  const put = (l, x, y, z, parent = scene) => { l.position.set(x, y, z); parent.add(l); };
  put(L.stage, 18, 4, 18, G.stage_x);
  put(L.head, 0, 21.5, 0, G.head); put(L.af, 5.4, 7.6, 0.2, G.head); put(L.obj, -1.6, 2.6, 0, G.head);
  put(L.frame, -19, 1, 6, G.frame); put(L.wafer, -8, WZ + 1.2, 12, G.stage_x);
  put(L.zoom, 0, TY - 1.1, TD / 2, zoom); put(L.cu, -3, TY + 0.5, 1.9, zoom); put(L.defect, 0, 0.6, 0, mark);
  return { root, G, mats, screenTex, waferTex, wafer, bow, light, afBeam, spot, zoom, showRdl, TILE_Y: TY, L };
}
