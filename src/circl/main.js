import '../shared/story.css';
import './style.css';
import * as THREE from 'three';
import { createViewer, createStory } from '../shared/viewer.js';
import { edge, backside, flow, T } from './model.js';
import { buildScene, pose, ST, MOD_ANG, FOUP_ANG, FOUP_R } from './scene.js';
import { drawBevel, drawTent, drawGantt } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = { chip: 30, stress: 60, h: 1, vac: 60, dof: '80', parallel: 'on', directed: 'on', trig: 10 };
let er, br, fl;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
V.controls.maxDistance = 500;
Object.assign(V.key.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 320 });
V.key.position.set(50, 130, 80);
V.scene.fog.near = 260; V.scene.fog.far = 700;
const S = await buildScene(V.scene);
window.__dbg = { S, V };

// phones see a narrower, taller cut of the scene
const cam = (desk, phone) => (matchMedia('(max-width: 900px)').matches ? phone : desk);
const at = (...a) => S.at(...a).toArray();

const CH = 'All-surface · CIRCL';
const steps = [
  {
    short: 'Cluster', chapter: CH,
    title: 'Every surface, one stop',
    sub: 'Defects on the front are only part of the story. A chipped edge can crack the wafer later; a particle on the back can tilt it out of focus in the scanner. KLA\'s CIRCL puts front-side inspection, edge inspection, backside inspection and optical review around one robot.',
    prompt: 'Watch the robot feed the four modules from the load port. A module\'s light turns bright while it works.',
    cam: cam([[-30, 134, 140], [-6, 3, -5]], [[-16, 128, 128], [0, 2, 4]]),
  },
  {
    short: 'Edge', chapter: CH,
    title: 'A chip at the edge is a crack waiting',
    sub: 'The edge module images the top bevel, apex and bottom bevel while the wafer spins. A chip is a crack. Under stress from films or fast heating, a crack deeper than a critical length runs through the wafer. Silicon is brittle: its fracture toughness is under 1 MPa√m.',
    prompt: 'Deepen the <b>chip</b> or raise the <b>stress</b> until the stress intensity passes silicon\'s toughness.',
    cam: cam([at('edge', 17.6, 0.4, 18.6), at('edge', 9.0, 11.0, 13.9)], [at('edge', 16.8, 1.4, 17.8), at('edge', 9.0, 11.0, 13.9)]),
  },
  {
    short: 'Back', chapter: CH,
    title: 'A particle on the back blurs dies on the front',
    sub: 'In the scanner, vacuum pulls the wafer flat onto the chuck. A particle underneath props it up, and the stiff wafer bends over it in a bump centimetres wide. Wherever the bump is higher than the depth of focus, the pattern prints blurred. The backside module catches the particle first.',
    prompt: 'Make the <b>particle</b> bigger, then switch the <b>litho layer</b>: EUV has the least depth of focus to spare.',
    cam: cam([at('back', 31, -13, 6.6), at('back', -1, 0, 12)], [at('back', 25, -11, 6.8), at('back', 0, 1, 12)]),
  },
  {
    short: 'Flow', chapter: CH,
    title: 'Keep the cluster busy',
    sub: 'The modules work in parallel: while one wafer is in edge inspection, the next is already in front-side inspection. Optical review is slow, so reviewing every wafer makes it the bottleneck. With DirectedSampling, a front-side result triggers review only when it is needed.',
    prompt: 'Switch <b>DirectedSampling</b> off and watch review become the bottleneck; move the <b>trigger</b> too high and dirty wafers slip by.',
    cam: cam([[14, 134, 140], [-6, 3, -5]], [[16, 128, 128], [0, 2, 4]]),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['robot', 'front', 'edge', 'back', 'review', 'foup'], ['cam0', 'cam1', 'cam2', 'chip'], ['bar', 'part', 'blur'], ['front', 'edge', 'back', 'review', 'foup']][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    // open the module that is being studied, on the side the camera stands
    for (const m of ['front', 'edge', 'back', 'review']) for (const k of ['back', 'l', 'r', 'front']) S.G[`mod_${m}_side_${k}`].visible = !((i === 1 && m === 'edge' && k !== 'l' && k !== 'front') || (i === 2 && m === 'back' && k !== 'l' && k !== 'front'));
    changed();
    if (i === 0 || i === 3) startCluster(); else parkCluster(i);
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
  // 3D: the chip (drawn 100 times its size) and its crack; the particle and the area it lifts out of focus
  const c = Math.max(0.12, state.chip / 100);
  S.chip.scale.set(c, 1, c);
  S.L.chip.element.textContent = `${state.chip} µm chip, drawn ×100 · ${er.breaks ? 'the crack runs' : er.seen ? 'found' : 'too small to see'}`;
  S.L.chip.element.style.color = er.breaks ? '#ff6b8a' : er.seen ? '#6dffb0' : '';
  const p = 0.12 + 0.1 * Math.cbrt(state.h) * 1.6;                 // display size only, the real one is microns
  S.particle.scale.setScalar(p);
  S.blur.visible = br.rBadMm > 0; S.blur.scale.setScalar(Math.max(0.01, br.rBadMm / 10));   // true size: 1 unit = 10 mm
  S.L.part.element.textContent = `${$('v-h').textContent} particle, enlarged · ${br.seen ? 'found' : 'missed'}`;
  S.L.blur.element.style.opacity = story.index === 2 && br.rBadMm > 0 ? 1 : 0;
}

// ---------- cluster: every module works at once, the robot moves wafers when the next stop is free ----------
const MODS = ['front', 'edge', 'back', 'review'];
const WAF = { front: S.G.mod_front_wafer, edge: S.G.mod_edge_wafer, back: S.G.mod_back_wafer, review: S.G.mod_review_wafer };
const ease = (u) => u * u * (3 - 2 * u);
const SPEED = 14;                 // model seconds per second on screen
const RIN = 18;                   // wafer radius from the hub while the robot turns
const busy = { front: null, edge: null, back: null, review: null };    // { job, i, left }
let dt = 0, clock = 0, robot = null, phi = FOUP_ANG, reach = RIN, holding = false, next = 0, crackLen = 0;

function* move(sec, fn) { let t = 0; do { t += dt / sec; fn(ease(Math.min(1, t))); yield; } while (t < 1); }
function* turn(ang) {
  let d = ang - phi; d = ((d % 360) + 540) % 360 - 180;
  const a = phi; yield* move(0.25 + Math.abs(d) / 260, (t) => { phi = a + d * t; });
}
const extend = (r) => { const a = reach; return move(0.4, (t) => { reach = a + (r - a) * t; }); };
const spot = (m) => (m ? [MOD_ANG[m], ST] : [FOUP_ANG, FOUP_R]);
function* transfer(from, to, job, i) {
  const [a0, r0] = spot(from), [a1, r1] = spot(to);
  yield* turn(a0); yield* extend(r0);
  holding = true; if (from) busy[from] = null;
  yield* extend(RIN); yield* turn(a1); yield* extend(r1);
  holding = false; if (to) busy[to] = { job, i, left: T[to] };
  yield* extend(RIN);
}
function* robotLoop() {
  for (;;) {
    let did = false;
    for (const m of [...MODS].reverse()) {                         // empty the last modules first
      const b = busy[m];
      if (!b || b.left > 0) continue;
      const to = b.job.steps[b.i + 1]?.m ?? null;
      if (to && busy[to]) continue;
      yield* transfer(m, to, b.job, b.i + 1);
      did = true;
      break;
    }
    if (did) continue;
    if (!busy.front && (state.parallel === 'on' || MODS.every((m) => !busy[m]))) {
      yield* transfer(null, 'front', fl.jobs[next++ % fl.jobs.length], 0);
      continue;
    }
    yield;
  }
}
function startCluster() {
  if (robot) return;
  MODS.forEach((m) => { busy[m] = null; });
  // open on a cluster that is already running
  if (state.parallel === 'on') { const j = fl.jobs; ['back', 'edge', 'front'].forEach((m, k) => { busy[m] = { job: j[k], i: 2 - k, left: T[m] * (0.25 + 0.25 * k) }; }); next = 3; }
  phi = FOUP_ANG; reach = RIN; holding = false;
  robot = robotLoop();
}
function parkCluster(i) { robot = null; holding = false; reach = RIN; phi = 270; MODS.forEach((m) => { busy[m] = null; }); busy[i === 1 ? 'edge' : 'back'] = { left: 1 }; if (i === 1) spin = 0.12; }

function frame(now) {
  dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  if (robot) { MODS.forEach((m) => { if (busy[m]) busy[m].left -= dt * SPEED; }); robot.next(); }
  pose(S.G, phi, reach);
  S.G.robot_wafer.visible = holding;
  for (const m of MODS) {
    WAF[m].visible = !!busy[m];
    S.mats.get(`mod_${m}_badge`)[0].emissiveIntensity = busy[m]?.left > 0 ? 2.2 : 0.35;
  }
  const on = (m) => !!busy[m] && busy[m].left > 0;
  const i = story.index;

  // edge: the wafer spins, slower while the chip passes the cameras, so it can be seen
  if (on('edge')) {
    const a = Math.atan2(Math.sin(spin), Math.cos(spin));
    spin -= dt * (i === 1 ? 2.2 - 2.13 * Math.exp(-((a / 0.22) ** 2)) : 3);
  }
  WAF.edge.rotation.y = spin;
  S.chipArm.rotation.y = Math.PI / 4;                              // the cameras look at 45 degrees in the module
  S.chipArm.visible = i === 1;
  S.edgeCones.forEach((m) => { m.visible = on('edge'); });
  crackLen = er.breaks ? Math.min(1, crackLen + dt * 1.6) : 0;
  S.crack.visible = er.breaks;
  S.crack.geometry.setDrawRange(0, Math.round(crackLen * S.crackN) * 6);

  // back: the bar scans under the wafer
  if (on('back')) scan += dt * 0.55;
  const x = 13.5 * Math.sin(scan);
  S.G.mod_back_bar.position.x = -2 + x;
  const half = 2 * Math.sqrt(Math.max(0.01, 14.9 ** 2 - x * x));
  S.sheet.scale.z = S.lineB.scale.z = half;
  S.sheet.visible = S.lineB.visible = on('back');
  S.particle.visible = i === 2; S.blur.visible = i === 2 && br.rBadMm > 0;
  const hit = Math.exp(-(((x - S.PART.x) / 0.7) ** 2));
  if (hit > 0.6) seen = br.seen;
  S.found.visible = i === 2 && br.seen && seen;
  S.found.scale.setScalar(0.75 + 0.35 * hit);
  S.particle.material.emissiveIntensity = 0.5 + 4 * hit * (br.seen ? 1 : 0.1);

  // front and review: the light is on while the module works
  S.frontCone.visible = on('front'); S.revCone.visible = on('review');
  WAF.front.rotation.y += on('front') ? dt * 3 : 0;

  S.near.intensity = i === 1 ? 500 : i === 2 ? 450 : 0;
  if (i === 1) { S.near.position.copy(S.at('edge', 22, 6, 30)); S.near.target.position.copy(S.at('edge', 8, 10, 14)); }
  if (i === 2) { S.near.position.copy(S.at('back', 26, -22, 6)); S.near.target.position.copy(S.at('back', -2, 0, 14)); }
  V.update(dt);
  requestAnimationFrame(frame);
}
let spin = 0.5, scan = -1.2, seen = false;

story.go(0, true);
requestAnimationFrame(frame);
