// 2D canvases for the ICOS page, all fed by model.js.
import { BALL_H_MM, BALL_D_MM, COPLAN_LIMIT_UM, PKG_MM, SURFACE_DEFECTS, pdf, SNR_2D } from './model.js';

const MUTED = '#8b94a3';
const GRID = 'rgba(255,255,255,0.08)';
const MONO = '10px "IBM Plex Mono", monospace';

function fit(canvas, w, h, dpr = Math.min(window.devicePixelRatio, 2)) {
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

/** Colour for a gap to the seating plane: 0 = cyan, limit = red. */
export function gapColor(gap) {
  const t = Math.max(0, Math.min(1, gap / COPLAN_LIMIT_UM));
  const a = [95, 211, 255], b = [255, 200, 90], c = [255, 70, 100];
  const mix = (p, q, u) => p.map((v, i) => Math.round(v + (q[i] - v) * u));
  const rgb = t < 0.6 ? mix(a, b, t / 0.6) : mix(b, c, (t - 0.6) / 0.4);
  return `rgb(${rgb.join(',')})`;
}

/** Bottom view of the part: every ball coloured by its gap to the seating plane. */
export function drawHeightMap(canvas, { part, seat, w = 272, h = 230, dpr }) {
  const g = fit(canvas, w, h, dpr);
  const s = (Math.min(w, h - 20) - 16) / PKG_MM;
  const cx = w / 2, cy = (h - 20) / 2 + 4;
  g.fillStyle = '#123828';
  g.fillRect(cx - (PKG_MM / 2) * s, cy - (PKG_MM / 2) * s, PKG_MM * s, PKG_MM * s);
  const r = (BALL_D_MM / 2) * s;
  for (const b of part.balls) {
    const x = cx + (b.x + b.dx / 1000) * s, y = cy - b.y * s;
    if (!b.present) { g.strokeStyle = '#ff6b8a'; g.setLineDash([2, 2]); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]); continue; }
    g.fillStyle = gapColor(b.gap ?? 0);
    g.beginPath(); g.arc(x, y, b.extra ? r * 0.8 : r, 0, 7); g.fill();
    if (b === seat.worst) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r + 2.5, 0, 7); g.stroke(); g.lineWidth = 1; }
  }
  // legend
  const ly = h - 10;
  for (let i = 0; i < 100; i++) { g.fillStyle = gapColor((i / 100) * COPLAN_LIMIT_UM); g.fillRect(40 + i * 1.6, ly - 6, 1.7, 6); }
  g.fillStyle = MUTED; g.font = MONO;
  g.fillText('0', 30, ly); g.fillText(`${COPLAN_LIMIT_UM} µm`, 204, ly);
}

/**
 * Laser-line profile across the row through the probe ball, as the camera sees it:
 * measured points on ball caps (with noise) and the stretches of substrate the balls hide.
 */
export function drawProfile(canvas, { part, tri, pitchMm, w = 272, h = 120 }) {
  const g = fit(canvas, w, h);
  const row = part.balls.filter((b) => b.j === part.probe.j && !b.extra).sort((a, b) => a.x - b.x).slice(0, 6);
  if (!row.length) return;
  const x0 = row[0].x - pitchMm * 0.6, x1 = row[row.length - 1].x + pitchMm * 0.6;
  const X = (x) => 8 + ((x - x0) / (x1 - x0)) * (w - 16);
  const zMax = BALL_H_MM * 1000 + 120;
  const Y = (z) => h - 18 - (z / zMax) * (h - 30);
  // substrate (with visible / hidden parts)
  const D = BALL_D_MM, shadow = tri.shadowUm / 1000;
  g.lineWidth = 3;
  for (let k = 0; k <= row.length; k++) {
    const left = k === 0 ? x0 : row[k - 1].x + D / 2;
    const right = k === row.length ? x1 : row[k].x - D / 2;
    if (right <= left) continue;
    const hiddenEnd = k === 0 ? left : Math.min(right, left + shadow);
    g.strokeStyle = 'rgba(255,107,138,0.6)';
    g.beginPath(); g.moveTo(X(left), Y(0)); g.lineTo(X(hiddenEnd), Y(0)); g.stroke();
    g.strokeStyle = '#6dffb0';
    g.beginPath(); g.moveTo(X(hiddenEnd), Y(0)); g.lineTo(X(right), Y(0)); g.stroke();
  }
  g.lineWidth = 1;
  // balls: true cap outline + measured top
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  for (const b of row) {
    if (!b.present) { g.fillStyle = '#ff6b8a'; g.font = MONO; g.fillText('missing', X(b.x) - 20, Y(40)); continue; }
    const hh = b.h + b.warp;
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const u = -1 + (2 * i) / 24;
      const x = b.x + (u * D) / 2, z = hh * Math.sqrt(Math.max(0, 1 - u * u));
      i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z));
    }
    g.stroke();
    g.fillStyle = gapColor(b.gap ?? 0);
    for (let i = 0; i < 9; i++) {
      const u = -0.7 + (1.4 * i) / 8;
      const z = hh * Math.sqrt(1 - u * u) + rnd() * 2 * tri.sigmaZ;
      g.fillRect(X(b.x + (u * D) / 2) - 1, Y(z) - 1, 2.5, 2.5);
    }
  }
  g.fillStyle = MUTED; g.font = MONO;
  g.fillText('substrate seen', 8, h - 4);
  g.fillStyle = 'rgba(255,107,138,0.9)';
  g.fillText('hidden by ball', 120, h - 4);
}

/**
 * What the 2D camera sees: a small simulated image of the defect, pixelated at the chosen
 * pixel size, with the illumination's contrast and sensor noise.
 */
export function drawCamPatch(canvas, { kind, illum, colour, pixUm, res, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const field = 600;                      // µm across the view
  const n = Math.max(6, Math.min(120, Math.round(field / pixUm)));
  const cell = w / n;
  const rows = Math.round(h / cell);
  const d = SURFACE_DEFECTS[kind];
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const base = illum === 'df' ? 0.12 : 0.55;
  const tint = colour ? [1, 1, 1] : null;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    // defect coverage of this pixel (µm space, centred)
    const x = (i + 0.5 - n / 2) * pixUm, y = (j + 0.5 - rows / 2) * pixUm;
    let cov = 0;
    if (kind === 'scratch' || kind === 'crack') {
      const dist = Math.abs(y - x * 0.35);
      cov = Math.max(0, Math.min(1, (d.sizeUm / 2 + pixUm / 2 - dist) / pixUm)) * (Math.abs(x) < 150 ? 1 : 0);
      cov = Math.min(cov, d.sizeUm / pixUm);
    } else if (kind === 'chip') {
      cov = x > field / 2 - d.sizeUm && Math.abs(y) < d.sizeUm ? 1 : 0;
    } else {
      cov = Math.hypot(x, y) < d.sizeUm / 2 ? 1 : 0;
    }
    const c = res.contrast * (d.colour && !colour ? 0.35 : 1);
    const sign = illum === 'df' ? 1 : (kind === 'discolour' || kind === 'foreign' ? -1 : 1);
    const v = base + sign * c * cov + (rnd() - 0.5) * 0.24;   // NOISE_2D 0.12 = ±0.12 uniform-ish
    const L = Math.max(0, Math.min(1, v));
    let r = L, gg = L, b = L;
    if (tint && kind === 'discolour' && cov > 0) { r = L * 1.1; gg = L * 0.8; b = L * 0.55; }
    g.fillStyle = `rgb(${Math.round(r * 255)},${Math.round(gg * 255)},${Math.round(b * 255)})`;
    g.fillRect(i * cell, j * cell, Math.ceil(cell), Math.ceil(cell));
  }
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, h - 16, w, 16);
  g.fillStyle = res.caught ? '#6dffb0' : '#ff6b8a';
  g.font = MONO;
  g.fillText(`${res.caught ? 'CAUGHT' : 'MISSED'} · SNR ${res.snr.toFixed(1)} / ${SNR_2D}`, 6, h - 4);
  g.fillStyle = '#ddd';
  g.textAlign = 'right';
  g.fillText(`${field} µm · ${pixUm} µm px`, w - 6, h - 4);
  g.textAlign = 'left';
}

/** Defect-score histograms of good and bad parts with the reject cut; dots are the parts now in the pick head. */
export function drawBinning(canvas, { bin, cut, parts = [], w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const x0 = -4, x1 = 9;
  const X = (x) => 6 + ((x - x0) / (x1 - x0)) * (w - 12);
  const Y = (p) => h - 18 - p * (h - 30) / 0.42;
  const curve = (m, color, fillRight, scale = 1) => {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(X(fillRight ? cut : x0), Y(0));
    for (let x = fillRight ? cut : x0; x <= (fillRight ? x1 : cut); x += 0.05) g.lineTo(X(x), Y(pdf(x, m) * scale));
    g.lineTo(X(fillRight ? x1 : cut), Y(0)); g.closePath(); g.fill();
    g.strokeStyle = color.replace(/[\d.]+\)$/, '1)');
    g.beginPath();
    for (let x = x0; x <= x1; x += 0.05) { const y = Y(pdf(x, m) * scale); x === x0 ? g.moveTo(X(x), y) : g.lineTo(X(x), y); }
    g.stroke();
  };
  curve(0, 'rgba(95,211,255,0.35)', true);                      // good parts rejected = overkill
  curve(bin.dprime, 'rgba(255,107,138,0.35)', false, 0.6);       // bad parts shipped = escape (drawn smaller: rarer)
  g.strokeStyle = '#fff';
  g.setLineDash([4, 3]);
  g.beginPath(); g.moveTo(X(cut), 4); g.lineTo(X(cut), h - 18); g.stroke();
  g.setLineDash([]);
  for (const p of parts) {
    const x = Math.max(X(x0) + 5, Math.min(X(x1) - 5, X(p.score)));
    g.fillStyle = p.bad ? '#ff6b8a' : '#5fd3ff';
    g.beginPath(); g.arc(x, h - 25, 4, 0, 7); g.fill();
    g.strokeStyle = p.reject ? '#fff' : 'rgba(0,0,0,0.6)'; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 1;
  }
  g.fillStyle = MUTED; g.font = MONO;
  g.fillText('good parts', X(-1.4), h - 4);
  g.fillText('defective', X(bin.dprime - 1), h - 4);
  g.fillStyle = '#fff';
  g.fillText('reject →', X(cut) + 4, 14);
}

/** Cycle-time breakdown bar. */
export function drawCycle(canvas, { cyc, w = 272, h = 46 }) {
  const g = fit(canvas, w, h);
  const colors = { pick: '#5fd3ff', moves: '#3a4a60', '3D': '#ff6060', '2D': '#ffffff', side: '#9fdcff', place: '#6dffb0' };
  let x = 0;
  g.font = MONO;
  for (const [k, t] of Object.entries(cyc.parts)) {
    if (t <= 0) continue;
    const ww = (t / cyc.T) * w;
    g.fillStyle = colors[k];
    g.globalAlpha = 0.85;
    g.fillRect(x, 4, ww - 1, 18);
    g.globalAlpha = 1;
    if (ww > 26) { g.fillStyle = '#0a0c10'; g.fillText(k, x + 3, 17); }
    x += ww;
  }
  g.fillStyle = MUTED;
  g.fillText(`one cycle ${cyc.T.toFixed(2)} s`, 0, h - 6);
}
