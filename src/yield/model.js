// Yield, excursion detection and sampling: textbook models with round [assumed] fab numbers.
// Nothing here is a KLA figure; KLA's own claim is qualitative: inspection lets engineers
// "detect, resolve and monitor critical yield excursions".

export const WAFER_MM = 300;
export const EDGE_MM = 3; // edge exclusion [assumed]

/** Gross dies per wafer for a square die of area A (mm²): πr²/A − πd/√(2A). */
export function diesPerWafer(areaMm2) {
  const d = WAFER_MM - 2 * EDGE_MM;
  return Math.max(0, Math.floor((Math.PI * d * d) / 4 / areaMm2 - (Math.PI * d) / Math.sqrt(2 * areaMm2)));
}

/** Negative-binomial yield (Stapper). alpha = Infinity gives Poisson exp(−D·A). */
export function dieYield(d0PerCm2, areaCm2, alpha) {
  const m = d0PerCm2 * areaCm2;
  return Number.isFinite(alpha) ? (1 + m / alpha) ** -alpha : Math.exp(-m);
}

export function yieldModel({ d0, areaMm2, alpha, dieUsd = 60 }) {
  const dpw = diesPerWafer(areaMm2);
  const Y = dieYield(d0, areaMm2 / 100, alpha);
  return { dpw, Y, good: dpw * Y, usdPerWafer: dpw * Y * dieUsd };
}

/** Seeded random numbers so the wafer map is stable while you drag. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
function poisson(r, l) { if (l > 50) return Math.max(0, Math.round(l + Math.sqrt(l) * gauss(r))); let k = 0, p = Math.exp(-l), s = p; const u = r(); while (u > s) { k++; p *= l / k; s += p; } return k; }
/** Gamma(shape a, scale 1) by Marsaglia–Tsang. */
function gamma(r, a) {
  if (a < 1) return gamma(r, a + 1) * r() ** (1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) { let x, v; do { x = gauss(r); v = 1 + c * x; } while (v <= 0); v **= 3; const u = r(); if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v; }
}

/** Killer defects on one wafer. Clustered: the density varies over the wafer (gamma-mixed regions). */
export function defectMap({ d0, alpha, seed = 7 }) {
  const r = rng(seed), R = WAFER_MM / 2 - EDGE_MM;
  const areaCm2 = (Math.PI * R * R) / 100;
  const pts = [];
  if (!Number.isFinite(alpha)) {
    const n = poisson(r, d0 * areaCm2);
    for (let i = 0; i < n; i++) { let x, y; do { x = (r() * 2 - 1) * R; y = (r() * 2 - 1) * R; } while (x * x + y * y > R * R); pts.push([x, y]); }
    return pts;
  }
  // 6 x 6 regions, each with a gamma(alpha) multiplier on the density: same mean, more clumping.
  const N = 6, cell = (2 * R) / N;
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
    const m = (gamma(r, alpha) / alpha) * d0 * (cell * cell) / 100;
    const n = poisson(r, m);
    const cx = -R + (a + r()) * cell, cy = -R + (b + r()) * cell;
    for (let i = 0; i < n; i++) {
      const x = cx + gauss(r) * cell * 0.25, y = cy + gauss(r) * cell * 0.25;
      if (x * x + y * y < R * R) pts.push([x, y]);
    }
  }
  return pts;
}

// ---------- excursion: a control chart on defects per inspected wafer ----------
export const BASE_MEAN = 60; // defects per wafer seen by the inspector on a healthy tool [assumed]
export const OVERDISP = 10; // gamma shape of wafer-to-wafer spread [assumed]
const sigmaOf = (m) => Math.sqrt(m + (m * m) / OVERDISP);

/** Upper tail of the standard normal. */
export function qTail(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? p : 1 - p;
}

/** Control limit at mean + k·σ. p0: false alarm per inspected wafer. p1: alarm per wafer during the excursion. */
export function controlLimit({ k, shift }) {
  const s0 = sigmaOf(BASE_MEAN), ucl = BASE_MEAN + k * s0;
  const m1 = BASE_MEAN * shift, s1 = sigmaOf(m1);
  const p0 = qTail(k), p1 = qTail((ucl - m1) / s1);
  return { ucl, s0, m1, p0, p1, arl0: 1 / p0, arl1: 1 / p1 };
}

/** A simulated chart: 60 inspected wafers, the excursion starts at wafer 36. */
export function chartSeries({ shift, seed = 3, n = 60, start = 36 }) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const m = i >= start ? BASE_MEAN * shift : BASE_MEAN;
    return poisson(r, gamma(r, OVERDISP) / OVERDISP * m);
  });
}

// ---------- sampling: how often to look ----------
export const LOTS_PER_DAY = 24; // lots through this process step [assumed]
export const WAFERS_PER_LOT = 25;
export const REVIEW_H = 4; // queue + scan + review before an alarm reaches the engineer [assumed]
export const INSPECT_WPH = 25; // inspector wafers per hour at this recipe [assumed]

/**
 * f: fraction of lots sampled, w: wafers inspected per sampled lot.
 * Detection per sampled lot during an excursion: 1 − (1 − p1)^w.
 */
export function sampling({ f, w, k, shift }) {
  const { p0, p1 } = controlLimit({ k, shift });
  const pLot = 1 - (1 - p1) ** w;
  const lotsToCatch = 1 / (f * pLot); // lots processed (sampled or not) before the alarm
  const hours = (lotsToCatch / LOTS_PER_DAY) * 24 + REVIEW_H;
  const wafersAtRisk = (hours / 24) * LOTS_PER_DAY * WAFERS_PER_LOT;
  const wafersPerDay = f * LOTS_PER_DAY * w;
  const toolHoursPerDay = wafersPerDay / INSPECT_WPH;
  const falseAlarmsPerWeek = 7 * f * LOTS_PER_DAY * (1 - (1 - p0) ** w);
  return { pLot, lotsToCatch, hours, wafersAtRisk, wafersPerDay, toolHoursPerDay, falseAlarmsPerWeek };
}

// ---------- cost: inspection spend vs expected excursion loss ----------
export const USD_PER_SCAN = 150; // tool depreciation + labour per inspected wafer [assumed]
export const USD_PER_FALSE_ALARM = 8000; // lot hold, engineer time, re-inspection [assumed]
export const KILL_FRACTION = 0.5; // share of an exposed wafer's dies the excursion kills [assumed]

export function monthlyCost({ f, w, k, shift, excPerMonth, waferUsd }) {
  const s = sampling({ f, w, k, shift });
  const inspect = s.wafersPerDay * 30 * USD_PER_SCAN;
  const alarms = (s.falseAlarmsPerWeek * 30 / 7) * USD_PER_FALSE_ALARM;
  const loss = excPerMonth * s.wafersAtRisk * waferUsd * KILL_FRACTION;
  return { ...s, inspect, alarms, loss, total: inspect + alarms + loss };
}

export const F_STEPS = [0.04, 0.06, 0.08, 0.1, 0.125, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 1];

export function bestSampling(o, ws = [1, 2, 3, 5, 8, 25]) {
  let best = null;
  for (const f of F_STEPS) for (const w of ws) {
    const c = monthlyCost({ ...o, f, w });
    if (!best || c.total < best.total) best = { f, w, ...c };
  }
  return best;
}
