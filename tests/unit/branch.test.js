/* Branch Out: the tree engine against brute force, and every level's calibration. */
const { test } = require('node:test'), assert = require('node:assert/strict');
const T = require('../../games/branch/tree.js'), { LEVELS, dataFor, visitorsFor } = require('../../games/branch/levels.js'), { rngFor } = require('../../games/knn/levels.js');

const gini = ps => { const n = ps.length, b = ps.filter(p => p.c).length; return n ? 1 - (b / n) ** 2 - ((n - b) / n) ** 2 : 0; };
const cost = (ps, a, t) => { const l = ps.filter(p => p[a] <= t), r = ps.filter(p => p[a] > t); return (l.length * gini(l) + r.length * gini(r)) / ps.length; };

test('the best split equals trying every threshold by hand', () => {
  const r = rngFor('cart');
  for (let i = 0; i < 200; i++) {
    const n = 4 + Math.floor(r() * 30), ps = Array.from({ length: n }, () => ({ x: Math.round(r() * 12) / 2 - 3, y: Math.round(r() * 60) / 10 - 3, c: r() < 0.5 ? 1 : 0 })), s = T.bestSplit(ps);
    let best = 0; for (const a of ['x', 'y']) for (const p of ps) if (ps.some(q => q[a] > p[a])) best = Math.max(best, gini(ps) - cost(ps, a, p[a]));
    assert.ok(Math.abs(s.gain - best) < 1e-9, `${s.gain} against ${best}`); assert.ok(Math.abs(gini(ps) - cost(ps, s.axis, s.t) - s.gain) < 1e-9);
  }
});
test('cutting, routing, pruning and predicting agree', () => {
  const d = dataFor(LEVELS[5]), { tree, history } = T.greedy(d.train, 5), routes = T.route(tree, d.train);
  assert.equal(T.leaves(tree).length, 5); assert.equal(history.length, 5);
  assert.equal(T.leaves(tree).reduce((s, l) => s + routes.get(l.id).length, 0), d.train.length, 'every point lands in one leaf');
  for (const l of T.leaves(tree)) for (const p of routes.get(l.id)) { assert.equal(T.findLeafAt(tree, p.x, p.y).id, l.id); assert.ok(T.inside(l, p)); }
  assert.ok(T.weightedGini(tree, d.train) < T.weightedGini(history[0], d.train));
  T.prune(tree); assert.equal(T.leaves(tree).length, 1); assert.ok(T.accuracy(T.refresh(tree, d.train), d.train) >= 0.5);
});
test('XOR: no first cut gains anything worth having', () => assert.ok(T.bestSplit(dataFor(LEVELS[2]).train).gain < 0.05));

/* what a thoughtful player can do: try every first cut, then let greedy finish; judged on the training points alone */
function lookAhead(pts, leaves) {
  let best = null;
  for (const axis of ['x', 'y']) for (const t of T.candidates(pts, axis)) {
    const tree = T.newTree(pts); T.applySplit(tree, tree, pts, axis, t);
    while (T.leaves(tree).length < leaves) {
      const r = T.route(tree, pts); let pick = null;
      for (const l of T.leaves(tree)) { const ps = r.get(l.id), s = ps.length > 1 && T.bestSplit(ps); if (s && s.gain > 1e-9 && (!pick || s.gain * ps.length > pick.v)) pick = { l, ps, s, v: s.gain * ps.length }; }
      if (!pick) break; T.applySplit(tree, pick.l, pick.ps, pick.s.axis, pick.s.t);
    }
    const acc = T.accuracy(tree, pts); if (!best || acc > best.acc) best = { tree, acc };
  }
  return best.tree;
}
for (const lv of LEVELS) test(`level ${lv.id} (${lv.name}) starts unsolved and its goal is within the leaf budget`, () => {
  const d = dataFor(lv), g = lv.goal, on = g.on === 'test' ? d.test : d.train, stump = T.newTree(d.train);
  assert.deepEqual(dataFor(lv), d, 'the same points every time');
  assert.ok([...d.train, ...d.test, ...visitorsFor(lv)].every(p => Math.abs(p.x) <= 3 && Math.abs(p.y) <= 3), 'points are on the plane');
  assert.ok(T.accuracy(stump, on) < g.acc, 'an uncut plane fails');
  const trees = [T.greedy(d.train, g.maxLeaves).tree, lookAhead(d.train, g.maxLeaves)], acc = trees.map(t => T.accuracy(t, on));
  assert.ok(Math.max(...acc) >= g.acc, `goal ${g.acc}, greedy and look-ahead reach ${acc.map(a => a.toFixed(3))}`);
  assert.ok(lv.par <= g.maxLeaves);
  const atPar = [T.greedy(d.train, lv.par).tree, lookAhead(d.train, lv.par)].map(t => T.accuracy(t, on));
  assert.ok(Math.max(...atPar) >= g.acc, `three stars need ${lv.par} leaves; best found ${atPar.map(a => a.toFixed(3))}`);
});
