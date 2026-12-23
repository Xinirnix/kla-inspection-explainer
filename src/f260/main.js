import '../shared/story.css';
import './style.css';
import * as THREE from 'three';
import { createViewer, createStory } from '../shared/viewer.js';
import { throughput, seeThrough, coverage, sortCost, bestCut, FLOWS, SENSORS, DEFECTS } from './model.js';
import { buildScene, X, HOLD_Y, WAFER_Y, TAPE_Y, TRAY_Y, BIN_FLOOR, DIE_T } from './scene.js';
import { onTape, TAPE_LEN, TAPE_PITCH } from '../icos/tape.js';
import { drawStations, drawSpectrum, drawSidewall, drawNet, drawRows, drawSort } from './charts.js';

const $ = (id) => document.getElementById(id);
const state = {
  flow: 'w2t', die: 3, lnm: 1300, sensor: 'ingaas', path: 775, dop: '1e15',
  mods: { top: true, bot: true, swir: true, lgc: true }, cut: 3, usd: 5, esc: 400,
};
let tp, see, cov, so, best, dprime;

const V = createViewer($('app'), { fov: 30 });
V.camera.near = 0.05;
V.camera.updateProjectionMatrix();
V.controls.minDistance = 1;
Object.assign(V.key.shadow.camera, { left: -80, right: 80, top: 60, bottom: -60, far: 320 });
V.key.position.set(35, 130, 95);
V.scene.fog.near = 260; V.scene.fog.far = 700;
V.controls.maxDistance = 400;
const screenCanvas = document.createElement('canvas');
screenCanvas.width = 1280; screenCanvas.height = 800;
const waferCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, { screenCanvas, waferCanvas });
window.__dbg = { S, V };

// phones see a narrower, taller cut of the scene
const cam = (desk, phone) => (matchMedia('(max-width: 900px)').matches ? phone : desk);
/** Camera straight in front of the console screen; right/up shift the screen on the page to clear the title. */
function screenCam(dist, right = 0, up = 0) {
  const o = S.root.getObjectByName('console_screen');
  S.root.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  const n = new THREE.Vector3().fromBufferAttribute(o.geometry.attributes.normal, 0).transformDirection(o.matrixWorld);
  const side = new THREE.Vector3(0, 1, 0).cross(n).normalize(), top = n.clone().cross(side);
  const t = c.addScaledVector(side, -right).addScaledVector(top, -up);
  return [t.clone().addScaledVector(n, dist).toArray(), t.toArray()];
}

const CH = 'Die sorting · ICOS F260';
const steps = [
  {
    short: 'Sort', chapter: CH,
    title: 'Every die, every side, 40,000 times an hour',
    sub: 'After dicing, wafer-level packages and bare dies sit on tape in a metal frame. The F260 picks each one, inspects it on all six sides and places it on tape, or rejects it. KLA quotes up to 40,000 units per hour for dies from 0.5 to 10 mm.',
    prompt: 'Make the <b>die</b> bigger: more camera tiles per face, and at some point a camera, not the picker, sets the pace.',
    cam: cam([[-15, 60, 98], [-19, 10, 0]], [[-20, 58, 92], [-24, 9, 0]]),
    mode: 'full',
  },
  {
    short: 'SWIR', chapter: CH,
    title: 'Silicon is glass for short-wave infrared',
    sub: 'Dicing can leave hairline cracks in the sidewall, too fine for an electrical test. Silicon absorbs visible light within microns and most near-IR within tens to hundreds of microns, but beyond its 1.1 µm band edge the light goes straight through. KLA’s SWIR module uses that to look through the die and see the crack edge to edge.',
    prompt: 'Slide the <b>wavelength</b> down to near-IR and the crack disappears. Try a <b>silicon camera</b>, a thicker <b>path</b> or <b>heavy doping</b>.',
    cam: cam([[X.swir + 1.85, HOLD_Y + 0.62, 1.95], [X.swir, HOLD_Y + 0.02, 0]], [[X.swir + 1.3, HOLD_Y + 0.42, 1.4], [X.swir, HOLD_Y, 0]]),
    mode: 'swir',
  },
  {
    short: 'Six sides', chapter: CH,
    title: 'Each defect has a side it shows on',
    sub: 'Visible-light cameras see chipping and damage on the top and bottom faces. Sidewall cracks need the SWIR view. Cracks at the edge of a laser-grooved low-k stack hide under the surface, so KLA offers a dedicated laser groove crack module for them.',
    prompt: 'Every die here carries a defect. Switch <b>modules</b> off one by one and watch which ones start to escape.',
    cam: cam([[X.swir + 9, 20, 38], [X.swir + 1.5, 6.6, 0]], [[X.swir + 9, 20, 36], [X.swir + 0.5, 7, 0]]),
    mode: 'stations',
  },
  {
    short: 'Decide', chapter: CH,
    title: 'Overkill or underkill: where to set the cut',
    sub: 'Every die gets a crack score. Good dies score low but not zero (saw marks, edge texture), and cracked dies score high. Set the cut low and good dies are thrown away (overkill). Set it high and cracked dies ship (underkill). KLA calls the F260’s rates near-zero for both.',
    prompt: 'Move the <b>cut</b>, then change what a good die is worth and what a field failure costs. <b>Set cheapest</b> finds the balance.',
    cam: cam(screenCam(47, 1.8, -2.4), screenCam(42)),
    mode: 'full',
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['frame', 'top', 'pick', 'bot', 'swir', 'lgc', 'out', 'rej'], ['lin', 'lout', 'body'], ['bot', 'swir', 'lgc', 'die'], []][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) ? 1 : 0; });
    setMode(steps[i].mode);
    changed();
  },
});

function bindSeg(name, after) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; after?.(); sync(); changed(); });
  sync();
}
['flow', 'sensor', 'dop'].forEach((k) => bindSeg(k));
document.querySelectorAll('#mods').forEach((seg) => {
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', state.mods[b.dataset.v]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.mods[b.dataset.v] = !state.mods[b.dataset.v]; sync(); changed(); });
  sync();
});
// log sliders
const pathTo = (v) => Math.round(50 * 100 ** (v / 1000));            // 50 µm .. 5 mm
const usdTo = (v) => Math.round(0.1 * 10000 ** (v / 1000) * 100) / 100; // $0.10 .. $1,000
const escTo = (v) => Math.round(1 * 100000 ** (v / 1000));            // $1 .. $100k
const logInit = (id, val, f0, span) => { $(id).value = (Math.log(val / f0) / Math.log(span)) * 1000; };
logInit('path', state.path, 50, 100); logInit('usd', state.usd, 0.1, 10000); logInit('esc', state.esc, 1, 100000);
$('path').addEventListener('input', (e) => { state.path = pathTo(+e.target.value); changed(); });
$('usd').addEventListener('input', (e) => { state.usd = usdTo(+e.target.value); changed(); });
$('esc').addEventListener('input', (e) => { state.esc = escTo(+e.target.value); changed(); });
for (const id of ['die', 'lnm', 'cut']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
$('auto').addEventListener('click', (e) => { e.preventDefault(); state.cut = Math.round(best.cut * 20) / 20; $('cut').value = state.cut; changed(); });

const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(v < 10 ? 2 : 0)}`);
const um = (v) => (v >= 1e4 ? `${(v / 1e4).toFixed(v > 1e5 ? 0 : 1)} cm` : v >= 1000 ? `${(v / 1000).toFixed(1)} mm` : `${v.toFixed(v < 10 ? 1 : 0)} µm`);
const DEFECT_PPM = 3000;    // [assumed] 0.3 % of dies have a crack-type defect

function diesPerWafer(d) {
  const p = d + 0.06, R = 147;                       // kerf 60 µm, 3 mm edge exclusion [assumed]
  return Math.floor((Math.PI * R * R) / (p * p) - (Math.PI * 2 * R) / (p * Math.SQRT2));
}

let lastDie = null;
function changed() {
  tp = throughput({ dieMm: state.die, flow: state.flow, lgc: state.mods.lgc });
  see = seeThrough({ lnm: state.lnm, pathUm: state.path, doping: +state.dop, sensor: state.sensor });
  cov = coverage(state.mods, see.seen);
  dprime = Math.max(0.5, 6 * cov.caught - 1);          // [assumed] better coverage = cleaner separation
  const o = { dprime, defectPpm: DEFECT_PPM, dieUsd: state.usd, escapeUsd: state.esc };
  so = sortCost({ ...o, cut: state.cut });
  best = bestCut(o);

  $('v-die').textContent = `${state.die.toFixed(1)} × ${state.die.toFixed(1)} mm${state.die > 10 ? ' (option)' : ''}`;
  drawStations($('stations'), { tp });
  $('r-uph').textContent = Math.round(tp.uph).toLocaleString('en-US');
  $('r-uph').className = tp.uph >= 39999 ? 'good' : '';
  $('r-lim').textContent = tp.lim;
  const dpw = diesPerWafer(state.die);
  $('r-dpw').textContent = dpw.toLocaleString('en-US');
  const h = dpw / tp.uph;
  $('r-tpw').textContent = h >= 1 ? `${h.toFixed(1)} h` : `${Math.round(h * 60)} min`;

  $('v-lnm').textContent = `${state.lnm} nm`;
  $('v-path').textContent = um(state.path);
  const o1 = { pathUm: state.path, doping: +state.dop, sensor: state.sensor, lnm: state.lnm };
  drawSpectrum($('spectrum'), { o: o1 });
  drawSidewall($('sidewall'), { r: see });
  $('r-depth').textContent = um(see.depthUm);
  $('r-T').textContent = see.T < 1e-3 ? see.T.toExponential(1) : `${(see.T * 100).toFixed(1)} %`;
  $('r-T').className = see.T > 0.05 ? 'good' : 'bad';
  $('r-qe').textContent = `${Math.round(see.qe * 100)} %`;
  $('r-snr').textContent = `${see.snr < 0.1 ? '≈ 0' : see.snr.toFixed(1)} · ${see.seen ? 'CRACK SEEN' : 'MISSED'}`;
  $('r-snr').className = see.seen ? 'good' : 'bad';

  drawNet($('net'), { mods: state.mods });
  drawRows($('rows'), { cov });
  $('r-caught').textContent = `${(cov.caught * 100).toFixed(1)} %`;
  $('r-caught').className = cov.caught > 0.97 ? 'good' : 'bad';
  $('r-ir').textContent = see.seen ? `yes, ${state.lnm} nm` : `no: ${state.lnm} nm, ${SENSORS[state.sensor].label}`;
  $('r-ir').className = see.seen ? 'good' : 'bad';

  $('v-cut').textContent = state.cut.toFixed(2);
  $('v-usd').textContent = usd(state.usd);
  $('v-esc').textContent = usd(state.esc);
  drawSort($('sort'), { dprime, cut: state.cut, o, best });
  $('r-over').textContent = `${Math.round(so.overkill).toLocaleString('en-US')} ppm`;
  $('r-over').className = so.overkill > 1000 ? 'bad' : 'good';
  $('r-under').textContent = `${Math.round(so.underkill).toLocaleString('en-US')} ppm`;
  $('r-under').className = so.underkill > 30 ? 'bad' : 'good';
  $('r-cost').textContent = usd(so.cost);
  $('r-best').textContent = `${best.cut.toFixed(2)} · ${usd(best.cost)}`;

  if (state.die !== lastDie) { lastDie = state.die; drawWafer(); }
  S.G.tape.visible = S.G.reel.visible = state.flow !== 'w2tray';
  S.G.tray_out.visible = state.flow === 'w2tray';
  S.G.lgc.visible = state.mods.lgc;
  S.G.cam_top.visible = state.mods.top;
  S.G.cam_bot.visible = state.mods.bot;
  S.G.swir.visible = state.mods.swir;
  S.L.out.element.textContent = state.flow === 'w2tray' ? 'tray output' : 'tape output';
  S.L.lin.element.textContent = `${state.lnm} nm light in`;
  S.L.lout.element.textContent = see.seen ? 'camera sees the crack' : 'camera: crack lost';
  drawScreen();
}

function drawWafer() {
  const c = waferCanvas, W = 1024;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, W);
  g.fillStyle = '#3a4660'; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.fill();
  const pmm = W / 300, pitch = Math.max(2, state.die + 0.06) * pmm;
  g.strokeStyle = 'rgba(10,14,24,0.9)'; g.lineWidth = Math.max(1, 0.4 * pmm * (pitch > 6 ? 1 : 0.5));
  for (let x = W / 2 % pitch; x < W; x += pitch) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, W); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(W, x); g.stroke(); }
  if (pitch > 5) {
    g.fillStyle = 'rgba(217,163,92,0.55)';
    for (let y = W / 2 % pitch; y < W; y += pitch) for (let x = W / 2 % pitch; x < W; x += pitch) g.fillRect(x + pitch * 0.2, y + pitch * 0.2, pitch * 0.6, pitch * 0.6);
  }
  g.globalCompositeOperation = 'destination-in';
  g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.fill();
  g.globalCompositeOperation = 'source-over';
  S.waferTex.needsUpdate = true;
}

let good = 0, rej = 0;
function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 24px "IBM Plex Mono", monospace';
  g.fillText(`ICOS F260 · ${FLOWS[state.flow].label.toUpperCase()}`, 22, 42);
  const m = document.createElement('canvas');
  drawSort(m, { dprime, cut: state.cut, o: { dprime, defectPpm: DEFECT_PPM, dieUsd: state.usd, escapeUsd: state.esc }, best, w: 272, h: 208, dpr: 3 });
  g.drawImage(m, 14, 66, 408, 312);
  const num = (v) => Math.round(v).toLocaleString('en-US');
  [['UPH', num(tp.uph), '#e8ebf0'], ['OVERKILL', `${num(so.overkill)} ppm`, so.overkill > 1000 ? '#ff6b8a' : '#6dffb0'], ['UNDERKILL', `${num(so.underkill)} ppm`, so.underkill > 30 ? '#ff6b8a' : '#6dffb0'], ['COST / M DIES', usd(so.cost), '#e8ebf0']]
    .forEach(([k, v, c], i) => {
      g.font = '500 16px "IBM Plex Mono", monospace'; g.fillStyle = '#8b94a3'; g.fillText(k, 446, 92 + i * 76);
      g.font = '600 25px "IBM Plex Mono", monospace'; g.fillStyle = c; g.fillText(v, 446, 122 + i * 76);
    });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: one die per cycle, slowed down so the eye can follow ----------
const lerp = THREE.MathUtils.lerp;
const ease = (t) => t * t * (3 - 2 * t);
const rand = (a) => (Math.random() * 2 - 1) * a;
const REACH = S.CUP_Y;                                    // height of a held die's top with the nozzle up
const HOLD = HOLD_Y + DIE_T / 2 - REACH;                  // nozzle offset at a station
const P = { x: X.frame, y: 0, held: false, top: 0, bot: 0, lgc: 0, ir: 0 };
const tapeParts = [], outTray = [], bin = [], falling = [];
let mode = 'full', run = null, dt = 0, clock = 0, idx = 0, defect = null, status = '', tapePos = 0, tapeTodo = 0;
for (let s = TAPE_PITCH; s < TAPE_LEN; s += TAPE_PITCH) tapeParts.push({ s, bad: false });

function* move(sec, fn) { let t = 0; do { t += dt / sec; fn(Math.min(1, t)); yield; } while (t < 1); }
const goTo = (sec, x, y) => { const x0 = P.x, y0 = P.y; return move(sec, (t) => { P.x = lerp(x0, x, ease(t)); P.y = lerp(y0, y, ease(t)); }); };
/** Is this defect type caught by one module (more likely than not, by the coverage model)? */
const catches = (m) => defect && state.mods[m] && defect.p[m] * ((m === 'swir' || m === 'lgc') && !see.seen ? 0.15 : 1) > 0.5;

function newDie(always) {
  idx++;
  defect = always || idx % 3 === 0 ? DEFECTS[idx % DEFECTS.length] : null;
  status = 'found';
}
function* station(key, x) {
  if (!state.mods[key]) return;
  yield* goTo(Math.abs(P.x - x) > 14 ? 0.7 : 0.4, x, 0);        // travel high, above the cameras
  yield* goTo(0.25, x, HOLD);
  yield* move(key === 'swir' ? 1.1 : 0.6, (t) => { P[key === 'swir' ? 'ir' : key] = Math.sin(t * Math.PI); if (t > 0.5 && catches(key)) status = 'caught'; });
  yield* goTo(0.2, x, 0);
}
function* sortDie() {
  yield* station('bot', X.bot);
  yield* station('swir', X.swir);
  yield* station('lgc', X.lgc);
  if (defect && status !== 'caught') status = 'escapes';
  if (status === 'caught' && defect) {
    yield* goTo(0.45, X.rej, 0);
    yield* goTo(0.2, X.rej, 4.4 - REACH);
    P.held = false; rej++;
    falling.push({ p: new THREE.Vector3(X.rej, 4.3, 0), v: new THREE.Vector3(rand(1.5), 0, rand(4)), e: new THREE.Euler(), w: [rand(5), rand(4), rand(5)] });
  } else {
    const tray = state.flow === 'w2tray';
    if (tray && outTray.length >= 60) outTray.length = 0;
    const xo = tray ? X.trayOut + (outTray.length % 12 - 5.5) * TAPE_PITCH : X.tape;
    yield* goTo(0.6, xo, 0);
    yield* goTo(0.25, xo, (tray ? TRAY_Y : TAPE_Y) + DIE_T - REACH);
    P.held = false; good++;
    if (tray) outTray.push(!!defect); else { tapeParts.push({ s: 0, bad: !!defect }); tapeTodo += TAPE_PITCH; }
  }
  drawScreen();
  yield* goTo(0.2, P.x, 0);
}
function* fullCycle() {
  for (;;) {
    newDie(false);
    yield* goTo(0.9, X.frame, 0);
    if (state.mods.top) yield* move(0.4, (t) => { P.top = Math.sin(t * Math.PI); if (t > 0.5 && catches('top')) status = 'caught'; });
    yield* goTo(0.3, X.frame, WAFER_Y + DIE_T - REACH);
    P.held = true;
    yield* goTo(0.3, X.frame, 0);
    yield* sortDie();
  }
}
/** Step 3: only the stations, each time with another defect type. */
function* stationCycle() {
  for (;;) {
    newDie(true);
    P.x = X.bot - 9; P.y = 0; P.held = true;
    if (catches('top')) status = 'caught';                    // already seen from above, before the pick
    yield* sortDie();
  }
}
function setMode(m) {
  mode = m; clock = 0;
  Object.assign(P, { y: 0, held: false, top: 0, bot: 0, lgc: 0, ir: 0 });
  run = m === 'full' ? fullCycle() : m === 'stations' ? stationCycle() : null;
}

const IR = new THREE.Color(), OFF = new THREE.Color(0x55617a), CLEAR = new THREE.Color(0x8f78c8);
const GOOD = new THREE.Color(0x7f8db0), BAD = new THREE.Color(0xff4468);
const m4 = new THREE.Matrix4(), sc = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), q4 = new THREE.Quaternion();

/** The die in the SWIR light: how clear it looks and how much light comes out follow the absorption model. */
function lightDie(on) {
  const through = Math.min(1, see.T / 0.48);
  if (state.lnm < 760) IR.set(0xff4a30); else IR.set(0x7a2a60).lerp(new THREE.Color(0xb26bff), Math.min(1, (state.lnm - 760) / 300));   // false colour
  const half = Math.max(0.2, state.die / 10) / 2;
  for (const r of S.rays) {
    r.m.scale.set(0.88 - half, 0.055, Math.min(0.3, half * 1.7));
    r.m.position.x = half;
    r.m.material.color.copy(IR);
    r.m.material.opacity = on * (r.source ? 0.42 : 0.42 * through);
  }
  const lit = on * through;
  S.silicon.opacity = 1 - 0.62 * lit;
  S.silicon.color.copy(OFF).lerp(CLEAR, lit);
  S.silicon.emissive.copy(IR); S.silicon.emissiveIntensity = 0.55 * lit;
  S.silicon.depthWrite = lit < 0.2;
  S.dieLight.color.copy(IR); S.dieLight.intensity = 0.5 * lit;
  S.crackMat.opacity = on * Math.min(1, see.snr / 12) * (see.seen ? 1 : 0.35);
}

function frame(now) {
  dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  if (mode === 'swir') { P.x = X.swir; P.y = HOLD; P.held = true; P.ir = 0.88 + 0.12 * Math.sin(clock * 2.4); } else run?.next();

  const size = Math.max(0.05, state.die / 10), pitch = (state.die + 0.06) / 10;
  // frame indexes the next die under the pick point (serpentine near the centre)
  const col4 = (idx % 8) - 4, row = Math.floor(idx / 8) % 8 - 4, soft = 1 - Math.exp(-dt * 7);
  S.G.frame.position.x = lerp(S.G.frame.position.x, -col4 * pitch, soft);
  S.G.frame.position.z = lerp(S.G.frame.position.z, -row * pitch, soft);
  S.G.pick.position.x = P.x;
  S.G.nozzle.position.y = P.y;
  S.die.visible = P.held;
  S.die.scale.set(size, DIE_T, size);
  S.die.position.set(P.x, REACH + P.y - DIE_T / 2, 0);
  S.crack.visible = mode === 'swir' || !!defect?.ir;
  S.outline.visible = mode === 'swir'; S.bumps.visible = mode !== 'swir';
  lightDie(mode === 'swir' || P.ir > 0 ? P.ir : 0);
  S.closeUp.intensity = mode === 'swir' ? 60 : 0;

  // cameras: ring light on, cone of light, a flash on the die
  S.ringMat.top.emissiveIntensity = 0.15 + 4 * P.top; S.ringMat.bot.emissiveIntensity = 0.15 + 4 * P.bot;
  S.flash.top.material.opacity = 0.4 * P.top; S.flash.bot.material.opacity = 0.5 * P.bot;
  S.flash.lgc.children.forEach((a) => { a.children[0].material.opacity = 0.7 * P.lgc; });
  S.spot.position.set(P.top ? X.top : P.x, P.top ? 6 : HOLD_Y - 0.8, 0.4);
  S.spot.intensity = 12 * Math.max(P.top, P.bot, 0.4 * P.lgc);

  if (mode === 'stations' && defect) {
    const el = S.L.die.element, name = defect.label.toLowerCase();
    el.textContent = status === 'caught' ? `${name}: caught` : status === 'escapes' ? `${name}: escapes` : name;
    el.style.opacity = P.held ? 1 : 0;
    el.style.color = status === 'caught' ? '#6dffb0' : status === 'escapes' ? '#ff6b8a' : '';
  }
  updateParts(size);
  V.update(dt);
  requestAnimationFrame(frame);
}

function updateParts(size) {
  const adv = Math.min(tapeTodo, dt * 9);
  tapeTodo -= adv; tapePos += adv;
  S.G.reel.rotation.z += adv / 9; S.G.cover_reel.rotation.z -= adv / 2.7;
  tapeParts.forEach((p) => { p.s += adv; });
  while (tapeParts.length && tapeParts[0].s > TAPE_LEN) tapeParts.shift();
  S.tape.index(tapePos, Math.max(0.35, (size + 0.25) / 1.72));
  const put = (im, k, c) => { im.setMatrixAt(k, m4); im.setColorAt(k, c); };
  const done = (im, k) => { im.count = k; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; };
  sc.makeScale(size, DIE_T, size);
  let k = 0;
  if (state.flow === 'w2tray') outTray.forEach((bad, i) => { m4.copy(sc).setPosition(X.trayOut + (i % 12 - 5.5) * TAPE_PITCH, TRAY_Y + DIE_T / 2, (Math.floor(i / 12) - 2) * 2.5 - S.trayShift); put(S.outParts, k++, bad ? BAD : GOOD); });
  else for (const p of tapeParts) { onTape(m4, p.s, DIE_T / 2).multiply(sc); put(S.outParts, k++, p.bad ? BAD : GOOD); }
  // the tray indexes front to back, so the row being filled lies under the pick line
  S.trayShift = lerp(S.trayShift ?? 0, (Math.min(4, Math.floor(outTray.length / 12)) - 2) * 2.5, 1 - Math.exp(-dt * 9));
  S.G.tray_out.position.z = -S.trayShift;
  done(S.outParts, k);

  for (let i = falling.length - 1; i >= 0; i--) {                 // slowed four times to be seen
    const f = falling[i];
    f.v.y -= (981 / 16) * dt; f.p.addScaledVector(f.v, dt);
    f.e.x += f.w[0] * dt; f.e.y += f.w[1] * dt; f.e.z += f.w[2] * dt;
    if (f.p.y > BIN_FLOOR + 0.1) continue;
    if (bin.length >= 32) bin.length = 0;
    bin.push({ p: f.p.clone().setY(BIN_FLOOR + 0.06 + Math.floor(bin.length / 9) * 0.1), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0.1), rand(3), rand(0.1))) });
    falling.splice(i, 1);
  }
  k = 0;
  for (const b of bin) { m4.compose(b.p, b.q, one).multiply(sc); put(S.rejParts, k++, BAD); }
  for (const f of falling) { m4.compose(f.p, q4.setFromEuler(f.e), one).multiply(sc); put(S.rejParts, k++, BAD); }
  done(S.rejParts, k);
}

S.trayShift = 0;
story.go(0, true);
requestAnimationFrame(frame);
