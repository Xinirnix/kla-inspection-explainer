import './style.css';
import { fit, halo, roundTop, showTip, hideTip } from '../compare/canvas.js';
import { FY, EVENTS, SEGMENTS, SEC_XBRL } from './data.js';

const $ = (id) => document.getElementById(id);
const state = { series: 'rev', scale: 'lin', from: 2009, to: 2026, kind: 'all', year: null };
const SERIES = {
  rev: { name: 'Revenue', f: (d) => d.rev, unit: '$M', col: '#338ced' },
  ni: { name: 'Net income', f: (d) => d.ni, unit: '$M', col: '#00a888' },
  rd: { name: 'R&D spend', f: (d) => d.rd, unit: '$M', col: '#d28e05' },
  margin: { name: 'Net margin', f: (d) => (100 * d.ni) / d.rev, unit: '%', col: '#00a888' },
  rdshare: { name: 'R&D as share of revenue', f: (d) => (100 * d.rd) / d.rev, unit: '%', col: '#d28e05' },
};
const KIND = { found: 'Founding', merger: 'Mergers', acq: 'Acquisitions', corp: 'Company' };
const fmt$ = (m) => `${m < 0 ? '−' : ''}$${Math.abs(m) >= 1000 ? `${(Math.abs(m) / 1000).toFixed(2)}B` : `${Math.round(Math.abs(m))}M`}`;

const H = 310;
function drawChart() {
  const S = SERIES[state.series];
  const [g, w] = fit($('chart'), H);
  const L = 54, R = w - 6, T = 30, B = H - 28;
  const rows = FY.filter((d) => d.year >= state.from && d.year <= state.to), vals = rows.map(S.f);
  const log = state.scale === 'log' && vals.every((v) => v > 0);
  let lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.08;
  if (lo < 0) lo *= 1.1;
  if (log) { lo = Math.min(...vals) / 1.4; hi = Math.max(...vals) * 1.25; }
  const slot = (R - L) / rows.length;
  const X = (y) => L + (y - state.from + 0.5) * slot; // a fiscal year is centred on 1 January
  const Y = (v) => (log ? B - (Math.log(v / lo) / Math.log(hi / lo)) * (B - T) : B - ((v - lo) / (hi - lo)) * (B - T));
  const ticks = log ? [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((t) => t > lo && t < hi) : niceTicks(lo, hi);
  g.lineWidth = 1;
  for (const t of ticks) {
    g.strokeStyle = !log && t === 0 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(R, Y(t)); g.stroke();
    g.fillStyle = '#9aa4b3'; g.textAlign = 'right'; g.fillText(S.unit === '%' ? `${t} %` : t === 0 ? '$0' : Math.abs(t) >= 1000 ? `${t < 0 ? '−' : ''}$${+(Math.abs(t) / 1000).toFixed(1)}B` : `${t < 0 ? '−' : ''}$${Math.abs(t)}M`, L - 7, Y(t) + 4);
  }
  // big events by date, behind the bars
  const marks = EVENTS.filter((e) => e.big && e.at && e.at > state.from - 0.5 && e.at < state.to + 0.5);
  g.strokeStyle = 'rgba(214,222,234,0.45)'; g.setLineDash([6, 4]);
  for (const e of marks) { g.beginPath(); g.moveTo(X(e.at), T - 6); g.lineTo(X(e.at), B); g.stroke(); }
  g.setLineDash([]);
  g.textAlign = 'center';
  const bw = Math.min(24, slot - 4), pts = [];
  rows.forEach((d, i) => {
    const v = vals[i], x = X(d.year), sel = state.year === d.year;
    g.globalAlpha = state.year && !sel ? 0.5 : 1;
    g.fillStyle = v < 0 ? '#e24d8b' : S.col;
    if (log) pts.push([x, Y(v), sel]);
    else if (v >= 0) roundTop(g, x - bw / 2, Y(v), bw, Y(0) - Y(v));
    else { g.beginPath(); g.roundRect(x - bw / 2, Y(0), bw, Y(v) - Y(0), [0, 0, 4, 4]); g.fill(); }
    g.globalAlpha = 1;
    const every = slot > 34 ? 1 : 2;
    g.fillStyle = sel ? '#fff' : '#9aa4b3';
    if ((state.to - d.year) % every === 0) g.fillText(slot > 44 ? String(d.year) : `’${String(d.year).slice(2)}`, x, H - 9);
    if (sel || (i === rows.length - 1 && !state.year && !log)) halo(g, S.unit === '%' ? `${v.toFixed(1)} %` : fmt$(v), Math.min(R - 24, x), Math.max(T + 2, (log ? Y(v) - 6 : Y(Math.max(0, v))) - 6), '#fff', '#0d1118');
  });
  if (log) { // a log axis has no zero for a bar to stand on, so it gets a line
    g.strokeStyle = S.col; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    for (const [x, y, sel] of pts) { g.fillStyle = sel ? '#fff' : S.col; g.strokeStyle = '#0d1118'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke(); }
  }
  // names of the marked events: the Lam deal is two lines close together, so one label left of them
  g.font = '12.5px Inter, system-ui, sans-serif';
  const lam = marks.filter((e) => e.s === 'Lam deal' || e.s === 'called off'), orb = marks.find((e) => e.s === 'Orbotech');
  if (lam.length === 2) { g.textAlign = 'right'; halo(g, 'Lam deal, called off', Math.max(L + 122, X(lam[1].at) - 6 - slot * 0.95), T - 12, '#d6dde8', '#0d1118'); }
  if (orb) { g.textAlign = 'left'; const t = w > 420 && marks.some((e) => e.s === 'KLA') ? 'Orbotech, new name' : 'Orbotech'; halo(g, t, Math.min(R - g.measureText(t).width, X(orb.at) + 5), T - 12, '#d6dde8', '#0d1118'); }
  g.textAlign = 'left';
  drawChart.hit = (mx) => rows[Math.min(rows.length - 1, Math.max(0, Math.floor((mx - L) / slot)))];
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
  $('r-cagr').textContent = n ? `${(((b.rev / a.rev) ** (1 / n) - 1) * 100).toFixed(1)} % per year` : 'one year only';
  $('r-rd').textContent = fmt$(rows.reduce((s, d) => s + d.rd, 0));
  $('r-ni').textContent = fmt$(rows.reduce((s, d) => s + d.ni, 0));
  const m = rows.reduce((s, d) => s + d.ni, 0) / rows.reduce((s, d) => s + d.rev, 0);
  $('r-m').textContent = `${(m * 100).toFixed(1)} %`;
  const down = rows.filter((d, i) => i > 0 && d.rev < rows[i - 1].rev).map((d) => `FY${String(d.year).slice(2)}`);
  $('r-down').textContent = down.length ? down.join(', ') : 'none';
  const y = state.year && FY.find((d) => d.year === state.year);
  $('yearbox').innerHTML = y
    ? `<b>FY${y.year}</b> (July ${y.year - 1} to June ${y.year}): revenue ${fmt$(y.rev)}, net income ${fmt$(y.ni)} (${((100 * y.ni) / y.rev).toFixed(1)} %), R&amp;D ${fmt$(y.rd)} (${((100 * y.rd) / y.rev).toFixed(1)} %).${EVENTS.some((e) => e.y === y.year) ? `<br>In calendar ${y.year}: ${EVENTS.filter((e) => e.y === y.year).map((e) => e.t).join('; ')}.` : ''}`
    : 'Select a bar to see that year.';
}

function segments() {
  const last = SEGMENTS.years.length - 1, tot = SEGMENTS.rows.reduce((s, r) => s + r.v[last], 0), cols = ['#338ced', '#e76624', '#00a888'];
  $('seg').innerHTML = `<div class="bar">${SEGMENTS.rows.map((r, i) => `<i style="flex:${r.v[last]};background:${cols[i]}"></i>`).join('')}</div>
    <ul>${SEGMENTS.rows.map((r, i) => { const ch = (r.v[last] / r.v[0] - 1) * 100; return `<li><i style="background:${cols[i]}"></i>${r.name}<b>${fmt$(r.v[last])}</b><small>${((100 * r.v[last]) / tot).toFixed(1)} % of the total, ${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(0)} % since FY${SEGMENTS.years[0]}</small></li>`; }).join('')}</ul>`;
}
function table() {
  $('table').innerHTML = `<table><thead><tr><th>Fiscal year</th><th>Revenue, $M</th><th>Net income, $M</th><th>R&amp;D, $M</th><th>Net margin</th></tr></thead><tbody>${[...FY].reverse().map((d) => `<tr><td>FY${d.year}</td>${[d.rev, d.ni, d.rd].map((v) => `<td>${v.toLocaleString('en-US', { minimumFractionDigits: 1 })}</td>`).join('')}<td>${((100 * d.ni) / d.rev).toFixed(1)} %</td></tr>`).join('')}</tbody></table>`;
}

// ---------- the river: two companies, one merger, many small streams ----------
const COL = { found: '#d28e05', merger: '#e24d8b', acq: '#338ced', corp: '#00a888' };
function river() {
  const w = $('river').clientWidth, small = w < 620, h = small ? 270 : 290, x0 = 8, x1 = w - 14;
  const X = (t) => x0 + ((t - 1974.5) / (2027 - 1974.5)) * (x1 - x0), M = small ? 146 : 152, yk = M - 52, yt = M + 52;
  const at = (e) => e.at ?? e.y + 0.5;
  const m0 = X(1992.5), m1 = X(1997.33), e = X(2027);
  // band between a top and a bottom edge; both start-ups bend into the joint stream
  const start = (x, y, r, top) => `M${x},${y - r} L${m0},${y - r} C${(m0 + m1) / 2},${y - r} ${(m0 + m1) / 2},${top ? M - 17 : M - 1} ${m1},${top ? M - 17 : M - 1} L${m1},${top ? M + 1 : M + 17} C${(m0 + m1) / 2},${top ? M + 1 : M + 17} ${(m0 + m1) / 2},${y + r} ${m0},${y + r} L${x},${y + r} Z`;
  const orb = X(2019.14), i8 = X(2008.5);
  const main = `M${m1 - 1},${M - 17} L${i8},${M - 19} L${orb - 8},${M - 20} L${orb + 20},${M - 25} L${e},${M - 27} L${e + 9},${M} L${e},${M + 27} L${orb + 20},${M + 25} L${orb - 8},${M + 20} L${i8},${M + 19} L${m1 - 1},${M + 17} Z`;
  const trib = (x, y, wd, side) => `<path d="M${x - (small ? 26 : 58)},${y} C${x - 14},${y} ${x - 12},${M + side * 26} ${x},${M + side * 14}" fill="none" stroke="#338ced" stroke-opacity=".75" stroke-width="${wd}" stroke-linecap="round"/>`;
  const L = [], add = (x, y, t, c = '', a = 'start') => L.push(`<text x="${x}" y="${y}" class="${c}" text-anchor="${a}">${t}</text>`);
  let small_ = '', dots = '';
  const seen = {};
  EVENTS.forEach((ev, i) => {
    let x = X(at(ev)), y = M;
    const n = (seen[ev.y] = (seen[ev.y] ?? -1) + 1);
    if (ev.t.startsWith('KLA Instr')) y = yk; else if (ev.y === 1976) y = yt; else if (ev.y === 1984) y = yt;
    else if (ev.s === 'ICOS') { y = M - 62; } else if (ev.s === 'Orbotech') y = M - 72;
    else if (ev.s === 'Lam deal' || ev.s === 'called off') y = M + 58;
    else if (ev.kind === 'acq') { const side = i % 2 ? 1 : -1; y = M + side * 38; small_ += `<path d="M${x - 9},${y} Q${x - 2},${y} ${x},${M + side * 16}" fill="none" stroke="#338ced" stroke-opacity=".6" stroke-width="3"/>`; x -= 9; }
    else if (n) x += 4 * n;
    if (ev.s === 'ICOS' || ev.s === 'Orbotech') x -= small ? 26 : 58;
    if (ev.y === 2026) x = X(2025.6);
    const r = ev.big ? 6.5 : 5;
    dots += `<g class="dot" data-i="${i}" tabindex="0" role="button" aria-label="${ev.y}: ${ev.t}"><circle class="hit" cx="${x}" cy="${y}" r="${small ? 10 : 13}"/><circle class="m" cx="${x}" cy="${y}" r="${r}" fill="${COL[ev.kind]}"/></g>`;
  });
  const a = X(2015.81), b = X(2016.76);
  const lam = `<path d="M${a - (small ? 40 : 90)},${M + 80} C${a - 30},${M + 80} ${a - 12},${M + 58} ${a},${M + 58} L${b},${M + 58} C${b + 14},${M + 58} ${b + 22},${M + 80} ${b + (small ? 34 : 66)},${M + 84}" fill="none" stroke="#e24d8b" stroke-width="3" stroke-dasharray="6 5"/>`;
  add(X(1975.5), yk - 21, 'KLA Instruments', 'big'); add(X(1976.5), yt + 32, 'Tencor Instruments', 'big');
  if (!small) { add(X(1977), yk + 5, 'photomask inspection'); add(X(1978.3), yt + 5, 'film measurement'); }
  add(m1 + 12, M + 5, small ? '1997' : 'KLA-Tencor, 1997', 'big'); add(small ? x1 : X(2021), M + (small ? 45 : 5), 'KLA', 'big', small ? 'end' : 'start');
  add(small ? i8 - 12 : i8 - 58, M - 76, 'ICOS 2008', 'big', small ? 'end' : 'middle'); add(small ? x1 : orb - 58, M - 88, 'Orbotech 2019', 'big', small ? 'end' : 'middle');
  add(X(2016.3), M + (small ? 106 : 104), 'Lam Research deal, called off', '', small ? 'end' : 'middle');
  const yr = [1975, 1985, 1995, 2005, 2015, 2025].map((y) => `<line x1="${X(y)}" x2="${X(y)}" y1="16" y2="${h - 20}" stroke="rgba(255,255,255,.06)"/><text class="yr" x="${X(y)}" y="${h - 4}" text-anchor="${y === 1975 ? 'start' : 'middle'}">${y}</text>`).join('');
  $('river').innerHTML = `<svg viewBox="0 0 ${w} ${h}" height="${h}" role="group" aria-label="Two start-ups merge in 1997 and grow by acquisition">
    <defs><linearGradient id="rg" gradientUnits="userSpaceOnUse" x1="${m1}" x2="${e}" y1="0" y2="0"><stop offset="0" stop-color="#5a4a63"/><stop offset=".25" stop-color="#1f4f86"/><stop offset="1" stop-color="#2f86d8"/></linearGradient></defs>
    ${yr}<path d="${start(X(1975.5), yk, 14, true)}" fill="#7d5a1c"/><path d="${start(X(1976.5), yt, 14, false)}" fill="#7a3f63"/>
    ${small_}${trib(i8, M - 62, 8, -1)}${trib(orb, M - 72, 15, -1)}${lam}<path d="${main}" fill="url(#rg)"/>${dots}${L.join('')}</svg>`;
}
const open = (i) => {
  state.kind = 'all'; syncKind(); timeline();
  const li = document.getElementById(`ev-${i}`); li.classList.add('flash');
  li.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
};
$('river').addEventListener('click', (e) => { const d = e.target.closest('.dot'); if (d) { hideTip(); open(+d.dataset.i); } });
$('river').addEventListener('keydown', (e) => { const d = e.target.closest('.dot'); if (d && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(+d.dataset.i); } });
for (const [ev, on] of [['pointerover', 1], ['focusin', 1], ['pointerout', 0], ['focusout', 0]]) $('river').addEventListener(ev, (e) => {
  const d = e.target.closest('.dot'); if (!d || !on) return hideTip();
  const r = d.querySelector('.m').getBoundingClientRect(), E = EVENTS[+d.dataset.i]; showTip(r.right, r.top, `${E.y}: ${E.t}`, [['', KIND[E.kind]]], COL[E.kind]);
});

const bare = (t) => t.replace(/[.,]|\b(Inc|Co|Ltd)\b/g, '').trim(); // a few entries only repeat the company name
function timeline() {
  const list = EVENTS.map((e, i) => ({ ...e, i })).filter((e) => state.kind === 'all' || e.kind === state.kind);
  $('events').innerHTML = list.map((e, n) => `
    <li id="ev-${e.i}" class="ev ${e.kind}${e.big ? ' big' : ''}${n && list[n - 1].y === e.y ? ' same' : ''}">
      <span class="yr">${e.y}</span>
      <div class="box"><b>${e.t}</b> <span class="tag">${KIND[e.kind]}</span>${bare(e.d) === bare(e.t) ? '' : `<p>${e.d}</p>`}
      <p class="src">Source: ${e.src.map(([u, n]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</p></div>
    </li>`).join('');
}

function update() { drawChart(); readouts(); }

// controls
function seg(name, after) {
  const el = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  el.querySelectorAll('button').forEach((b) => { if (KIND[b.dataset.v]) b.classList.add(b.dataset.v); });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; sync(); after(); });
  sync();
  return sync;
}
seg('series', update); seg('scale', update); const syncKind = seg('kind', timeline);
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
const pick = (e) => drawChart.hit(e.clientX - $('chart').getBoundingClientRect().left);
$('chart').addEventListener('click', (e) => { const d = pick(e); state.year = state.year === d.year ? null : d.year; update(); });
$('chart').addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const d = pick(e); showTip(e.clientX, e.clientY, `FY${d.year}`, [[fmt$(d.rev), 'revenue'], [fmt$(d.ni), `net income, ${((100 * d.ni) / d.rev).toFixed(1)} %`], [fmt$(d.rd), `R&D, ${((100 * d.rd) / d.rev).toFixed(1)} %`]], SERIES[state.series].col);
});
$('chart').addEventListener('pointerleave', hideTip);
$('chart').addEventListener('keydown', (e) => {
  const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s) return;
  e.preventDefault(); state.year = Math.min(state.to, Math.max(state.from, (state.year ?? (s > 0 ? state.from - 1 : state.to + 1)) + s)); update();
});
$('xbrl').href = `${SEC_XBRL}RevenueFromContractWithCustomerExcludingAssessedTax.json`; // the tag FY2017 onward comes from, see data.js
addEventListener('resize', () => { update(); river(); });
update(); segments(); table(); timeline(); river();
document.fonts?.ready.then(update);
