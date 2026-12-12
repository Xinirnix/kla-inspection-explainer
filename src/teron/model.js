// Live models for the reticle inspection page.
// Stated by KLA: a reticle defect can print on every chip on a wafer, so one defect can cause
// catastrophic yield loss. Teron 6xx (mask shop): critical pattern and particle defects on EUV and
// optical reticles, die-to-database and die-to-die modes, curvilinear and complex OPC, deep-learning
// defect capture. Teron SL6xx (IC fab): incoming quality and periodic re-qualification of EUV and
// optical reticles, single-die and multi-die algorithms, focus tracking, high throughput.
// Agera: print check on wafers for EUV reticle repeaters. Everything numeric is [assumed] unless noted.

export const REDUCTION = 4;                 // scanner demagnification, mask to wafer (standard 4x)
export const FIELD = { w: 26, h: 33 };      // mm on the wafer (standard full field)
export const MASK_AREA_MM2 = 104 * 132;     // patterned area on the 6-inch reticle, 4x the field

// ---------------- 0. one defect, every field ----------------
/** Does a mask defect of size dMaskNm print, and what does it cost? */
export function repeater({ dMaskNm, cdWaferNm = 20, diesPerField, fields = 86, wafersPerDay = 300, dieUsd = 80, meef = 2.5 }) {
  const dWafer = (dMaskNm / REDUCTION) * meef;      // small features print with mask error enhancement [assumed MEEF]
  const prints = dWafer > 0.3 * cdWaferNm;           // printing threshold [assumed]
  const killDies = prints ? fields : 0;             // one die per field carries the defect
  const lossDay = killDies * wafersPerDay;
  return { dWafer, prints, killDies, lossDay, usdDay: lossDay * dieUsd, frac: prints ? 1 / diesPerField : 0 };
}

// ---------------- 1. what to compare against ----------------
export function qTail(z) {   // P(N(0,1) > z)
  const t = 1 / (1 + 0.3275911 * z / Math.SQRT2);
  const e = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
  return z >= 0 ? 0.5 * e : 1 - 0.5 * e;
}
const SIG_SENSOR = 0.05;       // per-image sensor noise (signal units) [assumed]
const T_CUT = 6.2 * SIG_SENSOR * Math.SQRT2;   // detection threshold, set for clean die-to-die [assumed]
const EDGE_PX = 5e9;           // pattern-edge pixels on a mask, where rendering error lives [assumed]
const ALL_PX = 1e12;
/**
 * Die-to-die compares two identical dies on the same mask: noise is sensor noise from two images.
 * Die-to-database compares with an image rendered from the design: at pattern edges the rendering
 * model adds error, more for curvilinear OPC; a learned (deep-learning) model halves it [assumed].
 * A single-die mask has no second die, so only die-to-database is possible.
 */
export function compareMode({ mode, singleDie, curvy, dl, dMaskNm, pixelNm }) {
  if (mode === 'dd' && singleDie) return { ok: false };
  const sig = Math.min(1, (dMaskNm / pixelNm) ** 2);
  const sS = SIG_SENSOR * Math.SQRT2;
  const render = mode === 'ddb' ? (curvy ? 0.09 : 0.06) * (dl ? 0.5 : 1) : 0;
  const sE = Math.hypot(sS, render);
  const nuis = ALL_PX * qTail(T_CUT / sS) + EDGE_PX * qTail(T_CUT / sE);
  return { ok: true, sig, snr: sig / sE, nuis, caught: sig > T_CUT, cut: T_CUT, sE };
}

// ---------------- 2. pixel vs time ----------------
export const RATE_GPX = 1.0;    // giga-pixels per second through the sensor [assumed]
export function scanTime({ pixelNm, overheadMin = 15 }) {
  const px = (MASK_AREA_MM2 * 1e12) / (pixelNm * pixelNm);        // nm² / nm²
  const hours = px / (RATE_GPX * 1e9) / 3600 + overheadMin / 60;
  const minDefect = pixelNm * 0.45;                                 // smallest catchable at SNR 5 with D:D noise [assumed fit]
  return { px, hours, minDefect };
}

// ---------------- 3. requalification in the fab ----------------
/**
 * EUV reticles can pick up particles while in use. Re-inspecting every T hours bounds how many
 * wafers print a new adder before it is caught. A wafer print check samples the printed result.
 */
export function requal({ intervalH, adderPer1k, wph = 150, printCheckH = 0, inspectH = 3 }) {
  const pAdd = adderPer1k / 1000;                      // adders per wafer exposed
  const meanDelayH = intervalH / 2 + inspectH;         // average time an adder waits to be caught
  const pc = printCheckH > 0 ? printCheckH / 2 + 2 : Infinity;   // print check: wafer inspected after printing [assumed 2 h]
  const delay = Math.min(meanDelayH, pc);
  const wafersAtRisk = wph * delay;
  const addersPerWeek = pAdd * wph * 168;
  const lostPerWeek = addersPerWeek * wafersAtRisk;    // wafers carrying a printing repeater
  const downtimeFrac = inspectH / (intervalH + inspectH);
  return { delay, wafersAtRisk, addersPerWeek, lostPerWeek, downtimeFrac };
}
