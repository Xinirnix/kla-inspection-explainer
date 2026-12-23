import './style.css';
import { WAFER_R, DIE, ROW_H, PITCH, SI_SPACING, DEFECT, TOOLS, OFF, LEVELS, dieValid, floorplan, placeTarget, levelAt, fmtLen, fmtTime, fullWafer, analogy, hash2 } from './model.js';

const $ = (id) => document.getElementById(id);
const cv = $('view'), g = cv.getContext('2d');
const T = placeTarget();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ZMIN = Math.log10(8e-9);
let ZMAX = Math.log10(0.42); // set in resize() so the whole wafer fits the free area
const state = { z: ZMAX, goal: ZMAX, speed: 10, tool: 'none', ana: 'nl', playing: false };
const COL = { sram: '#2c5590', logic: '#51418f', analog: '#2a7470', io: '#6e5638' };
const band = (v, lo, hi) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
const smooth = (f) => f * f * (3 - 2 * f);
const clampZ = (z) => Math.min(ZMAX, Math.max(ZMIN, z));

const ring = document.createElement('div'); ring.className = 'ring'; document.body.appendChild(ring);
const plans = new Map();
const plan = (ix, iy) => { const k = ix * 100 + iy; if (!plans.has(k)) plans.set(k, floorplan(ix, iy)); return plans.get(k); };

// a shaded ball, drawn once per colour, for atoms and the particle
const sprites = {};
function ball(c0, c1, c2) {
  const k = c0 + c2; if (sprites[k]) return sprites[k];
  const s = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d');
  const r = q.createRadialGradient(23, 20, 2, 32, 32, 31); r.addColorStop(0, c0); r.addColorStop(0.45, c1); r.addColorStop(1, c2);
  q.fillStyle = r; q.beginPath(); q.arc(32, 32, 31, 0, 7); q.fill(); return (sprites[k] = s);
}

let W = 0, H = 0, dpr = 1, free = { x0: 0, x1: 0, y0: 0, y1: 0 }, dirty = true;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const box = (q) => document.querySelector(q).getBoundingClientRect();
  document.documentElement.style.setProperty('--controls-h', `${box('.controls').height}px`);
  const phone = W <= 900;
  free = phone ? { x0: 0, x1: W, y0: box('.story-title').bottom, y1: box('.readout').top } : { x0: 196, x1: box('.readout').left, y0: 0, y1: box('.controls').top };
  const atTop = state.goal >= ZMAX - 1e-3;
  ZMAX = Math.log10((W * 2 * WAFER_R) / (0.95 * Math.min(free.x1 - free.x0, free.y1 - free.y0)));
  $('zoom').min = ZMIN; $('zoom').max = ZMAX;
  if (atTop) { state.goal = ZMAX; state.z = ZMAX; }
  dirty = true;
}

function draw() {
  const F = 10 ** state.z;        // view width in metres
  const s = W / F;                // px per metre
  const cx = (free.x0 + free.x1) / 2, cy = (free.y0 + free.y1) / 2;
  // zoomed out the wafer is centred; while diving the defect moves to the centre
  const k = smooth(band(state.z, Math.log10(0.05), ZMAX)), ox = T.x * (1 - k), oy = T.y * (1 - k);
  const X = (x) => cx + (x - ox) * s, Y = (y) => cy - (y - oy) * s;
  const vx0 = ox - cx / s, vx1 = ox + (W - cx) / s, vy0 = oy - (H - cy) / s, vy1 = oy + cy / s;
  const rect = (x, y, w, h) => { // clipped to the view so canvas coordinates stay small
    const a = Math.max(x, vx0), b = Math.min(x + w, vx1), c = Math.max(y, vy0), d = Math.min(y + h, vy1);
    if (a >= b || c >= d) return false;
    g.fillRect(X(a), Y(d), (b - a) * s, (d - c) * s); return true;
  };
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#060910'; g.fillRect(0, 0, W, H);

  // the block the defect sits in fills the view at small scales
  if (F < 3e-3) { g.globalAlpha = 1 - band(F, 1e-3, 3e-3); g.fillStyle = '#322a5c'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }

  // ---- wafer and dies ----
  const aw = band(Math.log10(F), -4.3, -3.3);
  if (aw > 0) {
    g.globalAlpha = aw;
    const R = WAFER_R * s, wx = X(0), wy = Y(0);
    if (F > 0.02) {
      g.save(); g.shadowColor = 'rgba(80,140,230,0.35)'; g.shadowBlur = 50; g.fillStyle = '#23304a'; g.beginPath(); g.arc(wx, wy, R, 0, 7); g.fill(); g.restore();
      const q = g.createLinearGradient(wx - R, wy - R, wx + R, wy + R); q.addColorStop(0, '#5a6f95'); q.addColorStop(0.5, '#2a374f'); q.addColorStop(1, '#46557a');
      g.fillStyle = q; g.beginPath(); g.arc(wx, wy, R, 0, 7); g.fill();
      g.fillStyle = '#060910'; g.beginPath(); g.arc(wx, wy + R, 0.0016 * s, 0, 7); g.fill(); // alignment notch
    } else { g.fillStyle = '#2f3c55'; g.fillRect(0, 0, W, H); }
    const ix0 = Math.floor((vx0 - OFF.x) / DIE.w), ix1 = Math.floor((vx1 - OFF.x) / DIE.w);
    const iy0 = Math.floor((vy0 - OFF.y) / DIE.h), iy1 = Math.floor((vy1 - OFF.y) / DIE.h);
    const dpx = DIE.w * s, sc = 80e-6, edge = Math.max(sc, 0.7 / s);
    for (let ix = Math.max(ix0, -16); ix <= Math.min(ix1, 16); ix++) for (let iy = Math.max(iy0, -14); iy <= Math.min(iy1, 14); iy++) {
      if (!dieValid(ix, iy)) continue;
      const x0 = OFF.x + ix * DIE.w, y0 = OFF.y + iy * DIE.h, t = band(dpx, 14, 40);
      if (t < 1) { g.fillStyle = '#3a3f7a'; rect(x0 + edge, y0 + edge, DIE.w - 2 * edge, DIE.h - 2 * edge); }
      if (dpx >= 14) { g.globalAlpha = aw * t; for (const b of plan(ix, iy)) { const io = b.kind === 'io' ? edge : 0; g.fillStyle = COL[b.kind]; rect(x0 + b.x + io, y0 + b.y + io, b.w - 2 * io, b.h - 2 * io); } g.globalAlpha = aw; }
    }
    if (F > 0.02 && g.createConicGradient) { // thin-film colours, as on a real patterned wafer
      g.save(); g.beginPath(); g.arc(wx, wy, R, 0, 7); g.clip(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = aw * 0.5 * band(F, 0.02, 0.12);
      const q = g.createConicGradient(0.7, wx, wy);
      ['#66d4ff', '#7a5cff', '#ff7ab8', '#ffc46b', '#6bffc2', '#66d4ff', '#4a5dff', '#ff8a7a', '#ffe08a', '#66d4ff'].forEach((c, i) => q.addColorStop(i / 9, c));
      g.fillStyle = q; g.fillRect(wx - R, wy - R, 2 * R, 2 * R); g.restore();
    }
    g.globalAlpha = aw;
    if (F > 0.02) { g.strokeStyle = 'rgba(215,230,255,0.75)'; g.lineWidth = 1.5; g.beginPath(); g.arc(wx, wy, R, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
  }

  // ---- texture between the block and the cell scale: tiles of circuitry at three sizes ----
  if (F < 0.02 && F > 2e-6) for (const [size, n] of [[160e-6, 1], [32e-6, 2], [6.4e-6, 3]]) {
    const px = size * s, a = band(px, 5, 26) * (1 - band(px, 300, 900));
    if (a <= 0) continue;
    const tx = (T.x - T.block.w * 0.41), ty = T.y - T.block.h * 0.57; // only inside the defect's own block
    const a0 = Math.max(Math.floor(vx0 / size), Math.floor(tx / size)), a1 = Math.min(Math.floor(vx1 / size), Math.floor((tx + T.block.w) / size));
    const b0 = Math.max(Math.floor(vy0 / size), Math.floor(ty / size)), b1 = Math.min(Math.floor(vy1 / size), Math.floor((ty + T.block.h) / size));
    for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) {
      const h = hash2(i, j, n); g.globalAlpha = a * (0.06 + 0.3 * h);
      g.fillStyle = h < 0.4 ? '#8a7be0' : h < 0.75 ? '#1b1738' : '#5fa0e8';
      const x = Math.max(tx, i * size + size * 0.05), y = Math.max(ty, j * size + size * 0.07);
      rect(x, y, Math.min(tx + T.block.w, (i + 0.95) * size) - x, Math.min(ty + T.block.h, (j + 0.93) * size) - y);
    }
    g.globalAlpha = 1;
  }

  // ---- standard-cell rows and cells ----
  const rowPx = ROW_H * s, pitchPx = PITCH * s, atomPx = SI_SPACING * s;
  const am = band(pitchPx, 6, 18), ar = band(rowPx, 2, 9);
  if (ar > 0 && am < 1) {
    const CU = 0.1e-6, r0 = Math.floor(vy0 / ROW_H), r1 = Math.floor(vy1 / ROW_H), c0 = Math.floor(vx0 / CU) - 9, c1 = Math.floor(vx1 / CU);
    for (let r = r0; r <= r1; r++) {
      if (CU * s > 1.6) {
        let from = c0;
        for (let c = c0 + 1; c <= c1 + 1; c++) if (c > c1 || hash2(r, c) < 0.22) {
          const h = hash2(r, from, 5); g.globalAlpha = ar;
          g.fillStyle = ['#4a3f86', '#3a4f92', '#5b4a9c', '#2f5f8a', '#3a3270', '#6a5bb0'][Math.floor(h * 6)];
          rect(from * CU + 6e-9, r * ROW_H + ROW_H * 0.1, (c - from) * CU - 12e-9, ROW_H * 0.8); from = c;
        }
      }
      g.globalAlpha = ar; g.fillStyle = 'rgba(12,10,30,0.8)'; rect(vx0, r * ROW_H - ROW_H * 0.08, vx1 - vx0, ROW_H * 0.16);
      g.fillStyle = 'rgba(255,190,120,0.8)'; rect(vx0, r * ROW_H - ROW_H * 0.035, vx1 - vx0, ROW_H * 0.07); // power rail
    }
    g.globalAlpha = 1;
  }

  // ---- metal lines with cuts and vias ----
  const aa = band(atomPx, 6, 11);
  if (am > 0 && aa < 1) {
    g.globalAlpha = am; g.fillStyle = '#131a2b'; g.fillRect(0, 0, W, H);
    const k0 = Math.floor(vy0 / PITCH), k1 = Math.ceil(vy1 / PITCH), SEG = 0.4e-6, hh = PITCH / 2;
    for (let kk = k0; kk <= k1; kk++) {
      const y = kk * PITCH - PITCH / 4, yt = Y(y + hh), yb = Y(y), n0 = Math.floor(vx0 / SEG), n1 = Math.floor(vx1 / SEG);
      const q = g.createLinearGradient(0, yt, 0, yb); q.addColorStop(0, '#ffd2a0'); q.addColorStop(0.18, '#e59a5c'); q.addColorStop(0.75, '#b56a35'); q.addColorStop(1, '#7c4320');
      for (let n = n0; n <= n1; n++) {
        const cut = hash2(kk, n, 7) < 0.55 && !(Math.abs(n * SEG + hash2(kk, n, 9) * SEG - T.x) < 60e-9), cp = n * SEG + hash2(kk, n, 9) * SEG, gap = 20e-9;
        g.fillStyle = q;
        if (cut) { rect(n * SEG, y, cp - n * SEG, hh); rect(cp + gap, y, (n + 1) * SEG - cp - gap, hh); } else rect(n * SEG, y, SEG, hh);
        if (hash2(kk, n, 11) < 0.5) { g.fillStyle = '#4d2a18'; rect(cp - 33e-9, y + hh * 0.08, 13e-9, hh * 0.84); g.fillStyle = '#ffe3c4'; rect(cp - 31.5e-9, y + hh * 0.2, 10e-9, hh * 0.6); }
      }
    }
    g.globalAlpha = 1;
  }

  // ---- atoms ----
  const dpx = DEFECT * s, tx = X(T.x), ty = Y(T.y);
  if (aa > 0) {
    g.globalAlpha = aa; g.fillStyle = '#0a0f1c'; g.fillRect(0, 0, W, H);
    const i0 = Math.floor(vx0 / SI_SPACING), i1 = Math.ceil(vx1 / SI_SPACING), j0 = Math.floor(vy0 / SI_SPACING), j1 = Math.ceil(vy1 / SI_SPACING), r = atomPx * 0.47;
    const cu = ball('#ffe6cc', '#d98a4e', '#5e2f14'), si = ball('#dfe9ff', '#6f8fd0', '#23345e');
    for (let j = j0; j <= j1; j++) {
      const y = j * SI_SPACING, ky = ((y + PITCH / 4) % PITCH + PITCH) % PITCH, im = ky < PITCH / 2 ? cu : si, yy = Y(y);
      for (let i = i0; i <= i1; i++) g.drawImage(im, X(i * SI_SPACING) - r, yy - r, 2 * r, 2 * r);
    }
    g.globalAlpha = 1;
  }

  // ---- the particle: one lump, and up close a cluster of atoms ----
  const lump = (a) => 1 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a);
  if (dpx > 3) {
    const r = dpx / 2, q = g.createRadialGradient(tx - r * 0.35, ty - r * 0.4, r * 0.05, tx, ty, r * 1.1);
    q.addColorStop(0, '#ffd3dc'); q.addColorStop(0.45, '#ff6b8a'); q.addColorStop(1, '#8c2340');
    g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = r * 0.4; g.shadowOffsetY = r * 0.12; g.fillStyle = q; g.beginPath();
    for (let i = 0; i <= 60; i++) { const a = (i / 60) * 6.2832, p = r * lump(a); g.lineTo(tx + p * Math.cos(a), ty + p * Math.sin(a)); }
    g.fill(); g.restore();
    if (aa > 0) {
      g.globalAlpha = aa; const im = ball('#ffe3e9', '#ff7f9b', '#8c2340'), step = atomPx * 0.95, n = Math.ceil(r / step) + 1, rr = step * 0.56;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = (i + (j & 1) * 0.5) * step, y = j * step * 0.87; if (Math.hypot(x, y) < (r - rr * 0.5) * lump(Math.atan2(y, x))) g.drawImage(im, tx + x - rr, ty + y - rr, 2 * rr, 2 * rr); }
      g.globalAlpha = 1;
    }
  }
  const small = dpx < 26;
  ring.style.display = small ? '' : 'none'; ring.style.transform = `translate(${tx}px, ${ty}px)`;
  const text = (t, x, y, c = '#fff', align = 'left') => { g.font = '600 13px Inter, system-ui, sans-serif'; g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(6,9,16,0.85)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); g.textAlign = 'left'; };
  const lab = Math.max(24, dpx * 0.56 + 14);
  if (dpx < 0.36 * W) text(dpx > 3 ? '10 nm particle' : 'the defect is here', tx + lab, ty + 5, '#ffc2ce');
  else text('10 nm particle', tx, ty - dpx / 2 - 14, '#ffc2ce', 'center');

  // ---- tool overlay: pixel grid and optical spot around the defect ----
  const tool = TOOLS[state.tool];
  if (tool) {
    const pp = tool.pixel * s;
    if (pp >= 5) {
      const n = Math.min(8, Math.ceil(Math.max(W, H) / pp / 2)), P = tool.pixel, gx = Math.floor(T.x / P) * P, gy = Math.floor(T.y / P) * P;
      g.strokeStyle = 'rgba(140,225,255,0.5)'; g.lineWidth = 1; g.beginPath();
      for (let i = -n; i <= n + 1; i++) {
        g.moveTo(X(gx + i * P), Y(gy - n * P)); g.lineTo(X(gx + i * P), Y(gy + (n + 1) * P));
        g.moveTo(X(gx - n * P), Y(gy + i * P)); g.lineTo(X(gx + (n + 1) * P), Y(gy + i * P));
      }
      g.stroke();
      g.strokeStyle = '#5fd3ff'; g.lineWidth = 3; g.fillStyle = 'rgba(95,211,255,0.18)'; g.fillRect(X(gx), Y(gy + P), pp, pp); g.strokeRect(X(gx), Y(gy + P), pp, pp);
      if (pp > 14) text(`one pixel, ${fmtLen(P)}`, X(gx) + pp / 2, Y(gy) + 20, '#a9e7ff', 'center');
    }
    const sp = tool.spot * s;
    if (sp > 12 && tool.spot > tool.pixel) {
      g.strokeStyle = '#ffb35c'; g.lineWidth = 2; g.setLineDash([7, 5]); g.beginPath(); g.arc(tx, ty, sp / 2, 0, 7); g.stroke(); g.setLineDash([]);
      if (sp > 60 && sp < H * 0.9) text(`blur of the optics, ${fmtLen(tool.spot)}`, tx, ty - sp / 2 - 10, '#ffd3a1', 'center');
    }
  }

  scaleBar(F, s);
  readout(F);
}

const LIKE = [[0.1, 'a hand wide'], [0.01, 'a fingernail'], [1e-3, 'a pinhead'], [1e-4, 'a thick hair'], [8e-6, 'a red blood cell'], [1e-6, 'a bacterium'], [1e-7, 'a virus'], [8e-9, 'a cell membrane'], [2e-9, 'a DNA strand']];
function scaleBar(F, s) {
  const target = (F * Math.min(220, W * 0.38)) / W, e = 10 ** Math.floor(Math.log10(target));
  const len = [1, 2, 5, 10].map((m) => m * e).filter((v) => v <= target).pop(), px = len * s;
  const x = W > 900 ? 30 : 14, y = free.y1 - 24;
  const like = LIKE.find(([v]) => Math.abs(Math.log(v / len)) < 0.5);
  g.font = '600 14px "IBM Plex Mono", monospace';
  const t = fmtLen(len), tw = g.measureText(t).width;
  g.font = '12.5px Inter, system-ui, sans-serif';
  const extra = like ? `about ${like[1]}` : '', w = Math.max(px, tw + (extra ? 10 + g.measureText(extra).width : 0));
  g.fillStyle = 'rgba(6,9,16,0.78)'; g.beginPath(); g.roundRect(x - 10, y - 30, w + 20, 44, 8); g.fill();
  g.fillStyle = '#b6bfcc'; if (extra) g.fillText(extra, x + tw + 10, y - 11);
  g.fillStyle = '#fff'; g.font = '600 14px "IBM Plex Mono", monospace'; g.fillText(t, x, y - 11);
  g.fillRect(x, y, px, 3); g.fillRect(x, y - 4, 2, 11); g.fillRect(x + px - 2, y - 4, 2, 11);
}

function readout(F) {
  const L = levelAt(F);
  $('r-fov').textContent = fmtLen(F);
  $('r-level').textContent = L.title; $('r-about').textContent = L.about;
  const zf = 10 ** (ZMAX - state.z);
  $('r-zoom').textContent = $('v-zoom').textContent = `× ${zf < 10 ? zf.toFixed(1) : (+zf.toPrecision(3)).toLocaleString('en-US')}`;
  $('zoom').setAttribute('aria-valuetext', `${L.name}, view ${fmtLen(F)} wide`);
  document.querySelectorAll('#ladder button').forEach((b, i) => { const on = LEVELS[i] === L; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  document.body.classList.toggle('wide-view', L === LEVELS[0]);
}
function panels() { // the parts that depend on the buttons only
  const tool = TOOLS[state.tool], a = analogy(state.ana);
  $('r-ana').textContent = `If the wafer were as big as ${a.name}, the defect would be ${fmtLen(a.defect)} across: about ${a.thing}.`;
  $('tool-rows').classList.toggle('hide', !tool); document.body.classList.toggle('with-tool', !!tool);
  if (tool) {
    const fw = fullWafer(tool), fill = Math.min(100, ((Math.PI * (DEFECT / 2) ** 2) / tool.pixel ** 2) * 100);
    $('r-tool').textContent = tool.name;
    $('r-px').textContent = fmtLen(tool.pixel); $('r-spot').textContent = fmtLen(tool.spot);
    $('r-all').textContent = fw.px >= 1e15 ? `${(fw.px / 1e15).toFixed(1)} quadrillion` : `${(fw.px / 1e12).toFixed(1)} trillion`;
    $('r-time').textContent = fmtTime(fw.seconds);
    $('r-fill').textContent = fill >= 100 ? 'all of it' : `${fill.toFixed(1)} %`;
  }
  requestAnimationFrame(resize);
}

// ---------- controls ----------
const zoom = $('zoom'); zoom.step = 0.001;
function setPlay(v) { state.playing = v; $('play').textContent = v ? '❚❚ Pause' : '▶ Dive'; }
function glide(z, speed = 10) { setPlay(false); state.goal = clampZ(z); state.speed = speed; if (calm) state.z = state.goal; dirty = true; }
const jump = (z) => glide(z, 3.2);
$('ladder').innerHTML = LEVELS.map((l) => `<button>${l.name}<span>${l.size}</span></button>`).join('');
$('ladder').addEventListener('click', (e) => {
  const i = [...$('ladder').children].indexOf(e.target.closest('button')); if (i < 0) return;
  jump(i ? Math.log10(LEVELS[i].F * (W < 600 ? [0, 0.6, 0.6, 0.33, 0.6, 0.4][i] : 1)) : ZMAX);
});
zoom.addEventListener('input', () => { glide(+zoom.value, 18); });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); // lines or pages to pixels
  glide(state.goal + Math.max(-160, Math.min(160, px)) * (e.ctrlKey ? 0.008 : 0.0022)); // ctrl+wheel is a trackpad pinch
}, { passive: false });
const touch = new Map(); let gap = 0, tapped = 0;
cv.addEventListener('pointerdown', (e) => { touch.set(e.pointerId, e); cv.setPointerCapture(e.pointerId); gap = 0; });
cv.addEventListener('pointermove', (e) => {
  if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, e);
  if (touch.size !== 2) return;
  const [a, b] = [...touch.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  if (gap) { glide(state.goal - Math.log10(d / gap) * 1.5, 25); } gap = d;
});
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => { touch.delete(e.pointerId); gap = 0; });
cv.addEventListener('pointerup', (e) => { // double click or double tap zooms in one decade
  if (touch.size) return; if (e.timeStamp - tapped < 320) { glide(state.goal - 1, 5); tapped = 0; } else tapped = e.timeStamp;
});
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, a, summary') || e.ctrlKey || e.metaKey) return;
  if (['+', '=', 'ArrowDown', 'ArrowRight'].includes(e.key)) glide(state.goal - 0.25);
  if (['-', 'ArrowUp', 'ArrowLeft'].includes(e.key)) glide(state.goal + 0.25);
});
for (const name of ['tool', 'ana']) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.v === state[name]); b.setAttribute('aria-pressed', b.dataset.v === state[name]); });
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; sync(); panels();
    // a pixel that is too small or too big to see says nothing: go where it can be seen
    const tool = TOOLS[state.tool], pp = tool && (tool.pixel * W) / 10 ** state.goal;
    if (name === 'tool' && tool && (pp < 14 || pp > 260)) jump(Math.log10((tool.pixel * W) / 76));
    dirty = true;
  });
}
$('play').addEventListener('click', () => { if (!state.playing && state.z <= ZMIN + 0.05) state.z = state.goal = ZMAX; setPlay(!state.playing); });

let last = 0;
function tick(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  if (state.playing) {
    // slow down at each level so there is time to look
    const near = Math.min(...LEVELS.slice(1).map((l) => Math.abs(state.z - Math.log10(l.F))));
    state.z = state.goal = clampZ(state.z - dt * (0.22 + 0.65 * Math.min(1, near / 0.4)));
    if (state.z <= ZMIN) setPlay(false);
    dirty = true;
  } else if (state.z !== state.goal) {
    const d = state.goal - state.z, step = d * (1 - Math.exp(-dt * state.speed));
    state.z = Math.abs(d) < 5e-4 ? state.goal : state.z + Math.sign(d) * Math.min(Math.abs(step), dt * 4.5); dirty = true;
  }
  if (dirty) { dirty = false; draw(); if (document.activeElement !== zoom || state.playing) zoom.value = state.z; }
  requestAnimationFrame(tick);
}
const q = new URLSearchParams(location.search);
if (q.has('tool') && q.get('tool') in TOOLS) state.tool = q.get('tool');
document.querySelectorAll('[data-seg="tool"] button, [data-seg="ana"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.tool || b.dataset.v === state.ana));
panels(); resize();
state.z = state.goal = q.has('z') && Number.isFinite(+q.get('z')) ? clampZ(+q.get('z')) : ZMAX;
addEventListener('resize', resize);
document.fonts?.ready.then(resize);
requestAnimationFrame(tick);
