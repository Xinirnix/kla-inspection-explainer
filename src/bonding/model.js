// Live models for the wafer-to-wafer bonding page.
// Stated by KLA: PWG5 with XT option measures full-wafer dense shape, flatness and dual-sided
// nanotopography of extra-thick wafers in W2W bonding: pre-bond incoming shape, post-bond shape
// engineering, post-bond large void detection, bonding chuck hotspot detection and tool
// monitoring. irArcher 007 measures W2W bonding overlay with short-wavelength IR through the
// substrate on pre-grind bonded wafers, with a fast focus system and handling of high-bow wafers.
// Everything numeric below is [assumed] unless noted.

export const R_MM = 150;
export const T_SI_UM = 775;              // standard 300 mm wafer thickness
const E_PRIME = 130e9 / (1 - 0.28 ** 2); // plate modulus of Si, Pa (E 130 GPa, ν 0.28)
const M_BIAX = 180e9;                     // biaxial modulus of (100) Si, Pa

// ---------------- 0. pads must meet pads ----------------
/** Overlap fraction of two square pads (side s) offset by (dx, dy). */
export function padOverlap(sUm, dxNm, dyNm) {
  const ox = Math.max(0, sUm * 1000 - Math.abs(dxNm)), oy = Math.max(0, sUm * 1000 - Math.abs(dyNm));
  return (ox * oy) / (sUm * 1000) ** 2;
}
/** Misalignment vector (nm) at wafer position (x, y) mm from shift, rotation and run-out. */
export function misalign(x, y, { shiftNm, rotUrad, magPpm }) {
  return [shiftNm + magPpm * 1e-6 * x * 1e6 - rotUrad * 1e-6 * y * 1e6, magPpm * 1e-6 * y * 1e6 + rotUrad * 1e-6 * x * 1e6];
}
export function bondCheck({ pitchUm, shiftNm, rotUrad, magPpm }) {
  const pad = pitchUm / 2;                                  // pad = half the pitch [assumed]
  const c = misalign(0, 0, { shiftNm, rotUrad, magPpm });
  const e = misalign(R_MM - 3, 0, { shiftNm, rotUrad, magPpm });
  const e2 = misalign(0, R_MM - 3, { shiftNm, rotUrad, magPpm });
  const edge = Math.hypot(...e) > Math.hypot(...e2) ? e : e2;
  const ovC = padOverlap(pad, ...c), ovE = padOverlap(pad, ...edge);
  const bridge = Math.hypot(...edge) > pitchUm * 1000 - pad * 1000;   // pad reaches the neighbour
  return { pad, ovC, ovE, edgeNm: Math.hypot(...edge), bridge, budgetNm: pad * 1000 * 0.25 };
}

// ---------------- 1. wafer shape -> run-out (PWG feeds the bonder) ----------------
/** Stoney: bow (µm) of a wafer carrying a film with stress σ (MPa) and thickness tf (nm). */
export function stoneyBow(sigmaMPa, tfNm, tsUm = T_SI_UM) {
  const kappa = (6 * sigmaMPa * 1e6 * tfNm * 1e-9) / (M_BIAX * (tsUm * 1e-6) ** 2);   // 1/m
  return { kappa, bowUm: (kappa * (R_MM * 1e-3) ** 2) / 2 * 1e6 };
}
/**
 * When two bowed wafers are pressed flat into one stack, each surface is stretched or squeezed by
 * (t/2)·κ. The difference between the two bonding surfaces is a magnification error (run-out).
 */
export function runout({ bowTopUm, bowBotUm, tsUm = T_SI_UM, feedForward = false, ffEff = 0.85 }) {
  const k = (b) => (2 * b * 1e-6) / (R_MM * 1e-3) ** 2;
  // bows are each wafer's own, face up. Flipping the top wafer doesn't change which side its
  // front face is on, so equal bows stretch both bonding faces equally: no run-out.
  const dk = k(bowTopUm) - k(bowBotUm);
  const ppm = (tsUm * 1e-6 / 2) * dk * 1e6;
  const corrected = feedForward ? ppm * (1 - ffEff) : ppm;
  return { ppm, corrected, edgeNm: corrected * 1e-6 * (R_MM - 3) * 1e6 };
}

// ---------------- 2. overlay through silicon (irArcher) ----------------
const SI_ALPHA = [[900, 306], [950, 157], [1000, 64], [1050, 16.3], [1100, 3.5], [1150, 0.68], [1200, 0.022], [1250, 0.001], [1300, 4.5e-5], [1700, 1e-7]];
export function alphaSi(l, dop = 1e15) {
  let a;
  if (l <= SI_ALPHA[0][0]) a = SI_ALPHA[0][1] * Math.exp((900 - l) / 120);
  else { const k = SI_ALPHA.findIndex(([x]) => x >= l); const [l0, a0] = SI_ALPHA[k - 1], [l1, a1] = SI_ALPHA[k]; const t = (l - l0) / (l1 - l0); a = Math.exp(Math.log(a0) * (1 - t) + Math.log(a1) * t); }
  return a + 2.6e-18 * dop * (l / 1000) ** 2;
}
export const NA_IR = 0.5;
/** Precision of a target edge seen through tSi µm of silicon at λ: blur ∝ λ/NA, signal ∝ transmission. */
export function irOverlay({ lnm, tSiUm, dop, photons = 5e6 }) {
  const T = 0.48 * Math.exp(-alphaSi(lnm, dop) * tSiUm * 1e-4 * 2);   // down and back up
  const qe = lnm < 950 ? 0.05 : lnm <= 1600 ? 0.8 : 0.3;              // InGaAs camera [assumed]
  const n = photons * T * qe;
  const blurNm = (0.61 * lnm) / NA_IR;
  const prec3s = n < 1 ? Infinity : 3 * (blurNm / Math.sqrt(n)) * 0.9;     // edge-centroid noise [assumed form]
  return { T, qe, n, blurNm, prec3s };
}
export function bestIr(o) {
  let b = { lnm: 1000, prec3s: Infinity };
  for (let l = 900; l <= 1700; l += 5) { const r = irOverlay({ ...o, lnm: l }); if (r.prec3s < b.prec3s) b = { lnm: l, ...r }; }
  return b;
}

// ---------------- 3. voids ----------------
/**
 * A particle of height h trapped between bonding wafers props them apart over radius R
 * (after Tong & Gösele). Each wafer bends over half the height: R = [E' t³ / (3 W)]^(1/4) · h^(1/2),
 * with W the bond strength (energy per bonded area, twice the surface energy), for h much smaller than t.
 */
export function voidRadiusMm({ hUm, gamma, tUm = T_SI_UM }) {
  const t = tUm * 1e-6, h = hUm * 1e-6;
  return Math.pow((E_PRIME * t ** 3) / (3 * gamma), 0.25) * Math.sqrt(h) * 1e3;
}
export function voidImpact({ hUm, gamma, dieMm = 10, pwgNoiseNm = 5, pwgPixelMm = 0.2 }) {
  const r = voidRadiusMm({ hUm, gamma });
  // average number of square dies a disc of radius r touches, over all positions on the grid
  const dies = (dieMm ** 2 + 4 * dieMm * r + Math.PI * r * r) / dieMm ** 2;
  // PWG sees the void as a local thickness bump of about h over a disc of radius r
  const seen = hUm * 1000 > 3 * pwgNoiseNm && r > 2 * pwgPixelMm;
  return { r, dies, seen };
}
