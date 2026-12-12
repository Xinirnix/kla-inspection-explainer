import './style.css';
import { STEPS, excursion, lineYield } from './model.js';

const $ = (id) => document.getElementById(id);
// pages that exist on this site (a tool whose page is not built yet is shown without a link)
const LIVE = new Set(Object.keys(import.meta.glob('../*/meta.js')).map((p) => p.split('/')[1]));
const state = { sel: 3, bad: 3, inspected: STEPS.map((s, i) => [0, 2, 3, 6, 8, 10].includes(i)), sample: 25, rate: 20 };

function buildFlow() {
  $('flow').innerHTML = STEPS.map((s, i) => `
    <div class="step" data-i="${i}">
      <span class="n">${String(i + 1).padStart(2, '0')}</span>
      <button class="name" title="show the cross-section after this step">${s.label}</button>
      <span class="flag"></span>
      <div class="acts">
        <button class="insp" aria-pressed="false" title="put a KLA inspection after this step">Inspect</button>
        <button class="brk" title="a process tool at this step goes bad">Break</button>
      </div>
    </div>`).join('');
  $('flow').querySelectorAll('.step').forEach((el) => {
    const i = +el.dataset.i;
    el.querySelector('.name').addEventListener('click', () => { state.sel = i; update(); });
    el.querySelector('.insp').addEventListener('click', () => { state.inspected[i] = !state.inspected[i]; update(); });
    el.querySelector('.brk').addEventListener('click', () => { state.bad = i; state.sel = i; update(); });
  });
}

// ---------- cross-section of the chip up to the selected step ----------
const LAYERS = [
  { from: 0, h: 50, c: '#1b2a44', name: 'silicon' },
  { from: 1, h: 12, c: '#3b5a8a', name: 'film' },
  { from: 2, h: 12, c: '#9b6bff', name: 'resist', until: 2 },
  { from: 3, h: 12, c: '#2a4a7a', name: 'patterned layer', pattern: true },
  { from: 4, h: 0, c: '#05080e', name: 'deep holes', holes: true },
  { from: 6, h: 40, c: '#c07a3a', name: 'metal stack', metal: true },
  { from: 7, h: 8, c: '#7a8597', name: 'bonded wafer', bond: true },
  { from: 8, h: 10, c: '#d9a35c', name: 'RDL + pillars', rdl: true },
  { from: 9, h: 18, c: '#2a2f38', name: 'mould + package', pkg: true },
];
function drawXsec() {
  const cv = $('xsec');
  const w = cv.clientWidth || 560, h = 220;
  const dpr = Math.min(window.devicePixelRatio, 2);
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = `${h}px`;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#05080e'; g.fillRect(0, 0, w, h);
  let y = h - 20;
  const x0 = 30, x1 = w - 130;
  g.font = '10px "IBM Plex Mono", monospace';
  for (const L of LAYERS) {
    if (state.sel < L.from || (L.until !== undefined && state.sel > L.until)) continue;
    if (L.holes) {
      g.fillStyle = L.c;
      for (let x = x0 + 20; x < x1 - 10; x += 26) g.fillRect(x, y + 14, 6, 44);
      continue;
    }
    y -= L.h;
    g.fillStyle = L.c;
    if (L.pattern) { for (let x = x0; x < x1; x += 16) g.fillRect(x, y, 9, L.h); }
    else if (L.metal) {
      for (let k = 0; k < 5; k++) { const yy = y + k * 8; for (let x = x0 + (k % 2) * 6; x < x1; x += 14 + k * 4) g.fillRect(x, yy, 7 + k * 2, 5); }
    } else if (L.rdl) { for (let x = x0 + 10; x < x1; x += 40) { g.fillRect(x, y + 6, 26, 4); g.fillRect(x + 8, y - 6, 10, 12); } }
    else if (L.pkg) { g.fillRect(x0 - 12, y, x1 - x0 + 24, L.h); g.fillStyle = '#c9ced6'; for (let x = x0; x < x1; x += 30) { g.beginPath(); g.arc(x + 10, h - 12, 6, 0, 7); g.fill(); } }
    else g.fillRect(x0, y, x1 - x0, L.h);
    g.fillStyle = '#8b94a3'; g.fillText(L.name, x1 + 16, y + Math.max(9, L.h / 2 + 3));
  }
  // the defect from the faulty tool sits in the layer of the step it hit
  if (state.bad <= state.sel) {
    g.fillStyle = '#ff6b8a'; g.beginPath(); g.arc(w / 2, Math.max(20, y + 4), 5, 0, 7); g.fill();
    g.fillText('excursion defect', w / 2 + 8, Math.max(24, y + 8));
  }
  g.fillStyle = '#e8ebf0'; g.fillText(`after step ${state.sel + 1}: ${STEPS[state.sel].label} · not to scale`, x0, 14);
}

// ---------- cost of the excursion along the line ----------
function drawCost(ex) {
  const cv = $('cost');
  const w = cv.clientWidth || 560, h = 150;
  const dpr = Math.min(window.devicePixelRatio, 2);
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = `${h}px`;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.font = '10px "IBM Plex Mono", monospace';
  // what it would cost if found at each later step
  const costs = STEPS.map((_, i) => (i < state.bad ? null : excursion({ ...cfg(), inspected: STEPS.map((__, k) => k === i) }).cost));
  const none = excursion({ ...cfg(), inspected: STEPS.map(() => false) }).cost;
  const top = Math.max(none, ...costs.filter(Boolean));
  const bw = (w - 20) / STEPS.length;
  costs.forEach((c, i) => {
    const x = 10 + i * bw;
    if (c === null) return;
    const hh = (Math.log10(1 + c) / Math.log10(1 + top)) * (h - 40);
    g.fillStyle = i === ex.det ? '#6dffb0' : 'rgba(255,107,138,0.55)';
    g.fillRect(x + 3, h - 22 - hh, bw - 6, hh);
    g.fillStyle = '#8b94a3'; g.fillText(String(i + 1), x + bw / 2 - 4, h - 8);
  });
  g.fillStyle = '#c9d0da'; g.fillText('scrap cost if first found at step … (log)', 10, 12);
  g.fillStyle = '#ff6b8a'; g.textAlign = 'right'; g.fillText(`never inspected: $${(none / 1e6).toFixed(1)}M`, w - 10, 12); g.textAlign = 'left';
}

const cfg = () => ({ bad: state.bad, sample: state.sample / 100, rate: state.rate });
const money = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1000)}k`);

function update() {
  const ex = excursion({ ...cfg(), inspected: state.inspected });
  document.querySelectorAll('.step').forEach((el, i) => {
    el.classList.toggle('sel', i === state.sel);
    el.classList.toggle('bad', i === state.bad);
    el.classList.toggle('det', i === ex.det);
    el.querySelector('.flag').textContent = i === state.bad && i === ex.det ? 'breaks · caught here' : i === state.bad ? 'tool broke here' : i === ex.det ? 'caught here' : '';
    const ins = el.querySelector('.insp');
    ins.classList.toggle('on', state.inspected[i]); ins.setAttribute('aria-pressed', state.inspected[i]);
    ins.textContent = state.inspected[i] ? '✓ Inspect' : 'Inspect';
    const brk = el.querySelector('.brk');
    brk.classList.toggle('on', i === state.bad); brk.textContent = i === state.bad ? '✗ Broken' : 'Break';
  });
  $('x-title').textContent = `Step ${state.sel + 1} · ${STEPS[state.sel].label}`;
  $('tools').innerHTML = STEPS[state.sel].tools.map((t) => {
    const slug = t.href.replace(/\.\.\/|\//g, '');
    const name = LIVE.has(slug) ? `<a href="${t.href}">${t.name}</a>` : `${t.name} <span>(page coming)</span>`;
    return `<li>${name} <span>· ${t.what}</span></li>`;
  }).join('');
  drawXsec();
  $('bad-label').textContent = `step ${state.bad + 1}, ${STEPS[state.bad].label}`;
  $('v-sample').textContent = `${state.sample} %`;
  $('v-rate').textContent = `${state.rate} wafers/h`;
  $('r-det').textContent = ex.det < 0 ? 'electrical test, after packaging' : `step ${ex.det + 1}, ${STEPS[ex.det].label}`;
  $('r-det').className = ex.det === state.bad ? 'good' : 'bad';
  $('r-time').textContent = ex.hours > 48 ? `${(ex.hours / 24).toFixed(1)} days` : `${ex.hours.toFixed(0)} h`;
  $('r-waf').textContent = Math.round(ex.wafers).toLocaleString('en-US');
  $('r-cost').textContent = money(ex.cost);
  $('r-cost').className = ex.cost > 5e6 ? 'bad' : 'good';
  $('r-yield').textContent = `${(lineYield({ inspected: state.inspected }) * 100).toFixed(1)} %`;
  drawCost(ex);
  const late = ex.det < 0;
  $('story').innerHTML = `A tool breaks at <b class="r">step ${state.bad + 1}, ${STEPS[state.bad].label}</b>. `
    + (late ? 'No inspection follows it, so the problem shows up only at <b class="r">electrical test after packaging</b>'
      : `The first inspection after it is at <b class="${ex.det === state.bad ? 'g' : 'r'}">step ${ex.det + 1}, ${STEPS[ex.det].label}</b>`)
    + `: about <b>${ex.hours > 48 ? `${(ex.hours / 24).toFixed(1)} days` : `${ex.hours.toFixed(0)} h`}</b> later, with <b>${Math.round(ex.wafers).toLocaleString('en-US')} wafers</b> exposed, worth <b class="${ex.cost > 5e6 ? 'r' : 'g'}">${money(ex.cost)}</b>.`;
}

for (const id of ['sample', 'rate']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = +e.target.value; update(); });
}
window.addEventListener('resize', update);
buildFlow();
update();
