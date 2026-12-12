// Wafer-level-packaging inspection (Kronos 1190XR) model.
//
// What KLA states: high resolution optics with best-in-class sensitivity for advanced wafer-level
// packaging (3D IC, high-density fan-out); inspection down to 150 nm at steps like post-dicing,
// pre-bonding, Cu pads, Cu pillars, bumps, TSVs and RDL; handles bonded, thinned, warped and diced
// substrates (eXtended Range thickness); DefectWise AI against overkill and escapes; DesignWise
// refines FlexPoint targeted inspection areas with design input to reduce nuisance.
// Every number below is [assumed]; the optics is textbook.

export const LAMBDA_UM = 0.4;          // [assumed]
export const NA = 0.9;                 // [assumed] "high resolution optics"
export const RES_UM = (0.61 * LAMBDA_UM) / NA;
export const DOF_UM = LAMBDA_UM / NA ** 2;     // full depth of focus (±λ/2NA²)
export const LINE_RATE = 400e3;        // sensor lines per second [assumed]
export const SWATH_PX = 4096;          // [assumed]
export const R_MM = 150;
export const DIE_MM = 10;              // [assumed]
export const SNR_MIN = 5;
const SNR0 = 34;                       // full-contrast defect SNR at perfect focus [assumed]

export const SUBSTRATES = {
  bonded: { label: 'Bonded', bow: 120, step: 0 },
  thinned: { label: 'Thinned', bow: 450, step: 0 },
  diced: { label: 'Diced on tape frame', bow: 60, step: 15 },
};

/** Focus tracking on a bowed wafer. */
export function focus({ bowUm, stepUm, pixUm, afHz, af }) {
  const v = LINE_RATE * pixUm * 1e-3;                    // mm/s
  const tau = 1 / (2 * Math.PI * afHz);                  // s
  const slope = (2 * bowUm) / R_MM;                      // µm per mm, at the wafer edge
  const half = DOF_UM / 2;
  let err, inFocus;
  if (!af) {
    err = bowUm / 2;                                      // best fixed focus is mid-height
    inFocus = Math.min(1, DOF_UM / Math.max(1e-6, bowUm));
  } else {
    err = slope * v * tau;                               // tracking lag on the bow
    // after a die-to-die step the servo needs time to settle back inside the DOF
    const xBad = stepUm > half ? v * tau * Math.log(stepUm / half) : 0;   // mm
    const lagOk = err <= half ? 1 : Math.max(0, 1 - (err - half) / err);
    inFocus = lagOk * Math.max(0, 1 - xBad / DIE_MM);
  }
  const kept = Math.exp(-0.69 * (Math.min(err, 50 * half) / half) ** 2);
  const wph = 3600 / ((Math.PI * R_MM * R_MM) / (SWATH_PX * pixUm * 1e-3 * v) * 1.15 + 30);
  return { v, tau, slope, err, inFocus, kept, wph };
}

/** RDL lines: is the defect a killer, and does the inspector see it? */
export function rdl({ lsUm, sizeUm, type, pixUm, kept }) {
  const blur = Math.max(pixUm, RES_UM);
  const gain = Math.min(1, (sizeUm / blur) ** 2);
  const contrast = { short: 0.55, open: 0.6, residue: 0.3 }[type];
  const snr = SNR0 * contrast * gain * kept;
  const killer = type === 'short' ? sizeUm >= lsUm : type === 'open' ? sizeUm >= lsUm * 0.8 : false;
  const partial = !killer && sizeUm >= lsUm * 0.3;       // narrows the line/space: a reliability risk
  return { snr, caught: snr >= SNR_MIN, killer, partial, blur };
}

/** Critical area for shorts per mm² of RDL (lines of width = space = s): A(x) = (x − s)/(2s) for x > s. */
export const critShare = (x, s) => Math.max(0, Math.min(1, (x - s) / (2 * s)));

/** Care areas and classification: nuisance, overkill and escapes per wafer. */
export function sort({ careFrac, designwise, deep, cut }) {
  const noise = 6000;                                    // raw noise events per wafer if everything is inspected [assumed]
  // DesignWise trims the remaining care area further, away from dummy fill and logos
  const area = careFrac * (designwise ? 0.7 : 1);
  const noisyShare = 0.35 + 0.65 * careFrac;             // dummy fill is noisier: excluding it removes more noise
  const events = noise * area * noisyShare;
  const dprime = deep ? 4.2 : 2.0;
  const nuisKept = 1 - phi(cut);
  const doiLost = phi(cut - dprime);
  const dies = 700;
  return { events, dprime, nuisance: events * nuisKept, overkillDies: Math.min(dies, events * nuisKept * 0.6), doiLost, area };
}
export function phi(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
export const pdf = (x, m) => Math.exp(-((x - m) ** 2) / 2) / Math.sqrt(2 * Math.PI);
