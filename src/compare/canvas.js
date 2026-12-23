// Small helpers for the 2D pages (compare, journey, history): crisp canvas sizing, text with a
// dark halo, and one shared tooltip.

export const FONT = '"IBM Plex Mono", ui-monospace, monospace';

/** Size a canvas to its CSS width at device resolution; returns [ctx, width]. */
export function fit(cv, h) {
  const w = Math.max(200, cv.clientWidth), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.height = `${h}px`; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = `12px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  return [g, w];
}

/** Text with a halo in the surface colour, so it stays readable over marks. */
export function halo(g, text, x, y, color = '#c9d0da', back = '#0c1016') {
  g.save();
  g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = back; g.strokeText(text, x, y);
  g.fillStyle = color; g.fillText(text, x, y);
  g.restore();
}

export function roundTop(g, x, y, w, h, r = 4) {
  const q = Math.min(r, w / 2, Math.abs(h));
  g.beginPath(); g.roundRect(x, y, w, h, h >= 0 ? [q, q, 0, 0] : 0); g.fill();
}

let tip;
/** Show the tooltip near a client position. `lines`: [value, label] pairs, first one is the lead. */
export function showTip(cx, cy, title, lines = [], color) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
  tip.replaceChildren();
  const h = document.createElement('b'); h.textContent = title;
  if (color) h.style.borderLeft = `3px solid ${color}`, h.style.paddingLeft = '6px';
  tip.appendChild(h);
  for (const [v, l] of lines) {
    const p = document.createElement('p'), s = document.createElement('strong');
    s.textContent = v; p.append(s, ` ${l}`); tip.appendChild(p);
  }
  tip.classList.add('on');
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, cx + 14))}px`;
  tip.style.top = `${cy - r.height - 12 < 8 ? cy + 18 : cy - r.height - 12}px`;
}
export function hideTip() { tip?.classList.remove('on'); }
