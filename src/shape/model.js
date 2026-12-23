// Live models for the CD and shape metrology page.
// Stated by KLA: SpectraShape 12k characterises CD and 3D shape of nanosheets, finFETs, DRAM and
// vertically stacked NAND (CD, gate recess, sidewall angle, resist and hardmask height, pitch
// walking, on-device overlay) using optical technologies and patented algorithms, at high
// throughput. Axion T2000 is X-ray dimensional metrology: non-destructive 3D shape of high-aspect-
// ratio structures in 3D NAND and DRAM (bending, bowing, CD profile, etch depth, ellipticity, tilt),
// inline, as a replacement for long-lead-time destructive FIB-SEM, TEM and cross-section SEM.
// Everything numeric below is [assumed] unless noted.

// ---------------- 0. one channel hole ----------------
export const PITCH_NM = 150;          // hole-to-hole pitch [assumed]

/** Radius (nm) and centre offset (nm) at depth z (nm) of a hole with bow, taper and tilt. */
export function holeAt(z, h) {
  const t = z / h.depth;                                   // 0 top .. 1 bottom
  const taper = h.topCD / 2 - (h.topCD - h.botCD) / 2 * t;
  const bow = h.bow / 2 * Math.sin(Math.PI * Math.min(1, t / Math.max(0.05, h.bowAt * 2)) ) * (t < h.bowAt * 2 ? 1 : 0);
  const r = Math.max(2, taper + bow);
  const x = Math.tan((h.tilt * Math.PI) / 180) * z;        // tilted axis
  return { r, x };
}
export function profile(h, n = 60) {
  return Array.from({ length: n + 1 }, (_, i) => { const z = (i / n) * h.depth; return { z, ...holeAt(z, h) }; });
}
export function holeStats(h) {
  const p = profile(h);
  const maxR = Math.max(...p.map((s) => s.r));
  const wall = PITCH_NM - 2 * maxR;                         // thinnest wall between neighbours
  const bot = p[p.length - 1];
  return { ar: h.depth / h.topCD, maxCD: 2 * maxR, wall, landing: bot.x, botCD: 2 * bot.r };
}

// ---------------- 1. optical CD: spectrum of a hole array, fitted by a model ----------------
const nSi = (l) => 3.6 + 0.9 * (420 / l) ** 2;               // rough dispersion of Si [assumed]
const N_OX = 1.47;                                          // oxide/nitride stack, averaged [assumed]
/** Reflectance spectrum of a layer of thickness hNm with holes of diameter cdNm (effective medium). */
export function spectrum(cdNm, hNm, ls) {
  const f = Math.min(0.9, (Math.PI * (cdNm / 2) ** 2) / PITCH_NM ** 2);   // hole area fraction
  const ne = Math.sqrt((1 - f) * N_OX ** 2 + f * 1.0);
  return ls.map((l) => {
    const n2 = nSi(l);
    const r01 = (1 - ne) / (1 + ne), r12 = (ne - n2) / (ne + n2);
    const d = (4 * Math.PI * ne * hNm) / l;
    const re = r01 + r12 * Math.cos(d), im = -r12 * Math.sin(d);
    const de = 1 + r01 * r12 * Math.cos(d), di = -r01 * r12 * Math.sin(d);
    return (re * re + im * im) / (de * de + di * di);
  });
}
export const LAMBDAS = Array.from({ length: 131 }, (_, i) => 250 + i * 5);   // 250–900 nm [assumed range]
function noiseVec(n, sigma, seed) {
  let s = seed; const out = [];
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; const u = s / 2147483647; s = (s * 16807) % 2147483647; out.push(sigma * Math.sqrt(-2 * Math.log(u + 1e-12)) * Math.cos(2 * Math.PI * s / 2147483647)); }
  return out;
}
/** The "measured" spectrum is the true one plus noise; the fit searches CD and height. */
export function ocdFit({ cdTrue, hTrue, cdModel, hModel, noise = 0.002, seed = 9 }) {
  const meas = spectrum(cdTrue, hTrue, LAMBDAS).map((v, i, a) => v + noiseVec(a.length, noise, seed)[i]);
  const chi = (cd, hh) => { const m = spectrum(cd, hh, LAMBDAS); return m.reduce((s, v, i) => s + ((v - meas[i]) / noise) ** 2, 0) / m.length; };
  // regression: coarse grid then refine
  let best = { cd: cdTrue, h: hTrue, chi: Infinity };
  for (let cd = 40; cd <= 140; cd += 2) for (let hh = hTrue - 60; hh <= hTrue + 60; hh += 4) { const c = chi(cd, hh); if (c < best.chi) best = { cd, h: hh, chi: c }; }
  for (let k = 0; k < 2; k++) {
    const sc = k ? 0.1 : 0.5, sh = k ? 0.2 : 1;
    const b0 = { ...best };
    for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { const cd = b0.cd + i * sc, hh = b0.h + j * sh; const c = chi(cd, hh); if (c < best.chi) best = { cd, h: hh, chi: c }; }
  }
  return { meas, model: spectrum(cdModel, hModel, LAMBDAS), chiModel: chi(cdModel, hModel), best, chi };
}

// ---------------- 2. X-ray CD: scattering from the hole array through the wafer ----------------
function j1(x) {   // Bessel J1, Numerical Recipes rational approximation
  const ax = Math.abs(x);
  if (ax < 8) {
    const y = x * x;
    const a = x * (72362614232.0 + y * (-7895059235.0 + y * (242396853.1 + y * (-2972611.439 + y * (15704.48260 + y * (-30.16036606))))));
    const b = 144725228442.0 + y * (2300535178.0 + y * (18583304.74 + y * (99447.43394 + y * (376.9991397 + y))));
    return a / b;
  }
  const z = 8 / ax, y = z * z, xx = ax - 2.356194491;
  const a = 1 + y * (0.183105e-2 + y * (-0.3516396496e-4 + y * (0.2457520174e-5 + y * (-0.240337019e-6))));
  const b = 0.04687499995 + y * (-0.2002690873e-3 + y * (0.8449199096e-5 + y * (-0.88228987e-6 + y * 0.105787412e-6)));
  const ans = Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a - z * Math.sin(xx) * b);
  return x < 0 ? -ans : ans;
}
export const ORDERS = 7;            // diffraction orders ±1..±7 along qx
/**
 * Scattered intensity I(n, qz) in the Born approximation: the hole is a stack of thin discs;
 * each disc scatters with the form factor of a circle and a phase from its depth and lateral shift.
 * qz is reached by tilting the wafer (the rotation series).
 */
export function saxs(h, { nq = 90, qzMax = 0.006 } = {}) {
  const p = profile(h, 80), dz = h.depth / 80;
  const img = [];
  for (let n = -ORDERS; n <= ORDERS; n++) {
    const qx = (2 * Math.PI * n) / PITCH_NM;
    const row = [];
    for (let k = 0; k < nq; k++) {
      const qz = -qzMax + (2 * qzMax * k) / (nq - 1);
      let re = 0, im = 0;
      for (const s of p) {
        const a = qx === 0 ? Math.PI * s.r * s.r : (2 * Math.PI * s.r * j1(qx * s.r)) / qx;
        const ph = qz * s.z + qx * s.x;
        re += a * Math.cos(ph) * dz; im += a * Math.sin(ph) * dz;
      }
      row.push(n === 0 ? 0 : re * re + im * im);     // the direct beam is blocked
    }
    img.push(row);
  }
  return img;
}
/**
 * Hole tilt (degrees) read back from the pattern. A tilted axis moves order n along qz by -qx·tan(tilt),
 * so +n and -n slide in opposite directions. (Their summed intensities stay equal, so that is no signal.)
 */
export function tiltFromSaxs(img, { n = 1, qzMax = 0.006 } = {}) {
  const nq = img[0].length, dq = (2 * qzMax) / (nq - 1);
  const centre = (row) => {
    let m = 0;
    row.forEach((v, k) => { if (v > row[m]) m = k; });
    m = Math.max(1, Math.min(nq - 2, m));                  // parabola through the peak and its neighbours
    const [a, b, c] = [row[m - 1], row[m], row[m + 1]], den = a - 2 * b + c;
    return -qzMax + dq * (m + (den ? (0.5 * (a - c)) / den : 0));
  };
  const qx = (2 * Math.PI * n) / PITCH_NM;
  return (Math.atan(-(centre(img[ORDERS + n]) - centre(img[ORDERS - n])) / (2 * qx)) * 180) / Math.PI;
}
/** Shape precision from photon counts: σ ∝ 1/√(flux·time) [assumed scale]. */
export function xrayPrecision(seconds) {
  const counts = 2e5 * seconds;
  return { counts, bowNm: 18 / Math.sqrt(counts / 1000), tiltDeg: 0.6 / Math.sqrt(counts / 1000) };
}

// ---------------- 3. which tool where ----------------
const DELTA_UM = 1.5;      // depth over which the optical signal loses sensitivity to the hole shape [assumed]
export function compare({ depthUm, sitesPerWafer }) {
  const optSens = Math.exp(-depthUm / DELTA_UM);
  const opt = { botNm: 0.3 / Math.max(1e-3, optSens), sPerSite: 1.2, overhead: 25 };     // [assumed]
  const xr = { botNm: 0.6, sPerSite: 40, overhead: 40 };                                // [assumed]
  const wph = (t) => 3600 / (t.overhead + sitesPerWafer * t.sPerSite);
  return { optSens, opt: { ...opt, wph: wph(opt) }, xr: { ...xr, wph: wph(xr) }, xsem: { days: 3, destructive: true } };
}
