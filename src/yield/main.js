import '../shared/story.css';
import './style.css';
import * as THREE from 'three';
import { createViewer, createStory } from '../shared/viewer.js';
import { F_STEPS, WAFERS_PER_LOT, yieldModel, defectMap, controlLimit, chartSeries, sampling, monthlyCost, bestSampling, BASE_MEAN } from './model.js';
import { buildScene, RAIL_Y, ETCH_X, INSP_X, ETCH_PORT, INSP_PORT } from './scene.js';
import { drawWafer, drawControl, drawLots, drawCost } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = { d0: 0.1, area: 100, cluster: 'on', k: 3, shift: 1.6, f: 0.25, w: 3, exc: 0.1, wafer: 5000 };
let ym, cl, sm, co, best;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 10;
V.controls.maxDistance = 400;
const W_STEPS = [1, 2, 3, 5, 8, 25];
const S = await buildScene(V.scene, { slots: { nf: F_STEPS.length, nw: W_STEPS.length } });
window.__dbg = { S, V };

const CH = 'Yield and sampling';
// wide subjects need more distance on a phone than the shared portrait back-off gives
const far = (p, t, k = 1.25) => [innerWidth < 700 ? p.map((v, i) => t[i] + (v - t[i]) * k) : p, t];
const steps = [
  {
    short: 'Yield', chapter: CH,
    title: 'One killer defect, one dead die',
    sub: 'A die works only if no killer defect lands on it. With D defects per cm² and a die of A cm², the Poisson yield is exp(−D·A). Real defects cluster, so more of them share a die that was dead anyway, and yield comes out higher than Poisson predicts. That is the negative-binomial model engineers use: Y = (1 + D·A/α)^−α.',
    prompt: 'Make the <b>die</b> bigger and watch the yield fall. Then switch <b>clustering</b> off.',
    cam: innerWidth < 700 ? [[0, 63, 78], [0, 5, 1]] : [[0, 60, 74], [-3, 5, 1]],
  },
  {
    short: 'Excursion', chapter: CH,
    title: 'A tool goes bad. When does anyone notice?',
    sub: 'The inspector counts defects on each wafer it scans. Healthy wafers already scatter around a mean, so the fab sets a control limit. A low limit catches a bad tool sooner but raises false alarms, which put good lots on hold. KLA describes this as the job of its inspection tools in production: tool, process and line monitoring, to detect, resolve and monitor critical yield excursions.',
    prompt: 'Make the <b>excursion</b> smaller, then move the <b>control limit</b>. Count the wafers before the first red point.',
    cam: far([ETCH_X + 18, 36, 122], [ETCH_X, 10, 8]),
  },
  {
    short: 'Sampling', chapter: CH,
    title: 'Every lot the bad tool touches is at risk',
    sub: 'Inspecting every wafer would need many more inspectors, so fabs sample: some lots, a few wafers each. Until a sampled wafer trips the limit and the review confirms it, the bad tool keeps processing lots.',
    prompt: 'Lower the <b>share of lots sampled</b> and watch the red run grow. Then scan more <b>wafers per lot</b>.',
    cam: far([26, 62, 142], [-2, 13, 4]),
  },
  {
    short: 'Cost', chapter: CH,
    title: 'Sampling is a bet on how often things break',
    sub: 'More inspection costs scan time and false alarms every day. Less inspection costs a pile of scrapped wafers when an excursion does happen. The best plan depends on how often this step goes bad and on what a wafer is worth by then.',
    prompt: 'Raise the <b>excursions per month</b> or the <b>wafer value</b> and watch the cheapest point move.',
    cam: far([-30, 50, 84], [0, 4, 0]),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['map'], ['etch', 'limit', 'start'], ['rail', 'insp', 'etch', 'lots'], ['best', 'cur', 'axF', 'axW']][i];
    S.show(i); shown = 0;
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    step = i;
    changed();
  },
});
let step = 0, shown = 0;

function bindSeg(name) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(state[name])));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; sync(); changed(); });
  sync();
}
['cluster', 'w'].forEach(bindSeg);
$('f').max = F_STEPS.length - 1;
for (const id of ['d0', 'area', 'k', 'shift', 'exc', 'wafer']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
$('f').value = F_STEPS.indexOf(state.f);
$('f').addEventListener('input', (e) => { state.f = F_STEPS[+e.target.value]; changed(); });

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
  set('v-area', `${state.area} mm²`);
  S.setWafer(counted.dies, Math.sqrt(state.area), pts);
  set('r-dpw', ym.dpw.toLocaleString('en-US'));
  set('r-y', pct(ym.Y), ym.Y < 0.6 ? 'bad' : 'good');
  set('r-wy', `${counted.total - counted.dead} of ${counted.total} good`);
  set('r-def', String(pts.length));

  cl = controlLimit({ k: state.k, shift: state.shift });
  const series = chartSeries({ shift: state.shift });
  S.setChart(series, cl.ucl, 36);
  const after = drawControl($('ctl'), { series, ucl: cl.ucl, mean: BASE_MEAN, start: 36 });
  set('v-k', `mean + ${state.k.toFixed(1)} σ`);
  set('v-shift', `× ${state.shift.toFixed(2)} defects`);
  set('r-fa', `1/${Math.round(cl.arl0).toLocaleString('en-US')}`, cl.arl0 < 100 ? 'bad' : 'good');
  set('r-arl', cl.arl1 > 999 ? 'over 999' : cl.arl1.toFixed(1), cl.arl1 > 10 ? 'bad' : 'good');
  set('r-this', after ? `wafer ${after}` : 'missed', after ? '' : 'bad');

  sm = sampling({ f: state.f, w: state.w, k: state.k, shift: state.shift });
  drawLots($('lots'), { f: state.f, perLot: state.w, s: sm });
  set('v-f', pct(state.f));
  S.setLots(sm.wafersAtRisk / WAFERS_PER_LOT);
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
  set('r-best', `${pct(best.f)} × ${best.w}`);

  const grid = F_STEPS.map((f) => W_STEPS.map((w) => monthlyCost({ ...o, f, w }).total));
  S.setCost(grid, [F_STEPS.indexOf(state.f), W_STEPS.indexOf(state.w)], [F_STEPS.indexOf(best.f), W_STEPS.indexOf(best.w)]);
}

// ---------- animation: lots ride the rail, stop at the etch tool, sampled ones drop into the inspector ----------
const C = 24, red = new THREE.Color(0xd03a55), white = new THREE.Color(0x8d98a6), grey = new THREE.Color(0x808a9a);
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
  f.g.visible = p < 22 && (step === 1 || step === 2);
  f.shell.color.copy(bad ? red : white); f.shell.emissive.set(bad ? 0x5a1020 : 0x000000);
  return { insp, bad, atEtch: p > 3 && p < 7 };
}
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  let alarm = false, busy = false;
  for (let i = 0; i < 6; i++) { const s = placeFoup(i, clock); if (s.insp && s.bad) alarm = true; if (s.atEtch) busy = true; }
  const excursion = step >= 1 && state.shift > 1.25;
  for (const m of S.chamberMats) { m.color.copy(excursion ? red : grey); m.emissive.set(0xd01838).multiplyScalar(excursion ? 0.35 + 0.2 * Math.sin(clock * 3) : 0); }
  for (const m of S.lampMats) m.emissive.set(alarm ? 0xff6b8a : 0x7cf29a);
  if (step === 0) S.map.rotation.y = Math.sin(clock * 0.2) * 0.12;
  if (step === 1) { shown = shown > 75 ? 0 : shown + dt * 12; S.growChart(shown); }       // then a pause, then again
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
