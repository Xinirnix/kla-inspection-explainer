import '../shared/story.css';
import './style.css';
import * as THREE from 'three';
import { createViewer, createStory } from '../shared/viewer.js';
import { focus, rdl, sort, SUBSTRATES, DOF_UM, RES_UM, R_MM } from './model.js';
import { buildScene, WZ, R, EXAG, UM } from './scene.js';
import { focusTrace, drawFocus, drawRdl, drawDie } from './charts.js';
import { drawBins } from '../voyager/charts.js';

const $ = (id) => document.getElementById(id);
const state = { sub: 'bonded', bow: 120, af: 'on', afHz: 500, pix: 0.25, ls: 2, type: 'short', size: 0.15, care: 0.6, dw: 'on', deep: 'on', cut: 2 };
let f, r, so, tr;

const V = createViewer($('app'), { fov: 30 });
V.controls.minDistance = 3;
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

const CH = 'Advanced packaging · Kronos';
const steps = [
  {
    short: 'Load', chapter: CH,
    title: 'Packaging has become a fab of its own',
    sub: 'Chips are now stacked (3D IC) or fanned out onto dense redistribution layers (RDL) with copper pillars, bumps and through-silicon vias. KLA’s Kronos 1190XR inspects these wafers, which arrive bonded, thinned and warped, or already diced on a tape frame.',
    prompt: 'Switch the <b>substrate</b>: a thinned wafer bows like a dish, a diced one sits on tape in a metal frame.',
    cam: cam([[-26, 40, 72], [-2, 12, 0]], [[-22, 38, 64], [0, 11, 0]]),
  },
  {
    short: 'Focus', chapter: CH,
    title: 'Half a micron of focus on a curved wafer',
    sub: 'High-resolution optics have a tiny depth of focus: λ/NA² is about 0.5 µm here, yet a thinned wafer can bow hundreds of microns. An autofocus sensor measures the height ahead of the objective and a servo moves the head. If it lags, the edge of the wafer goes blurry.',
    prompt: 'Raise the <b>bow</b>, lower the <b>autofocus bandwidth</b>, or speed up with a bigger <b>pixel</b>, and watch the focus error leave the green band.',
    cam: cam([[-9, 12.5, 22], [0.4, 9.7, 0]], [[-8, 13, 20], [0.4, 10, 0]]),
  },
  {
    short: 'RDL', chapter: CH,
    title: 'Find a 150 nm defect between copper lines',
    sub: 'RDL copper lines are now a micron or two wide. A defect as wide as the space shorts two lines: a killer. Smaller ones narrow the gap and threaten reliability. KLA says Kronos inspects down to 150 nm, but only with small pixels and sharp focus.',
    prompt: 'Shrink the <b>line/space</b> and the <b>defect</b>; then go back and blur it with a bigger <b>pixel</b>.',
    cam: cam([[5, 17, 19], [0, 9.6, 0]], [[4, 15.5, 16], [0, 9.2, 0]]),
  },
  {
    short: 'Sort', chapter: CH,
    title: 'Inspect what matters, keep what is real',
    sub: 'Dummy copper fill, logos and test areas look noisy but are harmless. FlexPoint limits inspection to care areas, and DesignWise trims them with the chip design. DefectWise AI then separates real defects from nuisance, which cuts good dies thrown away (overkill) and defects let through (escapes).',
    prompt: 'Shrink the <b>care area</b>, add <b>DesignWise</b>, switch to <b>DefectWise</b> and move the <b>cut</b>.',
    cam: cam(screenCam(61, 2.3, -3), screenCam(54)),
  },
];
const story = createStory(steps, {
  flyTo: V.flyTo,
  onChange: (i) => {
    const show = [['head', 'wafer', 'frame', 'stage'], ['obj', 'af'], ['zoom', 'cu', 'defect'], []][i];
    Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = show.includes(k) && (k !== 'frame' || state.sub === 'diced') ? 1 : 0; });
    changed();
  },
});

function bindSeg(name, after) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; after?.(); sync(); changed(); });
  sync();
  return sync;
}
bindSeg('sub', () => { state.bow = SUBSTRATES[state.sub].bow; $('bow').value = state.bow; });
['af', 'type', 'dw', 'deep'].forEach((k) => bindSeg(k));
for (const id of ['bow', 'afHz', 'pix', 'ls', 'care', 'cut']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; changed(); });
}
const sizeTo = (v) => 0.05 * 200 ** (v / 1000);     // 0.05 .. 10 µm
$('size').value = (Math.log(state.size / 0.05) / Math.log(200)) * 1000;
$('size').addEventListener('input', (e) => { state.size = sizeTo(+e.target.value); changed(); });

const um = (v) => (v < 1 ? `${(v * 1000).toFixed(0)} nm` : `${v.toFixed(v < 10 ? 1 : 0)} µm`);

function drawWafer() {
  const c = waferCanvas, W = 2048;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, W);
  const diced = state.sub === 'diced';
  g.fillStyle = diced ? '#566b94' : '#18233a';
  g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.fill();
  const nd = 30, die = W / nd, gap = diced ? 9 : 3;
  for (let j = 0; j < nd; j++) for (let i = 0; i < nd; i++) {
    const x = i * die, y = j * die;
    if ([[x, y], [x + die, y], [x, y + die], [x + die, y + die]].some(([a, b]) => Math.hypot(a - W / 2, b - W / 2) > W / 2 - 4)) continue;
    g.fillStyle = '#2a4a7a'; g.fillRect(x + gap, y + gap, die - 2 * gap, die - 2 * gap);
    // fan-out: copper traces run from the pads in the middle to the bump row at two edges [drawn, not to scale]
    const cx = x + die / 2, half = die / 2 - gap - 5;
    g.strokeStyle = 'rgba(226,160,96,0.75)'; g.lineWidth = 1.3; g.fillStyle = '#e8b27a';
    g.beginPath();
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
      const xi = cx + (k - 3) * 3.2, xo = cx + (k - 3) * (half / 3.4), yc = y + die / 2;
      g.moveTo(xi, yc + s * 5); g.lineTo(xi, yc + s * 9); g.lineTo(xo, yc + s * (half - 9)); g.lineTo(xo, yc + s * half);
      g.rect(xo - 1.6, yc + s * half - 1.6, 3.2, 3.2);
    }
    g.stroke();
    g.fillStyle = '#16263f'; g.fillRect(cx - 12, y + die / 2 - 5, 24, 10);
  }
  S.waferTex.needsUpdate = true;
}

let lastSub = null;
function changed() {
  const sub = SUBSTRATES[state.sub];
  f = focus({ bowUm: state.bow, stepUm: sub.step, pixUm: state.pix, afHz: state.afHz, af: state.af === 'on' });
  r = rdl({ lsUm: state.ls, sizeUm: state.size, type: state.type, pixUm: state.pix, kept: f.kept });
  so = sort({ careFrac: state.care, designwise: state.dw === 'on', deep: state.deep === 'on', cut: state.cut });
  tr = focusTrace({ bowUm: state.bow, stepUm: sub.step, f, af: state.af === 'on' });

  $('v-bow').textContent = `${state.bow} µm`;
  $('v-afHz').textContent = `${state.afHz} Hz`;
  $('v-pix').textContent = um(state.pix);
  $('v-ls').textContent = `${state.ls} / ${state.ls} µm`;
  $('v-size').textContent = um(state.size);
  $('v-care').textContent = `${Math.round(state.care * 100)} % of die`;
  $('v-cut').textContent = state.cut.toFixed(1);

  drawFocus($('focus'), { tr });
  $('r-dof').textContent = `${um(DOF_UM)} · ${um(RES_UM)}`;
  $('r-err').textContent = um(Math.abs(f.err));
  $('r-err').className = Math.abs(f.err) <= DOF_UM / 2 ? 'good' : 'bad';
  $('r-kept').textContent = `${Math.round(f.kept * 100)} %`;
  $('r-kept').className = f.kept > 0.6 ? 'good' : 'bad';
  $('r-in').textContent = `${Math.round(f.inFocus * 100)} %`;
  $('r-in').className = f.inFocus > 0.9 ? 'good' : 'bad';
  $('r-wph').textContent = `${f.wph.toFixed(1)} (${f.v.toFixed(0)} mm/s)`;

  drawRdl($('rdl'), { ls: state.ls, size: state.size, type: state.type, r, kept: f.kept });
  $('r-killer').textContent = r.killer ? (state.type === 'short' ? 'yes: shorts two lines' : 'yes: cuts the line') : r.partial ? 'reliability risk' : 'not electrically';
  $('r-killer').className = r.killer ? 'bad' : '';
  $('r-snr').textContent = `${r.snr.toFixed(1)} · ${r.caught ? 'CAUGHT' : 'MISSED'}`;
  $('r-snr').className = r.caught ? 'good' : 'bad';

  drawDie($('die'), { careFrac: state.care, designwise: state.dw === 'on', nuisance: so.nuisance });
  drawBins($('bins'), { dprime: so.dprime, cut: state.cut, h: 110 });
  $('r-nuis').textContent = Math.round(so.nuisance).toLocaleString('en-US');
  $('r-nuis').className = so.nuisance > 100 ? 'bad' : 'good';
  $('r-over').textContent = `${Math.round(so.overkillDies)} of 700`;
  $('r-over').className = so.overkillDies > 20 ? 'bad' : 'good';
  $('r-esc').textContent = `${(so.doiLost * 100).toFixed(1)} %`;
  $('r-esc').className = so.doiLost > 0.05 ? 'bad' : 'good';

  if (state.sub !== lastSub) { lastSub = state.sub; drawWafer(); }
  S.bow(state.bow, sub.step);
  S.G.frame.visible = state.sub === 'diced';
  const perUm = S.showRdl({ ls: state.ls, size: state.size, type: state.type, caught: r.caught });
  S.L.zoom.element.textContent = `the spot under the lens, magnified ×${(Math.round(perUm * 100) * 100).toLocaleString('en-US')}`;   // 1 unit = 10 mm
  S.L.defect.element.textContent = `${{ short: 'short', open: 'open', residue: 'residue' }[state.type]} · ${um(state.size)} · ${r.caught ? 'caught' : 'missed'}`;
  S.L.frame.element.style.opacity = story.index === 0 && state.sub === 'diced' ? 1 : 0;
  drawScreen();
}

function drawScreen() {
  const g = screenCanvas.getContext('2d');
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = '#060a12'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#5fd3ff'; g.font = '600 24px "IBM Plex Mono", monospace';
  g.fillText(`KRONOS · ${SUBSTRATES[state.sub].label.toUpperCase()}`, 22, 42);
  const m = document.createElement('canvas');
  drawDie(m, { careFrac: state.care, designwise: state.dw === 'on', nuisance: so.nuisance, w: 272, h: 142, dpr: 3 });
  g.drawImage(m, 14, 58, 408, 213);
  // 700 dies of the wafer, one cell each: red ones are good dies thrown away
  const lost = Math.round(so.overkillDies), n = 700, cols = 50, cw = 398 / cols;
  for (let i = 0; i < n; i++) {
    g.fillStyle = (i * 293) % n < lost ? '#ff6b8a' : '#23406b';                // 293 is prime to 700: spreads them evenly
    g.fillRect(22 + (i % cols) * cw, 290 + Math.floor(i / cols) * 5.4, cw - 1.2, 4.2);
  }
  g.font = '500 13px "IBM Plex Mono", monospace'; g.fillStyle = '#8b94a3'; g.fillText('700 dies · red = good die rejected', 22, 384);
  [['NUISANCE', Math.round(so.nuisance).toLocaleString('en-US'), so.nuisance > 100 ? '#ff6b8a' : '#6dffb0'], ['OVERKILL', `${lost} dies`, lost > 20 ? '#ff6b8a' : '#6dffb0'],
    ['ESCAPES', `${(so.doiLost * 100).toFixed(1)} %`, so.doiLost > 0.05 ? '#ff6b8a' : '#6dffb0'], ['WAFERS / HOUR', f.wph.toFixed(1), '#e8ebf0']]
    .forEach(([k, v, c], i) => {
      g.font = '500 16px "IBM Plex Mono", monospace'; g.fillStyle = '#8b94a3'; g.fillText(k, 446, 92 + i * 76);
      g.font = '600 28px "IBM Plex Mono", monospace'; g.fillStyle = c; g.fillText(v, 446, 123 + i * 76);
    });
  S.screenTex.needsUpdate = true;
}

// ---------- animation: swath scan, head follows the bowed surface with lag ----------
let clock = 0, headZ = 0, lift = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  clock += dt;
  const sweep = Math.sin(clock * 0.45);                    // −1..1 along the swath
  const x = -sweep * R * 0.95, z = Math.sin(clock * 0.07) * R * 0.3;
  S.G.stage_x.position.x = x;
  S.G.stage_y.position.z = z;
  // surface height under the objective (wafer point at −x, −z), in µm
  const rr = (x * x + z * z) / (R * R);
  const surf = state.bow * rr;
  const target = state.af === 'on' ? surf : state.bow / 2;
  // visible servo lag: slower bandwidth = slower head [time scale stretched for the eye]
  const k = state.af === 'on' ? Math.min(1, dt * state.afHz / 40) : 1;
  headZ += (target - headZ) * k;
  const zoomed = story.index === 2;
  // step 3 lifts the lens onto the magnified view of its spot
  lift += ((zoomed ? S.TILE_Y + 1.2 - WZ : 0) - lift) * (1 - Math.exp(-dt * 14));
  const y = headZ * UM * EXAG;
  S.G.head.position.y = WZ + (zoomed ? lift : y + lift);
  S.zoom.visible = zoomed;
  // the light ends on the surface: with a focus error it lands wide of its narrowest point
  const gap = (headZ - surf) * UM * EXAG;
  const sharp = Math.abs(headZ - surf) <= (DOF_UM / 2) * 40;
  S.light.scale.y = zoomed ? 2.55 : Math.max(0.2, 1.38 + gap);
  S.light.material.color.set(zoomed ? (f.kept > 0.6 ? 0x9fe6ff : 0xff6b8a) : sharp ? 0x9fe6ff : 0xff6b8a);
  S.light.scale.x = S.light.scale.z = 1;
  S.afBeam.visible = state.af === 'on' && !zoomed;
  S.spot.visible = !zoomed;
  S.spot.position.set(0, WZ + surf * UM * EXAG + 0.02, 0);
  const wide = 1 + Math.min(6, Math.abs(headZ - surf) / 30);
  S.spot.scale.set(wide, 1, wide);
  S.spot.material.color.copy(S.light.material.color).multiplyScalar(sharp ? 3 : 1.6);
  V.update(dt);
  requestAnimationFrame(frame);
}

story.go(0, true);
requestAnimationFrame(frame);
