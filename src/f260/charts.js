// Canvases for the ICOS F260 page.
import { seeThrough, SENSORS, SNR_MIN, pdf, sortCost } from './model.js';

const MUTED = '#8b94a3';
const MONO = '10px "IBM Plex Mono", monospace';
function fit(canvas, w, h, dpr = Math.min(window.devicePixelRatio, 2)) {
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  canvas.style.height = `${h}px`;
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = MONO;
  return g;
}

/** Time each station needs per die; the longest sets the pace. */
export function drawStations(canvas, { tp, w = 272, h = 128 }) {
  const g = fit(canvas, w, h);
  const rows = Object.entries(tp.st).filter(([, v]) => v > 0);
  const top = Math.max(0.12, ...rows.map(([, v]) => v)) * 1.1;
  const bh = (h - 22) / rows.length;
  rows.forEach(([k, v], i) => {
    const y = 4 + i * bh;
    g.fillStyle = MUTED; g.fillText(k, 0, y + bh / 2 + 3);
    const x0 = 104, ww = ((w - x0 - 44) * v) / top;
    g.fillStyle = k === tp.lim ? '#ff6b8a' : 'rgba(95,211,255,0.55)';
    g.fillRect(x0, y + 3, ww, bh - 7);
    g.fillStyle = '#e8ebf0'; g.fillText(`${(v * 1000).toFixed(0)} ms`, x0 + ww + 4, y + bh / 2 + 3);
  });
  g.fillStyle = MUTED; g.fillText('red = sets the pace; stations run in parallel', 0, h - 4);
}

/** Transmission through the silicon path vs wavelength, sensor QE, and the chosen λ. */
export function drawSpectrum(canvas, { o, w = 272, h = 140 }) {
  const g = fit(canvas, w, h);
  const l0 = 600, l1 = 1700;
  const X = (l) => 26 + ((l - l0) / (l1 - l0)) * (w - 32);
  const Y = (v) => h - 18 - v * (h - 32);
  // SWIR band shading
  g.fillStyle = 'rgba(178,107,255,0.08)'; g.fillRect(X(1000), 8, X(1700) - X(1000), h - 26);
  g.fillStyle = 'rgba(178,107,255,0.8)'; g.fillText('short-wave IR', X(1330), 18);
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText('visible · NIR', X(620), 18);
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(26, Y(0)); g.lineTo(w - 6, Y(0)); g.stroke();
  const line = (f, col, dash = []) => {
    g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
    for (let l = l0; l <= l1; l += 5) { const y = Y(f(l)); l === l0 ? g.moveTo(X(l), y) : g.lineTo(X(l), y); }
    g.stroke(); g.setLineDash([]);
  };
  line((l) => SENSORS[o.sensor].qe(l), 'rgba(255,179,92,0.8)', [4, 3]);
  line((l) => seeThrough({ ...o, lnm: l }).T / 0.48, '#5fd3ff');
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(o.lnm), 8); g.lineTo(X(o.lnm), h - 18); g.stroke();
  g.fillStyle = MUTED;
  for (const l of [700, 900, 1100, 1300, 1500, 1700]) g.fillText(String(l), Math.min(w - 26, X(l) - 12), h - 5);
  g.fillStyle = '#5fd3ff'; g.fillText('light through the die', 30, 50);
  g.fillStyle = '#ffb35c'; g.fillText('sensor QE', 30, 62);
}

/** What the sidewall camera sees: a hairline crack in noise, with the light that got through. */
export function drawSidewall(canvas, { r, w = 272, h = 86, seed = 7 }) {
  const g = fit(canvas, w, h);
  const img = g.createImageData(Math.round(w), Math.round(h));
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const mean = r.signal;
  const scale = 200 / Math.max(30, mean * 1.4);      // auto-gain like a camera, capped for dark images
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const cx = img.width * 0.55 + (y - img.height / 2) * 0.35;
    const inCrack = Math.abs(x - cx) < 1.2 && y > img.height * 0.12 && y < img.height * 0.9;
    const m = mean * (inCrack ? 1 - 0.25 : 1);
    const v = Math.max(0, m + Math.sqrt(m + 4) * gauss() * 1.0 + 3 * gauss()) * scale;   // shot + read noise [assumed 3 e-]
    const i = 4 * (y * img.width + x);
    img.data[i] = v * 0.85; img.data[i + 1] = v * 0.7; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  const dpr = Math.min(window.devicePixelRatio, 2);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height;
  tmp.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(tmp, 0, 0, w * dpr, h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.font = MONO;
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, 150, 14);
  g.fillStyle = r.seen ? '#6dffb0' : '#ff6b8a'; g.fillText(r.seen ? 'crack visible' : 'crack lost in noise', 4, 10);
}

/** The die unfolded: which module looks at which face. */
export function drawNet(canvas, { mods, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  const s = 44, cx = w / 2 - s, cy = 2 + s;
  const faces = [
    ['top', cx, cy, mods.top ? '#5fd3ff' : null], ['bottom', cx + 2 * s, cy, mods.bot ? '#5fd3ff' : null],
    ['side', cx - s, cy, mods.swir ? '#b26bff' : null], ['side', cx + s, cy, mods.swir ? '#b26bff' : null],
    ['side', cx, cy - s, mods.swir ? '#b26bff' : null], ['side', cx, cy + s, mods.swir ? '#b26bff' : null],
  ];
  for (const [n, x, y, c] of faces) {
    g.fillStyle = c ? `${c}55` : 'rgba(255,255,255,0.04)';
    g.fillRect(x, y, s - 2, s - 2);
    g.strokeStyle = c || 'rgba(255,255,255,0.2)'; g.strokeRect(x + 0.5, y + 0.5, s - 3, s - 3);
    g.fillStyle = c ? '#e8ebf0' : MUTED; g.fillText(n, x + 4, y + s / 2 + 3);
  }
  if (mods.lgc) {   // laser groove: the top edges of the die
    g.strokeStyle = '#ffb35c'; g.lineWidth = 3; g.strokeRect(cx + 1, cy + 1, s - 4, s - 4); g.lineWidth = 1;
  }
  let lx = 2;
  [['visible', '#5fd3ff'], ['SWIR', '#b26bff'], ['laser groove edge', '#ffb35c']].forEach(([t, c]) => {
    g.fillStyle = c; g.fillRect(lx, h - 10, 8, 8); g.fillStyle = MUTED; g.fillText(t, lx + 12, h - 2); lx += 24 + g.measureText(t).width;
  });
}

/** Catch probability per defect type. */
export function drawRows(canvas, { cov, w = 272 }) {
  const rh = 18, h = cov.rows.length * rh + 4;
  const g = fit(canvas, w, h);
  cov.rows.forEach((r, i) => {
    const y = 2 + i * rh;
    g.fillStyle = MUTED; g.fillText(r.label, 0, y + 12);
    const x0 = 156, ww = (w - x0 - 34) * r.caught;
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x0, y + 3, w - x0 - 34, rh - 7);
    g.fillStyle = r.caught > 0.9 ? '#6dffb0' : r.caught > 0.5 ? '#ffb35c' : '#ff6b8a';
    g.fillRect(x0, y + 3, ww, rh - 7);
    g.fillStyle = '#e8ebf0'; g.fillText(`${Math.round(r.caught * 100)}%`, w - 30, y + 12);
  });
}

/** Crack-score distributions for good and cracked dies, and the reject cut. */
export function drawSort(canvas, { dprime, cut, o, best, w = 272, h = 170, dpr }) {
  const g = fit(canvas, w, h, dpr);
  const x0 = -3.5, x1 = 8.5, top = 92;
  const X = (x) => 6 + ((x - x0) / (x1 - x0)) * (w - 12);
  const Y = (y) => top - 14 - (y / 0.42) * (top - 26);
  const curve = (m, fill, stroke, side) => {
    g.beginPath(); g.moveTo(X(x0), Y(0));
    for (let i = 0; i <= 120; i++) { const x = x0 + (i / 120) * (x1 - x0); g.lineTo(X(x), Y(pdf(x, m) * (m ? 0.6 : 1))); }
    g.lineTo(X(x1), Y(0)); g.strokeStyle = stroke; g.lineWidth = 1.4; g.stroke();
    g.save(); g.clip(); g.fillStyle = fill;
    if (side > 0) g.fillRect(X(cut), 0, w, top); else g.fillRect(0, 0, X(cut), top);
    g.restore();
  };
  curve(0, 'rgba(255,107,138,0.45)', '#6dffb0', 1);
  curve(dprime, 'rgba(255,179,92,0.5)', '#ff6b8a', -1);
  g.fillStyle = '#6dffb0'; g.fillText('good dies', X(0) - 24, top - 2);
  g.fillStyle = '#ff6b8a'; g.fillText('cracked', Math.min(w - 50, X(dprime) - 18), top - 2);
  // cost vs cut underneath (log)
  const cy0 = top + 10, ch = h - cy0 - 14;
  const pts = [];
  for (let c = x0; c <= x1; c += 0.05) pts.push([c, sortCost({ ...o, cut: c }).cost]);
  const lo = Math.log10(Math.max(1, Math.min(...pts.map((p) => p[1])))), hi = Math.log10(Math.max(...pts.map((p) => p[1])));
  const CY = (v) => cy0 + ch - ((Math.log10(Math.max(1, v)) - lo) / Math.max(0.1, hi - lo)) * ch;
  g.strokeStyle = '#5fd3ff'; g.lineWidth = 1.5; g.beginPath();
  pts.forEach(([c, v], i) => (i ? g.lineTo(X(c), CY(v)) : g.moveTo(X(c), CY(v)))); g.stroke();
  g.fillStyle = '#6dffb0'; g.beginPath(); g.arc(X(best.cut), CY(best.cost), 3, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(cut), 4); g.lineTo(X(cut), h - 14); g.stroke();
  g.fillStyle = MUTED; g.fillText('cost vs cut (log) · ● = cheapest', 4, h - 3);
}
