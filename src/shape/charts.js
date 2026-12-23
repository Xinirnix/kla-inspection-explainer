// Canvases for the CD and shape page.
import { profile, PITCH_NM, LAMBDAS, ORDERS } from './model.js';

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

/** Cross-section through three neighbouring holes; the thinnest wall is marked. */
export function drawProfile(canvas, { hole: h, st, w = 272, h: H = 210, bare = false }) {
  const g = fit(canvas, w, H);
  const p = profile(h, 80);
  const mx = bare ? 0 : 10, my = bare ? 0 : 6;          // bare: the slice fills the canvas (3D texture)
  const xs = (w - 2 * mx) / (PITCH_NM * 3), zs = (H - (bare ? 0 : 26)) / h.depth;
  const cx = w / 2;
  g.fillStyle = '#1b2a44'; g.fillRect(mx, my, w - 2 * mx, h.depth * zs);
  for (let k = 0; k < 40; k++) { g.fillStyle = k % 2 ? 'rgba(95,211,255,0.06)' : 'rgba(0,0,0,0)'; g.fillRect(mx, my + (k * h.depth * zs) / 40, w - 2 * mx, (h.depth * zs) / 40); }
  for (const off of [-PITCH_NM, 0, PITCH_NM]) {
    g.beginPath();
    p.forEach((s, i) => { const x = cx + (off + s.x - s.r) * xs, y = my + s.z * zs; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    [...p].reverse().forEach((s) => g.lineTo(cx + (off + s.x + s.r) * xs, my + s.z * zs));
    g.closePath(); g.fillStyle = '#05080e'; g.fill();
    g.strokeStyle = off === 0 ? '#9fe6ff' : 'rgba(159,230,255,0.5)'; g.stroke();
  }
  if (bare) return;
  // straight reference axis and the landing target at the bottom
  g.setLineDash([3, 3]); g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.moveTo(cx, 6); g.lineTo(cx, 6 + h.depth * zs); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#d9a35c'; g.fillRect(cx - 30 * xs, 6 + h.depth * zs, 60 * xs, 4);
  // thinnest wall
  const zMax = p.reduce((a, s) => (s.r > a.r ? s : a), p[0]);
  g.strokeStyle = st.wall < 30 ? '#ff6b8a' : '#6dffb0'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx + (zMax.x + zMax.r) * xs, 6 + zMax.z * zs); g.lineTo(cx + (PITCH_NM + zMax.x - zMax.r) * xs, 6 + zMax.z * zs); g.stroke(); g.lineWidth = 1;
  g.fillStyle = MUTED; g.fillText(`depth ${(h.depth / 1000).toFixed(1)} µm · width ×${((xs / zs)).toFixed(0)} for visibility`, 10, H - 4);
}

/** Measured spectrum (dots) and the model's spectrum (line). */
export function drawSpectra(canvas, { fitR, w = 272, h = 120 }) {
  const g = fit(canvas, w, h);
  const l0 = LAMBDAS[0], l1 = LAMBDAS[LAMBDAS.length - 1];
  const X = (l) => 22 + ((l - l0) / (l1 - l0)) * (w - 28);
  const all = [...fitR.meas, ...fitR.model];
  const lo = Math.min(...all), hi = Math.max(...all);
  const Y = (v) => 8 + (1 - (v - lo) / (hi - lo + 1e-9)) * (h - 26);
  g.fillStyle = 'rgba(255,179,92,0.9)';
  fitR.meas.forEach((v, i) => { if (i % 2 === 0) g.fillRect(X(LAMBDAS[i]) - 1, Y(v) - 1, 2.4, 2.4); });
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.5; g.beginPath();
  fitR.model.forEach((v, i) => (i ? g.lineTo(X(LAMBDAS[i]), Y(v)) : g.moveTo(X(LAMBDAS[i]), Y(v)))); g.stroke();
  g.fillStyle = MUTED; for (const l of [300, 500, 700, 900]) g.fillText(String(l), Math.min(X(l) - 9, w - 19), h - 3);
  g.fillStyle = '#ffb35c'; g.fillText('measured', w - 120, 14);
  g.fillStyle = '#5fd3ff'; g.fillText('model', w - 60, 14);
}

/** Fit quality over model CD and height: the dark valley is where the model matches. */
export function drawChi(canvas, { fitR, cd, hh, hTrue, w = 272, h = 110 }) {
  const g = fit(canvas, w, h);
  const nx = 46, ny = 22, cd0 = 50, cd1 = 140, h0 = hTrue - 60, h1 = hTrue + 60;
  const cw = (w - 30) / nx, ch = (h - 22) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const c = fitR.chi(cd0 + ((i + 0.5) / nx) * (cd1 - cd0), h1 - ((j + 0.5) / ny) * (h1 - h0));
    const v = Math.max(0, Math.min(1, Math.log10(c) / 4));
    g.fillStyle = `hsl(${200 - 200 * v},70%,${12 + 45 * v}%)`;
    g.fillRect(26 + i * cw, 4 + j * ch, cw + 0.5, ch + 0.5);
  }
  const X = (v) => 26 + ((v - cd0) / (cd1 - cd0)) * (w - 30), Y = (v) => 4 + ((h1 - v) / (h1 - h0)) * (h - 22);
  g.strokeStyle = '#fff'; g.strokeRect(X(cd) - 3, Y(hh) - 3, 6, 6);
  g.fillStyle = '#6dffb0'; g.beginPath(); g.arc(X(fitR.best.cd), Y(fitR.best.h), 3, 0, 7); g.fill();
  g.fillStyle = MUTED; g.fillText('CD →', w - 34, h - 4); g.save(); g.translate(16, h - 34); g.rotate(-Math.PI / 2); g.fillText('height →', 0, 0); g.restore();
  g.fillText('dark = good fit · ● best · □ yours', 26, h - 4);
}

/** Detector-style map of scattered X-ray intensity: diffraction orders along x, tilt (qz) along y. */
export function drawSaxs(canvas, { img, w = 272, h = 150, labels = true }) {
  const g = fit(canvas, w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const nq = img[0].length, nO = img.length;
  let mx = 0; for (const r of img) for (const v of r) mx = Math.max(mx, v);
  const cw = w / nO, ch = (h - (labels ? 14 : 0)) / nq;
  img.forEach((row, i) => row.forEach((v, k) => {
    if (v <= 0) return;
    const t = Math.max(0, 1 + Math.log10(v / mx) / 4);       // 4 decades
    g.fillStyle = `hsl(${30 - 30 * t + (1 - t) * 220},90%,${8 + 60 * t}%)`;
    g.fillRect(i * cw + cw * 0.18, k * ch, cw * 0.64, ch + 0.6);
  }));
  if (labels) {
    g.fillStyle = MUTED;
    g.fillText(`orders −${ORDERS} … +${ORDERS} →`, 4, h - 3);
    g.fillText('wafer tilt ↕', w - 74, h - 3);
  }
}

/** Optical vs X-ray vs cross-section: bottom-CD precision and wafers per hour. */
export function drawCompare(canvas, { c, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const rows = [
    ['optical CD', c.opt.botNm, `${c.opt.wph.toFixed(0)} wph`, '#5fd3ff'],
    ['X-ray CD', c.xr.botNm, `${c.xr.wph.toFixed(1)} wph`, '#ff8a8a'],
    ['FIB / TEM slice', 0.3, `~${c.xsem.days} days, wafer destroyed`, '#8b94a3'],
  ];
  const lmax = Math.log10(30), lmin = Math.log10(0.1);
  rows.forEach(([n, v, t, col], i) => {
    const y = 2 + i * 48;
    g.fillStyle = MUTED; g.fillText(n, 0, y + 10);
    const ww = ((Math.log10(Math.min(30, v)) - lmin) / (lmax - lmin)) * (w - 20);
    g.fillStyle = col; g.fillRect(0, y + 14, Math.max(2, ww), 8);
    g.fillStyle = '#e8ebf0'; g.fillText(`±${v >= 10 ? v.toFixed(0) : v.toFixed(1)} nm · ${t}`, 0, y + 33);
  });
}
