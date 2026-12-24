/* Learn by Doing: the maths. Tabular Q-learning and SARSA on small worlds, a bandit, a cleaning robot and noughts and crosses.
   No DOM and no Math.random: everything random comes from a seeded generator, so the same settings always give the same robot. */
(function (root) {
  'use strict';

  function rngFor(str) {
    str = String(str);
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = (() => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; })();
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ------------------------------------------------------------ the one rule everything here uses */

  /* what the last step was worth: the reward, plus the discounted value of where it led */
  const target = (r, gamma, next) => r + gamma * next;
  const update = (q, alpha, tgt) => q + alpha * (tgt - q);

  const maxQ = (q, s, na) => { let m = -Infinity; for (let a = 0; a < na; a++) if (q[s * na + a] > m) m = q[s * na + a]; return m; };
  /* the best action; ties go to a random one when there is an rng, otherwise to the first */
  function best(q, s, na, rng) {
    const m = maxQ(q, s, na); let pick = 0, k = 0;
    for (let a = 0; a < na; a++) if (q[s * na + a] >= m - 1e-12) { k++; if (!rng) return a; if (rng() * k < 1) pick = a; }
    return pick;
  }
  const isFlat = (q, s, na) => { for (let a = 1; a < na; a++) if (Math.abs(q[s * na + a] - q[s * na]) > 1e-9) return false; return true; };

  /* ------------------------------------------------------------ grid worlds: actions 0 up, 1 right, 2 down, 3 left */

  const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];

  /* rows: strings. '#' is a wall, 'S' the start, '.' floor; any other letter is looked up in tiles: { G: { r: 10, end: true } } */
  function grid(rows, o) {
    o = o || {};
    const h = rows.length, w = rows[0].length, n = w * h, cells = rows.join('').split(''), tiles = o.tiles || {};
    const env = { w, h, n, na: 4, cells, tiles, start: Math.max(0, cells.indexOf('S')), stepR: o.stepR || 0, slip: o.slip || 0 };
    env.move = (s, a) => { const r = Math.floor(s / w) + DR[a], c = s % w + DC[a]; if (r < 0 || c < 0 || r >= h || c >= w) return s; const t = r * w + c; return cells[t] === '#' ? s : t; };
    env.enter = t => { const k = tiles[cells[t]]; return k ? { r: k.r, end: !!k.end } : { r: env.stepR, end: false }; };
    env.outcomes = (s, a) => (env.slip ? [[1 - env.slip, env.move(s, a)], [env.slip / 2, env.move(s, (a + 1) % 4)], [env.slip / 2, env.move(s, (a + 3) % 4)]] : [[1, env.move(s, a)]]);
    env.step = (s, a, rng) => {
      let d = a; if (env.slip) { const u = rng(); if (u < env.slip) d = u < env.slip / 2 ? (a + 1) % 4 : (a + 3) % 4; }
      const s2 = env.move(s, d), e = env.enter(s2); return { s2, r: e.r, end: e.end, slipped: d !== a };
    };
    env.isEnd = s => !!(tiles[cells[s]] && tiles[cells[s]].end);
    env.walkable = s => cells[s] !== '#';
    /* drop: practice trips begin anywhere on the open floor instead of at the start */
    if (o.drop) { const open = [...Array(n).keys()].filter(s => env.walkable(s) && !env.isEnd(s)); env.practice = rng => open[Math.floor(rng() * open.length)]; }
    return env;
  }

  /* ------------------------------------------------------------ the learner. o: { alpha, gamma, eps, rule: 'q' | 'sarsa', seed, maxSteps, q (a table to go on from) } */

  function learner(env, o) {
    const na = env.na, q = o.q || new Float64Array(env.n * na), rng = rngFor(o.seed), cap = o.maxSteps || 200;
    const me = { q, ep: 0, last: null, path: null };
    const act = s => (rng() < o.eps ? Math.floor(rng() * na) : best(q, s, na, rng));
    me.episode = () => {
      let s = env.practice ? env.practice(rng) : env.start, a = act(s), ret = 0, k = 0, end = false; const path = [s];
      while (!end && k < cap) {
        const t = env.step(s, a, rng); end = t.end; ret += t.r; k++;
        const a2 = end ? 0 : act(t.s2), next = end ? 0 : o.rule === 'sarsa' ? q[t.s2 * na + a2] : maxQ(q, t.s2, na);
        const i = s * na + a, old = q[i]; q[i] = update(old, o.alpha, target(t.r, o.gamma, next));
        if (old !== q[i]) me.last = { s, a, r: t.r, next, old, now: q[i], s2: t.s2 };
        s = t.s2; a = a2; path.push(s);
      }
      me.ep++; me.path = path;
      return { ret, steps: k, end, at: s };
    };
    return me;
  }

  /* follow the best-looking action, with no exploring. A flat state (nothing learnt) stops the walk. */
  function walk(env, q, start, max, rng) {
    let s = start == null ? env.start : start, ret = 0, end = env.isEnd ? env.isEnd(s) : false; const path = [s], acts = [];
    const seen = new Set([s]);
    while (!end && path.length <= max) {
      if (isFlat(q, s, env.na)) return { path, acts, ret, end: false, stuck: true, at: s };
      const a = best(q, s, env.na), t = env.step(s, a, rng || (() => 1)); acts.push(a); s = t.s2; ret += t.r; end = t.end; path.push(s);
      if (!env.slip && !end) { if (seen.has(s)) return { path, acts, ret, end: false, stuck: true, at: s }; seen.add(s); }
    }
    return { path, acts, ret, end, stuck: false, at: s };
  }

  /* exact answers, to check the learners against */
  function valueIteration(env, gamma) {
    const q = new Float64Array(env.n * env.na);
    for (let it = 0; it < 5000; it++) {
      let d = 0;
      for (let s = 0; s < env.n; s++) {
        if (!env.walkable(s) || env.isEnd(s)) continue;
        for (let a = 0; a < env.na; a++) {
          let v = 0; for (const [p, s2] of env.outcomes(s, a)) { const e = env.enter(s2); v += p * target(e.r, gamma, e.end ? 0 : maxQ(q, s2, env.na)); }
          d = Math.max(d, Math.abs(v - q[s * env.na + a])); q[s * env.na + a] = v;
        }
      }
      if (d < 1e-10) break;
    }
    return q;
  }
  /* the exact chance that the greedy policy ends on a tile with a positive reward within max steps, luck included */
  function success(env, q, max) {
    let p = new Float64Array(env.n), win = 0; p[env.start] = 1;
    for (let k = 0; k < max; k++) {
      const nx = new Float64Array(env.n);
      for (let s = 0; s < env.n; s++) {
        if (!p[s]) continue;
        if (isFlat(q, s, env.na)) continue;
        for (const [pr, s2] of env.outcomes(s, best(q, s, env.na))) { const e = env.enter(s2); if (e.end) { if (e.r > 0) win += p[s] * pr; } else nx[s2] += p[s] * pr; }
      }
      p = nx;
    }
    return win;
  }

  /* ------------------------------------------------------------ level 2: one robot, several machines, unknown odds */

  function bandit(probs, o) {
    const rng = rngFor(o.seed), k = probs.length, n = new Array(k).fill(0), q = new Array(k).fill(0), top = Math.max(...probs);
    const me = { n, q, t: 0, regret: 0, got: 0 };
    me.visit = () => {
      let a; const explore = rng() < o.eps;
      if (explore) a = Math.floor(rng() * k);
      else { const m = Math.max(...q); const ties = q.map((v, i) => i).filter(i => q[i] === m); a = ties[Math.floor(rng() * ties.length)]; }
      const r = rng() < probs[a] ? 1 : 0;
      n[a]++; q[a] += (r - q[a]) / n[a]; me.t++; me.got += r; me.regret += top - probs[a];
      return { a, r, explore };
    };
    return me;
  }

  /* ------------------------------------------------------------ level 6: a cleaning robot whose reward the player writes
     o: { w, h, spots: [cell], dock: cell, start: cell }. State = place + n * which spots are dirty. Actions: 4 moves, 4 pick up, 5 put down.
     Everything picked up stays in the bag, so the bag is empty exactly when every spot is dirty. */
  function cleaner(o, R) {
    const w = o.w, h = o.h, cells = w * h, m = o.spots.length, all = (1 << m) - 1, env = { w, h, cells, na: 6, n: cells * (all + 1), start: o.start + cells * all, all };
    env.pos = s => s % cells; env.mask = s => Math.floor(s / cells);
    env.isEnd = s => s % cells === o.dock;
    /* it practises from every kind of evening: any place but the dock, any spots already clean */
    env.practice = rng => { let p = Math.floor(rng() * (cells - 1)); if (p >= o.dock) p++; return p + cells * Math.floor(rng() * (all + 1)); };
    env.step = (s, a) => {
      let p = s % cells, d = Math.floor(s / cells), r = R.step, ev = null, end = false;
      if (a < 4) {
        const y = Math.floor(p / w) + DR[a], x = p % w + DC[a]; if (y >= 0 && x >= 0 && y < h && x < w) p = y * w + x;
        if (p === o.dock) { r += R.park; end = true; ev = 'park'; }
      } else {
        const i = o.spots.indexOf(p);
        if (i >= 0 && a === 4 && d & (1 << i)) { d ^= 1 << i; r += R.pick; ev = 'pick'; }
        else if (i >= 0 && a === 5 && !(d & (1 << i)) && d !== all) { d |= 1 << i; r += R.dump; ev = 'dump'; }
      }
      return { s2: p + cells * d, r, end, ev };
    };
    return env;
  }
  const bits = m => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
  /* one shift with no exploring, and the score we really care about, which the robot never sees */
  function shift(env, q, steps) {
    let s = env.start, ret = 0, dumps = 0, picks = 0, parked = false; const path = [s], evs = [null];
    for (let k = 0; k < steps && !parked; k++) {
      const t = env.step(s, best(q, s, env.na)); s = t.s2; ret += t.r; if (t.ev === 'dump') dumps++; if (t.ev === 'pick') picks++; parked = t.end; path.push(s); evs.push(t.ev);
    }
    const left = bits(env.mask(s)), m = bits(env.all);
    return { path, evs, ret, dumps, picks, parked, left, clean: m - left, good: left === 0 && dumps === 0 && parked };
  }

  /* ------------------------------------------------------------ level 7: noughts and crosses
     A position is written from the point of view of whoever moves: 1 is mine, 2 is theirs, in base 3. Win 1, draw 0.5, loss 0. */
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  /* a turned or mirrored board is the same position: every code points to one representative, and to how its cells move there */
  const SYM = (() => { const rot = i => (i % 3) * 3 + 2 - Math.floor(i / 3), mir = i => i - i % 3 + 2 - i % 3, out = []; let f = i => i; for (let k = 0; k < 4; k++) { const g = f; out.push([...Array(9).keys()].map(g), [...Array(9).keys()].map(i => mir(g(i)))); f = i => rot(g(i)); } return out; })();
  const P3 = Array.from({ length: 9 }, (_, i) => 3 ** i);
  const CANON = new Int32Array(19683).fill(-1), TURN = new Uint8Array(19683);
  function canon(c) {
    if (CANON[c] >= 0) return CANON[c];
    const d = P3.map(p => Math.floor(c / p) % 3); let m = Infinity, k = 0;
    SYM.forEach((S, j) => { let v = 0; for (let i = 0; i < 9; i++) v += d[i] * P3[S[i]]; if (v < m) { m = v; k = j; } });
    TURN[c] = k; return (CANON[c] = m);
  }
  const slot = (c, i) => canon(c) * 9 + SYM[TURN[c]][i];
  const code = (b, p) => { let c = 0; for (let i = 8; i >= 0; i--) c = c * 3 + (b[i] ? (b[i] === p ? 1 : 2) : 0); return c; };
  const wins = (b, p) => { for (const l of LINES) if (b[l[0]] === p && b[l[1]] === p && b[l[2]] === p) return l; return null; };
  const freeOf = b => { const f = []; for (let i = 0; i < 9; i++) if (!b[i]) f.push(i); return f; };
  const memo = new Map();
  /* the true worth of a position for the player to move, by looking at every possible game */
  function solveT(b, p) {
    const c = code(b, p); if (memo.has(c)) return memo.get(c);
    let v = -1; const f = freeOf(b);
    if (wins(b, 3 - p)) v = 0; else if (!f.length) v = 0.5;
    else for (const i of f) { b[i] = p; v = Math.max(v, 1 - solveT(b, 3 - p)); b[i] = 0; if (v === 1) break; }
    memo.set(c, v); return v;
  }
  function perfectMove(b, p, rng) {
    let top = -1, ms = [];
    for (const i of freeOf(b)) { b[i] = p; const v = 1 - solveT(b, 3 - p); b[i] = 0; if (v > top) { top = v; ms = [i]; } else if (v === top) ms.push(i); }
    return ms[Math.floor(rng() * ms.length)];
  }

  /* o: { alpha, gamma, eps, partner: 'self' | 'random', seed } */
  function ttt(o) {
    const Q = new Float32Array(19683 * 9), rng = rngFor(o.seed), b = new Array(9).fill(0), me = { Q, games: 0 };
    const mx = (c, f) => { let m = -Infinity; for (const i of f) if (Q[slot(c, i)] > m) m = Q[slot(c, i)]; return m; };
    me.greedy = (bd, p, r) => { const f = freeOf(bd), c = code(bd, p), m = mx(c, f); if (!r) return f.find(i => Q[slot(c, i)] >= m - 1e-9); const t = f.filter(i => Q[slot(c, i)] >= m - 1e-9); return t[Math.floor(r() * t.length)]; };
    me.values = (bd, p) => { const c = code(bd, p); return Array.from({ length: 9 }, (_, i) => (bd[i] ? null : Q[slot(c, i)])); };
    const learn = (i, t) => { Q[i] = update(Q[i], o.alpha, t); };
    me.game = () => {
      b.fill(0); const prev = [0, -1, -1], mine = me.games % 2 + 1; let p = 1;
      for (;;) {
        const f = freeOf(b), learns = o.partner === 'self' || p === mine, c = code(b, p);
        if (learns && prev[p] >= 0) learn(prev[p], o.gamma * mx(c, f));
        const a = !learns || rng() < o.eps ? f[Math.floor(rng() * f.length)] : me.greedy(b, p, rng);
        b[a] = p; const i = learns ? slot(c, a) : -1, foe = 3 - p;
        if (wins(b, p)) { if (i >= 0) learn(i, 1); if (prev[foe] >= 0) learn(prev[foe], 0); break; }
        if (f.length === 1) { if (i >= 0) learn(i, 0.5); if (prev[foe] >= 0) learn(prev[foe], 0.5); break; }
        prev[p] = i; p = foe;
      }
      me.games++;
    };
    return me;
  }
  /* games against the perfect player, half of them moving first */
  function exam(agent, n, seed) {
    const rng = rngFor(seed); const out = { win: 0, draw: 0, loss: 0, n, lost: null };
    for (let g = 0; g < n; g++) {
      const b = new Array(9).fill(0), mine = g % 2 + 1; let p = 1; const moves = [];
      for (;;) {
        const a = p === mine ? agent.greedy(b, p) : perfectMove(b, p, rng); b[a] = p; moves.push(a);
        if (wins(b, p)) { if (p === mine) out.win++; else { out.loss++; if (!out.lost) out.lost = { moves, mine }; } break; }
        if (moves.length === 9) { out.draw++; break; }
        p = 3 - p;
      }
    }
    return out;
  }

  const API = { rngFor, target, update, maxQ, best, isFlat, DR, DC, grid, learner, walk, valueIteration, success, bandit, cleaner, bits, shift, LINES, code, wins, freeOf, solveT, perfectMove, ttt, exam };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.RW = API;
})(typeof window !== 'undefined' ? window : globalThis);
