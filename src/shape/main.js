import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { holeStats, ocdFit, saxs, xrayPrecision, compare } from './model.js';
import { buildScene, WZ, INSET } from './scene.js';
import { drawProfile, drawSpectra, drawChi, drawSaxs, drawCompare } from './charts.js';

const $ = (id) => document.getElementById(id);
const H_TRUE = 500;      // hardmask layer the optical model fits [assumed]
const state = { depth: 6, topCD: 100, bow: 16, tilt: 0.15, cdModel: 82, hModel: 520, noise: 2, exp: 30, sites: 9 };
let hole, st, fitR, img, xp, cmp;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas'); screenCanvas.width = 640; screenCanvas.height = 400;
const detCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, detCanvas });
window.__dbg = { S, V };

const CH = 'CD and shape · SpectraShape · Axion';
const I = [INSET.x, INSET.y, INSET.z];
const steps = [
  {
    short: 'Shape', chapter: CH,
    title: 'A hole 60 times deeper than it is wide',
    sub: '3D NAND stores bits in stacks of hundreds of layers, and each string of cells sits in a channel hole etched straight through the stack. KLA names what goes wrong: the hole bows in the middle, narrows toward the bottom, tilts, bends or turns elliptical. A bowed hole thins the wall to its neighbour, and a tilted one misses the contact below.',
    prompt: 'Make the hole <b>deeper</b>, add <b>bow</b> and <b>tilt</b>, and watch the wall and the bottom landing.',
    cam: [[I[0] + 14, I[1] + 2, I[2] + 36], [I[0] - 5, I[1] - 7, I[2]]],
    head: 'optical',
  },
  {
    short: 'Optical', chapter: CH,
    title: 'Measure a shape you can’t see, by fitting a model',
    sub: 'Optical CD shines broadband light on a dense array and records the reflected spectrum. No image is formed. Instead, software computes spectra for candidate shapes and keeps the one that matches. KLA’s SpectraShape 12k uses optical technologies and patented algorithms to do this inline for CD, heights and sidewall angles.',
    prompt: 'Drag the model’s <b>CD</b> and <b>height</b> until the blue line fits the dots, or press <b>Fit</b>. Then add <b>noise</b>: the dark valley shows which pairs fit equally well.',
    cam: [[0, 34, 64], [0, WZ + 6, 0]],
    head: 'optical',
  },
  {
    short: 'X-ray', chapter: CH,
    title: 'X-rays see to the bottom of the hole',
    sub: 'Silicon is nearly transparent to hard X-rays, so the beam can pass through the whole wafer. The hole array diffracts it like a grating. Tilting the wafer step by step reads out how the scattering changes with depth, and a model turns that into the full 3D profile. KLA’s Axion T2000 does this inline and non-destructively, replacing slow FIB-SEM and TEM cross-sections.',
    prompt: 'Change the <b>bow</b> and <b>tilt</b> and watch the pattern on the detector. A tilted hole makes it lopsided. A longer <b>exposure</b> sharpens the answer.',
    cam: [[58, 46, 100], [4, WZ + 11, 0]],
    head: 'xray',
  },
  {
    short: 'Which', chapter: CH,
    title: 'Fast near the top, X-rays for the deep end',
    sub: 'Optical CD is fast, but light gives up information about the bottom of a very deep hole. X-ray CD sees the full depth, but each site takes longer. A cross-section with FIB-SEM or TEM sees everything too, but it takes days and destroys the wafer. Fabs combine them.',
    prompt: 'Make the hole <b>deeper</b> and see where optical bottom-CD precision falls apart. Change the <b>sites per wafer</b> to see the time cost.',
    cam: [[70, 54, 96], [0, 16, 0]],
    head: 'both',
  },
];
let head = 'optical';
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i, s) => {
    head = s.head;
    const show = [['inset'], ['optical', 'source', 'spec'], ['xray', 'xsrc', 'det'], ['inset', 'console']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    changed();
  },
});

for (const id of ['depth', 'topCD', 'bow', 'tilt', 'cdModel', 'hModel', 'noise', 'exp', 'sites']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
$('fit').addEventListener('click', (e) => { e.preventDefault(); state.cdModel = Math.round(fitR.best.cd * 2) / 2; state.hModel = Math.round(fitR.best.h); $('cdModel').value = state.cdModel; $('hModel').value = state.hModel; changed(); });

const nm = (x, d = 1) => `${x.toFixed(d)} nm`;

function changed() {
  hole = { depth: state.depth * 1000, topCD: state.topCD, botCD: state.topCD * 0.7, bow: state.bow, bowAt: 0.25, tilt: state.tilt };
  st = holeStats(hole);
  fitR = ocdFit({ cdTrue: state.topCD, hTrue: H_TRUE, cdModel: state.cdModel, hModel: state.hModel, noise: state.noise / 1000 });
  img = saxs(hole);
  xp = xrayPrecision(state.exp);
  cmp = compare({ depthUm: state.depth, sitesPerWafer: state.sites });

  $('v-depth').textContent = `${state.depth.toFixed(1)} µm`;
  $('v-topCD').textContent = `${state.topCD} nm`;
  $('v-bow').textContent = `+${state.bow} nm`;
  $('v-tilt').textContent = `${state.tilt.toFixed(2)}°`;
  drawProfile($('prof'), { hole, st });
  $('r-ar').textContent = `${st.ar.toFixed(0)} : 1`;
  $('r-maxcd').textContent = nm(st.maxCD);
  $('r-wall').textContent = nm(st.wall);
  $('r-wall').className = st.wall < 30 ? 'bad' : 'good';
  $('r-land').textContent = nm(Math.abs(st.landing));
  $('r-land').className = Math.abs(st.landing) > 25 ? 'bad' : 'good';

  $('v-cdModel').textContent = `${state.cdModel} nm`;
  $('v-hModel').textContent = `${state.hModel} nm`;
  $('v-noise').textContent = `${state.noise.toFixed(1)} ‰`;
  drawSpectra($('spec'), { fitR });
  drawChi($('chi'), { fitR, cd: state.cdModel, hh: state.hModel, hTrue: H_TRUE });
  $('r-chi').textContent = fitR.chiModel < 10 ? fitR.chiModel.toFixed(1) : fitR.chiModel.toExponential(1);
  $('r-chi').className = fitR.chiModel < 2 ? 'good' : 'bad';
  $('r-bestcd').textContent = `${nm(fitR.best.cd)} · true ${state.topCD}`;
  $('r-besth').textContent = `${nm(fitR.best.h, 0)} · true ${H_TRUE}`;

  $('v-exp').textContent = `${state.exp} s per site`;
  drawSaxs($('saxs'), { img });
  drawSaxs(detCanvas, { img, w: 256, h: 256, labels: false });
  S.detTex.needsUpdate = true;
  const asym = (() => { const a = img[ORD0 - 2].reduce((s, v) => s + v, 0), b = img[ORD0 + 2].reduce((s, v) => s + v, 0); return (a - b) / (a + b); })();
  $('r-asym').textContent = `${(asym * 100).toFixed(1)} %`;
  $('r-xbow').textContent = `±${xp.bowNm.toFixed(2)} nm`;
  $('r-xtilt').textContent = `±${xp.tiltDeg.toFixed(3)}°`;

  $('v-sites').textContent = String(state.sites);
  drawCompare($('cmp'), { c: cmp });
  $('r-optsens').textContent = `${(cmp.optSens * 100).toFixed(1)} %`;
  $('r-optsens').className = cmp.optSens > 0.1 ? 'good' : 'bad';

  S.setHoles(hole);
  S.G.optical.visible = head === 'optical' || head === 'both';
  S.G.xray.visible = head === 'xray' || head === 'both';
  S.optIn.visible = S.optOut.visible = head === 'optical';
  S.xIn.visible = S.xOut.visible = head === 'xray';
  drawScreen();
}
const ORD0 = 7;

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText('CHANNEL HOLE PROFILE', 22, 40);
  const m = document.createElement('canvas');
  drawProfile(m, { hole, st, w: 300, h: 330 });
  g.drawImage(m, 14, 56, 300, 330);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['ASPECT', `${st.ar.toFixed(0)}:1`], ['MAX CD', `${st.maxCD.toFixed(0)} nm`], ['WALL', `${st.wall.toFixed(0)} nm`], ['LANDING', `${Math.abs(st.landing).toFixed(0)} nm off`]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 360, 100 + i * 64); g.fillStyle = st.wall < 30 && k === 'WALL' ? '#ff6b8a' : '#e8ebf0'; g.fillText(v, 360, 126 + i * 64); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: wafer tilt series (X-ray), slow spin of the hole block ----------
let clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const tilting = head === 'xray';
  S.G.tilt.rotation.x = tilting ? Math.sin(clock * 0.8) * 0.35 : S.G.tilt.rotation.x * 0.9;
  S.xIn.material.opacity = 0.5 + 0.3 * Math.sin(clock * 6);
  S.inset.rotation.y = Math.sin(clock * 0.25) * 0.5;
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
