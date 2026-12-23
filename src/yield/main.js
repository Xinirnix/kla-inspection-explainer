import '../shared/story.css';
import './style.css';
import * as THREE from 'three';
import { createViewer, createStory } from '../shared/viewer.js';
import { yieldModel, defectMap, controlLimit, chartSeries, sampling, monthlyCost, bestSampling, BASE_MEAN } from './model.js';
import { buildScene, RAIL_Y, ETCH_X, INSP_X, ETCH_PORT, INSP_PORT } from './scene.js';
import { drawWafer, drawControl, drawLots, drawCost } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = { d0: 0.1, area: 100, cluster: 'on', k: 3, shift: 1.6, f: 0.25, w: 3, exc: 0.1, wafer: 5000 };
let ym, cl, sm, co, best;

const V = createViewer($('app'), { fov: 30, floor: false });
V.controls.minDistance = 10;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas'); screenCanvas.width = 640; screenCanvas.height = 400;
const S = await buildScene(V.scene, { screenCanvas });
window.__dbg = { S, V };

const CH = 'Yield and sampling';
const steps = [
  {
    short: 'Yield', chapter: CH,
    title: 'One killer defect, one dead die',
    sub: 'A die works only if no killer defect lands on it. With D defects per cm² and a die of A cm², the Poisson yield is exp(−D·A). Real defects cluster, so more of them share a die that was dead anyway, and yield comes out higher than Poisson predicts. That is the negative-binomial model engineers use: Y = (1 + D·A/α)^−α.',
    prompt: 'Make the <b>die</b> bigger and watch the yield fall. Then switch <b>clustering</b> off.',
    cam: [[0, 70, 130], [0, 14, 0]],
  },
  {
    short: 'Excursion', chapter: CH,
    title: 'A tool goes bad. When does anyone notice?',
    sub: 'The inspector counts defects on each wafer it scans. Healthy wafers already scatter around a mean, so the fab sets a control limit. A low limit catches a bad tool sooner but raises false alarms, which put good lots on hold. KLA describes this as the job of its inspection tools in production: tool, process and line monitoring, to detect, resolve and monitor critical yield excursions.',
    prompt: 'Make the <b>excursion</b> smaller, then move the <b>control limit</b>. Count the wafers before the first red point.',
    cam: [[-90, 70, 130], [-10, 12, 0]],
  },
  {
    short: 'Sampling', chapter: CH,
    title: 'Every lot the bad tool touches is at risk',
    sub: 'Inspecting every wafer would need many more inspectors, so fabs sample: some lots, a few wafers each. Until a sampled wafer trips the limit and the review confirms it, the bad tool keeps processing lots.',
    prompt: 'Lower the <b>share of lots sampled</b> and watch the red run grow. Then scan more <b>wafers per lot</b>.',
    cam: [[80, 74, 140], [10, 14, 0]],
  },
  {
    short: 'Cost', chapter: CH,
    title: 'Sampling is a bet on how often things break',
    sub: 'More inspection costs scan time and false alarms every day. Less inspection costs a pile of scrapped wafers when an excursion does happen. The best plan depends on how often this step goes bad and on what a wafer is worth by then.',
    prompt: 'Raise the <b>excursions per month</b> or the <b>wafer value</b> and watch the cheapest point (green ring) move.',
    cam: [[10, 90, 150], [4, 14, 0]],
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['etch', 'insp', 'rail'], ['etch', 'insp'], ['rail', 'insp'], ['console', 'etch', 'insp']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    step = i;
    changed();
  },
});
let step = 0;

function bindSeg(name) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(state[name])));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; sync(); changed(); });
  sync();
}
['cluster', 'w'].forEach(bindSeg);
const F_IDX = [0.04, 0.05, 0.08, 0.1, 0.125, 0.167, 0.25, 0.333, 0.5, 1];
for (const id of ['d0', 'area', 'k', 'shift', 'exc', 'wafer']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
$('f').value = F_IDX.indexOf(state.f);
$('f').addEventListener('input', (e) => { state.f = F_IDX[+e.target.value]; changed(); });

const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${Math.round(v / 1e3)}k`);
const pct = (x) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)} %`;
const hrs = (h) => (h >= 48 ? `${(h / 24).toFixed(1)} days` : `${h.toFixed(1)} h`);
const set = (id, txt, cls) => { const e = $(id); e.textContent = txt; if (cls !== undefined) e.className = cls; };

function changed() {
  const alpha = state.cluster === 'on' ? 2 : Infinity;
  ym = yieldModel({ d0: state.d0, areaMm2: state.area, alpha });
  const pts = defectMap({ d0: state.d0, alpha });
  const counted = drawWafer($('wmap'), { areaMm2: state.area, pts });
  set('v-d0', `${state.d0.toFixed(2)} per cm²`);
  set('v-area', `${state.area} mm² (${Math.sqrt(state.area).toFixed(1)} mm square)`);
  set('r-dpw', ym.dpw.toLocaleString('en-US'));
  set('r-y', pct(ym.Y), ym.Y < 0.6 ? 'bad' : 'good');
  set('r-wy', `${counted.total - counted.dead} of ${counted.total} good`);
  set('r-def', String(pts.length));

  cl = controlLimit({ k: state.k, shift: state.shift });
  const series = chartSeries({ shift: state.shift });
  const after = drawControl($('ctl'), { series, ucl: cl.ucl, mean: BASE_MEAN, start: 36 });
  set('v-k', `mean + ${state.k.toFixed(1)} σ`);
  set('v-shift', `× ${state.shift.toFixed(2)} defects`);
  set('r-fa', `1/${Math.round(cl.arl0).toLocaleString('en-US')}`, cl.arl0 < 100 ? 'bad' : 'good');
  set('r-arl', cl.arl1 > 999 ? 'practically never' : cl.arl1.toFixed(1), cl.arl1 > 10 ? 'bad' : 'good');
  set('r-this', after ? `wafer ${after}` : 'missed', after ? '' : 'bad');

  sm = sampling({ f: state.f, w: state.w, k: state.k, shift: state.shift });
  drawLots($('lots'), { f: state.f, perLot: state.w, s: sm });
  set('v-f', `${pct(state.f)} (1 lot in ${Math.round(1 / state.f)})`);
  set('r-time', hrs(sm.hours), sm.hours > 24 ? 'bad' : 'good');
  set('r-risk', Math.round(sm.wafersAtRisk).toLocaleString('en-US'), sm.wafersAtRisk > 600 ? 'bad' : '');
  set('r-load', `${sm.toolHoursPerDay.toFixed(1)} h/day`);
  set('r-false', sm.falseAlarmsPerWeek.toFixed(2));

  const o = { w: state.w, k: state.k, shift: state.shift, excPerMonth: state.exc, waferUsd: state.wafer };
  co = monthlyCost({ ...o, f: state.f });
  best = bestSampling(o);
  drawCost($('cost'), { o, f: state.f, best: bestSampling(o, [state.w]) });
  set('v-exc', `${state.exc.toFixed(2)} per month`);
  set('v-wafer', `$${state.wafer.toLocaleString('en-US')}`);
  set('r-insp', usd(co.inspect + co.alarms));
  set('r-loss', usd(co.loss));
  set('r-total', usd(co.total));
  set('r-best', `${pct(best.f)} × ${best.w} wfr`);

  drawScreen();
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 24px "IBM Plex Mono", monospace';
  g.fillText('LINE MONITOR · ETCH STEP', 24, 44);
  const m = document.createElement('canvas');
  drawControl(m, { series: chartSeries({ shift: state.shift }), ucl: cl.ucl, mean: BASE_MEAN, start: 36, w: 360, h: 220 });
  g.drawImage(m, 16, 80, 360, 220);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['SAMPLED', pct(state.f)], ['WFR/LOT', String(state.w)], ['ALARM IN', hrs(sm.hours)], ['AT RISK', `${Math.round(sm.wafersAtRisk)} wfr`]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 400, 100 + i * 66); g.fillStyle = '#e8ebf0'; g.fillText(v, 400, 126 + i * 66); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: lots ride the rail, stop at the etch tool, sampled ones drop into the inspector ----------
const C = 24, red = new THREE.Color(0xff6b8a), white = new THREE.Color(0xd9dee5), grey = new THREE.Color(0x9aa3b4);
const hash = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
let clock = 0;
function placeFoup(i, t) {
  const u = t + i * (C / 6), lot = Math.floor(u / C) * 6 + i, p = u % C;
  const excursion = step >= 1 && state.shift > 1.25;
  const sampled = hash(lot) < state.f;
  const bad = excursion && p > 7;
  const hang = RAIL_Y - 4;
  let x, y = hang, z = 14, insp = false;
  if (p < 3) x = lerp(-66, ETCH_X, p / 3);
  else if (p < 4) { x = ETCH_X; y = lerp(hang, ETCH_PORT.y, p - 3); z = lerp(14, ETCH_PORT.z, p - 3); }
  else if (p < 7) { x = ETCH_X; y = ETCH_PORT.y; z = ETCH_PORT.z; }
  else if (p < 8) { x = ETCH_X; y = lerp(ETCH_PORT.y, hang, p - 7); z = lerp(ETCH_PORT.z, 14, p - 7); }
  else if (p < 12) x = lerp(ETCH_X, INSP_X, (p - 8) / 4);
  else if (p < 17 && sampled) {
    x = INSP_X;
    const d = p < 13 ? p - 12 : p < 16 ? 1 : 17 - p;
    y = lerp(hang, INSP_PORT.y, d); z = lerp(14, INSP_PORT.z, d);
    insp = p >= 13 && p < 16;
  } else if (p < 17) x = INSP_X;
  else x = lerp(INSP_X, 70, (p - 17) / 5);
  const f = S.foups[i];
  f.g.position.set(x, y, z);
  f.g.visible = p < 22;
  f.shell.color.copy(bad ? red : white);
  return { insp, bad, atEtch: p > 3 && p < 7 };
}
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  let alarm = false, busy = false;
  for (let i = 0; i < 6; i++) { const s = placeFoup(i, clock); if (s.insp && s.bad) alarm = true; if (s.atEtch) busy = true; }
  const excursion = step >= 1 && state.shift > 1.25;
  for (const m of S.chamberMats) { m.color.copy(excursion ? red : grey); m.emissive?.set(excursion ? 0x401018 : 0x000000); }
  for (const m of S.lampMats) m.emissive.set(alarm ? 0xff6b8a : 0x7cf29a);
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
