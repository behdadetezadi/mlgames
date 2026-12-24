/* The worksheets go to a whole class, so every number on them is worked out again here. */
const test = require('node:test'), assert = require('node:assert/strict');
const { LESSONS, PATHS } = require('../../assets/js/lessons.js'), { GAMES } = require('../../assets/js/catalog.js');
const near = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const key = (g, i) => LESSONS[g].sheet[i][2];
const has = (g, i, ...parts) => parts.forEach(p => assert.ok(key(g, i).includes(p), `${g} answer ${i + 1} should contain "${p}": ${key(g, i)}`));

test('every game has a complete lesson, and every path names real games', () => {
  assert.deepEqual(Object.keys(LESSONS).sort(), GAMES.map(g => g.key).sort());
  for (const [k, L] of Object.entries(LESSONS)) { assert.equal(L.goals.length, 3, k); assert.equal(L.ask.length, 3, k); assert.equal(L.sheet.length, 3, k); assert.ok(L.slip && L.fits && L.needs && L.plan.length, k); }
  PATHS.forEach(p => p.weeks.forEach(w => w[1].forEach(k => assert.ok(LESSONS[k], k))));
  assert.equal(PATHS[1].weeks.reduce((s, w) => s + parseInt(w[0], 10), 0), 90, 'the workshop lasts 90 minutes');
});
test('backprop', () => { const y = 0.5 * 2 + 0.1; near(y, 1.1); near(0.5 * (y - 2) ** 2, 0.405, 1e-9); near((y - 2) * 2, -1.8, 1e-9); near(0.5 + 0.18, 0.68, 1e-9); has('backprop', 0, '1.1', '0.405'); has('backprop', 1, '−1.8', '0.68'); });
test('confusion', () => { assert.equal(18 + 12 + 2 + 168, 200); near(186 / 200, 0.93, 1e-9); near(18 / 30, 0.6, 1e-9); near(18 / 20, 0.9, 1e-9); has('confusion', 0, '93%', '60%', '90%'); });
test('knn', () => { assert.ok(1 / 1 > 1 / 2 + 1 / 4); has('knn', 0, 'A wins'); });
test('branch', () => { const g = (a, b) => 1 - (a / (a + b)) ** 2 - (b / (a + b)) ** 2; near(g(6, 2), 0.375, 1e-9); near(g(6, 2) - (4 / 8 * g(4, 0) + 4 / 8 * g(2, 2)), 0.125, 1e-9); has('branch', 2, '0.125'); });
test('descent', () => { const step = (w, r) => w - r * 2 * (w - 3); assert.equal(step(0, 0.25), 1.5); assert.equal(step(1.5, 0.25), 2.25); assert.equal(step(0, 1), 6); assert.equal(step(6, 1), 0); has('descent', 0, '1.5', '2.25'); });
test('flock', () => {
  const pts = [1, 2, 9, 10], round = c => { const g = [[], []]; pts.forEach(p => g[Math.abs(p - c[0]) <= Math.abs(p - c[1]) ? 0 : 1].push(p)); return g.map(a => a.reduce((s, v) => s + v, 0) / a.length); };
  assert.deepEqual(round([1, 2]), [1, 7]); assert.deepEqual(round([1, 7]), [1.5, 9.5]); assert.deepEqual(round([1.5, 9.5]), [1.5, 9.5]); has('flock', 0, '1 and 7'); has('flock', 1, '1.5 and 9.5');
});
test('window', () => { assert.equal(3 * 9, 27); const out = (n, k, s, p) => Math.floor((n + 2 * p - k) / s) + 1; assert.equal(out(28, 5, 1, 2), 28); assert.equal(out(28, 5, 2, 2), 14); assert.equal(28 * 28, 784); has('window', 1, '28', '14'); });
test('attend', () => { const q = [1, 2], d = k => q[0] * k[0] + q[1] * k[1]; assert.deepEqual([[2, 1], [0, 1], [1, 0]].map(d), [4, 2, 1]); const t = Math.exp(2) + 2; near(Math.exp(2) / t, 0.79); near(1 / t, 0.11); has('attend', 1, '0.79', '0.11'); });
test('reward', () => { assert.equal(2 + 0.5 * (1 + 0.8 * 5 - 2), 3.5); near(10 * 0.9 ** 3, 7.29, 1e-9); near(10 * 0.5 ** 3, 1.25, 1e-9); has('reward', 0, '3.5'); has('reward', 1, '7.29', '1.25'); });
test('line', () => { assert.equal(4 * 5 + 10, 30); assert.equal(1 * 5 + 30, 35); assert.deepEqual([4 * 10 + 10, 10 + 30], [50, 40]); let w = 0; for (const s of [0.9, 0.6]) for (const h of [0.7, 0.4, 0.2]) w += s > h; assert.equal(w, 5); near(5 / 6, 0.83); has('line', 1, '5 of 6'); });
