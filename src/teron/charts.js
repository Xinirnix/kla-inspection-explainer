// Canvases for the reticle inspection page.
import { FIELD, scanTime, requal } from './model.js';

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
const DIES = { 1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [2, 3] };

/** The wafer: every field carries the reticle defect in the same die position. */
export function drawRepeat(canvas, { diesPerField, prints, w = 272, h = 200 }) {
  const g = fit(canvas, w, h);
  const r = h / 2 - 4, cx = w / 2, cy = h / 2, k = r / 150;
  g.fillStyle = '#18233a'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  const [nx, ny] = DIES[diesPerField];
  for (let i = -6; i <= 6; i++) for (let j = -5; j <= 5; j++) {
    const x = i * FIELD.w, y = j * FIELD.h + FIELD.h / 2;
    const cs = [[x - 13, y - 16.5], [x + 13, y - 16.5], [x - 13, y + 16.5], [x + 13, y + 16.5]];
    if (cs.filter(([a, b]) => a * a + b * b < 147 ** 2).length < 2) continue;
    const px = cx + (x - FIELD.w / 2) * k, py = cy - (y + FIELD.h / 2) * k;
    const dw = (FIELD.w * k) / nx, dh = (FIELD.h * k) / ny;
    for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
      const bad = prints && a === 0 && b === 0;
      g.fillStyle = bad ? '#ff6b8a' : '#2a4a7a';
      g.fillRect(px + a * dw + 0.6, py + b * dh + 0.6, dw - 1.2, dh - 1.2);
    }
  }
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
}

/** Patch of mask pattern, the reference it is compared with, and the difference image. */
export function drawCompare(canvas, { mode, curvy, dl, dMaskNm, pixelNm, res, w = 272, h = 104 }) {
  const g = fit(canvas, w, h);
  const pw = (w - 8) / 3, ph = h - 14;
  const N = 36;                       // pixels across each panel
  const cell = pw / N;
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const pattern = (x, y) => {         // OPC-like lines, with serifs or curvy edges
    const xx = x / N, yy = y / N;
    const edge = curvy ? 0.06 * Math.sin(yy * 18) : (Math.abs(yy - 0.5) < 0.08 ? 0.06 : 0);
    return ((xx * 3 + edge) % 1) < 0.45 ? 1 : 0;
  };
  const defR = (dMaskNm / pixelNm) / 2;
  const panels = ['mask', mode === 'dd' ? 'other die' : 'rendered design', 'difference'];
  for (let p = 0; p < 3; p++) {
    const x0 = p * (pw + 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const base = pattern(x + 0.5, y + 0.5);
      const isEdge = Math.abs(pattern(x - 0.5, y + 0.5) - pattern(x + 1.5, y + 0.5)) > 0;
      const defect = Math.hypot(x - N * 0.55, y - N * 0.5) < Math.max(0.5, defR) ? Math.min(1, res.sig * 1.2) : 0;
      let v;
      if (p === 0) v = base + defect * (base ? -1 : 1) + rnd() * 0.1;
      else if (p === 1) v = base + rnd() * 0.1 + (mode === 'ddb' && isEdge ? rnd() * (curvy ? 1.2 : 0.8) * (dl ? 0.5 : 1) : 0);
      else {
        const d = Math.abs(defect + rnd() * 0.14 + (mode === 'ddb' && isEdge ? rnd() * (curvy ? 1.2 : 0.8) * (dl ? 0.5 : 1) : 0));
        g.fillStyle = d > res.cut ? `rgba(255,107,138,${Math.min(1, d)})` : `rgba(255,255,255,${d * 0.8})`;
        g.fillRect(x0 + x * cell, y * (ph / N), cell + 0.3, ph / N + 0.3);
        continue;
      }
      const c = Math.round(Math.max(0, Math.min(1, v)) * 200 + 20);
      g.fillStyle = `rgb(${c},${c},${Math.min(255, c + 20)})`;
      g.fillRect(x0 + x * cell, y * (ph / N), cell + 0.3, ph / N + 0.3);
    }
    g.fillStyle = MUTED; g.fillText(panels[p], x0, h - 2);
  }
}

/** Hours per mask and smallest defect caught, against pixel size. */
export function drawTime(canvas, { pixelNm, w = 272, h = 130 }) {
  const g = fit(canvas, w, h);
  const p0 = 25, p1 = 130;
  const X = (p) => 24 + ((p - p0) / (p1 - p0)) * (w - 30);
  const Yt = (hh) => 8 + (1 - Math.min(1, hh / 8)) * (h - 28);
  const Yd = (d) => 8 + (1 - Math.min(1, d / 60)) * (h - 28);
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.6; g.beginPath();
  for (let p = p0; p <= p1; p += 1) { const y = Yt(scanTime({ pixelNm: p }).hours); p === p0 ? g.moveTo(X(p), y) : g.lineTo(X(p), y); }
  g.stroke();
  g.strokeStyle = '#ffb35c'; g.beginPath();
  for (let p = p0; p <= p1; p += 1) { const y = Yd(scanTime({ pixelNm: p }).minDefect); p === p0 ? g.moveTo(X(p), y) : g.lineTo(X(p), y); }
  g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(pixelNm), 4); g.lineTo(X(pixelNm), h - 18); g.stroke();
  g.fillStyle = MUTED; for (const p of [30, 50, 70, 90, 110, 130]) g.fillText(String(p), X(p) - 8, h - 3);
  g.fillStyle = '#5fd3ff'; g.fillText('hours per mask (0–8)', w - 140, 16);
  g.fillStyle = '#ffb35c'; g.fillText('smallest defect (0–60 nm)', w - 140, 28);
}

/** One week on the scanner: re-inspections, a new particle, and the wafers it touches. */
export function drawWeek(canvas, { o, r, w = 272, h = 96 }) {
  const g = fit(canvas, w, h);
  const X = (t) => 6 + (t / 168) * (w - 12);
  g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(6, 20, w - 12, 30);
  for (let t = 0; t < 168; t += o.intervalH + 3) { g.fillStyle = '#5fd3ff'; g.fillRect(X(t), 20, Math.max(2, X(t + 3) - X(t)), 30); }
  if (o.printCheckH > 0) for (let t = 0; t < 168; t += o.printCheckH) { g.fillStyle = '#6dffb0'; g.fillRect(X(t), 54, 2, 8); }
  // one example adder at t = 40 h
  const tA = 40, tC = Math.min(...[...Array(200)].map((_, k) => k * (o.intervalH + 3)).filter((t) => t > tA).concat(o.printCheckH > 0 ? [Math.ceil(tA / o.printCheckH) * o.printCheckH + 2] : []));
  g.fillStyle = 'rgba(255,107,138,0.35)'; g.fillRect(X(tA), 20, X(Math.min(168, tC)) - X(tA), 30);
  g.fillStyle = '#ff6b8a'; g.beginPath(); g.arc(X(tA), 35, 4, 0, 7); g.fill();
  g.fillStyle = MUTED; g.fillText('mon', X(0), 12); g.fillText('sun', X(150), 12);
  g.fillStyle = '#5fd3ff'; g.fillText('reticle inspection', 6, h - 18);
  g.fillStyle = '#6dffb0'; g.fillText('print check', 130, h - 18);
  g.fillStyle = '#ff6b8a'; g.fillText(`particle lands → caught ${Math.round(tC - tA)} h later`, 6, h - 4);
}
