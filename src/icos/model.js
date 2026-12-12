// Live models behind the ICOS T3/T7 page.
//
// What KLA states (product page + T3/T7 brochure): fully automated optical inspection of
// packaged ICs with tray (T3) or tape (T7) output on one reconfigurable platform; 3D metrology
// (SIGMA, 2CAM, KITO modules) plus package visual inspection (PVI); SPECTRUM+ high-resolution
// colour 2D inspection of top and bottom; high-speed side inspection (5S); xCrack+ microcrack
// detection; up to four rows of devices per handling cycle; BGA/CSP checks for coplanarity, ball
// presence, position, offset, pitch, extra ball, body width, ball damage and discoloured balls;
// AI deep-learning defect binning.
// KLA does not publish how the 3D module measures, nor any accuracy, speed or limit, so the
// measuring principle (laser-line triangulation) and every number here are [assumed].

// ---------------- package and balls ----------------
export const PKG_MM = 15;                 // BGA body [assumed]
export const BALL_D_MM = 0.45;            // ball diameter [assumed]
export const BALL_H_MM = 0.30;            // nominal ball height after reflow [assumed]
export const COPLAN_LIMIT_UM = 100;       // coplanarity spec [assumed, typical JEDEC order]

export function ballGrid(pitchMm) {
  const n = Math.floor((PKG_MM - 1.2) / pitchMm) + 1;
  const half = ((n - 1) * pitchMm) / 2;
  const balls = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    // depopulate the centre 1/3, a common BGA layout [assumed]
    const ci = Math.abs(i - (n - 1) / 2), cj = Math.abs(j - (n - 1) / 2);
    if (ci < n / 6 && cj < n / 6) continue;
    balls.push({ i, j, x: i * pitchMm - half, y: j * pitchMm - half });
  }
  return { n, balls, half };
}

/**
 * True geometry of the bottom side: substrate warpage plus ball heights, with one injected
 * defect on the probe ball (the corner ball nearest the pin-1 mark).
 * warpUm > 0: corners bend toward the board ("cry"); < 0: centre sags toward it ("smile").
 * tip = how far each ball tip reaches below the substrate's nominal plane, in µm.
 */
export function buildPart({ pitchMm, warpUm, defect, defectSize }) {
  const g = ballGrid(pitchMm);
  const R2 = 2 * (PKG_MM / 2) ** 2;
  const probe = g.balls.reduce((a, b) => (b.x - b.y < a.x - a.y ? b : a));   // corner (-x, +y)
  for (const b of g.balls) {
    b.warp = warpUm * ((b.x ** 2 + b.y ** 2) / R2);         // paraboloid bow [assumed shape]
    b.h = BALL_H_MM * 1000;
    b.dx = 0; b.dy = 0; b.present = true; b.extra = false;
    if (b === probe) {
      if (defect === 'missing') b.present = false;
      if (defect === 'small') b.h -= defectSize;            // µm short
      if (defect === 'offset') b.dx = defectSize;           // µm shifted
    }
    b.tip = b.present ? b.h + b.warp : -Infinity;
  }
  if (defect === 'extra') {
    // a stray ball stuck between the probe ball and its neighbour
    g.balls.push({ i: -1, j: -1, x: probe.x + pitchMm / 2, y: probe.y, warp: probe.warp, h: BALL_H_MM * 1000 * 0.8,
      dx: 0, dy: 0, present: true, extra: true, tip: BALL_H_MM * 1000 * 0.8 + probe.warp });
  }
  return { ...g, probe };
}

/**
 * JEDEC-style coplanarity: the part rests on its three "lowest" ball tips whose triangle
 * contains the centre (the seating plane); coplanarity is the largest gap between any ball
 * tip and that plane. Works on measured tips. Returns { plane:[a,b,c], copl, worst }.
 */
export function seatingPlane(balls) {
  const pts = balls.filter((b) => b.present).map((b) => ({ x: b.x + b.dx / 1000, y: b.y + b.dy / 1000, t: b.meas ?? b.tip, b }));
  const cand = [...pts].sort((a, b) => b.t - a.t).slice(0, 28);
  let best = null;
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) for (let k = j + 1; k < cand.length; k++) {
    const A = cand[i], B = cand[j], C = cand[k];
    // plane t = a x + b y + c through A, B, C
    const det = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
    if (Math.abs(det) < 1e-6) continue;
    const a = ((B.t - A.t) * (C.y - A.y) - (C.t - A.t) * (B.y - A.y)) / det;
    const b = ((C.t - A.t) * (B.x - A.x) - (B.t - A.t) * (C.x - A.x)) / det;
    const c = A.t - a * A.x - b * A.y;
    // centre (0,0) inside triangle ABC?
    if (!inTri(0, 0, A, B, C)) continue;
    // every tip must be on or behind the plane (nothing pokes through it)
    let ok = true;
    for (const p of pts) if (p.t > a * p.x + b * p.y + c + 1e-6) { ok = false; break; }
    if (!ok) continue;
    best = [a, b, c];
    break;
  }
  if (!best) best = [0, 0, Math.max(...pts.map((p) => p.t))];
  let copl = 0, worst = null;
  for (const p of pts) {
    const gap = best[0] * p.x + best[1] * p.y + best[2] - p.t;
    p.b.gap = gap;
    if (gap > copl) { copl = gap; worst = p.b; }
  }
  return { plane: best, copl, worst };
}

function inTri(px, py, A, B, C) {
  const s = (P, Q) => (Q.x - P.x) * (py - P.y) - (Q.y - P.y) * (px - P.x);
  const d1 = s(A, B), d2 = s(B, C), d3 = s(C, A);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

// ---------------- 3D measurement: laser-line triangulation [assumed principle] ----------------
export const SUBPIXEL = 0.1;              // line-centre detection, fraction of a pixel [assumed]
export const LINE_RATE = 12000;           // profiles per second [assumed]

/**
 * Laser shines straight up, camera looks at angle θ from it. A height change Δz moves the
 * line in the image by Δz·sin θ, so height noise σz = σu / sin θ (σu = subpixel × pixel).
 * Bigger θ = finer height, but a ball hides the substrate behind it over a length h·tan θ:
 * once that exceeds the gap between balls, the substrate reference between them is lost.
 */
export function triangulation({ angleDeg, pixUm, pitchMm }) {
  const th = (angleDeg * Math.PI) / 180;
  const sigmaZ = (SUBPIXEL * pixUm) / Math.sin(th);
  const gapUm = pitchMm * 1000 - BALL_D_MM * 1000;
  const shadowUm = BALL_H_MM * 1000 * Math.tan(th);
  const visibleGap = Math.max(0, 1 - shadowUm / gapUm);
  return { sigmaZ, gapUm, shadowUm, visibleGap, sigmaXY: SUBPIXEL * pixUm * 1.5 };
}

/** Add measurement noise (seeded, so the numbers are stable while you drag). */
export function measure(part, tri, seed = 3) {
  let s = seed;
  const gauss = () => {
    s = (s * 16807) % 2147483647; const u = s / 2147483647 || 0.5;
    s = (s * 16807) % 2147483647; const v = s / 2147483647 || 0.5;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  // without a visible substrate between balls the reference plane is noisier [assumed ×4]
  const refPenalty = tri.visibleGap > 0.15 ? 1 : 4;
  for (const b of part.balls) b.meas = b.present ? b.tip + gauss() * tri.sigmaZ * refPenalty : -Infinity;
  return refPenalty;
}

// ---------------- 2D and side inspection ----------------
// Contrast of each visible defect under bright-field (light along the camera axis) and
// dark-field (grazing ring light). Values are [assumed]: flat colour changes show in
// bright-field (and need a colour camera), surface relief scatters into dark-field.
export const SURFACE_DEFECTS = {
  scratch:   { label: 'Scratch',          sizeUm: 40,  bf: 0.035, df: 0.55, colour: false, side: false },
  discolour: { label: 'Discoloration',    sizeUm: 400, bf: 0.18, df: 0.01, colour: true,  side: false },
  foreign:   { label: 'Foreign material', sizeUm: 60,  bf: 0.3,  df: 0.45, colour: false, side: false },
  chip:      { label: 'Edge chip-out',    sizeUm: 80,  bf: 0.35, df: 0.35, colour: false, side: true },
  crack:     { label: 'Microcrack',       sizeUm: 3,   bf: 0.04, df: 0.15, colour: false, side: false },
};
const NOISE_2D = 0.12;                    // grey-level noise, fraction of full scale [assumed]
export const SNR_2D = 4;                  // [assumed]

export function surfaceDetect({ kind, illum, colour, pixUm, sideOn, crackMode }) {
  const d = SURFACE_DEFECTS[kind];
  let contrast = illum === 'bf' ? d.bf : illum === 'df' ? d.df : Math.max(d.bf, d.df) * 0.85;
  if (d.colour && !colour) contrast *= 0.35;                 // grey camera loses hue shifts
  // a crack narrower than a pixel is diluted by its fill fraction
  const fill = Math.min(1, d.sizeUm / pixUm);
  // pixels the defect covers along its length (cracks and scratches are long) [assumed 300 µm]
  const len = kind === 'crack' || kind === 'scratch' ? 300 : d.sizeUm;
  const nPix = Math.max(1, (len / pixUm) * Math.max(1, d.sizeUm / pixUm));
  let snr = (contrast * fill * Math.sqrt(nPix)) / NOISE_2D;
  let via = illum === 'bf' ? 'bright-field' : illum === 'df' ? 'dark-field' : 'both rings';
  if (kind === 'crack' && crackMode) { snr *= 6; via = 'xCrack+ mode'; }     // dedicated microcrack detection [assumed gain]
  if (d.side && !sideOn) { snr *= 0.25; via += ' (edge seen only from above)'; }
  return { snr, caught: snr >= SNR_2D, via, contrast, fill, nPix };
}

// ---------------- throughput ----------------
// One cycle: pick N parts, visit each station, place N parts. Times are [assumed].
export function cycle({ rows, pixUm, output, sideOn }) {
  const scanMm = PKG_MM * 1.3;                       // laser line sweeps one body length + margin
  const t3d = (scanMm * 1000) / pixUm / LINE_RATE;   // all nozzles in a row share one sweep
  const parts = {
    pick: 0.32,
    moves: 0.12 * (sideOn ? 4 : 3),
    '3D': t3d,
    '2D': 0.04 * rows,
    side: sideOn ? 0.05 * rows : 0,
    place: (output === 'tape' ? 0.09 : 0.06) * rows + 0.15,
  };
  const T = Object.values(parts).reduce((a, b) => a + b, 0);
  return { parts, T, uph: (3600 * rows) / T, t3d };
}

// ---------------- AI binning ----------------
// Each part gets a defect score. Good parts with harmless nuisance (dust, mold texture) and
// truly defective parts overlap; the cut decides overkill (good parts rejected) versus escapes
// (bad parts shipped). Deep learning separates the two populations better [assumed d'].
export const DEFECT_RATE = 0.01;          // 1 % of parts truly bad [assumed]
export function binning({ cut, classifier }) {
  const dprime = classifier === 'dl' ? 5.2 : 2.6;
  const overkill = 1 - phi(cut);                    // good ~ N(0,1)
  const escape = phi(cut - dprime);                 // bad ~ N(d',1)
  return { dprime, overkill, escape, escapePpm: escape * DEFECT_RATE * 1e6, yieldLoss: overkill * (1 - DEFECT_RATE) };
}
export function phi(x) {
  // standard normal CDF (Abramowitz-Stegun 7.1.26)
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
export const pdf = (x, m) => Math.exp(-((x - m) ** 2) / 2) / Math.sqrt(2 * Math.PI);
