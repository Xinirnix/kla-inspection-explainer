import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { edge, backside, flow, T } from './model.js';
import { buildScene, pose, ST, MOD_ANG, FOUP_ANG } from './scene.js';
import { drawBevel, drawTent, drawGantt } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = { chip: 30, stress: 60, h: 1, vac: 60, dof: '80', parallel: 'on', directed: 'on', trig: 10 };
let er, br, fl;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 500;
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 640; screenCanvas.height = 400;
const S = await buildScene(V.scene, { screenCanvas });
window.__dbg = { S, V };

const CH = 'All-surface · CIRCL';
const steps = [
  {
    short: 'Cluster', chapter: CH,
    title: 'Every surface, one stop',
    sub: 'Defects on the front are only part of the story. A chipped edge can crack the wafer later; a particle on the back can tilt it out of focus in the scanner. KLA\'s CIRCL puts front-side inspection, edge inspection, backside inspection and optical review around one robot.',
    prompt: 'Watch the robot carry a wafer from the load port through the four modules. Drag to look around.',
    cam: [[-24, 150, -165], [0, 6, 0]],
  },
  {
    short: 'Edge', chapter: CH,
    title: 'A chip at the edge is a crack waiting',
    sub: 'The edge module images the top bevel, apex and bottom bevel while the wafer spins. A chip is a crack. Under stress from films or fast heating, a crack deeper than a critical length runs through the wafer. Silicon is brittle: its fracture toughness is under 1 MPa√m.',
    prompt: 'Deepen the <b>chip</b> or raise the <b>stress</b> until the stress intensity passes silicon\'s toughness.',
    cam: [[-8, 96, -8], [-34, 14, -34]],
  },
  {
    short: 'Back', chapter: CH,
    title: 'A particle on the back blurs dies on the front',
    sub: 'In the scanner, vacuum pulls the wafer flat onto the chuck. A particle underneath props it up, and the stiff wafer bends over it in a bump centimetres wide. Wherever the bump is higher than the depth of focus, the pattern prints blurred. The backside module catches the particle first.',
    prompt: 'Make the <b>particle</b> bigger, then switch the <b>litho layer</b>: EUV has the least depth of focus to spare.',
    cam: [[-2, 78, 4], [-30, 12, 30]],
  },
  {
    short: 'Flow', chapter: CH,
    title: 'Keep the cluster busy',
    sub: 'The modules work in parallel: while one wafer is in edge inspection, the next is already in front-side inspection. Optical review is slow, so reviewing every wafer makes it the bottleneck. With DirectedSampling, a front-side result triggers review only when it is needed.',
    prompt: 'Switch <b>DirectedSampling</b> off and watch review become the bottleneck; move the <b>trigger</b> too high and dirty wafers slip by.',
    cam: [[14, 150, -168], [0, 6, -6]],
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['robot', 'front', 'edge', 'back', 'review', 'foup'], ['edge'], ['back'], ['front', 'edge', 'back', 'review', 'console']][i];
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
['dof', 'parallel', 'directed'].forEach(bindSeg);
for (const id of ['chip', 'stress', 'vac', 'trig']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const hTo = (v) => 0.1 * 100 ** (v / 1000);     // 0.1 .. 10 µm
$('h').value = (Math.log(state.h / 0.1) / Math.log(100)) * 1000;
$('h').addEventListener('input', (e) => { state.h = hTo(+e.target.value); changed(); });

function changed() {
  er = edge({ chipUm: state.chip, stressMPa: state.stress });
  br = backside({ hUm: state.h, vacKPa: state.vac, dofNm: +state.dof });
  fl = flow({ directed: state.directed === 'on', trigger: state.trig, parallel: state.parallel === 'on' });

  $('v-chip').textContent = `${state.chip} µm`;
  $('v-stress').textContent = `${state.stress} MPa`;
  $('v-h').textContent = `${state.h < 1 ? state.h.toFixed(2) : state.h.toFixed(1)} µm`;
  $('v-vac').textContent = `${state.vac} kPa`;
  $('v-trig').textContent = state.trig;

  drawBevel($('bevel'), { chipUm: state.chip, res: er });
  $('r-acrit').textContent = `${er.aCrit.toFixed(0)} µm at ${state.stress} MPa`;
  $('r-break').textContent = er.breaks ? 'crack runs: wafer breaks' : `holds (${Math.round(er.ratio * 100)} % of toughness)`;
  $('r-break').className = er.breaks ? 'bad' : er.ratio > 0.7 ? 'warn' : 'good';
  $('r-eseen').textContent = er.seen ? 'chip found, wafer flagged' : 'below resolution [assumed 8 µm]';
  $('r-eseen').className = er.seen ? 'good' : 'bad';

  drawTent($('tent'), { res: br, hUm: state.h, dofNm: +state.dof });
  $('r-a').textContent = `${br.aMm.toFixed(1)} mm`;
  $('r-area').textContent = `${br.areaMm2.toFixed(0)} mm²`;
  $('r-area').className = br.areaMm2 > 0 ? 'bad' : 'good';
  $('r-dies').textContent = br.diesHit;
  $('r-bseen').textContent = br.seen ? 'particle found before litho' : 'below detection [assumed 0.5 µm]';
  $('r-bseen').className = br.seen ? 'good' : 'bad';

  drawGantt($('gantt'), { fl });
  $('r-wph').textContent = fl.wph.toFixed(1);
  $('r-bn').textContent = fl.bottleneck;
  $('r-rev').textContent = `${fl.reviewed} of ${fl.jobs.length}`;
  $('r-miss').textContent = `${fl.missedFlag} of ${fl.flagged}`;
  $('r-miss').className = fl.missedFlag ? 'bad' : 'good';
  drawScreen();
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 22px "IBM Plex Mono", monospace';
  g.fillText('CIRCL · LOT 25 WAFERS', 22, 40);
  const m = document.createElement('canvas');
  drawGantt(m, { fl, w: 380, h: 200 });
  g.drawImage(m, 14, 80, 380, 200);
  g.font = '500 20px "IBM Plex Mono", monospace';
  [['WPH', fl.wph.toFixed(1)], ['REVIEWED', `${fl.reviewed}/25`], ['SAMPLING', state.directed === 'on' ? 'DIRECTED' : 'ALL'], ['BOTTLENECK', fl.bottleneck.toUpperCase()]]
    .forEach(([k, v], i) => { g.fillStyle = '#8b94a3'; g.fillText(k, 420, 100 + i * 64); g.fillStyle = '#e8ebf0'; g.fillText(v, 420, 126 + i * 64); });
  S.screenTex.needsUpdate = true;
}

// ---------- robot timeline: FOUP → front → edge → back → (review) → FOUP ----------
const WAF = { front: S.G.mod_front_wafer, edge: S.G.mod_edge_wafer, back: S.G.mod_back_wafer, review: S.G.mod_review_wafer };
Object.values(WAF).forEach((w) => { w.visible = false; });
const ease = (u) => u * u * (3 - 2 * u);
let route = [], seg = [], cycleLen = 0, cycleNo = -1;
function buildCycle(n) {
  const job = fl.jobs[n % fl.jobs.length];
  route = [{ ang: FOUP_ANG, r: 38, dwell: 0.6, m: null }]
    .concat(job.steps.map((st) => ({ ang: MOD_ANG[st.m], r: ST, dwell: T[st.m] / 40, m: st.m })))
    .concat([{ ang: FOUP_ANG, r: 38, dwell: 0.6, m: null }]);
  // per stop: turn (0.8 s), extend (0.6), drop+dwell, extend back in (0.6)
  seg = []; let t = 0;
  let prev = route[0].ang;
  for (const stop of route) {
    let d = stop.ang - prev; d = ((d + 540) % 360) - 180;
    seg.push({ kind: 'turn', from: prev, to: prev + d, t0: t, t1: t + 0.8 }); t += 0.8;
    prev = prev + d;
    seg.push({ kind: 'out', ang: prev, r: stop.r, t0: t, t1: t + 0.6 }); t += 0.6;
    seg.push({ kind: 'dwell', ang: prev, r: stop.r, m: stop.m, t0: t, t1: t + stop.dwell }); t += stop.dwell;
    seg.push({ kind: 'in', ang: prev, r: stop.r, t0: t, t1: t + 0.6 }); t += 0.6;
  }
  cycleLen = t;
}
let clock = 0, edgeSpin = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const n = Math.floor(clock / (cycleLen || 1));
  if (n !== cycleNo || !seg.length) { cycleNo = n; buildCycle(n); }
  const t = clock - n * cycleLen;
  const sgm = seg.find((s) => t < s.t1) ?? seg[seg.length - 1];
  const u = Math.max(0, Math.min(1, (t - sgm.t0) / (sgm.t1 - sgm.t0)));
  const RIN = 18;
  Object.values(WAF).forEach((w) => { w.visible = false; });
  S.G.robot_wafer.visible = true;
  if (sgm.kind === 'turn') pose(S.G, sgm.from + (sgm.to - sgm.from) * ease(u), RIN);
  else if (sgm.kind === 'out') pose(S.G, sgm.ang, RIN + (sgm.r - RIN) * ease(u));
  else if (sgm.kind === 'in') pose(S.G, sgm.ang, sgm.r + (RIN - sgm.r) * ease(u));
  else {
    // the wafer is handed to the module: arm withdraws, module wafer shows
    pose(S.G, sgm.ang, sgm.m ? sgm.r - 6 * Math.sin(Math.PI * u) : sgm.r);
    if (sgm.m) { S.G.robot_wafer.visible = false; WAF[sgm.m].visible = true; }
  }
  // the parked module wafers on the steps that study them
  if (story.index === 1) { WAF.edge.visible = true; }
  if (story.index === 2) { WAF.back.visible = true; }
  edgeSpin += dt * 1.2;
  WAF.edge.rotation.y = edgeSpin;
  S.edgeSpot.visible = WAF.edge.visible;
  S.backSheet.visible = false;
  const bo = story.index === 2 ? 0.3 : 1;
  S.mats.get('mod_back_wafer').forEach((m) => { m.opacity += (bo - m.opacity) * Math.min(1, dt * 4); m.depthWrite = m.opacity > 0.9; });
  S.backSheet.material.opacity = 0.35 + 0.25 * Math.sin(clock * 6);
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
