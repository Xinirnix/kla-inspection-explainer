import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { misalign, alphaSi, R_MM, bondCheck, stoneyBow, runout, irOverlay, bestIr, voidImpact } from './model.js';
import { buildScene, X, VOID_AT } from './scene.js';
import { drawPads, drawMisMap, drawBows, drawIrSweep, drawVoidMap, camImage } from './charts.js';

const $ = (id) => document.getElementById(id);
const FILM_NM = 1000;          // stressed film thickness on each wafer [assumed]
const state = {
  pitch: 1, shift: 20, rot: 0.1, ff: 'off', sTop: 200, sBot: 160,
  lnm: 1050, tsi: 775, dop: '1e15', hUm: 0.3, gamma: 1.5,
};
let mis, bc, bowT, bowB, ro, ir, best, vi;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 500;
const mapCanvas = document.createElement('canvas');
const camCanvas = document.createElement('canvas'); camCanvas.width = camCanvas.height = 72;
const S = await buildScene(V.scene, { mapCanvas, camCanvas });
window.__dbg = { S, V };

const CH = 'Wafer bonding';
// wide subjects need more distance on a phone than the shared portrait back-off gives
const far = (p, t, k = 1.25) => [innerWidth < 700 ? p.map((v, i) => t[i] + (v - t[i]) * k) : p, t];
const steps = [
  {
    short: 'Bond', chapter: CH,
    title: 'Two wafers, a million copper pads, one shot',
    sub: 'In hybrid wafer-to-wafer bonding, a logic wafer and a memory or sensor wafer are pressed face to face. Their copper pads must meet across the whole 300 mm disc. A shift or rotation moves every pad the same way. A size mismatch (run-out) grows toward the edge.',
    prompt: 'Shrink the <b>pad pitch</b>, then add <b>shift</b> and <b>rotation</b>. Green pads land, red ones slide off.',
    cam: far([16, 42, 94], [0, -4, 0]),
  },
  {
    short: 'Shape', chapter: CH,
    title: 'Bowed wafers stretch when they are pressed flat',
    sub: 'Films on each wafer pull it into a bowl or a dome (Stoney’s equation). When two bowed wafers are pressed flat and bonded, each bonding face stretches or shrinks with its own bow. If the two bows differ, the pads drift apart toward the edge. KLA’s PWG5 with XT option measures incoming wafer shape before bonding, so the bonder or the process can compensate.',
    prompt: 'Change the <b>film stress</b> on each wafer. Then switch on <b>feed-forward</b>, where the PWG shape data goes to the bonder. The arrows show the run-out it leaves.',
    cam: [[X.bonder + 18, 29, 84], [X.bonder - 1, 15, 0]],
  },
  {
    short: 'IR overlay', chapter: CH,
    title: 'Check the alignment through a whole wafer',
    sub: 'After bonding, the alignment marks sit at the interface, buried under a full wafer. KLA’s irArcher 007 uses short-wavelength IR to see through the substrate before grinding, with a fast focus system for high-bow bonded pairs. Longer wavelengths pass more light but blur the mark. The best wavelength sits just past silicon’s band edge.',
    prompt: 'Sweep the <b>wavelength</b>, try <b>heavy doping</b>, and see what thinning the top wafer to 50 µm does.',
    cam: far([18, 24, 98], [4, 4, 0], 1.1),
  },
  {
    short: 'Voids', chapter: CH,
    title: 'One particle, one void, many dead dies',
    sub: 'A particle caught between the wafers props them apart. The stiff silicon can’t bend around it, so an unbonded void grows far larger than the particle itself. KLA lists post-bonding large void detection and bonding chuck hotspot detection among the PWG5 XT applications, from its full-wafer thickness and shape map.',
    prompt: 'Make the <b>particle</b> smaller or the bond <b>stronger</b>. How big is the void, and does the thickness map still see it?',
    cam: far([X.pwg - 32, 46, 110], [X.pwg - 22, 13, 4], 1.4),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [[], ['bonder', 'top', 'bottom', 'exag'], ['ir', 'mark', 'si', 'cam'], ['pwg', 'found', 'part', 'die']][i];
    S.show(i);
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
  $('r-edge').textContent = nm(bc.edgeNm);
  $('r-edge').className = bc.edgeNm < bc.budgetNm ? 'good' : 'bad';

  $('v-sTop').textContent = `${state.sTop} MPa`;
  $('v-sBot').textContent = `${state.sBot} MPa`;
  drawBows($('bows'), { topUm: bowT, botUm: bowB, ro });
  $('r-bowt').textContent = `${bowT.toFixed(0)} µm`;
  $('r-bowb').textContent = `${bowB.toFixed(0)} µm`;
  $('r-ro').textContent = `${ro.corrected.toFixed(2)} ppm`;
  $('r-roedge').textContent = nm(ro.edgeNm);
  $('r-roedge').className = Math.abs(ro.edgeNm) < 100 ? 'good' : 'bad';

  $('v-lnm').textContent = `${state.lnm} nm`;
  $('v-tsi').textContent = `${state.tsi} µm`;
  drawIrSweep($('irs'), { o: io, lnm: state.lnm, best });
  $('r-T').textContent = ir.T < 1e-3 ? ir.T.toExponential(1) : `${(ir.T * 100).toFixed(1)} %`;
  $('r-T').className = ir.T > 0.05 ? 'good' : 'bad';
  $('r-blur').textContent = nm(ir.blurNm);
  $('r-iprec').textContent = nm(ir.prec3s, 1);
  $('r-iprec').className = ir.prec3s < 5 ? 'good' : 'bad';
  $('r-ibest').textContent = `${best.lnm} nm`;
  $('r-ibestp').textContent = nm(best.prec3s, 1);

  $('v-hUm').textContent = state.hUm < 1 ? `${Math.round(state.hUm * 1000)} nm` : `${state.hUm.toFixed(1)} µm`;
  $('v-gamma').textContent = `${state.gamma.toFixed(1)} J/m²`;
  drawVoidMap($('vmap'), { vi, hUm: state.hUm, at: VOID_AT });
  drawVoidMap(mapCanvas, { vi, hUm: state.hUm, at: VOID_AT, w: 512, h: 512, labels: false });
  S.mapTex.needsUpdate = true;
  $('r-vd').textContent = `${(vi.r * 2).toFixed(1)} mm`;
  $('r-vx').textContent = `${(Math.round((vi.r * 2000) / state.hUm / 100) * 100).toLocaleString('en-US')} ×`;
  $('r-dies').textContent = vi.dies.toFixed(1);
  $('r-dies').className = vi.dies > 1.5 ? 'bad' : '';
  $('r-seen').textContent = vi.seen ? 'yes' : 'no, too thin';
  $('r-seen').className = vi.seen ? 'good' : 'bad';

  const at = (x, y) => misalign(x, y, mis);
  const [a, b] = [at(R_MM - 3, 0), at(0, R_MM - 3)];
  const edge = Math.hypot(...a) > Math.hypot(...b) ? a : b;
  S.setPads([{ name: 'wafer centre', d: at(0, 0), ov: bc.ovC }, { name: bc.bridge ? 'wafer edge, touching the next pad' : 'wafer edge', d: edge, ov: bc.ovE }], state.pitch);
  S.setIr({ tSiUm: state.tsi, alphaPerUm: alphaSi(state.lnm, +state.dop) * 1e-4, T: ir.T });
  camImage(camCanvas, { ir, minBlur: (0.61 * 900) / 0.5 });
  S.camTex.needsUpdate = true;
  S.setVoid({ rMm: vi.r, hUm: state.hUm, seen: vi.seen });
}

// ---------- animation: the wafers meet, a bond wave presses both flat, then they open again ----------
let clock = 0;
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const p = (clock % 9) / 9, back = ease((p - 0.9) / 0.1);
  const open = 1 - ease((p - 0.35) / 0.17) + back;
  const flat = ease((p - 0.52) / 0.13) - back;
  if (story.index === 0) S.liftPads(6.5 * open);
  if (story.index === 1) S.setBonder({ topUm: bowT, botUm: bowB, edgeNm: ro.edgeNm, open, flat });
  if (story.index === 2) S.air.material.opacity = 0.26 + 0.08 * Math.sin(clock * 4);
  V.update(dt);
  requestAnimationFrame(frame);
}
story.go(0, true);
requestAnimationFrame(frame);
