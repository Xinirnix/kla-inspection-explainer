// 2D canvases: the wafer map (also shown on the console screen), the detector trace and the
// SNR-vs-size curve. All read the same live model as the 3D scene.
import { respond, SNR_MIN, WAFER_R } from './model.js';

export const TYPE_COLOR = { particle: '#5fd3ff', pit: '#ffb35c', residue: '#ff6b8a' };
const GRID = 'rgba(255,255,255,0.08)';
const MUTED = '#8b94a3';

function fit(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio, 2);
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

/** Wafer map: revealed defects (r <= scanned radius), coloured by bin. */
export function drawMap(canvas, { pop, results, scannedR, showMissed, probe, w = 280, h = 280, title = true, dot = 1, bg = '#060a12' }) {
  const g = fit(canvas, w, h);
  g.clearRect(0, 0, w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 + (title ? 8 : 0), rr = Math.min(w, h) / 2 - (title ? 22 : 10);
  g.fillStyle = '#142238';
  g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(95,211,255,0.6)';
  g.lineWidth = dot;
  g.stroke();
  // notch
  g.fillStyle = bg;
  g.beginPath(); g.arc(cx, cy + rr, 4, 0, Math.PI * 2); g.fill();
  // scanned area
  g.fillStyle = 'rgba(95,211,255,0.1)';
  g.beginPath(); g.arc(cx, cy, rr * Math.min(1, scannedR / WAFER_R), 0, Math.PI * 2); g.fill();

  let caught = 0, shown = 0;
  pop.forEach((d, i) => {
    if (d.r > scannedR) return;
    shown++;
    const res = results[i];
    const x = cx + (d.x / WAFER_R) * rr, y = cy - (d.y / WAFER_R) * rr;
    const size = dot * (d.type === 'residue' ? 2.6 : 1.4 + Math.max(0, Math.log10(d.d / 1e-8)) * 1.6);
    if (res.caught) {
      caught++;
      g.fillStyle = TYPE_COLOR[d.type];
      g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill();
    } else if (showMissed) {
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.stroke();
    }
  });
  if (probe) {
    const x = cx + (probe.x / WAFER_R) * rr, y = cy - (probe.y / WAFER_R) * rr;
    g.strokeStyle = probe.caught ? '#ffb35c' : 'rgba(255,179,92,0.5)';
    g.setLineDash(probe.caught ? [] : [2, 2]);
    g.beginPath(); g.arc(x, y, 6 * dot, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
  }
  if (title) {
    g.font = '600 11px "IBM Plex Mono", monospace';
    g.fillStyle = '#e8ebf0';
    g.fillText('WAFER MAP', 8, 14);
    g.fillStyle = MUTED;
    g.textAlign = 'right';
    g.fillText(`${caught} caught / ${pop.length} on wafer`, w - 8, 14);
    g.textAlign = 'left';
  }
  return { caught, shown };
}

/**
 * Detector signal along one revolution of the track through the probe defect:
 * haze background with shot noise, one pulse where the defect passes the spot.
 * phase (0..1) is the wafer angle, so the pulse sweeps in time with the 3D spin.
 */
export function drawTrace(canvas, { resp, phase, w = 272, h = 110 }) {
  const g = fit(canvas, w, h);
  g.clearRect(0, 0, w, h);
  const N = 200;
  const mean = resp.B;
  const sd = Math.sqrt(resp.B + 4);
  const thr = mean + SNR_MIN * sd;
  const peak = Math.max(thr * 1.25, mean + resp.S + 3 * sd);
  const y = (v) => h - 14 - (v / peak) * (h - 24);
  // threshold
  g.strokeStyle = 'rgba(255,107,138,0.7)';
  g.setLineDash([4, 3]);
  g.beginPath(); g.moveTo(0, y(thr)); g.lineTo(w, y(thr)); g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(255,107,138,0.85)';
  g.font = '11px "IBM Plex Mono", monospace';
  g.fillText(`threshold (SNR ${SNR_MIN})`, 4, y(thr) - 4);
  // noise + pulse (deterministic pseudo-noise so it does not flicker per frame)
  g.strokeStyle = resp.caught ? '#6dffb0' : '#5fd3ff';
  g.lineWidth = 1.2;
  g.beginPath();
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const n = gauss(i * 7.31 + 1);
    const dist = Math.min(Math.abs(t - 0.5), 1 - Math.abs(t - 0.5));
    const pulse = resp.S * Math.exp(-((dist / 0.012) ** 2));
    const v = Math.max(0, mean + n * sd + pulse);
    const x = (i / (N - 1)) * w;
    i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v));
  }
  g.stroke();
  // cursor showing where the spot is now on this revolution
  const cx = ((phase % 1) + 1) % 1 * w;
  g.strokeStyle = 'rgba(155,123,255,0.8)';
  g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, h - 12); g.stroke();
  g.fillStyle = MUTED;
  g.fillText('one revolution →', w - 116, h - 2);
  g.fillText(`haze ≈ ${fmt(mean)} ph`, 4, h - 2);
}

/** SNR versus defect size for the three defect types, log-log, with the probe marked. */
export function drawCurve(canvas, { env, pcc, probeType, probeD, w = 272, h = 150 }) {
  const g = fit(canvas, w, h);
  g.clearRect(0, 0, w, h);
  const L = 30, B = 18, T = 6, Rr = 6;
  const d0 = Math.log10(10e-9), d1 = Math.log10(10e-6);
  const s0 = -1, s1 = 4;
  const X = (d) => L + ((Math.log10(d) - d0) / (d1 - d0)) * (w - L - Rr);
  const Y = (s) => T + (1 - (Math.log10(Math.max(1e-3, s)) - s0) / (s1 - s0)) * (h - T - B);
  g.strokeStyle = GRID;
  g.fillStyle = MUTED;
  g.font = '11px "IBM Plex Mono", monospace';
  for (const [d, t] of [[10e-9, '10 nm'], [100e-9, '100 nm'], [1e-6, '1 µm'], [10e-6, '10 µm']]) {
    g.beginPath(); g.moveTo(X(d), T); g.lineTo(X(d), h - B); g.stroke();
    g.textAlign = d === 10e-9 ? 'left' : d === 10e-6 ? 'right' : 'center';
    g.fillText(t, X(d), h - 5);
  }
  g.textAlign = 'right';
  for (const s of [0.1, 1, 10, 100, 1000]) { g.beginPath(); g.moveTo(L, Y(s)); g.lineTo(w - Rr, Y(s)); g.stroke(); g.fillText(String(s), L - 4, Y(s) + 3); }
  g.textAlign = 'left';
  g.strokeStyle = 'rgba(255,107,138,0.75)';
  g.setLineDash([4, 3]);
  g.beginPath(); g.moveTo(L, Y(SNR_MIN)); g.lineTo(w - Rr, Y(SNR_MIN)); g.stroke();
  g.setLineDash([]);
  for (const type of ['particle', 'pit', 'residue']) {
    g.strokeStyle = TYPE_COLOR[type];
    g.globalAlpha = type === probeType ? 1 : 0.45;
    g.lineWidth = type === probeType ? 2 : 1.2;
    g.beginPath();
    for (let i = 0; i <= 80; i++) {
      const d = 10 ** (d0 + ((d1 - d0) * i) / 80);
      const s = respond(env, type, d, pcc).snr;
      i ? g.lineTo(X(d), Y(s)) : g.moveTo(X(d), Y(s));
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const r = respond(env, probeType, probeD, pcc);
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(X(probeD), Y(r.snr), 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = MUTED;
  g.fillText('SNR', 2, 12);
}

function gauss(seed) {
  // two hashed uniforms -> Box-Muller
  const u = frac(Math.sin(seed * 12.9898) * 43758.5453) || 0.5;
  const v = frac(Math.sin(seed * 78.233) * 12345.6789) || 0.5;
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const frac = (x) => x - Math.floor(x);

export function fmt(v) {
  if (!isFinite(v)) return '—';
  if (v >= 1e4) return v.toExponential(1).replace('e+', 'e');
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

export function fmtSize(m) {
  if (!isFinite(m)) return 'not in range';
  return m < 1e-6 ? `${(m * 1e9).toFixed(m < 1e-7 ? 1 : 0)} nm` : `${(m * 1e6).toFixed(2)} µm`;
}
