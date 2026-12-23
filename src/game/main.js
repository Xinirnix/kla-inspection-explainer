import './style.css';
import { N, FOV, CLASSES, rng, makeCase, render, materialMap, reviewSeconds, OPT_FWHM_NM } from './model.js';

const $ = (id) => document.getElementById(id);
const ROUNDS = 12;
const state = { mode: 'optical', dose: 20, round: 0, answered: false, done: false, seed: (Date.now() & 0xffff) + 1, log: [], streak: 0, bestStreak: 0, points: 0 };
let R = rng(state.seed), cur = null, spots = [];

// one deck per game: every class at least twice, so all five turn up
function deck() {
  const ids = CLASSES.map((c) => c.id), d = [...ids, ...ids];
  while (d.length < ROUNDS) d.push(ids[Math.floor(R() * ids.length)]);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
let cards = [];
function start() {
  Object.assign(state, { round: 0, answered: false, done: false, log: [], streak: 0, bestStreak: 0, points: 0, mode: 'optical' });
  cards = deck();
  spots = cards.map(() => { const r = Math.sqrt(R()) * 0.86, a = R() * 6.283; return [r * Math.cos(a), r * Math.sin(a)]; });
  $('end').hidden = true; $('board').hidden = false; $('board').style.display = '';
  newCase();
}
function newCase() {
  cur = makeCase(R, cards[state.round]);
  cur.noise = Math.floor(R() * 1e6);
  cur.reviewDose = 0; // highest e-beam dose spent on this defect; 0 = judged from the optical image only
  state.answered = false; state.pick = null; state.mode = 'optical';
  $('feedback').innerHTML = '<p>Look at the image, then choose. You can switch to e-beam review first.</p>';
  $('view').className = 'view';
  draw();
}

function paint(canvas, img, { lo = 0, hi = 1, scale = 4, tint = 1.04 } = {}) {
  canvas.width = canvas.height = N * scale;
  const g = canvas.getContext('2d'), id = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = Math.max(0, Math.min(255, ((img[i] - lo) / (hi - lo)) * 255));
    id.data[i * 4] = v; id.data[i * 4 + 1] = v; id.data[i * 4 + 2] = Math.min(255, v * tint + 4); id.data[i * 4 + 3] = 255;
  }
  const off = document.createElement('canvas'); off.width = off.height = N;
  off.getContext('2d').putImageData(id, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(off, 0, 0, N * scale, N * scale);
  return g;
}
const LINE = [104, 150, 196], GAP = [16, 24, 40], BAD = [255, 107, 138], GONE = [255, 179, 92];
/** The case drawn as clean geometry: pattern in blue, extra material in red, missing material in orange. */
function paintTruth(canvas, c, scale = 4, crop = 1) {
  const S = N * scale; canvas.width = canvas.height = S;
  const g = canvas.getContext('2d'), m = materialMap(c, true), b = materialMap(c, false), id = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = Math.min(1, b[i]), d = Math.min(1, Math.abs(m[i] - b[i])), t = m[i] > b[i] ? BAD : GONE;
    for (let k = 0; k < 3; k++) { const base = GAP[k] + (LINE[k] - GAP[k]) * v; id.data[i * 4 + k] = base + (t[k] - base) * d; }
    id.data[i * 4 + 3] = 255;
  }
  const off = document.createElement('canvas'); off.width = off.height = N; off.getContext('2d').putImageData(id, 0, 0);
  g.imageSmoothingQuality = 'high';
  const q = N * crop, o = (N - q) / 2; g.drawImage(off, o, o, q, q, 0, 0, S, S);
  return g;
}

function scaleBar(g, S) {
  const nm = 50, px = (nm / FOV) * S;
  g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(12, S - 44, px + 20, 32);
  g.fillStyle = '#fff'; g.fillRect(22, S - 22, px, 4);
  g.font = '600 15px "IBM Plex Mono", monospace'; g.fillText(`${nm} nm`, 22, S - 28);
}
const tag = (g, t, c) => { g.font = '600 15px "IBM Plex Mono", monospace'; const w = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(10, 10, w + 18, 27); g.fillStyle = c; g.fillText(t, 19, 29); };

function draw() {
  const { mode } = state, S = N * 4;
  let g;
  if (mode === 'truth') { g = paintTruth($('img'), cur); tag(g, 'TRUE GEOMETRY', '#fff'); } else if (mode === 'optical') {
    g = paint($('img'), render(cur, { mode, noiseSeed: cur.noise }), { lo: 0.2, hi: 0.8 });
    // the inspector's flag: corner brackets around the reported spot
    g.strokeStyle = 'rgba(255,179,92,0.95)'; g.lineWidth = 2.5; const a = S / 2 - 118, b = S / 2 + 118, k = 26;
    for (const [x, y, sx, sy] of [[a, a, 1, 1], [b, a, -1, 1], [a, b, 1, -1], [b, b, -1, -1]]) { g.beginPath(); g.moveTo(x + sx * k, y); g.lineTo(x, y); g.lineTo(x, y + sy * k); g.stroke(); }
    tag(g, 'OPTICAL · DIFFERENCE IMAGE', '#ffb35c');
  } else {
    if (!state.answered) cur.reviewDose = Math.max(cur.reviewDose, state.dose);
    g = paint($('img'), render(cur, { mode, dose: state.dose, noiseSeed: cur.noise }), { lo: 0.05, hi: 1.4 });
    tag(g, `E-BEAM · ${state.dose} e⁻/px`, '#5fd3ff');
  }
  scaleBar(g, S);

  document.body.classList.toggle('answered', state.answered);
  $('round').textContent = `Defect ${state.round + 1} of ${ROUNDS}`;
  $('v-dose').textContent = `${state.dose} e⁻ per pixel · ${reviewSeconds('sem', state.dose).toFixed(1)} s`;
  $('cost').textContent = `${reviewSeconds('sem', state.dose).toFixed(1)} s`;
  document.querySelectorAll('[data-seg="mode"] button').forEach((b) => {
    b.classList.toggle('on', b.dataset.v === mode); b.setAttribute('aria-pressed', b.dataset.v === mode);
    if (b.dataset.v === 'truth') b.disabled = !state.answered;
  });
  document.querySelectorAll('#bins button').forEach((b) => {
    b.disabled = state.answered;
    b.classList.toggle('truth', state.answered && b.dataset.v === cur.cls);
    b.classList.toggle('wrong', state.answered && b.dataset.v === state.pick && state.pick !== cur.cls);
  });
  $('q').textContent = state.answered ? (state.pick === cur.cls ? 'Right!' : 'Not quite') : 'What is it?';
  $('next').hidden = !state.answered;
  $('next').textContent = state.round + 1 >= ROUNDS ? 'See your result' : 'Next defect →';
  hud(); wafer();
}

function answer(pick) {
  if (state.answered || state.done) return;
  state.answered = true; state.pick = pick;
  const truth = CLASSES.find((c) => c.id === cur.cls), said = CLASSES.find((c) => c.id === pick);
  const ok = pick === cur.cls, sem = cur.reviewDose > 0, t = sem ? reviewSeconds('sem', cur.reviewDose) : 0;
  const escape = truth.killer && !said.killer, falseKill = !truth.killer && said.killer;
  const pts = Math.round((ok ? 100 + Math.min(100, 20 * state.streak) + (sem ? 0 : 100) : 0) - 5 * t - (escape ? 100 : 0));
  state.points += pts;
  state.streak = ok ? state.streak + 1 : 0; state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.log.push({ c: cur, truth: cur.cls, pick, ok, mode: sem ? 'sem' : 'optical', t, escape, falseKill });
  let html = `<p><b class="${ok ? 'good' : 'bad'}">${ok ? `${truth.name}.` : `It was a ${truth.name.toLowerCase()}.`}</b> ${truth.hint}</p>`;
  if (escape) html += '<p><b class="bad">Escape.</b> You called a killer a nuisance, so nobody will look into it.</p>';
  else if (falseKill) html += '<p><b class="hot">False kill.</b> A harmless spot costs an engineer time and can hold a lot for nothing.</p>';
  else if (!sem) html += `<p>${ok ? 'Good call, but partly luck.' : 'That is no surprise.'} The optics blur everything below about ${OPT_FWHM_NM} nm into one spot. They show where the defect is, rarely what it is.</p>`;
  else if (!ok && cur.reviewDose < 8) html += '<p>At this dose the image is mostly shot noise. More electrons show more, and take longer.</p>';
  $('feedback').innerHTML = html;
  $('view').className = `view ${ok ? 'ok' : 'no'}`;
  const pop = $('pop'); pop.textContent = `${pts >= 0 ? '+' : '−'}${Math.abs(pts)}`; pop.className = 'pop'; void pop.offsetWidth; pop.className = `pop go${ok ? '' : ' bad'}`;
  if (ok) { const b = $('h-streak-box'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  state.mode = 'truth';
  draw();
  $('next').focus({ preventScroll: true });
}

function hud() {
  const L = state.log;
  $('h-score').textContent = state.points.toLocaleString('en-US');
  $('h-streak').textContent = state.streak ? `×${state.streak}` : '0';
  $('h-streak-box').classList.toggle('hot', state.streak >= 3);
  $('h-esc').textContent = L.filter((x) => x.escape).length;
  $('h-time').textContent = `${(L.reduce((a, x) => a + x.t, 0) + (!state.answered && !state.done && cur.reviewDose ? reviewSeconds('sem', cur.reviewDose) : 0)).toFixed(0)} s`;
  $('dots').innerHTML = cards.map((_, i) => { const x = L[i]; return `<li class="${x ? (x.ok ? 'ok' : 'no') : ''}${i === state.round && !state.done ? ' now' : ''}" aria-label="defect ${i + 1}${x ? (x.ok ? ', right' : ', wrong') : ''}">${x ? (x.ok ? '✓' : '✗') : i + 1}</li>`; }).join('');
}

function wafer() {
  const cv = $('wafer'), d = 2, s = 118, c = s / 2, r = c - 3; cv.width = cv.height = s * d;
  const g = cv.getContext('2d'); g.scale(d, d);
  const q = g.createLinearGradient(0, 0, s, s); q.addColorStop(0, '#36527f'); q.addColorStop(0.5, '#22345a'); q.addColorStop(1, '#4a3f78');
  g.save(); g.beginPath(); g.arc(c, c, r, 0, 7); g.clip(); g.fillStyle = q; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(5,9,18,0.55)'; g.lineWidth = 1; g.beginPath(); for (let k = 5; k < s; k += 9) { g.moveTo(k, 0); g.lineTo(k, s); g.moveTo(0, k); g.lineTo(s, k); } g.stroke(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke();
  spots.forEach(([x, y], i) => {
    const e = state.log[i]; g.fillStyle = e ? (e.ok ? '#6dffb0' : '#ff6b8a') : '#ffd9a8';
    g.beginPath(); g.arc(c + x * r, c + y * r, 3.4, 0, 7); g.fill();
    if (i === state.round) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(c + x * r, c + y * r, 7.5, 0, 7); g.stroke(); }
  });
}

function next() {
  if (!state.answered || state.done) return;
  if (state.round + 1 >= ROUNDS) return finish();
  state.round++;
  newCase();
  if (matchMedia('(max-width: 900px)').matches) document.querySelector('.hud').scrollIntoView({ block: 'start' });
}

function finish() {
  state.done = true;
  document.body.classList.remove('answered');
  const L = state.log, of = (m) => L.filter((x) => x.mode === m), right = (a) => a.filter((x) => x.ok).length;
  const o = of('optical'), e = of('sem'), n = right(L);
  let best = 0; try { best = +localStorage.getItem('spot-best') || 0; if (state.points > best) localStorage.setItem('spot-best', state.points); } catch { /* storage may be blocked */ }
  const meter = (name, a) => `<div class="meter"><span>${name}<b>${a.length ? `${right(a)} of ${a.length} right` : 'not used'}</b></span><i><u style="width:${a.length ? (100 * right(a)) / a.length : 0}%"></u></i></div>`;
  const esc = L.filter((x) => x.escape).length;
  const lesson = !o.length ? 'You reviewed every spot. That works for 12, but a real scan can flag thousands. Try some from the optical image.'
    : !e.length ? 'You used only the optical image. Five classes means about one in five by guessing. Try again with e-beam review.'
      : right(e) / e.length > right(o) / o.length ? 'Review resolves what the optics cannot, but costs seconds per defect. That is why fabs review only a sample of the flagged spots.'
        : 'The optical image did well for you this time. Over many games, e-beam review wins clearly.';
  $('board').style.display = 'none';
  const end = $('end'); end.hidden = false;
  end.innerHTML = `<h2 tabindex="-1">${n} of ${ROUNDS} right, ${state.points.toLocaleString('en-US')} points${state.points > best ? ' <span class="good">· new best</span>' : best > 0 ? ` · best ${best.toLocaleString('en-US')}` : ''}</h2>
    <p>Longest streak ${state.bestStreak}. ${esc ? `${esc} killer${esc > 1 ? 's' : ''} escaped.` : 'No killer escaped.'} ${lesson}</p>
    <div class="two">${meter('Optical only', o)}${meter('With e-beam review', e)}</div>
    <div class="shots">${L.map((x, i) => `<figure class="${x.ok ? '' : 'no'}"><canvas data-i="${i}"></canvas>${x.ok ? '✓' : '✗'} ${name(x.truth)}<small>${x.ok ? (x.mode === 'sem' ? 'after e-beam review' : 'from optical only') : `you said ${name(x.pick).toLowerCase()}`}</small></figure>`).join('')}</div>
    <button id="again">Play again</button>`;
  end.querySelectorAll('canvas').forEach((cv) => paintTruth(cv, L[+cv.dataset.i].c, 2, 0.7));
  hud();
  $('again').onclick = () => { start(); document.querySelector('.hud').scrollIntoView({ block: 'nearest' }); };
  end.querySelector('h2').focus({ preventScroll: true });
  document.querySelector('.hud').scrollIntoView({ block: 'start' });
}
const name = (id) => CLASSES.find((c) => c.id === id).name;

// controls
const SAY = { bridge: 'extra material joins two lines', break: 'a line is cut', particle: 'a blob lies on the pattern', missing: 'a hole did not open', nuisance: 'real, but harmless' };
$('bins').innerHTML = CLASSES.map((c, i) => `<button data-v="${c.id}"><canvas aria-hidden="true"></canvas><span>${c.name}<span>${SAY[c.id]}</span></span><kbd>${i + 1}</kbd></button>`).join('');
document.querySelectorAll('#bins canvas').forEach((cv, i) => { // a clean example of each class, from the same geometry model
  const c = makeCase(rng(21 + i), CLASSES[i].id);
  Object.assign(c, { dx: 0, dy: 0, vertical: true, phase: 0 });
  if (c.cls === 'nuisance') Object.assign(c, { pattern: 'lines', pitch: 32, cd: 16, size: 6, len: 34 });
  if (c.cls === 'particle') Object.assign(c, { pattern: 'lines', pitch: 32, cd: 16, size: 34 });
  paintTruth(cv, c, 1, 0.42);
});
$('bins').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) answer(b.dataset.v); });
const setMode = (m) => { if (m === 'truth' && !state.answered) return; state.mode = m; draw(); };
document.querySelector('[data-seg="mode"]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) setMode(b.dataset.v); });
$('dose').value = state.dose;
$('dose').addEventListener('input', (e) => { state.dose = +e.target.value; draw(); });
$('next').addEventListener('click', next);
window.addEventListener('keydown', (e) => {
  if (state.done || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = +e.key; if (k >= 1 && k <= CLASSES.length) answer(CLASSES[k - 1].id);
  if (e.key === 'Enter' && state.answered && !e.target.closest('button, a, summary')) next();
  if (e.key.toLowerCase() === 'm') setMode(state.mode === 'optical' ? 'sem' : 'optical');
});
start();
