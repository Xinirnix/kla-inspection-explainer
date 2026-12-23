import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { FIELD, repeater, compareMode, scanTime, requal } from './model.js';
import { buildScene, RZ, FIELDS, N_PATCH } from './scene.js';
import { DIES, drawRepeat, comparePatches, drawCompare, drawTime, drawWeek } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = { type: 'euv', dies: '4', dMask: 44, mode: 'ddb', curvy: 'on', dl: 'off', pixel: 60, interval: 72, adder: 0.5, pc: 'off' };
let rp, cm, tm, rq;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 300;
const maskCanvas = document.createElement('canvas');
const waferCanvas = document.createElement('canvas'); waferCanvas.width = waferCanvas.height = 1024;
const scanCanvas = document.createElement('canvas'); scanCanvas.width = 208; scanCanvas.height = 264;
const S = await buildScene(V.scene, { maskCanvas, waferCanvas, scanCanvas });
window.__dbg = { S, V };

const CH = 'Reticle inspection';
// wide subjects need more distance on a phone than the shared portrait back-off gives
const far = (p, t, k = 1.25) => [innerWidth < 700 ? p.map((v, i) => t[i] + (v - t[i]) * k) : p, t];
const steps = [
  {
    short: 'Repeat', chapter: CH,
    title: 'One defect on the mask, one dead die in every field',
    sub: 'The reticle (photomask) carries the pattern of one layer. The scanner prints it about 90 times per wafer at a quarter of its size. KLA puts it plainly: a single reticle defect can print on every chip, so one defect can cause catastrophic yield loss.',
    prompt: 'Change the <b>defect size</b> on the mask and the number of <b>dies per field</b>. A single-die mask loses every chip.',
    cam: [[20, 36, 94], [-7, 3, 0]],
  },
  {
    short: 'Compare', chapter: CH,
    title: 'Compare with a twin die or with the design',
    sub: 'With two identical dies on the mask, the inspector compares one with the other (die-to-die). A single-die mask has no twin, so the image is compared with one rendered from the design database (die-to-database). Rendering curvilinear OPC exactly is hard, and the model error shows up as false defects. KLA lists both modes, curvilinear OPC support and deep-learning defect capture for the Teron 6xx.',
    prompt: 'Switch to a <b>single-die</b> mask, try <b>curvilinear OPC</b>, then turn on <b>deep learning</b> and watch the false calls.',
    cam: far([6, 50, 94], [0, -2, 0]),
  },
  {
    short: 'Pixel', chapter: CH,
    title: 'A whole mask, pixel by pixel',
    sub: 'The patterned area of a reticle is about 104 × 132 mm. Imaging it with pixels a few tens of nanometres wide means trillions of pixels. Halving the pixel quadruples the time, and it is the only way to see smaller defects.',
    prompt: 'Slide the <b>pixel</b> down to catch smaller defects. The scan stripes get narrower: how long does one mask take now?',
    cam: [[-24, 33, 52], [-1, RZ + 3, 0]],
  },
  {
    short: 'In the fab', chapter: CH,
    title: 'Masks pick up particles while they work',
    sub: 'In the fab, EUV reticles run for weeks and can collect particles. KLA’s Teron SL6xx re-qualifies them between uses, and its Agera print check inspects printed wafers for repeating defects. The longer between checks, the more wafers a new particle prints on before anyone knows.',
    prompt: 'Stretch the <b>re-inspection interval</b>, raise the <b>particle rate</b>, then add a <b>print check</b>. Green sweeps are inspections.',
    cam: far([20, 34, 100], [5, 1, 0], 1.45),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['mask', 'field', 'def'], ['img', 'ref', 'diff', 'truth'], ['reticle', 'head', state.type === 'euv' ? 'refl' : 'trans'], ['pod', 'part', 'wafers', 'clock']][i];
    S.show(i);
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

  $('v-dMask').textContent = `${state.dMask} nm`;
  drawRepeat($('rep'), { diesPerField: +state.dies, prints: rp.prints });
  $('r-wsize').textContent = `${rp.dWafer.toFixed(1)} nm`;
  $('r-prints').textContent = rp.prints ? 'yes' : 'no';
  $('r-prints').className = rp.prints ? 'bad' : 'good';
  $('r-yl').textContent = rp.prints ? `${Math.round(rp.frac * 100)} %` : '0';
  $('r-yl').className = rp.prints ? 'bad' : 'good';
  $('r-day').textContent = rp.prints ? usd(rp.usdDay) : '—';

  $('v-pixel').textContent = `${state.pixel} nm`;
  document.querySelector('[data-seg="mode"] [data-v="dd"]').disabled = single;
  if (cm.ok) {
    const patches = comparePatches({ mode: state.mode, curvy: state.curvy === 'on', dl: state.dl === 'on', dMaskNm: state.dMask, pixelNm: state.pixel, res: cm }, N_PATCH);
    drawCompare($('cmp'), { patches, mode: state.mode, res: cm });
    S.setRelief(patches, cm.cut);
    S.L.ref.element.textContent = state.mode === 'dd' ? 'reference: the twin die' : 'reference: rendered design';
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
  $('v-adder').textContent = `${state.adder.toFixed(2)} / 1,000 wfr`;
  drawWeek($('week'), { o: ro, r: rq });
  $('r-delay').textContent = `${rq.delay.toFixed(0)} h`;
  $('r-risk').textContent = Math.round(rq.wafersAtRisk).toLocaleString('en-US');
  $('r-risk').className = rq.wafersAtRisk > 2000 ? 'bad' : 'good';
  $('r-adds').textContent = rq.addersPerWeek.toFixed(1);
  $('r-down').textContent = `${(rq.downtimeFrac * 100).toFixed(1)} %`;

  S.setType(state.type === 'euv');
  S.transBeam.visible = story.index === 2 && state.type !== 'euv';
  S.reflBeam.visible = story.index === 2 && state.type === 'euv';
  if (story.index === 2) { S.L.refl.element.style.opacity = +(state.type === 'euv'); S.L.trans.element.style.opacity = +(state.type !== 'euv'); }
  drawMask(); drawPrinted(-1);
}

/** The mask as seen from above: border marks, then one block layout per die, all dies alike. */
function drawMask() {
  const c = maskCanvas, W = 1024, k = W / 152;            // px per mm on the mask
  c.width = c.height = W;
  const g = c.getContext('2d'), euv = state.type === 'euv';
  const bg = euv ? '#1b2436' : '#9db4c6', dieBg = euv ? '#2b3a5c' : '#5b6d80', ink = euv ? '#8f86e0' : '#1c2734', ink2 = euv ? '#4f5fa8' : '#33475a';
  g.fillStyle = bg; g.fillRect(0, 0, W, W);
  g.strokeStyle = ink; g.lineWidth = 4;
  for (const [x, y] of [[10, 10], [142, 10], [10, 142], [142, 142]]) { g.beginPath(); g.moveTo((x - 4) * k, y * k); g.lineTo((x + 4) * k, y * k); g.moveTo(x * k, (y - 4) * k); g.lineTo(x * k, (y + 4) * k); g.stroke(); }
  g.fillStyle = ink; for (let i = 0; i < 26; i++) g.fillRect((10 + (i % 2) * 3) * k, (40 + i * 2.6) * k, (4 + (i * 7) % 5) * k, 1.3 * k);   // ID code
  const [nx, ny] = DIES[state.dies], dw = 104 / nx, dh = 132 / ny;
  for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
    const X = (24 + a * dw + 1.5) * k, Y = (10 + b * dh + 1.5) * k, w = (dw - 3) * k, h = (dh - 3) * k;
    g.fillStyle = dieBg; g.fillRect(X, Y, w, h);
    const blk = (x, y, ww, hh, n, dir, col) => { g.fillStyle = col; for (let i = 0; i < n; i++) dir ? g.fillRect(X + (x + (ww * i) / n) * w, Y + y * h, (ww / n) * w * 0.55, hh * h) : g.fillRect(X + x * w, Y + (y + (hh * i) / n) * h, ww * w, (hh / n) * h * 0.55); };
    blk(0.05, 0.05, 0.42, 0.4, 16, 1, ink); blk(0.53, 0.05, 0.42, 0.18, 9, 0, ink2); blk(0.53, 0.27, 0.42, 0.18, 14, 1, ink);
    blk(0.05, 0.51, 0.27, 0.44, 18, 0, ink); blk(0.37, 0.51, 0.26, 0.2, 10, 1, ink2); blk(0.37, 0.75, 0.26, 0.2, 9, 0, ink); blk(0.68, 0.51, 0.27, 0.44, 12, 1, ink2);
  }
  S.maskTex.needsUpdate = true;
}

/** Defect position inside a field, mm from the field centre (y up): always in the first die. */
function defectAt() {
  const [nx, ny] = DIES[state.dies];
  return [-FIELD.w / 2 + (FIELD.w / nx) * 0.35, FIELD.h / 2 - (FIELD.h / ny) * 0.35];
}
/** Wafer with the fields exposed so far (upTo), or none for -1. */
let printed = -2;
function drawPrinted(upTo) {
  printed = upTo;
  const g = waferCanvas.getContext('2d'), k = 1024 / 300, [nx, ny] = DIES[state.dies];
  g.fillStyle = '#141c2c'; g.fillRect(0, 0, 1024, 1024);
  FIELDS.forEach(([x, y], i) => {
    const px = 512 + (x - FIELD.w / 2) * k, py = 512 - (y + FIELD.h / 2) * k, dw = (FIELD.w * k) / nx, dh = (FIELD.h * k) / ny;
    for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
      g.fillStyle = i > upTo ? '#1c273c' : rp.prints && a === 0 && b === 0 ? '#8a2f48' : '#2f5f98';
      g.fillRect(px + a * dw + 1.5, py + b * dh + 1.5, dw - 3, dh - 3);
    }
  });
  S.waferTex.needsUpdate = true;
}

// ---------- animation ----------
let clock = 0;
/** Step 1: the scanner steps over the fields, and the defect comes along every time. */
function animPrint() {
  const k = Math.min(FIELDS.length - 1, Math.floor((clock * 9) % (FIELDS.length + 30)));
  if (k !== printed) drawPrinted(k);
  S.setPrint(k, { prints: rp.prints, def: defectAt(), euv: state.type === 'euv' });
}
/** Step 3: serpentine scan. The stripe is as wide as the sensor, so a small pixel means more stripes. */
let scanPos = 0;
const sg = scanCanvas.getContext('2d');
function animScan(dt) {
  const n = Math.max(5, Math.min(36, Math.round((14 * 60) / state.pixel)));      // stripes [display count]
  scanPos = (scanPos + (dt * 0.9) / n) % 1.06;
  const s = Math.min(n - 1e-6, scanPos * n), sw = Math.floor(s), ph = s - sw, dir = sw % 2 ? -1 : 1;
  S.G.stage_x.position.x = -dir * (ph * 2 - 1) * 5.2;
  S.G.stage_y.position.z = -((sw + 0.5) / n - 0.5) * 13.2;
  const W = 208, H = 264, hh = H / n;
  sg.clearRect(0, 0, W, H);
  sg.fillStyle = 'rgba(70,210,160,0.42)';
  for (let i = 0; i < sw; i++) sg.fillRect(0, i * hh + 0.5, W, hh - 1.5);
  sg.fillStyle = 'rgba(150,255,210,0.8)';
  sg.fillRect(dir > 0 ? 0 : W * (1 - ph), sw * hh, W * ph, hh);
  S.scanTex.needsUpdate = true;
  const o = 0.3 + 0.12 * Math.sin(clock * 5);
  S.transBeam.material.opacity = S.reflBeam.material.opacity = o;
}
/** Step 4: a time lapse. Particles land at the set rate, inspections find them, wafers roll by. */
const H_PER_S = 16;                    // hours shown per second
const WFR_H = 4;                       // one wafer on the track stands for this many hours of printing
const alive = [];                      // { m, h: landing hour, x, z }
let hours = 0, nextLand = 5, nextInsp = 72, sweep = 1, pcAt = 8;
const queue = Array(S.track.length).fill(false);
function animFab(dt) {
  const dh = dt * H_PER_S;
  const before = Math.floor(hours / WFR_H);
  hours += dh;
  const ratePerH = Math.max(1e-6, rq.addersPerWeek / 168);
  nextLand = Math.min(nextLand, hours - (2 * Math.log(Math.random() + 1e-9)) / ratePerH);
  if (hours >= nextLand) {
    const m = S.parts.find((p) => !p.visible);
    if (m) { m.visible = true; alive.push({ m, h: hours, x: (Math.random() - 0.5) * 10, z: (Math.random() - 0.5) * 12.5 }); }
    nextLand = hours - Math.log(Math.random() + 1e-9) / ratePerH;
  }
  nextInsp = Math.min(nextInsp, hours + state.interval);
  if (hours >= nextInsp) { sweep = 0; nextInsp = hours + state.interval; }
  if (sweep < 1) sweep = Math.min(1, sweep + dt / 0.7);
  const sx = S.PODX + (sweep - 0.5) * 15;
  S.check.visible = S.curtain.visible = sweep < 1;
  S.check.position.x = S.curtain.position.x = sx;
  let pc = false;
  if (state.pc === 'on') { if (hours >= pcAt) { pc = true; pcAt = hours + 8; } } else pcAt = hours + 8;
  for (let i = alive.length - 1; i >= 0; i--) {
    const p = alive[i], fall = Math.min(1, (hours - p.h) / 8);
    p.m.position.set(S.PODX + p.x, S.TOPY + 0.15 + (1 - fall * fall) * 11, p.z);
    const swept = sweep < 1 && sx > S.PODX + p.x, seen = pc && hours - p.h > 10;   // the print check sees it on wafers printed 2 h ago
    if (fall === 1 && (swept || seen)) { p.m.visible = false; alive.splice(i, 1); }
  }
  if (Math.floor(hours / WFR_H) !== before) { queue.unshift(alive.some((p) => hours - p.h >= 8)); queue.length = Math.min(queue.length, S.track.length); }
  const f = (hours / WFR_H) % 1, dx = 5;
  S.track.forEach((m, i) => {
    m.visible = i < queue.length;
    m.position.set(3.5 + (i + f) * dx, -9.9 + i * 0.03, 0);
    m.material.color.set(queue[i] ? 0xb03048 : 0x2a5a8a); m.material.emissive.set(queue[i] ? 0x5a0c1c : 0x000000);
  });
  S.L.clock.element.textContent = `day ${Math.floor(hours / 24) + 1}, next inspection in ${Math.max(0, Math.round(nextInsp - hours))} h`;
}
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  if (story.index === 0) animPrint();
  if (story.index === 1) { const u = (clock * 0.22) % 1; const p = Math.floor((clock * 0.22) % 3); S.sweep.position.set([-21, 0, 21][p], 3, (u - 0.5) * S.TW); }
  if (story.index === 2) animScan(dt);
  if (story.index === 3) animFab(dt);
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
