// Canvases for the yield and sampling page.
import { WAFER_MM, EDGE_MM, monthlyCost, F_STEPS, LOTS_PER_DAY, rng } from './model.js';

const MUTED = '#8b94a3';
const MONO = '10px "IBM Plex Mono", monospace';
const GOOD = '#2a4a7a', BAD = '#ff6b8a', ACC = '#5fd3ff', ORANGE = '#ffb35c';
function fit(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio, 2);
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = MONO;
  return g;
}

/** Wafer map: square dies, a die is dead if a killer defect lands on it. Returns the counted yield and the dies. */
export function drawWafer(canvas, { areaMm2, pts, w = 272, h = 220 }) {
  const g = fit(canvas, w, h);
  const R = WAFER_MM / 2, Ru = R - EDGE_MM, k = (h / 2 - 4) / R, cx = w / 2, cy = h / 2;
  const s = Math.sqrt(areaMm2);
  g.fillStyle = '#18233a'; g.beginPath(); g.arc(cx, cy, R * k, 0, 7); g.fill();
  const n = Math.ceil(R / s) + 1;
  let total = 0, dead = 0;
  const dies = [];
  const hit = new Set(pts.map(([x, y]) => `${Math.floor(x / s)},${Math.floor(y / s)}`));
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const x0 = i * s, y0 = j * s;
    const far = Math.max(Math.hypot(x0, y0), Math.hypot(x0 + s, y0), Math.hypot(x0, y0 + s), Math.hypot(x0 + s, y0 + s));
    if (far > Ru) continue;
    total++;
    const bad = hit.has(`${i},${j}`);
    if (bad) dead++;
    dies.push([x0 + s / 2, y0 + s / 2, bad]);
    g.fillStyle = bad ? 'rgba(255,107,138,0.55)' : GOOD;
    const gap = Math.min(0.8, s * k * 0.08);
    g.fillRect(cx + x0 * k + gap, cy - (y0 + s) * k + gap, s * k - 2 * gap, s * k - 2 * gap);
  }
  g.fillStyle = '#fff';
  for (const [x, y] of pts) { g.beginPath(); g.arc(cx + x * k, cy - y * k, 1.3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(cx, cy, R * k, 0, 7); g.stroke();
  return { total, dead, dies };
}

/** Control chart: defects per inspected wafer, the limit, and the start of the excursion. */
export function drawControl(canvas, { series, ucl, mean, start, w = 272, h = 170 }) {
  const g = fit(canvas, w, h);
  const L = 30, B = h - 18, T = 8, Rr = w - 6;
  const ymax = Math.max(ucl * 1.25, ...series) * 1.05;
  const X = (i) => L + (i / (series.length - 1)) * (Rr - L), Y = (v) => B - (v / ymax) * (B - T);
  g.fillStyle = 'rgba(255,107,138,0.08)'; g.fillRect(X(start - 0.5), T, Rr - X(start - 0.5), B - T);
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(L, B); g.lineTo(Rr, B); g.stroke();
  g.setLineDash([2, 3]); g.strokeStyle = MUTED; g.beginPath(); g.moveTo(L, Y(mean)); g.lineTo(Rr, Y(mean)); g.stroke();
  g.setLineDash([5, 3]); g.strokeStyle = ORANGE; g.beginPath(); g.moveTo(L, Y(ucl)); g.lineTo(Rr, Y(ucl)); g.stroke(); g.setLineDash([]);
  g.strokeStyle = 'rgba(95,211,255,0.5)'; g.beginPath();
  series.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.stroke();
  let first = -1;
  series.forEach((v, i) => {
    const out = v > ucl;
    if (out && i >= start && first < 0) first = i;
    g.fillStyle = out ? BAD : ACC; g.beginPath(); g.arc(X(i), Y(v), out ? 3 : 2, 0, 7); g.fill();
  });
  g.fillStyle = ORANGE; g.fillText(`limit ${Math.round(ucl)}`, L + 2, Y(ucl) - 4);
  g.fillStyle = MUTED; g.fillText('mean', L + 2, Y(mean) + 11);
  g.fillText('0', 18, B + 3); g.fillText(`${Math.round(ymax)}`, 2, T + 6);
  g.fillText('inspected wafer →', L, h - 4);
  g.fillStyle = BAD; g.fillText('tool goes bad', Math.min(X(start) + 3, w - 80), T + 6);
  return first < 0 ? null : first - start + 1;
}

/** Two days of lots through the step. Sampled lots are outlined; the excursion starts at hour 8. */
export function drawLots(canvas, { f, perLot: wpl, s, seed = 5, w = 272, h = 120 }) {
  const g = fit(canvas, w, h);
  const hours = 48, n = LOTS_PER_DAY * 2, L = 6, Rr = w - 6, start = 8;
  const X = (t) => L + (t / hours) * (Rr - L);
  const r = rng(seed);
  let caught = -1;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * (hours / n);
    const bad = t > start && (caught < 0 || t < caught);
    const sampled = Math.floor((i + 1) * f + 1e-9) > Math.floor(i * f + 1e-9);   // spread evenly at the chosen share
    const x = X(t), y = 34;
    g.fillStyle = bad ? 'rgba(255,107,138,0.75)' : GOOD;
    g.fillRect(x - 2, y, 4, 22);
    if (sampled) {
      g.strokeStyle = ACC; g.lineWidth = 1.2; g.strokeRect(x - 3, y - 2, 6, 26);
      if (t > start && caught < 0 && r() < s.pLot) caught = t + 4; // the alarm arrives after review
    }
  }
  g.lineWidth = 1;
  g.fillStyle = BAD; g.fillText('tool goes bad', X(start) - 10, 18);
  g.strokeStyle = BAD; g.beginPath(); g.moveTo(X(start), 22); g.lineTo(X(start), 64); g.stroke();
  if (caught > 0 && caught < hours) {
    g.strokeStyle = ORANGE; g.beginPath(); g.moveTo(X(caught), 22); g.lineTo(X(caught), 64); g.stroke();
    g.fillStyle = ORANGE; g.fillText('alarm', Math.min(X(caught) + 3, Rr - 34), 30);
  }
  g.fillStyle = MUTED;
  g.fillText('0 h', L, 78); g.fillText('24 h', X(24) - 10, 78); g.fillText('48 h', Rr - 24, 78);
  g.fillStyle = ACC; g.fillRect(L, 92, 8, 8); g.fillStyle = MUTED; g.fillText(`sampled lot (${wpl} wafer${wpl > 1 ? 's' : ''} scanned)`, L + 14, 100);
  g.fillStyle = BAD; g.fillRect(L, 106, 8, 8); g.fillStyle = MUTED; g.fillText('lot processed on the bad tool', L + 14, 114);
}

/** Monthly cost against the share of lots sampled, for the chosen wafers per lot. */
export function drawCost(canvas, { o, f, best, w = 272, h = 180 }) {
  const g = fit(canvas, w, h);
  const L = 36, B = h - 30, T = 10, Rr = w - 6;
  const rows = F_STEPS.map((x) => ({ f: x, ...monthlyCost({ ...o, f: x }) }));
  const ymax = Math.max(...rows.map((r) => r.total)) * 1.08;
  const X = (x) => L + (Math.log(x / 0.04) / Math.log(1 / 0.04)) * (Rr - L), Y = (v) => B - (v / ymax) * (B - T);
  const line = (key, col, dash = []) => {
    g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = key === 'total' ? 2 : 1.2; g.beginPath();
    rows.forEach((r, i) => (i ? g.lineTo(X(r.f), Y(r[key])) : g.moveTo(X(r.f), Y(r[key])))); g.stroke();
  };
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(L, B); g.lineTo(Rr, B); g.stroke();
  line('loss', BAD, [4, 3]);
  line('inspect', ACC, [4, 3]);
  line('total', '#e8ebf0');
  g.setLineDash([]); g.lineWidth = 1;
  const cur = monthlyCost({ ...o, f });
  g.fillStyle = ORANGE; g.beginPath(); g.arc(X(f), Y(cur.total), 4, 0, 7); g.fill();
  if (best) { g.strokeStyle = '#7cf29a'; g.beginPath(); g.arc(X(best.f), Y(monthlyCost({ ...o, f: best.f }).total), 6, 0, 7); g.stroke(); }
  g.fillStyle = MUTED;
  for (const x of [0.05, 0.1, 0.25, 0.5, 1]) g.fillText(`${Math.round(x * 100)}%`, Math.min(X(x) - 8, w - 25), B + 12);
  g.fillText('lots sampled', Rr - 70, B + 24);
  g.fillText(`$${(ymax / 1e3).toFixed(0)}k`, 0, T + 6); g.fillText('0', 24, B + 3);
  const lx = (L + Rr) / 2 - 30;
  g.fillStyle = BAD; g.fillText('excursion loss', lx, T + 6);
  g.fillStyle = ACC; g.fillText('inspection', lx, T + 18);
  g.fillStyle = '#e8ebf0'; g.fillText('total', lx, T + 30);
}
