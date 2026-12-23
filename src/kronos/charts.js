// Canvases for the Kronos page.
import { DOF_UM, R_MM } from './model.js';

const MUTED = '#8b94a3';
const MONO = '10px "IBM Plex Mono", monospace';
function fit(canvas, w, h, dpr = Math.min(window.devicePixelRatio, 2)) {
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

/** Surface height along one swath across the wafer, followed by a first-order focus servo. */
export function focusTrace({ bowUm, stepUm, f, af, n = 1200 }) {
  const xs = [], err = [];
  const lag = f.v * f.tau;                    // mm
  let zf = null;
  for (let i = 0; i < n; i++) {
    const x = -R_MM + (i / (n - 1)) * 2 * R_MM;
    const die = stepUm ? (((Math.floor(x / 10) * 7) % 5 + 5) % 5 - 2) / 2 * stepUm : 0;
    const z = bowUm * (x / R_MM) ** 2 + die;
    if (zf === null) zf = z;
    const dx = (2 * R_MM) / (n - 1);
    zf = af ? zf + (z - zf) * (1 - Math.exp(-dx / Math.max(1e-6, lag))) : bowUm / 2;
    xs.push(x); err.push(zf - z);
  }
  return { xs, err };
}

export function drawFocus(canvas, { tr, w = 272, h = 130 }) {
  const g = fit(canvas, w, h);
  const half = DOF_UM / 2;
  const lim = Math.max(half * 4, Math.min(30, Math.max(...tr.err.map(Math.abs)) * 1.1));
  const X = (x) => 4 + ((x + R_MM) / (2 * R_MM)) * (w - 8);
  const Y = (e) => h / 2 - 6 - (e / lim) * (h / 2 - 16);
  g.fillStyle = 'rgba(109,255,176,0.14)';
  g.fillRect(4, Y(half), w - 8, Y(-half) - Y(half));
  g.strokeStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.moveTo(4, Y(0)); g.lineTo(w - 4, Y(0)); g.stroke();
  g.strokeStyle = '#ffb35c'; g.lineWidth = 1.3; g.beginPath();
  tr.xs.forEach((x, i) => { const e = Math.max(-lim, Math.min(lim, tr.err[i])); i ? g.lineTo(X(x), Y(e)) : g.moveTo(X(x), Y(e)); });
  g.stroke();
  g.font = MONO; g.fillStyle = '#6dffb0';
  g.fillText(`in focus ±${(half * 1000).toFixed(0)} nm`, 6, Y(half) - 3);
  g.fillStyle = MUTED;
  g.fillText(`focus error, ±${lim < 1 ? (lim * 1000).toFixed(0) + ' nm' : lim.toFixed(1) + ' µm'} scale`, 6, h - 4);
  g.textAlign = 'right'; g.fillText('one swath, edge to edge', w - 6, 12); g.textAlign = 'left';
}

/** RDL micrograph: lines and spaces, the defect, blurred by the optics and defocus. */
export function drawRdl(canvas, { ls, size, type, r, kept, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const field = Math.max(8, ls * 6);           // µm across
  const s = w / field;
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const o = off.getContext('2d');
  o.fillStyle = '#1a2233'; o.fillRect(0, 0, w, h);
  o.fillStyle = '#d9a35c';
  const pitch = 2 * ls * s;
  const x0 = w / 2 - ls * s * 1.5;
  for (let x = x0 - Math.ceil(x0 / pitch) * pitch; x < w; x += pitch) o.fillRect(x, 0, ls * s, h);
  const d = Math.max(1.5, size * s);
  const lineL = x0, lineR = x0 + ls * s;      // a line left of centre, space to its right
  if (type === 'short') { o.fillStyle = '#d9a35c'; o.beginPath(); o.ellipse(lineR + d / 2 - 1, h / 2, d / 2, d / 2, 0, 0, 7); o.fill(); }
  if (type === 'open') { o.fillStyle = '#1a2233'; o.fillRect(lineL - 1, h / 2 - d / 2, Math.min(ls * s + 2, d * 1.2), d); }
  if (type === 'residue') { o.fillStyle = 'rgba(140,170,210,0.7)'; o.beginPath(); o.ellipse(lineR + ls * s / 2, h / 2, d / 2, d / 2, 0, 0, 7); o.fill(); }
  const blurPx = Math.max(0, r.blur * s * 0.6) + (1 - kept) * 8;
  g.filter = `blur(${blurPx.toFixed(1)}px)`;
  g.drawImage(off, 0, 0);
  g.filter = 'none';
  g.strokeStyle = r.caught ? '#6dffb0' : '#ff6b8a'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(type === 'open' ? lineL + ls * s / 2 : lineR + d / 2, h / 2, Math.max(10, d), 0, 7); g.stroke();
  // scale bar
  const bar = ls >= 4 ? 5 : 1;
  g.fillStyle = '#fff'; g.fillRect(8, h - 10, bar * s, 2);
  g.font = MONO; g.fillText(`${bar} µm`, 8, h - 14);
}

/** One die: RDL care area, pads, dummy fill and logo; noise hits in what is inspected. */
export function drawDie(canvas, { careFrac, designwise, nuisance, w = 272, h = 150, dpr }) {
  const g = fit(canvas, w, h, dpr);
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h);
  const W = h - 16, x0 = 8, y0 = 8;
  // regions: RDL fan-out (top), pads (ring), dummy fill (bottom-right), logo (bottom-left)
  g.fillStyle = '#2a4a7a'; g.fillRect(x0, y0, W, W);
  g.fillStyle = 'rgba(217,163,92,0.5)';
  for (let k = 0; k < 10; k++) { g.fillRect(x0 + 6 + k * (W - 12) / 10, y0 + 4, 5, 5); g.fillRect(x0 + 6 + k * (W - 12) / 10, y0 + W - 9, 5, 5); }
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = W * 0.55; y < W - 12; y += 4) g.fillRect(x0 + W * 0.5, y0 + y, W * 0.45, 2);
  g.fillStyle = 'rgba(255,255,255,0.1)'; g.font = '600 14px Inter'; g.fillText('LOGO', x0 + 10, y0 + W - 20);
  // care area: grows from the RDL region outward
  const careH = W * Math.min(1, 0.3 + careFrac * 0.7);
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.5; g.setLineDash(designwise ? [] : [4, 3]);
  g.strokeRect(x0 + 2, y0 + 2, W - 4, careH - 4); g.setLineDash([]);
  if (designwise) { g.fillStyle = 'rgba(5,8,14,0.55)'; for (let k = 0; k < 4; k++) g.fillRect(x0 + 12 + k * W / 4.5, y0 + careH * 0.45, W / 9, careH * 0.25); }
  let s = 5;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#ff6b8a';
  const nn = Math.min(160, Math.round(nuisance / 4));
  for (let i = 0; i < nn; i++) g.fillRect(x0 + 4 + rnd() * (W - 8), y0 + 4 + rnd() * (careH - 8), 2, 2);
  g.font = MONO; g.fillStyle = MUTED;
  const tx = x0 + W + 10;
  g.fillStyle = '#5fd3ff'; g.fillText('▭ care area', tx, 20);
  g.fillStyle = MUTED; g.fillText(designwise ? 'trimmed by design' : '(FlexPoint)', tx, 34);
  g.fillStyle = '#ff6b8a'; g.fillText('■ nuisance hits', tx, 54);
  g.fillStyle = 'rgba(217,163,92,0.9)'; g.fillText('■ Cu pads', tx, 74);
  g.fillStyle = MUTED; g.fillText('fill, logo: noisy', tx, 94); g.fillText('but harmless', tx, 108);
}
