import './style.css';
import * as SS from '../surfscan/model.js';
import * as BB from '../bbp/model.js';
import * as VY from '../voyager/model.js';
import * as EB from '../esl10/model.js';
import * as KR from '../kronos/model.js';
import * as IC from '../icos/model.js';
import { fit, halo, showTip, hideTip, FONT } from './canvas.js';

const $ = (id) => document.getElementById(id);
const WAFER_MM2 = Math.PI * 150 * 150;
const state = { need: 30, area: 0.5 * WAFER_MM2, view: 'all', hot: null };   // nm, mm²/h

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
    key: 'surfscan', name: 'Surfscan (unpatterned)', color: '#338ced', short: 'Surfscan', job: 'Bare wafers and blanket films only, no pattern', href: '../surfscan/',
    curve: () => logspace(0.5, 25, 16).map((pixUm) => {
      const env = SS.setup({ surface: 'bare', illum: 'oblique', pixUm, scanS: 0 });
      return { area: env.wph * WAFER_MM2, size: SS.minDetectable(env, 'particle') * 1e9, setting: `${pixUm.toFixed(1)} µm pixel` };
    }),
  },
  {
    key: 'bbp', name: '39xx / 29xx (broadband plasma)', color: '#9887ef', short: '39xx / 29xx', job: 'Patterned wafers, critical layers', href: '../bbp/',
    // One simulated die pair is a single noise draw on a 5 nm grid, so the smallest size jumps about
    // between pixel settings. Interpolate SNR(size) at each pixel and draw a power law through them.
    curve: () => {
      const base = { layer: 'poly', lambda: 245, na: 0.9, pitch: 60, defect: 'bridge', scanS: 0, thr: 7 };
      const sizes = [10, 15, 20, 30, 40, 50, 60, 80, 100, 120];
      const raw = [15, 20, 30, 45, 65].map((pix) => {
        const r = sizes.map((size) => BB.inspect({ ...base, pix, size }));
        const k = r.findIndex((q) => q.snr >= base.thr);
        if (k < 0) return null;
        const a = k ? r[k - 1].snr : 0, f = k ? (base.thr - a) / (r[k].snr - a) : 1;
        return { pix, area: r[0].wph * WAFER_MM2, size: k ? sizes[k - 1] * (sizes[k] / sizes[k - 1]) ** f : sizes[0] };
      }).filter((p) => p && Number.isFinite(p.size));
      const mx = raw.reduce((s, p) => s + Math.log(p.pix), 0) / raw.length, my = raw.reduce((s, p) => s + Math.log(p.size), 0) / raw.length;
      const m = raw.reduce((s, p) => s + (Math.log(p.pix) - mx) * (Math.log(p.size) - my), 0) / raw.reduce((s, p) => s + (Math.log(p.pix) - mx) ** 2, 0);
      return raw.map((p) => ({ area: p.area, size: Math.exp(my + m * (Math.log(p.pix) - mx)), setting: `${p.pix} nm pixel` }));
    },
  },
  {
    key: 'voyager', name: 'Voyager / Puma (laser scanning)', color: '#d28e05', short: 'Voyager / Puma', job: 'Patterned wafers, also after develop', href: '../voyager/',
    curve: () => logspace(0.15, 4, 14).map((dose) => {
      const p = { pitchNm: 400, incDeg: 70, dose, filter: true, newSensor: true };
      const r = VY.evaluate({ ...p, sizeNm: 30 });
      return { area: r.wph * WAFER_MM2, size: VY.minSize(p), setting: `dose ${dose.toFixed(2)}×${r.damage ? ' (resist damage)' : ''}` };
    }),
  },
  {
    key: 'esl10', name: 'eSL10 (e-beam)', color: '#e24d8b', short: 'eSL10 e-beam', job: 'Hotspots and small areas, deep structures', href: '../esl10/',
    curve: () => logspace(2, 40, 14).map((pix) => {
      const p = { E: 3, I: 2, pix, rateMHz: 100, defect: 'particle', depth: 2000, yellowstone: true, simul: true };
      const r = EB.evaluate({ ...p, size: 20 });
      return { area: r.mm2PerH, size: minSize((s) => EB.evaluate({ ...p, size: s }).caught, 0.5, 500), setting: `${pix.toFixed(0)} nm pixel` };
    }),
  },
  {
    key: 'kronos', name: 'Kronos (packaging wafers)', color: '#00a888', short: 'Kronos', job: 'Advanced packaging wafers', href: '../kronos/',
    curve: () => logspace(0.15, 1, 12).map((pixUm) => {
      const f = KR.focus({ bowUm: 120, stepUm: 0, pixUm, afHz: 500, af: true });
      const size = minSize((s) => KR.rdl({ lsUm: 2, sizeUm: s, type: 'short', pixUm, kept: f.kept }).caught, 0.02, 20);
      return { area: f.wph * WAFER_MM2, size: size * 1000, setting: `${(pixUm * 1000).toFixed(0)} nm pixel` };
    }),
  },
  {
    key: 'icos', name: 'ICOS T3/T7 (packaged chips)', color: '#e76624', short: 'ICOS T3/T7', job: 'Finished packages, not wafers', href: '../icos/',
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

const DOMAINS = {
  all: { x: [0.5, 4e7], y: [3, 1e5] },
  wafer: { x: [3e4, 4e7], y: [8, 1000] },
};
const FULL = DOMAINS.all;
const lg = Math.log10;
const XTICKS = [[1, '1'], [10, '10'], [100, '100'], [1e3, '1,000'], [1e4, '10,000'], [WAFER_MM2, '1 wafer'], [10 * WAFER_MM2, '10'], [100 * WAFER_MM2, '100']];
const YTICKS = [3, 10, 30, 100, 300, 1e3, 1e4, 1e5];

const fmtSize = (nm) => (nm >= 1000 ? `${(nm / 1000).toFixed(nm >= 10000 ? 0 : 1)} µm` : `${nm.toFixed(nm < 10 ? 1 : 0)} nm`);
const fmtArea = (a) => (a >= WAFER_MM2 * 0.1 ? `${(a / WAFER_MM2).toFixed(a >= WAFER_MM2 * 10 ? 0 : 1)} wafers/h` : a >= 10 ? `${Math.round(a).toLocaleString('en-US')} mm²/h` : `${a.toFixed(1)} mm²/h`);

// ---------- chart ----------
let geo = null;
function draw() {
  const cv = $('chart');
  const small = cv.clientWidth < 560;
  const h = Math.round(small ? Math.max(360, cv.clientWidth * 1.1) : cv.clientWidth * 0.64);
  const [g, w] = fit(cv, h);
  const D = DOMAINS[state.view];
  const L = small ? 58 : 66, B = 48, T = 12, Rm = 12;
  const X = (a) => L + ((lg(a) - lg(D.x[0])) / (lg(D.x[1]) - lg(D.x[0]))) * (w - L - Rm);
  const Y = (s) => T + ((lg(s) - lg(D.y[0])) / (lg(D.y[1]) - lg(D.y[0]))) * (h - T - B);   // small defects at the top
  geo = { X, Y, L, T, R: w - Rm, B: h - B, D };
  const inX = (a) => a >= D.x[0] && a <= D.x[1], inY = (s) => s >= D.y[0] && s <= D.y[1];

  // where whole-wafer inspection starts
  const xw = X(WAFER_MM2);
  g.fillStyle = 'rgba(120,160,220,0.05)'; g.fillRect(xw, T, w - Rm - xw, h - T - B);

  g.lineWidth = 1;
  let lastX = -99;
  for (const [a, t] of XTICKS) {
    if (!inX(a)) continue;
    const x = X(a), wafer = a === WAFER_MM2;
    g.strokeStyle = wafer ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.07)';
    g.beginPath(); g.moveTo(x, T); g.lineTo(x, h - B); g.stroke();
    const tw = g.measureText(t).width;
    if (x - tw / 2 < lastX + 8) continue;
    lastX = x + tw / 2;
    g.fillStyle = wafer ? '#e8ebf0' : '#9aa4b3'; g.textAlign = 'center'; g.fillText(t, Math.min(x, w - tw / 2 - 2), h - B + 17);
  }
  g.fillStyle = '#9aa4b3';
  const split = Math.max(L, X(1e4));
  if (state.view === 'all') { g.textAlign = 'center'; g.fillText(small ? 'mm²/h' : 'mm² per hour', (L + split) / 2, h - 10); }
  g.textAlign = 'right'; g.fillText(small ? 'wafers/h →' : '300 mm wafers per hour →', w - Rm, h - 10);
  for (const s of YTICKS) {
    if (!inY(s)) continue;
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(L, Y(s)); g.lineTo(w - Rm, Y(s)); g.stroke();
    g.fillStyle = '#9aa4b3'; g.textAlign = 'right'; g.fillText(s >= 1000 ? `${s / 1000} µm` : `${s} nm`, L - 8, Y(s) + 4);
  }
  g.textAlign = 'left';

  // the part of the chart that meets the need
  const nx = Math.min(w - Rm, Math.max(L, X(state.area))), ny = Math.min(h - B, Math.max(T, Y(state.need)));
  g.fillStyle = 'rgba(109,255,176,0.09)'; g.fillRect(nx, T, w - Rm - nx, ny - T);

  // curves: dim outside the target zone, bright inside it
  const boxes = [], dots = [];
  g.save(); g.beginPath(); g.rect(L, T, w - L - Rm, h - T - B); g.clip();
  for (const t of TOOLS) {
    if (!t.pts?.length) continue;
    const path = () => { g.beginPath(); t.pts.forEach((p, i) => (i ? g.lineTo(X(p.area), Y(p.size)) : g.moveTo(X(p.area), Y(p.size)))); };
    const faded = state.hot && state.hot !== t.key;
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = t.color;
    g.globalAlpha = faded ? 0.25 : 0.75; g.lineWidth = state.hot === t.key ? 3.5 : 2; path(); g.stroke();
    g.save(); g.beginPath(); g.rect(nx, T, w, ny - T); g.clip(); g.globalAlpha = faded ? 0.4 : 1; g.lineWidth = 4.5; path(); g.stroke(); g.restore();
    g.globalAlpha = 1;
    for (const p of t.pts) dots.push({ x: X(p.area), y: Y(p.size), t, p });
  }
  g.restore();

  // the target handle
  g.strokeStyle = '#6dffb0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(nx, T); g.lineTo(nx, ny); g.lineTo(w - Rm, ny); g.stroke();
  boxes.push([nx - 14, ny - 14, 28, 28]);

  // direct labels: first free spot around the curve
  g.font = `600 ${small ? 11.5 : 12.5}px ${FONT}`;
  const vis = dots.filter((d) => inX(d.p.area) && inY(d.p.size));
  const ink = dots.flatMap((d, i) => { const e = dots[i + 1]; return e?.t === d.t ? [0, 0.2, 0.4, 0.6, 0.8].map((f) => ({ x: d.x + (e.x - d.x) * f, y: d.y + (e.y - d.y) * f })) : [d]; });
  for (const t of TOOLS) {
    const own = vis.filter((d) => d.t === t);
    if (!own.length) continue;
    const tw = g.measureText(t.short).width + 16, th = 16;
    let best = null;
    for (const [bias, d] of own.map((d, i) => [Math.abs(i - own.length / 2) * 0.6, d])) for (const r of [12, 26, 44]) for (const [ux, uy] of [[0, -1], [0, 1], [1, -0.6], [-1, 0.6], [1, 0.6], [-1, -0.6]]) {
      const bx = d.x + ux * r - (ux > 0 ? 0 : ux < 0 ? tw : tw / 2), by = d.y + uy * r - th / 2;
      if (bx < L + 2 || bx + tw > w - Rm || by < T || by + th > h - B) continue;
      let cost = bias + r * 0.35;
      for (const [a, b, c, e] of boxes) if (bx < a + c && bx + tw > a && by < b + e && by + th > b) cost += 400;
      for (const q of ink) if (q.x > bx - 4 && q.x < bx + tw + 4 && q.y > by - 3 && q.y < by + th + 3) cost += 20;
      if (Math.abs(bx - nx) < 4 || (bx < nx && bx + tw > nx && by < ny)) cost += 40;
      if (!best || cost < best.cost) best = { cost, bx, by, d };
    }
    if (!best) continue;
    boxes.push([best.bx, best.by, tw, th]);
    g.globalAlpha = state.hot && state.hot !== t.key ? 0.45 : 1;
    g.fillStyle = t.color; g.beginPath(); g.arc(best.bx + 5, best.by + 8, 4, 0, 7); g.fill();
    halo(g, t.short, best.bx + 13, best.by + 12, '#eef1f5');
    g.globalAlpha = 1;
  }
  g.font = `12px ${FONT}`;
  const zone = 'meets your need';
  if (w - Rm - nx > 130 && ny - T > 24) { g.fillStyle = '#8fe8bb'; g.textAlign = 'right'; g.fillText(zone, w - Rm - 6, T + 15); g.textAlign = 'left'; }
  g.fillStyle = '#fff'; g.strokeStyle = '#0d1118'; g.lineWidth = 2; g.beginPath(); g.arc(nx, ny, 8, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(109,255,176,0.8)'; g.beginPath(); g.arc(nx, ny, 12, 0, 7); g.stroke();
  geo.dots = vis; geo.nx = nx; geo.ny = ny;
}

// ---------- which tools reach the target ----------
function reach(t) {
  // walk the drawn line, not only its sample points
  let ok = null, atNeed = null, smallest = null;
  for (let i = 0; i + 1 < t.pts.length; i++) for (let k = 0; k <= 24; k++) {
    const a = t.pts[i], b = t.pts[i + 1], f = k / 24;
    const p = { area: a.area * (b.area / a.area) ** f, size: a.size * (b.size / a.size) ** f, setting: (f < 0.5 ? a : b).setting };
    if (!smallest || p.size < smallest.size) smallest = p;
    if (p.size <= state.need && (!atNeed || p.area > atNeed.area)) atNeed = p;
  }
  if (atNeed && atNeed.area >= state.area) ok = atNeed;
  return { ok, atNeed, smallest };
}
function verdict() {
  const ul = $('verdict'), rows = TOOLS.filter((t) => t.pts?.length).map((t) => ({ t, ...reach(t) }));
  const n = rows.filter((r) => r.ok).length;
  $('v-title').textContent = n ? `${n} of ${rows.length} tools reach it` : 'No tool reaches this';
  ul.innerHTML = rows.sort((a, b) => !!b.ok - !!a.ok).map(({ t, ok, atNeed, smallest }) => `<li class="${ok ? '' : 'no'}" data-k="${t.key}"><i style="background:${t.color}"></i><a href="${t.href}">${t.name}</a><b>${ok ? '✓ reaches it' : atNeed ? 'too slow' : smallest ? 'misses it' : ''}</b><small>${
    ok ? `up to ${fmtArea(ok.area)} at ${ok.setting}` : atNeed ? `at this size only ${fmtArea(atNeed.area)}` : `catches ${fmtSize(smallest.size)} at best`}. ${t.job}.</small></li>`).join('');
}
function table() {
  $('table').innerHTML = `<table><thead><tr><th>Tool and setting</th><th>Area per hour</th><th>Smallest defect</th></tr></thead><tbody>${
    TOOLS.filter((t) => t.pts).map((t) => t.pts.map((p) => `<tr><td>${t.short}, ${p.setting}</td><td>${fmtArea(p.area)}</td><td>${fmtSize(p.size)}</td></tr>`).join('')).join('')}</tbody></table>`;
}

// ---------- controls ----------
const PRESETS = [
  ['25 nm particles, 20 wafers/h', 25, 20 * WAFER_MM2],
  ['10 nm defects at hotspots', 10, 10],
  ['200 nm RDL shorts, 5 wafers/h', 200, 5 * WAFER_MM2],
  ['10 µm marks on packages', 1e4, 50 * WAFER_MM2],
];
const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));
const toV = (v, [a, b]) => (1000 * (lg(v) - lg(a))) / (lg(b) - lg(a));
const fromV = (v, [a, b]) => a * (b / a) ** (v / 1000);
function sync() {
  $('need').value = toV(state.need, FULL.y); $('area').value = toV(state.area, FULL.x);
  $('v-need').textContent = fmtSize(state.need);
  $('v-area').textContent = fmtArea(state.area);
  $('need').setAttribute('aria-valuetext', fmtSize(state.need)); $('area').setAttribute('aria-valuetext', fmtArea(state.area));
  $('h-area').textContent = state.area < 100 ? 'a few hotspots: e-beam territory' : state.area < WAFER_MM2 ? 'part of one wafer' : 'whole wafers: inline monitoring';
  document.querySelectorAll('#presets button').forEach((b, i) => b.classList.toggle('on', Math.abs(PRESETS[i][1] / state.need - 1) < 0.02 && Math.abs(PRESETS[i][2] / state.area - 1) < 0.02));
  draw(); verdict();
}
$('presets').innerHTML = PRESETS.map((p) => `<button>${p[0]}</button>`).join('');
$('presets').addEventListener('click', (e) => {
  const i = [...$('presets').children].indexOf(e.target.closest('button'));
  if (i < 0) return;
  [, state.need, state.area] = PRESETS[i];
  const D = DOMAINS[state.view];
  if (clamp(state.need, D.y) !== state.need || clamp(state.area, D.x) !== state.area) setView('all');
  sync();
});
$('need').addEventListener('input', (e) => { state.need = fromV(+e.target.value, FULL.y); sync(); });
$('area').addEventListener('input', (e) => { state.area = fromV(+e.target.value, FULL.x); sync(); });
const seg = document.querySelector('[data-seg="view"]');
function setView(v) { state.view = v; seg.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); }); }
seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setView(b.dataset.v); draw(); } });
setView('all');

// drag the target; otherwise the nearest setting shows its numbers
const cv = $('chart');
const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
let drag = false;
const moveTo = (x, y) => {
  const { L, R, T, B, D } = geo;
  state.area = D.x[0] * (D.x[1] / D.x[0]) ** Math.min(1, Math.max(0, (x - L) / (R - L)));
  state.need = D.y[0] * (D.y[1] / D.y[0]) ** Math.min(1, Math.max(0, (y - T) / (B - T)));
  sync();
};
cv.addEventListener('pointerdown', (e) => {
  const [x, y] = at(e);
  if (Math.hypot(x - geo.nx, y - geo.ny) < (e.pointerType === 'touch' ? 34 : 18)) { drag = true; cv.setPointerCapture(e.pointerId); hideTip(); e.preventDefault(); } else hover(e);
});
// a touch that starts on the target drags it instead of scrolling the page
cv.addEventListener('touchstart', (e) => { const [x, y] = at(e.touches[0]); if (Math.hypot(x - geo.nx, y - geo.ny) < 34) e.preventDefault(); }, { passive: false });
cv.addEventListener('pointermove', (e) => { if (drag) moveTo(...at(e)); else hover(e); });
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { drag = false; });
cv.addEventListener('pointerleave', () => { hideTip(); setHot(null); });
function hover(e) {
  const [x, y] = at(e);
  let b = null;
  for (const d of geo.dots) { const r = Math.hypot(d.x - x, d.y - y); if (r < 26 && (!b || r < b.r)) b = { ...d, r }; }
  cv.style.cursor = Math.hypot(x - geo.nx, y - geo.ny) < 18 ? 'grab' : 'default';
  setHot(b?.t.key ?? null);
  if (!b) return hideTip();
  const g = cv.getContext('2d'); g.fillStyle = b.t.color; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(b.x, b.y, 5.5, 0, 7); g.fill(); g.stroke();
  showTip(e.clientX, e.clientY, b.t.name, [[fmtSize(b.p.size), 'smallest defect'], [fmtArea(b.p.area), 'covered'], [b.p.setting, 'setting']], b.t.color);
}
function setHot(k) { if (state.hot !== k || k) { state.hot = k; draw(); } }
$('verdict').addEventListener('pointerover', (e) => setHot(e.target.closest('li')?.dataset.k ?? null));
$('verdict').addEventListener('pointerleave', () => setHot(null));
window.addEventListener('resize', draw);
document.fonts?.ready.then(draw);

// compute curves one tool per frame so the page stays responsive; one failing model drops only its line
sync();
(async () => {
  for (const t of TOOLS) {
    await new Promise((r) => setTimeout(r, 0));
    try { t.pts = t.curve().filter((p) => Number.isFinite(p.size) && p.size > 0 && p.area > 0).sort((a, b) => a.area - b.area); } catch (e) { console.error(t.key, e); t.pts = []; }
    sync();
  }
  $('busy').textContent = '';
  table();
})();
