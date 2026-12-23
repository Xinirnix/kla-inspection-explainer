// Canvases for the e-beam page.
import { CHANNELS, SNR_MIN, WAFER_MM2 } from './model.js';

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
const fmtNm = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} µm` : `${v.toFixed(0)} nm`);

/** Cross-section: stack with holes, the beam and its interaction volume to scale. */
export function drawSection(canvas, { res, p, w = 272, h = 190 }) {
  const g = fit(canvas, w, h);
  g.fillStyle = '#05080e'; g.fillRect(0, 0, w, h);
  const view = Math.max(300, p.defect === 'bottom' ? p.depth * 1.35 : 0, res.R * 1.15);
  const s = (h - 30) / view;                     // px per nm
  const top = 18, cx = w / 2;
  const depthPx = Math.min(h - 12 - top, p.depth * s);
  // stack
  g.fillStyle = '#1b2a44'; g.fillRect(0, top, w, h - top);
  g.fillStyle = '#142036'; g.fillRect(0, top + depthPx, w, h - top - depthPx);   // substrate below the holes
  // holes: 60 nm at 150 nm pitch, drawn at least 1 px wide
  const holeW = Math.max(1.2, 60 * s), pitch = Math.max(holeW * 2.2, 150 * s);
  g.fillStyle = '#05080e';
  for (let x = cx - Math.floor(cx / pitch) * pitch; x < w; x += pitch) g.fillRect(x - holeW / 2, top, holeW, depthPx);
  // defect
  g.fillStyle = '#ffb35c';
  const dpx = Math.max(3, p.size * s);
  if (p.defect === 'particle') { g.beginPath(); g.arc(cx + pitch / 2, top - dpx / 2, dpx / 2, 0, 7); g.fill(); }
  if (p.defect === 'bottom') g.fillRect(cx - holeW / 2, top + depthPx - Math.max(2, dpx * 0.5), holeW, Math.max(2, dpx * 0.5));
  if (p.defect === 'film') g.fillRect(cx - 3 * pitch, top - 2, 6 * pitch, 2);
  // interaction volume: pear shape under the landing point
  const R = res.R * s;
  const x0 = p.defect === 'particle' ? cx + pitch / 2 : cx;
  const gr = g.createRadialGradient(x0, top + R * 0.35, 0, x0, top + R * 0.4, R * 0.55);
  gr.addColorStop(0, 'rgba(109,255,176,0.75)'); gr.addColorStop(1, 'rgba(109,255,176,0.05)');
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(x0, top + R * 0.45, R * 0.42, R * 0.5, 0, 0, 7); g.fill();
  // beam
  g.strokeStyle = '#7fe8ff'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0, top); g.stroke();
  // scale bar
  const bar = view / 4;
  const nice = 10 ** Math.floor(Math.log10(bar));
  const bv = [1, 2, 5].map((m) => m * nice).filter((v) => v <= bar).pop();
  g.fillStyle = '#e8ebf0'; g.fillRect(8, h - 8, bv * s, 2);
  g.font = MONO; g.fillText(fmtNm(bv), 8, h - 12);
  g.fillStyle = '#6dffb0'; g.fillText(`electron range ${fmtNm(res.R)}`, w - 150, h - 8);
  g.fillStyle = MUTED; g.fillText(`holes ${fmtNm(p.depth)} deep`, 8, 12);
}

/** Four simultaneous signal images of the same spot, each with its own contrast and noise. */
export function drawChannels(canvases, { res, p, n = 48 }) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd());
  const pitch = 8, hr = 2.3;
  res.ch.forEach((c, k) => {
    const cv = canvases[k];
    const W = 96;
    const g = fit(cv, W, W + 26);
    const cell = W / n;
    const sd = 1 / Math.sqrt(Math.max(1, res.N * c.y));   // per-pixel noise relative to signal
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const hx = ((i % pitch) - pitch / 2 + 0.5), hy = ((j % pitch) - pitch / 2 + 0.5);
      const inHole = hx * hx + hy * hy < hr * hr;
      const rim = !inHole && hx * hx + hy * hy < (hr + 1) ** 2;
      let v = 0.45;
      if (c.key === 'surface') v = inHole ? 0.12 : rim ? 0.75 : 0.45;
      if (c.key === 'topo') v = inHole ? 0.2 : 0.45 + (rim ? 0.25 * Math.sign(hx) : 0);
      if (c.key === 'material') v = inHole ? 0.3 : 0.4;
      if (c.key === 'deep') v = inHole ? 0.2 + 0.5 * Math.min(1, res.R / Math.max(1, p.depth)) : 0.15;
      // defect at the centre hole / centre surface
      const dx = i - n / 2 + 0.5, dy = j - n / 2 + 0.5;
      const rDef = Math.max(1, p.size / p.pix / 2);
      let m = 0;
      if (p.defect === 'particle') m = (dx - pitch / 2) ** 2 + dy * dy < rDef * rDef ? 1 : 0;
      if (p.defect === 'bottom') m = dx * dx + dy * dy < Math.min(hr, rDef) ** 2 ? 1 : 0;
      if (p.defect === 'film') m = Math.abs(dx) < 10 && Math.abs(dy) < 6 && !inHole ? 1 : 0;
      v += m * c.contrast * (c.key === 'deep' && p.defect === 'bottom' ? -1 : 1) + gauss() * sd * 0.35;
      const t = Math.max(0, Math.min(1, v));
      g.fillStyle = `rgb(${(20 + 225 * t) | 0},${(22 + 225 * t) | 0},${(26 + 225 * t) | 0})`;
      g.fillRect(i * cell, j * cell, Math.ceil(cell), Math.ceil(cell));
    }
    const ok = c.snr >= SNR_MIN;
    g.strokeStyle = ok ? '#6dffb0' : 'rgba(255,255,255,0.15)'; g.lineWidth = ok ? 2 : 1;
    g.strokeRect(1, 1, W - 2, W - 2);
    g.font = MONO; g.fillStyle = '#c9d0da'; g.fillText(c.label, 2, W + 11);
    g.fillStyle = ok ? '#6dffb0' : MUTED; g.fillText(`SNR ${c.snr.toFixed(1)}`, 2, W + 23);
  });
}

/** Area covered per hour, log scale, against what a wafer or a hotspot list needs. */
export function drawCoverage(canvas, { res, w = 272, h = 132 }) {
  const g = fit(canvas, w, h);
  const rows = [
    ['e-beam, this setting', res.mm2PerH, '#7fe8ff'],
    ['optical (39xx page)', 4.4 * WAFER_MM2, '#b58cff'],
    ['one 300 mm wafer', WAFER_MM2, '#ffb35c'],
    ['1,000 hotspots', 1000 * 0.01 * 0.01, '#6dffb0'],
  ];
  const lo = -4, hi = 6.5;
  const X = (v) => 2 + ((Math.log10(Math.max(v, 1e-4)) - lo) / (hi - lo)) * (w - 4);
  g.font = MONO;
  rows.forEach(([name, v, c], i) => {
    const y = 4 + i * 32;
    const t = v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v >= 1 ? v.toFixed(0) : v.toFixed(2);
    g.fillStyle = MUTED; g.fillText(name, 2, y + 9);
    g.fillStyle = '#e8ebf0'; g.textAlign = 'right'; g.fillText(`${t} mm²${i < 2 ? '/h' : ''}`, w - 2, y + 9); g.textAlign = 'left';
    g.fillStyle = c; g.fillRect(2, y + 13, X(v) - 2, 9);
  });
}

/** Pareto: true share (outline) vs what review reports (filled) with 95 % error bars. */
export function drawPareto(canvas, { par, w = 272, h = 150, k = 1 }) {
  const g = fit(canvas, w, h);
  const cl = par.classes, bw = (w - 20) / cl.length;
  const foot = 18 * k, head = 22 * k;
  const Y = (v) => h - foot - (v / 0.5) * (h - foot - head);
  g.font = `${11 * k}px "IBM Plex Mono", monospace`; g.lineWidth = k;
  cl.forEach((c, i) => {
    const x = 10 + i * bw + bw * 0.2, ww = bw * 0.6;
    g.fillStyle = c.color; g.globalAlpha = 0.75;
    g.fillRect(x, Y(c.seen), ww, Y(0) - Y(c.seen)); g.globalAlpha = 1;
    g.strokeStyle = '#e8ebf0'; g.setLineDash([3 * k, 2 * k]); g.strokeRect(x, Y(c.f), ww, Y(0) - Y(c.f)); g.setLineDash([]);
    g.strokeStyle = '#fff'; g.beginPath();
    g.moveTo(x + ww / 2, Y(Math.min(0.5, c.seen + c.err))); g.lineTo(x + ww / 2, Y(Math.max(0, c.seen - c.err))); g.stroke();
    g.fillStyle = MUTED; g.textAlign = 'center'; g.fillText(c.label, x + ww / 2, h - 5 * k); g.textAlign = 'left';
  });
  g.fillStyle = MUTED; g.fillText('- - true share  ▮ reported ± 95 %', 6 * k, 12 * k);
}
