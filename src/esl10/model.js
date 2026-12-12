// E-beam patterned-wafer inspection (eSL10) and e-beam review (eDRX) model.
//
// What KLA states: eSL10 — industry's highest landing energy and high resolution to capture small
// physical and high-aspect-ratio defects; high beam current density at a small spot size; widest
// range of operating conditions; Yellowstone scanning mode for high speed without losing
// resolution; Simul-6 gives surface, topographic, material-contrast and deep-trench information in
// a single scan; SMARTs deep learning separates DOI from pattern and process noise. eDRX1 — e-beam
// review with in-lens detector, Simul-6 DOI pareto in one test, DualSENS link to 39xx/29xx.
// Every number below is [assumed].

export const E_CHARGE = 1.602e-19;
export const SNR_MIN = 5;
export const WAFER_MM2 = Math.PI * 150 * 150;

/** Electron wavelength (nm), relativistically corrected. E in keV. */
export const lambdaE = (E) => 1.226 / Math.sqrt(E * 1000 * (1 + 0.978e-6 * E * 1000));

/** Kanaya–Okayama electron range (nm) in SiO2-like stack. */
export const rangeNm = (E) => (27.6 * 20 * E ** 1.67) / (10 ** 0.89 * 2.2);

/** Probe size (nm): source/aberration floor, chromatic blur (worse at low E), current blur (∝ √(I/E)). */
export function spotNm(E, InA) {
  const dAb = 1.2, dC = 8 / E, dI = 6 * Math.sqrt(InA / E);
  return Math.sqrt(dAb ** 2 + dC ** 2 + dI ** 2);
}

export const CHANNELS = [
  { key: 'surface', label: 'Surface (SE)', y: 1.0 },
  { key: 'topo', label: 'Topography', y: 0.4 },
  { key: 'material', label: 'Material (BSE)', y: 0.2 },
  { key: 'deep', label: 'Deep trench', y: 0.08 },
];

export const DEFECTS = {
  particle: { label: 'Particle on top' },
  bottom: { label: 'Residue at hole bottom' },
  film: { label: 'Thin material residue' },
};

/**
 * p: { E keV, I nA, pix nm, rateMHz, defect, size nm, depth nm, yellowstone, simul }
 */
export function evaluate(p) {
  const R = rangeNm(p.E);
  const d = spotNm(p.E, p.I);
  const blurEff = Math.sqrt(d * d + p.pix * p.pix);
  const fs = 1 / (1 + R / 1500);                         // deep interaction volume washes out surface detail
  const sizeGain = Math.min(1, (p.size / blurEff) ** 2);
  const AR = p.depth / 60;                                // 60 nm hole [assumed]
  const reach = 1 - Math.exp(-R / (0.7 * p.depth));       // can BSE from the bottom get back out?
  const seEscape = Math.exp(-AR / 1.2);
  const C = {
    particle: { surface: 0.35 * sizeGain * fs, topo: 0.45 * sizeGain * fs, material: 0.05 * sizeGain, deep: 0.02 },
    bottom: { surface: 0.3 * seEscape * Math.min(1, p.size / 20), topo: 0.02, material: 0.1 * reach, deep: 0.6 * reach * Math.min(1, p.size / 20) },
    film: { surface: 0.04 * sizeGain, topo: 0.02 * sizeGain, material: 0.3 * sizeGain * Math.min(1, R / 60), deep: 0.05 * sizeGain },
  }[p.defect];
  const N = (p.I * 1e-9) / (p.rateMHz * 1e6) / E_CHARGE;  // electrons per pixel
  const defPix = Math.max(1, (p.size / p.pix) ** 2);
  const ch = CHANNELS.map((c) => {
    const contrast = C[c.key];
    const snr = contrast * Math.sqrt(N * c.y) * Math.sqrt(defPix);
    return { ...c, contrast, snr };
  });
  const best = ch.reduce((a, b) => (b.snr > a.snr ? b : a));
  const scans = p.simul ? 1 : CHANNELS.length;            // without simultaneous channels: one scan per signal type
  const eff = p.yellowstone ? 0.9 : 0.45;                 // continuous scanning vs move-acquire-settle
  const mm2PerH = ((p.pix * 1e-6) ** 2) * p.rateMHz * 1e6 * eff * 3600 / scans;
  return {
    R, d, blurEff, N, ch, best, caught: best.snr >= SNR_MIN, lambda: lambdaE(p.E), mm2PerH,
    waferHours: WAFER_MM2 / mm2PerH, scans, eff,
  };
}

// ---- eDRX review: sample the optical inspector's candidates and build a pareto ----
export const CLASSES = [
  { key: 'nuis', label: 'Nuis.', f: 0.38, color: '#8b94a3' },
  { key: 'part', label: 'Particle', f: 0.24, color: '#ffb35c' },
  { key: 'bridge', label: 'Bridge', f: 0.16, color: '#ff6b8a' },
  { key: 'open', label: 'Open', f: 0.12, color: '#5fd3ff' },
  { key: 'resid', label: 'Resid.', f: 0.10, color: '#b58cff' },
];
export const REVIEW_PER_H = 2400;                         // [assumed]

/** Expected pareto after reviewing n candidates with a classifier of given accuracy. */
export function pareto({ n, smart }) {
  const acc = smart ? 0.94 : 0.78;                         // [assumed]
  const k = CLASSES.length;
  const out = CLASSES.map((c) => {
    // misclassified share is spread evenly over the other classes
    const seen = c.f * acc + (1 - c.f) * (1 - acc) / (k - 1);
    return { ...c, seen, err: 1.96 * Math.sqrt(seen * (1 - seen) / n) };
  });
  return { classes: out, acc, hours: n / REVIEW_PER_H };
}
