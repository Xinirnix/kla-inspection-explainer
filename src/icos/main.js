import * as THREE from 'three';
import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import {
  buildPart, seatingPlane, triangulation, measure, surfaceDetect, cycle, binning,
  COPLAN_LIMIT_UM, SURFACE_DEFECTS,
} from './model.js';
import { buildScene, X, HOLD_Y, NOZZLE_DX, DEV_T, TRAY_TOP, TAPE_Y, MM, BALL_R } from './scene.js';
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
let part, nominal, seat, tri, refPenalty, cyc, bin, surf, heroFails, heroReason;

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
  if (surf.caught) reasons.push(SURFACE_DEFECTS[state.kind].label.toLowerCase());
  heroFails = reasons.length > 0;
  heroReason = reasons.join(', ');
}

// ---------- viewer ----------
const V = createViewer($('app'), { fov: 30 });
V.camera.near = 0.05;
V.camera.updateProjectionMatrix();
V.controls.minDistance = 1.5;
V.controls.maxDistance = 400;
V.scene.fog.near = 260; V.scene.fog.far = 700;
Object.assign(V.key.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, far: 400 });
V.key.position.set(60, 140, 90);
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 640; screenCanvas.height = 400;   // fixed size before the texture is first uploaded
const S = await buildScene(V.scene, screenCanvas);
window.__dbg = { S, V };

// ---------- story ----------
let mode = 'full';
const steps = [
  {
    short: 'Pick', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Pick finished chips from the tray',
    sub: 'The last check before a chip ships. KLA\'s ICOS™ T3/T7 inspects packaged ICs fully automatically: BGA, CSP, QFN, QFP, LGA and more. A pick head lifts parts out of JEDEC trays and carries them past every camera; KLA\'s fastest handling option moves up to four rows per cycle.',
    prompt: 'Change <b>rows per cycle</b> and watch <b>units per hour</b>: four parts share every move and every 3D sweep.',
    cam: [[24, 92, 170], [2, 0, 0]],
    enter: () => setMode('full'),
  },
  {
    short: '3D balls', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Measure every solder ball in 3D',
    sub: 'From below, a laser line sweeps across the balls and cameras read its shape. KLA lists the checks: coplanarity, ball presence, position, offset, pitch, extra ball, ball damage. Coplanarity: rest the part on its three lowest balls (the seating plane) and find the ball tip that stays furthest away.',
    prompt: 'Make the <b>probe ball</b> short, add <b>warpage</b>, then raise the <b>triangulation angle</b> until the balls hide the substrate.',
    cam: [[X.s3d + 3.4, 6.2, 4.6], [X.s3d, 8.9, 0]],
    enter: () => setMode('sweep'),
  },
  {
    short: '2D + sides', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Look at every face',
    sub: 'SPECTRUM+ images the top and bottom in high-resolution colour; ring lights switch between bright-field (flat colour changes) and dark-field (relief that scatters light). The 5S module checks the four sides through mirrors, and xCrack+ is KLA\'s microcrack detection.',
    prompt: 'Pick a <b>defect</b>, then switch <b>illumination</b>, <b>colour</b> and <b>pixel size</b> until it is caught.',
    cam: [[X.s2d + 3.6, 6.4, 4.8], [X.s2d, 8.7, 0]],
    enter: () => setMode('faces'),
  },
  {
    short: 'Bin', chapter: 'Packaged chips · ICOS T3/T7',
    title: 'Ship it or reject it',
    sub: 'Good parts go into carrier tape (T7) or trays (T3); failures drop into reject bins. KLA uses deep-learning AI to bin defect types, so harmless nuisance (dust, mold texture) is not confused with real defects: fewer good parts thrown away and fewer bad ones shipped.',
    prompt: 'Slide the <b>reject cut</b> and compare <b>rule-based</b> with <b>deep learning</b>: overkill against escapes.',
    cam: [[30, 30, -42], [46, 0, 6]],
    enter: () => setMode('full'),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    document.querySelectorAll('[data-step]').forEach((el) => { el.style.display = el.dataset.step.split(' ').includes(String(i)) ? '' : 'none'; });
    const secs = [...document.querySelectorAll('.readout section')];
    secs.forEach((el) => el.classList.remove('first-visible'));
    secs.find((el) => el.style.display !== 'none')?.classList.add('first-visible');
    const show = [['tray', 'pick', 'console'], ['s3d'], ['s2d', 'side'], ['tape', 'trayOut', 'rej']][i];
    Object.entries(S.L).forEach(([k, l]) => {
      const off = (k === 'tape' && state.output !== 'tape') || (k === 'trayOut' && state.output !== 'tray');
      l.element.style.opacity = show.includes(k) && !off ? 1 : 0;
    });
    changed();
  },
});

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
  // on the underside, between the second and third ball rows from the -z edge
  if (k === 'chip') { d.scale.set(0.12, 0.06, 0.1); d.position.set(0.75, 0.04, -0.3); }
  else if (k === 'scratch' || k === 'crack') { d.scale.set(0.5, 0.003, k === 'crack' ? 0.006 : 0.012); d.position.set(0.1, y, 0.38); d.rotation.y = 0.35; }
  else if (k === 'discolour') { d.scale.set(0.12, 0.003, 0.12); d.position.set(0.1, y, 0.38); d.rotation.y = 0; }
  else { d.scale.set(0.04, 0.02, 0.04); d.position.set(0.1, y - 0.01, 0.38); d.rotation.y = 0; }
  d.material.color.set(k === 'discolour' ? 0x9a6a2a : k === 'foreign' ? 0xd9d2b0 : 0xffb35c);
  ring.position.set(d.position.x, y - 0.006, d.position.z);
  ring.material.color.set(surf.caught ? 0x6dffb0 : 0xff6b8a);
  ring.visible = story.index === 2;
}

function changed() {
  recompute();
  const heat = story.index === 1;
  S.balls.forEach((im, i) => setBalls(im, i === 0 ? part : nominal, heat));
  placeDefectMark();
  S.G.tape.visible = state.output === 'tape';
  S.G.tray_out.visible = state.output === 'tray';
  if (story.index === 3) { S.L.tape.element.style.opacity = state.output === 'tape' ? 1 : 0; S.L.trayOut.element.style.opacity = state.output === 'tray' ? 1 : 0; }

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

  drawBinning($('bins'), { bin, cut: state.cut });
  $('r-ok').textContent = `${(bin.overkill * 100).toFixed(2)} %`;
  $('r-esc').textContent = `${Math.round(bin.escapePpm).toLocaleString('en-US')} ppm`;
  $('r-esc').className = bin.escapePpm > 500 ? 'bad' : 'good';
  $('r-part').textContent = heroFails ? `reject: ${heroReason}` : surf.caught ? 'pass' : `pass (but its ${SURFACE_DEFECTS[state.kind].label.toLowerCase()} was missed)`;
  $('r-part').className = heroFails ? 'bad' : surf.caught ? 'good' : 'bad';
  drawScreen();
}

// console screen: the operator's view
let shipped = 14, rejected = 2;
function drawScreen() {
  const c = screenCanvas;

  const g = c.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText('ICOS · LOT 2612-A', 22, 40);
  const hm = document.createElement('canvas');
  drawHeightMap(hm, { part, seat, w: 300, h: 300 });
  g.drawImage(hm, 14, 70, 300, 300);
  g.font = '500 20px "IBM Plex Mono", monospace';
  const rows = [
    ['UPH', Math.round(cyc.uph).toLocaleString('en-US'), '#e8ebf0'],
    ['COPLANARITY', `${seat.copl.toFixed(0)} µm`, seat.copl <= COPLAN_LIMIT_UM ? '#6dffb0' : '#ff6b8a'],
    ['SHIPPED', String(shipped), '#6dffb0'],
    ['REJECTED', String(rejected), '#ff6b8a'],
    ['LAST PART', heroFails ? 'REJECT' : 'PASS', heroFails ? '#ff6b8a' : '#6dffb0'],
  ];
  rows.forEach(([k, v, colr], i) => {
    g.fillStyle = '#8b94a3'; g.fillText(k, 340, 100 + i * 56);
    g.fillStyle = colr; g.fillText(v, 340, 126 + i * 56);
  });
  S.screenTex.needsUpdate = true;
}

// ---------- handling animation ----------
const NOZ_X = (i) => (i - 1.5) * NOZZLE_DX;
const REST = 0;
const HOLD = HOLD_Y - (22 - 11.2 - 0.25 - DEV_T) + 0.03;   // nozzle offset that puts the ball plane at HOLD_Y
const AT_TRAY = TRAY_TOP - (22 - 11.2 - 0.25 - DEV_T);
const AT_TAPE = TAPE_Y + 0.08 - (22 - 11.2 - 0.25 - DEV_T);
const AT_REJ = 1.4 - (22 - 11.2 - 0.25 - DEV_T);
const SWEEP_HALF = 1.5 * NOZZLE_DX + 1.4;

function setMode(m) { mode = m; clock = 0; }
let clock = 0;
let trayLeft = 54, placed = 0, rejectPile = 2, lastCycle = -1;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = THREE.MathUtils.lerp;

/** Build the timeline for one cycle from the current settings. */
function timeline() {
  const n = +state.rows;
  const segs = [];
  const add = (dur, fn) => segs.push({ dur, fn });
  add(0.45, (t) => ({ x: X.tray, y: lerp(REST, AT_TRAY, ease(t)), carry: t > 0.95 ? n : 0 }));
  add(0.45, (t) => ({ x: X.tray, y: lerp(AT_TRAY, REST, ease(t)), carry: n }));
  add(0.7, (t) => ({ x: lerp(X.tray, X.s3d - SWEEP_HALF, ease(t)), y: lerp(REST, HOLD, ease(t)), carry: n }));
  add(1.5, (t) => ({ x: lerp(X.s3d - SWEEP_HALF, X.s3d + SWEEP_HALF, t), y: HOLD, carry: n, laser: true }));
  add(0.45, (t) => ({ x: lerp(X.s3d + SWEEP_HALF, X.s2d - NOZ_X(0), ease(t)), y: HOLD, carry: n }));
  for (let i = 0; i < n; i++) add(0.28, (t) => ({ x: lerp(X.s2d - NOZ_X(Math.max(0, i - 1)), X.s2d - NOZ_X(i), ease(Math.min(1, t * 2))), y: HOLD, carry: n, f2d: t > 0.5 ? Math.sin((t - 0.5) * 2 * Math.PI) : 0 }));
  if (state.sideon) {
    add(0.4, (t) => ({ x: lerp(X.s2d - NOZ_X(n - 1), X.side - NOZ_X(0), ease(t)), y: HOLD, carry: n }));
    for (let i = 0; i < n; i++) add(0.28, (t) => ({ x: lerp(X.side - NOZ_X(Math.max(0, i - 1)), X.side - NOZ_X(i), ease(Math.min(1, t * 2))), y: HOLD, carry: n, fSide: t > 0.5 ? Math.sin((t - 0.5) * 2 * Math.PI) : 0 }));
  }
  const fromX = state.sideon ? X.side - NOZ_X(n - 1) : X.s2d - NOZ_X(n - 1);
  let carry = n, startX = fromX, startY = HOLD;
  if (heroFails) {
    add(0.6, (t) => ({ x: lerp(startX, X.rej - NOZ_X(0), ease(t)), y: lerp(startY, REST, ease(t)), carry }));
    add(0.5, (t) => ({ x: X.rej - NOZ_X(0), y: lerp(REST, AT_REJ, Math.sin(t * Math.PI)), carry, dropHero: t > 0.5 }));
    startX = X.rej - NOZ_X(0); startY = REST;
  }
  add(0.7, (t) => ({ x: lerp(startX, X.out - NOZ_X(heroFails ? 1 : 0), ease(t)), y: lerp(startY, REST, ease(t)), carry, dropHero: heroFails }));
  for (let i = heroFails ? 1 : 0; i < n; i++) {
    add(0.42, (t) => ({ x: lerp(X.out - NOZ_X(Math.max(0, i - 1)), X.out - NOZ_X(i), ease(Math.min(1, t * 2.5))), y: lerp(REST, AT_TAPE, Math.max(0, Math.sin((t - 0.3) / 0.7 * Math.PI))), carry, dropHero: heroFails, placedUpTo: t > 0.65 ? i + 1 : i }));
  }
  add(0.9, (t) => ({ x: lerp(X.out - NOZ_X(n - 1), X.tray, ease(t)), y: REST, carry: 0 }));
  const total = segs.reduce((a, s) => a + s.dur, 0);
  return { segs, total };
}

function pose(tl, t) {
  let acc = 0;
  for (let k = 0; k < tl.segs.length; k++) {
    const s = tl.segs[k];
    if (t <= acc + s.dur || k === tl.segs.length - 1) return { ...s.fn(Math.min(1, (t - acc) / s.dur)), k };
    acc += s.dur;
  }
  return null;
}

let tl = null;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;

  let p;
  if (mode === 'sweep') {
    const t = (Math.sin(clock * 0.9) + 1) / 2;
    p = { x: lerp(X.s3d - SWEEP_HALF, X.s3d + SWEEP_HALF, t), y: HOLD, carry: 4, laser: true };
  } else if (mode === 'faces') {
    // hero held over the 2D camera; the ring lights fire once a second
    const tt = clock % 1.2;
    const fl = tt < 0.25 ? Math.sin((tt / 0.25) * Math.PI) : 0;
    p = { x: X.s2d - NOZ_X(0), y: HOLD, carry: 4, f2d: fl, fSide: fl * (state.sideon ? 1 : 0) };
  } else {
    if (!tl || clock > tl.total) {
      if (tl) {             // a cycle just finished: book the parts
        const n = +state.rows;
        if (heroFails) { rejected++; shipped += n - 1; rejectPile++; } else shipped += n;
        trayLeft -= n; if (trayLeft < n) trayLeft = 70;
        drawScreen();
      }
      tl = timeline();
      clock = 0;
      lastCycle = -1;
    }
    p = pose(tl, clock);
  }

  S.G.pick.position.x = p.x;
  S.G.nozzles.position.y = p.y;
  const n = +state.rows;
  S.carried.forEach((d, i) => {
    let vis = i < (p.carry ?? 0);
    if (p.dropHero && i === 0) vis = false;
    if (p.placedUpTo !== undefined && i < p.placedUpTo && !(heroFails && i === 0)) vis = false;
    if (mode !== 'full') vis = i < n || i === 0;
    d.visible = vis;
  });
  S.fan.visible = S.line.visible = !!p.laser;
  S.lineGlow.intensity = p.laser ? 3 : 0;
  S.flash2d.intensity = 40 * (p.f2d || 0);
  S.flashSide.intensity = 30 * (p.fSide || 0);
  S.mats.get('station2d_ring').forEach((m) => { m.emissiveIntensity = 0.15 + 3 * (p.f2d || 0); });

  // tray, tape and reject contents
  updateBins(p);

  V.update(dt);
  requestAnimationFrame(frame);
}

function updateBins(p) {
  let k = 0;
  const pickedNow = mode === 'full' && p.carry ? +state.rows : 0;
  const left = Math.max(0, trayLeft - pickedNow);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
    const idx = r * 14 + c;
    if (idx >= left) continue;
    m4.makeTranslation(X.tray + (c - 6.5) * 2.2, TRAY_TOP, (r - 2) * 2.5);
    S.trayParts.setMatrixAt(k++, m4);
  }
  S.trayParts.count = k;
  S.trayParts.instanceMatrix.needsUpdate = true;

  const extra = p.placedUpTo ? p.placedUpTo - (heroFails ? 1 : 0) : 0;
  const total = shipped + extra;
  k = 0;
  if (state.output === 'tape') {
    for (let i = 0; i < 18 && i < total; i++) {
      const z = (i - 0) * 2.4;                      // newest at the place point (z = 0), older toward the reel
      if (z > 30) break;
      m4.makeTranslation(X.out, TAPE_Y, z);
      S.outParts.setMatrixAt(k++, m4);
    }
  } else {
    const inTray = total % 70;
    for (let i = 0; i < inTray && k < 40; i++) {
      const r = i % 5, c = Math.floor(i / 5);
      m4.makeTranslation(X.out + (r - 2) * 2.5, 1.6, (c - 6.5) * 2.2);
      S.outParts.setMatrixAt(k++, m4);
    }
  }
  S.outParts.count = k;
  S.outParts.instanceMatrix.needsUpdate = true;

  const pile = rejectPile + (p.dropHero && mode === 'full' ? 1 : 0);
  k = 0;
  for (let i = 0; i < Math.min(pile, 12); i++) {
    m4.makeTranslation(X.rej + ((i % 3) - 1) * 1.6, 0.6 + Math.floor(i / 3) * 0.13, ((Math.floor(i / 3) % 2) - 0.5) * 1.2);
    S.rejParts.setMatrixAt(k++, m4);
  }
  S.rejParts.count = k;
  S.rejParts.instanceMatrix.needsUpdate = true;
}

story.go(0, true);
requestAnimationFrame(frame);
