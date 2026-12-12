// "See the real tool": KLA's own product videos (embedded from KLA's video host, the same player
// kla.com uses) and links to KLA's product pages. Nothing of KLA's is copied into this repo; the
// player only loads when the reader asks for it.
import './kla-media.css';

const SV = 'https://videos.sproutvideo.com/embed/';
const P = 'https://www.kla.com/products/';
const PAGES = {
  defect: [P + 'chip-manufacturing/defect-inspection-review', 'Defect inspection and review'],
  metro: [P + 'chip-manufacturing/metrology', 'Metrology'],
  comp: [P + 'packaging-manufacturing/ic-component-inspection-and-metrology', 'IC component inspection and metrology'],
  wlp: [P + 'packaging-manufacturing/wafer-inspection-and-metrology-for-advanced-packaging', 'Wafer inspection and metrology for advanced packaging'],
  diesort: [P + 'packaging-manufacturing/die-sorting-and-inspection', 'ICOS F260 die sorting and inspection'],
  reticle: ['https://www.kla.com/products/reticle-qualification', 'Reticle qualification'],
};
const VIDEOS = {
  voyager: { id: '799fdbb71616e6c2f0/e1116633caff8298', title: 'Voyager® 1035 Defect Inspection System', dur: '2:15', page: 'introducing-the-kla-voyager-1035' },
  esl10: { id: 'a79fddb31513e1c72e/6a29af8ba8063b92', title: 'eSL10™ e-Beam Wafer Defect Inspection System', dur: '2:52', page: 'esl10-e-beam-wafer-defect-inspection-system' },
  bbp: { id: 'd390dabf1f18e8cf5a/42c64fb0c6b3df03', title: 'BBP Inspection: 40 Years of Discovery at the Speed of Light', dur: '3:17', page: 'bbp-inspection-40-years-of-discovery-at-the-speed-of-light' },
  icosF260: { id: '709ed5bd1e1be7c6f9/2c19892b19efe801', title: 'Achieve ‘Zero Tolerance’ Die Sorting with ICOS™ F260', dur: '2:40', page: 'achieve-zero-tolerance-die-sorting-with-icos-f260' },
  packaging: { id: '5a9bddb01b19e7cfd0/cecfb9eaa908ae59', title: 'Advanced Packaging for Next-Generation Semiconductors', dur: '1:53', page: 'advanced-packaging-for-next-generation-semiconductors' },
  axion: { id: '449fddb31f1ee6c8cd/2291da336c813ed9', title: 'KLA Docu-Series: Toughest Problem Solved, Axion® T2000', dur: '4:43', page: 'kla-docu-series-toughest-problem-solved-axion-t2000' },
  innovations: { id: 'a79fddb31513e0c62e/58d48e9e1b0d71af', title: 'KLA Innovations: Extending the Boundaries of Process Control', dur: '0:59', page: 'kla-innovations-2018-extending-the-boundaries-of-process-control' },
  anniversary: { id: '109adbb41d1ae5c49a/a01e1bc1fece0c94', title: 'KLA’s 50th Anniversary', dur: '9:04', page: 'klas-50th-anniversary' },
};
/** Per explainer: KLA videos to offer and KLA product pages to link. */
export const MEDIA = {
  icos: { videos: [], pages: ['comp'], none: 'kla.com has no public video of the ICOS T3/T7. Its product page carries the official description.' },
  f260: { videos: ['icosF260'], pages: ['diesort'] },
  surfscan: { videos: ['innovations'], pages: ['defect'], note: 'A general KLA overview: kla.com has no public video of the Surfscan itself.' },
  bbp: { videos: ['bbp'], pages: ['defect'] },
  voyager: { videos: ['voyager'], pages: ['defect'] },
  esl10: { videos: ['esl10'], pages: ['defect'] },
  circl: { videos: ['innovations'], pages: ['defect', 'metro'], note: 'A general KLA overview: kla.com has no public video of CIRCL itself.' },
  kronos: { videos: ['packaging'], pages: ['wlp'] },
  overlay: { videos: [], pages: ['metro'] },
  shape: { videos: ['axion'], pages: ['metro'] },
  bonding: { videos: ['packaging'], pages: ['wlp', 'metro'] },
  teron: { videos: [], pages: ['reticle'] },
  game: { videos: ['voyager'], pages: ['defect'] },
  yield: { videos: ['innovations'], pages: ['defect'], note: 'A general KLA overview of process control.' },
  journey: { videos: ['innovations'], pages: ['defect', 'metro'] },
  compare: { videos: ['bbp', 'voyager', 'esl10'], pages: ['defect'] },
  history: { videos: ['anniversary'], pages: [] },
};

const slug = location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '').split('/').pop();
const m = MEDIA[slug];
const top = document.querySelector('.story-title .top, header .top');
if (m && top) {
  const btn = document.createElement('button');
  btn.className = 'kla-media-btn';
  btn.type = 'button';
  btn.innerHTML = m.videos.length ? '<span class="tri">▶</span> <span class="long">The real tool</span><span class="short">KLA</span>' : '<span class="long">The real tool</span><span class="short">KLA</span> ↗';
  btn.title = 'KLA’s own video and product page';
  top.appendChild(btn);

  const dlg = document.createElement('dialog');
  dlg.className = 'kla-media';
  const vids = m.videos.map((k) => VIDEOS[k]);
  dlg.innerHTML = `
    <div class="head"><h2>The real tool, from KLA</h2><button class="close" aria-label="Close">✕</button></div>
    ${vids.length > 1 ? `<div class="seg kla-tabs">${vids.map((v, i) => `<button data-i="${i}">${v.title.split(/[:™®]/)[0]}</button>`).join('')}</div>` : ''}
    ${vids.length ? '<div class="frame"></div><p class="cap"></p>' : `<p class="cap">${m.none || 'kla.com has no public video of this tool. Its product page carries the official description.'}</p>`}
    <ul class="links">${m.pages.map((p) => `<li><a href="${PAGES[p][0]}" target="_blank" rel="noopener">${PAGES[p][1]} on kla.com ↗</a></li>`).join('')}</ul>
    <p class="fine">Videos © KLA Corporation, played from KLA’s own video host, as on kla.com. This explainer is independent and not affiliated with KLA.</p>`;
  document.body.appendChild(dlg);

  const frame = dlg.querySelector('.frame'), cap = dlg.querySelector('.cap');
  const show = (i) => {
    const v = vids[i];
    frame.innerHTML = `<iframe src="${SV}${v.id}" allow="autoplay; fullscreen" allowfullscreen referrerpolicy="no-referrer-when-downgrade" title="${v.title} (KLA video)"></iframe>`;
    cap.innerHTML = `<b>${v.title}</b> · ${v.dur} · <a href="https://www.kla.com/videos/${v.page}" target="_blank" rel="noopener">watch on kla.com ↗</a>${v.note || m.note ? `<br>${v.note || m.note}` : ''}`;
    dlg.querySelectorAll('.kla-tabs button').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
  };
  dlg.querySelector('.kla-tabs')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  btn.addEventListener('click', () => { if (vids.length) show(0); dlg.showModal(); });
  const close = () => { if (frame) frame.innerHTML = ''; dlg.close(); };
  dlg.querySelector('.close').addEventListener('click', close);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('cancel', () => { if (frame) frame.innerHTML = ''; });
  // keep the story's arrow-key navigation from firing while the dialog is open
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
}
