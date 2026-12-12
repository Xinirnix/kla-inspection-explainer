import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { focus, rdl, sort, SUBSTRATES, DOF_UM, RES_UM, R_MM } from './model.js';
import { buildScene, WZ, R, EXAG, UM } from './scene.js';
import { focusTrace, drawFocus, drawRdl, drawDie } from './charts.js';
import { drawBins } from '../voyager/charts.js';

const $ = (id) => document.getElementById(id);
const state = { sub: 'bonded', bow: 120, af: 'on', afHz: 500, pix: 0.25, ls: 2, type: 'short', size: 0.15, care: 0.6, dw: 'on', deep: 'on', cut: 2 };
let f, r, so, tr;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 640; screenCanvas.height = 400;
const waferCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, waferCanvas });
window.__dbg = { S, V };

const CH = 'Advanced packaging · Kronos';
const steps = [
  {
    short: 'Load', chapter: CH,
    title: 'Packaging has become a fab of its own',
    sub: 'Chips are now stacked (3D IC) or fanned out onto dense redistribution layers (RDL) with copper pillars, bumps and through-silicon vias. KLA’s Kronos 1190XR inspects these wafers, which arrive bonded, thinned and warped, or already diced on a tape frame.',
    prompt: 'Switch the <b>substrate</b>: a thinned wafer bows like a dish, a diced one sits on tape in a metal frame.',
    cam: [[72, 62, 112], [0, 12, 0]],
  },
  {
    short: 'Focus', chapter: CH,
    title: 'Half a micron of focus on a curved wafer',
    sub: 'High-resolution optics have a tiny depth of focus: λ/NA² is about 0.5 µm here, yet a thinned wafer can bow hundreds of microns. An autofocus sensor measures the height ahead of the objective and a servo moves the head. If it lags, the edge of the wafer goes blurry.',
    prompt: 'Raise the <b>bow</b>, lower the <b>autofocus bandwidth</b>, or speed up with a bigger <b>pixel</b>, and watch the focus error leave the green band.',
    cam: [[-44, 28, 60], [0, 9, 0]],
  },
  {
    short: 'RDL', chapter: CH,
    title: 'Find a 150 nm short between copper lines',
    sub: 'RDL copper lines are now a micron or two wide. A defect as wide as the space shorts two lines: a killer. Smaller ones narrow the gap and threaten reliability. KLA says Kronos inspects down to 150 nm, but only with small pixels and sharp focus.',
    prompt: 'Shrink the <b>line/space</b> and the <b>defect</b>; then go back and blur it with a bigger <b>pixel</b>.',
    cam: [[18, 22, 34], [0, 8, 0]],
  },
  {
    short: 'Sort', chapter: CH,
    title: 'Inspect what matters, keep what is real',
    sub: 'Dummy copper fill, logos and test areas look noisy but are harmless. FlexPoint limits inspection to care areas, and DesignWise trims them with the chip design. DefectWise AI then separates real defects from nuisance, which cuts good dies thrown away (overkill) and defects let through (escapes).',
    prompt: 'Shrink the <b>care area</b>, add <b>DesignWise</b>, switch to <b>DefectWise</b> and move the <b>cut</b>.',
    cam: [[34, 44, 124], [58, 16, 22]],
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['head', 'wafer', 'frame', 'stage', 'console'], ['head', 'af'], ['head', 'wafer'], ['console']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) && (k !== 'frame' || state.sub === 'diced') ? 1 : 0; });
    changed();
  },
});

function bindSeg(name, after) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; after?.(); sync(); changed(); });
  sync();
  return sync;
}
bindSeg('sub', () => { state.bow = SUBSTRATES[state.sub].bow; $('bow').value = state.bow; });
['af', 'type', 'dw', 'deep'].forEach((k) => bindSeg(k));
for (const id of ['bow', 'afHz', 'pix', 'ls', 'care', 'cut']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const sizeTo = (v) => 0.05 * 200 ** (v / 1000);     // 0.05 .. 10 µm
$('size').value = (Math.log(state.size / 0.05) / Math.log(200)) * 1000;
$('size').addEventListener('input', (e) => { state.size = sizeTo(+e.target.value); changed(); });

const um = (v) => (v < 1 ? `${(v * 1000).toFixed(0)} nm` : `${v.toFixed(v < 10 ? 1 : 0)} µm`);

function drawWafer() {
  const c = waferCanvas, W = 1024;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, W);
  const diced = state.sub === 'diced';
  g.fillStyle = diced ? '#566b94' : '#18233a';
  g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.fill();
  const nd = 30, die = W / nd, gap = diced ? 5 : 2;
  for (let j = 0; j < nd; j++) for (let i = 0; i < nd; i++) {
    const x = i * die, y = j * die;
    if ([[x, y], [x + die, y], [x, y + die], [x + die, y + die]].some(([a, b]) => Math.hypot(a - W / 2, b - W / 2) > W / 2 - 4)) continue;
    g.fillStyle = '#2a4a7a'; g.fillRect(x + gap, y + gap, die - 2 * gap, die - 2 * gap);
    g.fillStyle = 'rgba(217,163,92,0.6)';
    for (let k = 0; k < 4; k++) g.fillRect(x + gap + 3 + k * (die - 2 * gap - 6) / 4, y + gap + 3, 3, 3);
  }
  S.waferTex.needsUpdate = true;
}

let lastSub = null;
function changed() {
  const sub = SUBSTRATES[state.sub];
  f = focus({ bowUm: state.bow, stepUm: sub.step, pixUm: state.pix, afHz: state.afHz, af: state.af === 'on' });
  r = rdl({ lsUm: state.ls, sizeUm: state.size, type: state.type, pixUm: state.pix, kept: f.kept });
  so = sort({ careFrac: state.care, designwise: state.dw === 'on', deep: state.deep === 'on', cut: state.cut });
  tr = focusTrace({ bowUm: state.bow, stepUm: sub.step, f, af: state.af === 'on' });

  $('v-bow').textContent = `${state.bow} µm`;
  $('v-afHz').textContent = `${state.afHz} Hz`;
  $('v-pix').textContent = um(state.pix);
  $('v-ls').textContent = `${state.ls} / ${state.ls} µm`;
  $('v-size').textContent = um(state.size);
  $('v-care').textContent = `${Math.round(state.care * 100)} % of die`;
  $('v-cut').textContent = state.cut.toFixed(1);

  drawFocus($('focus'), { tr });
  $('r-dof').textContent = `${um(DOF_UM)} · ${um(RES_UM)}`;
  $('r-err').textContent = um(Math.abs(f.err));
  $('r-err').className = Math.abs(f.err) <= DOF_UM / 2 ? 'good' : 'bad';
  $('r-kept').textContent = `${Math.round(f.kept * 100)} %`;
  $('r-kept').className = f.kept > 0.6 ? 'good' : 'bad';
  $('r-in').textContent = `${Math.round(f.inFocus * 100)} %`;
  $('r-in').className = f.inFocus > 0.9 ? 'good' : 'bad';
  $('r-wph').textContent = `${f.wph.toFixed(1)} (${f.v.toFixed(0)} mm/s)`;

  drawRdl($('rdl'), { ls: state.ls, size: state.size, type: state.type, r, kept: f.kept });
  $('r-killer').textContent = r.killer ? (state.type === 'short' ? 'yes: shorts two lines' : 'yes: cuts the line') : r.partial ? 'reliability risk' : 'not electrically';
  $('r-killer').className = r.killer ? 'bad' : '';
  $('r-snr').textContent = `${r.snr.toFixed(1)} · ${r.caught ? 'CAUGHT' : 'MISSED'}`;
  $('r-snr').className = r.caught ? 'good' : 'bad';

  drawDie($('die'), { careFrac: state.care, designwise: state.dw === 'on', nuisance: so.nuisance });
  drawBins($('bins'), { dprime: so.dprime, cut: state.cut, h: 110 });
  $('r-nuis').textContent = Math.round(so.nuisance).toLocaleString('en-US');
  $('r-nuis').className = so.nuisance > 100 ? 'bad' : 'good';
  $('r-over').textContent = `${Math.round(so.overkillDies)} of 700`;
  $('r-over').className = so.overkillDies > 20 ? 'bad' : 'good';
  $('r-esc').textContent = `${(so.doiLost * 100).toFixed(1)} %`;
  $('r-esc').className = so.doiLost > 0.05 ? 'bad' : 'good';

  if (state.sub !== lastSub) { lastSub = state.sub; drawWafer(); }
  S.bow(state.bow, sub.step);
  S.G.frame.visible = state.sub === 'diced';
  S.L.frame.element.style.opacity = story.index === 0 && state.sub === 'diced' ? 1 : 0;
  drawScreen();
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText(`KRONOS · ${SUBSTRATES[state.sub].label.toUpperCase()}`, 22, 40);
  const m = document.createElement('canvas');
  drawDie(m, { careFrac: state.care, designwise: state.dw === 'on', nuisance: so.nuisance, w: 380, h: 220 });
  g.drawImage(m, 14, 70, 380, 220);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['NUISANCE', String(Math.round(so.nuisance))], ['OVERKILL', `${Math.round(so.overkillDies)} dies`], ['ESCAPES', `${(so.doiLost * 100).toFixed(1)}%`], ['WPH', f.wph.toFixed(1)]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 420, 100 + i * 64); g.fillStyle = '#e8ebf0'; g.fillText(v, 420, 126 + i * 64); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: swath scan, head follows the bowed surface with lag ----------
let clock = 0, headZ = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const sweep = Math.sin(clock * 0.45);                    // −1..1 along the swath
  const x = -sweep * R * 0.95, z = Math.sin(clock * 0.07) * R * 0.3;
  S.G.stage_x.position.x = x;
  S.G.stage_y.position.z = z;
  // surface height under the objective (wafer point at −x, −z), in µm
  const rr = (x * x + z * z) / (R * R);
  const surf = state.bow * rr;
  const target = state.af === 'on' ? surf : state.bow / 2;
  // visible servo lag: slower bandwidth = slower head [time scale stretched for the eye]
  const k = state.af === 'on' ? Math.min(1, dt * state.afHz / 40) : 1;
  headZ += (target - headZ) * k;
  S.G.head.position.y = headZ * UM * EXAG;
  S.light.position.set(0, WZ + 1.3 + headZ * UM * EXAG, 0);
  const errNow = Math.abs(headZ - surf);
  S.light.material.color.set(errNow <= DOF_UM / 2 * 40 ? 0x9fe6ff : 0xff6b8a);
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
