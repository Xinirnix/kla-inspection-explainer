// Landing page: one card per explainer, read from every src/<slug>/meta.js and grouped by meta.group.
import './style.css';

const metas = import.meta.glob('../*/meta.js', { eager: true, import: 'default' });

const GROUPS = [
  ['start', 'Start here', 'How a fab uses inspection, and how small a defect is.'],
  ['wafer', 'Find defects on masks and wafers', 'Light, lasers and electrons, from the bare wafer to the printed pattern.'],
  ['metro', 'Measure the pattern', 'Is each layer in the right place, and does it have the right shape?'],
  ['pack', 'Bond, dice and package', 'From stacked wafers to the last check before a chip ships.'],
  ['ref', 'Compare and look up', 'All tools on one chart, KLA’s history and the vocabulary.'],
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const pages = Object.entries(metas)
  .map(([path, meta]) => ({ slug: path.split('/')[1], ...meta }))
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title));

const card = (p) => `
  <li class="card">
    <a href="${esc(p.slug)}/">
      <div class="thumb">${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy" width="640" height="360" />` : ''}</div>
      <div class="body">
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.summary ?? '')}</p>
        ${p.tags?.length ? `<ul class="tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      </div>
    </a>
  </li>`;

const known = new Set(GROUPS.map(([g]) => g));
document.getElementById('groups').innerHTML = GROUPS.map(([g, title, line]) => {
  // a page without a known group still shows up, under the last heading
  const list = pages.filter((p) => p.group === g || (g === 'ref' && !known.has(p.group)));
  return list.length ? `<section class="group" id="${g}"><div class="group-head"><h2>${title}</h2><p>${line}</p></div><ul class="cards">${list.map(card).join('')}</ul></section>` : '';
}).join('');
document.getElementById('jump').innerHTML = GROUPS.map(([g, title]) => `<a href="#${g}">${title}</a>`).join('');
