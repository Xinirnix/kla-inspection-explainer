// Scale explorer: one coordinate system in metres, from the whole wafer down to the atom lattice.
// The pattern sizes are generic illustrations of a modern logic chip [assumed]; the wafer is 300 mm.

export const WAFER_R = 0.15;
export const DIE = { w: 0.010, h: 0.012 }; // die size [assumed]
export const ROW_H = 200e-9; // standard-cell row height [assumed]
export const PITCH = 28e-9; // metal pitch [assumed]
export const SI_SPACING = 0.384e-9; // Si(100) surface atom spacing (a/√2, a = 0.543 nm)
export const DEFECT = 10e-9;
export const TARGET = { x: 0.02135, y: -0.00861 }; // where the defect sits on the wafer

export const TOOLS = {
  none: null,
  optical: { name: 'Optical inspector', pixel: 50e-9, spot: 130e-9, rate: 5e9 }, // [assumed]
  ebeam: { name: 'E-beam inspector', pixel: 3e-9, spot: 3e-9, rate: 0.5e9 }, // [assumed]
};

export const WAFER_AREA = Math.PI * WAFER_R ** 2;

/** Pixels and time to image the whole wafer at a tool's pixel. */
export function fullWafer(tool) {
  const px = WAFER_AREA / tool.pixel ** 2;
  return { px, seconds: px / tool.rate };
}

/** What a 10 nm defect is, if the wafer were scaled up to the size of something familiar. */
export const ANALOGIES = {
  pitch: { name: 'a football pitch', size: 105 },
  city: { name: 'Amsterdam', size: 25e3 },
  nl: { name: 'the Netherlands', size: 300e3 },
  earth: { name: 'the Earth', size: 12.742e6 },
};
const THINGS = [
  [1e-6, 'a bacterium'], [4e-6, 'a yeast cell'], [8e-6, 'a red blood cell'], [80e-6, 'the width of a hair'], [0.5e-3, 'a grain of salt'],
  [3e-3, 'a sesame seed'], [10e-3, 'a sugar cube'], [22e-3, 'a marble'], [0.22, 'a football'], [0.43, 'the rim of a car wheel'], [1.8, 'a person'], [12, 'a bus'],
];
export function analogy(key) {
  const a = ANALOGIES[key], k = a.size / (2 * WAFER_R), d = DEFECT * k;
  let best = THINGS[0];
  for (const t of THINGS) if (Math.abs(Math.log(t[0] / d)) < Math.abs(Math.log(best[0] / d))) best = t;
  return { ...a, defect: d, thing: best[1] };
}

/** The levels of the dive, widest first. `F`: a good view width to jump to; `min`: shown above this width (m). */
export const LEVELS = [
  { name: 'Wafer', size: '300 mm', min: 0.1, F: 0.42, title: 'The whole wafer', about: 'A 300 mm disc with about 500 dies. The ring marks where the defect is. It is far too small to draw.' },
  { name: 'Die', size: '10 mm', min: 2e-3, F: 0.016, title: 'One die', about: 'Dies sit in a grid with thin scribe lines between them, where the saw will cut.' },
  { name: 'Block', size: '1 mm', min: 40e-6, F: 9e-4, title: 'A logic block', about: 'The die is a patchwork: memory, logic, analog and a ring of I/O. The defect sits in logic.' },
  { name: 'Cells', size: '200 nm', min: 1.5e-6, F: 9e-6, title: 'Rows of standard cells', about: 'Logic is built from cells in rows 200 nm high, with a power rail along each row.' },
  { name: 'Wires', size: '28 nm', min: 60e-9, F: 3.6e-7, title: 'Metal wires', about: 'Copper lines 14 nm wide, 28 nm from one to the next. The particle is nearly as wide as a line.' },
  { name: 'Atoms', size: '0.38 nm', min: 0, F: 3.2e-8, title: 'Atoms', about: 'Surface atoms of silicon are 0.38 nm apart. The 10 nm particle is only about 26 atoms across.' },
];
export const levelAt = (F) => LEVELS.find((l) => F > l.min) ?? LEVELS.at(-1);

export function fmtLen(m) {
  const a = Math.abs(m);
  if (a >= 1e-3) return `${+(m * 1e3).toPrecision(3)} mm`;
  if (a >= 1e-6) return `${+(m * 1e6).toPrecision(3)} µm`;
  return `${+(m * 1e9).toPrecision(3)} nm`;
}
export function fmtTime(s) {
  if (s < 120) return `${s.toFixed(0)} s`;
  if (s < 7200) return `${(s / 60).toFixed(0)} min`;
  if (s < 172800) return `${(s / 3600).toFixed(1)} h`;
  if (s < 3.2e7 * 2) return `${(s / 86400).toFixed(0)} days`;
  return `${(s / 3.15e7).toFixed(0)} years`;
}

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Integer hash for deterministic procedural detail. */
export const hash2 = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Floorplan of one die: recursive splits into blocks (memory, logic, analog, I/O ring). */
export function floorplan(ix, iy) {
  const r = rng(ix * 7919 + iy * 104729 + 3);
  const out = [];
  const ring = 0.0004;
  out.push({ x: 0, y: 0, w: DIE.w, h: DIE.h, kind: 'io' });
  const split = (x, y, w, h, d) => {
    if (d === 0 || (d < 3 && r() < 0.25)) {
      const u = r();
      out.push({ x, y, w, h, kind: u < 0.4 ? 'sram' : u < 0.85 ? 'logic' : 'analog' });
      return;
    }
    const vert = w > h ? r() < 0.8 : r() < 0.2, t = 0.3 + r() * 0.4, g = 60e-6;
    if (vert) { split(x, y, w * t - g / 2, h, d - 1); split(x + w * t + g / 2, y, w * (1 - t) - g / 2, h, d - 1); }
    else { split(x, y, w, h * t - g / 2, d - 1); split(x, y + h * t + g / 2, w, h * (1 - t) - g / 2, d - 1); }
  };
  split(ring, ring, DIE.w - 2 * ring, DIE.h - 2 * ring, 5);
  return out;
}

export const OFF = { x: -DIE.w / 2, y: -DIE.h / 2 };
export const dieOf = (x, y) => ({ ix: Math.floor((x - OFF.x) / DIE.w), iy: Math.floor((y - OFF.y) / DIE.h) });
export function dieValid(ix, iy, edge = 0.003) {
  const x0 = OFF.x + ix * DIE.w, y0 = OFF.y + iy * DIE.h, R = WAFER_R - edge;
  return [[x0, y0], [x0 + DIE.w, y0], [x0, y0 + DIE.h], [x0 + DIE.w, y0 + DIE.h]].every(([a, b]) => a * a + b * b < R * R);
}

/** Put the defect inside a logic block of the chosen die, on a metal line. */
export function placeTarget(ix = 2, iy = -1) {
  const fp = floorplan(ix, iy);
  const b = fp.find((q) => q.kind === 'logic' && q.w > 1e-3 && q.h > 1e-3) ?? fp[1];
  let x = OFF.x + ix * DIE.w + b.x + b.w * 0.41, y = OFF.y + iy * DIE.h + b.y + b.h * 0.57;
  y = Math.round(y / PITCH) * PITCH + PITCH * 0.25; // on the edge of a line, half on it
  return { x, y, block: b };
}
