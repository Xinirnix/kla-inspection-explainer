import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { bondCheck, stoneyBow, runout, irOverlay, bestIr, voidImpact, T_SI_UM } from './model.js';
import { buildScene, X, WZ } from './scene.js';
import { drawPads, drawMisMap, drawBows, drawIrSweep, drawVoidMap } from './charts.js';

const $ = (id) => document.getElementById(id);
const FILM_NM = 1000;          // stressed film thickness on each wafer [assumed]
const state = {
  pitch: 1, shift: 20, rot: 0.1, ff: 'off', sTop: 200, sBot: 160,
  lnm: 1000, tsi: 775, dop: '1e15', hUm: 0.3, gamma: 1.5,
};
let mis, bc, bowT, bowB, ro, ir, best, vi;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 500;
const screenCanvas = document.createElement('canvas'); screenCanvas.width = 640; screenCanvas.height = 400;
const padCanvas = document.createElement('canvas');
const mapCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, padCanvas, mapCanvas });
window.__dbg = { S, V };

const CH = 'Wafer-to-wafer bonding · PWG5 XT · irArcher 007';
const steps = [
  {
    short: 'Bond', chapter: CH,
    title: 'Two wafers, a million copper pads, one shot',
    sub: 'In hybrid wafer-to-wafer bonding, a logic wafer and a memory or sensor wafer are pressed face to face. Their copper pads must meet across the whole 300 mm disc. A shift or rotation moves every pad the same way. A size mismatch (run-out) grows toward the edge.',
    prompt: 'Shrink the <b>pad pitch</b>, then add <b>shift</b>, <b>rotation</b> and <b>run-out</b>. Watch the edge pads slide off.',
    cam: [[X.bonder + 48, 58, 108], [X.bonder + 4, 12, 0]],
  },
  {
    short: 'Shape', chapter: CH,
    title: 'Bowed wafers stretch when they are pressed flat',
    sub: 'Films on each wafer pull it into a bowl or a dome (Stoney’s equation). When two bowed wafers are pressed flat and bonded, one surface stretches and the other shrinks, and the pads drift apart toward the edge. KLA’s PWG5 with XT option measures incoming wafer shape before bonding, so the bonder or the process can compensate.',
    prompt: 'Change the <b>film stress</b> on each wafer. Then switch on <b>feed-forward</b>, where the PWG shape data goes to the bonder.',
    cam: [[X.bonder + 44, 30, 84], [X.bonder + 4, 12, 0]],
  },
  {
    short: 'IR overlay', chapter: CH,
    title: 'Check the alignment through a whole wafer',
    sub: 'After bonding, the alignment marks sit at the interface, buried under a full wafer. KLA’s irArcher 007 uses short-wavelength IR to see through the substrate before grinding, with a fast focus system for high-bow bonded pairs. Longer wavelengths pass more light but blur the mark. The best wavelength sits just past silicon’s band edge.',
    prompt: 'Sweep the <b>wavelength</b>, try <b>heavy doping</b>, and see what thinning the top wafer to 50 µm does.',
    cam: [[X.ir + 44, 42, 80], [X.ir + 4, WZ + 8, 0]],
  },
  {
    short: 'Voids', chapter: CH,
    title: 'One particle, one void, many dead dies',
    sub: 'A particle caught between the wafers props them apart. The stiff silicon can’t bend around it, so an unbonded void grows far larger than the particle itself. KLA lists post-bonding large void detection and bonding chuck hotspot detection among the PWG5 XT applications, from its full-wafer thickness and shape map.',
    prompt: 'Make the <b>particle</b> smaller or the bond <b>stronger</b>. How big is the void, and does the thickness map still see it?',
    cam: [[X.pwg - 40, 30, 96], [X.pwg - 4, 18, 0]],
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['bonder', 'top', 'bottom'], ['top', 'bottom'], ['ir', 'stack'], ['pwg']][i];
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
['ff', 'dop'].forEach(bindSeg);
for (const id of ['pitch', 'shift', 'rot', 'sTop', 'sBot', 'lnm', 'tsi', 'gamma']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const hTo = (v) => 0.02 * 250 ** (v / 1000);    // 20 nm .. 5 µm particle
$('hUm').value = (Math.log(state.hUm / 0.02) / Math.log(250)) * 1000;
$('hUm').addEventListener('input', (e) => { state.hUm = hTo(+e.target.value); changed(); });
$('opt').addEventListener('click', (e) => { e.preventDefault(); state.lnm = best.lnm; $('lnm').value = state.lnm; changed(); });

const nm = (v, d = 0) => (Number.isFinite(v) ? `${v.toFixed(d)} nm` : '—');

function changed() {
  bowT = stoneyBow(state.sTop, FILM_NM).bowUm;
  bowB = stoneyBow(state.sBot, FILM_NM).bowUm;
  ro = runout({ bowTopUm: bowT, bowBotUm: bowB, feedForward: state.ff === 'on' });
  mis = { shiftNm: state.shift, rotUrad: state.rot, magPpm: ro.corrected };
  bc = bondCheck({ pitchUm: state.pitch, ...mis });
  const io = { tSiUm: state.tsi, dop: +state.dop };
  ir = irOverlay({ ...io, lnm: state.lnm });
  best = bestIr(io);
  vi = voidImpact({ hUm: state.hUm, gamma: state.gamma });

  $('v-pitch').textContent = `${state.pitch.toFixed(1)} µm`;
  $('v-shift').textContent = `${state.shift} nm`;
  $('v-rot').textContent = `${state.rot.toFixed(2)} µrad`;
  drawPads($('pads'), { pitchUm: state.pitch, mis });
  drawMisMap($('mmap'), { mis });
  $('r-runout').textContent = `${ro.corrected.toFixed(2)} ppm`;
  $('r-ovc').textContent = `${Math.round(bc.ovC * 100)} %`;
  $('r-ove').textContent = `${Math.round(bc.ovE * 100)} %`;
  $('r-ove').className = bc.ovE > 0.75 ? 'good' : 'bad';
  $('r-edge').textContent = `${nm(bc.edgeNm)}${bc.bridge ? ' · touches next pad' : ''}`;
  $('r-edge').className = bc.edgeNm < bc.budgetNm ? 'good' : 'bad';

  $('v-sTop').textContent = `${state.sTop} MPa`;
  $('v-sBot').textContent = `${state.sBot} MPa`;
  drawBows($('bows'), { topUm: bowT, botUm: bowB, ro });
  $('r-bowt').textContent = `${bowT.toFixed(0)} µm`;
  $('r-bowb').textContent = `${bowB.toFixed(0)} µm`;
  $('r-ro').textContent = `${ro.ppm.toFixed(2)} → ${ro.corrected.toFixed(2)} ppm`;
  $('r-roedge').textContent = nm(ro.edgeNm);
  $('r-roedge').className = ro.edgeNm < 100 ? 'good' : 'bad';

  $('v-lnm').textContent = `${state.lnm} nm`;
  $('v-tsi').textContent = `${state.tsi} µm`;
  drawIrSweep($('irs'), { o: io, lnm: state.lnm, best });
  $('r-T').textContent = ir.T < 1e-3 ? ir.T.toExponential(1) : `${(ir.T * 100).toFixed(1)} %`;
  $('r-T').className = ir.T > 0.05 ? 'good' : 'bad';
  $('r-blur').textContent = nm(ir.blurNm);
  $('r-iprec').textContent = nm(ir.prec3s, 1);
  $('r-iprec').className = ir.prec3s < 5 ? 'good' : 'bad';
  $('r-ibest').textContent = `${best.lnm} nm → ${nm(best.prec3s, 1)}`;

  $('v-hUm').textContent = state.hUm < 1 ? `${Math.round(state.hUm * 1000)} nm` : `${state.hUm.toFixed(1)} µm`;
  $('v-gamma').textContent = `${state.gamma.toFixed(1)} J/m²`;
  drawVoidMap($('vmap'), { vi, hUm: state.hUm });
  drawVoidMap(mapCanvas, { vi, hUm: state.hUm, w: 512, h: 512, labels: false });
  S.mapTex.needsUpdate = true;
  $('r-vd').textContent = `${(vi.r * 2).toFixed(1)} mm`;
  $('r-vx').textContent = `${Math.round((vi.r * 2000) / (state.hUm * 1000))} ×`;
  $('r-dies').textContent = `≈ ${Math.ceil(vi.dies)}`;
  $('r-dies').className = vi.dies > 1.5 ? 'bad' : '';
  $('r-seen').textContent = vi.seen ? 'yes' : 'no: too thin for the map';
  $('r-seen').className = vi.seen ? 'good' : 'bad';

  drawPadTex();
  S.setBows(bowT, bowB);
  S.beamMat.color.set(ir.T > 0.05 ? 0xb26bff : 0x3a2050);
  drawScreen();
}

function drawPadTex() {
  const c = padCanvas, W = 512;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#3a4660'; g.fillRect(0, 0, W, W);
  g.fillStyle = 'rgba(217,163,92,0.5)';
  const p = 512 / 30;
  for (let y = 0; y < W; y += p) for (let x = 0; x < W; x += p) g.fillRect(x + 1, y + 1, p - 2, p - 2);
  S.padTex.needsUpdate = true;
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText('W2W BOND · OVERLAY + SHAPE', 22, 40);
  const m = document.createElement('canvas');
  drawMisMap(m, { mis, w: 300, h: 300 });
  g.drawImage(m, 14, 70, 300, 300);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['RUN-OUT', `${ro.corrected.toFixed(2)} ppm`], ['EDGE', `${bc.edgeNm.toFixed(0)} nm`], ['IR 3σ', `${ir.prec3s.toFixed(1)} nm`], ['VOID', `${(vi.r * 2).toFixed(1)} mm`]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 360, 100 + i * 64); g.fillStyle = '#e8ebf0'; g.fillText(v, 360, 126 + i * 64); });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: the upper wafer comes down, a bond wave flattens both ----------
const TOP_HI = 26 - 1.15, TOP_LO = WZ + 0.12;
let clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const p = (clock % 8) / 8;
  const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
  const down = p < 0.35 ? ease(p / 0.35) : p < 0.85 ? 1 : 1 - ease((p - 0.85) / 0.15);
  const flat = p < 0.4 ? 0 : p < 0.6 ? ease((p - 0.4) / 0.2) : p < 0.85 ? 1 : 1 - ease((p - 0.85) / 0.15);
  const y = TOP_HI + (TOP_LO - TOP_HI) * down;
  S.G.upper.position.y = y - 26 + 1.15 + 0;     // chuck follows the wafer
  S.top.position.set(X.bonder, y, 0);
  S.setBows(bowT * (1 - flat), bowB * (1 - flat));
  S.irBeam.material.opacity = 0.3 + 0.15 * Math.sin(clock * 4);
  S.fringeMat.opacity = 0.1 + 0.08 * Math.sin(clock * 3);
  S.G.stage.position.x = Math.sin(clock * 0.5) * 6;
  S.stack.position.x = X.ir + S.G.stage.position.x;
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
