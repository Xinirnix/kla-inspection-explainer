import '../shared/story.css';
import './style.css';
import * as THREE from 'three';
import { createViewer, createStory } from '../shared/viewer.js';
import { throughput, seeThrough, coverage, sortCost, bestCut, FLOWS, SENSORS, SNR_MIN } from './model.js';
import { buildScene, X, HOLD_Y, WAFER_Y, TAPE_Y } from './scene.js';
import { drawStations, drawSpectrum, drawSidewall, drawNet, drawRows, drawSort } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = {
  flow: 'w2t', die: 3, lnm: 1300, sensor: 'ingaas', path: 775, dop: '1e15',
  mods: { top: true, bot: true, swir: true, lgc: true }, cut: 3, usd: 5, esc: 400,
};
let tp, see, cov, so, best, dprime;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 640; screenCanvas.height = 400;
const waferCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, waferCanvas });
window.__dbg = { S, V };

const CH = 'Die sorting · ICOS F260';
const steps = [
  {
    short: 'Sort', chapter: CH,
    title: 'Every die, every side, 40,000 times an hour',
    sub: 'After dicing, wafer-level packages and bare dies sit on tape in a metal frame. The F260 picks each one, inspects it on all six sides and places it on tape, or rejects it. KLA quotes up to 40,000 units per hour for dies from 0.5 to 10 mm.',
    prompt: 'Make the <b>die</b> bigger: more camera tiles per face, and at some point a camera, not the picker, sets the pace.',
    cam: [[12, 78, 138], [10, 2, 0]],
  },
  {
    short: 'SWIR', chapter: CH,
    title: 'Silicon is glass for short-wave infrared',
    sub: 'Dicing can leave hairline cracks in the sidewall, too fine for an electrical test. Silicon absorbs visible and near-IR light within microns, but beyond its 1.1 µm band edge the light goes straight through. KLA’s SWIR module uses that to look through the die and see the crack edge to edge.',
    prompt: 'Slide the <b>wavelength</b> down to near-IR and the crack disappears. Try a <b>silicon camera</b>, a thicker <b>path</b> or <b>heavy doping</b>.',
    cam: [[X.swir + 15, 20, 24], [X.swir + 3, HOLD_Y - 1.5, 0]],
  },
  {
    short: 'Six sides', chapter: CH,
    title: 'Each defect has a side it shows on',
    sub: 'Visible-light cameras see chipping and damage on the top and bottom faces. Sidewall cracks need the SWIR view. Cracks at the edge of a laser-grooved low-k stack hide under the surface, so KLA offers a dedicated laser groove crack module for them.',
    prompt: 'Switch <b>modules</b> off one by one and watch which defects start to escape.',
    cam: [[X.swir + 4, 36, 52], [X.swir + 8, 3, 0]],
  },
  {
    short: 'Decide', chapter: CH,
    title: 'Overkill or underkill: where to set the cut',
    sub: 'Every die gets a crack score. Good dies score low but not zero (saw marks, edge texture), and cracked dies score high. Set the cut low and good dies are thrown away (overkill). Set it high and cracked dies ship (underkill). KLA calls the F260’s rates near-zero for both.',
    prompt: 'Move the <b>cut</b>, then change what a good die is worth and what a field failure costs. <b>Set cheapest</b> finds the balance.',
    cam: [[-50, 42, 104], [-74, 28, 36]],
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['frame', 'top', 'pick', 'bot', 'swir', 'lgc', 'out', 'rej'], ['swir'], ['bot', 'swir', 'lgc', 'top'], ['console']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    changed();
  },
});

function bindSeg(name, after) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; after?.(); sync(); changed(); });
  sync();
}
['flow', 'sensor', 'dop'].forEach((k) => bindSeg(k));
document.querySelectorAll('#mods').forEach((seg) => {
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', state.mods[b.dataset.v]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.mods[b.dataset.v] = !state.mods[b.dataset.v]; sync(); changed(); });
  sync();
});
// log sliders
const pathTo = (v) => Math.round(50 * 100 ** (v / 1000));            // 50 µm .. 5 mm
const usdTo = (v) => Math.round(0.1 * 10000 ** (v / 1000) * 100) / 100; // $0.10 .. $1,000
const escTo = (v) => Math.round(1 * 100000 ** (v / 1000));            // $1 .. $100k
const logInit = (id, val, f0, span) => { $(id).value = (Math.log(val / f0) / Math.log(span)) * 1000; };
logInit('path', state.path, 50, 100); logInit('usd', state.usd, 0.1, 10000); logInit('esc', state.esc, 1, 100000);
$('path').addEventListener('input', (e) => { state.path = pathTo(+e.target.value); changed(); });
$('usd').addEventListener('input', (e) => { state.usd = usdTo(+e.target.value); changed(); });
$('esc').addEventListener('input', (e) => { state.esc = escTo(+e.target.value); changed(); });
for (const id of ['die', 'lnm', 'cut']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
$('auto').addEventListener('click', (e) => { e.preventDefault(); state.cut = Math.round(best.cut * 20) / 20; $('cut').value = state.cut; changed(); });

const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(v < 10 ? 2 : 0)}`);
const um = (v) => (v >= 1e4 ? `${(v / 1e4).toFixed(v > 1e5 ? 0 : 1)} cm` : v >= 1000 ? `${(v / 1000).toFixed(1)} mm` : `${v.toFixed(v < 10 ? 1 : 0)} µm`);
const DEFECT_PPM = 3000;    // [assumed] 0.3 % of dies have a crack-type defect

function diesPerWafer(d) {
  const p = d + 0.06, R = 147;                       // kerf 60 µm, 3 mm edge exclusion [assumed]
  return Math.floor((Math.PI * R * R) / (p * p) - (Math.PI * 2 * R) / (p * Math.SQRT2));
}

let lastDie = null;
function changed() {
  tp = throughput({ dieMm: state.die, flow: state.flow, lgc: state.mods.lgc });
  see = seeThrough({ lnm: state.lnm, pathUm: state.path, doping: +state.dop, sensor: state.sensor });
  cov = coverage(state.mods, see.seen);
  dprime = Math.max(0.5, 6 * cov.caught - 1);          // [assumed] better coverage = cleaner separation
  const o = { dprime, defectPpm: DEFECT_PPM, dieUsd: state.usd, escapeUsd: state.esc };
  so = sortCost({ ...o, cut: state.cut });
  best = bestCut(o);

  $('v-die').textContent = `${state.die.toFixed(1)} × ${state.die.toFixed(1)} mm${state.die > 10 ? ' (option)' : ''}`;
  drawStations($('stations'), { tp });
  $('r-uph').textContent = Math.round(tp.uph).toLocaleString('en-US');
  $('r-uph').className = tp.uph >= 39999 ? 'good' : '';
  $('r-lim').textContent = tp.lim;
  const dpw = diesPerWafer(state.die);
  $('r-dpw').textContent = dpw.toLocaleString('en-US');
  const h = dpw / tp.uph;
  $('r-tpw').textContent = h >= 1 ? `${h.toFixed(1)} h` : `${Math.round(h * 60)} min`;

  $('v-lnm').textContent = `${state.lnm} nm`;
  $('v-path').textContent = um(state.path);
  const o1 = { pathUm: state.path, doping: +state.dop, sensor: state.sensor, lnm: state.lnm };
  drawSpectrum($('spectrum'), { o: o1 });
  drawSidewall($('sidewall'), { r: see });
  $('r-depth').textContent = um(see.depthUm);
  $('r-T').textContent = see.T < 1e-3 ? see.T.toExponential(1) : `${(see.T * 100).toFixed(1)} %`;
  $('r-T').className = see.T > 0.05 ? 'good' : 'bad';
  $('r-qe').textContent = `${Math.round(see.qe * 100)} %`;
  $('r-snr').textContent = `${see.snr < 0.1 ? '≈ 0' : see.snr.toFixed(1)} · ${see.seen ? 'CRACK SEEN' : 'MISSED'}`;
  $('r-snr').className = see.seen ? 'good' : 'bad';

  drawNet($('net'), { mods: state.mods });
  drawRows($('rows'), { cov });
  $('r-caught').textContent = `${(cov.caught * 100).toFixed(1)} %`;
  $('r-caught').className = cov.caught > 0.97 ? 'good' : 'bad';
  $('r-ir').textContent = see.seen ? `yes, ${state.lnm} nm` : `no: ${state.lnm} nm, ${SENSORS[state.sensor].label}`;
  $('r-ir').className = see.seen ? 'good' : 'bad';

  $('v-cut').textContent = state.cut.toFixed(2);
  $('v-usd').textContent = usd(state.usd);
  $('v-esc').textContent = usd(state.esc);
  drawSort($('sort'), { dprime, cut: state.cut, o, best });
  $('r-over').textContent = `${Math.round(so.overkill).toLocaleString('en-US')} ppm`;
  $('r-over').className = so.overkill > 1000 ? 'bad' : 'good';
  $('r-under').textContent = `${Math.round(so.underkill).toLocaleString('en-US')} ppm`;
  $('r-under').className = so.underkill > 30 ? 'bad' : 'good';
  $('r-cost').textContent = usd(so.cost);
  $('r-best').textContent = `${best.cut.toFixed(2)} · ${usd(best.cost)}`;

  if (state.die !== lastDie) { lastDie = state.die; drawWafer(); }
  S.G.tape.visible = S.G.reel.visible = state.flow !== 'w2tray';
  S.G.tray_out.visible = state.flow === 'w2tray';
  S.G.lgc.visible = state.mods.lgc;
  S.G.cam_top.visible = state.mods.top;
  S.G.cam_bot.visible = state.mods.bot;
  S.G.swir.visible = state.mods.swir;
  const sz = Math.max(0.35, state.die / 10);
  S.die.scale.set(sz, 0.08, sz);
  S.irMat.color.set(see.seen ? 0xb26bff : 0x4a2a66);
  drawScreen();
}

function drawWafer() {
  const c = waferCanvas, W = 1024;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, W);
  g.fillStyle = '#3a4660'; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.fill();
  const pmm = W / 300, pitch = Math.max(2, state.die + 0.06) * pmm;
  g.strokeStyle = 'rgba(10,14,24,0.9)'; g.lineWidth = Math.max(1, 0.4 * pmm * (pitch > 6 ? 1 : 0.5));
  for (let x = W / 2 % pitch; x < W; x += pitch) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, W); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(W, x); g.stroke(); }
  if (pitch > 8) {
    g.fillStyle = 'rgba(217,163,92,0.55)';
    for (let y = W / 2 % pitch; y < W; y += pitch) for (let x = W / 2 % pitch; x < W; x += pitch) g.fillRect(x + pitch * 0.2, y + pitch * 0.2, pitch * 0.6, pitch * 0.6);
  }
  g.globalCompositeOperation = 'destination-in';
  g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.fill();
  g.globalCompositeOperation = 'source-over';
  S.waferTex.needsUpdate = true;
}

let good = 0, rej = 0;
function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText(`ICOS F260 · ${FLOWS[state.flow].label.toUpperCase()}`, 22, 40);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['UPH', Math.round(tp.uph).toLocaleString('en-US')], ['DIE', `${state.die.toFixed(1)} mm`], ['OVERKILL', `${Math.round(so.overkill)} ppm`], ['UNDERKILL', `${Math.round(so.underkill)} ppm`], ['CUT', state.cut.toFixed(2)]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 30, 96 + i * 56); g.fillStyle = '#e8ebf0'; g.fillText(v, 30, 120 + i * 56); });
  g.fillStyle = '#8b94a3'; g.fillText('THIS RUN', 360, 96);
  g.fillStyle = '#6dffb0'; g.fillText(`GOOD   ${good}`, 360, 130);
  g.fillStyle = '#ff6b8a'; g.fillText(`REJECT ${rej}`, 360, 160);
  const m = document.createElement('canvas');
  drawSort(m, { dprime, cut: state.cut, o: { dprime, defectPpm: DEFECT_PPM, dieUsd: state.usd, escapeUsd: state.esc }, best, w: 250, h: 150 });
  g.drawImage(m, 360, 190, 250, 150);
  S.screenTex.needsUpdate = true;
}

// ---------- animation: one die per cycle, slowed down so the eye can follow ----------
const CYCLE = 6;           // seconds per die on screen [display only]
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
let clock = 0, lastCycle = -1, bad = false, idx = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const cyc = Math.floor(clock / CYCLE), p = (clock / CYCLE) % 1;
  if (cyc !== lastCycle) {
    lastCycle = cyc; idx++;
    bad = idx % 4 === 0;                 // every 4th die carries a crack, for the show
    if (bad && state.mods.swir && see.seen) rej++; else good++;
    drawScreen();
  }
  const sz = Math.max(0.35, state.die / 10), pitch = Math.max(0.2, (state.die + 0.06) / 10);
  // frame indexes the next die under the pick point (serpentine near the centre)
  const col = (idx % 8) - 4, row = Math.floor(idx / 8) % 8 - 4;
  S.G.frame.position.x = lerp(S.G.frame.position.x, -col * pitch, dt * 6);
  S.G.frame.position.z = lerp(S.G.frame.position.z, -row * pitch, dt * 6);
  const dieT = 0.08, cup = S.CUP_Y;
  const nzPick = WAFER_Y + dieT - cup, nzHold = HOLD_Y + dieT / 2 - cup, nzPlace = TAPE_Y + dieT - cup;
  const reject = bad && state.mods.swir && see.seen;
  const xOut = reject ? X.rej : X.out;
  let px = X.frame, nz = 0, carried = false;
  const seg = (a, b) => ease((p - a) / (b - a));
  if (p < 0.1) { nz = 0; }
  else if (p < 0.16) { nz = lerp(0, nzPick, seg(0.1, 0.16)); }
  else if (p < 0.22) { nz = lerp(nzPick, nzHold, seg(0.16, 0.22)); carried = true; }
  else {
    carried = p < 0.9;
    nz = nzHold;
    if (p < 0.32) px = lerp(X.frame, X.bot, seg(0.22, 0.32));
    else if (p < 0.4) px = X.bot;
    else if (p < 0.48) px = lerp(X.bot, X.swir, seg(0.4, 0.48));
    else if (p < 0.6) px = X.swir;
    else if (p < 0.66) px = lerp(X.swir, X.lgc, seg(0.6, 0.66));
    else if (p < 0.72) px = X.lgc;
    else if (p < 0.8) px = lerp(X.lgc, xOut, seg(0.72, 0.8));
    else if (p < 0.9) { px = xOut; nz = lerp(nzHold, nzPlace + (reject ? 0.6 : 0), seg(0.8, 0.86)); }
    else { px = lerp(xOut, X.frame, seg(0.9, 0.99)); nz = lerp(nzPlace, 0, seg(0.9, 0.95)); }
  }
  S.G.pick.position.x = px;
  S.G.nozzle.position.y = nz;
  if (carried) S.die.position.set(px, cup + nz - dieT / 2, 0);
  else if (p < 0.16) S.die.position.set(X.frame, WAFER_Y + dieT / 2, 0);
  S.die.visible = p >= 0.1 && p < 0.97;
  S.crack.visible = bad;
  // flashes and IR light
  const pulse = (a, b) => (p > a && p < b ? Math.sin(((p - a) / (b - a)) * Math.PI) : 0);
  S.flash.top.material.opacity = state.mods.top ? 0.35 * pulse(0.02, 0.09) : 0;
  S.flash.bot.material.opacity = state.mods.bot ? 0.4 * pulse(0.33, 0.39) : 0;
  S.flash.lgc.material.opacity = state.mods.lgc ? 0.4 * pulse(0.67, 0.71) : 0;
  S.irMat.opacity = state.mods.swir ? 0.5 * pulse(0.49, 0.6) * (see.seen ? 1 : 0.4) : 0;
  S.G.reel.rotation.x += state.flow !== 'w2tray' ? dt * 0.4 : 0;
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
