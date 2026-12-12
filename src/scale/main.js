import './style.css';
import { WAFER_R, DIE, ROW_H, PITCH, SI_SPACING, DEFECT, TOOLS, OFF, dieValid, floorplan, placeTarget, levelAt, fmtLen, fmtTime, fullWafer, analogy, hash2 } from './model.js';

const $ = (id) => document.getElementById(id);
const cv = $('view'), g = cv.getContext('2d');
const T = placeTarget();
const ZMAX = Math.log10(0.42), ZMIN = Math.log10(4e-9);
const state = { z: ZMAX, tool: 'none', ana: 'nl', playing: false };
const COL = { sram: '#24406e', logic: '#3b2f6b', analog: '#1f5a5a', io: '#5a4630' };

let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; draw();
}

function draw() {
  const F = 10 ** state.z; // view width in metres
  const s = W / F; // px per metre
  const cx = W * 0.42, cy = H * 0.5; // the target sits left of centre, clear of the readout
  const X = (x) => cx + (x - T.x) * s, Y = (y) => cy - (y - T.y) * s;
  const vx0 = T.x - cx / s, vx1 = T.x + (W - cx) / s, vy0 = T.y - (H - cy) / s, vy1 = T.y + cy / s;
  const rect = (x, y, w, h) => { // clipped to the view so canvas coordinates stay small
    const a = Math.max(x, vx0), b = Math.min(x + w, vx1), c = Math.max(y, vy0), d = Math.min(y + h, vy1);
    if (a >= b || c >= d) return false;
    g.fillRect(X(a), Y(d), (b - a) * s, (d - c) * s); return true;
  };
  const band = (v, lo, hi) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#07090d'; g.fillRect(0, 0, W, H);

  // block background at small scales: the block the defect sits in
  if (F < 3e-3) { g.globalAlpha = 1 - band(F, 1e-3, 3e-3); g.fillStyle = COL.logic; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }

  // wafer and dies
  const aw = band(Math.log10(F), -4.3, -3.3);
  if (aw > 0) {
    g.globalAlpha = aw;
    g.fillStyle = '#141b2b'; g.beginPath(); g.arc(X(0), Y(0), WAFER_R * s, 0, 7); g.fill();
    const ix0 = Math.floor((vx0 - OFF.x) / DIE.w), ix1 = Math.floor((vx1 - OFF.x) / DIE.w);
    const iy0 = Math.floor((vy0 - OFF.y) / DIE.h), iy1 = Math.floor((vy1 - OFF.y) / DIE.h);
    const dpx = DIE.w * s;
    for (let ix = Math.max(ix0, -16); ix <= Math.min(ix1, 16); ix++) for (let iy = Math.max(iy0, -14); iy <= Math.min(iy1, 14); iy++) {
      if (!dieValid(ix, iy)) continue;
      const x0 = OFF.x + ix * DIE.w, y0 = OFF.y + iy * DIE.h, sc = 80e-6;
      if (dpx < 40) { g.fillStyle = '#2a3a5c'; rect(x0 + sc, y0 + sc, DIE.w - 2 * sc, DIE.h - 2 * sc); continue; }
      for (const b of floorplan(ix, iy)) { g.fillStyle = COL[b.kind]; rect(x0 + b.x + sc, y0 + b.y + sc, b.w - (b.kind === 'io' ? 2 * sc : 0), b.h - (b.kind === 'io' ? 2 * sc : 0)); }
    }
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(X(0), Y(0), WAFER_R * s, 0, 7); g.stroke();
    g.globalAlpha = 1;
  }

  // standard-cell rows and cells
  const rowPx = ROW_H * s;
  const ar = band(rowPx, 2, 8) * (1 - band(Math.log10(F), -4.2, -3.6));
  if (ar > 0) {
    g.globalAlpha = ar;
    const r0 = Math.floor(vy0 / ROW_H), r1 = Math.floor(vy1 / ROW_H);
    for (let r = r0; r <= r1; r++) {
      g.fillStyle = r & 1 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
      rect(vx0, r * ROW_H, vx1 - vx0, ROW_H);
      g.fillStyle = 'rgba(255,179,92,0.35)'; rect(vx0, r * ROW_H, vx1 - vx0, ROW_H * 0.06); // power rail
      // cells: boundaries every 0.1–0.8 µm, hashed per row
      const CU = 0.1e-6;
      if (CU * s > 3) {
        const c0 = Math.floor(vx0 / CU), c1 = Math.floor(vx1 / CU);
        g.fillStyle = 'rgba(255,255,255,0.16)';
        for (let c = c0; c <= c1; c++) if (hash2(r, c) < 0.22) rect(c * CU, r * ROW_H, Math.max(1 / s, 4e-9), ROW_H);
      }
    }
    g.globalAlpha = 1;
  }

  // metal lines with cuts and vias
  const pitchPx = PITCH * s;
  const am = band(pitchPx, 2.5, 9);
  const atomPx = SI_SPACING * s;
  if (am > 0) {
    g.globalAlpha = am;
    const k0 = Math.floor(vy0 / PITCH), k1 = Math.floor(vy1 / PITCH), SEG = 0.4e-6;
    for (let k = k0; k <= k1; k++) {
      const y = k * PITCH - PITCH / 4, n0 = Math.floor(vx0 / SEG), n1 = Math.floor(vx1 / SEG);
      for (let n = n0; n <= n1; n++) {
        const cut = hash2(k, n, 7) < 0.55, cp = n * SEG + hash2(k, n, 9) * SEG, gap = 20e-9;
        g.fillStyle = atomPx > 6 ? 'rgba(200,140,90,0.18)' : '#b87a4b';
        if (cut) { rect(n * SEG, y, cp - n * SEG, PITCH / 2); rect(cp + gap, y, (n + 1) * SEG - cp - gap, PITCH / 2); }
        else rect(n * SEG, y, SEG, PITCH / 2);
        if (hash2(k, n, 11) < 0.3) { g.fillStyle = atomPx > 6 ? 'rgba(95,211,255,0.2)' : '#5fd3ff'; rect(cp - 30e-9, y + PITCH * 0.05, 12e-9, PITCH * 0.4); }
      }
    }
    g.globalAlpha = 1;
  }

  // atoms
  const aa = band(atomPx, 6, 14);
  if (aa > 0) {
    g.globalAlpha = aa;
    const i0 = Math.floor(vx0 / SI_SPACING), i1 = Math.ceil(vx1 / SI_SPACING), j0 = Math.floor(vy0 / SI_SPACING), j1 = Math.ceil(vy1 / SI_SPACING);
    const rr = Math.max(1, atomPx * 0.32);
    for (let j = j0; j <= j1; j++) {
      const y = j * SI_SPACING, ky = ((y + PITCH / 4) % PITCH + PITCH) % PITCH, metal = ky < PITCH / 2;
      g.fillStyle = metal ? '#d39a68' : '#8fa6d8';
      g.beginPath();
      for (let i = i0; i <= i1; i++) { const x = i * SI_SPACING; g.moveTo(X(x) + rr, Y(y)); g.arc(X(x), Y(y), rr, 0, 6.2832); }
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // the defect
  const dpx = DEFECT * s;
  if (dpx > 4) {
    g.fillStyle = `rgba(255,107,138,${dpx > 150 ? 0.35 : 0.9})`; g.beginPath(); g.arc(X(T.x), Y(T.y), dpx / 2, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke();
  }
  const ring = Math.max(dpx / 2 + 8, 14);
  const pulse = 1 + 0.15 * Math.sin(performance.now() / 300);
  g.strokeStyle = 'rgba(255,107,138,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(T.x), Y(T.y), ring * pulse, 0, 7); g.stroke();
  g.fillStyle = '#ff6b8a'; g.font = '600 12px "IBM Plex Mono", monospace';
  g.fillText(dpx > 4 ? '10 nm particle' : 'a 10 nm particle is here', X(T.x) + ring + 8, Y(T.y) + 4);

  // tool overlay: pixel grid and optical spot around the defect
  const tool = TOOLS[state.tool];
  if (tool) {
    const pp = tool.pixel * s;
    if (pp >= 5) {
      g.strokeStyle = 'rgba(95,211,255,0.35)'; g.lineWidth = 1; g.beginPath();
      const n = Math.min(12, Math.floor(Math.min(W, H) / pp / 2));
      const gx = Math.floor(T.x / tool.pixel) * tool.pixel, gy = Math.floor(T.y / tool.pixel) * tool.pixel;
      for (let i = -n; i <= n + 1; i++) {
        g.moveTo(X(gx + i * tool.pixel), Y(gy - n * tool.pixel)); g.lineTo(X(gx + i * tool.pixel), Y(gy + (n + 1) * tool.pixel));
        g.moveTo(X(gx - n * tool.pixel), Y(gy + i * tool.pixel)); g.lineTo(X(gx + (n + 1) * tool.pixel), Y(gy + i * tool.pixel));
      }
      g.stroke();
      g.strokeStyle = '#5fd3ff'; g.lineWidth = 2; g.strokeRect(X(gx), Y(gy + tool.pixel), pp, pp);
    }
    const sp = tool.spot * s;
    if (sp > 6) { g.strokeStyle = 'rgba(255,179,92,0.8)'; g.setLineDash([4, 4]); g.beginPath(); g.arc(X(T.x), Y(T.y), sp / 2, 0, 7); g.stroke(); g.setLineDash([]); }
  }

  // scale bar
  const target = F / 5, e = 10 ** Math.floor(Math.log10(target));
  const len = [1, 2, 5, 10].map((m) => m * e).filter((v) => v <= target).pop();
  g.fillStyle = '#fff'; g.fillRect(24, H - 120, len * s, 3);
  g.font = '12px "IBM Plex Mono", monospace'; g.fillText(fmtLen(len), 24, H - 128);
  readout(F);
}

function readout(F) {
  $('r-fov').textContent = fmtLen(F);
  $('r-level').textContent = levelAt(F);
  $('r-zoom').textContent = `× ${Math.round(0.42 / F).toLocaleString('en-US')}`;
  const tool = TOOLS[state.tool];
  const a = analogy(state.ana);
  $('r-ana').innerHTML = `If the wafer were as big as ${a.name}, the defect would be ${fmtLen(a.defect).replace(' mm', ' mm').replace(' µm', ' µm')} across: about ${a.thing}.`;
  if (tool) {
    const fw = fullWafer(tool);
    $('r-px').textContent = `${fmtLen(tool.pixel)} · spot ${fmtLen(tool.spot)}`;
    $('r-all').textContent = fw.px >= 1e15 ? `${(fw.px / 1e15).toFixed(1)} quadrillion` : `${(fw.px / 1e12).toFixed(1)} trillion`;
    $('r-time').textContent = fmtTime(fw.seconds);
    $('r-fill').textContent = `${Math.min(100, (Math.PI * (DEFECT / 2) ** 2) / tool.pixel ** 2 * 100).toFixed(tool.pixel > 20e-9 ? 1 : 0)} %`;
    $('tool-rows').classList.remove('hide');
  } else $('tool-rows').classList.add('hide');
}

// controls
const zoom = $('zoom');
zoom.min = ZMIN; zoom.max = ZMAX; zoom.step = 0.001; zoom.value = state.z;
zoom.addEventListener('input', () => { state.z = +zoom.value; state.playing = false; $('play').textContent = '▶ Dive'; draw(); });
cv.addEventListener('wheel', (e) => { e.preventDefault(); state.z = Math.min(ZMAX, Math.max(ZMIN, state.z + e.deltaY * 0.002)); zoom.value = state.z; draw(); }, { passive: false });
let touchD = 0;
cv.addEventListener('touchmove', (e) => {
  if (e.touches.length !== 2) return; e.preventDefault();
  const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  if (touchD) { state.z = Math.min(ZMAX, Math.max(ZMIN, state.z - Math.log10(d / touchD))); zoom.value = state.z; draw(); }
  touchD = d;
}, { passive: false });
cv.addEventListener('touchend', () => { touchD = 0; });
for (const name of ['tool', 'ana']) {
  const seg = document.querySelector(`[data-seg="${name}"]`);
  const sync = () => seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === state[name]));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[name] = b.dataset.v; sync(); draw(); });
  sync();
}
$('play').addEventListener('click', () => {
  state.playing = !state.playing;
  if (state.playing && state.z <= ZMIN + 0.01) state.z = ZMAX;
  $('play').textContent = state.playing ? '❚❚ Pause' : '▶ Dive';
});
let last = 0;
function tick(now) {
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  if (state.playing) {
    state.z -= dt * 0.55; // about 15 s from wafer to atoms
    if (state.z <= ZMIN) { state.z = ZMIN; state.playing = false; $('play').textContent = '▶ Dive'; }
    zoom.value = state.z;
  }
  draw();
  requestAnimationFrame(tick);
}
const q = new URLSearchParams(location.search);
if (q.has('z')) state.z = +q.get('z');
if (q.has('tool')) state.tool = q.get('tool');
zoom.value = state.z;
document.querySelectorAll('[data-seg="tool"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.tool));
addEventListener('resize', resize);
resize();
requestAnimationFrame(tick);
