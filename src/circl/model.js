// All-surface cluster (CIRCL) models.
//
// What KLA states: CIRCL9 has four modules — front-side defect inspection; wafer edge defect
// inspection, profile, metrology and review; backside defect inspection and review; optical
// review and classification of front-side defects — collecting data in parallel at high
// throughput. DirectedSampling™ uses the result of one measurement to trigger others in the
// cluster. Every number below is [assumed]; the physics is textbook.

// ---------- Edge: a chip at the bevel is a crack; will it run? ----------
export const K_IC_SI = 0.9;      // fracture toughness of silicon, MPa·√m (≈0.8–1.0 in the literature)
export const EDGE_RES_UM = 8;    // smallest chip the edge cameras resolve [assumed]

/** Stress intensity at an edge crack of depth a (µm) under stress σ (MPa): K = 1.12 σ √(πa). */
export function edge({ chipUm, stressMPa }) {
  const K = 1.12 * stressMPa * Math.sqrt(Math.PI * chipUm * 1e-6);
  const aCrit = (K_IC_SI / (1.12 * stressMPa)) ** 2 / Math.PI * 1e6;   // µm
  return { K, ratio: K / K_IC_SI, breaks: K >= K_IC_SI, aCrit, seen: chipUm >= EDGE_RES_UM };
}

// ---------- Backside: a particle under the wafer tents it up on the chuck ----------
export const WAFER = { E: 130e9, t: 775e-6, nu: 0.28 };   // Si (100), 300 mm wafer thickness
export const BACK_RES_UM = 0.5;   // smallest backside particle detected [assumed]
export const DIE_MM2 = 100;       // [assumed]
const D = (WAFER.E * WAFER.t ** 3) / (12 * (1 - WAFER.nu ** 2));   // flexural rigidity, N·m

/**
 * Thin plate propped at one point (height h) and pulled flat by vacuum q beyond radius a:
 * h = q a⁴ / (64 D); shape w = h (1 − x⁴ + 4x² ln x), x = r/a (flat, level and moment-free at a).
 * Area out of focus where w > DOF.
 */
export function backside({ hUm, vacKPa, dofNm }) {
  const h = hUm * 1e-6, q = vacKPa * 1e3;
  const a = (64 * D * h / q) ** 0.25;                // m
  const ratio = dofNm * 1e-9 / h;
  let lo = 0, hi = 1;                                // the tent only falls with r: bisect for w = DOF
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (tent(m, 1, 1) > ratio) lo = m; else hi = m; }
  const rBad = ratio < 1 ? a * lo : 0;
  const areaMm2 = Math.PI * (rBad * 1e3) ** 2;
  return { aMm: a * 1e3, rBadMm: rBad * 1e3, areaMm2, diesHit: areaMm2 > 0 ? Math.max(1, Math.ceil(areaMm2 / DIE_MM2 + 2 * Math.sqrt(areaMm2 / DIE_MM2))) : 0, seen: hUm >= BACK_RES_UM, D };
}
export function tent(r, a, h) {
  const x = r / a;
  return x >= 1 ? 0 : x <= 0 ? h : h * (1 - x ** 4 + 4 * x * x * Math.log(x));
}

// ---------- Cluster flow: parallel modules and DirectedSampling ----------
export const T = { front: 70, edge: 55, back: 60, review: 90, move: 8 };   // seconds per wafer [assumed]

/** Simulate n wafers. Every wafer visits front, edge, back; review only when triggered. */
export function flow({ n = 25, directed, trigger, defectRate = 0.18, parallel = true }) {
  let s = 3;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const free = { front: 0, edge: 0, back: 0, review: 0 };
  let robot = 0;
  const jobs = [];
  let reviewed = 0, flagged = 0, missedFlag = 0;
  for (let i = 0; i < n; i++) {
    const defects = Math.floor(-Math.log(rnd() + 1e-9) * (rnd() < defectRate ? 18 : 2));   // most wafers clean-ish
    const bad = defects >= 10;
    if (bad) flagged++;
    const needReview = directed ? defects >= trigger : true;
    if (bad && !needReview) missedFlag++;
    const route = ['front', 'edge', 'back'].concat(needReview ? ['review'] : []);
    let tw = parallel ? robot : Math.max(robot, ...jobs.map((j) => j.end));
    const steps = [];
    for (const m of route) {
      const start = Math.max(tw + T.move, free[m]);
      const end = start + T[m];
      free[m] = end;
      steps.push({ m, start, end });
      tw = end;
    }
    robot = steps[0].start;   // the robot can feed the next wafer once this one has entered
    if (needReview) reviewed++;
    jobs.push({ i, steps, end: tw, defects });
  }
  const makespan = Math.max(...jobs.map((j) => j.end));
  const busy = Object.fromEntries(Object.keys(free).map((m) => [m, jobs.reduce((a, j) => a + j.steps.filter((st) => st.m === m).reduce((b, st) => b + st.end - st.start, 0), 0) / makespan]));
  const bottleneck = Object.entries(busy).sort((x, y) => y[1] - x[1])[0][0];
  return { jobs, makespan, wph: (n / makespan) * 3600, reviewed, flagged, missedFlag, busy, bottleneck };
}
