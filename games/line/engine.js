/* Draw the Line: the maths. Pure functions, no DOM.
   A person is { s: score 0..100, y: 1 if they really have what the model looks for, g: group (0 or 1) }.
   The line t flags everyone with s >= t. */
(function (root) {
  'use strict';

  const flagged = (p, t) => p.s >= t;

  /* the four counts. t is one line, or an array with a line per group */
  function counts(people, t) {
    const c = { tp: 0, fp: 0, tn: 0, fn: 0 };
    for (const p of people) { const f = p.s >= (typeof t === 'number' ? t : t[p.g || 0]); if (p.y) f ? c.tp++ : c.fn++; else f ? c.fp++ : c.tn++; }
    return c;
  }
  const ratio = (a, b) => (b ? a / b : NaN);
  /* hit = share of the real ones that are flagged (recall); fa = share of the others that are flagged; prec = share of flags that are real */
  function rates(c) {
    const pos = c.tp + c.fn, neg = c.fp + c.tn, n = pos + neg;
    return { hit: ratio(c.tp, pos), fa: ratio(c.fp, neg), prec: ratio(c.tp, c.tp + c.fp), base: ratio(pos, n), flag: ratio(c.tp + c.fp, n), acc: ratio(c.tp + c.tn, n), pos, neg, n };
  }
  const cost = (c, price) => c.fn * price.miss + c.fp * price.fa;

  /* the whole-number line with the lowest cost; the middle one if several tie */
  function cheapest(people, price) {
    let best = Infinity, ts = [];
    for (let t = 0; t <= 100; t++) { const v = cost(counts(people, t), price); if (v < best - 1e-9) { best = v; ts = [t]; } else if (Math.abs(v - best) < 1e-9) ts.push(t); }
    return { cost: best, t: ts[ts.length >> 1], all: ts };
  }
  /* with honest probabilities, flag as soon as the expected cost of a miss beats that of a false alarm */
  const breakEven = price => 100 * price.fa / (price.fa + price.miss);

  /* the ROC curve: one corner per distinct score, from (0,0) to (1,1) */
  function roc(people) {
    const sorted = people.slice().sort((a, b) => b.s - a.s), P = people.filter(p => p.y).length, N = people.length - P, out = [{ t: Infinity, fa: 0, hit: 0 }];
    let tp = 0, fp = 0;
    for (let i = 0; i < sorted.length; i++) { sorted[i].y ? tp++ : fp++; if (i === sorted.length - 1 || sorted[i + 1].s !== sorted[i].s) out.push({ t: sorted[i].s, fa: fp / N, hit: tp / P }); }
    return out;
  }
  function area(curve) { let a = 0; for (let i = 1; i < curve.length; i++) a += (curve[i].fa - curve[i - 1].fa) * (curve[i].hit + curve[i - 1].hit) / 2; return a; }
  /* the chance that a random real one outranks a random other (ties count half) */
  function auc(people) {
    const P = people.filter(p => p.y), N = people.filter(p => !p.y); let w = 0;
    for (const a of P) for (const b of N) w += a.s > b.s ? 1 : a.s === b.s ? 0.5 : 0;
    return w / (P.length * N.length);
  }

  /* Bayes: what a flag is worth in a crowd where the thing is rarer or more common, with the same hit and false-alarm rates */
  const precisionAt = (hit, fa, base) => ratio(hit * base, hit * base + fa * (1 - base));
  /* move a calibrated score from a crowd with base rate a to one with base rate b (prior-shift correction of the odds) */
  function adjust(s, a, b) { const o = (s / (100 - s)) * (b / (1 - b)) / (a / (1 - a)); return 100 * o / (1 + o); }
  /* score bands: what the score says on average against what is true */
  function calibration(people, edges) {
    const E = edges || [0, 20, 40, 60, 80, 100];
    return E.slice(1).map((hi, i) => { const lo = E[i], ps = people.filter(p => p.s >= lo && (p.s < hi || hi === 100)); return { lo, hi, n: ps.length, said: ps.length ? ps.reduce((a, p) => a + p.s, 0) / ps.length / 100 : NaN, real: ps.length ? ps.filter(p => p.y).length / ps.length : NaN }; });
  }

  /* the three gaps between two groups, in share points */
  function gaps(people, t) {
    const r = [0, 1].map(g => rates(counts(people.filter(p => (p.g || 0) === g), t))), d = k => Math.abs(r[0][k] - r[1][k]);
    return { r, hit: d('hit'), fa: d('fa'), prec: isNaN(d('prec')) ? 1 : d('prec') };
  }

  /* inverse of the normal distribution function (Acklam's approximation) */
  function probit(p) {
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
      c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - 0.02425) return -probit(1 - p);
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  const API = { flagged, counts, rates, cost, cheapest, breakEven, roc, area, auc, precisionAt, adjust, calibration, gaps, probit };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.LN = API;
})(typeof window !== 'undefined' ? window : globalThis);
