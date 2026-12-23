import './style.css';
import { STEPS, excursion, lineYield } from './model.js';
import { drawSection } from './xsec.js';
import { fit, halo, roundTop, showTip, hideTip } from '../compare/canvas.js';

const $ = (id) => document.getElementById(id);
// pages that exist on this site (a tool whose page is not built yet is shown without a link)
const LIVE = new Set(Object.keys(import.meta.glob('../*/meta.js')).map((p) => p.split('/')[1]));
const state = { sel: 3, bad: 3, inspected: STEPS.map((s, i) => [0, 2, 3, 6, 8, 10].includes(i)), sample: 25, rate: 20 };
// review and final inspection are checks, not process tools: they cannot print defects
const BREAKABLE = STEPS.map((s) => s.key !== 'review' && s.key !== 'final');
const DOES = [
  'A polished disc of single-crystal silicon. A particle left here can spoil every layer that lands on top of it.',
  'A thin film grows or settles over the whole wafer. It must be even, smooth and free of particles.',
  'Resist is coated on and exposed through a mask with 13.5 nm light. After develop, resist stays only where lines must be.',
  'Plasma removes the film where no resist protects it. The resist is then stripped and the lines remain.',
  'Deep, narrow holes are etched far below the surface. Little light comes back from the bottom, so defects hide there.',
  'Nothing is added. Flagged spots are imaged at high resolution to say what each defect is.',
  'Copper wires and vias are built level by level, and each level is polished flat (CMP). This loop takes the most time.',
  'A second wafer is bonded face to face, copper pad on copper pad. It is then thinned to reach the vias inside.',
  'A redistribution layer fans the wiring out. Copper pillars with solder caps become the contacts.',
  'The wafer is cut into dies. Each good die is turned over, soldered to a substrate and covered with mould.',
  'The finished package is checked on every face, including the height of each solder ball.',
];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function buildFlow() {
  $('flow').innerHTML = STEPS.map((s, i) => `
    <div class="step" data-i="${i}">
      <button class="name" title="show the cross-section after this step"><canvas aria-hidden="true"></canvas><span>${i + 1}. ${s.label}</span></button>
      <span class="flag"></span>
      <div class="acts">
        <button class="insp" aria-pressed="false" aria-label="Inspect after step ${i + 1}, ${s.label}">Inspect</button>
        ${BREAKABLE[i] ? `<button class="brk" aria-pressed="false" aria-label="Break the process tool at step ${i + 1}, ${s.label}">Break</button>` : ''}
      </div>
    </div>`).join('');
  $('flow').querySelectorAll('.step').forEach((el) => {
    const i = +el.dataset.i;
    el.querySelector('.name').addEventListener('click', () => { go(i); $('xsec').getBoundingClientRect().top < 0 && $('xsec').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); });
    el.querySelector('.insp').addEventListener('click', () => toggleInspect(i));
    el.querySelector('.brk')?.addEventListener('click', () => { state.bad = i; go(i); });
  });
}
const toggleInspect = (i) => { state.inspected[i] = !state.inspected[i]; update(); };
function thumbs() {
  document.querySelectorAll('.step canvas').forEach((cv, i) => {
    const h = cv.clientHeight || 52, [g, w] = fitThumb(cv, h);
    drawSection(g, { w, h, pos: i, labels: false });
  });
}
function fitThumb(cv, h) {
  const w = cv.clientWidth || 90, dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = w * dpr; cv.height = h * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return [g, w];
}

// ---------- the cross-section: `pos` glides to the chosen step, or is scrubbed by hand ----------
let pos = state.sel, playing = false, hold = 0, arrived = -9, scrubbing = false;
function go(i) { state.sel = Math.min(STEPS.length - 1, Math.max(0, i)); scrubbing = false; if (calm) pos = state.sel; update(); }
function section(t) {
  const cv = $('xsec'), h = cv.clientWidth < 560 ? 310 : Math.round(Math.min(440, cv.clientWidth * 0.52));
  const [g, w] = fit(cv, h);
  const moving = Math.abs(pos - Math.round(pos)) > 0.01, shows = [1, 2, 3, 4, 6, 8].includes(state.sel);
  const ins = state.inspected[state.sel] || state.sel === 5;
  // the process plays first, then the inspector looks at the result
  const act = calm || !shows ? 0 : moving ? 1 : ins ? Math.max(0, Math.min(1, 1.8 - (t - arrived))) : 1;
  drawSection(g, { w, h, pos, bad: state.bad, time: calm ? 1.2 : t, inspected: ins, act });
}
let last = 0, visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe($('xsec'));
function frame(ms) {
  const t = ms / 1000, dt = Math.min(0.05, t - last); last = t;
  if (!scrubbing) {
    const gap = state.sel - pos;
    if (Math.abs(gap) > 1e-3) {
      pos += Math.sign(gap) * Math.min(Math.abs(gap), dt * Math.max(0.75, Math.abs(gap) * 1.6));
      arrived = t; $('pos').value = pos;
    } else if (playing) {
      hold += dt;
      if (hold > 2.6) { hold = 0; if (state.sel < STEPS.length - 1) go(state.sel + 1); else setPlay(false); }
    }
  }
  if (visible && !calm) section(t);
  requestAnimationFrame(frame);
}
function setPlay(v) {
  playing = v; hold = v ? 9 : 0; // the first move follows at once
  $('play').textContent = v ? '❚❚ Pause' : '▶ Build it';
}
$('play').addEventListener('click', () => { if (!playing && state.sel === STEPS.length - 1) { go(0); pos = 0; } setPlay(!playing); });
$('prev').addEventListener('click', () => { setPlay(false); go(state.sel - 1); });
$('next').addEventListener('click', () => { setPlay(false); go(state.sel + 1); });
$('pos').addEventListener('input', (e) => {
  setPlay(false); scrubbing = true; pos = +e.target.value; arrived = last;
  const s = Math.round(pos); if (s !== state.sel) { state.sel = s; } update();
});
$('pos').addEventListener('change', () => { scrubbing = false; if (calm) { pos = state.sel; update(); } });
$('x-insp').addEventListener('click', () => toggleInspect(state.sel));
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, button, a, summary') || document.querySelector('dialog[open]')) return;
  if (e.key === 'ArrowRight') { setPlay(false); go(state.sel + 1); }
  if (e.key === 'ArrowLeft') { setPlay(false); go(state.sel - 1); }
});

// ---------- cost of the excursion, by where it is first found ----------
const cfg = () => ({ bad: state.bad, sample: state.sample / 100, rate: state.rate });
const money = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1)}M` : `$${Math.round(v / 1000)}k`);
const span = (h) => (h > 48 ? `${(h / 24).toFixed(1)} days` : `${h.toFixed(0)} h`);
let bars = [];
function drawCost(ex) {
  const cv = $('cost'), h = 230, [g, w] = fit(cv, h);
  const found = STEPS.map((_, i) => (i < state.bad ? null : excursion({ ...cfg(), inspected: STEPS.map((__, k) => k === i) })));
  const all = [...found, excursion({ ...cfg(), inspected: STEPS.map(() => false) })];
  const top = Math.max(...all.filter(Boolean).map((e) => e.cost)) * 1.12;
  const L = 52, B = h - 40, T = 14, slot = (w - L - 4) / all.length;
  const e = 10 ** Math.floor(Math.log10(top / 3)), step = [1, 2, 5, 10].map((m) => m * e).find((s) => top / s <= 5);
  for (let v = 0; v <= top; v += step) {
    const y = B - (v / top) * (B - T);
    g.strokeStyle = v ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y); g.lineTo(w - 4, y); g.stroke();
    g.fillStyle = '#9aa4b3'; g.textAlign = 'right'; g.fillText(v ? `$${+(v / 1e6).toPrecision(3)}M` : '$0', L - 6, y + 4);
  }
  g.textAlign = 'center'; bars = [];
  all.forEach((c, i) => {
    const x = L + (i + 0.5) * slot, test = i === STEPS.length;
    g.fillStyle = c ? '#c9d0da' : '#6b7482'; g.fillText(test ? (w < 420 ? 'T' : 'test') : String(i + 1), x, B + 17);
    if (!c) return;
    const on = test ? ex.det < 0 : i === ex.det, bw = Math.min(26, slot - 5), hh = Math.max(2, (c.cost / top) * (B - T));
    g.fillStyle = on ? (i === state.bad ? '#6dffb0' : '#ffb35c') : 'rgba(255,107,138,0.5)';
    roundTop(g, x - bw / 2, B - hh, bw, hh);
    bars.push({ x, c, i, test });
    if (on || test) { const t = money(c.cost), tw = g.measureText(t).width; halo(g, t, Math.min(w - tw / 2 - 2, x), B - hh - 6, '#fff', '#0d1118'); }
  });
  g.fillStyle = '#9aa4b3'; g.fillText(w < 420 ? 'step where it is found (T: electrical test)' : 'step where the problem is first found (test = electrical test after packaging)', L + (w - L) / 2, h - 6);
  g.textAlign = 'left';
  $('table').innerHTML = `<table><thead><tr><th>First found at</th><th>Time to notice</th><th>Wafers</th><th>Scrap</th></tr></thead><tbody>${bars.map((b) => `<tr><td>${b.test ? 'electrical test' : `${b.i + 1}. ${STEPS[b.i].label}`}</td><td>${span(b.c.hours)}</td><td>${Math.round(b.c.wafers).toLocaleString('en-US')}</td><td>${money(b.c.cost)}</td></tr>`).join('')}</tbody></table>`;
}
for (const ev of ['pointermove', 'pointerdown']) $('cost').addEventListener(ev, (e) => {
  const x = e.clientX - $('cost').getBoundingClientRect().left, b = bars.reduce((a, c) => (!a || Math.abs(c.x - x) < Math.abs(a.x - x) ? c : a), null);
  if (!b || Math.abs(b.x - x) > 40) return hideTip();
  showTip(e.clientX, e.clientY, b.test ? 'Found at electrical test' : `Found at step ${b.i + 1}, ${STEPS[b.i].label}`, [[money(b.c.cost), 'scrapped'], [Math.round(b.c.wafers).toLocaleString('en-US'), 'wafers exposed'], [span(b.c.hours), 'to notice']]);
});
$('cost').addEventListener('pointerleave', hideTip);

function update() {
  const ex = excursion({ ...cfg(), inspected: state.inspected });
  const end = ex.det < 0 ? STEPS.length - 1 : ex.det;
  document.querySelectorAll('.step').forEach((el, i) => {
    el.classList.toggle('sel', i === state.sel);
    el.classList.toggle('bad', i === state.bad);
    el.classList.toggle('det', i === ex.det);
    el.classList.toggle('lost', i >= state.bad && i <= end && i !== ex.det);
    el.querySelector('.flag').textContent = i === ex.det ? (i === state.bad ? 'Broken, caught here' : 'Caught here') : i === state.bad ? 'Broken' : '';
    const ins = el.querySelector('.insp');
    ins.classList.toggle('on', state.inspected[i]); ins.setAttribute('aria-pressed', state.inspected[i]);
    ins.textContent = state.inspected[i] ? '✓ Inspect' : 'Inspect';
    const brk = el.querySelector('.brk');
    if (brk) { brk.classList.toggle('on', i === state.bad); brk.setAttribute('aria-pressed', i === state.bad); brk.textContent = i === state.bad ? '✗ Broken' : 'Break'; }
  });
  const S = STEPS[state.sel], on = state.inspected[state.sel];
  $('x-n').textContent = `Step ${state.sel + 1} of ${STEPS.length}`;
  $('x-title').textContent = S.label;
  $('x-do').textContent = DOES[state.sel];
  $('xsec').setAttribute('aria-label', `Chip cross-section after step ${state.sel + 1}, ${S.label}. ${DOES[state.sel]}`);
  $('pos').setAttribute('aria-valuetext', `step ${state.sel + 1}, ${S.label}`);
  if (!scrubbing && calm) { $('pos').value = pos; }
  $('prev').disabled = state.sel === 0; $('next').disabled = state.sel === STEPS.length - 1;
  $('tools').innerHTML = S.tools.map((t) => {
    const slug = t.href.replace(/\.\.\/|\//g, '');
    return `<li>${LIVE.has(slug) ? `<a href="${t.href}">${t.name}</a>` : `<b>${t.name}</b>`}<span>${t.what}</span></li>`;
  }).join('');
  $('x-insp').textContent = on ? '✓ Inspection on after this step' : 'No inspection here. Add one';
  $('x-insp').classList.toggle('on', on); $('x-insp').setAttribute('aria-pressed', on);
  if (calm) section(0);
  $('v-sample').textContent = `${state.sample} %`;
  $('v-rate').textContent = `${state.rate} wafers/h`;
  $('r-time').textContent = span(ex.hours);
  $('r-waf').textContent = Math.round(ex.wafers).toLocaleString('en-US');
  $('r-cost').textContent = money(ex.cost);
  $('r-cost').className = ex.cost > 5e6 ? 'bad' : 'good';
  $('r-yield').textContent = `${(lineYield({ inspected: state.inspected }) * 100).toFixed(1)} %`;
  drawCost(ex);
  $('story').innerHTML = `The tool at <b class="r">step ${state.bad + 1}, ${STEPS[state.bad].label}</b> goes bad. `
    + (ex.det < 0 ? 'No inspection follows it, so the problem shows up only at <b class="r">electrical test after packaging</b>'
      : ex.det === state.bad ? 'It is <b class="g">caught at the same step</b>'
        : `The first inspection after it is at <b class="r">step ${ex.det + 1}, ${STEPS[ex.det].label}</b>`)
    + `, <b>${span(ex.hours)}</b> later. <b>${Math.round(ex.wafers).toLocaleString('en-US')} wafers</b> are lost, worth <b class="${ex.cost > 5e6 ? 'r' : 'g'}">${money(ex.cost)}</b>.`;
}

for (const id of ['sample', 'rate']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; update(); });
}
window.addEventListener('resize', () => { update(); thumbs(); });
buildFlow();
$('pos').value = pos;
update();
thumbs();
document.fonts?.ready.then(update);
requestAnimationFrame(frame);
