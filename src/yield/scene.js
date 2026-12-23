// 3D fab bay: etch tool (the process step), overhead rail with FOUPs, and the inspector. Steps 1 and
// 4 replace the bay with a wafer map and a cost landscape; steps 2 and 3 add live markers to it.
import * as THREE from 'three';
import { loadModel, applyMaterials, label, glow } from '../shared/viewer.js';
import glbUrl from './yield.glb?url';
import { WAFER_MM } from './model.js';

export const RAIL_Y = 34;
export const ETCH_X = -34, INSP_X = 30;
export const ETCH_PORT = { y: 11.1, z: 13.5 }, INSP_PORT = { y: 11.1, z: 10.5 };

export const MATERIALS = [
  ['etch_ch', { color: 0x8d97a8, roughness: 0.35, metalness: 0.7 }],
  ['etch_lid', { color: 0x4a5568, roughness: 0.35, metalness: 0.7 }],
  ['etch_pump', { color: 0x2f3846, roughness: 0.5, metalness: 0.6 }],
  ['etch_gas', { color: 0x5a6678, roughness: 0.5, metalness: 0.4 }],
  ['etch_port', { color: 0x333c4a, roughness: 0.5, metalness: 0.4 }],
  ['etch_window', { color: 0x0a1220, roughness: 0.1, metalness: 0.6, emissive: 0x1a3a5a }],
  ['etch_', { color: 0x76818f, roughness: 0.5, metalness: 0.3 }],
  ['insp_band', { color: 0x5fd3ff, roughness: 0.4, emissive: 0x5fd3ff, emissiveIntensity: 1.6 }],
  ['insp_window', { color: 0x0a1220, roughness: 0.1, metalness: 0.6, emissive: 0x1a4a6a }],
  ['insp_lamp', { color: 0x2a3140, roughness: 0.4, emissive: 0x7cf29a, emissiveIntensity: 2.4 }],
  ['insp_port', { color: 0x333c4a, roughness: 0.5, metalness: 0.4 }],
  ['insp_', { color: 0x8a95a3, roughness: 0.5, metalness: 0.2 }],
  ['bay_led', { color: 0x000000, emissive: 0x3f8fc0, emissiveIntensity: 1.2 }],
  ['bay_', { color: 0x2c3644, roughness: 0.6, metalness: 0.3 }],
  ['rail_', { color: 0x6b7385, roughness: 0.4, metalness: 0.7 }],
  ['foup_', { color: 0x39424f, roughness: 0.4, metalness: 0.4 }],
];

export async function buildScene(scene, { slots }) {
  const { root, groups: G } = await loadModel(glbUrl);
  scene.add(root);
  const mats = applyMaterials(root, MATERIALS);
  // each FOUP gets its own shell material so a lot from the bad tool can turn red
  const foups = [];
  for (let i = 0; i < 6; i++) {
    const g = i ? G.foup_0.clone() : G.foup_0;
    if (i) root.add(g);
    const shell = new THREE.MeshStandardMaterial({ color: 0x8d98a6, roughness: 0.3, metalness: 0.1 });
    g.traverse((o) => { if (o.isMesh && o.name.includes('shell')) { shell.aoMap = foups[0]?.shell.aoMap ?? o.material.aoMap; o.material = shell; } });
    foups.push({ g, shell });
  }
  const chamberMats = mats.get('etch_ch') ?? [];
  const lampMats = mats.get('insp_lamp') ?? [];

  const add = (m, to = scene) => { to.add(m); return m; };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2, ...o });
  const M = new THREE.Matrix4(), V3 = THREE.Vector3;
  const inst = (geo, mat, n, to) => { const m = add(new THREE.InstancedMesh(geo, mat, n), to); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; return m; };
  const done = (m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };

  // ---- step 1: the wafer map, one tile per die, a spark on every killer defect ----
  const map = add(new THREE.Group());
  map.position.set(0, 8, 0); map.rotation.x = 0.35;
  const K = 21 / (WAFER_MM / 2);                       // display units per mm
  const plate = add(new THREE.Mesh(new THREE.CylinderGeometry(21, 21, 0.5, 128), std(0x4a5468, { metalness: 0.7, roughness: 0.3 })), map);
  plate.position.y = -0.26; plate.castShadow = true;
  const tiles = inst(new THREE.BoxGeometry(1, 1, 1), std(0xffffff, { roughness: 0.4 }), 7000, map);
  const sparks = inst(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: glow(0xffc070, 2.6) }), 1500, map);
  sparks.castShadow = false;
  const cGood = new THREE.Color(0x2f6aa8), cDead = new THREE.Color(0xc02c48);
  const setWafer = (dies, size, pts) => {
    const w = size * K, gap = Math.min(0.22, w * 0.12);
    tiles.count = Math.min(7000, dies.length); sparks.count = Math.min(1500, pts.length);
    dies.slice(0, 7000).forEach(([x, y, bad], i) => {
      const h = bad ? 0.12 : 0.5;
      tiles.setMatrixAt(i, M.makeScale(w - gap, h, w - gap).setPosition(x * K, h / 2, -y * K));
      tiles.setColorAt(i, bad ? cDead : cGood);
    });
    pts.slice(0, 1500).forEach(([x, y], i) => sparks.setMatrixAt(i, M.makeTranslation(x * K, 0.45, -y * K)));
    done(tiles); done(sparks);
  };

  // ---- step 2: the control chart as columns in front of the tool ----
  const chart = add(new THREE.Group());
  chart.position.set(ETCH_X, 0, 30);
  const CW = 0.95, CN = 60, CH = 13 / 200;             // column pitch, count, units per defect
  add(new THREE.Mesh(new THREE.BoxGeometry(CN * CW + 2, 0.5, 4), std(0x232b3a, { roughness: 0.7 })), chart).position.y = 0.25;
  const cols = inst(new THREE.BoxGeometry(CW * 0.72, 1, 1.6), std(0xffffff), CN, chart);
  const limit = add(new THREE.Mesh(new THREE.PlaneGeometry(CN * CW + 2, 4), new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })), chart);
  limit.rotation.x = -Math.PI / 2;
  const edge = add(new THREE.LineSegments(new THREE.EdgesGeometry(limit.geometry), new THREE.LineBasicMaterial({ color: glow(0xffb35c, 1.6) })), chart);
  edge.rotation.x = -Math.PI / 2;
  const cOk = new THREE.Color(0x3a86b8), cOut = new THREE.Color(2.4, 0.3, 0.55), cSick = new THREE.Color(0x8a5a78);
  let bars = [];
  const setChart = (series, ucl, start) => {
    bars = series.map((v, i) => ({ h: v * CH, c: v > ucl ? cOut : i >= start ? cSick : cOk }));
    limit.position.y = edge.position.y = 0.5 + ucl * CH;
    L.limit.position.set(-(CN * CW) / 2 - 1, 0.5 + ucl * CH, 2);
    L.start.position.set((start - CN / 2) * CW, -0.6, 2.6);
  };
  /** Reveal the chart wafer by wafer, n of them so far. */
  const growChart = (n) => {
    cols.count = CN;
    bars.forEach((b, i) => {
      const h = Math.max(0.02, b.h * Math.max(0, Math.min(1, n - i)));
      cols.setMatrixAt(i, M.makeScale(1, h, 1).setPosition((i - CN / 2 + 0.5) * CW, 0.5 + h / 2, 0));
      cols.setColorAt(i, b.c);
    });
    done(cols);
  };

  // ---- step 3: every lot at risk, one box each ----
  const lots = add(new THREE.Group());
  lots.position.set(-2, 0, 27);
  const NC = 24, NR = 4, NL = 2, boxes = inst(new THREE.BoxGeometry(2.1, 1.9, 2.1), std(0xb03048, { emissive: 0x4a0a18 }), NC * NR * NL, lots);
  const setLots = (n) => {
    const shown = Math.min(NC * NR * NL, Math.round(n));
    boxes.count = shown;
    for (let i = 0; i < shown; i++) {
      const l = Math.floor(i / (NC * NR)), r = Math.floor((i % (NC * NR)) / NC), c = i % NC;
      boxes.setMatrixAt(i, M.makeTranslation((c - NC / 2 + 0.5) * 2.7, 1 + l * 2.1, r * 2.7));
    }
    done(boxes);
    L.lots.element.textContent = `${Math.round(n).toLocaleString('en-US')} lots on the bad tool before the alarm${n > shown ? ` (${shown} drawn)` : ''}`;
  };

  // ---- step 4: cost of every plan, lots sampled × wafers per lot ----
  const cost = add(new THREE.Group());
  const { nf, nw } = slots, DX = 3.6, DZ = 5;
  add(new THREE.Mesh(new THREE.BoxGeometry(nf * DX + 2, 0.6, nw * DZ + 2), std(0x232b3a, { roughness: 0.7 })), cost).position.y = -0.3;
  const pillars = inst(new THREE.BoxGeometry(DX * 0.8, 1, DZ * 0.8), std(0xffffff), nf * nw, cost);
  const lo = new THREE.Color(0x2a6aa0), mid = new THREE.Color(0x7a6aa8), hi = new THREE.Color(0xc03850), here = new THREE.Color(1.9, 1.0, 0.25), top = new THREE.Color(0.3, 2.0, 0.9), cc = new THREE.Color();
  const at = (i, j, h) => new V3((i - nf / 2 + 0.5) * DX, h, (j - nw / 2 + 0.5) * DZ);
  const setCost = (grid, cur, best) => {              // grid[i][j] = $ per month
    const flat = grid.flat(), l0 = Math.log(Math.min(...flat)), l1 = Math.log(Math.max(...flat));
    const H = (v) => 1.2 + 17 * ((Math.log(v) - l0) / (l1 - l0 || 1));
    grid.forEach((row, i) => row.forEach((v, j) => {
      const h = H(v), t = (h - 1.2) / 17, k = i * nw + j, p = at(i, j, h / 2);
      pillars.setMatrixAt(k, M.makeScale(1, h, 1).setPosition(p.x, p.y, p.z));
      const isBest = i === best[0] && j === best[1], isCur = i === cur[0] && j === cur[1];
      pillars.setColorAt(k, isBest ? top : isCur ? here : t < 0.5 ? cc.copy(lo).lerp(mid, t * 2) : cc.copy(mid).lerp(hi, t * 2 - 1));
    }));
    pillars.count = nf * nw; done(pillars);
    L.best.position.copy(at(...best, H(grid[best[0]][best[1]]) + 1.4));
    L.cur.position.copy(at(...cur, H(grid[cur[0]][cur[1]]) + 1.4));
  };

  const L = {
    etch: label('etch tool (the process step)'), insp: label('patterned-wafer inspector'),
    rail: label('overhead transport, 25 wafers per FOUP'), lots: label(''),
    map: label('one tile = one die · spark = killer defect'),
    limit: label('control limit'), start: label('tool goes bad'),
    best: label('cheapest plan'), cur: label('your plan'), axF: label('more lots sampled →'), axW: label('more wafers per lot, toward you'),
  };
  L.etch.position.set(ETCH_X, 18, -8);
  L.insp.position.set(INSP_X, 23, -2);
  L.rail.position.set(0, RAIL_Y + 3, 14);
  for (const k of ['etch', 'insp', 'rail']) scene.add(L[k]);
  map.add(L.map); L.map.position.set(0, 0, 22.5);
  chart.add(L.limit, L.start);
  lots.add(L.lots); L.lots.position.set(0, 0, NR * 2.7 + 1);
  cost.add(L.best, L.cur, L.axF, L.axW);
  L.axF.position.set(0, -1, (nw * DZ) / 2 + 2.4); L.axW.position.set(-(nf * DX) / 2 - 1, -0.5, 6);

  const show = (i) => {
    map.visible = i === 0; chart.visible = i === 1; lots.visible = i === 2; cost.visible = i === 3;
    const bay = i === 1 || i === 2;
    for (const k of ['etch', 'insp', 'rail', 'bay']) G[k].visible = bay;
    foups.forEach((f) => { f.g.visible = bay; });
  };
  return { root, G, mats, foups, chamberMats, lampMats, setWafer, setChart, growChart, setLots, setCost, map, show, L };
}
