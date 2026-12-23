// Canvases for the W2W bonding page.
import { misalign, irOverlay, R_MM } from './model.js';

const MUTED = '#8b94a3';
const MONO = '10px "IBM Plex Mono", monospace';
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

/** Pads of the bottom wafer and the top wafer's pads, at the wafer centre and at the edge. */
export function drawPads(canvas, { pitchUm, mis, w = 272, h = 130 }) {
  const g = fit(canvas, w, h);
  const panels = [['centre', misalign(0, 0, mis)], ['edge (147 mm)', (() => { const a = misalign(R_MM - 3, 0, mis), b = misalign(0, R_MM - 3, mis); return Math.hypot(...a) > Math.hypot(...b) ? a : b; })()]];
  const pw = (w - 12) / 2, s = (pw - 10) / (pitchUm * 1000 * 2.2);   // px per nm
  panels.forEach(([name, d], k) => {
    const x0 = k * (pw + 12), cx = x0 + pw / 2, cy = (h - 14) / 2;
    g.fillStyle = '#0a0f1a'; g.fillRect(x0, 0, pw, h - 14);
    g.save(); g.beginPath(); g.rect(x0, 0, pw, h - 14); g.clip();
    const pad = pitchUm * 500;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const px = cx + i * pitchUm * 1000 * s, py = cy + j * pitchUm * 1000 * s;
      g.fillStyle = 'rgba(192,122,58,0.85)'; g.fillRect(px - (pad / 2) * s, py - (pad / 2) * s, pad * s, pad * s);
      g.strokeStyle = 'rgba(95,211,255,0.95)'; g.lineWidth = 1.5;
      g.strokeRect(px - (pad / 2) * s + d[0] * s, py - (pad / 2) * s - d[1] * s, pad * s, pad * s);
    }
    g.restore();
    g.fillStyle = MUTED; g.fillText(`${name}: ${Math.hypot(...d).toFixed(0)} nm`, x0, h - 2);
  });
}

/** What the IR camera sees: the box-in-box mark, softened by λ and lost in noise as light runs out. */
export function camImage(canvas, { ir, minBlur }) {
  const N = 72, g = canvas.getContext('2d');
  canvas.width = canvas.height = N;
  const im = g.createImageData(N, N), s = 1 + 3.2 * (ir.blurNm / minBlur - 1);      // edge softness, px [display]
  const sig = Math.min(1, ir.T / 0.12), noise = Math.min(0.5, 12 / Math.sqrt(Math.max(1, ir.n)) + 0.03);
  const step = (d) => 1 / (1 + Math.exp(-d / (0.55 * s)));
  const frame = (x, y, r, w) => { const q = Math.max(Math.abs(x), Math.abs(y)); return step(q - (r - w)) * step(r + w - q); };
  let seed = 11;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    seed = (seed * 16807) % 2147483647;
    const X = x - N / 2, Y = y - N / 2, i = 4 * (y * N + x);
    const v = Math.max(0, Math.min(1, 0.12 + sig * 0.8 * (frame(X, Y, 24, 3) + frame(X - 2, Y, 10, 2.6)) + (seed / 2147483647 - 0.5) * 2 * noise));
    im.data[i] = 24 + 200 * v; im.data[i + 1] = 14 + 195 * v ** 1.4; im.data[i + 2] = 48 + 207 * v; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}

/** Overlay map across the wafer for shift, rotation and run-out. */
export function drawMisMap(canvas, { mis, w = 272, h = 170 }) {
  const g = fit(canvas, w, h);
  const r = h / 2 - 6, cx = w / 2, cy = h / 2, k = r / R_MM;
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  let mx = 1;
  const pts = [];
  for (let x = -135; x <= 135; x += 27) for (let y = -135; y <= 135; y += 27) { if (x * x + y * y > 140 ** 2) continue; const d = misalign(x, y, mis); pts.push([x, y, d]); mx = Math.max(mx, Math.hypot(...d)); }
  const sc = 14 / mx;
  for (const [x, y, d] of pts) {
    g.strokeStyle = Math.hypot(...d) > 100 ? '#ff6b8a' : '#6dffb0';
    g.beginPath(); g.moveTo(cx + x * k, cy - y * k); g.lineTo(cx + x * k + d[0] * sc, cy - y * k - d[1] * sc); g.stroke();
  }
  g.fillStyle = MUTED; g.fillText(`longest arrow ${mx.toFixed(0)} nm`, 2, 10);
}

/** Bow profiles of both wafers before bonding, and the run-out the bond freezes in. */
export function drawBows(canvas, { topUm, botUm, ro, w = 272, h = 130 }) {
  const g = fit(canvas, w, h);
  const lim = Math.max(50, Math.abs(topUm), Math.abs(botUm)) * 1.2;
  const X = (x) => 8 + ((x + R_MM) / (2 * R_MM)) * (w - 16);
  const Y = (v, y0) => y0 - (v / lim) * 22;
  [[topUm, 34, '#9fb0c8', 'top wafer (before flip)'], [botUm, 86, '#bfc8d8', 'bottom wafer']].forEach(([b, y0, c, n]) => {
    g.strokeStyle = c; g.lineWidth = 2; g.beginPath();
    for (let x = -R_MM; x <= R_MM; x += 5) { const y = Y(b * (x / R_MM) ** 2, y0); x === -R_MM ? g.moveTo(X(x), y) : g.lineTo(X(x), y); }
    g.stroke(); g.lineWidth = 1;
    g.fillStyle = MUTED; g.fillText(`${n}: ${b > 0 ? '+' : ''}${b.toFixed(0)} µm`, 8, y0 - 26);
  });
  g.fillStyle = Math.abs(ro.edgeNm) > 100 ? '#ff6b8a' : '#6dffb0';
  g.fillText(`run-out ${ro.corrected.toFixed(2)} ppm → ${ro.edgeNm.toFixed(0)} nm at the edge`, 8, h - 4);
}

/** Overlay precision through the silicon against wavelength. */
export function drawIrSweep(canvas, { o, lnm, best, w = 272, h = 130 }) {
  const g = fit(canvas, w, h);
  const l0 = 900, l1 = 1700, top = 15;
  const X = (l) => 24 + ((l - l0) / (l1 - l0)) * (w - 30);
  const Y = (v) => 8 + (1 - Math.min(1, v / top)) * (h - 28);
  g.fillStyle = 'rgba(178,107,255,0.08)'; g.fillRect(X(1100), 8, X(1700) - X(1100), h - 28);
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.6; g.beginPath();
  let pen = false;
  for (let l = l0; l <= l1; l += 5) { const r = irOverlay({ ...o, lnm: l }); const y = Y(r.prec3s); if (!Number.isFinite(r.prec3s)) { pen = false; continue; } pen ? g.lineTo(X(l), y) : g.moveTo(X(l), y); pen = true; }
  g.stroke();
  g.strokeStyle = '#ffb35c'; g.setLineDash([3, 3]); g.beginPath();
  for (let l = l0; l <= l1; l += 5) { const y = Y((irOverlay({ ...o, lnm: l }).blurNm / 3000) * top); l === l0 ? g.moveTo(X(l), y) : g.lineTo(X(l), y); }
  g.stroke(); g.setLineDash([]);
  g.fillStyle = '#6dffb0'; g.beginPath(); g.arc(X(best.lnm), Y(best.prec3s), 3, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(lnm), 4); g.lineTo(X(lnm), h - 18); g.stroke();
  g.fillStyle = MUTED; for (const l of [900, 1100, 1300, 1500, 1700]) g.fillText(String(l), Math.min(X(l) - 12, w - 25), h - 3);
  g.fillStyle = '#5fd3ff'; g.fillText('precision 3σ (0–15 nm)', w - 150, 16);
  g.fillStyle = '#ffb35c'; g.fillText('optical blur ∝ λ', w - 150, 28);
}

/** PWG-style thickness map of the bonded pair with the void. */
export function drawVoidMap(canvas, { vi, hUm, at, w = 272, h = 170, labels = true }) {
  const g = fit(canvas, w, h);
  const r = h / 2 - 4, cx = w / 2, cy = h / 2, k = r / R_MM, st = labels ? 1.5 : 3;
  const [vx, vy] = at;       // void position, mm [display]
  for (let py = -r; py <= r; py += st) for (let px = -r; px <= r; px += st) {
    const d = Math.hypot(px, py); if (d > r) continue;
    const x = px / k, y = -py / k;
    const base = 0.35 + 0.15 * Math.cos(x / 40) * Math.sin(y / 55) + 0.1 * (d / r) ** 2;   // background thickness variation [display]
    const dv = Math.hypot(x - vx, y - vy);
    const bump = dv < vi.r ? Math.min(1, (hUm * 1000) / 200) * (1 - (dv / vi.r) ** 2) : 0;
    const v = Math.min(1, base + bump);
    g.fillStyle = `hsl(${240 - 220 * v},75%,${25 + 30 * v}%)`;
    g.fillRect(cx + px, cy + py, st + 0.3, st + 0.3);
  }
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  if (labels) {
    g.strokeStyle = vi.seen ? '#6dffb0' : '#ff6b8a';
    g.beginPath(); g.arc(cx + vx * k, cy - vy * k, Math.max(4, vi.r * k + 4), 0, 7); g.stroke();
    g.fillStyle = MUTED; g.fillText('thickness map', 2, 10);
  }
}
