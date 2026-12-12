import * as THREE from 'three';
import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { evaluate, minSize, doseNeeded, binning, SHRINK_LIMIT, NA_COLLECT } from './model.js';
import { buildScene, WZ, R, LD } from './scene.js';
import { drawPupil, drawDose, drawBins } from './charts.js';
import { drawWaferMap } from '../bbp/charts.js';

const $ = (id) => document.getElementById(id);
const rad = (d) => (d * Math.PI) / 180;

const state = { inc: 70, pitch: 400, filter: 'on', size: 24, dose: 1, sensor: 'new', cls: 'deep', cut: 2 };
const params = () => ({ pitchNm: state.pitch, incDeg: state.inc, dose: state.dose, sizeNm: state.size, filter: state.filter === 'on', newSensor: state.sensor === 'new' });
let res;

// ---------- viewer ----------
const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 640; screenCanvas.height = 400;
const waferCanvas = document.createElement('canvas');
drawWaferMap(waferCanvas, { found: [], nuisance: 0, w: 1024, h: 1024, scanned: 1 });
const pupilCanvas = document.createElement('canvas');
pupilCanvas.width = 512; pupilCanvas.height = 512;
const S = await buildScene(V.scene, { screenCanvas, waferCanvas, pupilCanvas });
window.__dbg = { S, V };

let mode = 'scan';
const CH = 'Laser scanning · Voyager / Puma';
const steps = [
  {
    short: 'Load', chapter: CH,
    title: 'Catch it while it is still resist',
    sub: 'Right after the EUV exposure is developed, the pattern exists only in soft photoresist. A defect found now can be reworked: strip the resist and expose again. After etch it is cut into the wafer for good. KLA\'s Voyager 1035 is built for this after-develop check.',
    prompt: 'Drag to look around. The laser comes in low from the side; the objective looks straight down.',
    cam: [[92, 78, 142], [6, 14, 0]],
    enter: () => { mode = 'scan'; },
  },
  {
    short: 'Oblique', chapter: CH,
    title: 'Light from the side, look from above',
    sub: 'A smooth wafer reflects the laser like a mirror. If that reflection enters the objective, it floods the sensor. Tilt the laser far enough and the mirror beam misses the lens: only light scattered by a defect, or by the pattern, is collected. This is dark-field inspection.',
    prompt: 'Lower the <b>laser incidence</b> below about 37° and watch the mirror beam land inside the pupil.',
    cam: [[-2, 24, 84], [3, 14, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Filter', chapter: CH,
    title: 'Block the pattern, keep the defect',
    sub: 'A repeating pattern is a diffraction grating: it only sends light into a few sharp directions, its diffraction orders. In the Fourier plane above the objective those become bright dots, and a mask can block exactly them. A random defect scatters everywhere, so most of its light gets past.',
    prompt: 'Turn the <b>Fourier filter</b> off and on, then change the <b>pitch</b>: fine patterns send no orders into the lens at all.',
    cam: [[9, 38, 17], [1, 21, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Dose', chapter: CH,
    title: 'Be gentle with the resist',
    sub: 'More laser light gives more signal, but EUV resist shrinks and can be damaged by the light that inspects it. KLA\'s new sensors catch 30 % more of the photons (quantum efficiency), so the same defect is caught at a lower dose, which also means a faster scan.',
    prompt: 'Find the lowest <b>dose</b> that still catches the defect, then switch the <b>sensor</b>.',
    cam: [[-26, 16, 30], [-3, 8, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Sort', chapter: CH,
    title: 'Sort real defects from nuisance',
    sub: 'Even with filtering, the scan flags many events that are harmless pattern noise. KLA\'s DefectWise deep learning scores each event; a better classifier pulls the two populations apart, so fewer real defects are lost for the same amount of nuisance.',
    prompt: 'Move the <b>cut</b>, then compare <b>rule-based</b> with <b>deep learning</b>.',
    cam: [[34, 44, 124], [58, 16, 22]],
    enter: () => { mode = 'scan'; },
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['wafer', 'stage', 'laser', 'console', 'obj'], ['laser', 'dump', 'obj'], ['fourier', 'obj', 'sensor'], ['laser', 'wafer'], ['console', 'wafer']][i];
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
  $('r-spec').textContent = res.specIn ? `in lens (<${specAngle.toFixed(0)}°)` : 'misses lens';
  $('r-spec').className = res.specIn ? 'bad' : 'good';
  $('r-ord').textContent = `${res.coll.length}${res.coll.length && state.filter === 'on' ? ' · masked' : ''}`;
  $('r-ord').className = res.coll.length && state.filter !== 'on' ? 'bad' : 'good';
  $('r-snr').textContent = res.snr.toFixed(1);
  $('r-snr').className = res.caught ? 'good' : 'bad';
  const ms = minSize(p);
  $('r-min').textContent = Number.isFinite(ms) ? `${ms.toFixed(0)} nm` : '> 200 nm';
  drawPupil($('pupil'), { res, filter: state.filter === 'on' });
  drawPupil(pupilCanvas, { res, filter: state.filter === 'on', w: 512, raw: true, labels: false });
  S.pupilTex.needsUpdate = true;

  $('r-snr3').textContent = res.snr.toFixed(1);
  $('r-snr3').className = res.caught ? 'good' : 'bad';
  $('r-shrink').textContent = `${res.shrink.toFixed(2)} nm (limit ${SHRINK_LIMIT} nm)`;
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
  const spot = new THREE.Vector3(0, WZ + 0.02, 0);
  S.setBeam(S.incident, new THREE.Vector3(hx + 1.6 * Math.sin(i) * 2, hy - 1.6 * Math.cos(i) * 2, 0), spot);
  const sl = res.specIn ? 3.6 / Math.cos(i) : LD * 0.7 - 0.5;
  S.setBeam(S.specular, spot, new THREE.Vector3(sl * Math.sin(i), WZ + sl * Math.cos(i), 0));
  S.specular.material.opacity = res.specIn ? 0.9 : 0.45;
  S.L.laser.position.set(hx - 4, hy + 4, 0);
  S.L.dump.position.set(LD * 0.7 * Math.sin(i) + 2, WZ + LD * 0.7 * Math.cos(i) + 3.5, 0);
  // what reaches the sensor: defect light (green) plus pattern/specular background
  const bright = Math.min(1, Math.log10(1 + res.B) / 5);
  S.relay.material.color.setRGB(0.43 + 0.5 * bright, 1 - 0.3 * bright, 0.69 + 0.3 * bright);
  S.relay.material.opacity = 0.15 + 0.5 * bright;
  S.cone.material.opacity = 0.12 + Math.min(0.4, Math.log10(1 + res.S) * 0.1);
  S.spot.scale.setScalar(0.6 + 0.3 * state.dose);

  drawScreen();
  redrawWafer(1, true);
}

let lastScanned = -1;
function redrawWafer(scanned, force = false) {
  const q = Math.round(scanned * 50) / 50;
  if (q === lastScanned && !force) return;
  lastScanned = q;
  const show = story.index === 4 && q >= 1;
  const found = population.map((d) => ({ ...d, caught: d.z >= bin.doiLost }));
  drawWaferMap(waferCanvas, { found: show ? found : [], nuisance: show ? bin.nuisanceKept * NUIS_EVENTS : 0, w: 1024, h: 1024, scanned: q });
  S.waferTex.needsUpdate = true;
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText('VOYAGER · ADI · EUV RESIST', 22, 40);
  const m = document.createElement('canvas');
  const found = population.map((d) => ({ ...d, caught: d.z >= bin.doiLost }));
  drawWaferMap(m, { found, nuisance: bin.nuisanceKept * NUIS_EVENTS, w: 300, h: 300, dark: true });
  g.drawImage(m, 14, 70, 300, 300);
  g.font = '500 20px "IBM Plex Mono", monospace';
  const lost = Math.round(bin.doiLost * population.length);
  const nk = Math.round(bin.nuisanceKept * NUIS_EVENTS);
  [['DOSE', `${state.dose.toFixed(2)}x`, res.damage ? '#ff6b8a' : '#e8ebf0'], ['WPH', res.wph.toFixed(0), '#e8ebf0'],
    ['CLASSIFIER', state.cls === 'deep' ? 'DefectWise' : 'rules', '#e8ebf0'],
    ['DOI', `${population.length - lost} / ${population.length}`, lost > 4 ? '#ff6b8a' : '#6dffb0'], ['NUISANCE', String(nk), nk > 150 ? '#ff6b8a' : '#6dffb0']]
    .forEach(([k, v, c], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 340, 100 + i * 56); g.fillStyle = c; g.fillText(v, 340, 126 + i * 56); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: serpentine scan under the fixed spot ----------
let clock = 0;
const SCAN_S = 12, SWATHS = 9;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  let x, z, scanned;
  if (mode === 'scan') {
    const t = (clock % (SCAN_S + 2)) / SCAN_S;
    scanned = Math.min(1, t);
    const k = Math.min(SWATHS - 1, Math.floor(scanned * SWATHS));
    const u = scanned * SWATHS - k;
    const across = (k % 2 ? 1 - u : u) * 2 - 1;
    const yPos = (k / (SWATHS - 1)) * 2 - 1;
    const half = Math.sqrt(Math.max(0, 1 - yPos * yPos)) * R;
    x = -across * half; z = -yPos * R * 0.92;
  } else { x = Math.sin(clock * 0.6) * 1.2; z = 0; scanned = 1; }
  S.G.stage_x.position.x = x;
  S.G.stage_y.position.z = z;
  redrawWafer(scanned);
  // cut the column open on the Fourier step so the mask is visible
  const op = story.index === 2 ? 0.18 : 1;
  S.relay.visible = story.index !== 2;
  for (const key of ['column_', 'fourier_housing']) S.mats.get(key).forEach((m) => { m.opacity += (op - m.opacity) * Math.min(1, dt * 4); m.depthWrite = m.opacity > 0.9; });
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
