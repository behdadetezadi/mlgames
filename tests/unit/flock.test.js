/* Find the Flock: the maths against independent calculations, and the calibration of every level. */
const test = require('node:test'), assert = require('node:assert/strict');
const F = require('../../games/flock/engine.js'), { LEVELS, dataFor, PAL } = require('../../games/flock/levels.js'), P = require('../../games/flock/penguins.js');
const { load } = require('../lib/load.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const xy = lv => dataFor(lv).map(p => [p.x, p.y]);

/* ---- the maths */

test('assign and move, by hand', () => {
  const X = [[0, 0], [2, 0], [10, 0], [10, 4]], C = [[1, 1], [9, 1]], L = F.assign(X, C);
  assert.deepEqual(L, [0, 0, 1, 1]); assert.deepEqual(F.move(X, L, C), [[1, 0], [10, 2]]);
  near(F.spread(X, L, [[1, 0], [10, 2]]), (1 + 1 + 4 + 4) / 4);
  assert.deepEqual(F.move(X, [0, 0, 0, 0], C)[1], [9, 1], 'a centre without points stays');
});
test('the spread never rises, and the end is a fixed point', () => {
  const rng = F.rngFor('t1');
  for (let i = 0; i < 40; i++) {
    const X = Array.from({ length: 60 }, () => [rng(), rng(), rng()]), r = F.run(X, F.randomStart(X, 5, rng));
    r.history.forEach((h, j) => { if (j) assert.ok(h.spread <= r.history[j - 1].spread + 1e-12); });
    assert.deepEqual(F.assign(X, F.move(X, r.L, r.C)), r.L);
  }
});
test('best() finds the true optimum on small sets (checked against every possible split)', () => {
  const rng = F.rngFor('t2');
  for (let t = 0; t < 8; t++) {
    const X = Array.from({ length: 9 }, () => [rng() * 5, rng() * 5]); let opt = Infinity;
    for (let m = 1; m < 2 ** 8; m++) { const L = X.map((_, i) => (m >> i) & 1), C = F.move(X, L, [[0, 0], [0, 0]]); opt = Math.min(opt, F.spread(X, L, C)); }
    near(F.best(X, 2, rng, 40).spread, opt, 1e-9);
  }
});
test('spread-out starts follow the squared distance', () => {
  const X = [[0], [1], [3]], rng = F.rngFor('t3'); let far = 0; const N = 20000;
  for (let i = 0; i < N; i++) if (F.spreadStart(X, 2, rng, [[0]])[1][0] === 3) far++;
  near(far / N, 9 / 10, 0.01);
});
test('silhouette, worked out by hand', () => {
  /* groups {0, 2} and {10, 14}: point 0 has a = 2, b = 12 */
  const s = F.silhouettes([[0], [2], [10], [14]], [0, 0, 1, 1], 2);
  near(s[0], (12 - 2) / 12); near(s[1], (10 - 2) / 10); near(s[2], (9 - 4) / 9); near(s[3], (13 - 4) / 13);
  assert.equal(F.silhouettes([[0], [1], [9]], [0, 0, 1], 2)[2], 0, 'a group of one counts as 0');
});
test('standardising gives mean 0 and spread 1, and does not care about units', () => {
  const X = [[1, 100], [2, 300], [4, 200], [7, 900]], Z = F.standardise(X), Z2 = F.standardise(X.map(p => [p[0] * 1000, p[1]]));
  const s = F.stats(Z); s.m.forEach(m => near(m, 0)); s.sd.forEach(v => near(v, 1)); Z.forEach((z, i) => z.forEach((v, d) => near(v, Z2[i][d])));
});
test('explained variance', () => { near(F.explained([1, 1, 5, 5], [0, 0, 1, 1], 2), 1); near(F.explained([1, 5, 1, 5], [0, 0, 1, 1], 2), 0); });
test('matching groups to kinds agrees with trying every pairing', () => {
  const rng = F.rngFor('t4'), perms = a => (a.length < 2 ? [a] : a.flatMap((v, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [v, ...p])));
  for (let t = 0; t < 30; t++) {
    const L = Array.from({ length: 40 }, () => Math.floor(rng() * 4)), T = L.map(() => Math.floor(rng() * 3)), m = F.match(L, T, 4, 3);
    const best = Math.max(...perms([0, 1, 2, 3]).map(p => L.filter((g, i) => p[g] === T[i]).length)); assert.equal(m.hit, best);
  }
});
test('the size of a palette picture', () => {
  assert.deepEqual([2, 3, 4, 5, 8, 9, 16, 17, 32].map(F.bitsFor), [1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(F.paletteBytes(6144, 8), 6144 * 3 / 8 + 24);
});

/* ---- the levels: the start fails, a known solution passes, a lazy player mostly does not */

test('every level is complete and seeded', () => {
  assert.equal(LEVELS.length, 7);
  LEVELS.forEach((lv, i) => {
    assert.equal(lv.id, i + 1); for (const k of ['name', 'concept', 'goalHtml']) assert.ok(lv[k]); assert.equal(lv.lesson.length, 3); for (const k of ['title', 'story', 'real']) assert.ok(lv.case[k]);
    if (lv.gen) { assert.deepEqual(lv.gen(F.rngFor('flock-level-' + lv.id)), dataFor(lv)); dataFor(lv).forEach(p => assert.ok(p.x > lv.view.x0 && p.x < lv.view.x1 && p.y > lv.view.y0 && p.y < lv.view.y1)); }
  });
});
test('level 1: one centre per clump passes; random drops, or all in one place, mostly do not', () => {
  const lv = LEVELS[0], X = xy(lv), g = lv.goal.spread, rng = F.rngFor('c1'), N = 400; let r = 0, c = 0;
  assert.ok(F.run(X, [[1.2, 4.8], [2.6, 4.6], [1.8, 1.2], [4.8, 2]]).spread <= g);
  for (let i = 0; i < N; i++) { if (F.run(X, Array.from({ length: 4 }, () => [6 * rng(), 6 * rng()])).spread <= g) r++; const x = 0.4 + 5 * rng(), y = 0.4 + 5 * rng(); if (F.run(X, [0, 1, 2, 3].map(j => [x + 0.1 * j, y])).spread <= g) c++; }
  assert.ok(r / N < 0.5, `random ${r / N}`); assert.ok(c / N < 0.5, `clumped ${c / N}`);
});
test('level 2: both curves point at 5, and at nothing else', () => {
  const lv = LEVELS[1], X = xy(lv), R = {}; for (let k = 1; k <= lv.kMax; k++) { const b = F.best(X, k, F.rngFor(`flock-2-${k}`), 12); R[k] = { s: b.spread, q: k > 1 ? F.silhouette(X, b.L, k) : -1 }; }
  const top = Object.keys(R).reduce((a, k) => (R[k].q > R[a].q ? k : a), 1); assert.equal(+top, lv.truth);
  assert.ok(R[4].s - R[5].s > 5 * (R[5].s - R[6].s), 'the elbow is at 5'); for (let k = 2; k <= 9; k++) assert.ok(R[k].s < R[k - 1].s); assert.notEqual(lv.kStart, lv.truth);
});
test('level 3: the start is stuck, one move repairs it, and starts succeed as often as the game says', () => {
  const lv = LEVELS[2], X = xy(lv), g = lv.goal.spread, s = F.run(X, lv.start); assert.ok(s.spread > g); assert.deepEqual(F.assign(X, F.move(X, s.L, s.C)), s.L);
  const C = s.C.map(c => c.slice()); C[1] = [5.3, 4]; assert.ok(F.run(X, C).spread <= g);
  const seq = kind => [1, 2, 3, 4].map(i => F.run(X, (kind === 'random' ? F.randomStart : F.spreadStart)(X, lv.k, F.rngFor(`start-${kind}-${i}-${lv.seeds[kind]}`))).spread <= g);
  assert.deepEqual(seq('random'), [false, false, false, false]); assert.deepEqual(seq('spread').slice(0, 3), [false, false, true]);
  const rng = F.rngFor('c3'), N = 1500; let a = 0, b = 0; for (let i = 0; i < N; i++) { if (F.run(X, F.randomStart(X, 8, rng)).spread <= g) a++; if (F.run(X, F.spreadStart(X, 8, rng)).spread <= g) b++; }
  near(a / N, 1 / 8, 0.03); assert.ok(b / N > 0.38 && b / N < 0.5, `spread out ${b / N}`);
});
test('level 4: kilometres and metres both fail, standardising passes, and so does under a third of the slider', () => {
  const lv = LEVELS[3], D = dataFor(lv), sd = F.stats(xy(lv)).sd, ok = w => { const b = F.best(D.map(p => [p.x * w, p.y]), 4, F.rngFor('flock-4-4'), 12); return ['x', 'y'].every(a => F.explained(D.map(p => p[a]), b.L, 4) >= lv.goal.share); };
  assert.ok(!ok(1)); assert.ok(!ok(1000)); assert.ok(ok(sd[1] / sd[0])); let n = 0; for (let i = 0; i <= 50; i++) if (ok(2000 ** (i / 50))) n++; assert.ok(n / 51 < 0.34, `${n} of 51`);
});
test('level 5: only distance from a pin near the middle works', () => {
  const lv = LEVELS[4], D = dataFor(lv), T = D.map(p => p.t), get = { x: p => p.x, y: p => p.y, d: (p, q) => Math.hypot(p.x - q[0], p.y - q[1]), a: (p, q) => Math.atan2(p.y - q[1], p.x - q[0]) };
  const share = (q, fs) => { const b = F.best(F.standardise(D.map(p => [...fs].map(f => get[f](p, q)))), 3, F.rngFor('flock-5-3'), 12); return F.match(b.L, T, 3, 3).share; };
  assert.ok(share(lv.centre, 'd') >= 0.99); for (const fs of ['x', 'y', 'a', 'xy', 'xd', 'yd', 'da', 'xyd', 'xya', 'xyda']) assert.ok(share(lv.centre, fs) < 0.7, fs); assert.ok(share(lv.pin, 'd') < 0.7);
  for (let i = 0; i < 8; i++) assert.ok(share([lv.centre[0] + 25 * Math.cos(i), lv.centre[1] + 25 * Math.sin(i)], 'd') >= lv.goal.share, 'a little off centre is fine');
});
test('level 6: eight colours lose the kite unless you pick it; fewer are too coarse, more too big', () => {
  const lv = LEVELS[5], pic = dataFor(lv), g = lv.goal, kite = pic.kite.indexOf(1), v = (k, p) => { const r = PAL.solve(pic, k, p); return { b: F.paletteBytes(pic.px.length, k), e: PAL.err(r), k: PAL.kite(pic, r) }; };
  assert.equal(pic.px.length, 6144); assert.equal(pic.kite.reduce((a, b) => a + b), 41, 'the text says 41 pixels');
  let a = v(8, []); assert.ok(a.b <= g.bytes && a.e <= g.err && a.k > 100); a = v(8, [kite]); assert.ok(a.b <= g.bytes && a.e <= g.err && a.k <= g.kite);
  for (let k = 2; k <= 7; k++) for (const p of [[], [kite]]) assert.ok(v(k, p).e > g.err, `k = ${k}`); assert.ok(v(9, []).b > g.bytes);
  pic.kite.forEach((q, i) => { if (q && i % 5 === 0) { const r = v(8, [i]); assert.ok(r.e <= g.err && r.k <= g.kite, `kite pixel ${i}`); } });
});
test('level 7: needs three groups, one scale and bill length; 90% and 95% are both reachable', () => {
  const lv = LEVELS[6], share = (on, std, k) => { const raw = P.rows.map(r => on.map(i => r[i])), b = F.best(std ? F.standardise(raw) : raw, k, F.rngFor('flock-7-' + k), 12); return F.match(b.L, P.species, k, 3).share; };
  assert.equal(P.rows.length, 342); assert.deepEqual([0, 1, 2].map(s => P.species.filter(v => v === s).length), [151, 68, 123]);
  assert.ok(share(lv.on, false, lv.kStart) < 0.9); assert.ok(share([0, 1, 2], true, 3) >= 0.95); near(share([0, 1, 2, 3], true, 3), 0.92, 0.015);
  const sets = Array.from({ length: 15 }, (_, m) => [0, 1, 2, 3].filter(i => ((m + 1) >> i) & 1)); let n = 0, all = 0;
  for (const s of sets) for (const std of [false, true]) for (let k = 2; k <= 6; k++) { all++; if (share(s, std, k) >= lv.goal.share) { n++; assert.ok(std && k === 3 && s.includes(0)); } }
  assert.ok(n >= 3 && n / all < 0.1, `${n} of ${all}`);
});
test('the scripts load in page order, and the card and the scene are registered', () => {
  const w = load('assets/js/core.js', 'assets/js/cases.js', 'assets/js/shell.js', ...['engine', 'penguins', 'levels', 'briefing', 'scene'].map(f => `games/flock/${f}.js`));
  const c = w.PAI.cases.flock; for (const k of ['kicker', 'title', 'lead', 'scale', 'real', 'bridge']) assert.ok(c[k]); assert.equal(typeof w.PAI_SCENES.flock.draw, 'function'); assert.equal(w.FL_BRIEF.pages.length, 5);
});
