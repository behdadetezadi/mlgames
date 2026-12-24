/* Ask Around: the engine against a plain reimplementation, and every level's calibration (the checks of tools/check_knn_levels.js). */
const { test } = require('node:test'), assert = require('node:assert/strict');
const KN = require('../../games/knn/engine.js'), { LEVELS, dataFor, rngFor } = require('../../games/knn/levels.js');

/* the slow, obvious version: sort everything, count */
function brute(ref, q, m, skip) {
  const d = ref.filter(p => p.id !== skip).map(p => { const dx = Math.abs(p.x - q.x) * m.s[0], dy = Math.abs(p.y - q.y) * m.s[1]; return { p, d: m.p === 1 ? dx + dy : Math.hypot(dx, dy) }; }).sort((a, b) => a.d - b.d).slice(0, m.k);
  const w = [0, 0]; d.forEach(e => { w[e.p.c] += m.vote === 'inverse' ? 1 / Math.max(e.d, 1e-9) : 1; });
  return { d: d.map(e => e.d), label: Math.abs(w[0] - w[1]) < 1e-9 ? d[0].p.c : w[1] > w[0] ? 1 : 0 };
}
const rand = (r, n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, x: r() * 6 - 3, y: r() * 6 - 3, c: r() < 0.5 ? 1 : 0 }));

test('neighbours and votes equal the brute-force answer', () => {
  const r = rngFor('brute');
  for (let i = 0; i < 400; i++) {
    const ref = rand(r, 5 + Math.floor(r() * 40)), m = { k: 1 + Math.floor(r() * 9), p: r() < 0.5 ? 1 : 2, vote: r() < 0.5 ? 'equal' : 'inverse', s: [0.2 + r() * 2, 0.2 + r() * 2] };
    const q = { x: r() * 6 - 3, y: r() * 6 - 3 }, a = KN.predict(ref, q, m), b = brute(ref, q, m);
    assert.equal(a.neigh.length, b.d.length); a.neigh.forEach((n, j) => assert.ok(Math.abs(n.d - b.d[j]) < 1e-9)); assert.equal(a.label, b.label);
    assert.equal(KN.predict(ref, ref[0], m, ref[0].id).label, brute(ref, ref[0], m, ref[0].id).label, 'leave one out');
  }
});
test('the accuracy curve equals evaluating each k', () => {
  const d = dataFor(LEVELS[1]);
  for (const loo of [false, true]) for (const vote of ['equal', 'inverse']) { const m = { k: 1, p: 2, vote, s: [1, 1] }, c = KN.curve(d.train, d.train, m, 15, loo); c.forEach((v, i) => assert.equal(v, KN.evaluate(d.train, d.train, { ...m, k: i + 1 }, loo).acc)); }
});
test('the painted map agrees with asking the engine', () => {
  const lv = LEVELS[6], d = dataFor(lv), v = lv.view, n = 24;
  for (const q of [{ k: 5 }, { k: 4, std: true, vote: 'inverse' }]) {
    const m = KN.modelFrom(d.train, q), g = KN.grid(d.train, m, v, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) assert.equal(g.label[j * n + i], KN.predict(d.train, { x: v.x0 + (i + 0.5) / n * (v.x1 - v.x0), y: v.y1 - (j + 0.5) / n * (v.y1 - v.y0) }, m).label);
  }
});
test('k = 1 is always perfect on the points it remembers', () => { for (const lv of LEVELS.slice(1)) { const d = dataFor(lv); const xy = new Set(d.train.map(p => p.x + ',' + p.y)); if (xy.size === d.train.length) assert.equal(KN.evaluate(d.train, d.train, KN.modelFrom(d.train, { k: 1 }), false).acc, 1); } });
test('standardising gives both features the same spread', () => { const d = dataFor(LEVELS[2]), s = KN.scales(d.train, true); assert.ok(Math.abs(KN.std(d.train.map(p => p.x * s[0])) - 1) < 1e-9); assert.ok(Math.abs(KN.std(d.train.map(p => p.y * s[1])) - 1) < 1e-9); });

for (const lv of LEVELS) test(`level ${lv.id} (${lv.name}) starts unsolved and can be solved`, () => {
  const d = dataFor(lv), g = lv.goal, all = [...d.train, ...d.test, ...(d.mystery || [])];
  assert.deepEqual(dataFor(lv), d, 'the same points every time');
  assert.equal(new Set(all.map(p => p.id)).size, all.length, 'ids are unique');
  assert.ok(all.every(p => p.x >= lv.view.x0 && p.x <= lv.view.x1 && p.y >= lv.view.y0 && p.y <= lv.view.y1), 'points are inside the view');
  if (lv.mode === 'calls') {
    const votes = d.mystery.map(q => KN.predict(d.train, q, KN.modelFrom(d.train, { k: 3 })).n.join('-'));
    assert.equal(d.mystery.length, g.total); assert.ok(votes.some(v => /3/.test(v)) && votes.filter(v => !/3/.test(v)).length >= 3, votes.join(' ')); return;
  }
  const run = q => { const m = KN.modelFrom(d.train, q); return { loo: KN.evaluate(d.train, d.train, m, true), test: KN.evaluate(d.train, d.test, m, false) }[g.on]; };
  const meets = e => e.acc >= g.acc && (g.recall == null || e.recall[1] >= g.recall);
  if (lv.mode === 'tune') {
    const s = lv.start; assert.ok(!meets(run({ k: s.k, vote: s.vote, std: s.std, w: [1, s.w2] })), 'the starting settings fail');
    const r = KN.search(d.train, lv.space, g.recall ? st => Math.min(st.acc - g.acc, st.recall[1] - g.recall) : null);
    assert.ok(meets(run(r.best.params)), 'the hint settings pass');
    const pass = r.all.filter(a => meets(run(a.params))).length; assert.ok(pass >= 3 && pass < r.all.length, `${pass} of ${r.all.length} settings pass`);
  } else {
    const m = KN.modelFrom(d.train, { k: 1 }), score = ids => KN.evaluate(d.train.filter(p => ids.includes(p.id)), d.test, m, false).acc;
    assert.ok(score(KN.greedyKeep(d.train, g.maxKeep)) >= g.acc, 'the bot passes on the budget'); assert.ok(score(KN.greedyKeep(d.train, lv.par.keep)) >= g.acc, 'and at par');
    const rng = rngFor('check-keep'); let pass = 0; const N = 400;
    for (let i = 0; i < N; i++) { const ids = d.train.map(p => [rng(), p.id]).sort((a, b) => a[0] - b[0]).slice(0, g.maxKeep).map(e => e[1]); if (score(ids) >= g.acc) pass++; }
    assert.ok(pass / N < 0.35, `${pass} of ${N} random memories pass`);
  }
});
