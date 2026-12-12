import './style.css';
import * as SS from '../surfscan/model.js';
import * as BB from '../bbp/model.js';
import * as VY from '../voyager/model.js';
import * as EB from '../esl10/model.js';
import * as KR from '../kronos/model.js';
import * as IC from '../icos/model.js';

const $ = (id) => document.getElementById(id);
const WAFER_MM2 = Math.PI * 150 * 150;
const state = { need: 30, area: 0.5 * WAFER_MM2 * 1 };   // nm, mm²/h

// Bisection on log size for any "caught(size)" test.
function minSize(caught, lo, hi, it = 22) {
  if (!caught(hi)) return Infinity;
  let a = Math.log(lo), b = Math.log(hi);
  for (let i = 0; i < it; i++) { const m = (a + b) / 2; if (caught(Math.exp(m))) b = m; else a = m; }
  return Math.exp(b);
}
const logspace = (a, b, n) => Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1)));

// Each tool: sweep its speed knob, return points { area mm²/h, size nm, setting }.
const TOOLS = [
  {
    key: 'surfscan', name: 'Surfscan (unpatterned)', color: '#5fd3ff', href: '../surfscan/',
    curve: () => logspace(0.5, 25, 16).map((pixUm) => {
      const env = SS.setup({ surface: 'bare', illum: 'oblique', pixUm, scanS: 0 });
      return { area: env.wph * WAFER_MM2, size: SS.minDetectable(env, 'particle') * 1e9, setting: `${pixUm.toFixed(1)} µm pixel` };
    }),
  },
  {
    key: 'bbp', name: '39xx / 29xx (broadband plasma)', color: '#b58cff', href: '../bbp/',
    curve: () => [15, 20, 30, 45, 65, 100].map((pix) => {
      const base = { layer: 'poly', lambda: 245, na: 0.9, pitch: 60, defect: 'bridge', pix, scanS: 0, thr: 7 };
      const r0 = BB.inspect({ ...base, size: 30 });
      const size = minSize((s) => BB.inspect({ ...base, size: s }).caught, 3, 200, 9);
      return { area: r0.wph * WAFER_MM2, size, setting: `${pix} nm pixel` };
    }),
  },
  {
    key: 'voyager', name: 'Voyager / Puma (laser scanning)', color: '#ffb35c', href: '../voyager/',
    curve: () => logspace(0.15, 4, 14).map((dose) => {
      const p = { pitchNm: 400, incDeg: 70, dose, filter: true, newSensor: true };
      const r = VY.evaluate({ ...p, sizeNm: 30 });
      return { area: r.wph * WAFER_MM2, size: VY.minSize(p), setting: `dose ${dose.toFixed(2)}×${r.damage ? ' (resist damage)' : ''}` };
    }),
  },
  {
    key: 'esl10', name: 'eSL10 (e-beam)', color: '#7fe8ff', href: '../esl10/',
    curve: () => logspace(2, 40, 14).map((pix) => {
      const p = { E: 3, I: 2, pix, rateMHz: 100, defect: 'particle', depth: 2000, yellowstone: true, simul: true };
      const r = EB.evaluate({ ...p, size: 20 });
      return { area: r.mm2PerH, size: minSize((s) => EB.evaluate({ ...p, size: s }).caught, 0.5, 500), setting: `${pix.toFixed(0)} nm pixel` };
    }),
  },
  {
    key: 'kronos', name: 'Kronos (packaging wafers)', color: '#6dffb0', href: '../kronos/',
    curve: () => logspace(0.15, 1, 12).map((pixUm) => {
      const f = KR.focus({ bowUm: 120, stepUm: 0, pixUm, afHz: 500, af: true });
      const size = minSize((s) => KR.rdl({ lsUm: 2, sizeUm: s, type: 'short', pixUm, kept: f.kept }).caught, 0.02, 20);
      return { area: f.wph * WAFER_MM2, size: size * 1000, setting: `${(pixUm * 1000).toFixed(0)} nm pixel` };
    }),
  },
  {
    key: 'icos', name: 'ICOS T3/T7 (packaged chips)', color: '#ff6b8a', href: '../icos/',
    curve: () => logspace(4, 40, 12).map((pixUm) => {
      const c = IC.cycle({ rows: 4, pixUm, output: 'tray', sideOn: true });
      const probe = (s) => { IC.SURFACE_DEFECTS.__probe = { ...IC.SURFACE_DEFECTS.foreign, sizeUm: s }; return IC.surfaceDetect({ kind: '__probe', illum: 'both', colour: true, pixUm, sideOn: true, crackMode: false }).caught; };
      const size = minSize(probe, 0.5, 2000);
      delete IC.SURFACE_DEFECTS.__probe;
      // area inspected: top and bottom faces plus four sides of a 15 mm package [assumed 1 mm thick]
      const perUnit = 2 * IC.PKG_MM ** 2 + 4 * IC.PKG_MM * 1;
      return { area: c.uph * perUnit, size: size * 1000, setting: `${pixUm.toFixed(0)} µm pixel` };
    }),
  },
];

// ---------- chart ----------
const X0 = -2, X1 = 7, Y0 = 0, Y1 = 5;   // log10 mm²/h, log10 nm
function draw() {
  const cv = $('chart');
  const w = cv.clientWidth || 860, h = Math.round(w * 0.62);
  const dpr = Math.min(window.devicePixelRatio, 2);
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = `${h}px`;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = 78, B = 44, T = 14, Rm = 18;
  const X = (a) => L + ((Math.log10(a) - X0) / (X1 - X0)) * (w - L - Rm);
  const Y = (s) => T + ((Math.log10(s) - Y0) / (Y1 - Y0)) * (h - T - B);   // small defects at the top
  g.font = '11px "IBM Plex Mono", monospace';
  // grid + labels
  for (let e = X0; e <= X1; e++) {
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.moveTo(X(10 ** e), T); g.lineTo(X(10 ** e), h - B); g.stroke();
    g.fillStyle = '#8b94a3'; g.textAlign = 'center'; g.fillText(e >= 6 ? `${10 ** (e - 6)}M` : e >= 3 ? `${10 ** (e - 3)}k` : String(10 ** e), X(10 ** e), h - B + 16);
  }
  for (let e = Y0; e <= Y1; e++) {
    g.strokeStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.moveTo(L, Y(10 ** e)); g.lineTo(w - Rm, Y(10 ** e)); g.stroke();
    g.fillStyle = '#8b94a3'; g.textAlign = 'right'; g.fillText(e >= 3 ? `${10 ** (e - 3)} µm` : `${10 ** e} nm`, L - 8, Y(10 ** e) + 4);
  }
  g.textAlign = 'center'; g.fillText('area covered per hour, mm² (log)  →', (L + w) / 2, h - 8);
  g.save(); g.translate(12, (T + h - B) / 2); g.rotate(-Math.PI / 2); g.fillText('←  smaller defects caught (log)', 0, 0); g.restore();
  // references: one wafer per hour, 1000 hotspots
  [[WAFER_MM2, '1 wafer/h'], [WAFER_MM2 * 20, '20 wafers/h'], [0.1, '1,000 hotspots']].forEach(([a, t]) => {
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(X(a), T); g.lineTo(X(a), h - B); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#c9d0da'; g.textAlign = 'left'; g.fillText(t, X(a) + 4, T + 12);
  });
  // need region: tools must reach above-right of the point
  const nx = X(state.area), ny = Y(state.need);
  g.fillStyle = 'rgba(109,255,176,0.06)'; g.fillRect(nx, T, w - Rm - nx, ny - T);
  g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(nx, T); g.lineTo(nx, ny); g.lineTo(w - Rm, ny); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(nx, ny, 4, 0, 7); g.fill();
  // curves
  for (const t of TOOLS) {
    if (!t.pts) continue;
    const pts = t.pts.filter((p) => Number.isFinite(p.size) && p.area > 0).sort((a, b) => a.area - b.area);
    g.strokeStyle = t.color; g.lineWidth = 2.2; g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(X(p.area), Y(p.size)) : g.moveTo(X(p.area), Y(p.size)))); g.stroke();
    g.fillStyle = t.color;
    pts.forEach((p) => { g.beginPath(); g.arc(X(p.area), Y(p.size), 2.2, 0, 7); g.fill(); });
    const lab = pts[Math.floor(pts.length / 2)];
    if (lab) { g.textAlign = 'left'; g.fillText(t.name.split(' (')[0], X(lab.area) + 6, Y(lab.size) - 6); }
  }
}

function verdict() {
  const ul = $('verdict');
  ul.innerHTML = '';
  for (const t of TOOLS) {
    if (!t.pts) continue;
    const ok = t.pts.filter((p) => p.size <= state.need && p.area >= state.area);
    const best = ok.sort((a, b) => b.area - a.area)[0];
    const li = document.createElement('li');
    li.className = best ? '' : 'no';
    li.innerHTML = `<i style="background:${t.color}"></i><a href="${t.href}">${t.name}</a><small>${best ? best.setting : 'no setting'}</small>`;
    ul.appendChild(li);
  }
}

const fmtSize = (nm) => (nm >= 1000 ? `${(nm / 1000).toFixed(nm >= 10000 ? 0 : 1)} µm` : `${nm.toFixed(0)} nm`);
const fmtArea = (a) => (a >= WAFER_MM2 * 0.5 ? `${(a / WAFER_MM2).toFixed(1)} wafers/h` : a >= 1 ? `${a.toFixed(0)} mm²/h` : `${a.toFixed(2)} mm²/h`);
const needTo = (v) => 10 ** (Y0 + (v / 1000) * (Y1 - Y0));
const areaTo = (v) => 10 ** (X0 + (v / 1000) * (X1 - X0));
$('need').value = ((Math.log10(state.need) - Y0) / (Y1 - Y0)) * 1000;
$('area').value = ((Math.log10(state.area) - X0) / (X1 - X0)) * 1000;
function sync() {
  $('v-need').textContent = fmtSize(state.need);
  $('v-area').textContent = fmtArea(state.area);
  $('h-area').textContent = state.area < 10 ? 'hotspots or a few dies: e-beam territory' : state.area < WAFER_MM2 ? 'samples of the wafer' : 'whole wafers: inline monitoring';
  draw(); verdict();
}
$('need').addEventListener('input', (e) => { state.need = needTo(+e.target.value); sync(); });
$('area').addEventListener('input', (e) => { state.area = areaTo(+e.target.value); sync(); });
window.addEventListener('resize', draw);

// compute curves one tool per frame so the page stays responsive
sync();
(async () => {
  for (const t of TOOLS) {
    await new Promise((r) => setTimeout(r, 0));
    try { t.pts = t.curve(); } catch (e) { console.error(t.key, e); t.pts = []; }
    sync();
  }
  $('busy').textContent = '';
  window.__dbg = { TOOLS };
})();
