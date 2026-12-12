// The wafer journey and the cost of finding an excursion late.
//
// The process flow is a simplified logic flow; tools at each step are the KLA systems described on
// this site's pages and on KLA's product pages. Cycle times, wafer values, tool rates and review
// delays are [assumed] round numbers for illustration.

export const STEPS = [
  { key: 'wafer', label: 'Bare wafer', layer: 'substrate', days: 0.5, value: 400, tools: [{ name: 'Surfscan', href: '../surfscan/', what: 'particles and haze on bare silicon' }] },
  { key: 'film', label: 'Film deposition', layer: 'film', days: 1, value: 700, tools: [{ name: 'Surfscan', href: '../surfscan/', what: 'particles on smooth and rough films' }] },
  { key: 'litho', label: 'Lithography (EUV)', layer: 'resist', days: 1, value: 1100, tools: [{ name: 'Voyager / Puma', href: '../voyager/', what: 'after-develop defects in resist' }, { name: 'Archer 800 / ATL100', href: '../overlay/', what: 'overlay to the layer below' }] },
  { key: 'etch', label: 'Etch', layer: 'pattern', days: 1, value: 1500, tools: [{ name: '39xx / 29xx', href: '../bbp/', what: 'pattern defects die to die' }, { name: 'SpectraShape', href: '../shape/', what: 'critical dimension and profile' }] },
  { key: 'har', label: 'Deep etch (3D NAND / DRAM)', layer: 'holes', days: 1.5, value: 2200, tools: [{ name: 'eSL10', href: '../esl10/', what: 'residue at the bottom of deep holes' }, { name: 'Axion', href: '../shape/', what: 'hole bowing and tilt with X-rays' }] },
  { key: 'review', label: 'Defect review', layer: 'pattern', days: 0.3, value: 2300, tools: [{ name: 'eDRX', href: '../esl10/', what: 'images and classifies flagged defects' }] },
  { key: 'metal', label: 'Metal + CMP (×10–15 layers)', layer: 'metal', days: 12, value: 9000, tools: [{ name: '39xx / 29xx', href: '../bbp/', what: 'shorts and opens in metal' }, { name: 'CIRCL', href: '../circl/', what: 'edge and backside, every layer' }] },
  { key: 'bond', label: 'Wafer bonding / thinning', layer: 'bond', days: 2, value: 11000, tools: [{ name: 'irArcher / PWG5', href: '../bonding/', what: 'bond overlay and wafer shape' }] },
  { key: 'rdl', label: 'RDL, pillars, bumps', layer: 'rdl', days: 3, value: 13000, tools: [{ name: 'Kronos', href: '../kronos/', what: 'RDL shorts, pillars, post-dicing' }] },
  { key: 'dice', label: 'Dicing + packaging', layer: 'package', days: 4, value: 16000, tools: [{ name: 'Kronos', href: '../kronos/', what: 'diced wafers on tape frames' }, { name: 'ICOS F260', href: '../f260/', what: 'sorts each die, six sides, SWIR for sidewall cracks' }] },
  { key: 'final', label: 'Final inspection', layer: 'package', days: 1, value: 17000, tools: [{ name: 'ICOS T3/T7', href: '../icos/', what: 'balls in 3D, every face in 2D' }] },
];

/**
 * A process tool starts making killer defects at step `bad`. It runs `rate` wafers/h until someone
 * notices. Detection is at the first inspected step at or after `bad`; only a share `sample` of lots
 * is inspected, so on average 1/sample lots go by before a bad one is looked at; then review takes `reviewH`.
 */
export function excursion({ bad, inspected, sample, rate = 20, lotH = 1.25, reviewH = 4 }) {
  let det = -1;
  for (let i = bad; i < STEPS.length; i++) if (inspected[i]) { det = i; break; }
  // no inspection at all: found at electrical test after the last step, a week later [assumed]
  const travelDays = (det < 0 ? STEPS.length : det + 1) - bad > 0
    ? STEPS.slice(bad, det < 0 ? STEPS.length : det + 1).reduce((a, s) => a + s.days, 0) + (det < 0 ? 7 : 0)
    : 0;
  const waitH = det < 0 ? 0 : lotH / Math.max(0.01, sample);
  const hours = travelDays * 24 + waitH + reviewH;
  const wafers = rate * hours;
  // every exposed wafer is scrapped at the value it has when the problem is found
  const at = det < 0 ? STEPS.length - 1 : det;
  const cost = wafers * STEPS[at].value;
  return { det, hours, wafers, cost, at };
}

/** Line yield from per-step killer defect densities: Y = exp(−Σ D·A). */
export function lineYield({ inspected, dieCm2 = 1, d0 = 0.012 }) {
  // an inspected step catches its excursions early, which lowers the defect density it leaves behind [assumed 40 %]
  const D = STEPS.reduce((a, s, i) => a + d0 * (s.key === 'metal' ? 6 : 1) * (inspected[i] ? 0.6 : 1), 0);
  return Math.exp(-D * dieCm2);
}
