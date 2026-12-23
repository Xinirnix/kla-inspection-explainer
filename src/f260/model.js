// Live models for the ICOS F260 die sorting page.
// Stated by KLA: diced wafer-level packages and bare die; all six sides; short-wave IR sidewall
// inspection for hairline (sub-micron) sidewall cracks, because silicon is transparent to SWIR
// while NIR is largely absorbed; optional laser-groove-crack (LGC) module; visible cameras for top
// and bottom; up to 40,000 units per hour; die 0.5 x 0.5 to 10 x 10 mm (12 x 12 optional);
// wafer-to-tape and tape-to-tape workflows; near-zero overkill and underkill.
// Everything else here is [assumed] and marked so.

export const UPH_MAX = 40000;              // KLA
export const DIE_MIN = 0.5, DIE_MAX = 12;  // mm, KLA (12 optional)

// ---------------- 1. throughput ----------------
const T_PICK = 3600 / UPH_MAX;     // 0.09 s pick-inspect-place cycle when nothing else limits [assumed: pick-limited]
const FOV_MM = 3.2;                // camera field of view [assumed]
const T_TILE = 0.022;              // s per image tile incl. settle [assumed]
const T_LGC = 0.035;               // s extra for the LGC module [assumed]
export const FLOWS = {
  w2t: { label: 'Wafer → tape', place: 0.0 },
  t2t: { label: 'Tape → tape', place: 0.004 },     // [assumed] extra index time of the input tape
  w2tray: { label: 'Wafer → tray', place: 0.012 }, // [assumed] longer place move into a tray pocket
};

/** Stations work in parallel on different dies, so the slowest one sets the pace. */
export function throughput({ dieMm, flow = 'w2t', lgc = true }) {
  const n = Math.ceil(dieMm / FOV_MM);
  const st = {
    'pick + place': T_PICK + FLOWS[flow].place,
    'top camera': n * n * T_TILE * 0.5 + 0.02,       // [assumed] two-thirds overlap of exposure and move
    'bottom camera': n * n * T_TILE * 0.5 + 0.02,
    'SWIR sidewalls': n * T_TILE * 1.2 + 0.03,       // four walls, cameras in parallel, n tiles along each wall
    'laser groove': lgc ? n * T_TILE + T_LGC : 0,
  };
  let lim = 'pick + place';
  for (const [k, v] of Object.entries(st)) if (v > st[lim]) lim = k;
  const cycle = st[lim];
  return { st, lim, cycle, uph: Math.min(UPH_MAX, 3600 / cycle) };
}

// ---------------- 2. light through silicon ----------------
// Intrinsic absorption coefficient of crystalline Si at 300 K, cm^-1 (Green 2008 tabulation, rounded).
const SI_ALPHA = [
  [600, 4140], [700, 1900], [800, 850], [850, 535], [900, 306], [950, 157], [1000, 64], [1050, 16.3],
  [1100, 3.5], [1150, 0.68], [1200, 0.022], [1250, 0.001], [1300, 4.5e-5], [1700, 1e-7],
];
export function alphaSi(lnm, dopingCm3 = 1e15) {
  let a;
  if (lnm <= SI_ALPHA[0][0]) a = SI_ALPHA[0][1];
  else {
    const k = SI_ALPHA.findIndex(([l]) => l >= lnm);
    const [l0, a0] = SI_ALPHA[k - 1], [l1, a1] = SI_ALPHA[k];
    const t = (lnm - l0) / (l1 - l0);
    a = Math.exp(Math.log(a0) * (1 - t) + Math.log(a1) * t);
  }
  // free-carrier absorption grows with doping and λ²  (α_fc ≈ 2.6e-18 · N · λ[µm]², p-type fit by Green)
  return a + 2.6e-18 * dopingCm3 * (lnm / 1000) ** 2;
}
export const SENSORS = {
  si: { label: 'Silicon camera', qe: (l) => (l < 400 ? 0 : l < 700 ? 0.7 : Math.max(0, 0.7 * (1 - (l - 700) / 420))) },   // [assumed] typical curve
  ingaas: { label: 'InGaAs (SWIR)', qe: (l) => (l < 900 ? 0.05 : l < 950 ? 0.05 + 0.75 * (l - 900) / 50 : l <= 1600 ? 0.8 : Math.max(0, 0.8 * (1 - (l - 1600) / 100))) },
};
const R_SI = ((3.5 - 1) / (3.5 + 1)) ** 2;      // 0.31 reflection per face, n = 3.5
const N0 = 2e4;            // photons per pixel reaching the die [assumed]
const CRACK_C = 0.25;      // contrast of a sub-micron crack seen through the die [assumed]
export const SNR_MIN = 5;  // [assumed]

export function seeThrough({ lnm, pathUm, doping, sensor }) {
  const a = alphaSi(lnm, doping);
  const T = (1 - R_SI) ** 2 * Math.exp(-a * pathUm * 1e-4);
  const qe = SENSORS[sensor].qe(lnm);
  const signal = N0 * T * qe;
  const snr = CRACK_C * Math.sqrt(signal);
  return { a, T, qe, signal, snr, depthUm: 1e4 / a, seen: snr >= SNR_MIN };
}

// ---------------- 3. six sides: which module finds which defect ----------------
// Defect mix and per-module catch probabilities are [assumed]; the "who sees what" logic follows KLA.
export const DEFECTS = [
  { key: 'chipTop', label: 'Edge chipping, top', share: 0.26, p: { top: 0.98, bot: 0.1, swir: 0.55, lgc: 0.3 } },
  { key: 'chipBot', label: 'Edge chipping, bottom', share: 0.16, p: { top: 0.1, bot: 0.97, swir: 0.55, lgc: 0.1 } },
  { key: 'side', label: 'Hairline sidewall crack', share: 0.22, p: { top: 0.12, bot: 0.12, swir: 0.97, lgc: 0.3 }, ir: true },
  { key: 'lgc', label: 'Laser groove crack', share: 0.14, p: { top: 0.05, bot: 0, swir: 0.35, lgc: 0.96 }, ir: true },
  { key: 'bump', label: 'Bump / pad damage', share: 0.12, p: { top: 0.95, bot: 0, swir: 0, lgc: 0 } },
  { key: 'scratch', label: 'Backside scratch', share: 0.1, p: { top: 0, bot: 0.95, swir: 0.05, lgc: 0 } },
];
export function coverage(mods, irOk = true) {
  const rows = DEFECTS.map((d) => {
    let miss = 1;
    for (const m of ['top', 'bot', 'swir', 'lgc']) {
      if (!mods[m]) continue;
      const p = (m === 'swir' || m === 'lgc') && !irOk ? d.p[m] * 0.15 : d.p[m];
      miss *= 1 - p;
    }
    return { ...d, caught: 1 - miss };
  });
  const caught = rows.reduce((s, r) => s + r.share * r.caught, 0);
  return { rows, caught, escape: 1 - caught };
}

// ---------------- 4. overkill vs underkill ----------------
export const pdf = (x, m = 0) => Math.exp(-0.5 * (x - m) ** 2) / Math.sqrt(2 * Math.PI);
export function cdf(x) {   // Abramowitz-Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
/** Good dies have a "crack score" from edge texture and saw marks; cracked dies score d′ higher. */
export function sortCost({ cut, dprime, defectPpm, dieUsd, escapeUsd, escapeShare = 1 }) {
  const N = 1e6, bad = N * defectPpm / 1e6, good = N - bad;
  const overkill = good * (1 - cdf(cut));            // good dies scored above the cut → thrown away
  const underkill = bad * cdf(cut - dprime) * escapeShare + bad * (1 - escapeShare);
  return { overkill, underkill, cost: overkill * dieUsd + underkill * escapeUsd, good, bad };
}
export function bestCut(o) {
  let best = { cut: 0, cost: Infinity };
  for (let c = -1; c <= 9; c += 0.02) { const r = sortCost({ ...o, cut: c }); if (r.cost < best.cost) best = { cut: c, cost: r.cost }; }
  return best;
}
