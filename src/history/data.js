// KLA history and financials. Every figure carries its source.
// Fiscal years end on 30 June. Values in US$ millions, from KLA's 10-K filings as tagged in
// SEC EDGAR XBRL (company concept API, CIK 0000319201). FY2009–FY2016 revenue is the
// SalesRevenueNet tag, FY2017 onward RevenueFromContractWithCustomerExcludingAssessedTax.

export const SEC_XBRL = 'https://data.sec.gov/api/xbrl/companyconcept/CIK0000319201/us-gaap/';
export const TENK_2026 = 'https://www.sec.gov/Archives/edgar/data/319201/000031920126000027/klac-20260630.htm';

export const FY = [
  // [year, revenue, net income, R&D]
  [2009, 1520.2, -523.4, 371.5],
  [2010, 1820.8, 212.3, 329.6],
  [2011, 3175.2, 794.5, 386.2],
  [2012, 3171.9, 756.0, 452.9],
  [2013, 2842.8, 543.1, 487.8],
  [2014, 2929.4, 582.8, 539.5],
  [2015, 2814.0, 366.2, 530.6],
  [2016, 2984.5, 704.4, 481.3],
  [2017, 3480.0, 926.1, 526.7],
  [2018, 4036.7, 802.3, 608.5],
  [2019, 4568.9, 1175.6, 711.0],
  [2020, 5806.4, 1216.8, 863.9],
  [2021, 6918.7, 2078.3, 928.5],
  [2022, 9211.9, 3321.8, 1105.3],
  [2023, 10496.1, 3387.3, 1296.7],
  [2024, 9812.2, 2761.9, 1279.0],
  [2025, 12156.2, 4061.6, 1360.3],
  [2026, 13579.5, 4830.8, 1532.1],
].map(([year, rev, ni, rd]) => ({ year, rev, ni, rd }));

/** Segment revenue, FY2024–FY2026, from the FY2026 10-K (US$ millions). */
export const SEGMENTS = {
  years: [2024, 2025, 2026],
  rows: [
    { name: 'Semiconductor Process Control', v: [8733.6, 10947.4, 12244.7] },
    { name: 'Specialty Semiconductor Process', v: [528.7, 587.1, 584.1] },
    { name: 'PCB and Component Inspection', v: [552.5, 621.7, 750.4] },
  ],
  src: TENK_2026,
};

const WIKI = 'https://en.wikipedia.org/wiki/KLA_Corporation';
const SEC_ORB = 'https://www.sec.gov/Archives/edgar/data/319201/000031920119000031/klac10k2019.htm';
const SEC_LAM = 'https://www.sec.gov/Archives/edgar/data/0000319201/000031920116000095/exhibit991pressreleaserete.htm';
const FORTUNE = 'https://fortune.com/2016/10/05/lam-kla-chip-acquisition-antitrust/';

// kind: found, merger, acq, corp. big: a large deal or turning point.
// at: the date as a decimal year, for events whose month is known; s: a short name for the drawings.
export const EVENTS = [
  { y: 1975, kind: 'found', big: true, t: 'KLA Instruments founded', d: 'Ken Levy and Bob Anderson start KLA Instruments. Its first focus is inspecting photomasks for defects.', src: [[WIKI, 'Wikipedia'], [TENK_2026, 'KLA 10-K FY2026']] },
  { y: 1976, kind: 'found', big: true, t: 'Tencor Instruments founded', d: 'Karel Urbanek and John Schwabacher start Tencor, first measuring film thickness on wafers.', src: [[WIKI, 'Wikipedia'], [TENK_2026, 'KLA 10-K FY2026']] },
  { y: 1984, kind: 'corp', t: 'Tencor scans wafers with a laser', d: 'Tencor develops laser-scanning technology to detect particles and other contamination on wafers.', src: [[WIKI, 'Wikipedia']] },
  { y: 1997, kind: 'merger', big: true, at: 1997.33, s: 'Merger', t: 'KLA and Tencor merge into KLA-Tencor', d: 'KLA-Tencor Corporation is formed in April 1997 by merging KLA Instruments and Tencor Instruments. Combined annual revenue passed $1 billion.', src: [[TENK_2026, 'KLA 10-K FY2026'], [WIKI, 'Wikipedia']] },
  { y: 1998, kind: 'acq', t: 'Nanopro, Amray, VARS, Quantox line, Ultrapointe', d: 'A burst of small deals: Nanopro (Germany), Amray (SEM systems), VARS (image archiving), Keithley’s Quantox oxide-monitoring line and Uniphase’s Ultrapointe unit.', src: [[WIKI, 'Wikipedia']] },
  { y: 1999, kind: 'acq', t: 'ACME Systems', d: 'Yield-analysis software from Taiwan.', src: [[WIKI, 'Wikipedia']] },
  { y: 2000, kind: 'acq', t: 'Finle Technologies, Fab Solutions', d: 'Finle Technologies of Austin, Texas, and Fab Solutions, bought from ObjectSpace.', src: [[WIKI, 'Wikipedia']] },
  { y: 2001, kind: 'acq', t: 'Phase Metrics', d: 'Phase Metrics, Inc.', src: [[WIKI, 'Wikipedia']] },
  { y: 2004, kind: 'acq', t: 'Candela Instruments, Inspex wafer inspection', d: 'Candela Instruments, plus the wafer inspection systems business of Inspex.', src: [[WIKI, 'Wikipedia']] },
  { y: 2006, kind: 'acq', t: 'ADE Corporation', d: 'ADE Corporation.', src: [[WIKI, 'Wikipedia']] },
  { y: 2007, kind: 'acq', t: 'Therma-Wave, SensArray, OnWafer', d: 'Therma-Wave (reported at about $75 million), SensArray and OnWafer Technologies.', src: [[WIKI, 'Wikipedia']] },
  { y: 2008, kind: 'acq', big: true, s: 'ICOS', t: 'ICOS Vision Systems, Vistec MIE', d: 'ICOS (Belgium) brings inspection of packaged chips and components: the ICOS line on this site. Also the MIE business unit of Vistec Semiconductor Systems.', src: [[WIKI, 'Wikipedia']] },
  { y: 2008, kind: 'corp', t: 'Option backdating settlement', d: 'KLA-Tencor agrees to pay $65 million to settle a shareholder class action over backdated stock options. A separate SEC case was settled without a monetary penalty.', src: [['https://www.sec.gov/Archives/edgar/data/0000319201/000119312508169062/d10k.htm', 'FY2008 Form 10-K']] },
  { y: 2010, kind: 'acq', t: 'Ambios Technology', d: 'Ambios Technology, Inc.', src: [[WIKI, 'Wikipedia']] },
  { y: 2014, kind: 'acq', t: 'Luminescent Technologies', d: 'Luminescent Technologies, Inc.', src: [[WIKI, 'Wikipedia']] },
  { y: 2015, kind: 'merger', big: true, at: 2015.81, s: 'Lam deal', t: 'Lam Research agrees to buy KLA-Tencor', d: 'A deal valued at $10.6 billion would have joined the largest etch and deposition supplier with the largest process-control supplier.', src: [[FORTUNE, 'Fortune']] },
  { y: 2016, kind: 'merger', big: true, at: 2016.76, s: 'called off', t: 'Lam deal called off', d: 'On 5 October 2016 both companies end the merger after the US Department of Justice declined the consent decree they were negotiating. No termination fee was paid by either side.', src: [[SEC_LAM, 'KLA 8-K press release']] },
  { y: 2017, kind: 'acq', t: 'Zeta Technologies', d: 'Zeta Technologies Co. Ltd.', src: [[WIKI, 'Wikipedia']] },
  { y: 2018, kind: 'acq', t: 'Keysight Nano Indenter, Nanomechanics, MicroVision', d: 'The Nano Indenter line from Keysight, plus Nanomechanics Inc. and MicroVision.', src: [[WIKI, 'Wikipedia']] },
  { y: 2019, kind: 'acq', big: true, at: 2019.14, s: 'Orbotech', t: 'Orbotech closes', d: 'KLA completes its largest deal on 20 February 2019: Orbotech (Israel), for about $3.26 billion in total consideration. It brings PCB and display inspection and SPTS etch and deposition: today’s Specialty Semiconductor Process and PCB segments.', src: [[SEC_ORB, 'KLA 10-K FY2019'], [WIKI, 'Wikipedia']] },
  { y: 2019, kind: 'corp', big: true, at: 2019.5, s: 'KLA', t: 'KLA-Tencor becomes KLA', d: 'Announced in January 2019, the name KLA Corporation takes effect in July 2019.', src: [[WIKI, 'Wikipedia']] },
  { y: 2019, kind: 'acq', t: 'Qoniac', d: 'Process-control software from Germany.', src: [[WIKI, 'Wikipedia']] },
  { y: 2021, kind: 'corp', t: 'Second US headquarters in Ann Arbor', d: 'A 230,000 square foot site in Michigan, designed for 1,000 employees, opens in November 2021.', src: [[WIKI, 'Wikipedia']] },
  { y: 2026, kind: 'corp', t: 'About 17,000 employees', d: 'At 30 June 2026 KLA has about 17,000 regular full-time employees in 18 major regions. Services are about 23 % of revenue.', src: [[TENK_2026, 'KLA 10-K FY2026']] },
];
