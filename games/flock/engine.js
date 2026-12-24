/* Find the Flock: the maths of k-means. Pure functions, no DOM. A point is an array of numbers in the space the distances are measured in.
   "Spread" is the average squared distance from a point to its centre (the textbook inertia, divided by the number of points). */
(function (root) {
  'use strict';

  /* a small seeded generator, the same one the other games use */
  function rngFor(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = (() => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; })();
    const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    next.normal = () => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return next;
  }

  const d2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return s; };

  /* the index of the nearest centre; ties go to the first */
  function nearest(p, C) { let b = -1, bd = Infinity; for (let j = 0; j < C.length; j++) { const d = d2(p, C[j]); if (d < bd) { bd = d; b = j; } } return b; }

  /* step 1: every point joins its nearest centre */
  const assign = (X, C) => X.map(p => nearest(p, C));

  /* step 2: every centre moves to the average of its points. A centre with no points stays where it is */
  function move(X, L, C) {
    const n = C.map(() => 0), s = C.map(c => c.map(() => 0));
    X.forEach((p, i) => { const j = L[i]; n[j]++; for (let d = 0; d < p.length; d++) s[j][d] += p[d]; });
    return C.map((c, j) => (n[j] ? s[j].map(v => v / n[j]) : c.slice()));
  }

  const spread = (X, L, C) => (X.length ? X.reduce((s, p, i) => s + d2(p, C[L[i]]), 0) / X.length : 0);
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);
  const sizes = (L, k) => { const n = Array(k).fill(0); L.forEach(j => n[j]++); return n; };

  /* repeat the two steps until no point changes its group. history holds [{ C, L, spread }] for every round */
  function run(X, C0, maxIter) {
    let C = C0.map(c => c.slice()), L = assign(X, C); const history = [{ C, L, spread: spread(X, L, C) }];
    for (let i = 0; i < (maxIter || 100); i++) {
      const C2 = move(X, L, C), L2 = assign(X, C2); C = C2;
      history.push({ C, L: L2, spread: spread(X, L2, C2) });
      if (same(L, L2)) break; L = L2;
    }
    const h = history[history.length - 1];
    return { C: h.C, L: h.L, spread: h.spread, history };
  }

  /* starting positions: k different points at random ... */
  function randomStart(X, k, rng) { const idx = X.map((_, i) => i), out = []; for (let i = 0; i < k && idx.length; i++) out.push(X[idx.splice(Math.floor(rng() * idx.length), 1)[0]].slice()); return out; }
  /* ... or spread out (k-means++): each next centre is a point picked with probability proportional to its squared distance from the centres so far.
     `first` holds centres that are already fixed */
  function spreadStart(X, k, rng, first) {
    const out = (first || []).map(c => c.slice()); if (!out.length) out.push(X[Math.floor(rng() * X.length)].slice());
    const D = X.map(p => Math.min(...out.map(c => d2(p, c))));
    while (out.length < k) {
      const total = D.reduce((a, b) => a + b, 0); let r = rng() * total, i = 0;
      while (i < X.length - 1 && (r -= D[i]) > 0) i++;
      const c = X[i].slice(); out.push(c); for (let j = 0; j < X.length; j++) { const d = d2(X[j], c); if (d < D[j]) D[j] = d; }
    }
    return out.slice(0, k);
  }
  /* the lowest spread over several spread-out starts */
  function best(X, k, rng, tries) { let b = null; for (let i = 0; i < (tries || 12); i++) { const r = run(X, spreadStart(X, k, rng)); if (!b || r.spread < b.spread - 1e-12) b = r; } return b; }

  /* silhouette of every point: (b - a) / max(a, b), a = average distance to its own group, b = to the nearest other group. 0 in a group of one */
  function silhouettes(X, L, k) {
    const n = sizes(L, k);
    return X.map((p, i) => {
      const s = Array(k).fill(0); X.forEach((q, j) => { if (j !== i) s[L[j]] += Math.sqrt(d2(p, q)); });
      if (n[L[i]] < 2) return 0;
      const a = s[L[i]] / (n[L[i]] - 1); let b = Infinity; for (let j = 0; j < k; j++) if (j !== L[i] && n[j]) b = Math.min(b, s[j] / n[j]);
      return isFinite(b) && Math.max(a, b) > 0 ? (b - a) / Math.max(a, b) : 0;
    });
  }
  const silhouette = (X, L, k) => { const s = silhouettes(X, L, k); return s.reduce((a, b) => a + b, 0) / (s.length || 1); };

  /* mean and spread of every column, and the standardised table */
  function stats(X) { const m = X[0].map((_, d) => X.reduce((s, p) => s + p[d], 0) / X.length), sd = m.map((mu, d) => Math.sqrt(X.reduce((s, p) => s + (p[d] - mu) ** 2, 0) / X.length) || 1); return { m, sd }; }
  const standardise = X => { const { m, sd } = stats(X); return X.map(p => p.map((v, d) => (v - m[d]) / sd[d])); };

  /* how much of one measurement the groups explain: 1 - (variance left inside the groups) / (variance before). No units, so it can judge any scaling */
  function explained(values, L, k) {
    const n = sizes(L, k), s = Array(k).fill(0); let t = 0; values.forEach((v, i) => { s[L[i]] += v; t += v; }); t /= values.length;
    let w = 0, a = 0; values.forEach((v, i) => { w += (v - s[L[i]] / n[L[i]]) ** 2; a += (v - t) ** 2; });
    return a ? 1 - w / a : 0;
  }

  /* compare groups with the true kinds: the one-to-one pairing of groups and kinds that agrees on the most points.
     Returns { table[group][kind], pair[group] = kind or -1, hit, share } */
  function match(L, truth, k, kinds) {
    const T = Array.from({ length: k }, () => Array(kinds).fill(0)); L.forEach((g, i) => T[g][truth[i]]++);
    /* best[mask of kinds already used]: go through the groups one by one */
    let best = new Map([[0, { v: 0, p: [] }]]);
    for (let g = 0; g < k; g++) {
      const nx = new Map(), put = (m, v, p) => { const o = nx.get(m); if (!o || v > o.v) nx.set(m, { v, p }); };
      best.forEach((o, m) => { put(m, o.v, [...o.p, -1]); for (let c = 0; c < kinds; c++) if (!(m >> c & 1)) put(m | 1 << c, o.v + T[g][c], [...o.p, c]); });
      best = nx;
    }
    let b = null; best.forEach(o => { if (!b || o.v > b.v) b = o; });
    return { table: T, pair: b.p, hit: b.v, share: b.v / L.length };
  }

  /* give new centres the numbers of the old ones they are closest to, so a colour stays with its flock when k or the space changes */
  function relabel(oldC, newC) {
    const k = newC.length, order = Array(k).fill(-1), free = new Set(newC.map((_, i) => i)), pairs = [];
    oldC.slice(0, k).forEach((o, i) => newC.forEach((c, j) => pairs.push([d2(o, c), i, j]))); pairs.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of pairs) if (order[i] < 0 && free.has(j)) { order[i] = j; free.delete(j); }
    const rest = [...free]; for (let i = 0; i < k; i++) if (order[i] < 0) order[i] = rest.shift();
    return order;            // order[new number] = index in newC
  }

  /* the size of a picture stored as a palette: one number per pixel, just wide enough to count to k, plus three bytes per colour */
  const bitsFor = k => Math.max(1, Math.ceil(Math.log2(k)));
  const paletteBytes = (pixels, k) => Math.ceil(pixels * bitsFor(k) / 8) + 3 * k;

  const API = { rngFor, d2, nearest, assign, move, spread, same, sizes, run, randomStart, spreadStart, best, silhouettes, silhouette, stats, standardise, explained, match, relabel, bitsFor, paletteBytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.FL = API;
})(typeof window !== 'undefined' ? window : globalThis);
