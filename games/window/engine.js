/* Slide the Window: the maths. Pictures are arrays of rows, filters are 3 x 3 (or k x k) arrays of rows.
   "Convolution" here is what neural-network libraries compute: the filter is not flipped (strictly, cross-correlation). */
(function (root) {
  'use strict';

  const grid = (h, w, f) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (typeof f === 'function' ? f(r, c) : f)));
  const clone = g => g.map(r => r.slice());
  const same = (a, b) => a.length === b.length && a.every((r, i) => r.length === b[i].length && r.every((v, j) => Math.abs(v - b[i][j]) < 1e-9));

  /* the size of the output along one side, and what is left over when the window does not land on the last pixel */
  function outSize(n, k, s, p) { const span = n + 2 * p - k; return span < 0 ? { size: 0, rest: 0, raw: 0, exact: false } : { size: Math.floor(span / s) + 1, rest: span % s, raw: span / s + 1, exact: span % s === 0 }; }

  function pad(img, p) { const h = img.length, w = img[0].length; return grid(h + 2 * p, w + 2 * p, (r, c) => (r < p || c < p || r >= h + p || c >= w + p ? 0 : img[r - p][c - p])); }

  /* one window: the products and their sum. r, c are the top-left corner in the (padded) picture */
  function windowAt(img, ker, r, c, scale) {
    const k = ker.length, terms = []; let sum = 0;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const x = img[r + i][c + j], w = ker[i][j]; terms.push({ x, w, v: x * w }); sum += x * w; }
    return { terms, sum, out: sum * (scale || 1) };
  }
  function conv(img, ker, o) {
    o = o || {}; const s = o.stride || 1, X = o.pad ? pad(img, o.pad) : img, k = ker.length;
    const H = outSize(X.length, k, s, 0).size, W = outSize(X[0].length, k, s, 0).size;
    return grid(H, W, (r, c) => { let v = 0; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) v += X[r * s + i][c * s + j] * ker[i][j]; return v * (o.scale || 1); });
  }
  const relu = g => g.map(r => r.map(v => (v > 0 ? v : 0)));
  const mean = g => g.flat().reduce((a, b) => a + b, 0) / (g.length * g[0].length);

  /* tiles of size m that do not overlap */
  function pool(g, m, kind) {
    return grid(Math.floor(g.length / m), Math.floor(g[0].length / m), (r, c) => { let mx = -Infinity, sm = 0; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const v = g[r * m + i][c * m + j]; if (v > mx) mx = v; sm += v; } return kind === 'avg' ? sm / (m * m) : mx; });
  }
  function shift(img, dr, dc, fill) { const h = img.length, w = img[0].length; return grid(h, w, (r, c) => { const y = r - dr, x = c - dc; return y >= 0 && x >= 0 && y < h && x < w ? img[y][x] : fill || 0; }); }

  /* ------------------------------------------------------------ level 2: which output cells sit on which kind of edge */

  const EDGE_X = [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]], EDGE_Y = [[-1, -1, -1], [0, 0, 0], [1, 1, 1]];
  function kinds(clean) { const gx = conv(clean, EDGE_X), gy = conv(clean, EDGE_Y); return gx.map((row, r) => row.map((v, c) => (v && gy[r][c] ? 'corner' : v ? 'v' : gy[r][c] ? 'h' : 'flat'))); }
  /* lit: the size of the answer reaches T. Vertical edges should be lit, horizontal edges and plain areas dark; corners do not count */
  function edgeScore(out, kind, T) {
    let v = 0, vl = 0, o = 0, od = 0, weakest = Infinity, strongest = 0;
    out.forEach((row, r) => row.forEach((x, c) => { const a = Math.abs(x), k = kind[r][c]; if (k === 'v') { v++; if (a >= T) vl++; weakest = Math.min(weakest, a); } else if (k !== 'corner') { o++; if (a < T) od++; strongest = Math.max(strongest, a); } }));
    return { lit: vl / v, dark: od / o, nV: v, nO: o, nLit: vl, nDark: od, weakest, strongest, ratio: strongest ? weakest / strongest : weakest ? Infinity : 0 };
  }

  /* ------------------------------------------------------------ level 3: how much of the picture matches the target
     cells that are blank in both do not count, or an empty corner would give free points */
  function match(out, target, tol) { let n = 0, ok = 0; target.forEach((row, r) => row.forEach((t, c) => { const v = out[r][c]; if (Math.abs(t) < 1e-9 && Math.abs(v) < 1e-9) return; n++; if (Math.abs(v - t) <= (tol || 1e-6)) ok++; })); return n ? ok / n : 1; }

  /* ------------------------------------------------------------ level 5: compare pooled maps with remembered ones */

  const dist = (a, b) => a.reduce((s, g, m) => s + g.reduce((q, row, r) => q + row.reduce((z, v, c) => z + Math.abs(v - b[m][r][c]), 0), 0), 0);
  const maps = (img, kers, o) => kers.map(k => relu(conv(img, k, { pad: 1, scale: o && o.scale })));
  const pooled = (img, kers, m, kind, o) => maps(img, kers, o).map(g => pool(g, m, kind));
  /* the answer is the nearest memory; a tie for first place is no answer at all (-1) */
  function nearest(sig, memory) {
    const d = memory.map(m => dist(sig, m)), lo = Math.min(...d), first = d.findIndex(v => v - lo < 1e-9);
    return { d, pick: d.filter(v => v - lo < 1e-9).length > 1 ? -1 : first };
  }

  /* ------------------------------------------------------------ level 6: a stack of layers
     layer: { k, s, w }  (a filter keeps the picture's size, s = 1; a pool halves it, k = s = 2, w = 0) */
  function stack(layers, n) {
    let r = 1, j = 1, size = n, w = 0; const steps = [{ r, j, size, w }];
    for (const l of layers) { r += (l.k - 1) * j; j *= l.s; size = Math.floor(size / l.s); w += l.w; steps.push({ r, j, size, w }); }
    return { r, j, size, w, steps };
  }

  /* ------------------------------------------------------------ level 7: features and a straight line between two groups */

  /* "how much of this pattern is in the picture": positive answers only, averaged over all windows */
  const feature = (img, ker) => mean(relu(conv(img, ker)));
  /* Fisher's linear discriminant on two features. Returns { w:[a,b], c }: a*f1 + b*f2 + c > 0 means the second class */
  function lda(F, y) {
    const m = [[0, 0], [0, 0]], n = [0, 0]; F.forEach((f, i) => { n[y[i]]++; m[y[i]][0] += f[0]; m[y[i]][1] += f[1]; });
    m.forEach((v, k) => { v[0] /= n[k]; v[1] /= n[k]; });
    let a = 0, b = 0, d = 0; F.forEach((f, i) => { const u = f[0] - m[y[i]][0], v = f[1] - m[y[i]][1]; a += u * u; b += u * v; d += v * v; });
    const q = F.length - 2, eps = 1e-6 * (a + d) / q + 1e-9; a = a / q + eps; b /= q; d = d / q + eps;
    const det = a * d - b * b, u = m[1][0] - m[0][0], v = m[1][1] - m[0][1];
    if (!(det > 1e-15)) return { w: [0, 0], c: -1, m };
    const w = [(d * u - b * v) / det, (a * v - b * u) / det];
    return { w, c: -(w[0] * (m[0][0] + m[1][0]) + w[1] * (m[0][1] + m[1][1])) / 2, m };
  }
  const lineSays = (l, f) => (l.w[0] * f[0] + l.w[1] * f[1] + l.c > 0 ? 1 : 0);
  const lineAcc = (l, F, y) => F.filter((f, i) => lineSays(l, f) === y[i]).length / F.length;

  const API = { grid, clone, same, outSize, pad, windowAt, conv, relu, mean, pool, shift, kinds, edgeScore, match, dist, maps, pooled, nearest, stack, feature, lda, lineSays, lineAcc, EDGE_X, EDGE_Y };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WI = API;
})(typeof window !== 'undefined' ? window : globalThis);
