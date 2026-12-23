// Canvases for the CIRCL page.
import { K_IC_SI, tent } from './model.js';

const MUTED = '#8b94a3';
const MONO = '10px "IBM Plex Mono", monospace';
function fit(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio, 2);
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

/** Wafer edge cross-section with the chip and a K-versus-toughness gauge. */
export function drawBevel(canvas, { chipUm, res, w = 272, h = 196 }) {
  const g = fit(canvas, w, h);
  const s = 0.14;                 // px per µm
  const t = 775 * s, y0 = 18, xa = w - 40;      // apex x
  const bev = 250 * s;            // bevel length
  g.fillStyle = '#1b2a44';
  g.beginPath();
  g.moveTo(0, y0); g.lineTo(xa - bev, y0);
  g.quadraticCurveTo(xa, y0, xa, y0 + t / 2);
  g.quadraticCurveTo(xa, y0 + t, xa - bev, y0 + t);
  g.lineTo(0, y0 + t); g.closePath(); g.fill();
  g.fillStyle = 'rgba(95,211,255,0.25)'; g.fillRect(0, y0 - 3, xa - bev - 20, 3);   // device films stop before the edge
  // chip: a notch at the apex, crack front continues inward
  const c = chipUm * s;
  g.fillStyle = '#05080e';
  g.beginPath(); g.moveTo(xa + 1, y0 + t / 2 - c * 0.7); g.lineTo(xa - c, y0 + t / 2); g.lineTo(xa + 1, y0 + t / 2 + c * 0.7); g.closePath(); g.fill();
  g.strokeStyle = res.breaks ? '#ff6b8a' : '#ffb35c'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(xa - c, y0 + t / 2); g.lineTo(xa - c - (res.breaks ? 200 : 8 * res.ratio), y0 + t / 2 + (res.breaks ? 12 : 0)); g.stroke();
  g.font = MONO; g.fillStyle = MUTED;
  g.fillText('775 µm', 4, y0 + t / 2 + 3);
  g.fillText('apex', xa + 4, y0 + t / 2 + 3);
  g.fillText('device area →  films stop short of the bevel', 4, 12);
  // gauge
  const gy = y0 + t + 22, gw = w - 20;
  g.fillStyle = '#18202e'; g.fillRect(10, gy, gw, 10);
  const frac = Math.min(1, res.ratio / 1.5);
  g.fillStyle = res.breaks ? '#ff6b8a' : res.ratio > 0.7 ? '#ffb35c' : '#6dffb0';
  g.fillRect(10, gy, gw * frac, 10);
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(10 + gw / 1.5, gy - 4); g.lineTo(10 + gw / 1.5, gy + 14); g.stroke();
  g.fillStyle = '#e8ebf0'; g.fillText(`K = ${res.K.toFixed(2)} MPa√m`, 10, gy + 26);
  g.textAlign = 'right'; g.fillText(`K_IC Si ≈ ${K_IC_SI}`, 10 + gw / 1.5 + 30, gy - 6); g.textAlign = 'left';
}

/** Wafer height over a backside particle versus the scanner's depth of focus. */
export function drawTent(canvas, { res, hUm, dofNm, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const span = 16;               // mm each side
  const X = (r) => 10 + ((r + span) / (2 * span)) * (w - 20);
  const hNm = hUm * 1000;
  const top = Math.max(hNm, dofNm * 2.2);
  const Y = (v) => h - 30 - (v / top) * (h - 50);
  // out of focus band
  g.fillStyle = 'rgba(255,107,138,0.18)';
  g.fillRect(X(-res.rBadMm), 14, X(res.rBadMm) - X(-res.rBadMm), h - 44);
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([3, 3]);
  g.beginPath(); g.moveTo(10, Y(dofNm)); g.lineTo(w - 10, Y(dofNm)); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#b58cff';
  g.beginPath(); g.moveTo(X(-span), Y(0));
  for (let i = 0; i <= 160; i++) { const r = -span + (i / 160) * 2 * span; g.lineTo(X(r), Y(tent(Math.abs(r), res.aMm, hNm))); }
  g.lineTo(X(span), Y(0)); g.closePath(); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1;
  g.strokeStyle = '#b58cff'; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = '#ffb35c'; g.beginPath(); g.arc(X(0), Y(0) + 3, 3, 0, 7); g.fill();
  g.strokeStyle = '#3a4250'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, Y(0) + 7); g.lineTo(w - 10, Y(0) + 7); g.stroke();
  g.font = MONO; g.fillStyle = MUTED;
  g.fillText(`focus ${dofNm} nm`, 10, Y(dofNm) - 4);
  g.textAlign = 'center'; g.fillText('chuck', w / 2, h - 2); g.textAlign = 'left';
  g.fillText(`−${span} mm`, 10, h - 2); g.textAlign = 'right'; g.fillText(`+${span} mm`, w - 10, h - 2); g.textAlign = 'left';
  g.fillStyle = '#ff6b8a'; g.textAlign = 'center'; g.fillText(res.rBadMm > 0 ? `out of focus Ø ${(2 * res.rBadMm).toFixed(1)} mm` : 'all in focus', w / 2, 12); g.textAlign = 'left';
}

const COLORS = { front: '#5fd3ff', edge: '#ffb35c', back: '#b58cff', review: '#6dffb0' };
/** Gantt chart: what each module does over the first minutes. */
export function drawGantt(canvas, { fl, w = 272, h = 132, window: win = 900 }) {
  const g = fit(canvas, w, h);
  const rows = ['front', 'edge', 'back', 'review'];
  const X = (t) => 46 + (t / win) * (w - 80);
  g.font = MONO;
  rows.forEach((m, k) => {
    const y = 8 + k * 26;
    g.fillStyle = MUTED; g.fillText(m, 0, y + 12);
    g.fillStyle = '#121a28'; g.fillRect(46, y, w - 80, 16);
    for (const j of fl.jobs) for (const st of j.steps) {
      if (st.m !== m || st.start > win) continue;
      g.fillStyle = COLORS[m]; g.globalAlpha = j.i % 2 ? 0.55 : 0.9;
      g.fillRect(X(st.start), y + 1, Math.max(1, X(Math.min(win, st.end)) - X(st.start) - 1), 14);
      g.globalAlpha = 1;
    }
    g.fillStyle = '#e8ebf0'; g.textAlign = 'right'; g.fillText(`${Math.round(fl.busy[m] * 100)}%`, w - 2, y + 12); g.textAlign = 'left';
  });
  g.fillStyle = MUTED; g.fillText(`first ${win / 60} min · one block = one wafer`, 46, h - 2);
}
