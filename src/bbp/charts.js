// Canvases for the broadband-plasma page.
import { FIELD_NM } from './model.js';

const MUTED = '#8b94a3';
const MONO = '11px "IBM Plex Mono", monospace';

function fit(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio, 2);
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

/** Grey image (or signed difference with a diverging map). */
export function drawImage(canvas, { img, n, signed = false, thr = null, sd = 1, mark = null, w = 170, title = '' }) {
  const h = w;
  const g = fit(canvas, w, h + 16);
  let lo = Infinity, hi = -Infinity;
  for (const v of img) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const m = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
  const cell = w / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = img[j * n + i];
    let r, gg, b;
    if (signed) {
      const t = v / m;                       // -1..1
      const over = thr !== null && Math.abs(v) >= thr * sd;
      if (over) { r = 109; gg = 255; b = 176; }
      else if (t >= 0) { r = 20 + 235 * t; gg = 24 + 150 * t; b = 40 + 30 * t; }
      else { r = 20; gg = 24 + 120 * -t; b = 40 + 215 * -t; }
    } else {
      const t = (v - lo) / (hi - lo || 1);
      r = gg = b = 20 + 225 * t;
    }
    g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
    g.fillRect(i * cell, j * cell, Math.ceil(cell), Math.ceil(cell));
  }
  if (mark) {
    g.strokeStyle = mark;
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.12, 0, 7); g.stroke();
  }
  g.fillStyle = '#c9d0da';
  g.font = MONO;
  g.fillText(title, 2, h + 12);
}

/** Line profile across the pattern (reference die, through the centre row). */
export function drawProfile(canvas, { res, pitch, w = 272, h = 90 }) {
  const g = fit(canvas, w, h);
  const { img, n } = res.ref;
  const row = Math.floor(n / 2);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const v = img[row * n + i]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  lo = Math.min(lo, 0); hi = Math.max(hi, 0.7);
  const X = (i) => 4 + (i / (n - 1)) * (w - 8);
  const Y = (v) => h - 16 - ((v - lo) / (hi - lo)) * (h - 26);
  // true line positions
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = 0; x < FIELD_NM; x += pitch) g.fillRect(4 + (x / FIELD_NM) * (w - 8), 4, (pitch / 2 / FIELD_NM) * (w - 8), h - 20);
  g.strokeStyle = '#5fd3ff';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < n; i++) { const v = img[row * n + i]; i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)); }
  g.stroke();
  g.fillStyle = MUTED; g.font = MONO;
  g.fillText(`contrast ${(res.modulation * 100).toFixed(0)} % · resolution λ/2NA ${res.resolution.toFixed(0)} nm`, 4, h - 3);
}

/** Wafer die map: dies, real defects found, and the expected nuisance at the threshold. */
export function drawWaferMap(canvas, { found, nuisance, w = 512, h = 512, dark = false, scanned = 1, dot = 1, bg = null }) {
  const g = fit(canvas, w, h);
  g.fillStyle = bg ?? (dark ? '#060a12' : '#0b1220');
  g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 8;
  g.fillStyle = '#18233a';
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  const nd = 15, die = (2 * r) / nd;
  let k = 0;
  for (let j = 0; j < nd; j++) for (let i = 0; i < nd; i++) {
    const x = cx - r + i * die, y = cy - r + j * die;
    const corners = [[x, y], [x + die, y], [x, y + die], [x + die, y + die]];
    if (corners.some(([a, b]) => Math.hypot(a - cx, b - cy) > r)) continue;
    const order = j * nd + (j % 2 ? nd - 1 - i : i);
    const done = order / (nd * nd) <= scanned;
    g.fillStyle = done ? '#2a4a7a' : '#1d2b45';
    g.fillRect(x + 1, y + 1, die - 2, die - 2);
    // a fine street pattern inside each die
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let t = 3; t < die - 2; t += 4) g.fillRect(x + t, y + 2, 1, die - 4);
    k++;
  }
  // nuisance hits (expected count, capped for drawing) and the real defects
  let s = 9;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const nn = Math.min(400, Math.round(nuisance));
  g.fillStyle = 'rgba(255,107,138,0.85)';
  for (let i = 0; i < nn; i++) {
    const a = rnd() * 7, rr = Math.sqrt(rnd()) * r * 0.98;
    g.fillRect(cx + Math.cos(a) * rr - 1, cy + Math.sin(a) * rr - 1, 2.2 * dot, 2.2 * dot);
  }
  for (const f of found) {
    g.fillStyle = f.caught ? '#6dffb0' : 'rgba(255,255,255,0.25)';
    g.beginPath(); g.arc(cx + f.x * r, cy + f.y * r, (f.caught ? 4 : 3) * dot, 0, 7); g.fill();
  }
  return k;
}
