// Small drawings for the terms that are easier to see than to read. 120 × 76, one idea each.
const SI = '#2f4a78', FILM = '#4fb3d6', CU = '#d98a4e', BAD = '#ff6b8a', RAY = '#ffb35c', INK = '#dfe5ee', DIM = '#7d8899', GO = '#6dffb0';
const r = (x, y, w, h, f, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${e}/>`;
const l = (d, c = INK, w = 2, e = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${e}/>`;
const c = (x, y, q, f, e = '') => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}" ${e}/>`;
const a = (x0, y0, x1, y1, col = INK, w = 2) => { const t = Math.atan2(y1 - y0, x1 - x0), p = (d) => `${(x1 - 7 * Math.cos(t + d)).toFixed(1)},${(y1 - 7 * Math.sin(t + d)).toFixed(1)}`; return l(`M${x0},${y0} L${x1},${y1} M${p(0.5)} L${x1},${y1} L${p(-0.5)}`, col, w); };
const both = (x0, y0, x1, y1, col = GO) => a(x0, y0, x1, y1, col) + a(x1, y1, x0, y0, col);
const wafer = (y = 56) => r(0, y, 120, 76 - y, SI);
const lines = (xs, w = 10, y = 0, h = 76, f = FILM) => xs.map((x) => r(x, y, w, h, f)).join('');
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const lens = (x, y, w = 26) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="6" fill="#9fc4ee" opacity=".55"/>`;
const W1 = [0, 3, 1, 4, 2, 0, 3, 5, 2, 1, 4, 1, 2], W2 = [2, 0, 3, 1, 4, 5, 2, 3, 0, 2, 1, 4, 3];
const curve = (f, col, w = 2) => l(`M${Array.from({ length: 41 }, (_, i) => `${(8 + i * 2.6).toFixed(1)},${f(i / 40).toFixed(1)}`).join(' L')}`, col, w);

export const FIGS = {
  'aspect-ratio': r(0, 14, 120, 62, SI) + [24, 54, 84].map((x) => r(x, 14, 8, 52, '#070b13')).join('') + both(101, 16, 101, 64) + both(48, 8, 68, 8),
  'backscattered-electrons--bse': r(0, 24, 120, 52, SI) + r(50, 24, 20, 42, '#070b13') + l('M60,0 L60,62', '#5fd3ff', 3) + a(60, 64, 64, 6, RAY) + a(56, 64, 54, 10, RAY),
  'bevel-and-apex': `<path d="M0,22 H82 Q112,24 112,38 Q112,52 82,54 H0 Z" fill="${SI}"/>` + c(112, 38, 4, BAD) + l('M84,18 L100,24', GO) + l('M84,58 L100,52', GO),
  'bow--warp': l('M8,54 H112', DIM, 1.5, 'stroke-dasharray="4 4"') + l('M8,52 Q60,6 112,52', FILM, 6) + both(60, 32, 60, 52),
  bridge: r(0, 0, 120, 76, '#121a2a') + lines([22, 56, 90], 14) + r(36, 30, 20, 14, BAD),
  'bright-field': wafer() + lens(60, 24) + a(48, 2, 56, 52, RAY) + a(64, 52, 72, 2, RAY),
  'care-area': r(10, 6, 100, 64, '#1a2438') + r(18, 14, 40, 26, 'rgba(109,255,176,.18)', `stroke="${GO}" stroke-width="2"`) + r(68, 40, 34, 22, 'rgba(109,255,176,.18)', `stroke="${GO}" stroke-width="2"`) + r(68, 14, 34, 18, '#2a3346') + r(18, 48, 40, 14, '#2a3346'),
  'control-limit': l('M8,22 H112', BAD, 1.5, 'stroke-dasharray="6 4"') + l('M10,54 L26,48 L42,56 L58,46 L74,52 L90,14 L108,44', INK) + c(90, 14, 5, BAD),
  coplanarity: r(12, 10, 96, 16, '#3a4250') + [26, 50, 74].map((x) => c(x, 37, 11, '#c9d2dd')).join('') + c(97, 33, 8, BAD) + l('M8,49 H112', DIM, 1.5) + both(97, 40, 97, 50),
  'critical-dimension--cd': r(0, 58, 120, 18, SI) + lines([18, 52, 86], 16, 26, 32) + both(50, 16, 70, 16),
  'dark-field': wafer() + lens(60, 14, 24) + a(4, 14, 54, 52, RAY) + a(66, 52, 116, 14, RAY) + c(60, 53, 4, BAD) + a(58, 46, 48, 20, BAD) + a(62, 46, 72, 20, BAD),
  'depth-of-focus--dof': r(0, 28, 120, 20, 'rgba(109,255,176,.16)') + l('M28,0 L58,38 L28,76 M92,0 L62,38 L92,76', RAY) + both(104, 28, 104, 48),
  'die-to-die-comparison': r(6, 20, 32, 36, '#24406e') + r(44, 20, 32, 36, '#24406e') + c(24, 38, 4, BAD) + l('M41,38 h0.1', INK, 3) + r(84, 20, 32, 36, '#0a0f18', `stroke="${DIM}"`) + c(102, 38, 4, BAD) + l('M78,35 h4 M78,41 h4', INK, 1.5),
  'die-to-die': r(8, 12, 48, 52, 'none', `stroke="${INK}" stroke-width="2"`) + r(64, 12, 48, 52, 'none', `stroke="${INK}" stroke-width="2"`) + lines([18, 38], 8, 20, 36) + lines([74, 94], 8, 20, 36) + r(82, 34, 12, 8, BAD),
  'die-to-database': r(8, 12, 48, 52, 'none', `stroke="${INK}" stroke-width="2"`) + lines([18, 38], 8, 20, 36) + r(26, 34, 12, 8, BAD) + r(64, 12, 48, 52, 'none', `stroke="${DIM}" stroke-width="2" stroke-dasharray="4 3"`) + r(74, 20, 8, 36, 'none', `stroke="${FILM}"`) + r(94, 20, 8, 36, 'none', `stroke="${FILM}"`),
  'diffraction-order': wafer(60) + seq(8, (i) => r(4 + i * 15, 54, 7, 6, FILM)) + a(14, 4, 58, 52, RAY) + [[60, 6], [88, 10], [112, 26], [30, 14]].map(([x, y]) => a(60, 52, x, y, '#b48cff')).join(''),
  'electron-range': r(0, 22, 120, 54, SI) + l('M60,0 V22', '#5fd3ff', 3) + `<path d="M60,22 C28,34 34,66 60,68 C86,66 92,34 60,22" fill="#5fd3ff" opacity=".35"/>` + both(100, 24, 100, 68),
  excursion: l('M8,58 L24,54 L38,58 L52,54 L64,56', INK) + l('M64,56 L76,22 L90,16 L108,12', BAD, 3) + l('M8,70 H112', DIM, 1.5),
  'fourier-plane-filter': c(60, 38, 34, 'rgba(159,196,238,.14)', `stroke="${INK}" stroke-width="1.5"`) + seq(5, (i) => r(32 + i * 14 - 3, 8 + Math.abs(i - 2) * 6, 6, 60 - Math.abs(i - 2) * 12, '#04070c', `stroke="${DIM}"`)) + seq(5, (i) => c(32 + i * 14, 38, 2.5, RAY)),
  haze: wafer(50) + l(`M0,50 ${seq(24, (i) => `L${i * 5 + 2.5},${50 - ((i * 7) % 5)} `)}`, FILM) + seq(9, (i) => l(`M${12 + i * 12},44 l${((i * 5) % 9) - 4},-${10 + ((i * 7) % 14)}`, RAY, 1.2, 'opacity=".6"')),
  'hybrid-bonding': r(0, 8, 120, 29, '#3a5a90') + r(0, 39, 120, 29, SI) + [18, 52, 86].map((x) => r(x, 22, 16, 15, CU) + r(x, 39, 16, 15, CU)).join('') + l('M0,38 H120', '#8ff0ff', 1.5),
  'laser-triangulation': r(8, 60, 104, 8, SI) + r(48, 42, 24, 18, '#c9d2dd') + l('M60,2 V42', BAD, 2.5) + l('M60,42 L104,8', RAY) + r(98, 2, 16, 10, '#5b6a80', 'transform="rotate(38 106 7)"'),
  'line-edge-roughness--ler': r(0, 0, 120, 76, '#121a2a') + [18, 74].map((x) => `<path d="M${x},0 ${seq(13, (i) => `L${x + W1[i] * 1.4 - 3},${i * 6.4} `)} ${seq(13, (i) => `L${x + 26 + W2[i] * 1.4 - 3},${76 - i * 6.4} `)}Z" fill="${FILM}"/>`).join(''),
  'numerical-aperture--na': wafer(64) + lens(60, 14, 40) + `<path d="M60,64 L22,16 H98 Z" fill="${RAY}" opacity=".22"/>` + l('M60,64 L22,16 M60,64 L98,16', RAY) + l('M60,64 V16', DIM, 1.5, 'stroke-dasharray="4 4"') + l('M60,40 Q70,40 75,45', GO),
  opc: `<path d="M24,18 h18 v-6 h12 v10 h12 v-10 h12 v6 h18 v40 h-18 v6 h-12 v-10 h-12 v10 h-12 v-6 h-18 z" fill="${FILM}" opacity=".85"/>` + r(30, 24, 60, 28, 'none', `stroke="${INK}" stroke-dasharray="4 3" stroke-width="1.5"`),
  overlay: r(28, 14, 50, 50, 'none', `stroke="${FILM}" stroke-width="5"`) + r(46, 25, 26, 26, 'none', `stroke="${RAY}" stroke-width="4"`) + l('M53,6 V39 M59,6 V38', INK, 1.4) + a(38, 9, 51, 9, BAD) + a(74, 9, 61, 9, BAD),
  pareto: seq(5, (i) => r(12 + i * 20, 12 + [0, 24, 36, 45, 51][i], 15, 56 - [0, 24, 36, 45, 51][i], i ? '#3c5f95' : BAD)) + l('M8,68 H112', DIM, 1.5),
  'rayleigh-scattering': curve((x) => 66 - 60 * x ** 6, RAY, 2.5) + l('M8,68 H112 M8,68 V6', DIM, 1.5) + c(40, 60, 2, BAD) + c(78, 58, 4, BAD) + c(100, 48, 6, BAD),
  'rdl--redistribution-layer': r(0, 20, 120, 40, '#4a4024') + [[8, 40], [54, 28], [88, 28]].map(([x, w]) => r(x, 32, w, 6, CU) + r(x + w - 8, 38, 5, 22, CU) + r(x + 2, 20, 5, 12, CU)).join('') + [12, 58, 92].map((x) => c(x, 13, 8, '#c9d2dd')).join('') + r(0, 60, 120, 16, SI),
  repeater: seq(6, (i) => r(10 + (i % 3) * 35, 8 + (i > 2 ? 32 : 0), 30, 28, '#24406e') + c(32 + (i % 3) * 35, 16 + (i > 2 ? 32 : 0), 3.5, BAD)),
  reticle: r(30, 4, 60, 12, '#9fc4ee', 'opacity=".5"') + r(40, 13, 8, 4, INK) + r(56, 13, 10, 4, INK) + r(74, 13, 8, 4, INK) + `<path d="M30,18 L52,60 H68 L90,18" fill="#b48cff" opacity=".25"/>` + r(8, 60, 104, 10, SI) + r(54, 58, 3, 3, FILM) + r(59, 58, 3, 3, FILM) + r(64, 58, 3, 3, FILM),
  'run-out': c(60, 38, 34, '#1a2740', `stroke="${DIM}"`) + [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]].map(([x, y]) => a(60 + x * 15, 38 + y * 15, 60 + x * 30, 38 + y * 30, RAY, 1.8)).join('') + c(60, 38, 2, INK),
  'secondary-electrons--se': r(0, 34, 120, 42, SI) + r(80, 34, 14, 34, '#070b13') + l('M40,0 V34', '#5fd3ff', 3) + a(38, 32, 22, 12, GO) + a(42, 32, 56, 12, GO) + a(87, 64, 81, 50, GO, 1.5) + a(87, 64, 93, 52, GO, 1.5),
  swir: r(24, 24, 72, 28, SI) + l('M50,24 L56,36 L52,44 L60,52', BAD) + a(60, 76, 60, 4, RAY) + a(80, 76, 80, 4, RAY) + a(38, 76, 38, 4, RAY),
  'signal-to-noise-ratio--snr': l(`M6,58 ${seq(18, (i) => `L${10 + i * 3},${58 - ((i * 7) % 11)} `)}L68,10 L74,54 ${seq(12, (i) => `L${78 + i * 3},${58 - ((i * 5) % 11)} `)}`, INK, 1.8) + both(92, 12, 92, 44),
  'tsv--through-silicon-via': r(0, 16, 120, 44, SI) + [22, 54, 86].map((x) => r(x, 10, 12, 56, CU) + r(x - 4, 8, 20, 5, CU) + r(x - 4, 63, 20, 5, CU)).join(''),
  void: r(0, 40, 120, 26, SI) + `<path d="M0,40 H28 Q60,18 92,40 H120 V14 H0 Z" fill="#3a5a90"/>` + `<path d="M28,40 Q60,18 92,40 Z" fill="#05080e"/>` + c(60, 35, 5, BAD),
  xcd: r(12, 22, 96, 32, SI) + seq(7, (i) => r(20 + i * 13, 22, 5, 32, '#070b13')) + l('M40,2 L74,74', '#b48cff', 2.5) + l('M68,62 L92,72 M68,62 L70,75 M68,62 L82,75', '#b48cff', 1.5),
  yield: c(60, 38, 34, '#1a2740') + seq(16, (i) => r(33 + (i % 4) * 14, 11 + Math.floor(i / 4) * 14, 12, 12, [5, 10, 15].includes(i) ? BAD : '#2f8f68')),
  'die-sorting': r(4, 52, 50, 14, '#1a2740') + r(10, 44, 11, 8, '#5b86c8') + r(37, 44, 11, 8, '#5b86c8') + r(66, 52, 50, 14, '#3a4250') + r(72, 44, 11, 8, '#5b86c8') + l('M29,42 V22 Q29,12 60,12 Q94,12 94,34', GO) + a(94, 26, 94, 42, GO) + r(23, 34, 11, 8, '#5b86c8'),
  hotspot: r(8, 6, 104, 64, '#1a2438') + seq(7, (i) => r(14 + i * 14, 12, 7, 52, '#345a8c')) + c(66, 40, 12, 'rgba(255,107,138,.25)', `stroke="${BAD}" stroke-width="2"`),
  scatterometry: wafer(58) + seq(8, (i) => r(4 + i * 15, 50, 7, 8, FILM)) + a(60, 2, 60, 46, RAY) + a(56, 46, 22, 10, '#b48cff', 3.5) + a(64, 46, 98, 10, '#b48cff', 1.5),
  'fracture-toughness': r(20, 8, 80, 60, SI) + l('M20,38 L34,34 L46,40 L58,37', BAD, 2.5) + a(60, 26, 60, 2, GO) + a(60, 50, 60, 74, GO),
  review: r(6, 14, 46, 46, '#24406e') + c(30, 36, 3, BAD) + c(30, 36, 9, 'none', `stroke="${INK}" stroke-width="1.5"`) + l('M38,30 L66,10 M38,42 L66,66', DIM, 1.2) + r(66, 10, 48, 56, '#121a2a', `stroke="${INK}" stroke-width="1.5"`) + lines([74, 98], 8, 11, 54) + r(82, 32, 16, 10, BAD),
  'adi--after-develop-inspection': wafer(62) + r(0, 52, 120, 10, FILM) + lines([14, 44, 74, 104], 14, 32, 20, '#b48cff') + `<path d="M50,0 H70 L63,30 H57 Z" fill="#5fd3ff" opacity=".5"/>`,
  'sampling-plan': seq(10, (i) => r(8 + (i % 5) * 22, 12 + (i > 4 ? 30 : 0), 16, 22, [1, 6].includes(i) ? GO : '#2a3850', 'rx="2"')),
};
