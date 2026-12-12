import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { viaLanding, imaging, bestImagingWavelength, scatter, homed, fieldCentres, trueOverlay, correct, m3s, wph } from './model.js';
import { buildScene, lambdaColor, WZ, R } from './scene.js';
import { drawVia, drawTarget, drawImagingSweep, drawScatterSweep, drawMap } from './charts.js';

const $ = (id) => document.getElementById(id);
const STACK0 = 800;
const state = {
  ov: 4, lnm: 520, film: 600, asym: 1, absorber: 'on',
  laser: 640, drift: 20, pasym: 1, homing: 'off',
  n: 20, model: 'third', prec: 0.4,
};
let v, im, best, sc, scR, lUsed, cs, ov, res;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 640; screenCanvas.height = 400;
const waferCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, waferCanvas });
window.__dbg = { S, V };
cs = fieldCentres();

const CH = 'Overlay · Archer 800 · ATL100';
const steps = [
  {
    short: 'Why', chapter: CH,
    title: 'Each layer must land on the one below',
    sub: 'A chip is built from dozens of patterned layers, each exposed separately. Overlay is how far one layer sits from where it should be on the layer below. At today’s pitches a few nanometres decide whether a via lands on its line, misses it, or touches the neighbour.',
    prompt: 'Slide the <b>overlay error</b> and watch the via drift off its copper line.',
    cam: [[58, 52, 92], [0, 14, 0]],
    head: 'imaging',
  },
  {
    short: 'Imaging', chapter: CH,
    title: 'Look at two gratings and compare their centres',
    sub: 'Imaging overlay puts a target in the scribe line: a grating in the layer below and one in the resist above. A microscope images both, and the shift between their centres is the overlay. The buried grating is seen through films that hide it at some wavelengths, so KLA lets the Archer 800 tune the wavelength per layer with nanometre-level resolution.',
    prompt: 'Sweep the <b>wavelength</b> and watch the buried grating fade in and out. Change the <b>film</b>, then press <b>Optimise λ</b>.',
    cam: [[-44, 34, 58], [-6, 13, 0]],
    head: 'imaging',
  },
  {
    short: 'Scatter', chapter: CH,
    title: 'Read overlay from diffracted light',
    sub: 'Scatterometry overlay stacks two gratings directly on top of each other. Any shift makes the +1 and −1 diffraction orders unequal. Two pads with a known ±d offset calibrate the signal. How strongly the signal responds (K) swings with wavelength. Near a zero of K, tiny process asymmetries swamp it. KLA’s ATL100 uses a tunable laser with 1 nm resolution and real-time Homing to stay accurate as the process varies.',
    prompt: 'Put the <b>laser</b> on a peak of K, then add <b>stack drift</b>. Watch the error grow, then switch <b>Homing</b> on.',
    cam: [[-42, 30, 56], [-6, 11, 0]],
    head: 'scatter',
  },
  {
    short: 'Correct', chapter: CH,
    title: 'Measure enough fields to steer the scanner',
    sub: 'The overlay map feeds back to the lithography scanner, which corrects shift, rotation, magnification and higher-order shapes on the next lot. A high-order model needs more measured fields, and more fields cost time. KLA says the Archer 800 supports increased sampling for high-order scanner corrections.',
    prompt: 'Change the number of <b>fields measured</b> and the correction <b>model</b>. Is the residual small enough for the via from step 1?',
    cam: [[34, 86, 74], [0, WZ, 0]],
    head: 'imaging',
  },
];
let head = 'imaging';
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i, s) => {
    head = s.head;
    const show = [['imaging', 'wafer', 'console'], ['imaging', 'wheel'], ['scatter', 'laser'], ['wafer']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    changed();
  },
});

function bindSeg(name) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; sync(); changed(); });
  sync();
}
['absorber', 'homing', 'model'].forEach(bindSeg);
for (const id of ['ov', 'lnm', 'film', 'asym', 'laser', 'drift', 'pasym', 'n', 'prec']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
$('opt').addEventListener('click', (e) => { e.preventDefault(); state.lnm = best.lnm; $('lnm').value = state.lnm; changed(); });

const nm = (x, d = 2) => (Number.isFinite(x) ? `${x.toFixed(d)} nm` : '—');

function changed() {
  v = viaLanding(state.ov);
  const io = { filmNm: state.film, asymNm: state.asym, absorber: state.absorber === 'on' };
  im = imaging({ ...io, lnm: state.lnm });
  best = bestImagingWavelength(io);
  const stack = STACK0 + state.drift;
  lUsed = state.homing === 'on' ? homed(state.laser, stack, STACK0) : state.laser;
  const so = { stackNm: stack, ovNm: 3, asym: state.pasym };
  sc = scatter({ ...so, lnm: lUsed });
  scR = scatter({ stackNm: STACK0, ovNm: 3, asym: state.pasym, lnm: state.laser });
  ov = trueOverlay(cs, {});
  res = correct(cs, ov, { n: state.n, model: state.model, precNm: state.prec });

  $('v-ov').textContent = `${state.ov.toFixed(1)} nm`;
  drawVia($('via'), { ov: state.ov, v });
  $('r-area').textContent = `${Math.round(v.area * 100)} %`;
  $('r-area').className = v.area > 0.7 ? 'good' : 'bad';
  $('r-gap').textContent = nm(v.gap, 1);
  $('r-gap').className = v.gap > 12 ? 'good' : 'bad';
  $('r-via').textContent = v.short ? 'short to neighbour' : v.open ? 'open / high resistance' : v.area > 0.7 ? 'good contact' : 'marginal';
  $('r-via').className = v.area > 0.7 ? 'good' : 'bad';

  $('v-lnm').textContent = `${state.lnm} nm`;
  $('v-film').textContent = `${state.film} nm`;
  $('v-asym').textContent = `${state.asym.toFixed(1)} nm`;
  drawTarget($('target'), { r: im, ov: 3 });
  drawImagingSweep($('isweep'), { o: io, lnm: state.lnm, best });
  $('r-cb').textContent = `${Math.round(im.cb * 100)} %`;
  $('r-cb').className = im.cb > 0.25 ? 'good' : 'bad';
  $('r-prec').textContent = nm(im.prec3s);
  $('r-inacc').textContent = nm(im.inacc);
  $('r-tmu').textContent = nm(im.tmu);
  $('r-tmu').className = im.tmu < 0.5 ? 'good' : 'bad';
  $('r-best').textContent = `${best.lnm} nm → ${nm(best.tmu)}`;

  $('v-laser').textContent = `${state.laser} nm`;
  $('v-drift').textContent = `${state.drift > 0 ? '+' : ''}${state.drift} nm`;
  $('v-pasym').textContent = state.pasym.toFixed(1);
  drawScatterSweep($('ssweep'), { o: so, lRecipe: state.laser, lUsed });
  $('r-lused').textContent = `${lUsed} nm${state.homing === 'on' && lUsed !== state.laser ? ' (homed)' : ''}`;
  $('r-K').textContent = sc.K.toFixed(2);
  $('r-K').className = Math.abs(sc.K) > 0.5 ? 'good' : 'bad';
  $('r-serr').textContent = nm(sc.err);
  $('r-serr').className = Math.abs(sc.err) < 0.3 ? 'good' : 'bad';
  $('r-sprec').textContent = nm(sc.prec3s);
  $('r-scen').textContent = nm(scR.err);

  $('v-n').textContent = `${state.n} of ${cs.length}`;
  $('v-prec').textContent = `${state.prec.toFixed(2)} nm`;
  drawMap($('map'), { cs, ov, res });
  $('r-raw').textContent = nm(m3s(ov), 1);
  $('r-res').textContent = res.ok ? nm(res.m3s, 1) : 'too few fields for this model';
  $('r-res').className = res.ok && res.m3s < 2 ? 'good' : 'bad';
  const tp = wph(state.n);
  $('r-wph').textContent = tp.toFixed(0);
  const vr = viaLanding(res.ok ? res.m3s : 20);
  $('r-vres').textContent = res.ok ? `${Math.round(vr.area * 100)} % contact` : '—';
  $('r-vres').className = res.ok && vr.area > 0.7 ? 'good' : 'bad';

  // 3D
  S.G.imaging.visible = head === 'imaging';
  S.G.scatter.visible = head === 'scatter';
  const col = lambdaColor(head === 'scatter' ? lUsed : story.index === 1 ? state.lnm : 560);
  S.beamMat.color.copy(col);
  S.spot.material.color.copy(col);
  S.illum.visible = head === 'imaging';
  S.laser.visible = head === 'scatter';
  for (const m of S.mats.get('wheel_filter') || []) m.emissive.copy(col);
  drawWafer(); drawScreen();
}

function drawWafer() {
  const c = waferCanvas, W = 1024;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#1d2a44'; g.fillRect(0, 0, W, W);
  const s = W / 300, sampled = new Set(res.sites);
  cs.forEach(([x, y], i) => {
    const px = W / 2 + x * s, py = W / 2 - y * s;
    g.fillStyle = '#2a4a7a'; g.fillRect(px - 12.5 * s, py - 16 * s, 25 * s, 32 * s);
    g.fillStyle = sampled.has(i) && story.index === 3 ? '#5fd3ff' : 'rgba(255,179,92,0.7)';
    g.fillRect(px + 11 * s, py - 1.2 * s, 2.2 * s, 2.4 * s);   // overlay target in the scribe line
  });
  S.waferTex.needsUpdate = true;
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText(head === 'scatter' ? 'ATL100 · SCATTEROMETRY OVERLAY' : 'ARCHER 800 · IMAGING OVERLAY', 22, 40);
  const m = document.createElement('canvas');
  drawMap(m, { cs, ov, res, w: 330, h: 330 });
  g.drawImage(m, 10, 60, 330, 330);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['FIELDS', `${res.sites.length}`], ['MODEL', state.model === 'third' ? '3RD ORDER' : 'LINEAR'], ['RESIDUAL', res.ok ? `${res.m3s.toFixed(1)} nm` : '—'], ['WPH', wph(state.n).toFixed(0)]]
    .forEach(([k, val], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 380, 100 + i * 64); g.fillStyle = '#e8ebf0'; g.fillText(val, 380, 126 + i * 64); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: the stage hops from target to target ----------
let clock = 0, hop = 0, from = [0, 0], to = [0, 0];
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const period = 1.6, ph = (clock % period) / period;
  const k = Math.floor(clock / period);
  if (k !== hop) {
    hop = k;
    const list = res.sites.length ? res.sites : [0];
    const f = cs[list[k % list.length]];
    from = to;
    to = [-(f[0] + 12) / 10, (f[1]) / 10];       // target sits at the field's right scribe line; 1 unit = 10 mm
  }
  const e = ph < 0.4 ? (ph / 0.4) ** 2 * (3 - 2 * ph / 0.4) : 1;
  S.G.stage_x.position.x = from[0] + (to[0] - from[0]) * e;
  S.G.stage_y.position.z = from[1] + (to[1] - from[1]) * e;
  const measuring = ph > 0.45;
  S.beamMat.opacity = measuring ? 0.5 : 0.08;
  S.spot.material.opacity = measuring ? 0.9 : 0.1;
  if (S.G.wheel) S.G.wheel.rotation.x += dt * (story.index === 1 ? 0.2 : 0.6);
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
