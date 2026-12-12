// Live models for the overlay metrology page.
// Stated by KLA: Archer 800 is imaging-based overlay with wavelength tunability and optimisation
// per layer at nanometre-level resolution, increased sampling for high-order scanner corrections,
// and rAIM targets for better target-to-device correlation. ATL100 is scatterometry-based overlay
// (≤7 nm nodes) with a tunable laser of 1 nm resolution and real-time Homing that keeps accuracy
// under process variation; in-die and small-pitch targets.
// Everything numeric below is [assumed] unless noted.

// ---------------- 0. why nanometres matter ----------------
export const LINE_NM = 20, PITCH_NM = 40, VIA_NM = 18;   // [assumed] tight metal pitch + via

/** Overlap area of a via (circle) on its target line (strip), and distance to the neighbour line. */
export function viaLanding(ovNm) {
  const r = VIA_NM / 2, n = 240;
  let inside = 0, total = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -r + (2 * r * (i + 0.5)) / n, y = -r + (2 * r * (j + 0.5)) / n;
    if (x * x + y * y > r * r) continue;
    total++;
    if (Math.abs(x + ovNm) <= LINE_NM / 2) inside++;
  }
  const area = inside / total;
  const gap = PITCH_NM - LINE_NM / 2 - (Math.abs(ovNm) + r);   // via edge to neighbour line edge
  return { area, gap, short: gap <= 0, open: area < 0.5 };
}

// ---------------- 1. imaging overlay (Archer) ----------------
export const N_FILM = 1.6;    // refractive index of the film over the buried grating [assumed]
/** Contrast of the buried grating seen through a film: thin-film interference x absorption. */
export function buriedContrast(lnm, filmNm, absorber = true) {
  const phase = (4 * Math.PI * N_FILM * filmNm) / lnm;
  const fringe = 0.15 + 0.85 * Math.abs(Math.sin(phase / 2));
  // a carbon/a-Si hard mask absorbs blue and green, less in the red and NIR [assumed shape]
  const alpha = absorber ? 0.02 * Math.exp(-(lnm - 400) / 110) : 0;   // 1/nm
  return Math.max(0.01, 0.8 * fringe * Math.exp(-alpha * filmNm));
}
const SIGMA0 = 0.06;          // nm of centroid noise at unit contrast for one grab [assumed]
/** Precision and target-asymmetry error of an imaging overlay measurement at wavelength λ. */
export function imaging({ lnm, filmNm, asymNm, frames = 4, absorber = true }) {
  const cb = buriedContrast(lnm, filmNm, absorber), cr = 0.65;
  const prec3s = 3 * SIGMA0 * Math.sqrt(1 / cb ** 2 + 1 / cr ** 2) / Math.sqrt(frames);
  // an asymmetric buried grating shifts its image centroid; the shift is worse where the
  // buried grating is barely seen (its weak edge dominates) [assumed form]
  const phase = (4 * Math.PI * N_FILM * filmNm) / lnm;
  const inacc = asymNm * (0.12 + 0.5 * Math.cos(phase / 2) ** 2) * (0.35 / Math.max(0.12, cb));
  const tmu = Math.hypot(prec3s, inacc);
  return { cb, cr, prec3s, inacc, tmu };
}
/** Archer: try every wavelength in the range in 1 nm steps, keep the lowest total error. */
export function bestImagingWavelength(o, l0 = 400, l1 = 950) {
  let best = { lnm: l0, tmu: Infinity };
  for (let l = l0; l <= l1; l += 1) { const r = imaging({ ...o, lnm: l }); if (r.tmu < best.tmu) best = { lnm: l, ...r }; }
  return best;
}

// ---------------- 2. scatterometry overlay (ATL) ----------------
export const P_NM = 600, D_NM = 20;          // grating pitch and the ±d programmed bias [assumed]
/** Sensitivity K(λ): how strongly ±1st-order asymmetry responds to overlay. Signed: crosses zero. */
export function sensK(lnm, stackNm) {
  const ph = (4 * Math.PI * 1.5 * stackNm) / lnm;
  return Math.sin(ph) * Math.exp(-(((lnm - 700) / 420) ** 2));
}
/** Process-induced asymmetry of the bottom grating adds a λ-dependent offset to both pads. */
export function procAsym(lnm, stackNm, asym) {
  const ph = (4 * Math.PI * 1.5 * stackNm) / lnm;
  return 0.004 * asym * (0.6 + 0.4 * Math.cos(ph + 0.9));
}
/** Two pads with bias ±d: A± = K·sin(2π(OV±d)/P) + δ. OV = d·(A+ + A−)/(A+ − A−). */
export function scatter({ lnm, stackNm, ovNm, asym, noise = 0.0015 }) {
  const K = sensK(lnm, stackNm), dl = procAsym(lnm, stackNm, asym);
  const s = (x) => Math.sin((2 * Math.PI * x) / P_NM);
  const Ap = K * s(ovNm + D_NM) + dl, Am = K * s(ovNm - D_NM) + dl;
  const den = Ap - Am;
  const meas = Math.abs(den) < 1e-9 ? NaN : (D_NM * (Ap + Am)) / den;
  // noise propagation: dOV/dA ≈ d / |A+ − A−| for each pad, two pads
  const prec3s = Math.abs(den) < 1e-9 ? Infinity : 3 * (D_NM * noise * Math.SQRT2) / Math.abs(den);
  return { K, dl, Ap, Am, meas, err: meas - ovNm, prec3s, tmu: Math.hypot(meas - ovNm, prec3s) };
}
/** Homing: scale the recipe wavelength with the measured stack thickness (λ ∝ n·t keeps the phase). */
export function homed(lnmRecipe, stackNm, stackRecipeNm) {
  return Math.round(lnmRecipe * (stackNm / stackRecipeNm));     // 1 nm laser resolution
}

// ---------------- 3. sampling and scanner correction ----------------
export const FIELD = { w: 26, h: 33 };           // mm, scanner field
export const R_WAFER = 150;
export function fieldCentres() {
  const out = [];
  for (let i = -6; i <= 6; i++) for (let j = -5; j <= 5; j++) {
    const x = i * FIELD.w, y = j * FIELD.h + FIELD.h / 2;
    const corners = [[x - 13, y - 16.5], [x + 13, y - 16.5], [x - 13, y + 16.5], [x + 13, y + 16.5]];
    if (corners.filter(([a, b]) => a * a + b * b < (R_WAFER - 3) ** 2).length >= 2) out.push([x, y]);
  }
  return out;
}
// polynomial terms in wafer coordinates (normalised to the radius)
const TERMS = {
  linear: [(x, y) => 1, (x, y) => x, (x, y) => y],
  third: [(x, y) => 1, (x, y) => x, (x, y) => y, (x, y) => x * x, (x, y) => x * y, (x, y) => y * y,
    (x, y) => x ** 3, (x, y) => x * x * y, (x, y) => x * y * y, (x, y) => y ** 3],
};
/** The real overlay on this wafer: scanner terms + wafer-shape (stress) terms + random. */
export function trueOverlay(cs, { tx = 2, ty = -1.5, mag = 1.2, rot = 0.8, shape = 3.5, rand = 0.4, seed = 3 }) {
  let s = seed;
  const g = () => { s = (s * 16807) % 2147483647; const u = s / 2147483647; s = (s * 16807) % 2147483647; return Math.sqrt(-2 * Math.log(u + 1e-12)) * Math.cos(2 * Math.PI * s / 2147483647); };
  return cs.map(([X, Y]) => {
    const x = X / R_WAFER, y = Y / R_WAFER, r2 = x * x + y * y;
    return [
      tx + mag * x - rot * y + shape * x * r2 + rand * g(),        // nm
      ty + mag * y + rot * x + shape * y * r2 + rand * g(),
    ];
  });
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
/** Pick n fields spread over the wafer (outer ring first, then fill in). */
export function sampleFields(cs, n) {
  const idx = cs.map((c, i) => [i, Math.atan2(c[1], c[0]), Math.hypot(...c)]);
  idx.sort((a, b) => b[2] - a[2]);
  const outer = idx.slice(0, Math.ceil(idx.length * 0.45)).sort((a, b) => a[1] - b[1]);
  const inner = idx.slice(outer.length).sort((a, b) => a[2] - b[2] || a[1] - b[1]);
  const pick = [], take = (arr, k) => { for (let i = 0; i < k; i++) pick.push(arr[Math.floor((i * arr.length) / k)][0]); };
  const kOut = Math.min(outer.length, Math.ceil(n * 0.6));
  take(outer, kOut); take(inner, Math.min(inner.length, n - kOut));
  return [...new Set(pick)];
}
/** Fit the model to the measured sites, correct every field, report the residual. */
export function correct(cs, ov, { n, model, precNm, seed = 11 }) {
  const terms = TERMS[model];
  const sites = sampleFields(cs, n);
  let s = seed;
  const g = () => { s = (s * 48271) % 2147483647; const u = s / 2147483647; s = (s * 48271) % 2147483647; return Math.sqrt(-2 * Math.log(u + 1e-12)) * Math.cos(2 * Math.PI * s / 2147483647); };
  const meas = sites.map((i) => [ov[i][0] + (precNm / 3) * g(), ov[i][1] + (precNm / 3) * g()]);
  const fit = (k) => {
    if (sites.length < terms.length) return null;
    const A = terms.map(() => terms.map(() => 0)), b = terms.map(() => 0);
    sites.forEach((i, m) => {
      const x = cs[i][0] / R_WAFER, y = cs[i][1] / R_WAFER, f = terms.map((t) => t(x, y));
      for (let p = 0; p < f.length; p++) { b[p] += f[p] * meas[m][k]; for (let q = 0; q < f.length; q++) A[p][q] += f[p] * f[q]; }
    });
    return solve(A, b);
  };
  const cx = fit(0), cy = fit(1);
  if (!cx || !cy) return { sites, ok: false, resid: ov, m3s: Infinity };
  const resid = cs.map(([X, Y], i) => {
    const x = X / R_WAFER, y = Y / R_WAFER, f = terms.map((t) => t(x, y));
    return [ov[i][0] - f.reduce((a, v, p) => a + v * cx[p], 0), ov[i][1] - f.reduce((a, v, p) => a + v * cy[p], 0)];
  });
  return { sites, ok: true, resid, m3s: m3s(resid) };
}
/** |mean| + 3σ per axis, the usual overlay figure; report the worse axis. */
export function m3s(v) {
  const ax = (k) => { const a = v.map((p) => p[k]); const m = a.reduce((x, y) => x + y, 0) / a.length; const sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); return Math.abs(m) + 3 * sd; };
  return Math.max(ax(0), ax(1));
}
export const T_SITE = 0.35, T_WAFER = 22;    // s per target incl. move-acquire-measure, wafer overhead [assumed]
export const wph = (n, targetsPerField = 4) => 3600 / (T_WAFER + n * targetsPerField * T_SITE);
