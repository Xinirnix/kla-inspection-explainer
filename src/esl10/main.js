import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { evaluate, pareto, SNR_MIN, REVIEW_PER_H } from './model.js';
import { buildScene, WZ } from './scene.js';
import { drawSection, drawChannels, drawCoverage, drawPareto } from './charts.js';
import { drawStatus, screenCanvas as makeScreen, drawConsole, screenCam } from '../bbp/wafer.js';

const $ = (id) => document.getElementById(id);
const state = { E: 3, I: 2, defect: 'particle', depth: 2000, size: 20, pix: 5, rate: 100, yellowstone: 'on', simul: 'on', n: 200, smart: 'on' };
const params = () => ({ E: state.E, I: state.I, pix: state.pix, rateMHz: state.rate, defect: state.defect, size: state.size, depth: state.depth, yellowstone: state.yellowstone === 'on', simul: state.simul === 'on' });
let res, par;

const V = createViewer($('app'), { fov: 30 });
V.rim.intensity = 0.2;
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = makeScreen();
const waferCanvas = document.createElement('canvas');
waferCanvas.width = waferCanvas.height = 512;
drawStatus(waferCanvas, null);
const S = await buildScene(V.scene, { screenCanvas, waferCanvas, keyLight: V.key });
window.__dbg = { S, V };

const CH = 'E-beam · eSL10 / eDRX';
const steps = [
  {
    short: 'Vacuum', chapter: CH,
    title: 'When light is not enough, use electrons',
    sub: 'Optical inspectors scan a whole wafer in minutes, but some defects are too small, or sit at the bottom of holes microns deep. An electron beam has a wavelength thousands of times shorter than light. It needs a vacuum, so the wafer enters through a load lock.',
    prompt: 'Change the <b>landing energy</b>: faster electrons have an even shorter wavelength. Chamber and column are drawn cut open.',
    cam: [[56, 62, 120], [-7, 25, 2]],
  },
  {
    short: 'Beam', chapter: CH,
    title: 'Focus the beam: energy and current',
    sub: 'Magnetic lenses focus electrons from the gun to a spot of a few nanometres. More current gives more signal but a larger spot. Higher landing energy sharpens the spot but sends electrons deeper into the wafer. KLA says the eSL10 has the industry’s highest landing energy and high current density in a small spot.',
    prompt: 'Raise the <b>landing energy</b> and watch the electrons’ range grow in the cross-section; raise the <b>current</b> and watch the spot grow.',
    cam: [[18, 38, 88], [0, 31, 0]],
  },
  {
    short: 'Signals', chapter: CH,
    title: 'See the surface and the bottom of a hole',
    sub: 'Low-energy secondary electrons show the surface, but cannot climb out of a deep, narrow hole. Back-scattered electrons from a high-energy beam can. Simul-6 records surface, topography, material contrast and deep-trench signals at once, so each defect type shows up in the signal that suits it.',
    prompt: 'Pick <b>Hole bottom</b>, then raise the <b>landing energy</b> until the deep-trench signal turns green. Try deeper holes, like 3D NAND.',
    cam: [[4.5, 13, 17], [0, 11, 0]],
  },
  {
    short: 'Speed', chapter: CH,
    title: 'Electrons are slow',
    sub: 'Every pixel needs enough electrons, one after another. Even with Yellowstone scanning, modelled here as a stage that keeps moving instead of stopping for each field [assumed], e-beam covers square millimetres per hour where optics covers whole wafers. So e-beam goes where optical inspection or design data point it: hotspots.',
    prompt: 'Make the <b>pixel</b> bigger or the <b>pixel rate</b> faster and watch the defect fade; switch <b>Yellowstone</b> and <b>Simul-6</b> off to see what they save.',
    cam: [[22, 26, 38], [0, 10.5, 0]],
  },
  {
    short: 'Review', chapter: CH,
    title: 'Review: what are the defects?',
    sub: 'An optical inspector flags thousands of candidates but cannot say what they are. An e-beam review tool like the eDRX1 drives to a sample of them, takes sharp images and classifies each one. The result is a pareto: which defect type to fix first. DualSENS links it to the 39xx/29xx.',
    prompt: 'Review more <b>defects</b> and watch the error bars shrink; compare <b>rule-based</b> and <b>machine-learning</b> classification.',
    cam: screenCam(S.G),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['chamber', 'loadlock', 'gun', 'wafer', 'column'], ['gun', 'lens', 'obj'], ['obj', 'det', 'spot'], ['wafer', 'obj'], []][i];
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
['defect', 'yellowstone', 'simul', 'smart'].forEach(bindSeg);
for (const id of ['depth', 'size', 'pix', 'rate']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const logSlider = (id, lo, hi) => {
  const to = (v) => lo * (hi / lo) ** (v / 1000);
  $(id).value = (Math.log(state[id] / lo) / Math.log(hi / lo)) * 1000;
  $(id).addEventListener('input', (e) => { state[id] = to(+e.target.value); changed(); });
};
logSlider('E', 0.3, 30);    // keV [assumed range]
logSlider('I', 0.1, 20);    // nA [assumed range]
logSlider('n', 20, 2000);

const fmtNm = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} µm` : `${v.toFixed(v < 10 ? 1 : 0)} nm`);
const fmtE = (E) => (E < 1 ? `${(E * 1000).toFixed(0)} eV` : `${E.toFixed(E < 10 ? 1 : 0)} keV`);

function changed() {
  const p = params();
  res = evaluate(p);
  par = pareto({ n: Math.round(state.n), smart: state.smart === 'on' });

  $('v-E').textContent = fmtE(state.E);
  $('v-I').textContent = `${state.I.toFixed(state.I < 1 ? 2 : 1)} nA`;
  $('v-depth').textContent = fmtNm(state.depth);
  $('v-size').textContent = `${state.size} nm`;
  $('v-pix').textContent = `${state.pix} nm`;
  $('v-rate').textContent = `${state.rate} MHz`;
  $('v-n').textContent = Math.round(state.n);

  $('r-lam0').textContent = `${(res.lambda * 1000).toFixed(1)} pm`;
  $('r-ratio').textContent = `${(Math.round(205 / res.lambda / 100) * 100).toLocaleString('en-US')}×`;
  $('r-lam').textContent = `${(res.lambda * 1000).toFixed(1)} pm`;
  $('r-spot').textContent = fmtNm(res.d);
  $('r-range').textContent = fmtNm(res.R);
  $('r-N').textContent = res.N.toFixed(0);
  drawSection($('section'), { res, p });

  drawChannels([0, 1, 2, 3].map((k) => $(`ch${k}`)), { res, p });
  $('r-best').textContent = `${res.best.label} · SNR ${res.best.snr.toFixed(1)}`;
  $('r-caught').textContent = res.caught ? 'CAUGHT' : `MISSED (needs SNR ${SNR_MIN})`;
  $('r-caught').className = res.caught ? 'good' : 'bad';

  drawCoverage($('cover'), { res });
  $('r-scans').textContent = res.scans === 1 ? '1 (all signals together)' : `${res.scans} (one per signal)`;
  const hrs = res.waferHours;
  $('r-wafer').textContent = hrs > 24 * 365 ? `${(hrs / 24 / 365).toFixed(1)} years` : hrs > 48 ? `${(hrs / 24).toFixed(0)} days` : `${hrs.toFixed(0)} h`;
  $('r-wafer').className = 'bad';

  drawPareto($('pareto'), { par });
  const mins = par.hours * 60;
  $('r-rtime').textContent = mins < 90 ? `${mins.toFixed(0)} min at ${REVIEW_PER_H}/h` : `${par.hours.toFixed(1)} h at ${REVIEW_PER_H}/h`;
  $('r-acc').textContent = `${(par.acc * 100).toFixed(0)} %`;
  const br = par.classes.find((c) => c.key === 'bridge');
  $('r-bridge').textContent = `${(br.seen * 100).toFixed(0)} ± ${(br.err * 100).toFixed(0)} % · true ${(br.f * 100).toFixed(0)}`;

  // 3D: spot grows with current, beam brighter with current
  S.spot.scale.setScalar(0.5 + res.d / 7);
  const bright = Math.log10(state.I / 0.1) / Math.log10(200);      // 0..1 over the current range
  S.beamCore.material.opacity = 0.3 + 0.7 * bright;
  S.beamSleeve.material.opacity = 0.06 + 0.24 * bright;
  drawScreen();
}

const paretoCanvas = document.createElement('canvas');
function drawScreen() {
  drawPareto(paretoCanvas, { par, w: 780, h: 670, k: 2.4 });
  const mins = par.hours * 60;
  drawConsole(screenCanvas, 'eDRX · REVIEW PARETO', [
    ['DEFECTS REVIEWED', Math.round(state.n).toLocaleString('en-US')], ['CLASSIFIER', state.smart === 'on' ? 'ML' : 'rules'],
    ['ACCURACY', `${(par.acc * 100).toFixed(0)} %`, state.smart === 'on' ? '#6dffb0' : '#ffb35c'], ['REVIEW TIME', mins < 90 ? `${mins < 10 ? mins.toFixed(1) : mins.toFixed(0)} min` : `${par.hours.toFixed(1)} h`],
  ]).drawImage(paretoCanvas, 28, 108, 780, 670);
  S.screenTex.needsUpdate = true;
}

// ---------- animation ----------
let clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  let x = 0, z = 0;
  const i = story.index;
  if (i === 0) {
    // wafer travels in from the load lock, then sits under the column
    const t = (clock % 10) / 10;
    const u = Math.min(1, t * 2.5);
    x = (1 - u * u * (3 - 2 * u)) * -14; z = 0;
  } else if (i === 3) {
    // swaths over a small area: continuous (Yellowstone) or move-stop-acquire
    const sp = 1.5;
    let u = (clock * 0.35) % 2; u = u > 1 ? 2 - u : u;
    if (state.yellowstone !== 'on') { const q = Math.floor(u * 8); const f = u * 8 - q; u = (q + Math.min(1, f * 3)) / 8; }
    x = (u - 0.5) * 2 * sp; z = Math.sin(clock * 0.2) * 0.8;
  } else { x = Math.sin(clock * 0.5) * 0.4; }
  S.G.stage_x.position.x = x;
  S.G.stage_y.position.z = z;

  // signal electrons: short arcs from the spot up and out to the detector ring
  const pos = S.sig.geometry.attributes.position;
  const strength = Math.min(1, 0.3 + state.I / 6);
  S.sigState.forEach((s, k) => {
    s.t += dt * (1.2 + (k % 5) * 0.2);
    if (s.t > 1) { s.t -= 1; s.a = Math.random() * 7; s.r = 1 + Math.random() * 1.6; }
    const r = s.r * s.t, y = WZ + 0.05 + 2 * Math.sin(s.t * Math.PI * 0.5);
    pos.setXYZ(k, Math.cos(s.a) * r, k / S.sigState.length < strength ? y : -100, Math.sin(s.a) * r);
  });
  pos.needsUpdate = true;
  S.sig.visible = i >= 1 && i <= 3;
  // electrons on their way down, faster after the gun
  const dp = S.down.geometry.attributes.position, n = dp.count;
  for (let k = 0; k < n; k++) dp.setXYZ(k, 0, WZ + S.CATHODE * (1 - ((k / n + clock * 0.35) % 1)), 0);
  dp.needsUpdate = true;
  S.source.material.opacity = 0.7 + 0.15 * Math.sin(clock * 7);
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
