/* Roll Downhill: gradient descent. Pure functions, no DOM, no Math.random.

   A problem is { dim, f(w), g(w), ... } with w an array of 1 or 2 numbers. A straight-line fit also has gb(w, rows), the gradient on some
   rows only, and n, the number of rows. Loss everywhere is HALF the mean squared error: the half cancels the 2 that differentiating
   brings down, so the slope is simply the average of (error x feature). */
(function (root) {
  'use strict';
  const sum = a => a.reduce((s, v) => s + v, 0), mean = a => sum(a) / a.length;

  /* ------------------------------------------------------------ landscapes */

  /* a bowl with one knob: L = a/2 (w - c)^2. a is the curvature: how fast the slope grows as you walk away from the bottom */
  const bowl = (a, c) => ({ dim: 1, a, f: w => 0.5 * a * (w[0] - c) ** 2, g: w => [a * (w[0] - c)], H: [[a]], min: { w: [c], L: 0 }, sharp: a });

  /* a two-weight linear model, prediction = m + w1 x1 + w2 x2, where m is a fixed number (0 when one of the columns is all ones) */
  function linear(X, y, m) {
    const n = y.length, t = y.map(v => v - (m || 0));
    const H = [[0, 0], [0, 0]], q = [0, 0]; let c = 0;
    for (let i = 0; i < n; i++) { const [a, b] = X[i]; H[0][0] += a * a / n; H[0][1] += a * b / n; H[1][1] += b * b / n; q[0] += a * t[i] / n; q[1] += b * t[i] / n; c += t[i] * t[i] / n; }
    H[1][0] = H[0][1];
    const f = w => 0.5 * (H[0][0] * w[0] * w[0] + 2 * H[0][1] * w[0] * w[1] + H[1][1] * w[1] * w[1] - 2 * (q[0] * w[0] + q[1] * w[1]) + c);
    const g = w => [H[0][0] * w[0] + H[0][1] * w[1] - q[0], H[1][0] * w[0] + H[1][1] * w[1] - q[1]];
    const gb = (w, rows) => { let a = 0, b = 0; for (const i of rows) { const e = w[0] * X[i][0] + w[1] * X[i][1] - t[i]; a += e * X[i][0]; b += e * X[i][1]; } return [a / rows.length, b / rows.length]; };
    const det = H[0][0] * H[1][1] - H[0][1] ** 2, w = [(q[0] * H[1][1] - H[0][1] * q[1]) / det, (H[0][0] * q[1] - H[0][1] * q[0]) / det];
    const ev = eig(H);
    return { dim: 2, n, H, f, g, gb, predict: (w, r) => (m || 0) + w[0] * r[0] + w[1] * r[1], min: { w, L: f(w) }, sharp: ev[0], flat: ev[1] };
  }

  /* the two curvatures of a bowl: the steepest direction first */
  function eig(H) { const t = H[0][0] + H[1][1], d = H[0][0] * H[1][1] - H[0][1] * H[1][0], s = Math.sqrt(Math.max(0, t * t / 4 - d)); return [t / 2 + s, t / 2 - s]; }

  /* a lake floor: a wide shallow dish with round holes in it. holes: [{ x, y, depth, r }] */
  function lake(o) {
    const f = w => { let v = o.top + 0.5 * o.dish * ((w[0] - o.cx) ** 2 + (w[1] - o.cy) ** 2); for (const h of o.holes) v -= h.depth * Math.exp(-((w[0] - h.x) ** 2 + (w[1] - h.y) ** 2) / (2 * h.r * h.r)); return v; };
    const g = w => { const s = [o.dish * (w[0] - o.cx), o.dish * (w[1] - o.cy)]; for (const h of o.holes) { const dx = w[0] - h.x, dy = w[1] - h.y, k = h.depth * Math.exp(-(dx * dx + dy * dy) / (2 * h.r * h.r)) / (h.r * h.r); s[0] += k * dx; s[1] += k * dy; } return s; };
    return { dim: 2, f, g };
  }

  /* ------------------------------------------------------------ features */

  const centre = col => { const m = mean(col); return { m, s: Math.sqrt(mean(col.map(v => (v - m) ** 2))) }; };
  /* rows of two raw features -> rows with the average taken off, and divided by the spread when std is true */
  function features(rows, st, std) { return rows.map(r => r.map((v, j) => (v - st[j].m) / (std ? st[j].s : 1))); }
  const statsOf = rows => [0, 1].map(j => centre(rows.map(r => r[j])));
  const rmse = (p, w, X, y) => Math.sqrt(mean(X.map((r, i) => (p.predict(w, r) - y[i]) ** 2)));

  /* ------------------------------------------------------------ descent
     o: { start, lr, beta (momentum), steps, batch (rows per step, 0 = all), decay (true: the rate shrinks evenly to zero), rng, blowAt } */

  function begin(p, o) {
    const w = o.start.slice(), L = p.f(w);
    return { p, o, k: 0, v: w.map(() => 0), order: [], path: [{ w, L, g: p.g(w), eta: o.lr }], blown: false, blowAt: o.blowAt || Math.max(1e-9, L) * 60 };
  }
  function drawBatch(r) {
    const n = r.p.n, b = r.o.batch, out = [];
    while (out.length < b) {
      if (!r.order.length) { r.order = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r.o.rng() * (i + 1)); [r.order[i], r.order[j]] = [r.order[j], r.order[i]]; } }
      out.push(r.order.pop());
    }
    return out;
  }
  const rate = (o, k) => (o.decay ? o.lr * (1 - k / o.steps) : o.lr);
  function advance(r) {
    if (done(r)) return r;
    const o = r.o, cur = r.path[r.path.length - 1], sub = o.batch && o.batch < r.p.n;
    const g = sub ? r.p.gb(cur.w, drawBatch(r)) : cur.g, eta = rate(o, r.k);
    r.v = r.v.map((v, i) => (o.beta || 0) * v + g[i]);
    const w = cur.w.map((x, i) => x - eta * r.v[i]), L = r.p.f(w);
    cur.used = g; cur.eta = eta; cur.vel = r.v;
    r.k++; r.path.push({ w, L, g: r.p.g(w), eta: rate(o, r.k) });
    if (!isFinite(L) || L > r.blowAt) r.blown = true;
    return r;
  }
  const done = r => r.blown || r.k >= r.o.steps;
  const last = r => r.path[r.path.length - 1];
  function run(p, o) { const r = begin(p, o); while (!done(r)) advance(r); return r; }

  /* ------------------------------------------------------------ drawing help: heights on a grid and the lines of equal height */

  function heights(f, box, n) {
    const z = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) z[j * n + i] = f([box.x0 + (box.x1 - box.x0) * i / (n - 1), box.y0 + (box.y1 - box.y0) * j / (n - 1)]);
    return z;
  }
  /* marching squares; returns segments [x0, y0, x1, y1] in grid units */
  function isoline(z, n, level) {
    const out = [], cut = (a, b) => (level - a) / (b - a);
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = z[j * n + i], b = z[j * n + i + 1], c = z[(j + 1) * n + i + 1], d = z[(j + 1) * n + i], p = [];
      if ((a < level) !== (b < level)) p.push([i + cut(a, b), j]);
      if ((b < level) !== (c < level)) p.push([i + 1, j + cut(b, c)]);
      if ((d < level) !== (c < level)) p.push([i + cut(d, c), j + 1]);
      if ((a < level) !== (d < level)) p.push([i, j + cut(a, d)]);
      if (p.length === 2) out.push([p[0][0], p[0][1], p[1][0], p[1][1]]);
      else if (p.length === 4) { out.push([p[0][0], p[0][1], p[1][0], p[1][1]], [p[2][0], p[2][1], p[3][0], p[3][1]]); }
    }
    return out;
  }

  const API = { bowl, linear, eig, lake, features, statsOf, rmse, begin, advance, done, last, run, heights, isoline, mean };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DE = API;
})(typeof window !== 'undefined' ? window : globalThis);
