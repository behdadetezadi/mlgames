/* Learn by Doing: the maths against independent calculations, and the calibration of every level. */
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('../lib/load.js');
const w = load('assets/js/core.js', 'assets/js/cases.js', 'games/reward/engine.js', 'games/reward/levels.js');
const R = w.RW, { LEVELS, judge, envOf } = w.RW_LEVELS, by = id => LEVELS.find(l => l.id === id);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

test('the update is the textbook line', () => {
  near(R.update(0, 0.5, R.target(10, 0.9, 0)), 5);
  near(R.update(0, 0.5, R.target(0, 0.9, 5)), 2.25);
  near(R.update(2, 0.1, R.target(-1, 0.5, 4)), 2 + 0.1 * (-1 + 2 - 2));
});

test('grid moves: walls and edges stop the robot, tiles pay and end', () => {
  const e = R.grid(['S#', '.G'], { tiles: { G: { r: 7, end: true } }, stepR: -1 });
  assert.equal(e.move(0, 1), 0); assert.equal(e.move(0, 0), 0); assert.equal(e.move(0, 2), 2);
  assert.deepEqual({ ...e.step(2, 1, () => 1) }, { s2: 3, r: 7, end: true, slipped: false }); assert.equal(e.step(0, 2, () => 1).r, -1);
});

test('slipping goes to each side half the time, and the odds add up', () => {
  const e = envOf(by(4)), s = 1 * 7 + 3, rng = R.rngFor('slip'), n = {}; for (let i = 0; i < 20000; i++) { const t = e.step(s, 1, rng).s2; n[t] = (n[t] || 0) + 1; }
  for (const [p, t] of e.outcomes(s, 1)) near(n[t] / 20000, p, 0.012); near(e.outcomes(s, 1).reduce((a, o) => a + o[0], 0), 1);
});

test('value iteration equals reward times discount to the power of the distance (breadth-first search)', () => {
  const l = by(3), e = envOf(l), dist = (from, ch) => { const d = { [from]: 0 }, q = [from]; while (q.length) { const s = q.shift(); if (e.cells[s] === ch) return d[s]; if (e.isEnd(s)) continue; for (let a = 0; a < 4; a++) { const t = e.move(s, a); if (!(t in d)) { d[t] = d[s] + 1; q.push(t); } } } };
  for (const [ch, , d] of l.dist) assert.equal(dist(e.start, ch), d, `distance to ${ch}`);
  for (const g of [0.5, 0.8, 0.95]) near(R.maxQ(R.valueIteration(e, g), e.start, 4), Math.max(...l.dist.map(([, r, d]) => r * g ** (d - 1))), 1e-6);
});

test('Q-learning finds the exact values of a small world', () => {
  const l = by(1), e = envOf(l), L = R.learner(e, { alpha: 0.5, gamma: 0.9, eps: 1, rule: 'q', seed: 'x', maxSteps: 400 }); for (let i = 0; i < 400; i++) L.episode();
  const q = R.valueIteration(e, 0.9); for (let s = 0; s < e.n; s++) if (e.walkable(s) && !e.isEnd(s)) for (let a = 0; a < 4; a++) near(L.q[s * 4 + a], q[s * 4 + a], 1e-3);
});

test('SARSA uses the move really made: with no exploring and one path it agrees with Q-learning', () => {
  const e = R.grid(['S.G'], { tiles: { G: { r: 1, end: true } } }), a = R.learner(e, { alpha: 0.5, gamma: 0.9, eps: 0, rule: 'q', seed: 'k' }), b = R.learner(e, { alpha: 0.5, gamma: 0.9, eps: 0, rule: 'sarsa', seed: 'k' });
  for (let i = 0; i < 60; i++) { a.episode(); b.episode(); } near(a.q[1 * 4 + 1], 1, 1e-6); near(b.q[1 * 4 + 1], 1, 1e-6); near(b.q[1], 0.9, 1e-3);
});

test('the exact chance of arriving matches walking it many times', () => {
  const l = by(4), e = envOf(l), q = R.valueIteration(e, 0.6), p = R.success(e, q, 60), rng = R.rngFor('mc'); let ok = 0;
  for (let i = 0; i < 6000; i++) { const t = R.walk(e, q, null, 60, rng); if (t.end && t.ret > 0) ok++; } near(ok / 6000, p, 0.02);
});

test('the bandit counts regret against the best machine', () => {
  const b = R.bandit([0.2, 0.9], { eps: 1, seed: 'b' }); for (let i = 0; i < 500; i++) b.visit(); near(b.regret, b.n[0] * 0.7, 1e-6); near(b.got, b.n[0] * b.q[0] + b.n[1] * b.q[1], 1e-6);
});

test('the cleaning room: picking up, putting down and parking', () => {
  const l = by(6), e = R.cleaner(l.room, { pick: 5, dump: -4, step: -1, park: 3 }), at = (p, m) => p + e.cells * m, s = l.room.spots[0];
  assert.equal(e.n, 160); let t = e.step(at(s, 7), 5); assert.equal(t.ev, null, 'nothing in the bag yet'); t = e.step(at(s, 7), 4); assert.deepEqual([t.s2, t.r, t.ev], [at(s, 6), 4, 'pick']);
  t = e.step(at(s, 6), 5); assert.deepEqual([t.s2, t.r, t.ev], [at(s, 7), -5, 'dump']); t = e.step(at(l.room.start, 0), 1); assert.deepEqual([t.end, t.r, t.ev], [true, 2, 'park']);
});

test('noughts and crosses: 5,478 positions, a draw with best play, and symmetry', () => {
  const seen = new Set(), go = (b, p) => { const k = b.join(''); if (seen.has(k)) return; seen.add(k); if (R.wins(b, 3 - p)) return; for (const i of R.freeOf(b)) { b[i] = p; go(b, 3 - p); b[i] = 0; } }; go(new Array(9).fill(0), 1);
  assert.equal(seen.size, 5478); assert.equal(R.solveT(new Array(9).fill(0), 1), 0.5);
  const a = R.ttt({ alpha: 0.2, gamma: 0.95, eps: 0.3, partner: 'self', seed: 's' }); for (let i = 0; i < 500; i++) a.game(); const v = a.values([1, 2, 0, 0, 0, 0, 0, 0, 0], 1), t = a.values([0, 0, 1, 0, 0, 2, 0, 0, 0], 1), turn = i => (i % 3) * 3 + 2 - Math.floor(i / 3); for (let i = 2; i < 9; i++) near(v[i], t[turn(i)]);
});

test('the perfect player never loses, not even to itself or a random player', () => {
  const rng = R.rngFor('pp'); for (let g = 0; g < 200; g++) { const b = new Array(9).fill(0); let p = 1; const me = g % 2 + 1; for (;;) { const f = R.freeOf(b), a = p === me ? R.perfectMove(b, p, rng) : f[Math.floor(rng() * f.length)]; b[a] = p; if (R.wins(b, p)) { assert.equal(p, me); break; } if (f.length === 1) break; p = 3 - p; } }
});

test('levels are well formed', () => {
  assert.equal(LEVELS.map(l => l.id).join(), '1,2,3,4,5,6,7');
  for (const l of LEVELS) { assert.equal(l.lesson.length, 3); for (const k of ['title', 'story', 'real', 'note']) assert.ok(l.case[k], `${l.id} ${k}`); assert.ok(l.goalHtml && l.concept); }
  assert.ok(w.PAI.cases.reward.real.body);
});

/* ------------------------------------------------------------ calibration */

const draw = (l, rng) => Object.fromEntries(l.levers.map(x => [x.id, x.seg ? x.seg[Math.floor(rng() * x.seg.length)][0] : x.list ? x.list[Math.floor(rng() * x.list.length)] : +(x.min + Math.floor(rng() * (Math.round((x.max - x.min) / x.step) + 1)) * x.step).toFixed(2)]));
for (const l of LEVELS.filter(x => x.levers)) {
  test(`level ${l.id}: the start fails, the solution passes, a guess mostly fails`, () => {
    assert.equal(judge(l, l.start).ok, false); assert.equal(judge(l, l.solution).ok, true);
/* one lever: count every setting. Several levers: draw settings at random */
    const x = l.levers[0], rng = R.rngFor('guess' + l.id), all = l.levers.length > 1 ? Array.from({ length: l.kind === 'ttt' ? 24 : 60 }, () => draw(l, rng)) : (x.list || Array.from({ length: Math.round((x.max - x.min) / x.step) + 1 }, (_, i) => +(x.min + i * x.step).toFixed(2))).map(v => ({ [x.id]: v }));
    const ok = all.filter(v => judge(l, v).ok).length; assert.ok(ok >= (l.levers.length > 1 ? 0 : 1) && ok / all.length <= 0.34, `${ok} of ${all.length} settings pass`);
  });
  test(`level ${l.id}: the same settings always give the same robot`, () => assert.equal(JSON.stringify(judge(l, l.solution)), JSON.stringify(judge(l, l.solution))));
}
test('level 1: two trips by the short way give the two updates, 5 and 2.25, and the robot then finds the way', () => {
  const l = by(1), e = envOf(l), q = new Float64Array(e.n * 4), news = [];
  for (let t = 0; t < 2; t++) { let s = e.start; for (const a of [1, 0, 1, 1, 2, 1]) { const o = e.step(s, a, () => 1), i = s * 4 + a, v = R.update(q[i], l.set.alpha, R.target(o.r, l.set.gamma, o.end ? 0 : R.maxQ(q, o.s2, 4))); if (v !== q[i]) news.push(v); q[i] = v; s = o.s2; } }
  assert.deepEqual(news, [5, 2.25, 7.5]); assert.equal(R.walk(e, new Float64Array(e.n * 4), null, 30).stuck, true, 'an untrained robot goes nowhere');
  const L = R.learner(e, Object.assign({}, l.set, { q })); for (let i = 0; i < l.autopilot; i++) L.episode(); assert.equal(R.walk(e, q, null, 30).path.length - 1, 6);
});
test('level 2: the extremes both fail', () => { for (const eps of [0, 0.5, 1]) assert.equal(judge(by(2), { eps }).ok, false); });
test('level 3: both ends of the slider fail, for different reasons', () => { assert.equal(judge(by(3), { gamma: 0.6 }).at, 'A'); assert.equal(judge(by(3), { gamma: 0.95 }).end, false); for (const g of [0.75, 0.8, 0.83]) assert.ok(judge(by(3), { gamma: g }).ok); });
test('level 4: too small and too large both fail', () => { for (const alpha of [0.01, 0.02, 0.5, 1]) assert.equal(judge(by(4), { alpha }).ok, false); });
test('level 5: Q-learning never passes, at any allowed exploring', () => { for (const eps of [0.1, 0.2, 0.3, 0.4]) assert.equal(judge(by(5), { rule: 'q', eps }).ok, false); });
test('level 6: the loopholes are real', () => {
  const s = v => judge(by(6), v).shift; assert.ok(s({ pick: 1, dump: 0, step: 0, park: 0 }).dumps > 5); const early = s({ pick: 1, dump: -5, step: -3, park: 10 }); assert.ok(early.parked && early.left > 0); const wander = s({ pick: 3, dump: -5, step: 0, park: 0 }); assert.ok(!wander.left && !wander.parked);
});
test('level 7: more games against a beginner is not enough, nor is self-play without exploring', () => { assert.equal(judge(by(7), { partner: 'random', games: 40000, eps: 0.3 }).ok, false); assert.equal(judge(by(7), { partner: 'self', games: 40000, eps: 0 }).ok, false); });
test('level 6: the robot learns what really pays best, so a sound reward is not failed for want of practice (checked by value iteration)', () => {
  const l = by(6), exact = e => { const q = new Float64Array(e.n * 6); for (let k = 0, d = 1; k < 3000 && d > 1e-9; k++) { d = 0; for (let s = 0; s < e.n; s++) if (!e.isEnd(s)) for (let a = 0; a < 6; a++) { const t = e.step(s, a), v = t.r + l.set.gamma * (t.end ? 0 : R.maxQ(q, t.s2, 6)); d = Math.max(d, Math.abs(v - q[s * 6 + a])); q[s * 6 + a] = v; } } return q; };
  for (const [pick, dump, step, park] of [[5, -5, 0, 10], [10, -10, -1, 10], [3, -3, 0, 4], [5, -5, -1, 5], [5, -5, 1, 3], [1, 0, 0, 0], [5, -5, 0, 3]]) {
    const v = { pick, dump, step, park }, e = R.cleaner(l.room, v), a = judge(l, v).shift, b = R.shift(e, exact(e), l.shift); assert.deepEqual([a.good, a.dumps > 0, a.parked, a.left], [b.good, b.dumps > 0, b.parked, b.left], JSON.stringify(v));
  }
});
