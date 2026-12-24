/* Trace the Net: every gradient a student is asked for, checked against finite differences. */
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const BP = require('../../games/backprop/engine.js');
const { load } = require('../lib/load.js');
const w = load('games/backprop/levels.js'), ALL = [w.BP_LEVELS.tutorial, ...w.BP_LEVELS];

for (const lv of ALL) {
  test(`level ${lv.id} (${lv.name}): gradients match finite differences`, () => {
    const g = BP.generate({ ...lv, dp: null }), h = 1e-6;
    for (const p of Object.keys(g.params)) {
      const L = d => BP.evaluate(lv, { ...g.params, [p]: g.params[p] + d }, null).L, num = (L(h) - L(-h)) / (2 * h), ana = g.values['g' + p];
      assert.ok(Math.abs(num - ana) < 1e-6, `${p}: worked out ${ana}, finite difference ${num}`);
      assert.ok(Math.abs(g.values['n' + p] - (g.params[p] - lv.lr * ana)) < 1e-12, `${p}: update`);
    }
  });
  test(`level ${lv.id}: rounded by hand, every step is asked once, needs only known numbers, and the loss falls`, () => {
    const g = BP.generate(lv), known = new Set(['lr', 'y', 'y1', 'y2', ...lv.inputs.map((_, i) => 'x' + (i + 1)), ...Object.keys(g.params)]);
    for (const s of g.steps) {
      assert.ok(Number.isFinite(s.answer), s.key); assert.ok(s.needs.length > 0, `${s.key} lists what it needs`);
      for (const k of s.needs) assert.ok(known.has(k), `${s.key} needs ${k} before it is known`);
      assert.ok(!known.has(s.key), `${s.key} asked twice`); known.add(s.key);
      for (const t of s.traps) assert.ok(Math.abs(t.v - s.answer) > BP.tolerance(s.answer, g.dp), `${s.key}: a trap equals the answer`);
    }
    assert.equal(g.steps.filter(s => s.phase === 'update').length, Object.keys(g.params).length);
    assert.ok(g.after.L < g.before.L, `loss ${g.before.L} -> ${g.after.L}`);
  });
  test(`level ${lv.id}: a student who rounds each step stays within the accepted tolerance of the exact answer`, () => {
    const r = BP.generate(lv), e = BP.generate({ ...lv, dp: null });
    r.steps.forEach((s, i) => assert.ok(Math.abs(s.answer - e.steps[i].answer) < 0.006 + (lv.dp === 2 ? 0.02 : 0), `${s.key}: ${s.answer} against ${e.steps[i].answer}`));
  });
}
test('level 6 really contains the dead ReLU the README asks about', () => {
  const g = BP.generate(ALL[6]); assert.equal(g.values['a:h2'], 0); assert.equal(g.values.gw3, 0); assert.equal(g.values.gw4, 0); assert.notEqual(g.values.gw1, 0);
});
test('the tolerance accepts rounding and refuses a neighbouring answer', () => {
  assert.ok(BP.tolerance(0.5, 3) <= 0.0021); assert.ok(BP.tolerance(0, 3) > 0); assert.ok(BP.tolerance(0.5, 2) < 0.03);
});
