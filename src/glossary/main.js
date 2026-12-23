import './style.css';
import { FIGS } from './figs.js';

const $ = (id) => document.getElementById(id);
const list = $('terms'), q = $('q');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const name = (el) => el.querySelector('dt').textContent.trim();
const terms = [...list.querySelectorAll('.term')].sort((a, b) => name(a).localeCompare(name(b), 'en'));

// group by first letter, and put the drawing next to the definition
const groups = {};
for (const el of terms) {
  const k = name(el)[0].toUpperCase();
  (groups[k] ??= []).push(el);
  el.dataset.text = el.textContent.toLowerCase();
  const fig = document.createElement('dd'); fig.className = 'fig';
  if (FIGS[el.id]) fig.innerHTML = `<svg viewBox="0 0 120 76" aria-hidden="true">${FIGS[el.id]}</svg>`; else fig.classList.add('none');
  el.appendChild(fig);
}
for (const [k, els] of Object.entries(groups)) {
  const sec = document.createElement('div'); sec.className = 'group'; sec.id = `letter-${k}`;
  const h = document.createElement('div'); h.className = 'letter'; h.setAttribute('role', 'presentation'); h.textContent = k;
  const body = document.createElement('div'); body.append(...els);
  sec.append(h, body); list.appendChild(sec);
}
$('letters').innerHTML = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((k) => `<button data-k="${k}" ${groups[k] ? '' : 'disabled'} aria-label="Jump to ${k}">${k}</button>`).join('');
$('letters').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  document.getElementById(`letter-${b.dataset.k}`)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
});

function mark(el, s) { // highlight the match in the term's name
  const dt = el.querySelector('dt'), t = name(el), i = s ? t.toLowerCase().indexOf(s) : -1, old = dt.querySelector('span[id]');
  dt.replaceChildren(...(old ? [old] : []));
  if (i < 0) { dt.append(t); return; }
  const m = document.createElement('mark'); m.textContent = t.slice(i, i + s.length);
  dt.append(t.slice(0, i), m, t.slice(i + s.length));
}
function filter() {
  const s = q.value.trim().toLowerCase();
  let n = 0;
  for (const el of terms) { const on = !s || el.dataset.text.includes(s); el.hidden = !on; n += on; mark(el, s); }
  for (const [k, els] of Object.entries(groups)) {
    const any = els.some((e) => !e.hidden);
    document.getElementById(`letter-${k}`).hidden = !any;
    $('letters').querySelector(`[data-k="${k}"]`).disabled = !any;
  }
  $('count').textContent = s ? `${n} of ${terms.length}` : `${terms.length} terms`;
  $('none').hidden = n > 0;
}
q.addEventListener('input', () => { filter(); if (scrollY > list.offsetTop) window.scrollTo({ top: list.offsetTop - 110 }); });
$('clear').addEventListener('click', () => { q.value = ''; filter(); q.focus(); });
window.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); }
  if (e.key === 'Escape' && document.activeElement === q) { q.value = ''; filter(); }
});
// show which letter is on screen
const io = new IntersectionObserver((es) => { for (const e of es) $('letters').querySelector(`[data-k="${e.target.id.slice(-1)}"]`).classList.toggle('on', e.isIntersecting); }, { rootMargin: '-150px 0px -65% 0px' });
document.querySelectorAll('.group').forEach((g) => io.observe(g));
filter();
if (location.hash.length > 1) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
