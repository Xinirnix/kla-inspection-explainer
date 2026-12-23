// The chip in cross-section, drawn from geometry at any point of the flow. `pos` runs continuously
// from 0 (bare wafer) to 10 (final inspection), so the build can be scrubbed or played.
// Units are arbitrary and layers are not to scale: y is 0 at the silicon surface, negative is up.

import { FONT, halo } from '../compare/canvas.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, f) => a + (b - a) * f;
const ease = (f) => f * f * (3 - 2 * f);

const C = {
  si: ['#46689e', '#22375c', '#5b7fb8'], film: ['#5fc3e4', '#2f86ad', '#8fdcf2'], resist: ['#b48cff', '#7a4fd8', '#d0b5ff'],
  cu: ['#f0a765', '#a8602c', '#ffc78f'], ild: ['#25324a', '#1b2539', '#33445f'], si2: ['#4d6fa5', '#2b436d', '#6388c0'],
  poly: ['#6b5a34', '#4c3f24', '#83703f'], solder: ['#dfe5ec', '#9aa4b1', '#f2f5f8'], sub: ['#2c7a58', '#1b5540', '#3a9570'], mould: ['#30363f', '#20252c', '#434a55'],
};

const PITCH = 14, LINE = 7, FILM = 9, RES = 9;
const LEVELS = [ // metal levels: line height, via height, pitch, line width
  { h: 4, v: 3, p: 9, w: 5 }, { h: 4.5, v: 3.5, p: 11, w: 6 }, { h: 6, v: 4, p: 15, w: 9 }, { h: 7.5, v: 5, p: 22, w: 13 }, { h: 10, v: 0, p: 34, w: 22 },
];
const METAL = LEVELS.reduce((s, l) => s + l.h + l.v, 0) + 3;
const TOP_METAL = 18, TOP_SI = 14, RDL = 13, PILLAR = 13, SOLDER = 5;
const Y_M0 = -FILM - 1, Y_BOND = Y_M0 - METAL, Y_TOPSI = Y_BOND - TOP_METAL, Y_RDL = Y_TOPSI - TOP_SI, Y_PIL = Y_RDL - RDL, Y_TIP = Y_PIL - PILLAR - SOLDER;
const THIN = 32;                                  // silicon left after grinding
const YC = (THIN + Y_TIP) / 2;                    // the die turns over around this height
const DIE = 112, PKG = 146, SUB = 17, BALL = 7.5; // half widths, thicknesses

// camera per step: zoom and the height it looks at
const CAM = [[2.1, 3], [2.7, -4], [2.7, -11], [2.7, -5], [2.0, 11], [2.1, 12], [1.75, -24], [1.4, -36], [1.2, -52], [1, YC + 8], [1.5, 2 * YC - Y_TIP - 22]];

export const LABELS = [
  { t: 'silicon', c: C.si[0], from: 0, y: (s) => (s.pos > 8.5 ? 16 : 14) },
  { t: 'film', c: C.film[0], from: 1, until: 2.5, y: () => -FILM / 2 },
  { t: 'resist', c: C.resist[0], from: 2, until: 2.6, y: () => -FILM - RES / 2 },
  { t: 'etched lines', c: C.film[0], from: 2.6, until: 8.6, y: () => -FILM / 2 },
  { t: 'deep holes', c: '#9fb2cf', from: 4, until: 6.6, y: () => 26 },
  { t: 'copper wiring', c: C.cu[0], from: 6, y: () => Y_M0 - METAL * 0.55 },
  { t: 'bond line', c: '#8ff0ff', from: 7, y: () => Y_BOND },
  { t: 'second wafer', c: C.si2[0], from: 7, y: () => Y_TOPSI - TOP_SI / 2 },
  { t: 'RDL', c: C.poly[2], from: 8, y: () => Y_RDL - RDL / 2 },
  { t: 'pillars', c: C.solder[0], from: 8, y: () => Y_PIL - PILLAR / 2 },
  { t: 'mould', c: '#8a94a3', from: 9, pkg: true, y: () => 2 * YC - THIN - 5 },
  { t: 'substrate', c: C.sub[2], from: 9, pkg: true, y: () => 2 * YC - Y_TIP + SUB / 2 },
  { t: 'solder balls', c: C.solder[0], from: 9, pkg: true, y: () => 2 * YC - Y_TIP + SUB + BALL },
];

// where and what the defect is, by the step whose process tool broke
const DX = PITCH / 2; // centre of the gap next to the middle line
export const DEFECTS = {
  0: { t: 'particle on silicon', x: DX, y: -2.4, r: 3.4 },
  1: { t: 'particle in the film', x: DX, y: -FILM / 2, r: 3.6 },
  2: { t: 'resist bridge', x: DX + 1.5, y: (pos) => (pos < 2.6 ? -FILM - RES / 2 : -FILM / 2), r: 5 },
  3: { t: 'unetched bridge', x: DX, y: -FILM / 2, r: 5 },
  4: { t: 'residue in the hole', x: DX, y: 29, r: 3.6 },
  6: { t: 'metal short', x: 0, y: 0, r: 5 },
  7: { t: 'void in the bond', x: 6, y: Y_BOND, r: 5 },
  8: { t: 'solder bridge', x: 0, y: Y_TIP + SOLDER / 2, r: 7 },
  9: { t: 'sidewall crack', x: DIE - 8, y: 14, r: 9 },
};
{ // centre the short on a gap of metal level 3
  let y = Y_M0; for (let k = 0; k < 2; k++) y -= LEVELS[k].h + LEVELS[k].v;
  DEFECTS[6].y = y - LEVELS[2].h / 2; DEFECTS[6].x = LEVELS[2].p / 2;
}

/**
 * Draw the section. o: { w, h, pos, bad, time (s), inspected, tool, labels, act }
 * act 0..1 is how strongly the process of the current step (deposition, exposure, etch) is shown.
 */
export function drawSection(g, o) {
  const { w, h, pos, bad = -1, time = 0, labels = true, act = 0, inspected = false } = o;
  const f = (k) => ease(clamp(pos - (k - 1)));
  const s = { pos };
  const lw = labels ? (w < 460 ? 112 : 132) : 0;  // label column
  const aw = w - lw, base = Math.min(aw / 318, h / 206);
  const i0 = Math.floor(clamp(pos, 0, 9.999)), fr = ease(pos - i0);
  const zoomAt = (i) => CAM[i][0] * (labels ? (w < 460 && i < 6 ? 1.35 : 1) : i < 9 ? 0.8 : 1);
  const z = base * mix(zoomAt(i0), zoomAt(i0 + 1), fr), cy = mix(CAM[i0][1], CAM[i0 + 1][1], fr);
  const flip = clamp(pos - 8);                     // dicing, turning over, packaging
  const turn = Math.cos(Math.PI * ease(clamp((flip - 0.25) / 0.45))), pk = ease(clamp((flip - 0.7) / 0.3));
  const d = 8 * clamp(1 - flip * 5);               // depth of the oblique faces
  const half = mix(420, DIE, ease(clamp(flip * 4)));
  const siH = mix(220, THIN, ease(clamp(flip * 4)));
  const X = (x) => aw / 2 + x * z, Y = (y) => h / 2 + (y - cy) * z;
  const YF = (y) => Y(YC + (y - YC) * turn);       // height on screen after the die has turned
  const xl = -Math.min(half, aw / 2 / z + 12), xr = Math.min(half, aw / 2 / z + 12);

  g.save();
  g.beginPath(); g.rect(0, 0, aw, h); g.clip();
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b1424'); bg.addColorStop(1, '#070b13');
  g.fillStyle = bg; g.fillRect(0, 0, aw, h);

  const vgrad = (y0, y1, c) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); return q; };
  /** Box from height y (bottom) up by hh, with an oblique top and right face. */
  const box = (x, y, ww, hh, c, dd = d, flat = false) => {
    if (hh <= 0.01 || x > xr + 12 || x + ww < xl - 12) return;
    const a = X(x), b = X(x + ww), t = flat ? Y(y - hh) : YF(y - hh), bt = flat ? Y(y) : YF(y);
    if (dd > 0.2) {
      const dx = dd * z * 0.8, dy = -dd * z * 0.42;
      g.fillStyle = c[2]; g.beginPath(); g.moveTo(a, t); g.lineTo(a + dx, t + dy); g.lineTo(b + dx, t + dy); g.lineTo(b, t); g.fill();
      g.fillStyle = c[1]; g.beginPath(); g.moveTo(b, t); g.lineTo(b + dx, t + dy); g.lineTo(b + dx, bt + dy); g.lineTo(b, bt); g.fill();
    }
    g.fillStyle = vgrad(t, bt, c); g.fillRect(a, Math.min(t, bt), b - a, Math.abs(bt - t));
  };
  const each = (pitch, off, fn) => { for (let k = Math.floor((xl - off) / pitch); k * pitch + off < xr + pitch; k++) { const x = k * pitch + off; if (Math.abs(x) + pitch * 0.5 <= half) fn(x, k); } };

  // ---- package around the die (behind it) ----
  if (pk > 0) {
    g.globalAlpha = pk;
    const yt = 2 * YC - THIN - 9, yb = 2 * YC - Y_TIP;
    const dd = 7 * pk;
    each2(20, (x) => { // solder balls
      const bx = X(x), by = Y(yb + SUB + BALL * 0.75), r = BALL * z;
      const q = g.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.1, bx, by, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.45, '#c3ccd7'); q.addColorStop(1, '#69737f');
      g.fillStyle = q; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
    });
    oblique(-PKG, PKG, yt, yb, dd, C.mould);
    oblique(-PKG, PKG, yb, yb + SUB, dd, C.sub);
    g.fillStyle = C.cu[0];
    for (let x = -PKG + 8; x < PKG - 12; x += 20) { g.fillRect(X(x), Y(yb + 4), 13 * z, 1.8 * z); g.fillRect(X(x + 5), Y(yb + 5), 1.8 * z, 9 * z); g.fillRect(X(x), Y(yb + 12), 9 * z, 1.8 * z); }
    g.globalAlpha = 1;
  }
  function each2(step, fn) { for (let x = -PKG + 13; x <= PKG - 13 + 0.1; x += step) fn(x); }
  function oblique(x0, x1, y0, y1, dd, c) {
    const dx = dd * z * 0.8, dy = -dd * z * 0.42, a = X(x0), b = X(x1), t = Y(y0), bt = Y(y1);
    g.fillStyle = c[2]; g.beginPath(); g.moveTo(a, t); g.lineTo(a + dx, t + dy); g.lineTo(b + dx, t + dy); g.lineTo(b, t); g.fill();
    g.fillStyle = c[1]; g.beginPath(); g.moveTo(b, t); g.lineTo(b + dx, t + dy); g.lineTo(b + dx, bt + dy); g.lineTo(b, bt); g.fill();
    g.fillStyle = vgrad(t, bt, c); g.fillRect(a, t, b - a, bt - t);
  }

  // ---- silicon ----
  box(-half, siH, half * 2, siH, C.si);
  g.fillStyle = 'rgba(190,215,255,0.10)'; // a hint of the crystal lattice
  if (z > 1.4) each(5, 0, (x, k) => { for (let y = 4; y < Math.min(siH, 90); y += 5) { const yy = YF(y + (k & 1 ? 2.5 : 0)); if (yy > 0 && yy < h) g.fillRect(X(x), yy, 1.6, 1.6); } });

  // ---- deep holes, later filled ----
  const f4 = f(4), f6 = f(6);
  if (f4 > 0) each(PITCH, PITCH / 2, (x) => {
    const depth = 32 * f4;
    g.fillStyle = '#060a12'; g.fillRect(X(x - 1.9), Math.min(YF(0), YF(depth)), 3.8 * z, Math.abs(YF(depth) - YF(0)));
    g.fillStyle = 'rgba(150,185,235,0.35)'; g.fillRect(X(x - 1.9), Math.min(YF(0), YF(depth)), 0.5 * z, Math.abs(YF(depth) - YF(0)));
    if (f6 > 0) { g.globalAlpha = f6; g.fillStyle = '#c99a6a'; g.fillRect(X(x - 1.3), Math.min(YF(-1), YF(depth - 0.7)), 2.6 * z, Math.abs(YF(depth - 0.7) - YF(-1))); g.globalAlpha = 1; }
  });
  if (bad === 0 || bad === 1) particle(DEFECTS[bad]);

  // ---- film, then resist, then etched lines ----
  const f1 = f(1), f2 = f(2), f3 = f(3);
  const bridge = (y, hh, c) => box(LINE / 2, y, PITCH - LINE, hh, c, d);
  if (f6 > 0) box(-half, 0, half * 2, (FILM + 1) * f6, C.ild, d * f6);
  if (f1 > 0) {
    if (f3 < 1) { // the film between the lines goes down as the etch proceeds
      if (bad === 1 && f3 > 0) particle(DEFECTS[1]);
      g.globalAlpha = 1; box(-half, 0, half * 2, FILM * f1 * (1 - f3), C.film);
    }
    if (f3 > 0) { each(PITCH, 0, (x) => box(x - LINE / 2, 0, LINE, FILM, C.film)); if (bad === 2 || bad === 3) bridge(0, FILM * (bad === 2 ? 1 : 0.62), C.film); }
  }
  if (f2 > 0 && f3 < 1) {
    const rh = RES * Math.min(1, f2 * 2) * (1 - f3), open = clamp(f2 * 2 - 1);
    if (open < 1) { g.globalAlpha = 1 - open; box(-half, -FILM, half * 2, rh, C.resist); g.globalAlpha = 1; }
    if (open > 0) { g.globalAlpha = open; each(PITCH, 0, (x) => box(x - LINE / 2, -FILM, LINE, rh, C.resist)); if (bad === 2) bridge(-FILM, rh * 0.7, C.resist); g.globalAlpha = 1; }
  }
  if (bad === 1 && f3 < 0.5 && f1 > 0) particle(DEFECTS[1], 0.55);
  if (bad === 4 && f4 > 0.6) { g.fillStyle = '#ff9a6b'; g.fillRect(X(DX - 1.9), Math.min(YF(26), YF(32)), 3.8 * z, Math.abs(YF(32) - YF(26))); }

  // ---- copper wiring, built level by level ----
  if (f6 > 0) {
    const built = clamp(pos - 5) * LEVELS.length;
    const metalH = LEVELS.reduce((s0, l, k) => s0 + (l.h + l.v) * clamp(built - k), 0) + 3 * clamp(built - 4);
    box(-half, Y_M0, half * 2, metalH, C.ild);
    let y = Y_M0;
    LEVELS.forEach((l, k) => {
      const a = clamp(built - k); if (a <= 0) return;
      g.globalAlpha = a;
      each(l.p, k % 2 ? l.p * 0.3 : 0, (x, n) => {
        box(x - l.w / 2, y, l.w, l.h, C.cu, 0);
        if (l.v && (n * 7 + k * 3) % 3 !== 0) box(x - 1, y - l.h, 2, l.v, C.cu, 0);
      });
      if (k === 2 && bad === 6) box(-l.p / 2, y - l.h * 0.15, l.p * 2, l.h * 0.7, ['#ff9a6b', '#c9552f', '#ffb999'], 0);
      g.globalAlpha = 1;
      y -= l.h + l.v;
    });
  }

  // ---- the second wafer comes down and bonds ----
  const f7 = f(7);
  if (f7 > 0) {
    const up = -60 * (1 - f7);
    g.globalAlpha = clamp(f7 * 3);
    box(-half, Y_BOND + up, half * 2, TOP_METAL, C.ild);
    each(17, 0, (x) => { box(x - 4, Y_BOND + up, 8, 4, C.cu, 0); box(x - 1, Y_BOND - 4 + up, 2, 4, C.cu, 0); box(x - 6.5, Y_BOND - 8 + up, 13, 4.5, C.cu, 0); });
    each(17, 0, (x) => { const yy = YF(Y_BOND); g.fillStyle = C.cu[0]; g.fillRect(X(x - 4), Math.min(yy, YF(Y_BOND + 3)), 8 * z, 3 * z * Math.abs(turn)); });
    box(-half, Y_TOPSI + up, half * 2, TOP_SI, C.si2);
    each(51, 17, (x) => box(x - 1.6, Y_TOPSI + 6 + up, 3.2, TOP_SI + 6, C.cu, 0)); // through-silicon vias
    g.fillStyle = '#8ff0ff'; g.globalAlpha *= 0.75; g.fillRect(X(-half), YF(Y_BOND + up) - 0.8, half * 2 * z, 1.6);
    g.globalAlpha = 1;
    if (bad === 7 && f7 > 0.95) { const p = DEFECTS[7]; g.fillStyle = '#04070d'; g.beginPath(); g.ellipse(X(p.x), YF(p.y), 9 * z, 1.9 * z, 0, 0, 7); g.fill(); g.fillStyle = '#ff9a6b'; g.beginPath(); g.arc(X(p.x), YF(p.y), 1.6 * z, 0, 7); g.fill(); }
  }

  // ---- redistribution layer and copper pillars ----
  const f8 = f(8);
  if (f8 > 0) {
    const a = clamp(f8 * 2), b = clamp(f8 * 2 - 1);
    box(-half, Y_RDL, half * 2, RDL * a, C.poly);
    each(26, 13, (x) => { box(x - 9, Y_RDL - 3, 18, 3.4 * a, C.cu, 0); box(x - 2, Y_RDL - 6, 4, (RDL - 6) * a, C.cu, 0); });
    if (b > 0) {
      each(26, 13, (x) => box(x - 5, Y_PIL, 10, PILLAR * b, C.cu, d * 0.6));
      if (bad === 8) { g.fillStyle = '#d7dee7'; const y0 = YF(Y_PIL - PILLAR * b), y1 = YF(Y_TIP); g.fillRect(X(-13), Math.min(y0, y1), 26 * z, Math.abs(y1 - y0) * 0.8); }
      each(26, 13, (x) => { const y0 = YF(Y_PIL - PILLAR * b), rr = SOLDER * b * z, dir = Math.sign(turn) || 1; g.fillStyle = vgrad(y0 - rr * dir, y0, C.solder); g.beginPath(); g.ellipse(X(x), y0, 5.6 * z, Math.max(0.1, rr * Math.abs(turn)), 0, dir > 0 ? Math.PI : 0, dir > 0 ? 2 * Math.PI : Math.PI); g.fill(); });
    }
  }
  if (bad === 9 && flip > 0.7) {
    g.strokeStyle = '#ff6b8a'; g.lineWidth = Math.max(1.4, 0.7 * z); g.beginPath();
    [[0, 6], [-4, 9], [-6, 8], [-10, 13], [-12, 12], [-17, 19]].forEach(([dx, y], i) => (i ? g.lineTo(X(DIE + dx), YF(y)) : g.moveTo(X(DIE + dx), YF(y)))); g.stroke();
  }
  function particle(p, alpha = 1) {
    const r = p.r * z, x = X(p.x), y = YF(p.y);
    const q = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, '#ffd9c2'); q.addColorStop(0.5, '#ff8f6b'); q.addColorStop(1, '#a13d3d');
    g.globalAlpha = alpha; g.fillStyle = q; g.beginPath();
    for (let a = 0; a <= 24; a++) { const t = (a / 24) * 6.2832, k = r * (1 + 0.12 * Math.sin(3 * t + 1) + 0.06 * Math.sin(7 * t)); g.lineTo(x + k * Math.cos(t), y + k * Math.sin(t)); }
    g.fill(); g.globalAlpha = 1;
  }

  // ---- what the process tool does at this step ----
  const step = Math.round(pos), topY = [0, -FILM, -FILM - RES, -FILM, -FILM, -FILM, Y_BOND, Y_TOPSI - TOP_SI, Y_TIP][Math.min(step, 8)];
  if (act > 0.01 && step < 9) {
    g.globalAlpha = act;
    if (step === 1 || step === 6 || step === 8) {
      g.fillStyle = step === 1 ? '#8fdcf2' : '#ffc78f';
      for (let k = 0; k < 46; k++) { const x = ((k * 97) % 100) / 100, u = (time * 0.7 + ((k * 61) % 100) / 100) % 1; g.beginPath(); g.arc(x * aw, u * Y(topY), 2, 0, 7); g.fill(); }
    } else if (step === 2) { // the mask lets light through only over the gaps
      const ym = 26;
      each(PITCH, PITCH / 2, (x) => { const q = g.createLinearGradient(0, ym, 0, Y(-FILM)); q.addColorStop(0, 'rgba(190,140,255,0.75)'); q.addColorStop(1, 'rgba(190,140,255,0.15)'); g.fillStyle = q; g.fillRect(X(x - (PITCH - LINE) / 2), ym, (PITCH - LINE) * z, Y(-FILM) - ym); });
      g.fillStyle = '#c9d2de'; each(PITCH, 0, (x) => g.fillRect(X(x - LINE / 2), ym - 5, LINE * z, 8));
    } else if (step === 3 || step === 4) {
      g.strokeStyle = '#9fe8ff'; g.lineWidth = 2;
      each(PITCH, PITCH / 2, (x, k) => { for (let j = 0; j < 3; j++) { const u = (time * 1.6 + j / 3 + ((k * 37) % 10) / 10) % 1, y1 = u * Y(step === 4 ? 28 : 0); g.beginPath(); g.moveTo(X(x), y1 - 14); g.lineTo(X(x), y1); g.stroke(); } });
    }
    g.globalAlpha = 1;
  }

  // ---- the inspector's light sweeps the surface ----
  if (inspected && act < 0.6) {
    const a = (1 - act / 0.6) * (Math.abs(pos - step) < 0.02 ? 1 : 0), below = step >= 9;
    const sx = step === 5 && DEFECTS[bad] && bad < 5 ? X(DEFECTS[bad].x) + 3 * Math.sin(time * 9) // review parks on the flagged spot
      : aw / 2 + Math.sin(time * 0.9) * aw * (below ? 0.4 : 0.36), ys = below ? Y(2 * YC - Y_TIP + SUB + BALL * 1.6) : Y(topY);
    const src = below ? h : 0, r = step === 5 ? 5 : 26;
    if (a > 0 && Math.abs(ys - src) > 6) {
      g.globalAlpha = a; g.globalCompositeOperation = 'lighter';
      const q = g.createLinearGradient(0, src, 0, ys); q.addColorStop(0, 'rgba(95,211,255,0.10)'); q.addColorStop(1, 'rgba(95,211,255,0.55)');
      g.fillStyle = q; g.beginPath(); g.moveTo(sx - r * 2.4, src); g.lineTo(sx + r * 2.4, src); g.lineTo(sx + r * 0.5, ys); g.lineTo(sx - r * 0.5, ys); g.fill();
      const q2 = g.createRadialGradient(sx, ys, 0, sx, ys, r * 1.4); q2.addColorStop(0, 'rgba(200,245,255,0.95)'); q2.addColorStop(1, 'rgba(95,211,255,0)');
      g.fillStyle = q2; g.beginPath(); g.ellipse(sx, ys, r * 1.4, r * 0.6, 0, 0, 7); g.fill();
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
  }

  // ---- ring around the defect ----
  const D = DEFECTS[bad];
  if (D && pos > bad - 0.3 && labels) {
    const x = X(D.x), y = YF(typeof D.y === 'function' ? D.y(pos) : D.y), r = Math.max(11, D.r * z * 1.25) * (1 + 0.05 * Math.sin(time * 4));
    g.strokeStyle = '#ff6b8a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.font = `600 12.5px ${FONT}`; const tw = g.measureText(D.t).width;
    const narrow = w < 460, left = x > aw * 0.62;
    const tx = narrow ? Math.max(6, Math.min(aw - tw - 6, x - tw / 2)) : left ? Math.max(8, x - r - 26 - tw) : Math.min(aw - tw - 8, x + r + 26);
    const below = y < h * 0.42, ty = below ? Math.min(h - 14, y + r + 22) : Math.max(44, y - r - 14);
    g.beginPath();
    if (narrow) { g.moveTo(x, y + (below ? r : -r)); g.lineTo(x, below ? ty - 12 : ty + 5); } else { g.moveTo(x + (left ? -r : r) * 0.75, y + (below ? r : -r) * 0.68); g.lineTo(left ? tx + tw + 5 : tx - 5, ty - 4); }
    g.stroke();
    halo(g, D.t, tx, ty, '#ffb3c2', '#0a101b');
  }
  g.restore();

  // ---- layer names in the right column ----
  if (!labels) return;
  g.font = `${w < 460 ? 11.5 : 12}px ${FONT}`;
  const list = LABELS.filter((l) => pos >= l.from - 0.4 && pos <= (l.until ?? 99) && !(l.pkg && pk < 0.6))
    .map((l) => ({ ...l, sy: l.pkg ? Y(l.y(s)) : YF(l.y(s)) })).filter((l) => l.sy > 4 && l.sy < h - 4).sort((a, b) => a.sy - b.sy);
  let prev = 6;
  for (const l of list) { l.ty = Math.max(prev + 17, l.sy + 4); prev = l.ty; }
  let next = h - 6; // push back up when the column runs over the bottom
  for (const l of [...list].reverse()) { l.ty = Math.min(l.ty, next); next = l.ty - 17; }
  for (const l of list) {
    const ex = l.pkg || flip > 0.7 ? Math.min(aw - 2, X(l.pkg ? PKG - 4 : DIE - 4)) : aw - 2;
    g.strokeStyle = 'rgba(200,215,235,0.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(ex, l.sy); g.lineTo(aw + 2, l.sy); g.lineTo(aw + 10, l.ty - 4); g.stroke();
    g.fillStyle = l.c; g.fillRect(aw + 12, l.ty - 9, 8, 9);
    g.fillStyle = '#d5dbe4'; g.fillText(l.t, aw + (w < 460 ? 22 : 25), l.ty);
  }
}
