import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { repeater, compareMode, scanTime, requal } from './model.js';
import { buildScene, RZ } from './scene.js';
import { drawRepeat, drawCompare, drawTime, drawWeek } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = { type: 'euv', dies: '4', dMask: 30, mode: 'ddb', curvy: 'on', dl: 'off', pixel: 60, interval: 72, adder: 0.5, pc: 'off' };
let rp, cm, tm, rq;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 300;
const screenCanvas = document.createElement('canvas'); screenCanvas.width = 640; screenCanvas.height = 400;
const maskCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, maskCanvas });
window.__dbg = { S, V };

const CH = 'Reticle inspection · Teron';
const steps = [
  {
    short: 'Repeat', chapter: CH,
    title: 'One defect on the mask, one dead die in every field',
    sub: 'The reticle (photomask) carries the pattern of one layer. The scanner prints it about 90 times per wafer at a quarter of its size. KLA puts it plainly: a single reticle defect can print on every chip, so one defect can cause catastrophic yield loss.',
    prompt: 'Change the <b>defect size</b> on the mask and the number of <b>dies per field</b>. A single-die mask loses every chip.',
    cam: [[10, 64, 104], [14, 10, 0]],
  },
  {
    short: 'Compare', chapter: CH,
    title: 'Compare with a twin die or with the design',
    sub: 'With two identical dies on the mask, the inspector compares one with the other (die-to-die). A single-die mask has no twin, so the image is compared with one rendered from the design database (die-to-database). Rendering curvilinear OPC exactly is hard, and the model error shows up as false defects. KLA lists both modes, curvilinear OPC support and deep-learning defect capture for the Teron 6xx.',
    prompt: 'Switch to a <b>single-die</b> mask, try <b>curvilinear OPC</b>, then turn on <b>deep learning</b> and watch the false calls.',
    cam: [[-30, 50, 60], [8, RZ + 2, 0]],
  },
  {
    short: 'Pixel', chapter: CH,
    title: 'A whole mask, pixel by pixel',
    sub: 'The patterned area of a reticle is about 104 × 132 mm. Imaging it with pixels a few tens of nanometres wide means trillions of pixels. Halving the pixel quadruples the time, and it is the only way to see smaller defects.',
    prompt: 'Slide the <b>pixel</b> down until the smallest caught defect matches the defect from step 1. How long does one mask take?',
    cam: [[-50, 48, 78], [6, 12, 0]],
  },
  {
    short: 'In the fab', chapter: CH,
    title: 'Masks pick up particles while they work',
    sub: 'In the fab, EUV reticles run for weeks and can collect particles. KLA’s Teron SL6xx re-qualifies them between uses, and its Agera print check inspects printed wafers for repeating defects. The longer between checks, the more wafers a new particle prints on before anyone knows.',
    prompt: 'Stretch the <b>re-inspection interval</b>, raise the <b>particle rate</b>, then add a <b>print check</b>.',
    cam: [[70, 60, 120], [14, 14, -4]],
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['reticle', 'head', 'pod'], ['head', 'refl', 'trans'], ['reticle', 'head'], ['pod', 'console']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    changed();
  },
});

function bindSeg(name) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; if (name === 'dies' && state.dies === '1' && state.mode === 'dd') state.mode = 'ddb'; syncAll(); changed(); });
  sync();
  return sync;
}
const syncs = ['type', 'dies', 'mode', 'curvy', 'dl', 'pc'].map(bindSeg);
const syncAll = () => syncs.forEach((f) => f());
for (const id of ['dMask', 'pixel', 'interval', 'adder']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}

const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}k`);

function changed() {
  const single = state.dies === '1';
  rp = repeater({ dMaskNm: state.dMask, diesPerField: +state.dies });
  cm = compareMode({ mode: state.mode, singleDie: single, curvy: state.curvy === 'on', dl: state.dl === 'on', dMaskNm: state.dMask, pixelNm: state.pixel });
  tm = scanTime({ pixelNm: state.pixel });
  const ro = { intervalH: state.interval, adderPer1k: state.adder, printCheckH: state.pc === 'on' ? 8 : 0 };
  rq = requal(ro);

  $('v-dMask').textContent = `${state.dMask} nm on mask`;
  drawRepeat($('rep'), { diesPerField: +state.dies, prints: rp.prints });
  $('r-wsize').textContent = `${rp.dWafer.toFixed(1)} nm`;
  $('r-prints').textContent = rp.prints ? 'yes' : 'no, too small';
  $('r-prints').className = rp.prints ? 'bad' : 'good';
  $('r-yl').textContent = rp.prints ? `${Math.round(rp.frac * 100)} % of dies` : '0';
  $('r-yl').className = rp.prints ? 'bad' : 'good';
  $('r-day').textContent = rp.prints ? `${rp.lossDay.toLocaleString('en-US')} dies · ${usd(rp.usdDay)}` : '—';

  $('v-pixel').textContent = `${state.pixel} nm`;
  document.querySelector('[data-seg="mode"] [data-v="dd"]').disabled = single;
  if (cm.ok) {
    drawCompare($('cmp'), { mode: state.mode, curvy: state.curvy === 'on', dl: state.dl === 'on', dMaskNm: state.dMask, pixelNm: state.pixel, res: cm });
    $('r-snr').textContent = cm.snr.toFixed(1);
    $('r-caught').textContent = cm.caught ? 'CAUGHT' : 'MISSED';
    $('r-caught').className = cm.caught ? 'good' : 'bad';
    $('r-nuis').textContent = Math.round(cm.nuis).toLocaleString('en-US');
    $('r-nuis').className = cm.nuis > 2000 ? 'bad' : 'good';
  }

  drawTime($('time'), { pixelNm: state.pixel });
  $('r-hours').textContent = `${tm.hours.toFixed(1)} h`;
  $('r-tpx').textContent = `${(tm.px / 1e12).toFixed(1)} trillion`;
  $('r-min').textContent = `${tm.minDefect.toFixed(0)} nm`;
  $('r-min').className = tm.minDefect <= state.dMask ? 'good' : 'bad';

  $('v-interval').textContent = state.interval >= 48 ? `${(state.interval / 24).toFixed(1)} days` : `${state.interval} h`;
  $('v-adder').textContent = `${state.adder.toFixed(2)} per 1,000 wafers`;
  drawWeek($('week'), { o: ro, r: rq });
  $('r-delay').textContent = `${rq.delay.toFixed(0)} h`;
  $('r-risk').textContent = Math.round(rq.wafersAtRisk).toLocaleString('en-US');
  $('r-risk').className = rq.wafersAtRisk > 2000 ? 'bad' : 'good';
  $('r-adds').textContent = rq.addersPerWeek.toFixed(1);
  $('r-down').textContent = `${(rq.downtimeFrac * 100).toFixed(1)} %`;

  S.setType(state.type === 'euv');
  S.transBeam.visible = state.type !== 'euv';
  S.reflBeam.visible = state.type === 'euv';
  drawMask(); drawScreen();
}

function drawMask() {
  const c = maskCanvas, W = 512;
  c.width = c.height = W;
  const g = c.getContext('2d');
  const euv = state.type === 'euv';
  g.fillStyle = euv ? '#2a3550' : '#cfe0f0'; g.fillRect(0, 0, W, W);
  const [nx, ny] = { 1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [2, 3] }[state.dies];
  const m = 70, dw = (W - 2 * m) / nx, dh = (W - 2 * m) / ny;
  for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
    const x = m + a * dw, y = m + b * dh;
    g.fillStyle = euv ? '#121a2c' : '#3a4250'; g.fillRect(x + 4, y + 4, dw - 8, dh - 8);
    g.fillStyle = euv ? 'rgba(155,107,255,0.25)' : 'rgba(255,255,255,0.25)';
    for (let k = 0; k < 18; k++) g.fillRect(x + 8, y + 8 + k * (dh - 16) / 18, dw - 16, 2);
  }
  if (rp.prints) { g.fillStyle = '#ff6b8a'; g.beginPath(); g.arc(m + 30, m + 30, 6, 0, 7); g.fill(); }
  S.maskTex.needsUpdate = true;
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText(`TERON · ${state.type === 'euv' ? 'EUV' : 'OPTICAL'} RETICLE`, 22, 40);
  const m = document.createElement('canvas');
  drawRepeat(m, { diesPerField: +state.dies, prints: rp.prints, w: 300, h: 300 });
  g.drawImage(m, 14, 70, 300, 300);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['MODE', state.mode === 'dd' ? 'DIE-TO-DIE' : 'DIE-TO-DB'], ['PIXEL', `${state.pixel} nm`], ['HOURS', tm.hours.toFixed(1)], ['AT RISK', `${Math.round(rq.wafersAtRisk)} wfr`]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 360, 100 + i * 64); g.fillStyle = '#e8ebf0'; g.fillText(v, 360, 126 + i * 64); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: serpentine scan of the reticle under the objective ----------
let clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const swath = Math.floor(clock / 3) % 12, ph = (clock % 3) / 3;
  const dir = swath % 2 ? -1 : 1;
  S.G.stage_x.position.x = dir * (ph * 2 - 1) * 5.2;
  S.G.stage_y.position.z = (swath / 11 - 0.5) * 10.4;
  S.transBeam.material.opacity = 0.25 + 0.1 * Math.sin(clock * 5);
  S.reflBeam.material.opacity = 0.25 + 0.1 * Math.sin(clock * 5);
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
