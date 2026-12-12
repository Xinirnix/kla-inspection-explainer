// Canvases for the overlay page.
import { LINE_NM, PITCH_NM, VIA_NM, imaging, scatter, R_WAFER, FIELD } from './model.js';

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

/** Top view: metal lines of the layer below, and a via from the layer above, shifted by overlay. */
export function drawVia(canvas, { ov, v, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const s = 2.4, cx = w / 2, cy = h / 2 - 6;   // px per nm
  g.fillStyle = '#0a0f1a'; g.fillRect(0, 0, w, h - 14);
  for (let k = -3; k <= 3; k++) {
    const x = cx + k * PITCH_NM * s;
    g.fillStyle = k === 0 ? '#c07a3a' : 'rgba(192,122,58,0.55)';
    g.fillRect(x - (LINE_NM / 2) * s, 0, LINE_NM * s, h - 14);
  }
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.setLineDash([3, 3]);
  g.beginPath(); g.arc(cx, cy, (VIA_NM / 2) * s, 0, 7); g.stroke(); g.setLineDash([]);
  g.fillStyle = v.short ? 'rgba(255,107,138,0.85)' : v.open ? 'rgba(255,179,92,0.85)' : 'rgba(95,211,255,0.85)';
  g.beginPath(); g.arc(cx + ov * s, cy, (VIA_NM / 2) * s, 0, 7); g.fill();
  g.fillStyle = MUTED; g.fillText(`lines ${LINE_NM} nm at ${PITCH_NM} nm pitch · via ${VIA_NM} nm · dashed = perfect`, 2, h - 2);
}

/** What the imaging tool sees: inner grating (buried layer) and outer grating (resist), with profiles. */
export function drawTarget(canvas, { r, ov, w = 272, h = 120 }) {
  const g = fit(canvas, w, h);
  g.fillStyle = '#0a0f1a'; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 - 8, sc = 1.2;
  // outer: resist bars (layer N), inner: buried bars (layer N−1), brightness = contrast
  const bar = (x, y, ww, hh, c) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
  const rc = Math.round(80 + 170 * r.cr), bc = Math.round(30 + 220 * r.cb);
  for (let k = -3; k <= 3; k++) {
    bar(cx - 92 + k * 6 + ov * sc, cy - 36, 3, 18, `rgb(${rc},${rc},${rc})`);
    bar(cx + 70 + k * 6 + ov * sc, cy - 36, 3, 18, `rgb(${rc},${rc},${rc})`);
    bar(cx - 50 + k * 6, cy - 14, 3, 18, `rgb(${bc},${Math.round(bc * 0.9)},${Math.round(bc * 0.7)})`);
    bar(cx + 30 + k * 6, cy - 14, 3, 18, `rgb(${bc},${Math.round(bc * 0.9)},${Math.round(bc * 0.7)})`);
  }
  // centre of symmetry of each layer
  g.strokeStyle = '#5fd3ff'; g.beginPath(); g.moveTo(cx + ov * sc, cy - 42); g.lineTo(cx + ov * sc, cy - 16); g.stroke();
  g.strokeStyle = '#ffb35c'; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx, cy + 8); g.stroke();
  g.fillStyle = '#5fd3ff'; g.fillText('resist layer (N)', 4, 12);
  g.fillStyle = '#ffb35c'; g.fillText('buried layer (N−1)', 4, cy + 4);
  // intensity profile of the buried grating with noise, scaled to the contrast
  const y0 = h - 16;
  g.strokeStyle = 'rgba(255,179,92,0.9)'; g.beginPath();
  let s = 5;
  for (let x = 0; x < w; x++) {
    s = (s * 16807) % 2147483647;
    const n = (s / 2147483647 - 0.5) * 0.25;
    const inBar = [-50, 30].some((o) => { const d = x - (cx + o); return d > -20 && d < 22 && ((d + 20) % 6) < 3; });
    const yv = y0 - 22 * ((inBar ? r.cb : 0) + n * 0.4);
    x ? g.lineTo(x, yv) : g.moveTo(x, yv);
  }
  g.stroke();
  g.fillStyle = MUTED; g.fillText('buried-layer signal along the target', 4, h - 2);
}

/** Total error of the imaging measurement against wavelength, with the current and best λ. */
export function drawImagingSweep(canvas, { o, lnm, best, w = 272, h = 118 }) {
  const g = fit(canvas, w, h);
  const l0 = 400, l1 = 950;
  const X = (l) => 24 + ((l - l0) / (l1 - l0)) * (w - 30);
  const pts = []; for (let l = l0; l <= l1; l += 3) pts.push([l, imaging({ ...o, lnm: l })]);
  const top = 3;
  const Y = (v) => 8 + (1 - Math.min(1, v / top)) * (h - 28);
  // rainbow strip
  for (let l = l0; l <= l1; l += 5) { g.fillStyle = `hsl(${Math.max(0, 270 - ((l - 400) / 300) * 270)},80%,${l > 700 ? 25 : 45}%)`; g.fillRect(X(l), h - 18, X(l + 5) - X(l) + 1, 4); }
  g.strokeStyle = 'rgba(255,179,92,0.8)'; g.lineWidth = 1.2; g.beginPath();
  pts.forEach(([l, r], i) => { const y = 8 + (1 - r.cb / 0.9) * (h - 28); i ? g.lineTo(X(l), y) : g.moveTo(X(l), y); }); g.stroke();
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.6; g.beginPath();
  pts.forEach(([l, r], i) => (i ? g.lineTo(X(l), Y(r.tmu)) : g.moveTo(X(l), Y(r.tmu)))); g.stroke();
  g.fillStyle = '#6dffb0'; g.beginPath(); g.arc(X(best.lnm), Y(best.tmu), 3, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(lnm), 4); g.lineTo(X(lnm), h - 18); g.stroke();
  g.fillStyle = MUTED; for (const l of [400, 500, 600, 700, 800, 900]) g.fillText(String(l), X(l) - 9, h - 3);
  g.fillStyle = '#5fd3ff'; g.fillText('total error (0–3 nm)', w - 128, 14);
  g.fillStyle = '#ffb35c'; g.fillText('buried contrast', w - 128, 26);
}

/** Scatterometry: sensitivity K and the overlay error against laser wavelength. */
export function drawScatterSweep(canvas, { o, lRecipe, lUsed, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const l0 = 450, l1 = 900;
  const X = (l) => 24 + ((l - l0) / (l1 - l0)) * (w - 30);
  const mid = 8 + (h - 28) / 2, half = (h - 28) / 2;
  g.strokeStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.moveTo(24, mid); g.lineTo(w - 6, mid); g.stroke();
  // green band where |error| < 0.3 nm
  for (let l = l0; l <= l1; l += 1) {
    const r = scatter({ ...o, lnm: l });
    if (Math.abs(r.err) < 0.3 && r.prec3s < 0.6) { g.fillStyle = 'rgba(109,255,176,0.12)'; g.fillRect(X(l), 8, X(l + 1) - X(l) + 0.5, h - 28); }
  }
  g.strokeStyle = '#ffb35c'; g.lineWidth = 1.4; g.beginPath();
  for (let l = l0; l <= l1; l += 1) { const y = mid - scatter({ ...o, lnm: l }).K * half; l === l0 ? g.moveTo(X(l), y) : g.lineTo(X(l), y); }
  g.stroke();
  g.strokeStyle = '#ff6b8a'; g.lineWidth = 1.4; g.beginPath();
  let pen = false;
  for (let l = l0; l <= l1; l += 1) {
    const e = scatter({ ...o, lnm: l }).err;
    if (!Number.isFinite(e) || Math.abs(e) > 3) { pen = false; continue; }
    const y = mid - (e / 3) * half;
    pen ? g.lineTo(X(l), y) : g.moveTo(X(l), y); pen = true;
  }
  g.stroke();
  g.setLineDash([3, 3]); g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.beginPath(); g.moveTo(X(lRecipe), 4); g.lineTo(X(lRecipe), h - 18); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(lUsed), 4); g.lineTo(X(lUsed), h - 18); g.stroke();
  g.fillStyle = MUTED; for (const l of [500, 600, 700, 800, 900]) g.fillText(String(l), X(l) - 9, h - 3);
  g.fillStyle = 'rgba(10,14,24,0.8)'; g.fillRect(26, 6, 130, 26); g.fillRect(w - 102, 6, 98, 14);
  g.fillStyle = '#ffb35c'; g.fillText('sensitivity K', 28, 16);
  g.fillStyle = '#ff6b8a'; g.fillText('overlay error (±3 nm)', 28, 28);
  g.fillStyle = 'rgba(109,255,176,0.8)'; g.fillText('green: accurate', w - 98, 16);
}

/** Wafer map of overlay vectors: before (faint) and after correction, sampled fields marked. */
export function drawMap(canvas, { cs, ov, res, w = 272, h = 272 }) {
  const g = fit(canvas, w, h);
  const s = (w / 2 - 8) / R_WAFER, cx = w / 2, cy = h / 2;
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(cx, cy, R_WAFER * s, 0, 7); g.stroke();
  const sampled = new Set(res.sites);
  const k = 2.2;   // px per nm of overlay
  cs.forEach(([x, y], i) => {
    const px = cx + x * s, py = cy - y * s;
    g.strokeStyle = sampled.has(i) ? 'rgba(95,211,255,0.7)' : 'rgba(255,255,255,0.08)';
    g.strokeRect(px - (FIELD.w / 2) * s + 0.5, py - (FIELD.h / 2) * s + 0.5, FIELD.w * s - 1, FIELD.h * s - 1);
    g.strokeStyle = 'rgba(255,107,138,0.35)'; g.beginPath(); g.moveTo(px, py); g.lineTo(px + ov[i][0] * k, py - ov[i][1] * k); g.stroke();
    if (res.ok) {
      const r = res.resid[i];
      g.strokeStyle = Math.hypot(...r) > 2 ? '#ffb35c' : '#6dffb0'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + r[0] * k, py - r[1] * k); g.stroke(); g.lineWidth = 1;
    }
  });
  g.fillStyle = 'rgba(255,107,138,0.8)'; g.fillText('before', 4, 12);
  g.fillStyle = '#6dffb0'; g.fillText('after correction', 4, 24);
  g.fillStyle = 'rgba(95,211,255,0.9)'; g.fillText('measured field', 4, 36);
}
