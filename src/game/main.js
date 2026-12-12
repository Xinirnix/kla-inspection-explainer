import './style.css';
import { N, FOV, CLASSES, rng, makeCase, render, materialMap, reviewSeconds, OPT_FWHM_NM } from './model.js';

const $ = (id) => document.getElementById(id);
const ROUNDS = 12;
const state = { mode: 'optical', dose: 20, round: 0, answered: false, seed: (Date.now() & 0xffff) + 1, log: [] };
let R = rng(state.seed), cur = null;

function newCase() {
  cur = makeCase(R);
  state.answered = false;
  state.noise = Math.floor(R() * 1e6);
  draw();
}

function paint(canvas, img, { lo = 0, hi = 1, scale = 4 } = {}) {
  canvas.width = canvas.height = N * scale;
  const g = canvas.getContext('2d');
  const id = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = Math.max(0, Math.min(255, ((img[i] - lo) / (hi - lo)) * 255));
    id.data[i * 4] = v; id.data[i * 4 + 1] = v; id.data[i * 4 + 2] = Math.min(255, v * 1.04 + 4); id.data[i * 4 + 3] = 255;
  }
  const off = document.createElement('canvas'); off.width = off.height = N;
  off.getContext('2d').putImageData(id, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(off, 0, 0, N * scale, N * scale);
  return g;
}

function scaleBar(g, scale) {
  const nm = 50, px = (nm / FOV) * N * scale;
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(10, N * scale - 30, px + 16, 22);
  g.fillStyle = '#fff'; g.fillRect(18, N * scale - 16, px, 3);
  g.font = '11px "IBM Plex Mono", monospace'; g.fillText(`${nm} nm`, 18, N * scale - 20);
}

function draw() {
  const opt = state.mode === 'optical';
  const img = render(cur, { mode: state.mode, dose: state.dose, noiseSeed: state.noise });
  const g = paint($('img'), img, opt ? { lo: 0.1, hi: 0.9 } : { lo: 0.05, hi: 1.4 });
  scaleBar(g, 4);
  g.font = '600 12px "IBM Plex Mono", monospace'; g.fillStyle = opt ? '#ffb35c' : '#5fd3ff';
  g.fillText(opt ? 'OPTICAL · DIFFERENCE IMAGE' : `E-BEAM REVIEW · ${state.dose} e⁻/px`, 12, 20);
  if (opt) { g.strokeStyle = 'rgba(255,179,92,0.6)'; g.strokeRect(N * 2 - 40, N * 2 - 40, 80, 80); }

  // reference: the design (what the pattern should be), shown after answering
  const ref = $('truth');
  if (state.answered) {
    const m = materialMap(cur, true), base = materialMap(cur, false);
    const tg = paint(ref, m.map((v, i) => 0.2 + 0.35 * Math.min(v, 1) + 0.4 * Math.max(0, v - 1)), { scale: 2 });
    const id = tg.getImageData(0, 0, N * 2, N * 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (Math.abs(m[j * N + i] - base[j * N + i]) < 0.25) continue;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((j * 2 + b) * N * 2 + i * 2 + a) * 4; id.data[k] = 255; id.data[k + 1] = 107; id.data[k + 2] = 138; }
    }
    tg.putImageData(id, 0, 0);
    ref.parentElement.classList.remove('hide');
  } else ref.parentElement.classList.add('hide');

  $('round').textContent = `Defect ${Math.min(state.round + 1, ROUNDS)} of ${ROUNDS}`;
  $('v-dose').textContent = `${state.dose} electrons per pixel · ${reviewSeconds('sem', state.dose).toFixed(1)} s per defect`;
  $('dose-ctl').classList.toggle('off', opt);
  document.querySelectorAll('[data-seg="mode"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.mode));
  document.querySelectorAll('#bins button').forEach((b) => {
    b.disabled = state.answered;
    b.classList.toggle('truth', state.answered && b.dataset.v === cur.cls);
    b.classList.toggle('wrong', state.answered && b.dataset.v === state.pick && state.pick !== cur.cls);
  });
  $('next').disabled = !state.answered;
  $('next').textContent = state.round + 1 >= ROUNDS ? 'See score' : 'Next defect →';
  score();
}

function answer(pick) {
  if (state.answered) return;
  state.answered = true; state.pick = pick;
  const truth = CLASSES.find((c) => c.id === cur.cls), said = CLASSES.find((c) => c.id === pick);
  const ok = pick === cur.cls;
  state.log.push({ truth: cur.cls, pick, ok, mode: state.mode, t: reviewSeconds(state.mode, state.dose), escape: truth.killer && !said.killer, falseKill: !truth.killer && said.killer });
  const why = ok ? 'Right.' : `It was a <b>${truth.name.toLowerCase()}</b>.`;
  let extra = truth.hint;
  if (state.mode === 'optical') extra += ` The optics blur everything below about ${OPT_FWHM_NM} nm into one spot, so the inspector knows <i>where</i> and roughly <i>how strong</i>, but rarely <i>what</i>. That is why fabs send a sample to e-beam review.`;
  else if (state.dose < 8) extra += ' At this dose the image is mostly shot noise. More electrons per pixel cost review time.';
  if (truth.killer && !said.killer) extra = `<span class="bad">Escape:</span> you binned a killer as nuisance, so it never reaches the yield engineer. ${extra}`;
  if (!truth.killer && said.killer) extra = `<span class="hot">False kill:</span> a nuisance flagged as killer costs review time and can trigger a needless lot hold. ${extra}`;
  $('feedback').innerHTML = `<b class="${ok ? 'good' : 'bad'}">${why}</b> ${extra}`;
  draw();
}

function score() {
  const L = state.log;
  const by = (m) => L.filter((x) => x.mode === m);
  const line = (m) => { const a = by(m); return a.length ? `${a.filter((x) => x.ok).length} of ${a.length}` : '—'; };
  $('s-opt').textContent = line('optical');
  $('s-sem').textContent = line('sem');
  $('s-esc').textContent = L.filter((x) => x.escape).length;
  $('s-fk').textContent = L.filter((x) => x.falseKill).length;
  $('s-time').textContent = `${L.reduce((a, x) => a + x.t, 0).toFixed(0)} s`;
  $('hist').innerHTML = L.map((x) => `<span class="${x.ok ? 'ok' : 'no'} ${x.mode}" title="${x.truth} → ${x.pick}">${x.mode === 'optical' ? 'O' : 'E'}</span>`).join('');
}

function next() {
  state.round++;
  $('feedback').innerHTML = '';
  if (state.round >= ROUNDS) return finish();
  newCase();
}

function finish() {
  const L = state.log, acc = (a) => (a.length ? Math.round((100 * a.filter((x) => x.ok).length) / a.length) : null);
  const o = acc(L.filter((x) => x.mode === 'optical')), e = acc(L.filter((x) => x.mode === 'sem'));
  const parts = [];
  if (o !== null) parts.push(`${o} % right on optical images`);
  if (e !== null) parts.push(`${e} % right with e-beam review`);
  $('feedback').innerHTML = `<b>Done:</b> ${parts.join(', ')}. ${L.filter((x) => x.escape).length} killer(s) escaped. Five classes means 20 % by guessing. ${o !== null && e !== null ? (e > o ? 'Review resolves what the optics cannot, at a cost in seconds per defect, which is why only a sample of what the inspector flags gets reviewed.' : 'Try more rounds: on average the e-beam image wins clearly.') : 'Play again with the other image to compare.'} <button id="again" class="mini">Play again</button>`;
  $('again').onclick = () => { state.round = 0; state.log = []; state.seed++; R = rng(state.seed); $('feedback').innerHTML = ''; newCase(); };
  $('next').disabled = true;
}

// controls
$('bins').innerHTML = CLASSES.map((c) => `<button data-v="${c.id}"><b>${c.name}</b><span>${c.killer ? 'killer' : 'not a killer'}</span></button>`).join('');
$('bins').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) answer(b.dataset.v); });
document.querySelector('[data-seg="mode"]').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || state.answered) return; state.mode = b.dataset.v; draw();
});
$('dose').value = state.dose;
$('dose').addEventListener('input', (e) => { state.dose = +e.target.value; draw(); });
$('next').addEventListener('click', next);
window.addEventListener('keydown', (e) => {
  const k = +e.key; if (k >= 1 && k <= CLASSES.length) answer(CLASSES[k - 1].id);
  if (e.key === 'Enter' && state.answered) next();
  if (e.key === 'm' && !state.answered) { state.mode = state.mode === 'optical' ? 'sem' : 'optical'; draw(); }
});
newCase();
