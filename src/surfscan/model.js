// Dark-field scattering model for an unpatterned-wafer laser scanner.
//
// What KLA states (Surfscan SP7XP product page): a DUV laser, optimized inspection modes,
// complementary detection modes including the phase contrast channel (PCC) and normal
// illumination (NI), for bare wafers, smooth and rough films and fragile resists, with
// image-based defect classification. Everything numeric below is [assumed]: KLA does not
// publish wavelengths, powers, pixel sizes or noise figures. The physics is textbook:
//   particle signal  S = Φ · σ · g · η          (Rayleigh: σ = 8π/3 · k⁴ a⁶ |(m²−1)/(m²+2)|²)
//   haze background  B = Φ · A_pix · H · h · η   (H = haze, the fraction of light the rough
//                                                 surface scatters into the collector, in ppm)
//   SNR = S / √(S + B + D)
// Φ is photons delivered per m² of wafer = P·T / (A_wafer · E_photon), so for a fixed laser
// power the only way to buy photons is to scan slower: sensitivity costs throughput.

export const LAMBDA = 266e-9;            // m, DUV [assumed]; KLA says only "DUV laser"
export const WAFER_R = 0.15;             // m, 300 mm wafer
export const A_WAFER = Math.PI * WAFER_R ** 2;
const H_PLANCK = 6.626e-34, C = 2.998e8;
export const E_PH = (H_PLANCK * C) / LAMBDA;
export const LASER_W = 0.4;              // W reaching the wafer [assumed], calibrated so a 20 nm
                                         // PSL sphere on bare Si gives SNR ≈ 5 at 60 s, 3 µm pixel
export const ETA = 0.35;                 // collector efficiency [assumed]
export const DARK = 4;                   // dark + read noise, photons² per pixel [assumed]
export const SNR_MIN = 5;                // detection threshold [assumed]
export const PIXEL_RATE = 3e8;           // pixels/s the sensor chain can digitise [assumed]
export const OVERHEAD_S = 15;            // load, align, unload per wafer [assumed]
export const INCIDENCE_DEG = 70;         // oblique angle from the normal [assumed]

// Surfaces KLA lists: bare wafers, smooth films, rough films, fragile resists.
// Haze values are typical orders of magnitude [assumed]; resist gets 10× less light
// because too much DUV dose damages it [assumed].
export const SURFACES = {
  bare:   { label: 'Bare Si',     hazePpm: 0.03, power: 1.0 },
  smooth: { label: 'Smooth film', hazePpm: 0.3,  power: 1.0 },
  rough:  { label: 'Rough film',  hazePpm: 5,    power: 1.0 },
  resist: { label: 'Resist',      hazePpm: 0.5,  power: 0.1 },
};

// How strongly each defect type answers each illumination [assumed, qualitative physics]:
// a particle standing on the surface sees the grazing beam well; a pit (COP) is shadowed at
// grazing incidence and lights up under normal illumination; roughness (haze) scatters less
// of a grazing p-polarised beam into the collector than of a normal one.
const GAIN = {
  oblique: { particle: 1.0, pit: 0.06, residue: 1.0, haze: 1.0 },
  normal:  { particle: 0.3, pit: 1.0,  residue: 1.0, haze: 2.5 },
};

const M_PSL = 1.6;                                  // polystyrene latex sphere, real part [assumed]
const K_PSL = (M_PSL ** 2 - 1) / (M_PSL ** 2 + 2);
const K_PIT = 0.55;                                 // effective polarizability of a void in Si [assumed]
const RESIDUE_H = 2e-9;                             // flat residue height [assumed]
const PCC_GAIN = 0.02;                              // phase-channel efficiency [assumed]

export function rayleighSigma(d, K = K_PSL) {
  const k = (2 * Math.PI) / LAMBDA;
  const a = d / 2;
  // Rayleigh holds for d much smaller than λ; larger spheres level off near twice their shadow [assumed cap]
  return Math.min((8 * Math.PI / 3) * k ** 4 * a ** 6 * K * K, 2 * Math.PI * a * a);
}

/** Smallest scan time the sensor can keep up with for this pixel size. */
export function minScanTime(pixM) {
  return A_WAFER / (pixM * pixM * PIXEL_RATE);
}

export function wafersPerHour(T) {
  return 3600 / (T + OVERHEAD_S);
}

/** Everything that does not depend on the individual defect. */
export function setup({ surface, illum, pixUm, scanS }) {
  const s = SURFACES[surface];
  const pix = pixUm * 1e-6;
  const T = Math.max(scanS, minScanTime(pix));
  const phi = (LASER_W * s.power * T) / (A_WAFER * E_PH);       // photons / m²
  const H = s.hazePpm * 1e-6 * GAIN[illum].haze;
  const B = phi * pix * pix * H * ETA;                           // haze photons in one pixel
  return { s, pix, T, phi, H, B, illum, wph: wafersPerHour(T) };
}

/** Dark-field (and optional PCC) response of one defect. d in metres. */
export function respond(env, type, d, pcc = false) {
  const g = GAIN[env.illum][type];
  let sigma;
  if (type === 'particle') sigma = rayleighSigma(d);
  else if (type === 'pit') sigma = rayleighSigma(d, K_PIT);
  else {
    // a wide, 2 nm-high residue: weak scatterer, approximated as a thin phase plate [assumed]
    const k = (2 * Math.PI) / LAMBDA;
    // most of its scatter goes to very low angles the dark-field collector does not see
    sigma = 2e-6 * (k * RESIDUE_H) ** 2 * d * d;
  }
  const S = env.phi * sigma * g * ETA;
  const noise = Math.sqrt(S + env.B + DARK);
  const snrDF = S / noise;
  // PCC: interferometric phase signal 4πh/λ, diluted when the defect is smaller than a pixel,
  // grows with √(photons) like any shot-noise-limited measurement [assumed scale]
  let snrPCC = 0;
  if (pcc && type === 'residue') {
    const phase = (4 * Math.PI * RESIDUE_H) / LAMBDA;
    const fill = Math.min(1, (d / env.pix) ** 2);
    snrPCC = PCC_GAIN * phase * fill * Math.sqrt(env.phi * env.pix * env.pix * ETA);
  }
  const snr = Math.max(snrDF, snrPCC);
  return { S, B: env.B, noise, snrDF, snrPCC, snr, caught: snr >= SNR_MIN, via: snrPCC > snrDF ? 'PCC' : 'dark-field' };
}

/** Smallest defect of this type the current setup catches (bisection on log size). */
export function minDetectable(env, type, pcc = false) {
  let lo = Math.log(5e-9), hi = Math.log(20e-6);
  if (!respond(env, type, Math.exp(hi), pcc).caught) return Infinity;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (respond(env, type, Math.exp(mid), pcc).caught) hi = mid; else lo = mid;
  }
  return Math.exp(hi);
}

/** A reproducible defect population for the wafer map [assumed sizes and counts]. */
export function population(seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out = [];
  const place = (type, n, dMin, dMax, slope) => {
    for (let i = 0; i < n; i++) {
      // power-law sizes: many small, few large
      const u = rnd();
      const a = 1 - slope;
      const d = (dMin ** a + u * (dMax ** a - dMin ** a)) ** (1 / a);
      const r = WAFER_R * Math.sqrt(rnd()) * 0.985;
      const th = rnd() * Math.PI * 2;
      out.push({ type, d, x: r * Math.cos(th), y: r * Math.sin(th), r, th });
    }
  };
  place('particle', 220, 12e-9, 400e-9, 2.6);
  place('pit', 45, 25e-9, 250e-9, 2.2);
  place('residue', 26, 0.3e-6, 6e-6, 1.8);
  return out;
}
