import * as THREE from 'three';
import '../shared/story.css';
import './style.css';
import { createViewer, createStory } from '../shared/viewer.js';
import { setup, respond, minDetectable, population, minScanTime, SURFACES, SNR_MIN } from './model.js';
import { buildScene, SURFACE_LOOK, R, WZ } from './scene.js';
import { drawMap, drawTrace, drawCurve, fmt, fmtSize, TYPE_COLOR } from './charts.js';
import { screenCanvas as makeScreen, drawConsole, screenCam } from '../bbp/wafer.js';

const $ = (id) => document.getElementById(id);

// ---------- state ----------
const DEFAULT_SIZE = { particle: 30e-9, pit: 40e-9, residue: 1e-6 };
const state = {
  surface: 'bare', illum: 'oblique', pcc: false,
  ptype: 'particle', psize: DEFAULT_SIZE.particle,
  pixUm: 3, scanS: 60, showMissed: false,
};
const PROBE = { x: 0.09, y: 0, r: 0.09 };   // metres, wafer-local: 90 mm from the centre
const pop = population();
let env, results, probeResp;

function recompute() {
  env = setup(state);
  results = pop.map((d) => respond(env, d.type, d.d, state.pcc));
  probeResp = respond(env, state.ptype, state.psize, state.pcc);
}

// ---------- viewer ----------
const V = createViewer($('app'));
V.rim.intensity = 0.15;           // the polished wafer mirrors this lamp
V.controls.minDistance = 6;
V.controls.maxDistance = 200;

const screenCanvas = makeScreen();
const mapCanvas = document.createElement('canvas');
const S = await buildScene(V.scene, screenCanvas);
window.__dbg = { S, V };   // handy in the console

// ---------- story ----------
const show = (...keys) => Object.entries(S.L).forEach(([k, l]) => { l.element.style.opacity = keys.includes(k) ? 1 : 0; });
let mode = 'scan';        // 'scan': spiral over the whole wafer · 'park': stay on the probe's track
const steps = [
  {
    short: 'Load', chapter: 'Unpatterned wafer · Surfscan',
    title: 'Load a wafer that has no pattern yet',
    sub: 'KLA\'s Surfscan® SP7XP checks bare wafers, smooth and rough films and fragile resists, to qualify and monitor tools, processes and materials before any chip pattern exists. The wafer is gripped only at its edge and spun under a fixed laser spot.',
    prompt: 'Pick a <b>surface</b>: rougher films scatter more background light (haze) and the small defects vanish from the map.',
    cam: [[24, 33, 54], [-3, 8.5, 0]],
    enter: () => { mode = 'scan'; restartScan(true); show('wafer', 'spindle', 'stage', 'coll'); },
  },
  {
    short: 'Illuminate', chapter: 'Unpatterned wafer · Surfscan',
    title: 'Hit it with a DUV laser',
    sub: 'A mirror-smooth wafer reflects the beam away like a mirror; only defects and roughness throw light sideways. A grazing (oblique) beam favours particles standing on the surface; normal illumination (NI, one of KLA\'s named modes) looks straight down into pits.',
    prompt: 'Choose <b>Pit (COP)</b>, then switch <b>Oblique ↔ Normal</b>: the pit is shadowed from a grazing beam.',
    cam: [[-7, 15, 27], [-1, 8.4, 0]],
    enter: () => { mode = 'park'; show('obl', 'ni', 'refl', 'probe'); },
  },
  {
    short: 'Collect', chapter: 'Unpatterned wafer · Surfscan',
    title: 'Catch the scattered light',
    sub: 'A collector mirror gathers light scattered by the defect onto detectors. Roughness scatters too: that haze is the noise floor. A small sphere scatters as its diameter to the sixth power (Rayleigh), so halving a particle costs 64× in signal.',
    prompt: 'Shrink the <b>probe defect</b> until its pulse sinks into the haze and the trace turns blue.',
    cam: [[5, 13.5, 28], [0, 8.8, 0]],
    enter: () => { mode = 'park'; show('coll', 'det', 'probe'); },
  },
  {
    short: 'Map', chapter: 'Unpatterned wafer · Surfscan',
    title: 'Map and bin every defect',
    sub: 'Each detection gets a position and a size bin; KLA adds image-based classification (IBC) with machine learning to sort defect types. A slower scan delivers more photons per pixel, which buys sensitivity at the cost of wafers per hour.',
    prompt: 'Stretch the <b>scan time</b>: smaller defects appear on the map, but <b>wafers per hour</b> drops.',
    cam: screenCam(S.G),
    // opens on the finished map, then scans again
    enter: () => { mode = 'scan'; scanClock = LOAD_S + SCAN_S; show(); },
  },
];
const story = createStory(steps, { flyTo: V.flyTo });

// ---------- controls ----------
function bindSeg(name, key, after) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[key]));
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    state[key] = b.dataset.v;
    after?.();
    sync();
    changed();
  });
  sync();
  return sync;
}
const syncSize = () => { $('size').value = (Math.log10(state.psize / 1e-8) / 3) * 1000; };
bindSeg('surface', 'surface');
bindSeg('illum', 'illum');
bindSeg('ptype', 'ptype', () => { state.psize = DEFAULT_SIZE[state.ptype]; syncSize(); });
syncSize();
$('size').addEventListener('input', (e) => { state.psize = 1e-8 * 10 ** ((3 * e.target.value) / 1000); changed(); });
$('pix').value = state.pixUm;
$('pix').addEventListener('input', (e) => { state.pixUm = +e.target.value; changed(); });
const scanTo = (v) => 5 * 60 ** (v / 1000);
$('scan').value = (Math.log(state.scanS / 5) / Math.log(60)) * 1000;
$('scan').addEventListener('input', (e) => { state.scanS = scanTo(+e.target.value); changed(); });
$('pcc').addEventListener('click', () => { state.pcc = !state.pcc; changed(); });
$('missed').addEventListener('click', () => { state.showMissed = !state.showMissed; changed(); });

// ---------- live sync ----------
const wafer = S.mats.get('wafer_disc')[0];
const markerColor = new THREE.Color();
const m4 = new THREE.Matrix4();
let mapDirty = true, minP = 0, lastR = 0;

function changed() {
  recompute();
  // wafer appearance follows the surface
  const look = SURFACE_LOOK[state.surface];
  wafer.color.set(look.color);
  wafer.roughness = look.roughness;
  wafer.metalness = look.metalness;
  wafer.iridescence = look.iridescence;
  if (look.iridescenceThicknessRange) wafer.iridescenceThicknessRange = look.iridescenceThicknessRange;
  S.mirror.visible = look.mirror > 0;
  S.mirror.material.uniforms.uShare.value = look.mirror;
  // beams
  S.beams.obl.visible = state.illum === 'oblique';
  S.beams.refl.visible = S.L.refl.visible = S.L.obl.visible = state.illum === 'oblique';
  S.L.ni.visible = state.illum === 'normal';
  S.beams.ni.visible = state.illum === 'normal';
  S.spotMesh.scale.set(state.illum === 'oblique' ? 2.92 : 1, 1, 1);   // 1/cos 70° stretch
  // probe marker colour = its type
  S.probeDot.material.color.set(TYPE_COLOR[state.ptype]);
  S.probeRing.material.color.set(TYPE_COLOR[state.ptype]);
  S.probeDot.scale.setScalar(0.6 + 0.25 * Math.log10(state.psize / 1e-8));

  // HUD text
  const pc = probeResp;
  $('v-size').textContent = fmtSize(state.psize);
  $('v-pix').textContent = `${state.pixUm.toFixed(1)} µm`;
  const tmin = minScanTime(state.pixUm * 1e-6);
  $('v-scan').textContent = `${env.T.toFixed(env.T < 20 ? 1 : 0)} s`;
  $('h-scan').textContent = tmin > state.scanS ? `held at ${tmin.toFixed(0)} s: sensor can't read ${state.pixUm.toFixed(1)} µm pixels faster [assumed rate]` : `photons per pixel grow with scan time`;
  $('h-surface').textContent = `haze ${SURFACES[state.surface].hazePpm} ppm${state.surface === 'resist' ? ' · 10× less light to spare the resist' : ''} [assumed]`;
  document.getElementById('pcc').classList.toggle('on', state.pcc);
  document.getElementById('missed').classList.toggle('on', state.showMissed);
  $('r-S').textContent = `${fmt(pc.S)} photons`;
  $('r-B').textContent = `${fmt(pc.B)} photons`;
  $('r-snr').textContent = `${fmt(pc.snr)}${pc.via === 'PCC' ? ' (PCC)' : ''}`;
  $('r-snr').className = pc.caught ? 'good' : 'bad';
  $('r-verdict').textContent = pc.caught ? `caught · ${pc.via}` : 'missed: below threshold';
  $('r-verdict').className = pc.caught ? 'good' : 'bad';
  minP = minDetectable(env, 'particle', state.pcc);
  $('r-minp').textContent = fmtSize(minP);
  $('r-minpit').textContent = fmtSize(minDetectable(env, 'pit', state.pcc));
  $('r-minres').textContent = fmtSize(minDetectable(env, 'residue', state.pcc));
  $('r-T').textContent = `${env.T.toFixed(1)} s + 15 s handling`;
  $('r-wph').textContent = env.wph.toFixed(0);
  drawCurve($('curve'), { env, pcc: state.pcc, probeType: state.ptype, probeD: state.psize });
  mapDirty = true;
}

/** Operator console: the live map, the bins and what this recipe costs. */
function drawScreen(caught, shown) {
  const n = { particle: 0, pit: 0, residue: 0 };
  pop.forEach((d, i) => { if (results[i].caught && d.r <= lastR) n[d.type]++; });
  const rows = [['DEFECTS CAUGHT', `${caught} / ${shown}`, '#6dffb0'], ['PARTICLES', String(n.particle), TYPE_COLOR.particle], ['PITS (COP)', String(n.pit), TYPE_COLOR.pit],
    ['RESIDUES', String(n.residue), TYPE_COLOR.residue], ['SMALLEST PARTICLE', fmtSize(minP)], ['WAFERS / HOUR', env.wph.toFixed(0)]];
  drawConsole(screenCanvas, `WAFER MAP · ${SURFACES[state.surface].label.toUpperCase()}`, rows, `scan ${env.T.toFixed(0)} s`).drawImage(mapCanvas, 66, 92, 700, 700);
}

// ---------- scan animation ----------
const LOAD_S = 1.6, SCAN_S = 9, HOLD_S = 3.5;
let scanClock = 0;
let spin = 0;
function restartScan(withLoad) { scanClock = withLoad ? 0 : LOAD_S; }

function updateMarkers(scannedR) {
  let n = 0;
  pop.forEach((d, i) => {
    if (d.r > scannedR) return;
    const res = results[i];
    if (!res.caught && !state.showMissed) return;
    const s = d.type === 'residue' ? 0.22 : 0.07 + 0.05 * Math.log10(d.d / 1e-8);
    m4.makeScale(s, s * 0.6, s).setPosition(d.x * 100, 0.06, -d.y * 100);
    S.markers.setMatrixAt(n, m4);
    markerColor.set(res.caught ? TYPE_COLOR[d.type] : 0x3a4250);
    S.markers.setColorAt(n, markerColor);
    n++;
  });
  S.markers.count = n;
  S.markers.instanceMatrix.needsUpdate = true;
  if (S.markers.instanceColor) S.markers.instanceColor.needsUpdate = true;
}

// probe marker sits 90 mm out on the wafer's +x axis
S.probe.position.set(PROBE.x * 100, 0.07, 0);

let last = performance.now();
let lastScanned = -1;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // stage + spin
  let rs, scannedR;
  if (mode === 'scan') {
    scanClock += dt;
    if (scanClock > LOAD_S + SCAN_S + HOLD_S) scanClock = 0;
    const tLoad = Math.min(1, scanClock / LOAD_S);
    S.G.wafer.position.y = THREE.MathUtils.lerp(WZ + 9, WZ, 1 - (1 - tLoad) ** 3) - 0;
    const tau = THREE.MathUtils.clamp((scanClock - LOAD_S) / SCAN_S, 0, 1);
    rs = R * tau;
    scannedR = tau * 0.15;
    spin += dt * Math.PI * 2 * 2.4;
  } else {
    S.G.wafer.position.y = WZ;
    rs = PROBE.r * 100;
    scannedR = 0.15;
    spin += dt * Math.PI * 2 * 0.55;
  }
  S.G.stage.position.x = -rs;
  S.G.spindle.rotation.y = spin;

  // flash when the probe defect passes under the spot
  const ang = ((spin % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const angDist = Math.min(ang, Math.PI * 2 - ang);
  const onTrack = Math.abs(rs - PROBE.r * 100) < 0.6 ? 1 : 0;
  const flash = onTrack * Math.exp(-((angDist / 0.09) ** 2));
  const strength = Math.min(1, probeResp.snr / (2 * SNR_MIN));
  S.rays.forEach((r) => r.userData.set(flash * (0.1 + 0.9 * strength)));
  S.mats.get('lit_ring').forEach((m) => m.emissive.setRGB(0.4 * flash * strength, 5 * flash * strength, 2.2 * flash * strength));
  // haze glow: brighter spot halo on rougher surfaces
  const hazeLevel = Math.min(1, Math.log10(1 + env.H * 1e8) / 3.2);
  S.glow.material.opacity = 0.25 + 0.5 * hazeLevel + 0.25 * flash * strength;
  S.glow.scale.setScalar(1.2 + 3 * hazeLevel + 2 * flash * strength);

  // markers + map
  const scannedRounded = Math.round(scannedR * 400) / 400;
  if (mapDirty || scannedRounded !== lastScanned) {
    lastR = scannedR;
    updateMarkers(scannedR);
    const probeInfo = { ...PROBE, caught: probeResp.caught };
    const { caught, shown } = drawMap(mapCanvas, { pop, results, scannedR, showMissed: state.showMissed, probe: probeInfo, w: 700, h: 700, title: false, dot: 2.3, bg: '#081019' });
    drawScreen(caught, shown);
    S.screenTex.needsUpdate = true;
    $('r-map').textContent = `${caught} caught of ${shown} passed`;
    lastScanned = scannedRounded;
    mapDirty = false;
  }
  drawTrace($('trace'), { resp: probeResp, phase: ang / (Math.PI * 2) + 0.5 });

  V.update(dt);
  requestAnimationFrame(frame);
}

changed();
story.go(0, true);
requestAnimationFrame(frame);
