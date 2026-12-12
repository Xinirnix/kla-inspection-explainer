// Spot the defect: a small image-formation model. Each case is real geometry (lines or contacts
// plus a defect); the image you see is rendered from it by an optical or an e-beam model.
// Pattern sizes, contrasts, blur, noise and review times are [assumed].

export const N = 128; // pixels per side
export const FOV = 256; // nm across, so 2 nm per pixel
export const CLASSES = [
  { id: 'bridge', name: 'Bridge', killer: true, hint: 'Extra material joins two lines: a short.' },
  { id: 'break', name: 'Break', killer: true, hint: 'A line is cut: an open.' },
  { id: 'particle', name: 'Particle', killer: true, hint: 'A foreign blob sitting on top of the pattern.' },
  { id: 'missing', name: 'Missing contact', killer: true, hint: 'One hole of the array did not open.' },
  { id: 'nuisance', name: 'Nuisance', killer: false, hint: 'A slightly wider line or film variation. Real, but it does not kill the die.' },
];

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

/** A random case: pattern, defect class and its geometry, in nm with the FOV centre at 0. */
export function makeCase(r, cls) {
  const id = cls ?? CLASSES[Math.floor(r() * CLASSES.length)].id;
  const contacts = id === 'missing' || ((id === 'particle' || id === 'nuisance') && r() < 0.35);
  const c = {
    cls: id,
    pattern: contacts ? 'contacts' : 'lines',
    pitch: contacts ? 40 : 32,
    cd: contacts ? 20 : 16,
    vertical: r() < 0.5,
    phase: r() * 8,
    // defect location: near the centre so it is in view, snapped to the pattern later
    dx: (r() - 0.5) * 60, dy: (r() - 0.5) * 60,
    size: 0, len: 0, seed: Math.floor(r() * 1e9),
  };
  if (id === 'bridge') { c.size = 10 + r() * 14; }
  if (id === 'break') { c.size = 8 + r() * 14; }
  if (id === 'particle') { c.size = 14 + r() * 26; }
  if (id === 'nuisance') { c.size = 2 + r() * 2; c.len = 30 + r() * 40; }
  return c;
}

/** Material map: 0 substrate, 1 line or contact rim, 2 particle. Includes the defect if withDefect. */
export function materialMap(c, withDefect = true) {
  const m = new Float32Array(N * N);
  const r = rng(c.seed);
  const px = FOV / N, half = FOV / 2;
  // line-edge roughness, the same on the reference so only the defect differs
  const ler = new Float32Array(64).map(() => gauss(r) * 0.8);
  const lerAt = (u, k) => ler[(Math.floor((u + half) / 8) + k * 7) & 63];
  // snap the defect to the pattern
  const p = c.pitch;
  const lineK = Math.round((c.dx - c.phase) / p); // nearest line index
  const lineC = lineK * p + c.phase;
  const gapC = lineC + p / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let v = 0;
    for (let s = 0; s < 4; s++) {
      const x = -half + (i + (s & 1 ? 0.75 : 0.25)) * px, y = -half + (j + (s & 2 ? 0.75 : 0.25)) * px;
      const u = c.vertical ? x : y, w = c.vertical ? y : x; // u across lines, w along
      let mat = 0;
      if (c.pattern === 'lines') {
        const k = Math.round((u - c.phase) / p), du = u - (k * p + c.phase);
        let cd = c.cd + lerAt(w, k) + lerAt(w + 4, k + 3);
        if (withDefect && c.cls === 'nuisance' && k === lineK && Math.abs(w - c.dy) < c.len / 2) cd += c.size;
        if (Math.abs(du) < cd / 2) mat = 1;
        if (withDefect && c.cls === 'break' && k === lineK && Math.abs(w - c.dy) < c.size / 2) mat = 0;
        if (withDefect && c.cls === 'bridge' && Math.abs(u - gapC) <= p / 2 && Math.abs(w - c.dy) < c.size / 2) mat = 1;
      } else {
        const ku = Math.round((u - c.phase) / p), kw = Math.round(w / p);
        const du = u - (ku * p + c.phase), dw = w - kw * p;
        const rr = Math.hypot(du, dw);
        let open = rr < c.cd / 2 + lerAt(w, ku) * 0.5;
        if (withDefect && c.cls === 'missing' && ku === lineK && kw === Math.round(c.dy / p)) open = false;
        if (withDefect && c.cls === 'nuisance' && ku === lineK && kw === Math.round(c.dy / p)) open = rr < c.cd / 2 + c.size;
        mat = open ? 0 : 1; // dielectric (1) with holes (0)
      }
      if (withDefect && c.cls === 'particle') {
        const q = Math.hypot(x - c.dx, y - c.dy) / (c.size / 2);
        const wob = 1 + 0.18 * Math.sin(Math.atan2(y - c.dy, x - c.dx) * 3 + c.seed);
        if (q < wob) mat = 2;
      }
      v += mat;
    }
    m[j * N + i] = v / 4;
  }
  return m;
}

function blur(src, sigmaPx) {
  if (sigmaPx < 0.3) return src.slice();
  const R = Math.ceil(sigmaPx * 3), k = [];
  for (let i = -R; i <= R; i++) k.push(Math.exp(-(i * i) / (2 * sigmaPx * sigmaPx)));
  const ks = k.reduce((a, b) => a + b, 0);
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N);
  const at = (a, i, j) => a[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let t = -R; t <= R; t++) s += k[t + R] * at(src, i + t, j); tmp[j * N + i] = s / ks; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let t = -R; t <= R; t++) s += k[t + R] * at(tmp, i, j + t); out[j * N + i] = s / ks; }
  return out;
}

// Optical: broadband deep-UV, NA 0.9 → spot FWHM about λ/(2·NA) ≈ 130 nm [assumed].
export const OPT_FWHM_NM = 130;
// E-beam review: about 2 nm probe [assumed].
export const SEM_FWHM_NM = 2;

/**
 * Render a case.
 * mode 'optical': the inspector's die-to-die difference image (defect minus reference), blurred by the optics.
 * mode 'sem': a secondary-electron image: material contrast + bright edges + shot noise at the chosen dose.
 */
export function render(c, { mode, dose = 20, noiseSeed = 1 }) {
  const r = rng(c.seed ^ noiseSeed);
  const m = materialMap(c, true);
  const img = new Float32Array(N * N);
  if (mode === 'optical') {
    const ref = materialMap(c, false);
    const d = new Float32Array(N * N);
    for (let i = 0; i < d.length; i++) d[i] = (m[i] > 1 ? 1.6 : m[i]) - (ref[i] > 1 ? 1.6 : ref[i]);
    const b = blur(d, (OPT_FWHM_NM / 2.355) / (FOV / N));
    for (let i = 0; i < img.length; i++) img[i] = 0.5 + 9 * b[i] + gauss(r) * 0.03;
    return img;
  }
  const mb = blur(m, 0.7);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (a, b) => mb[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))];
    const gx = at(i + 1, j) - at(i - 1, j), gy = at(i, j + 1) - at(i, j - 1);
    const mat = mb[j * N + i];
    const yieldSE = 0.18 + 0.22 * Math.min(mat, 1) + 0.35 * Math.max(0, mat - 1) + 0.9 * Math.hypot(gx, gy);
    const lam = dose * yieldSE;
    const n = lam > 30 ? lam + Math.sqrt(lam) * gauss(r) : poisson(r, lam);
    img[j * N + i] = n / (dose * 0.9);
  }
  return img;
}
function poisson(r, l) { let k = 0, p = Math.exp(-l), s = p; const u = r(); while (u > s && k < 200) { k++; p *= l / k; s += p; } return k; }

/** Review time per defect [assumed]: optical images come free with the scan; SEM time grows with dose. */
export function reviewSeconds(mode, dose) { return mode === 'optical' ? 0 : 1.5 + 0.12 * dose; }

/** Signal-to-noise of the defect in the rendered image: |mean difference| over pixel noise. */
export function defectSnr(c, { mode, dose }) {
  if (mode === 'optical') {
    const img = render(c, { mode, dose });
    let mx = 0; for (const v of img) mx = Math.max(mx, Math.abs(v - 0.5));
    return mx / 0.03;
  }
  // SEM: contrast between line and gap (0.22 of yield) against shot noise
  return (0.22 * Math.sqrt(dose)) / Math.sqrt(0.3);
}
