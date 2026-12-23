import * as THREE from 'three';
import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { evaluate, minSize, doseNeeded, binning, SHRINK_LIMIT, NA_COLLECT } from './model.js';
import { buildScene, WZ, R, LD, PUPIL_R } from './scene.js';
import { drawPupil, drawDose, drawBins } from './charts.js';
import { drawWaferMap } from '../bbp/charts.js';
import { N_DIE, drawStatus, scanKey, serpentine, screenCanvas as makeScreen, drawConsole, screenCam } from '../bbp/wafer.js';

const $ = (id) => document.getElementById(id);
const rad = (d) => (d * Math.PI) / 180;

const state = { inc: 70, pitch: 400, filter: 'on', size: 24, dose: 1, sensor: 'new', cls: 'deep', cut: 2 };
const params = () => ({ pitchNm: state.pitch, incDeg: state.inc, dose: state.dose, sizeNm: state.size, filter: state.filter === 'on', newSensor: state.sensor === 'new' });
let res;

// ---------- viewer ----------
const V = createViewer($('app'), { fov: 30 });
V.rim.intensity = 0.2;
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = makeScreen();
const waferCanvas = document.createElement('canvas');
waferCanvas.width = waferCanvas.height = 512;
drawStatus(waferCanvas, null);
const pupilCanvas = document.createElement('canvas');
pupilCanvas.width = 1024; pupilCanvas.height = 1024;
const S = await buildScene(V.scene, { screenCanvas, waferCanvas, pupilCanvas, keyLight: V.key });
window.__dbg = { S, V };

let mode = 'scan';
const CH = 'Laser scanning · Voyager / Puma';
const steps = [
  {
    short: 'Load', chapter: CH,
    title: 'Catch it while it is still resist',
    sub: 'Right after the EUV exposure is developed, the pattern exists only in soft photoresist. A defect found now can be reworked: strip the resist and expose again. After etch it is cut into the wafer for good. KLA\'s Voyager 1035 is built for this after-develop check.',
    prompt: 'Drag to look around. The laser comes in low from the side; the objective looks straight down.',
    cam: [[52, 56, 106], [-4, 18, 3]],
    enter: () => { mode = 'scan'; },
  },
  {
    short: 'Oblique', chapter: CH,
    title: 'Light from the side, look from above',
    sub: 'A smooth wafer reflects the laser like a mirror. If that reflection enters the objective, it floods the sensor. Tilt the laser far enough and the mirror beam misses the lens: only light scattered by a defect, or by the pattern, is collected. This is dark-field inspection.',
    prompt: 'Lower the <b>laser incidence</b> below about 37° and watch the mirror beam land inside the pupil.',
    cam: [[-1, 18, 62], [0, 14.5, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Filter', chapter: CH,
    title: 'Block the pattern, keep the defect',
    sub: 'A repeating pattern is a diffraction grating: it only sends light into a few sharp directions, its diffraction orders. In the Fourier plane above the objective those become bright dots, and a mask can block exactly them. A random defect scatters everywhere, so most of its light gets past.',
    prompt: 'Turn the <b>Fourier filter</b> off and on, then change the <b>pitch</b>: fine patterns send no orders into the lens at all.',
    cam: [[7, 33, 29], [0, 20.5, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Dose', chapter: CH,
    title: 'Be gentle with the resist',
    sub: 'More laser light gives more signal, but EUV resist shrinks and can be damaged by the light that inspects it. KLA\'s new sensors catch 30 % more of the photons (quantum efficiency), so the same defect is caught at a lower dose, which also means a faster scan.',
    prompt: 'Find the lowest <b>dose</b> that still catches the defect, then switch the <b>sensor</b>.',
    cam: [[-14, 14, 27], [-2, 9, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Sort', chapter: CH,
    title: 'Sort real defects from nuisance',
    sub: 'Even with filtering, the scan flags many events that are harmless pattern noise. KLA\'s DefectWise deep learning scores each event; a better classifier pulls the two populations apart, so fewer real defects are lost for the same amount of nuisance.',
    prompt: 'Move the <b>cut</b>, then compare <b>rule-based</b> with <b>deep learning</b>.',
    cam: screenCam(S.G),
    enter: () => { mode = 'scan'; },
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['wafer', 'stage', 'laser', 'obj', 'sensor'], ['laser', 'dump', 'obj'], ['fourier', 'orders'], ['laser', 'wafer'], []][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    changed();
  },
});

// ---------- controls ----------
function bindSeg(name) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; sync(); changed(); });
  sync();
}
['filter', 'sensor', 'cls'].forEach(bindSeg);
for (const id of ['inc', 'pitch', 'size', 'cut']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const doseTo = (v) => 0.1 * 40 ** (v / 1000);          // 0.1 .. 4
$('dose-s').value = (Math.log(state.dose / 0.1) / Math.log(40)) * 1000;
$('dose-s').addEventListener('input', (e) => { state.dose = doseTo(+e.target.value); changed(); });

// 40 real defects over the wafer [assumed population]
const population = (() => {
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 40 }, () => { const a = rnd() * 7, r = Math.sqrt(rnd()) * 0.92; return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: rnd() }; });
})();
const NUIS_EVENTS = 3000;   // candidate pattern-noise events per wafer before classification [assumed]

// ---------- live sync ----------
const fmtDose = (d) => (Number.isFinite(d) ? `${d.toFixed(2)}×` : 'not reachable');
let bin;
function changed() {
  const p = params();
  res = evaluate(p);
  bin = binning({ cut: state.cut, deep: state.cls === 'deep' });

  $('v-inc').textContent = `${state.inc}°`;
  $('v-pitch').textContent = `${state.pitch} nm`;
  $('v-size').textContent = `${state.size} nm`;
  $('v-dose').textContent = `${state.dose.toFixed(2)}×`;
  $('v-cut').textContent = state.cut.toFixed(1);

  const specAngle = Math.asin(NA_COLLECT) * 180 / Math.PI;
  $('r-T0').textContent = `${res.T.toFixed(0)} s + 20 s handling`;
  $('r-wph0').textContent = res.wph.toFixed(0);
  $('r-spec').textContent = res.specIn ? `in lens (<${specAngle.toFixed(0)}°)` : 'misses lens';
  $('r-spec').className = res.specIn ? 'bad' : 'good';
  $('r-ord').textContent = `${res.coll.length}${res.coll.length && state.filter === 'on' ? ' · masked' : ''}`;
  $('r-ord').className = res.coll.length && state.filter !== 'on' ? 'bad' : 'good';
  $('r-snr').textContent = res.snr.toFixed(1);
  $('r-snr').className = res.caught ? 'good' : 'bad';
  const ms = minSize(p);
  $('r-min').textContent = $('r-min0').textContent = Number.isFinite(ms) ? `${ms.toFixed(0)} nm` : '> 200 nm';
  drawPupil($('pupil'), { res, filter: state.filter === 'on' });
  drawPupil(pupilCanvas, { res, filter: state.filter === 'on', w: 1024, raw: true, labels: false, fill: 3 / PUPIL_R });
  S.pupilTex.needsUpdate = true;

  $('r-snr3').textContent = res.snr.toFixed(1);
  $('r-snr3').className = res.caught ? 'good' : 'bad';
  $('r-shrink').textContent = `${res.shrink.toFixed(2)} / ${SHRINK_LIMIT} nm`;
  $('r-shrink').className = res.damage ? 'bad' : 'good';
  $('r-need-old').textContent = fmtDose(doseNeeded({ ...p, newSensor: false }));
  $('r-need-new').textContent = fmtDose(doseNeeded({ ...p, newSensor: true }));
  $('r-wph').textContent = res.wph.toFixed(0);
  drawDose($('dose'), { p });

  $('r-nuis').textContent = `${Math.round(bin.nuisanceKept * NUIS_EVENTS)} of ${NUIS_EVENTS}`;
  $('r-nuis').className = bin.nuisanceKept * NUIS_EVENTS > 150 ? 'bad' : 'good';
  const lost = Math.round(bin.doiLost * population.length);
  $('r-lost').textContent = `${lost} of ${population.length}`;
  $('r-lost').className = lost > 4 ? 'bad' : 'good';
  drawBins($('bins'), { dprime: bin.dprime, cut: state.cut });

  // beams follow the incidence angle
  const i = rad(state.inc);
  const hx = -LD * Math.sin(i), hy = WZ + LD * Math.cos(i);
  S.G.laser.position.set(hx, hy, 0);
  S.G.laser.rotation.set(0, 0, -(Math.PI / 2 - i));
  S.G.dump.position.set(LD * 0.7 * Math.sin(i), WZ + LD * 0.7 * Math.cos(i), 0);
  S.G.dump.rotation.set(0, 0, Math.PI / 2 - i);
  S.G.dump.visible = !res.specIn;
  S.L.dump.visible = !res.specIn;
  const spot = new THREE.Vector3(0, WZ + 0.02, 0);
  S.setBeam(S.incident, new THREE.Vector3(hx + 3.4 * Math.sin(i), hy - 3.4 * Math.cos(i), 0), spot);
  const sl = res.specIn ? 2.4 / Math.cos(i) : LD * 0.7 - 0.5;
  S.setBeam(S.specular, spot, new THREE.Vector3(sl * Math.sin(i), WZ + sl * Math.cos(i), 0));
  S.specular.material.opacity = res.specIn ? 0.9 : 0.55;
  S.L.laser.position.set(hx - 4, hy + 4, 0);
  S.L.dump.position.set(LD * 0.7 * Math.sin(i) + 2, WZ + LD * 0.7 * Math.cos(i) + 3.5, 0);
  // what reaches the sensor: defect light (green) plus pattern/specular background
  const filter = state.filter === 'on';
  S.setRays(res.ord, NA_COLLECT, filter);
  const sig = Math.min(1, Math.log10(1 + res.S) / 4.5);
  S.cone.material.opacity = 0.02 + 0.07 * sig;
  S.relay.material.opacity = (0.02 + 0.07 * sig) * (1 - res.blockedShare);
  S.spot.scale.setScalar(1.4 + 0.5 * Math.sqrt(state.dose));

  drawScreen();
}

let lastKey = null;
function redrawWafer(scan) {
  const key = scanKey(scan);
  if (key === lastKey) return;
  lastKey = key;
  drawStatus(waferCanvas, scan);
  S.wafer.tex.needsUpdate = true;
}

const mapCanvas = document.createElement('canvas');
function drawScreen() {
  const found = population.map((d) => ({ ...d, caught: d.z >= bin.doiLost }));
  drawWaferMap(mapCanvas, { found, nuisance: bin.nuisanceKept * NUIS_EVENTS, w: 690, h: 690, dot: 2.4, bg: '#081019' });
  const lost = Math.round(bin.doiLost * population.length), nk = Math.round(bin.nuisanceKept * NUIS_EVENTS);
  drawConsole(screenCanvas, 'VOYAGER · EUV RESIST', [
    ['REAL DEFECTS KEPT', `${population.length - lost} / ${population.length}`, lost > 4 ? '#ff6b8a' : '#6dffb0'],
    ['NUISANCE ON THE MAP', nk.toLocaleString('en-US'), nk > 150 ? '#ff6b8a' : '#6dffb0'],
    ['CLASSIFIER', state.cls === 'deep' ? 'DefectWise' : 'rule-based'],
    ['DOSE', `${state.dose.toFixed(2)}×`, res.damage ? '#ff6b8a' : '#f1f4f8'],
    ['WAFERS / HOUR', res.wph.toFixed(0)],
  ], 'after-develop check').drawImage(mapCanvas, 70, 96, 690, 690);
  S.screenTex.needsUpdate = true;
}

// ---------- animation: serpentine scan under the fixed spot ----------
let clock = 0;
const SCAN_S = 20;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  let x, z, scan = null;
  if (mode === 'scan') {
    const t = (clock % (SCAN_S + 2)) / SCAN_S;
    const p = serpentine(t);
    if (t < 1) scan = p;
    x = -p.x * R; z = -p.z * R;
  } else { x = Math.sin(clock * 0.6) * 1.2; z = 0; }
  S.G.stage_x.position.x = x;
  S.G.stage_y.position.z = z;
  redrawWafer(scan);
  if (story.index === 0) $('r-done').textContent = scan ? `row ${scan.row + 1} of ${N_DIE}` : 'done, next wafer';
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
