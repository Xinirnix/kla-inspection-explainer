// Laser-scanning dark-field model for after-develop (resist) inspection.
//
// What KLA states (Voyager® 1035 and Puma™ 9980 on the defect inspection page): laser scanning
// patterned-wafer inspection; Voyager has industry-unique oblique illumination and new sensors
// with 30 % higher quantum efficiency, giving higher throughput and better sensitivity for
// lower-dose inspection of delicate photoresist layers (after-develop inspection, photo cell
// monitoring for EUV); DefectWise® deep learning separates defects of interest (DOI) from
// pattern nuisance; Puma targets high-throughput production monitoring with design-aware
// NanoPoint™. Everything numeric below is [assumed].
//
// Physics: a periodic pattern only sends light into discrete diffraction orders,
//   sin θm = sin θi + m λ / p   (and n λ / p across),
// so the pattern's light lands on a few spots in the collection pupil (the Fourier plane) and a
// mask there can block it, while a random defect scatters light all over the pupil.

export const LAMBDA_NM = 266;          // [assumed]; KLA does not name the laser wavelength
export const NA_COLLECT = 0.6;         // collection NA [assumed]
export const QE_OLD = 0.5, QE_NEW = 0.65;   // +30 % (KLA) on an [assumed] base
export const DOSE0 = 1;                // nominal dose (arb.) at the nominal scan speed
export const T0_S = 90;                // scan time at nominal dose [assumed]
export const OVERHEAD_S = 20;          // [assumed]
export const SHRINK_PER_DOSE = 0.22;   // nm of resist shrink per unit dose [assumed]
export const SHRINK_LIMIT = 0.5;       // tolerable resist shrink, nm [assumed]
export const SNR_MIN = 5;              // [assumed]
const K_DEFECT = 520;                  // photons from a 30 nm defect at dose 1, QE 1 [assumed]
const K_PATTERN = 9000;                // photons per collected order per pixel at dose 1 [assumed]
const FILTER_LEAK = 0.012;             // light the Fourier mask still lets through [assumed]
const K_ROUGH = 60;                    // diffuse light from edge roughness and unresolved pattern; no mask removes it [assumed]
const DARK = 9;

/** Diffraction orders of a square array (pitch p) collected inside the pupil. */
export function orders({ pitchNm, incDeg }) {
  const si = Math.sin((incDeg * Math.PI) / 180);
  const f = LAMBDA_NM / pitchNm;
  const list = [];
  const M = Math.ceil(2 / f) + 1;
  for (let m = -M; m <= M; m++) for (let n = -M; n <= M; n++) {
    const u = si + m * f, v = n * f;      // the laser comes from -x, so the mirror beam leaves towards +x
    if (u * u + v * v <= 1) list.push({ m, n, u, v, collected: u * u + v * v <= NA_COLLECT ** 2, specular: m === 0 && n === 0 });
  }
  return list;
}

export function evaluate({ pitchNm, incDeg, dose, sizeNm, filter, newSensor }) {
  const ord = orders({ pitchNm, incDeg });
  const coll = ord.filter((o) => o.collected && !o.specular);
  const specIn = ord.some((o) => o.specular && o.collected);
  const qe = newSensor ? QE_NEW : QE_OLD;
  // pattern background: each collected order brings light; a mask blocks most of it
  const nOrd = coll.length + (specIn ? 6 : 0);           // specular light in the pupil = bright field, much stronger
  // the mask covers a small disc around each order: it also removes that share of the defect's light
  const blockedShare = filter ? Math.min(0.6, nOrd * 0.025) : 0;
  const B = dose * qe * (K_PATTERN * nOrd * (filter ? FILTER_LEAK : 1) + K_ROUGH);
  const S = dose * qe * K_DEFECT * (sizeNm / 30) ** 6 * (LAMBDA_NM / 266) ** -4 * (1 - blockedShare);
  const snr = S / Math.sqrt(S + B + DARK);
  const shrink = dose * SHRINK_PER_DOSE;
  const T = T0_S * (dose / DOSE0);                       // fixed laser power: more dose = slower scan
  return {
    ord, coll, specIn, S, B, snr, caught: snr >= SNR_MIN, shrink, damage: shrink > SHRINK_LIMIT,
    T, wph: 3600 / (T + OVERHEAD_S), qe, blockedShare,
  };
}

/** Smallest defect caught at this setting. */
export function minSize(p) {
  let lo = 5, hi = 200;
  if (!evaluate({ ...p, sizeNm: hi }).caught) return Infinity;
  for (let i = 0; i < 30; i++) { const m = Math.sqrt(lo * hi); if (evaluate({ ...p, sizeNm: m }).caught) hi = m; else lo = m; }
  return hi;
}

// DefectWise-style binning: candidates are DOI or pattern nuisance; deep learning separates them
// better than a single-feature rule [assumed d' values].
export function binning({ cut, deep }) {
  const dprime = deep ? 4.6 : 2.2;
  return { dprime, nuisanceKept: 1 - phi(cut), doiLost: phi(cut - dprime) };
}
export function phi(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
export const pdf = (x, m) => Math.exp(-((x - m) ** 2) / 2) / Math.sqrt(2 * Math.PI);

/** Lowest dose that still catches a defect of this size (Infinity if none up to 4). */
export function doseNeeded(p) {
  if (!evaluate({ ...p, dose: 4 }).caught) return Infinity;
  let lo = 0.01, hi = 4;
  for (let i = 0; i < 30; i++) { const m = Math.sqrt(lo * hi); if (evaluate({ ...p, dose: m }).caught) hi = m; else lo = m; }
  return hi;
}
