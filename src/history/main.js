import './style.css';
import { FY, EVENTS, SEGMENTS, SEC_XBRL } from './data.js';

const $ = (id) => document.getElementById(id);
const state = { series: 'rev', scale: 'lin', from: 2009, to: 2026, kind: 'all', year: null };
const SERIES = {
  rev: { name: 'Revenue', f: (d) => d.rev, unit: '$M', col: '#5fd3ff' },
  ni: { name: 'Net income', f: (d) => d.ni, unit: '$M', col: '#6dffb0' },
  rd: { name: 'R&D spend', f: (d) => d.rd, unit: '$M', col: '#ffb35c' },
  margin: { name: 'Net margin', f: (d) => (100 * d.ni) / d.rev, unit: '%', col: '#6dffb0' },
  rdshare: { name: 'R&D as share of revenue', f: (d) => (100 * d.rd) / d.rev, unit: '%', col: '#ffb35c' },
};
const KIND = { found: 'Founding', merger: 'Mergers', acq: 'Acquisitions', corp: 'Company' };
const fmt$ = (m) => (Math.abs(m) >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${Math.round(m)}M`);

function fit(canvas, h) {
  const w = canvas.clientWidth, dpr = Math.min(devicePixelRatio, 2);
  canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = '11px "IBM Plex Mono", monospace';
  return [g, w];
}

function drawChart() {
  const S = SERIES[state.series];
  const [g, w] = fit($('chart'), 300);
  const h = 300, L = 58, R = w - 12, T = 16, B = h - 28;
  const rows = FY.filter((d) => d.year >= state.from && d.year <= state.to);
  const vals = rows.map(S.f);
  const log = state.scale === 'log' && vals.every((v) => v > 0);
  let lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.1;
  if (log) { lo = Math.min(...vals) / 1.5; hi = Math.max(...vals) * 1.3; }
  const X = (y) => L + ((y - state.from) / Math.max(1, state.to - state.from)) * (R - L);
  const Y = (v) => (log ? B - (Math.log(v / lo) / Math.log(hi / lo)) * (B - T) : B - ((v - lo) / (hi - lo)) * (B - T));
  // gridlines
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.fillStyle = '#8b94a3';
  const ticks = log ? [100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((t) => t > lo && t < hi) : niceTicks(lo, hi);
  for (const t of ticks) { g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(R, Y(t)); g.stroke(); g.fillText(S.unit === '%' ? `${t}%` : fmt$(t), 4, Y(t) + 4); }
  if (!log && lo < 0) { g.strokeStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(R, Y(0)); g.stroke(); }
  // events in range
  for (const e of EVENTS) {
    if (e.y < state.from || e.y > state.to || !e.big) continue;
    g.strokeStyle = 'rgba(255,179,92,0.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(e.y), T); g.lineTo(X(e.y), B); g.stroke(); g.setLineDash([]);
  }
  // bars
  const bw = Math.max(4, ((R - L) / Math.max(1, rows.length)) * 0.6);
  rows.forEach((d, i) => {
    const v = vals[i], y0 = log ? B : Y(Math.max(0, lo)), y1 = Y(v);
    g.fillStyle = v < 0 ? '#ff6b8a' : state.year === d.year ? '#ffffff' : S.col;
    g.globalAlpha = state.year && state.year !== d.year ? 0.55 : 0.9;
    g.fillRect(X(d.year) - bw / 2, Math.min(y0, y1), bw, Math.abs(y1 - y0));
    g.globalAlpha = 1;
    g.fillStyle = '#8b94a3';
    if (rows.length < 12 || d.year % 2 === 0) g.fillText(`'${String(d.year).slice(2)}`, X(d.year) - 9, h - 10);
  });
  g.fillStyle = '#8b94a3'; g.fillText('fiscal years end 30 June', R - 170, 10);
  drawChart.hit = (mx) => rows.reduce((b, d) => (Math.abs(X(d.year) - mx) < Math.abs(X(b.year) - mx) ? d : b), rows[0]);
}
function niceTicks(lo, hi) {
  const span = hi - lo, e = 10 ** Math.floor(Math.log10(span / 4)), step = [1, 2, 2.5, 5, 10].map((m) => m * e).find((s) => span / s <= 6);
  const out = []; for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(+t.toPrecision(6)); return out;
}

function readouts() {
  const a = FY.find((d) => d.year === state.from), b = FY.find((d) => d.year === state.to);
  const n = state.to - state.from;
  const rows = FY.filter((d) => d.year >= state.from && d.year <= state.to);
  $('r-range').textContent = `FY${state.from} → FY${state.to}`;
  $('r-rev').textContent = `${fmt$(a.rev)} → ${fmt$(b.rev)}`;
  $('r-x').textContent = `× ${(b.rev / a.rev).toFixed(1)}`;
  $('r-cagr').textContent = n ? `${(((b.rev / a.rev) ** (1 / n) - 1) * 100).toFixed(1)} % per year` : '—';
  $('r-rd').textContent = fmt$(rows.reduce((s, d) => s + d.rd, 0));
  $('r-ni').textContent = fmt$(rows.reduce((s, d) => s + d.ni, 0));
  const m = rows.reduce((s, d) => s + d.ni, 0) / rows.reduce((s, d) => s + d.rev, 0);
  $('r-m').textContent = `${(m * 100).toFixed(1)} %`;
  const down = rows.filter((d, i) => i > 0 && d.rev < rows[i - 1].rev).map((d) => `FY${String(d.year).slice(2)}`);
  $('r-down').textContent = down.length ? down.join(', ') : 'none';
  const y = state.year && FY.find((d) => d.year === state.year);
  $('yearbox').innerHTML = y
    ? `<b>FY${y.year}</b> · revenue ${fmt$(y.rev)} · net income ${fmt$(y.ni)} (${((100 * y.ni) / y.rev).toFixed(1)} %) · R&amp;D ${fmt$(y.rd)} (${((100 * y.rd) / y.rev).toFixed(1)} %)${EVENTS.filter((e) => e.y === y.year).map((e) => `<br>· ${e.t}`).join('')}`
    : 'Tap a bar to see that year.';
}

function drawSegments() {
  const [g, w] = fit($('seg'), 130);
  const last = SEGMENTS.years.length - 1, tot = SEGMENTS.rows.reduce((s, r) => s + r.v[last], 0);
  const cols = ['#5fd3ff', '#9b6bff', '#ffb35c'];
  let x = 0;
  SEGMENTS.rows.forEach((r, i) => {
    const ww = (r.v[last] / tot) * w;
    g.fillStyle = cols[i]; g.fillRect(x, 10, ww - 2, 26); x += ww;
  });
  SEGMENTS.rows.forEach((r, i) => {
    g.fillStyle = cols[i]; g.fillRect(0, 52 + i * 24, 10, 10);
    g.fillStyle = '#e8ebf0'; g.fillText(`${r.name}`, 16, 61 + i * 24);
    g.fillStyle = '#8b94a3'; const t = `${fmt$(r.v[last])} · ${((100 * r.v[last]) / tot).toFixed(1)} %`; g.fillText(t, w - g.measureText(t).width, 61 + i * 24);
  });
}

function timeline() {
  const list = EVENTS.filter((e) => state.kind === 'all' || e.kind === state.kind);
  $('events').innerHTML = list.map((e) => `
    <li class="ev ${e.kind}${e.big ? ' big' : ''}">
      <span class="yr">${e.y}</span>
      <div><b>${e.t}</b> <span class="tag">${KIND[e.kind]}</span><p>${e.d}</p>
      <p class="src">Source: ${e.src.map(([u, n]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</p></div>
    </li>`).join('');
}

function update() { drawChart(); readouts(); }

// controls
function seg(name, after) {
  const el = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; sync(); after(); });
  sync();
}
seg('series', update); seg('scale', update); seg('kind', timeline);
for (const id of ['from', 'to']) {
  $(id).min = 2009; $(id).max = 2026; $(id).value = state[id];
  $(id).addEventListener('input', (e) => {
    state[id] = +e.target.value;
    if (state.from >= state.to) { if (id === 'from') state.to = Math.min(2026, state.from + 1); else state.from = Math.max(2009, state.to - 1); $('from').value = state.from; $('to').value = state.to; }
    $('v-from').textContent = `FY${state.from}`; $('v-to').textContent = `FY${state.to}`;
    update();
  });
}
$('v-from').textContent = `FY${state.from}`; $('v-to').textContent = `FY${state.to}`;
$('chart').addEventListener('click', (e) => { const r = $('chart').getBoundingClientRect(); const d = drawChart.hit(e.clientX - r.left); state.year = state.year === d.year ? null : d.year; update(); });
$('xbrl').href = `${SEC_XBRL}Revenues.json`;
addEventListener('resize', () => { update(); drawSegments(); });
update(); drawSegments(); timeline();
