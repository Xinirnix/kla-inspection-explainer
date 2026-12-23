// Bright-field die-to-die imaging model for a broadband-plasma patterned-wafer inspector.
//
// What KLA states (39xx / 29xx pages): broadband plasma illumination; the 3935 / 3920 EP have a
// light source producing super-resolution deep-UV (SR-DUV) wavelength bands, low-noise sensors
// and advanced algorithms, for ≤5 nm logic and leading-edge memory; the 29xx adds Super•Pixel
// mode and a wavelength band chosen for nanosheet (gate-all-around) defects; uses include defect
// discovery, hotspot discovery, EUV print check and line monitoring; DualSENS links the optical
// inspector to e-beam review for low-contrast layers.
// KLA publishes no wavelengths, NA, pixel sizes, speeds or noise figures: every number below is
// [assumed]. The physics is textbook: the image is the wafer reflectance blurred by the optics
// (Airy core ≈ Gaussian, σ = 0.21 λ/NA, incoherent approximation), sampled by pixels, with photon
// shot noise; a defect is what differs between a die and its neighbour.

export const S_NM = 5;                  // simulation grid step
export const N = 128;                   // grid size: 640 nm field
export const FIELD_NM = S_NM * N;
export const A_WAFER = Math.PI * 0.15 ** 2;   // m²
export const PIXEL_RATE = 1e11;         // pixels/s through the sensor + computers [assumed]
export const OVERHEAD_S = 25;           // load, align, unload [assumed]
export const PHOTON_K = 1.2e-2;          // photons per pixel per (nm² · s of wafer scan) [assumed calibration]
export const LER_NM = 0.5;              // line-edge roughness, 1σ, independent die to die [assumed]

// Layer reflectance of lines and spaces versus wavelength [assumed curves, qualitative]:
// metal is bright everywhere; silicon has strong UV reflectance features, so poly lines gain
// contrast at short wavelengths; developed resist is a weak, low-contrast phase-like layer.
export const LAYERS = {
  metal:  { label: 'Metal lines',     line: () => 0.62, space: () => 0.07 },
  poly:   { label: 'Poly-Si gates',   line: (l) => 0.3 + 0.32 * Math.exp(-(((l - 275) / 70) ** 2)), space: () => 0.12 },
  resist: { label: 'EUV resist (ADI)', line: (l) => 0.13 + 0.06 * Math.exp(-(((l - 200) / 45) ** 2)), space: () => 0.1 },
};

export const DEFECTS = {
  bridge:   { label: 'Bridge' },
  break:    { label: 'Line break' },
  particle: { label: 'Particle' },
};

/** Reflectance map (N×N) of a line/space pattern, lines along y, optional defect at centre. */
function reflectance({ layer, lambda, pitch, defect, size }, seed) {
  const L = LAYERS[layer];
  const rl = L.line(lambda), rs = L.space(lambda);
  const R = new Float32Array(N * N);
  let s = seed;
  const g = () => {        // gaussian for LER
    s = (s * 16807) % 2147483647; const u = s / 2147483647 || 0.5;
    s = (s * 16807) % 2147483647; const v = s / 2147483647 || 0.5;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const cd = pitch / 2;
  const c0 = FIELD_NM / 2;
  // the line nearest the centre is the one that breaks; the gap right of it bridges
  const kc = Math.round((c0 - cd / 2) / pitch);
  const lineL = kc * pitch, lineR = lineL + cd;
  const nLines = Math.ceil(FIELD_NM / pitch) + 1;
  // correlated edge noise along y (smooth over ~10 nm)
  const edges = [];
  for (let k = 0; k < nLines; k++) {
    let a = 0, b = 0;
    const row = [];
    for (let j = 0; j < N; j++) { a = 0.7 * a + 0.3 * g() * 1.9; b = 0.7 * b + 0.3 * g() * 1.9; row.push([a * LER_NM, b * LER_NM]); }
    edges.push(row);
  }
  for (let j = 0; j < N; j++) {
    const y = (j + 0.5) * S_NM;
    for (let i = 0; i < N; i++) {
      const x0 = i * S_NM, x1 = x0 + S_NM;
      // coverage of this sample by lines (fractional, so sub-sample edge noise counts)
      let cov = 0;
      const k0 = Math.floor(x0 / pitch) - 1;
      for (let k = Math.max(0, k0); k <= k0 + 2 && k < nLines; k++) {
        const l = k * pitch + edges[k][j][0], r = k * pitch + cd + edges[k][j][1];
        cov += Math.max(0, Math.min(x1, r) - Math.max(x0, l)) / S_NM;
      }
      let v = rs + (rl - rs) * Math.min(1, cov);
      // share of this 10 nm sample the defect covers along y, so its size works in 1 nm steps
      const fy = Math.max(0, Math.min(1, (size / 2 - Math.abs(y - c0)) / S_NM + 0.5));
      if (defect && size > 0) {
        const xc = x0 + S_NM / 2;
        if (defect === 'bridge' && xc > lineR - 1 && xc < lineL + pitch + 1) v += (rl - v) * fy;
        if (defect === 'break' && xc > lineL - 2 && xc < lineR + 2) v += (rs - v) * fy;
        if (defect === 'particle' && Math.hypot(xc - (lineR + cd / 2), y - c0) < size / 2) v = 0.02;
      }
      R[j * N + i] = v;
    }
  }
  return R;
}

function blur(src, sigmaNm, n0 = N, step = S_NM) {
  const N = n0;
  const sg = Math.max(0.35, sigmaNm / step);
  const rad = Math.min(N - 1, Math.ceil(3 * sg));
  const k = [];
  let sum = 0;
  for (let t = -rad; t <= rad; t++) { const w = Math.exp(-(t * t) / (2 * sg * sg)); k.push(w); sum += w; }
  for (let t = 0; t < k.length; t++) k[t] /= sum;
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N);
  // periodic boundaries keep the pattern seamless
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let a = 0;
    for (let t = -rad; t <= rad; t++) a += src[j * N + ((i + t + N * 4) % N)] * k[t + rad];
    tmp[j * N + i] = a;
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let a = 0;
    for (let t = -rad; t <= rad; t++) a += tmp[((j + t + N * 4) % N) * N + i] * k[t + rad];
    out[j * N + i] = a;
  }
  return out;
}

/** Bin to sensor pixels and add shot noise. Returns { img, n } with img in reflectance units. */
function sense(I, pixNm, photons, seed) {
  const b = Math.max(1, Math.round(pixNm / S_NM));
  const n = Math.floor(N / b);
  const img = new Float32Array(n * n);
  let s = seed;
  const g = () => {
    s = (s * 16807) % 2147483647; const u = s / 2147483647 || 0.5;
    s = (s * 16807) % 2147483647; const v = s / 2147483647 || 0.5;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  for (let J = 0; J < n; J++) for (let Ii = 0; Ii < n; Ii++) {
    let a = 0;
    for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) a += I[(J * b + j) * N + Ii * b + i];
    a /= b * b;
    const counts = a * photons;
    img[J * n + Ii] = (counts + g() * Math.sqrt(Math.max(counts, 1))) / photons;
  }
  return { img, n, b };
}

export function minScanTime(pixNm) {
  return A_WAFER / ((pixNm * 1e-9) ** 2 * PIXEL_RATE);
}

/** Probability a single Gaussian noise pixel exceeds t sigma (either sign). */
export function tail2(t) {
  // complementary error function approximation
  const x = t / Math.SQRT2;
  const tt = 1 / (1 + 0.3275911 * x);
  const erfc = (((((1.061405429 * tt - 1.453152027) * tt) + 1.421413741) * tt - 0.284496736) * tt + 0.254829592) * tt * Math.exp(-x * x);
  return erfc;
}

/**
 * Full chain for one setting. Returns test/reference/difference images, the defect SNR,
 * throughput and the expected nuisance count per wafer at the threshold.
 */
export function inspect(p) {
  const T = Math.max(p.scanS, minScanTime(p.pix));
  const photons = PHOTON_K * p.pix * p.pix * T;
  const sigma = (0.21 * p.lambda) / p.na;
  const test = sense(blur(reflectance({ ...p }, 11), sigma), p.pix, photons, 101);
  const ref = sense(blur(reflectance({ ...p, defect: null }, 23), sigma), p.pix, photons, 202);
  const n = test.n;
  const raw = new Float32Array(n * n);
  for (let k = 0; k < raw.length; k++) raw[k] = test.img[k] - ref.img[k];
  // matched filter: weigh the difference over the optical spot, as defect-detection
  // algorithms do, so a defect spread over several pixels adds up [assumed algorithm]
  const diff = blur(raw, sigma * 0.7, n, test.b * S_NM);
  // signal: largest |diff| near the centre; noise: std of diff away from it
  const c = n / 2, rIn = Math.max(1.5, (Math.max(p.size, 2 * sigma) / 2) / (test.b * S_NM));
  let peak = 0, sum = 0, sum2 = 0, cnt = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = diff[j * n + i];
    const r = Math.hypot(i + 0.5 - c, j + 0.5 - c);
    if (r <= rIn + 1) { if (Math.abs(d) > Math.abs(peak)) peak = d; }
    else if (r > rIn + 3) { sum += d; sum2 += d * d; cnt++; }
  }
  if (cnt < 24) {
    // big pixels leave no quiet area in the small simulated field: take the noise from a clean die instead
    const clean = sense(blur(reflectance({ ...p, defect: null }, 11), sigma), p.pix, photons, 101);
    const quiet = blur(clean.img.map((v, k) => v - ref.img[k]), sigma * 0.7, n, test.b * S_NM);
    sum = sum2 = 0; cnt = quiet.length;
    for (const d of quiet) { sum += d; sum2 += d * d; }
  }
  const mean = sum / cnt;
  const sd = Math.sqrt(Math.max(1e-12, sum2 / cnt - mean * mean));
  const snr = Math.abs(peak - mean) / sd;
  // contrast of the pattern itself (does the optics resolve the lines?)
  let mn = 1, mx = 0;
  for (let i = 0; i < n; i++) { const v = ref.img[Math.floor(c) * n + i]; mn = Math.min(mn, v); mx = Math.max(mx, v); }
  const pixWafer = A_WAFER / (p.pix * 1e-9) ** 2;
  const nuisance = pixWafer * tail2(p.thr);
  const L = LAYERS[p.layer];
  return {
    test, ref, diff, n, peak, sd, snr, caught: snr >= p.thr, T, photons, sigma,
    resolution: p.lambda / (2 * p.na), modulation: (mx - mn) / (mx + mn + 1e-9),
    wph: 3600 / (T + OVERHEAD_S), nuisance, contrast: L.line(p.lambda) - L.space(p.lambda),
  };
}
