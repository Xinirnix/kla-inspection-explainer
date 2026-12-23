import * as THREE from 'three';
import '../shared/story.css';
import './style.css';
import { createViewer, createStory, glow } from '../shared/viewer.js';
import { inspect, minScanTime, LAYERS } from './model.js';
import { buildScene, bandColor, WZ, R } from './scene.js';
import { drawImage, drawProfile, drawWaferMap } from './charts.js';
import { drawStatus, scanKey, serpentine, screenCanvas as makeScreen, drawConsole, screenCam } from './wafer.js';

const $ = (id) => document.getElementById(id);

const state = {
  layer: 'poly', band: '245', na: 0.9, pitch: 60, defect: 'bridge', size: 30, pix: 30, scanS: 600, thr: 7,
};
const BANDS = ['205', '245', '290', '350', '420'];
let res, sweep = null;

const params = () => ({ ...state, lambda: +state.band });

// ---------- viewer ----------
const V = createViewer($('app'), { fov: 30 });
V.rim.intensity = 0.2;
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = makeScreen();
const waferCanvas = document.createElement('canvas');
waferCanvas.width = waferCanvas.height = 512;
drawStatus(waferCanvas, null);
const S = await buildScene(V.scene, { screenCanvas, waferCanvas, bands: BANDS.map(Number), keyLight: V.key });
window.__dbg = { S, V };

let mode = 'scan';
const steps = [
  {
    short: 'Load', chapter: 'Patterned wafer · 39xx / 29xx',
    title: 'Every die should look the same',
    sub: 'A patterned wafer carries hundreds of identical dies. KLA\'s 39xx and 29xx broadband plasma inspectors hunt for the yield-killing differences on ≤5 nm logic and leading-edge memory, fast enough to monitor production inline.',
    prompt: 'Switch the <b>layer</b>: metal, poly-Si gates and fragile EUV resist all reflect light differently.',
    cam: [[52, 56, 104], [-3, 19, 3]],
    enter: () => { mode = 'scan'; },
  },
  {
    short: 'Light', chapter: 'Patterned wafer · 39xx / 29xx',
    title: 'Light it with a broadband plasma',
    sub: 'A laser-sustained plasma glows across deep-UV to visible. KLA\'s 3935 / 3920 EP pick super-resolution deep-UV (SR-DUV) bands from it. A shorter wavelength and a higher NA shrink the optical spot, and each layer has its own best band.',
    prompt: 'Try the <b>wavelength bands</b> on <b>Poly-Si</b>: watch the spot size and the line contrast in the panel.',
    cam: [[-24, 38, 78], [-12.5, 28.5, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Compare', chapter: 'Patterned wafer · 39xx / 29xx',
    title: 'Compare die to die',
    sub: 'The lines are often too fine for the optics to resolve, yet a defect still changes the light. Subtract the neighbouring die and what is left is the defect, plus noise from photons and from tiny die-to-die edge roughness.',
    prompt: 'Shrink the <b>defect</b> until it sinks into the noise, then win it back with a shorter <b>band</b>, higher <b>NA</b> or smaller <b>pixels</b>.',
    // on wide screens the die images stand on the left, so the objective moves right
    cam: window.innerWidth > 1250 ? [[1, 14, 28], [-4.6, 9.2, 0]] : [[6, 14, 28], [0, 9.2, 0]],
    enter: () => { mode = 'park'; },
  },
  {
    short: 'Speed', chapter: 'Patterned wafer · 39xx / 29xx',
    title: 'Sensitivity costs time',
    sub: 'Smaller pixels and more photons find smaller defects, but every pixel on a 300 mm wafer must be read. A low threshold floods the map with noise hits (nuisance), a high one lets real defects slip. Candidates go on to e-beam review; KLA\'s DualSENS links the two.',
    prompt: 'Lower the <b>threshold</b> and watch nuisance explode; shrink the <b>pixel</b> and watch <b>wafers per hour</b> fall.',
    cam: screenCam(S.G),
    enter: () => { mode = 'scan'; },
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['wafer', 'stage', 'lamp', 'sensor'], ['lamp', 'wheel', 'split', 'sensor'], ['obj', 'spot'], []][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    changed();
  },
});

// ---------- controls ----------
function bindSeg(name, key) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[key]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[key] = b.dataset.v; sync(); changed(); });
  sync();
}
['layer', 'band', 'defect'].forEach((k) => bindSeg(k, k));
for (const id of ['na', 'pitch', 'size', 'pix', 'thr']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const scanTo = (v) => 60 * 50 ** (v / 1000);          // 60 s .. 3000 s
$('scan').value = (Math.log(state.scanS / 60) / Math.log(50)) * 1000;
$('scan').addEventListener('input', (e) => { state.scanS = scanTo(+e.target.value); changed(); });

// ---------- live sync ----------
const LAYER_TINT = { metal: 0xffc38a, poly: 0x9ab2ff, resist: 0xb8d68a };   // false colours, so the layers differ at a glance
const col = new THREE.Color();
let sweepTimer = 0;

function changed() {
  res = inspect(params());
  const lam = +state.band;
  col.copy(bandColor(lam));
  const beamCol = glow(col, 3);
  S.beams.forEach((b) => b.material.color.copy(beamCol));
  S.image.forEach((b) => b.material.color.copy(beamCol).lerp(new THREE.Color(3, 3, 3), 0.45));
  S.spot.material.color.copy(beamCol).lerp(new THREE.Color(3, 3, 3), 0.4);
  S.spot.scale.setScalar(0.7 + res.sigma / 45);          // follows the optical spot, hugely enlarged
  S.wafer.tint.set(LAYER_TINT[state.layer]);

  $('v-band').textContent = `${lam} nm`;
  $('v-na').textContent = state.na.toFixed(2);
  $('v-pitch').textContent = `${state.pitch} nm`;
  $('v-size').textContent = `${state.size} nm`;
  $('v-pix').textContent = `${state.pix} nm`;
  $('v-thr').textContent = `${state.thr.toFixed(1)} σ`;
  $('v-scan').textContent = `${res.T.toFixed(0)} s`;
  const tmin = minScanTime(state.pix);
  $('h-scan').textContent = tmin > state.scanS ? `held at ${tmin.toFixed(0)} s: ${state.pix} nm pixels can't be read faster [assumed rate]` : 'more time = more photons per pixel';

  $('r-band').textContent = `${lam} nm (${{ 205: 'SR-DUV', 245: 'DUV', 290: 'DUV+', 350: 'UV', 420: 'visible' }[state.band]})`;
  $('r-spot').textContent = `${res.sigma.toFixed(0)} nm · lines at ${state.pitch} nm pitch`;
  $('r-contrast').textContent = `${(res.contrast * 100).toFixed(0)} % (${LAYERS[state.layer].label})`;
  drawProfile($('profile'), { res, pitch: state.pitch });

  $('r-snr').textContent = res.snr.toFixed(1);
  $('r-snr').className = res.caught ? 'good' : 'bad';
  $('r-ph').textContent = Math.round(res.photons).toLocaleString('en-US');
  $('r-thr').textContent = `${state.thr.toFixed(1)} σ`;
  const W = window.innerWidth < 1250 ? 130 : 170;
  drawImage($('c-test'), { img: res.test.img, n: res.n, w: W, title: 'this die' });
  drawImage($('c-ref'), { img: res.ref.img, n: res.n, w: W, title: 'neighbour die' });
  drawImage($('c-diff'), { img: res.diff, n: res.n, w: W, signed: true, thr: state.thr, sd: res.sd, mark: res.caught ? '#6dffb0' : '#ff6b8a', title: 'difference' });
  $('c-verdict').textContent = res.caught ? `CAUGHT · SNR ${res.snr.toFixed(1)} ≥ ${state.thr.toFixed(1)}` : `MISSED · SNR ${res.snr.toFixed(1)} < ${state.thr.toFixed(1)}`;
  $('c-verdict').className = `verdict ${res.caught ? 'good' : 'bad'}`;

  $('r-T').textContent = `${res.T.toFixed(0)} s + 25 s handling`;
  $('r-wph').textContent = res.wph.toFixed(1);
  $('r-nuis').textContent = res.nuisance < 1 ? '< 1' : Math.round(res.nuisance).toLocaleString('en-US');
  $('r-nuis').className = res.nuisance > 500 ? 'bad' : 'good';

  // the size sweep for the wafer map is heavier: run it once the sliders rest
  clearTimeout(sweepTimer);
  sweepTimer = setTimeout(runSweep, 220);
}

// 36 real defects of the chosen type, sizes 8-70 nm spread over the wafer [assumed population]
const population = (() => {
  let s = 4;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 36 }, () => {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.92;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, size: 8 * (70 / 8) ** rnd() };
  });
})();

function runSweep() {
  const sizes = [8, 12, 18, 27, 40, 60, 80];
  const snrs = sizes.map((d) => inspect({ ...params(), size: d }).snr);
  const snrAt = (d) => {
    for (let i = 0; i < sizes.length - 1; i++) {
      if (d <= sizes[i + 1]) {
        const t = Math.log(d / sizes[i]) / Math.log(sizes[i + 1] / sizes[i]);
        return snrs[i] + t * (snrs[i + 1] - snrs[i]);
      }
    }
    return snrs[snrs.length - 1];
  };
  sweep = population.map((p) => ({ ...p, caught: snrAt(p.size) >= state.thr }));
  const caught = sweep.filter((p) => p.caught).length;
  $('r-found').textContent = `${caught} of ${sweep.length}`;
  $('r-found').className = caught > sweep.length * 0.6 ? 'good' : 'bad';
  drawWaferMap($('wmap'), { found: sweep, nuisance: res.nuisance, w: 272, h: 272 });
  drawScreen(caught);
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
function drawScreen(caught) {
  drawWaferMap(mapCanvas, { found: sweep ?? [], nuisance: res.nuisance, w: 690, h: 690, dot: 2.4, bg: '#081019' });
  const nuis = res.nuisance < 1 ? '< 1' : Math.round(res.nuisance).toLocaleString('en-US');
  drawConsole(screenCanvas, `39xx · ${LAYERS[state.layer].label.toUpperCase()}`, [
    ['REAL DEFECTS CAUGHT', `${caught} / ${population.length}`, caught > population.length * 0.6 ? '#6dffb0' : '#ff6b8a'],
    ['NUISANCE HITS', nuis, res.nuisance > 500 ? '#ff6b8a' : '#6dffb0'],
    ['WAFERS / HOUR', res.wph.toFixed(1)], ['PIXEL', `${state.pix} nm`], ['THRESHOLD', `${state.thr.toFixed(1)} σ`],
  ], `${state.band} nm band`).drawImage(mapCanvas, 70, 96, 690, 690);
  S.screenTex.needsUpdate = true;
}

// ---------- animation: serpentine swath scan under the fixed objective ----------
let clock = 0;
const SCAN_S = 24;
let wheelAngle = 0;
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
  } else {
    // park with the objective over the wafer centre, tiny back-and-forth like a swath
    x = Math.sin(clock * 0.6) * 1.2; z = 0;
  }
  S.G.stage_x.position.x = x;
  S.G.stage_y.position.z = z;
  redrawWafer(scan);

  // filter wheel turns to the selected band (5 glasses, 72° apart)
  const target = BANDS.indexOf(state.band) * ((-2 * Math.PI) / 5);
  wheelAngle += (target - wheelAngle) * Math.min(1, dt * 4);
  S.G.filter_wheel.rotation.x = wheelAngle;
  const flick = Math.sin(clock * 9) * Math.sin(clock * 5.3);
  S.plasma.intensity = 30 + 8 * flick;
  S.corona.scale.setScalar(5 + 0.35 * flick);

  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
