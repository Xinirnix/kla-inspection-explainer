// Canvases for the laser-scanning page.
import { NA_COLLECT, SNR_MIN, SHRINK_LIMIT, evaluate, pdf } from './model.js';

const MUTED = '#8b94a3';
const MONO = '11px "IBM Plex Mono", monospace';

function fit(canvas, w, h, raw = false) {
  const dpr = raw ? 1 : Math.min(window.devicePixelRatio, 2);
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

/** The collection pupil (Fourier plane) seen from above: where the light goes. */
export function drawPupil(canvas, { res, filter, w = 272, raw = false, labels = true, fill = 0 }) {
  const h = w;
  const g = fit(canvas, w, h, raw);
  g.fillStyle = '#05080e'; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, rNA = fill ? w / 2 / fill : (w / 2 - 6) * NA_COLLECT, r1 = rNA / NA_COLLECT, k = fill ? w / 512 : 1;   // fill: the pupil fills the mask disc in the 3D view
  // all directions (the hemisphere), then the collection NA
  g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, r1, 0, 7); g.stroke();
  // defect scatter: a diffuse glow over the whole pupil
  const a = Math.min(0.55, 0.12 + Math.log10(1 + res.S) * 0.12);
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rNA);
  gr.addColorStop(0, `rgba(109,255,176,${a})`); gr.addColorStop(1, `rgba(109,255,176,${a * 0.35})`);
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rNA, 0, 7); g.fill();
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(cx, cy, rNA, 0, 7); g.stroke();
  // diffraction orders
  for (const o of res.ord) {
    const x = cx + o.u * r1, y = cy - o.v * r1;
    const big = (o.specular ? 9 : 6) * k * (fill ? 2.6 : 1);
    if (o.collected && filter) {
      g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, big + 4 * k, 0, 7); g.fill();
      g.strokeStyle = '#ff6b8a'; g.lineWidth = 1.2 * k * (fill ? 2.5 : 1); g.beginPath(); g.arc(x, y, big + 4 * k, 0, 7); g.stroke();
      g.fillStyle = 'rgba(160,123,255,0.35)';
    } else g.fillStyle = o.collected ? '#c9b6ff' : 'rgba(160,123,255,0.35)';
    g.beginPath(); g.arc(x, y, big, 0, 7); g.fill();
    if (o.collected && !filter) {
      const glow = g.createRadialGradient(x, y, 0, x, y, big * 3);
      glow.addColorStop(0, 'rgba(201,182,255,0.6)'); glow.addColorStop(1, 'rgba(201,182,255,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, big * 3, 0, 7); g.fill();
    }
  }
  if (!labels) return;
  g.font = MONO; g.fillStyle = MUTED;
  g.fillText('pupil: every direction leaving the spot', 6, 13);
  g.fillStyle = '#5fd3ff'; g.textAlign = 'center'; g.fillText(`collected (NA ${NA_COLLECT})`, cx, cy + rNA - 8); g.textAlign = 'left';
  g.fillStyle = '#c9b6ff'; g.fillText('● pattern orders', 6, h - 20);
  g.fillStyle = '#6dffb0'; g.fillText('▒ defect scatter', 6, h - 7);
  if (filter) { g.fillStyle = '#ff6b8a'; g.fillText('○ mask', w - 52, h - 7); }
}

/** SNR versus dose for the old and new sensor; shrink limit and the threshold. */
export function drawDose(canvas, { p, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const D0 = 0.1, D1 = 4;
  const X = (d) => 30 + (Math.log(d / D0) / Math.log(D1 / D0)) * (w - 40);
  const sn = [false, true].map((ns) => Array.from({ length: 60 }, (_, i) => { const d = D0 * (D1 / D0) ** (i / 59); return [d, evaluate({ ...p, dose: d, newSensor: ns }).snr]; }));
  const top = Math.max(SNR_MIN * 2, ...sn[1].map((q) => q[1])) * 1.05;
  const Y = (s) => h - 22 - (s / top) * (h - 34);
  // damaged region
  const dl = SHRINK_LIMIT / 0.22;
  g.fillStyle = 'rgba(255,107,138,0.12)'; g.fillRect(X(dl), 6, w - 10 - X(dl), h - 28);
  g.fillStyle = '#ff6b8a'; g.font = MONO; g.textAlign = 'right'; g.fillText('resist shrinks →', X(dl) - 4, 16); g.textAlign = 'left';
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.setLineDash([3, 3]);
  g.beginPath(); g.moveTo(30, Y(SNR_MIN)); g.lineTo(w - 10, Y(SNR_MIN)); g.stroke(); g.setLineDash([]);
  g.fillStyle = MUTED; g.fillText(`SNR ${SNR_MIN}`, 2, Y(SNR_MIN) + 3);
  [['#8b94a3', sn[0]], ['#5fd3ff', sn[1]]].forEach(([c, pts]) => {
    g.strokeStyle = c; g.lineWidth = 1.6; g.beginPath();
    pts.forEach(([d, s], i) => (i ? g.lineTo(X(d), Y(s)) : g.moveTo(X(d), Y(s)))); g.stroke();
  });
  const cur = evaluate(p);
  g.fillStyle = cur.caught && !cur.damage ? '#6dffb0' : '#ff6b8a';
  g.beginPath(); g.arc(X(p.dose), Y(cur.snr), 4, 0, 7); g.fill();
  g.fillStyle = MUTED;
  g.fillText('dose (log) →', w - 82, h - 6);
  g.fillStyle = '#8b94a3'; g.fillText('old sensor', 34, h - 6);
  g.fillStyle = '#5fd3ff'; g.fillText('new +30% QE', 104, h - 6);
}

/** Defect-of-interest vs pattern-nuisance score distributions and the cut. */
export function drawBins(canvas, { dprime, cut, w = 272, h = 130 }) {
  const g = fit(canvas, w, h);
  const x0 = -3.5, x1 = 8.5;
  const X = (x) => 6 + ((x - x0) / (x1 - x0)) * (w - 12);
  const Y = (y) => h - 18 - (y / 0.42) * (h - 30);
  const curve = (m, fill, stroke, side) => {
    g.beginPath(); g.moveTo(X(x0), Y(0));
    for (let i = 0; i <= 120; i++) { const x = x0 + (i / 120) * (x1 - x0); g.lineTo(X(x), Y(pdf(x, m) * (m ? 0.6 : 1))); }
    g.lineTo(X(x1), Y(0)); g.strokeStyle = stroke; g.lineWidth = 1.4; g.stroke();
    g.save(); g.clip();
    g.fillStyle = fill;
    if (side > 0) g.fillRect(X(cut), 0, w, h); else g.fillRect(0, 0, X(cut), h);
    g.restore();
  };
  curve(0, 'rgba(255,107,138,0.45)', '#ff6b8a', 1);         // nuisance kept (right of the cut)
  curve(dprime, 'rgba(255,179,92,0.45)', '#6dffb0', -1);    // DOI lost (left of the cut)
  g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(cut), 4); g.lineTo(X(cut), h - 18); g.stroke();
  g.font = MONO;
  g.fillStyle = '#ff6b8a'; g.fillText('pattern nuisance', Math.max(2, X(0) - 62), h - 5);
  g.fillStyle = '#6dffb0'; g.fillText('real defects', Math.max(X(0) + 48, Math.min(w - 76, X(dprime) - 30)), h - 5);
}
