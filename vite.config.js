import { defineConfig } from 'vite';
import { readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Multi-page site: the landing page is ./index.html, and every top-level
// folder that holds an index.html (crossfixx/, ...) is one explainer page.
// New explainers are picked up automatically; see "Adding an explainer" in the README.
const root = __dirname;
const skip = new Set(['node_modules', 'dist', 'src', 'public', 'docs', '.git', '.github']);
const pages = { main: resolve(root, 'index.html') };
for (const d of readdirSync(root, { withFileTypes: true })) {
  if (d.isDirectory() && !skip.has(d.name) && existsSync(resolve(root, d.name, 'index.html'))) {
    pages[d.name] = resolve(root, d.name, 'index.html');
  }
}

// Contact line added to the bottom of every page (hub and explainers), so new pages get it too.
const CONTACT_EMAIL = 'klaas_engels@hotmail.com';
// Visit counter: hits.sh (no account, no cookies). Each view adds one to this page's counter and
// one to the site total; the badges show the running counts. Only counts on the live site.
const COUNTER = 'https://hits.sh/xinirnix.github.io/kla-inspection-explainer';
const counterScript = (slug) => `<span class="site-views" data-slug="${slug}"></span><script>(function(){
  if (!/github\\.io$/.test(location.hostname)) return;
  var el = document.currentScript.previousElementSibling, q = '.svg?style=flat-square&color=1c2330&labelColor=10141b';
  el.innerHTML = ' · <img alt="views of this page" title="views of this page" src="${COUNTER}/' + el.dataset.slug + q + '&label=page%20views">'
    + ' <img alt="views of the whole site" title="views of the whole site" src="${COUNTER}/site-total' + q + '&label=site%20views">';
})();</script>`;
const contactFooter = {
  name: 'contact-footer',
  transformIndexHtml: (html, ctx) => {
    const slug = ctx.path.replace(/^\//, '').replace(/\/?index\.html$/, '') || 'home';
    return html.replace('</body>', `  <p class="site-contact">Contact: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>${counterScript(slug)}</p>\n  </body>`);
  },
};

// ---- SEO: per-page description, canonical, social preview, structured data, sitemap ----
// Page texts come from src/<slug>/meta.js (the same text as the hub cards).
const SITE = 'https://xinirnix.github.io/kla-inspection-explainer/';
const SITE_NAME = 'KLA inspection explainers';
// Paste the content="..." value of Google Search Console's HTML-tag verification here.
const GOOGLE_SITE_VERIFICATION = 'NzP5GVQAt8WdlvjsJtf85NkQynHc1oTp8mmY2L4A1Sw';
const metas = {};
for (const slug of Object.keys(pages)) {
  const f = resolve(root, 'src', slug, 'meta.js');
  if (slug !== 'main' && existsSync(f)) metas[slug] = (await import(pathToFileURL(f).href)).default;
}
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hubMeta = {
  title: 'How KLA inspection systems find defects: interactive 3D explainers',
  summary: 'Interactive 3D explainers of KLA wafer, e-beam and packaged-chip inspection systems: Surfscan, 39xx/29xx broadband plasma, Voyager, eSL10, CIRCL, Kronos and ICOS. Every slider drives a live optics or electron-beam model.',
  thumb: 'og/hub.jpg',
};
const seo = {
  name: 'seo',
  transformIndexHtml(html, ctx) {
    const rel = ctx.path.replace(/^\//, '');
    const slug = rel === 'index.html' ? 'main' : rel.split('/')[0];
    const m = slug === 'main' ? hubMeta : metas[slug];
    if (!m) return html;
    const url = slug === 'main' ? SITE : `${SITE}${slug}/`;
    const img = `${SITE}og/${slug === 'main' ? 'hub' : slug}.jpg`;
    const ld = slug === 'main'
      ? { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url, description: m.summary, inLanguage: 'en',
          hasPart: Object.entries(metas).map(([s, x]) => ({ '@type': 'LearningResource', name: x.title, url: `${SITE}${s}/` })) }
      : { '@context': 'https://schema.org', '@type': 'LearningResource', name: m.title, description: m.summary, url, image: img, inLanguage: 'en',
          learningResourceType: 'interactive simulation', educationalLevel: 'professional', keywords: (m.tags ?? []).concat(['KLA', 'semiconductor inspection', 'wafer inspection']).join(', '),
          isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE } };
    const tags = [
      `<meta name="description" content="${esc(m.summary)}" />`,
      `<link rel="canonical" href="${url}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="${SITE_NAME}" />`,
      `<meta property="og:title" content="${esc(m.title)}" />`,
      `<meta property="og:description" content="${esc(m.summary)}" />`,
      `<meta property="og:url" content="${url}" />`,
      `<meta property="og:image" content="${img}" />`,
      `<meta property="og:image:width" content="1200" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${esc(m.title)}" />`,
      `<meta name="twitter:description" content="${esc(m.summary)}" />`,
      `<meta name="twitter:image" content="${img}" />`,
      GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${esc(GOOGLE_SITE_VERIFICATION)}" />` : '',
      `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
    ].filter(Boolean).join('\n    ');
    // text a crawler can read without running the 3D page, and a link list back to every page
    const links = Object.entries(metas).sort((a, b) => (a[1].order ?? 100) - (b[1].order ?? 100))
      .map(([s, x]) => `<li><a href="${slug === 'main' ? '' : '../'}${s}/">${esc(x.title)}</a></li>`).join('');
    const noscript = `<noscript><section class="noscript"><h1>${esc(m.title)}</h1><p>${esc(m.summary)}</p><p>This page is an interactive 3D explainer and needs JavaScript. Not affiliated with KLA Corporation.</p><ul>${links}</ul></section></noscript>`;
    return html
      .replace(/\s*<meta name="description"[^>]*>/, '')
      .replace('</head>', `    ${tags}\n  </head>`)
      .replace(/<body([^>]*)>/, `<body$1>\n    ${noscript}`);
  },
  generateBundle() {
    const day = new Date().toISOString().slice(0, 10);
    const urls = [SITE, ...Object.keys(metas).map((s) => `${SITE}${s}/`)];
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n` });
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n` });
  },
};

export default defineConfig({
  plugins: [contactFooter, seo],
  base: './', // relative asset paths, so the build works under /kla-inspection-explainer/ on GitHub Pages
  build: {
    target: 'es2022', // pages use top-level await to load their GLB models
    chunkSizeWarningLimit: 800, // three.js is one ~550 kB chunk
    rollupOptions: { input: pages },
  },
});
