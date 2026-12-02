/* Ask Around: the k-nearest-neighbours engine. Pure logic, no DOM; it runs in the page and in Node.
   A point is { id, x, y, c } with c = 0 (class A) or 1 (class B).
   A model is { k, p, vote, s }:
     k     how many neighbours vote
     p     1 for Manhattan distance, 2 for Euclidean
     vote  'equal' (one vote each) or 'inverse' (a vote of 1 / distance)
     s     [sx, sy]: each feature is multiplied by this before a distance is taken, so scaling and weights both live here
   "ref" is the memory the model searches: the training points, or the few of them you chose to keep. */
(function (root) {
  'use strict';

  const TINY = 1e-9;
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const std = a => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / (a.length || 1)) || 1; };

  /* the multipliers for the two features: weights w, optionally after standardising (dividing by each feature's spread) */
  function scales(ref, standard, w) {
    w = w || [1, 1];
    const sd = standard ? [std(ref.map(p => p.x)), std(ref.map(p => p.y))] : [1, 1];
    return [w[0] / sd[0], w[1] / sd[1]];
  }
  /* params are what a player sets: { k, vote, std, w: [w1, w2], p } */
  const modelFrom = (ref, q) => ({ k: q.k || 5, p: q.p || 2, vote: q.vote || 'equal', s: scales(ref, !!q.std, q.w) });

  const dist = (a, b, m) => {
    const dx = (a.x - b.x) * m.s[0], dy = (a.y - b.y) * m.s[1];
    return m.p === 1 ? Math.abs(dx) + Math.abs(dy) : Math.sqrt(dx * dx + dy * dy);
  };

  /* the k nearest points of ref to q, nearest first: [{ p, d }]. skipId leaves one point out, so a point never votes for itself */
  function neighbours(ref, q, m, skipId, kk) {
    const k = kk || m.k, best = [];
    for (let i = 0; i < ref.length; i++) {
      const r = ref[i];
      if (r.id === skipId) continue;
      const d = dist(r, q, m);
      let j;
      if (best.length < k) { best.push({ p: r, d }); j = best.length - 1; }
      else if (d < best[k - 1].d) { best[k - 1] = { p: r, d }; j = k - 1; }
      else continue;
      while (j > 0 && best[j - 1].d > best[j].d) { const t = best[j - 1]; best[j - 1] = best[j]; best[j] = t; j--; }
    }
    return best;
  }

  const weightOf = (d, vote) => (vote === 'inverse' ? 1 / Math.max(d, TINY) : 1);

  /* count the votes: weight per class, head count per class, and the winner (a tie goes to the nearest neighbour) */
  function tally(neigh, vote) {
    const w = [0, 0], n = [0, 0];
    for (const { p, d } of neigh) { w[p.c] += weightOf(d, vote); n[p.c]++; }
    const label = w[0] > w[1] + 1e-12 ? 0 : w[1] > w[0] + 1e-12 ? 1 : (neigh.length ? neigh[0].p.c : 0);
    return { w, n, label };
  }

  function predict(ref, q, m, skipId) {
    const neigh = neighbours(ref, q, m, skipId), t = tally(neigh, m.vote);
    return { label: t.label, w: t.w, n: t.n, neigh, radius: neigh.length ? neigh[neigh.length - 1].d : 0 };
  }

  /* how a model does on `pts` with `ref` as its memory. loo: a point of ref never votes for itself.
     recall[c] is the share of class c found; wrong lists the ids that were called wrongly. */
  function evaluate(ref, pts, m, loo) {
    let ok = 0; const hit = [0, 0], cnt = [0, 0], wrong = [];
    for (const p of pts) {
      const r = predict(ref, p, m, loo ? p.id : undefined);
      cnt[p.c]++;
      if (r.label === p.c) { ok++; hit[p.c]++; } else wrong.push(p.id);
    }
    return { acc: pts.length ? ok / pts.length : 0, recall: [cnt[0] ? hit[0] / cnt[0] : 1, cnt[1] ? hit[1] / cnt[1] : 1], hit, cnt, wrong, n: pts.length };
  }

  /* accuracy for k = 1..kmax, from one sorted neighbour list per point */
  function curve(ref, pts, m, kmax, loo) {
    const out = new Array(kmax).fill(0);
    for (const p of pts) {
      const neigh = neighbours(ref, p, m, loo ? p.id : undefined, kmax), w = [0, 0];
      let last = false;
      for (let k = 1; k <= kmax; k++) {
        if (k <= neigh.length) {
          const { p: r, d } = neigh[k - 1]; w[r.c] += weightOf(d, m.vote);
          const label = w[0] > w[1] + 1e-12 ? 0 : w[1] > w[0] + 1e-12 ? 1 : neigh[0].p.c;
          last = label === p.c;
        }
        if (last) out[k - 1]++;
      }
    }
    return out.map(a => a / (pts.length || 1));
  }

  /* the class of every cell of an nx x ny grid over view {x0, x1, y0, y1} (ny defaults to nx); margin runs from -1 (all A) to 1 (all B) */
  function grid(ref, m, view, nx, ny) {
    ny = ny || nx;
    const label = new Uint8Array(nx * ny), margin = new Float32Array(nx * ny), R = ref.length;
    if (!R) return { label, margin, nx, ny, empty: true };
    const k = Math.min(m.k, R), sx = m.s[0], sy = m.s[1];
    const rx = ref.map(r => r.x * sx), ry = ref.map(r => r.y * sy), rc = ref.map(r => r.c);
    const bd = new Float64Array(k), bi = new Int32Array(k), manhattan = m.p === 1;
    for (let j = 0; j < ny; j++) {
      const qy = (view.y1 - (j + 0.5) / ny * (view.y1 - view.y0)) * sy;
      for (let i = 0; i < nx; i++) {
        const qx = (view.x0 + (i + 0.5) / nx * (view.x1 - view.x0)) * sx;
        let cnt = 0;
        for (let t = 0; t < R; t++) {
          const dx = rx[t] - qx, dy = ry[t] - qy, d = manhattan ? Math.abs(dx) + Math.abs(dy) : dx * dx + dy * dy;
          let u;
          if (cnt < k) u = cnt++;
          else if (d < bd[k - 1]) u = k - 1;
          else continue;
          while (u > 0 && bd[u - 1] > d) { bd[u] = bd[u - 1]; bi[u] = bi[u - 1]; u--; }
          bd[u] = d; bi[u] = t;
        }
        let wa = 0, wb = 0;
        for (let u = 0; u < cnt; u++) {
          const v = m.vote === 'inverse' ? 1 / Math.max(manhattan ? bd[u] : Math.sqrt(bd[u]), TINY) : 1;
          if (rc[bi[u]]) wb += v; else wa += v;
        }
        const at = j * nx + i, tot = wa + wb;
        label[at] = wb > wa + 1e-12 ? 1 : wa > wb + 1e-12 ? 0 : rc[bi[0]];
        margin[at] = tot ? (wb - wa) / tot : 0;
      }
    }
    return { label, margin, nx, ny };
  }

  /* every combination of the settings a level offers, judged by leave-one-out; the middle of a plateau of ties wins.
     space: { k: [..], vote: [..], std: [..], w2: [..] } */
  function search(ref, space, score) {
    const all = [];
    for (const k of space.k || [5]) for (const vote of space.vote || ['equal']) for (const std of space.std || [false]) for (const w2 of space.w2 || [1]) {
      const params = { k, vote, std, w: [1, w2] }, st = evaluate(ref, ref, modelFrom(ref, params), true);
      all.push({ params, st, sc: score ? score(st) : st.acc });
    }
    const top = Math.max(...all.map(a => a.sc)), ties = all.filter(a => a.sc >= top - 1e-9);
    return { best: ties[Math.floor((ties.length - 1) / 2)], all };
  }

  /* the memory a greedy bot would keep: add, one at a time, the point that makes 1-NN on all of ref the most accurate */
  function greedyKeep(ref, budget, m) {
    const mm = { k: 1, p: (m && m.p) || 2, vote: 'equal', s: (m && m.s) || [1, 1] }, n = ref.length;
    const D = ref.map(a => ref.map(b => dist(a, b, mm)));
    const near = new Float64Array(n).fill(Infinity), lab = new Int8Array(n).fill(-1), kept = [];
    for (let step = 0; step < Math.min(budget, n); step++) {
      let pick = -1, bestOk = -1, bestTie = Infinity;
      for (let c = 0; c < n; c++) {
        if (kept.includes(c)) continue;
        let ok = 0, tie = 0;
        for (let i = 0; i < n; i++) {
          const d = D[i][c], l = d < near[i] ? ref[c].c : lab[i];
          if (l === ref[i].c) ok++;
          tie += Math.min(d, near[i]);
        }
        if (ok > bestOk || (ok === bestOk && tie < bestTie)) { bestOk = ok; bestTie = tie; pick = c; }
      }
      kept.push(pick);
      for (let i = 0; i < n; i++) if (D[i][pick] < near[i]) { near[i] = D[i][pick]; lab[i] = ref[pick].c; }
    }
    return kept.map(i => ref[i].id);
  }

  const API = { scales, modelFrom, dist, neighbours, tally, predict, evaluate, curve, grid, search, greedyKeep, std, mean };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KN = API;
})(typeof window !== 'undefined' ? window : globalThis);
