import * as THREE from 'three';
import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import {
  buildPart, seatingPlane, triangulation, measure, surfaceDetect, cycle, binning,
  COPLAN_LIMIT_UM, SURFACE_DEFECTS,
} from './model.js';
import {
  buildScene, X, HOLD_Y, NOZZLE_DX, ROW_DZ, COLS, ROWS, CUP_Y, DEV_T, TRAY_TOP, OUT_TOP, TAPE_Y, BIN_FLOOR, MM, BALL_R,
} from './scene.js';
import { onTape, TAPE_LEN } from './tape.js';
import { drawHeightMap, drawProfile, drawCamPatch, drawBinning, drawCycle, gapColor } from './charts.js';

const $ = (id) => document.getElementById(id);
const OFFSET_LIMIT_UM = 75;   // ball position tolerance [assumed]

// ---------- state ----------
const state = {
  rows: '4', output: 'tape',
  pitch: '0.8', warp: 25, defect: 'small', dsize: 60, angle: 35, pix: 15,
  kind: 'scratch', illum: 'df', colour: true, xcrack: false, sideon: true,
  classifier: 'dl', cut: 2.5,
};
let part, nominal, seat, tri, refPenalty, cyc, bin, surf, heroFound, heroBin, heroReason;
// classifier noise of the four parts in the head; the first one is the part with the defect
let draws = [-0.3, 0.4, -0.8, 1.1];
/** Defect score of the part on nozzle i, on the same scale as the binning chart. */
const score = (i) => (i === 0 && heroFound ? bin.dprime : 0) + draws[i];
const rejected = (i) => score(i) > state.cut;

function recompute() {
  const pitchMm = +state.pitch;
  tri = triangulation({ angleDeg: state.angle, pixUm: state.pix, pitchMm });
  part = buildPart({ pitchMm, warpUm: state.warp, defect: state.defect, defectSize: state.dsize });
  refPenalty = measure(part, tri);
  seat = seatingPlane(part.balls);
  nominal = buildPart({ pitchMm, warpUm: state.warp, defect: 'none', defectSize: 0 });
  measure(nominal, tri, 9);
  seatingPlane(nominal.balls);
  cyc = cycle({ rows: +state.rows, pixUm: state.pix, output: state.output, sideOn: state.sideon });
  bin = binning({ cut: state.cut, classifier: state.classifier });
  surf = surfaceDetect({ kind: state.kind, illum: state.illum, colour: state.colour, pixUm: state.pix, sideOn: state.sideon, crackMode: state.xcrack });
  // verdict for the hero part, which carries the probe-ball defect AND the surface defect
  const reasons = [];
  if (seat.copl > COPLAN_LIMIT_UM) reasons.push(`coplanarity ${seat.copl.toFixed(0)} µm`);
  if (state.defect === 'missing') reasons.push('missing ball');
  if (state.defect === 'extra') reasons.push('extra ball');
  if (state.defect === 'offset' && state.dsize > OFFSET_LIMIT_UM) reasons.push(`ball offset ${state.dsize} µm`);
  heroBin = reasons.length ? 0 : state.kind === 'chip' ? 2 : 1;     // bin by defect type [assumed]
  if (surf.caught) reasons.push(SURFACE_DEFECTS[state.kind].label.toLowerCase());
  heroFound = reasons.length > 0;
  heroReason = reasons.join(', ');
}

// ---------- viewer ----------
const V = createViewer($('app'), { fov: 30 });
V.camera.near = 0.05;
V.camera.updateProjectionMatrix();
V.controls.minDistance = 1.5;
V.controls.maxDistance = 400;
V.scene.fog.near = 260; V.scene.fog.far = 700;
Object.assign(V.key.shadow.camera, { left: -80, right: 80, top: 60, bottom: -60, far: 320 });
V.key.position.set(35, 130, 95);
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 1280; screenCanvas.height = 800;   // fixed size before the texture is first uploaded
const S = await buildScene(V.scene, screenCanvas);
window.__dbg = { S, V };

// phones see a narrower, taller cut of the scene: aim at the part of the row that matters
const cam = (desk, phone) => (matchMedia('(max-width: 900px)').matches ? phone : desk);

// ---------- story ----------
let mode = 'full';
const steps = [
  {
    short: 'Pick', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Pick finished chips from the tray',
    sub: 'The last check before a chip ships. KLA\'s ICOS™ T3/T7 inspects packaged ICs fully automatically: BGA, CSP, QFN, QFP, LGA and more. A pick head lifts parts out of JEDEC trays and carries them past every camera; KLA\'s fastest handling option moves up to four rows per cycle.',
    prompt: 'Change <b>rows per cycle</b> and watch <b>units per hour</b>: four parts share every move and every 3D sweep.',
    cam: cam([[-20, 58, 98], [-25, 17, 0]], [[-22, 52, 86], [-26, 10, 0]]),
    enter: () => setMode('full'),
  },
  {
    short: '3D balls', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Measure every solder ball in 3D',
    sub: 'From below, a laser line sweeps across the balls and cameras read its shape. KLA lists the checks: coplanarity, ball presence, position, offset, pitch, extra ball, ball damage. Coplanarity: rest the part on its three lowest balls (the seating plane) and find the ball tip that stays furthest away.',
    prompt: 'Make the <b>probe ball</b> short, add <b>warpage</b>, then raise the <b>triangulation angle</b> until the balls hide the substrate.',
    cam: [[X.s3d + 4.3, 6.2, 7.3], [X.s3d + 0.1, 8.45, 0]],
    enter: () => setMode('sweep'),
  },
  {
    short: '2D + sides', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Look at every face',
    sub: 'SPECTRUM+ images the top and bottom in high-resolution colour; ring lights switch between bright-field (flat colour changes) and dark-field (relief that scatters light). The 5S module checks the four sides, here through mirrors [assumed], and xCrack+ is KLA\'s microcrack detection.',
    prompt: 'Pick a <b>defect</b>, then switch <b>illumination</b>, <b>colour</b> and <b>pixel size</b> until it is caught.',
    cam: [[X.s2d + 3.4, 6.7, 11], [X.s2d + 1.7, 8.2, 0]],
    enter: () => setMode('faces'),
  },
  {
    short: 'Bin', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Ship it or reject it',
    sub: 'Good parts go into carrier tape (T7) or trays (T3); failures drop into reject bins. KLA uses deep-learning AI to bin defect types, so harmless nuisance (dust, mold texture) is not confused with real defects: fewer good parts thrown away and fewer bad ones shipped.',
    prompt: 'Slide the <b>reject cut</b>: the four parts in the head follow it. Red parts are defective, blue ones are good parts thrown away.',
    cam: cam([[26, 42, 74], [37, 10, 0]], [[20, 46, 80], [30, 9, 0]]),
    enter: () => setMode('bin'),
  },
];
let story = null;
story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    syncLabels();
    changed();
  },
});
function syncLabels() {
  const out = state.output === 'tape' ? ['tape', 'seal', 'reel'] : ['trayOut'];
  const show = [['tray', 'pick', 'st3', 'st2', 'stS', 'out'], ['laser', 'cam3'], ['s2d', 'low', 'high', 'side'], [...out, 'rej0', 'rej1', 'rej2', 'rejAll']][story?.index ?? 0];
  Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
}

// ---------- controls ----------
function bindSeg(name, key, after) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[key]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[key] = b.dataset.v; after?.(); sync(); changed(); });
  sync();
}
const DSIZE_DEFAULT = { small: 60, offset: 90 };
['rows', 'output', 'pitch', 'kind', 'illum', 'classifier'].forEach((k) => bindSeg(k, k));
bindSeg('defect', 'defect', () => { state.dsize = DSIZE_DEFAULT[state.defect] ?? state.dsize; $('dsize').value = state.dsize; });
for (const [id, key] of [['warp', 'warp'], ['dsize', 'dsize'], ['angle', 'angle'], ['pix', 'pix'], ['cut', 'cut']]) {
  $(id).value = state[key];
  $(id).addEventListener('input', (e) => { state[key] = +e.target.value; changed(); });
}
for (const id of ['colour', 'xcrack', 'sideon']) $(id).addEventListener('click', () => { state[id] = !state[id]; changed(); });

// ---------- live sync ----------
const col = new THREE.Color();
const m4 = new THREE.Matrix4();

function setBalls(im, p, heat) {
  let n = 0;
  for (const b of p.balls) {
    if (!b.present) continue;
    const hU = (b.h / 1000) * MM;
    const wU = (b.warp / 1000) * MM;
    const r = b.extra ? BALL_R * 0.8 : BALL_R;
    m4.makeScale(r, hU / 2, r).setPosition((b.x + b.dx / 1000) * MM, -hU / 2 - wU, -b.y * MM);
    im.setMatrixAt(n, m4);
    col.set(heat ? gapColor(b.gap ?? 0) : '#cfd5dd');
    im.setColorAt(n, col);
    n++;
  }
  im.count = n;
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
}

function placeDefectMark() {
  const k = state.kind;
  const d = S.defectMark;
  const ring = S.defectRing;
  const y = -0.004;                      // just under the substrate
  // on the ball-free centre of the underside, or at the body edge for a chip-out
  d.rotation.y = 0;
  if (k === 'chip') { d.scale.set(0.16, 0.05, 0.05); d.position.set(0.12, 0.025, 0.74); }
  else if (k === 'scratch' || k === 'crack') { d.scale.set(0.32, 0.003, k === 'crack' ? 0.004 : 0.012); d.position.set(0, y, 0); d.rotation.y = 0.35; }
  else if (k === 'discolour') { d.scale.set(0.16, 0.003, 0.16); d.position.set(0, y, 0); }
  else { d.scale.set(0.05, 0.03, 0.05); d.position.set(0, y - 0.012, 0); }
  d.material.color.set(k === 'discolour' ? 0x9a6a2a : k === 'foreign' ? 0xd9d2b0 : 0xffb35c);
  ring.position.set(d.position.x, y - 0.035, k === 'chip' ? 0.62 : 0);
  ring.material.color.set(surf.caught ? 0x6dffb0 : 0xff6b8a);
  ring.visible = d.visible = story.index === 2;
}

function changed() {
  recompute();
  const heat = story.index === 1;
  S.balls.forEach((im, i) => setBalls(im, i === 0 ? part : nominal, heat));
  placeDefectMark();
  S.G.tape.visible = state.output === 'tape';
  S.G.tray_out.visible = state.output === 'tray';
  syncLabels();
  // the two 3D cameras stand at the triangulation angle
  S.G.cam3d_r.rotation.z = (state.angle * Math.PI) / 180;
  S.G.cam3d_l.rotation.z = -S.G.cam3d_r.rotation.z;

  // HUD
  $('v-rows').textContent = state.rows;
  $('v-warp').textContent = `${state.warp > 0 ? '+' : ''}${state.warp} µm`;
  $('v-dsize').textContent = state.defect === 'small' ? `${state.dsize} µm short` : state.defect === 'offset' ? `${state.dsize} µm off` : '';
  $('dsize').style.visibility = state.defect === 'small' || state.defect === 'offset' ? 'visible' : 'hidden';
  $('v-angle').textContent = `${state.angle}°`;
  $('v-pix').textContent = `${state.pix} µm`;
  $('v-cut').textContent = state.cut.toFixed(2);
  for (const id of ['colour', 'xcrack', 'sideon']) $(id).classList.toggle('on', state[id]);

  $('r-uph').textContent = Math.round(cyc.uph).toLocaleString('en-US');
  $('r-t3d').textContent = `${(cyc.t3d * 1000).toFixed(0)} ms per row of ${state.rows}`;
  $('r-out').textContent = state.output === 'tape' ? 'carrier tape (T7)' : 'JEDEC tray (T3)';
  drawCycle($('cycle'), { cyc });

  const coplOk = seat.copl <= COPLAN_LIMIT_UM;
  $('r-copl').textContent = `${seat.copl.toFixed(1)} µm (limit ${COPLAN_LIMIT_UM})`;
  $('r-copl').className = coplOk ? 'good' : 'bad';
  const ballMsg = { none: 'all present', small: 'all present', missing: 'MISSING ball', extra: 'EXTRA ball', offset: state.dsize > OFFSET_LIMIT_UM ? `offset ${state.dsize} µm > ${OFFSET_LIMIT_UM}` : `offset ${state.dsize} µm ok` }[state.defect];
  $('r-balls').textContent = ballMsg;
  $('r-balls').className = /MISSING|EXTRA|>/.test(ballMsg) ? 'bad' : 'good';
  $('r-sz').textContent = `${(tri.sigmaZ * refPenalty).toFixed(1)} µm${refPenalty > 1 ? ' (no substrate ref)' : ''}`;
  $('r-sz').className = refPenalty > 1 ? 'bad' : '';
  $('r-vis').textContent = `${Math.round(tri.visibleGap * 100)} % of each gap`;
  $('r-vis').className = tri.visibleGap > 0.15 ? 'good' : 'bad';
  drawHeightMap($('hmap'), { part, seat });
  drawProfile($('profile'), { part, tri, pitchMm: +state.pitch });

  drawCamPatch($('patch'), { kind: state.kind, illum: state.illum, colour: state.colour, pixUm: state.pix, res: surf });
  $('r-2d').innerHTML = Object.entries(SURFACE_DEFECTS).map(([k, d]) => {
    const r = surfaceDetect({ kind: k, illum: state.illum, colour: state.colour, pixUm: state.pix, sideOn: state.sideon, crackMode: state.xcrack });
    return `<dt>${d.label}</dt><dd class="${r.caught ? 'good' : 'bad'}">${r.caught ? 'caught' : 'missed'} · ${r.snr.toFixed(1)}</dd>`;
  }).join('');

  drawBinning($('bins'), { bin, cut: state.cut, parts: [...Array(+state.rows).keys()].map((i) => ({ score: score(i), bad: i === 0, reject: rejected(i) })) });
  $('r-ok').textContent = `${(bin.overkill * 100).toFixed(2)} %`;
  $('r-esc').textContent = `${Math.round(bin.escapePpm).toLocaleString('en-US')} ppm`;
  $('r-esc').className = bin.escapePpm > 500 ? 'bad' : 'good';
  const surfName = SURFACE_DEFECTS[state.kind].label.toLowerCase();
  const verdict = !heroFound ? `ships, its ${surfName} was missed` : rejected(0) ? `rejected: ${heroReason}` : `ships, scored under the cut: ${heroReason}`;
  $('r-part').textContent = verdict;
  $('r-part').className = rejected(0) ? 'good' : 'bad';
  drawScreen();
}

// console screen: the operator's view
let shipped = 0, thrown = 0;
function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 24px "IBM Plex Mono", monospace';
  g.fillText('ICOS · LOT RUN', 22, 42);
  const hm = document.createElement('canvas');
  drawHeightMap(hm, { part, seat, w: 300, h: 300, dpr: 2 });
  g.drawImage(hm, 14, 70, 300, 300);
  const rows = [
    ['UPH', Math.round(cyc.uph).toLocaleString('en-US'), '#e8ebf0'],
    ['COPLANARITY', `${seat.copl.toFixed(0)} µm`, seat.copl <= COPLAN_LIMIT_UM ? '#6dffb0' : '#ff6b8a'],
    ['SHIPPED', String(shipped), '#6dffb0'],
    ['REJECTED', String(thrown), '#ff6b8a'],
  ];
  rows.forEach(([k, v, colr], i) => {
    g.font = '500 17px "IBM Plex Mono", monospace'; g.fillStyle = '#8b94a3'; g.fillText(k, 340, 100 + i * 74);
    g.font = '600 32px "IBM Plex Mono", monospace'; g.fillStyle = colr; g.fillText(v, 340, 134 + i * 74);
  });
  S.screenTex.needsUpdate = true;
}

// ---------- handling animation ----------
const NOZ_X = (i) => (i - 1.5) * NOZZLE_DX;
const REACH = CUP_Y - DEV_T;               // height of a held part with the nozzle fully up
const HOLD = HOLD_Y + 0.03 - REACH;        // nozzle offset that puts the ball plane at HOLD_Y
const AT_TRAY = TRAY_TOP - REACH, AT_OUT = OUT_TOP - REACH, AT_TAPE = TAPE_Y - REACH, AT_BIN = 4.2 - REACH;
const SWEEP_HALF = 1.5 * NOZZLE_DX + 1.0;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = THREE.MathUtils.lerp;
const rand = (a) => (Math.random() * 2 - 1) * a;

const P = { x: X.tray, y: [0, 0, 0, 0], laser: false, f2d: 0, fSide: 0 };
const held = [false, false, false, false];
let dt = 0, clock = 0, run = null;
let trayLeft = COLS * ROWS, trayRow = 0;                       // input tray
const outTray = [];                                            // output tray (T3): true = defective part inside
const tapeParts = [];                                          // carrier tape (T7): { s, bad }
let tapePos = 0, tapeTodo = 0;
const bins = [[], [], []], falling = [];
for (let s = NOZZLE_DX; s < TAPE_LEN; s += NOZZLE_DX) tapeParts.push({ s, bad: false });
for (let i = 0; i < 17; i++) outTray.push(false);

const binSpot = (k) => {
  const n = bins[k].length;
  const e = new THREE.Euler(rand(0.12), rand(3), rand(0.12));
  return { p: new THREE.Vector3(X.rej[k] + rand(1.4), BIN_FLOOR + 0.05 + Math.floor(n / 5) * 0.16, rand(2.3)), q: new THREE.Quaternion().setFromEuler(e) };
};
[4, 7, 3].forEach((n, k) => { for (let i = 0; i < n; i++) bins[k].push({ ...binSpot(k), bad: true }); });

function* move(sec, fn) {
  let t = 0;
  do { t += dt / sec; fn(Math.min(1, t)); yield; } while (t < 1);
}
const goTo = (sec, x, y) => { const x0 = P.x, y0 = [...P.y]; return move(sec, (t) => { P.x = lerp(x0, x, ease(t)); P.y.forEach((_, i) => { P.y[i] = lerp(y0[i], y, ease(t)); }); }); };
const step = (sec, x, i, y) => { const x0 = P.x, y0 = P.y[i]; return move(sec, (t) => { P.x = lerp(x0, x, ease(t)); P.y[i] = lerp(y0, y, ease(t)); }); };

function newRow() {
  draws = draws.map(() => { let g = -3; for (let k = 0; k < 6; k++) g += Math.random(); return g * 1.4; });   // roughly normal, σ = 1
  draws[0] *= 0.6;
  changed();
}

/** Rejects first (dropped into the bin of their defect type), then the good parts, one by one. */
function* sortRow(n) {
  const verdict = [...Array(n).keys()].map(rejected), where = heroBin;
  for (let i = 0; i < n; i++) {
    if (!verdict[i]) continue;
    const k = i === 0 && heroFound ? where : 1;                // good parts lost to nuisance count as surface calls
    yield* goTo(0.55, X.rej[k] - NOZ_X(i), 0);
    yield* step(0.3, P.x, i, AT_BIN);
    held[i] = false; thrown++;
    falling.push({ k, bad: i === 0, p: new THREE.Vector3(X.rej[k], AT_BIN + REACH, 0), v: new THREE.Vector3(rand(1.5), 0, rand(3)), e: new THREE.Euler(), w: [rand(5), rand(4), rand(5)] });
    drawScreen();
    yield* step(0.3, P.x, i, 0);
  }
  for (let i = 0; i < n; i++) {
    if (verdict[i]) continue;
    const tape = state.output === 'tape';
    if (!tape && outTray.length >= COLS * ROWS) outTray.length = 0;                // full tray swapped for an empty one
    const x = tape ? X.tape : X.trayOut + (outTray.length % COLS - (COLS - 1) / 2) * NOZZLE_DX;
    yield* step(Math.abs(P.x + NOZ_X(i) - x) > 4 ? 0.7 : 0.3, x - NOZ_X(i), i, 0);
    yield* step(0.22, P.x, i, tape ? AT_TAPE : AT_OUT);
    held[i] = false; shipped++;
    if (tape) { tapeParts.push({ s: 0, bad: i === 0 }); }
    else outTray.push(i === 0);
    drawScreen();
    yield* step(0.18, P.x, i, 0);
    if (tape) tapeTodo += NOZZLE_DX;
  }
}

function* fullCycle() {
  for (;;) {
    const n = +state.rows;
    if (trayLeft % COLS < n && trayLeft % COLS) trayLeft -= trayLeft % COLS;       // not enough left in this row
    if (trayLeft < n) trayLeft = COLS * ROWS;                                      // next tray from the stack
    const c = (COLS - (trayLeft % COLS)) % COLS;
    trayRow = ROWS - Math.ceil(trayLeft / COLS);
    newRow();
    yield* goTo(P.x > 5 ? 1.0 : 0.5, X.tray + (c - (COLS - 1) / 2) * NOZZLE_DX - NOZ_X(0), 0);
    yield* goTo(0.4, P.x, AT_TRAY);
    for (let i = 0; i < n; i++) held[i] = true;
    trayLeft -= n;
    yield* goTo(0.4, P.x, 0);
    yield* goTo(0.7, X.s3d - SWEEP_HALF, HOLD);
    P.laser = true;
    const x0 = P.x;
    yield* move(1.6, (t) => { P.x = x0 + 2 * SWEEP_HALF * t; });
    P.laser = false;
    const shots = [];
    for (let i = 0; i < n; i++) { shots.push([X.s2d - NOZ_X(i), 'f2d']); if (state.sideon) shots.push([X.side - NOZ_X(i), 'fSide']); }
    // the row passes both stations in one direction, stopping where a part is over a camera
    const stops = [...new Set(shots.map((s) => s[0].toFixed(2)))].sort((a, b) => a - b);
    for (const xs of stops) {
      yield* goTo(P.x < -8 ? 0.45 : 0.18, +xs, HOLD);
      const on = shots.filter((s) => s[0].toFixed(2) === xs).map((s) => s[1]);
      yield* move(0.16, (t) => { for (const k of on) P[k] = Math.sin(t * Math.PI); });
      P.f2d = P.fSide = 0;
    }
    yield* sortRow(n);
  }
}

/** Step 4: only the sorting end of the cycle, so the cut can be judged part after part. */
function* binCycle() {
  for (;;) {
    const n = +state.rows;
    P.x = X.side - NOZ_X(0); P.y.fill(0);
    for (let i = 0; i < 4; i++) held[i] = i < n;
    newRow();
    yield* move(0.35, () => {});
    yield* sortRow(n);
    yield* goTo(0.7, X.side - NOZ_X(0), 0);
  }
}

function setMode(m) {
  mode = m; clock = 0;
  Object.assign(P, { laser: false, f2d: 0, fSide: 0 });
  P.y.fill(0);
  held.fill(false);
  run = m === 'full' ? fullCycle() : m === 'bin' ? binCycle() : null;
  if (m === 'full') P.x = X.tray;
}

function frame(now) {
  dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;

  if (mode === 'sweep') {
    const t = (1 - Math.cos(clock * 0.45)) / 2;
    P.x = lerp(X.s3d + SWEEP_HALF, X.s3d - SWEEP_HALF, t); P.y.fill(HOLD); P.laser = true;
    held.fill(true);
  } else if (mode === 'faces') {
    // the first part is held over the 2D camera while the third one sits between the side mirrors
    const tt = clock % 1.6;
    P.x = X.s2d - NOZ_X(0); P.y.fill(HOLD);
    P.f2d = tt < 0.5 ? Math.sin((tt / 0.5) * Math.PI) : 0;
    P.fSide = state.sideon && tt > 0.8 && tt < 1.3 ? Math.sin(((tt - 0.8) / 0.5) * Math.PI) : 0;
    held.fill(true);
  } else run?.next();

  S.G.pick.position.x = P.x;
  S.noz.forEach((g, i) => { g.position.y = P.y[i]; });
  S.carried.forEach((d, i) => { d.visible = held[i]; });

  S.fan.visible = S.line.visible = P.laser;
  S.lineGlow.intensity = P.laser ? 2 : 0;
  S.views.forEach((v) => { v.visible = P.laser; });
  if (P.laser) laserLine();

  // ring lights: dark-field uses the wide low ring, bright-field the one next to the lens
  const faces = mode === 'faces';
  const base = faces ? 0.3 : 0, on = base + (1 - base) * P.f2d;
  const lo = state.illum !== 'bf' ? 1 : 0, hi = state.illum !== 'df' ? 1 : 0;
  S.ringMat.low.emissiveIntensity = 0.12 + 5 * on * lo; S.ringMat.high.emissiveIntensity = 0.12 + 5 * on * hi;
  S.coneLow.material.opacity = 0.3 * on * lo; S.coneHigh.material.opacity = 0.35 * on * hi;
  S.flash2d.intensity = 22 * P.f2d + (faces ? 3 : 0);
  S.sideRays.visible = state.sideon && (faces || P.fSide > 0);
  S.sideRays.children.forEach((a) => a.children.forEach((q) => { q.material.opacity = (faces ? 0.2 : 0) + 0.3 * P.fSide; }));
  S.flashSide.intensity = 16 * P.fSide;
  S.underL.intensity = mode === 'sweep' || faces ? 90 : 0;
  const lx = faces ? X.s2d + 2 : X.s3d;
  S.underL.position.x = lx + 5; S.underL.target.position.x = lx;

  updateParts();
  V.update(dt);
  requestAnimationFrame(frame);
}

/** The laser line where it lands now: bent over every ball it crosses on the part above it. */
function laserLine() {
  const i = [0, 1, 2, 3].find((k) => held[k] && Math.abs(X.s3d - P.x - NOZ_X(k)) < 0.75);
  S.line.visible = i !== undefined;
  if (i === undefined) return;
  const lx = X.s3d - P.x - NOZ_X(i);
  const hit = (i === 0 ? part : nominal).balls.filter((b) => b.present && Math.abs((b.x + b.dx / 1000) * MM - lx) < BALL_R)
    .map((b) => ({ z: -b.y * MM, dx2: ((b.x + b.dx / 1000) * MM - lx) ** 2, h: (b.h / 1000) * MM, w: (b.warp / 1000) * MM }));
  S.setLine((z) => {
    if (Math.abs(z) > 0.75) return -0.04;
    for (const b of hit) {
      const q = 1 - (b.dx2 + (z - b.z) ** 2) / BALL_R ** 2;
      if (q > 0) return b.w + (b.h / 2) * (1 + Math.sqrt(q));
    }
    return 0;
  });
}

const GOOD = new THREE.Color(1, 1, 1), BAD = new THREE.Color(14, 1.6, 2.6), LOST = new THREE.Color(2, 9, 14);
const v1 = new THREE.Vector3(1, 1, 1), qq = new THREE.Quaternion();
function put(im, k, colour) { im.setMatrixAt(k, m4); im.setColorAt(k, colour); }
function done(im, k) { im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }

function updateParts() {
  const soft = 1 - Math.exp(-dt * 9);
  // the trays index front to back, so the active row lies under the pick line
  S.G.tray_in.position.z += (-(trayRow - (ROWS - 1) / 2) * ROW_DZ - S.G.tray_in.position.z) * soft;
  let k = 0;
  for (let i = COLS * ROWS - trayLeft; i < COLS * ROWS; i++) {
    m4.makeTranslation(X.tray + (i % COLS - (COLS - 1) / 2) * NOZZLE_DX, TRAY_TOP, S.G.tray_in.position.z + (Math.floor(i / COLS) - (ROWS - 1) / 2) * ROW_DZ);
    put(S.trayParts, k++, GOOD);
  }
  done(S.trayParts, k);

  // tape: every placed part moves the tape on by one pocket
  const adv = Math.min(tapeTodo, dt * 9);
  tapeTodo -= adv; tapePos += adv;
  S.G.reel.rotation.z += adv / 9; S.G.cover_reel.rotation.z -= adv / 2.7;
  tapeParts.forEach((p) => { p.s += adv; });
  while (tapeParts.length && tapeParts[0].s > TAPE_LEN) tapeParts.shift();
  S.tape.index(tapePos);

  k = 0;
  if (state.output === 'tape') {
    for (const p of tapeParts) { onTape(m4, p.s, 0.03); put(S.outParts, k++, p.bad ? BAD : GOOD); if (k >= 60) break; }
  } else {
    const row = Math.min(ROWS - 1, Math.floor(outTray.length / COLS));
    S.G.tray_out.position.z += (-(row - (ROWS - 1) / 2) * ROW_DZ - S.G.tray_out.position.z) * soft;
    outTray.forEach((bad, i) => {
      m4.makeTranslation(X.trayOut + (i % COLS - (COLS - 1) / 2) * NOZZLE_DX, OUT_TOP, S.G.tray_out.position.z + (Math.floor(i / COLS) - (ROWS - 1) / 2) * ROW_DZ);
      put(S.outParts, k++, bad ? BAD : GOOD);
    });
  }
  done(S.outParts, k);

  // rejects fall freely (100 units = 1 m, slowed four times to be seen), tumble and settle on the pile
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i];
    f.v.y -= (981 / 16) * dt;
    f.p.addScaledVector(f.v, dt);
    f.e.x += f.w[0] * dt; f.e.y += f.w[1] * dt; f.e.z += f.w[2] * dt;
    if (f.p.y > BIN_FLOOR + 0.1 + Math.floor(bins[f.k].length / 5) * 0.16) continue;
    if (bins[f.k].length >= 24) bins[f.k].length = 0;                                // bin emptied by the operator
    const spot = binSpot(f.k);
    spot.p.x = f.p.x; spot.p.z = f.p.z;
    bins[f.k].push({ ...spot, bad: f.bad });
    falling.splice(i, 1);
  }
  k = 0;
  for (const b of bins) for (const it of b) { m4.compose(it.p, it.q, v1); put(S.rejParts, k++, it.bad ? BAD : LOST); }
  for (const f of falling) { m4.compose(f.p, qq.setFromEuler(f.e), v1); put(S.rejParts, k++, f.bad ? BAD : LOST); }
  done(S.rejParts, k);
}

story.go(0, true);
requestAnimationFrame(frame);
