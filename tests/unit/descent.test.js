/* Roll Downhill: the maths against independent calculations, and proof that every level is calibrated. */
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../../games/descent/engine.js'), A = require('../../games/descent/levels.js'), CARS = require('../../games/descent/cars.js');
const { load } = require('../lib/load.js');
const near = (a, b, eps, m) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), `${m || ''} ${a} vs ${b}`);
const fd = (f, w, h) => w.map((_, i) => { const a = w.slice(), b = w.slice(); a[i] += h; b[i] -= h; return (f(a) - f(b)) / (2 * h); });

test('every gradient agrees with finite differences', () => {
  const rng = A.rngFor('fd');
  for (const lv of A.LEVELS) for (const over of lv.scaling ? [{ std: false }, { std: true }] : [{}]) {
    const b = lv.build(A.settings(lv, over)), box = b.box || lv.box;
    for (let k = 0; k < 20; k++) {
      const w = [box.x0 + rng() * (box.x1 - box.x0)].concat(b.p.dim === 2 ? [box.y0 + rng() * (box.y1 - box.y0)] : []);
      const g = b.p.g(w), n = fd(b.p.f, w, (box.x1 - box.x0) * 1e-5); g.forEach((v, i) => near(v, n[i], 1e-3 * Math.max(1, Math.hypot(...g)), `level ${lv.id}`));
    }
  }
});

test('the loss is half the mean squared error, and the batch gradient over all rows is the full gradient', () => {
  const X = [[1, 1], [2, 1], [4, 1]], y = [3, 4, 9], p = E.linear(X, y), w = [1.5, 0.5];
  near(p.f(w), ((2 - 3) ** 2 + (3.5 - 4) ** 2 + (6.5 - 9) ** 2) / 6);
  const g = p.g(w), b = p.gb(w, [0, 1, 2]); near(g[0], b[0]); near(g[1], b[1]);
  /* by hand: errors -1, -0.5, -2.5 -> slope for w = (-1 - 1 - 10) / 3 = -4, for b = -4 / 3 */
  near(g[0], -4); near(g[1], -4 / 3);
  /* least squares by the textbook formula: w = cov / var */
  near(p.min.w[0], (((1 - 7 / 3) * (3 - 16 / 3)) + ((2 - 7 / 3) * (4 - 16 / 3)) + ((4 - 7 / 3) * (9 - 16 / 3))) / (((1 - 7 / 3) ** 2) + ((2 - 7 / 3) ** 2) + ((4 - 7 / 3) ** 2)));
});

test('descent on a bowl follows the closed form, and the speed limit is 2 / curvature', () => {
  const a = 5, c = 6, p = E.bowl(a, c);
  for (const lr of [0.05, 0.2, 0.3, 0.39]) { const r = E.run(p, { start: [1], lr, steps: 9, blowAt: 1e99 }); r.path.forEach((q, k) => near(q.w[0], c + (1 - c) * (1 - lr * a) ** k, 1e-9)); assert.ok(E.last(r).L < r.path[0].L); }
  assert.ok(E.last(E.run(p, { start: [1], lr: 0.41, steps: 9, blowAt: 1e99 })).L > 62.5);
  near(E.last(E.run(p, { start: [1], lr: 0.4, steps: 9 })).L, 62.5, 1e-6);
});

test('the step worked by hand in level 1 is 2', () => { near(E.run(A.LEVELS[0].build({}).p, { start: [1], lr: 0.2, steps: 1 }).path[1].w[0], 2); });

test('momentum matches a separate implementation', () => {
  const p = A.LEVELS[4].build({}).p, r = E.run(p, { start: [-4.1, 3.4], lr: 0.2, beta: 0.9, steps: 60 }); let w = [-4.1, 3.4], v = [0, 0];
  for (let i = 0; i < 60; i++) { const g = fd(p.f, w, 1e-5); v = [0.9 * v[0] + g[0], 0.9 * v[1] + g[1]]; w = [w[0] - 0.2 * v[0], w[1] - 0.2 * v[1]]; }
  near(E.last(r).w[0], w[0], 1e-3); near(E.last(r).w[1], w[1], 1e-3);
});

test('a batch run reads each row once per pass, and decay ends at zero', () => {
  const X = Array.from({ length: 12 }, (_, i) => [i, 1]), y = X.map(r => r[0]), seen = [], p = E.linear(X, y), gb = p.gb; p.gb = (w, rows) => { seen.push(...rows); return gb(w, rows); };
  const r = E.run(p, { start: [0, 0], lr: 1e-3, steps: 6, batch: 4, decay: true, rng: A.rngFor('q') });
  for (const pass of [seen.slice(0, 12), seen.slice(12)]) assert.equal(new Set(pass).size, 12);
  near(r.path[3].eta, 5e-4); near(r.path[6].eta, 0);
});

test('curvatures of a tilted bowl', () => { const [a, b] = E.eig([[2, 1], [1, 2]]); near(a, 3); near(b, 1); });

test('isolines run where the height is', () => {
  const f = w => w[0] ** 2 + w[1] ** 2, box = { x0: -2, x1: 2, y0: -2, y1: 2 }, n = 81, seg = E.isoline(E.heights(f, box, n), n, 1); assert.ok(seg.length > 60);
  seg.forEach(s => near(Math.hypot(-2 + 4 * s[0] / 80, -2 + 4 * s[1] / 80), 1, 2e-3));
});

const combos = lv => { const out = []; for (const lr of lv.lrs) for (const beta of lv.betas || [0]) for (const std of lv.scaling ? [false, true] : [undefined]) for (const batch of lv.batches || [undefined]) for (const decay of lv.decays ? [false, true] : [undefined]) for (const pick of lv.picks || [undefined]) out.push({ lr, beta, std, batch, decay, pick }); return out; };

for (const lv of A.LEVELS) test(`level ${lv.id}: the start fails, the known answer passes, most settings fail`, () => {
  assert.ok(!A.passes(lv, A.settings(lv)), 'the opening settings must miss'); assert.ok(A.passes(lv, A.settings(lv, lv.best)), 'the known answer must pass');
  const all = combos(lv), ok = all.filter(s => A.passes(lv, s)); assert.ok(ok.length >= 2, `only ${ok.length} ways to win`); assert.ok(ok.length / all.length <= 0.34, `${ok.length} of ${all.length} settings pass`);
  assert.equal(lv.lesson.length, 3); for (const k of ['title', 'story', 'real', 'note']) assert.ok(lv.case[k], k); assert.ok(lv.lrs.includes(lv.begin.lr) && lv.lrs.includes(lv.best.lr));
});

test('level 2: the blow-up setting really climbs, and the landing window is on the safe side', () => { const lv = A.LEVELS[1], r = E.run(lv.build({}).p, A.optsFor(lv, lv.boom)); assert.ok(E.last(r).L > r.path[0].L); assert.ok(lv.lrs.filter(lr => A.passes(lv, { lr })).every(lr => lr < 0.4)); });
test('level 3: the hand goal is a real improvement but reachable', () => { const lv = A.LEVELS[2], p = lv.build({}).p; assert.ok(p.f(lv.start) > 10 * lv.dragGoal && p.min.L < 0.6 * lv.dragGoal); });
test('level 4: no learning rate at all works in raw units', () => { const lv = A.LEVELS[3]; for (let lr = 0.001; lr < 3; lr *= 1.03) assert.ok(!A.passes(lv, { lr, std: false }), String(lr)); });
test('level 5: without momentum no learning rate escapes, and few starting points do', () => {
  const lv = A.LEVELS[4]; for (const lr of lv.lrs) assert.ok(!A.passes(lv, { lr, beta: 0 }));
  let ok = 0, n = 0; const z = lv.zone; for (let x = z.x0; x <= z.x1; x += 0.3) for (let y = z.y0; y <= z.y1; y += 0.3) { n++; if (A.passes(lv, { lr: 0.2, beta: 0 }, [x, y])) ok++; }
  assert.ok(ok > 0 && ok / n < 0.2, `${ok} of ${n} starts`);
});
test('level 6: over many draws of the noise, decay nearly always wins and a constant rate rarely does; full batches never win', () => {
  const lv = A.LEVELS[5], p = lv.build({}).p, N = 100, wins = s => { let n = 0; for (let k = 0; k < N; k++) { const o = A.optsFor(lv, s); o.rng = A.rngFor('draw' + k); if (E.last(E.run(p, o)).L <= lv.goal.L) n++; } return n; };
  assert.ok(wins({ lr: 0.5, batch: 8, decay: true }) >= 90); assert.ok(wins({ lr: 0.8, batch: 8, decay: true }) >= 85);
  for (const batch of [1, 8, 40]) for (const lr of lv.lrs) assert.ok(wins({ lr, batch, decay: false }) <= 35, `constant ${lr} with ${batch}`);
  for (const s of combos(lv)) if (!s.decay || s.batch === 240) assert.ok(!A.passes(lv, s), JSON.stringify(s));
});
test('level 7: only weight with model year can win, even at the exact best fit', () => {
  assert.equal(CARS.train.length, 196); assert.equal(CARS.test.length, 196); assert.ok([...CARS.train, ...CARS.test].every(r => r.length === 5 && r.every(Number.isFinite) && r[1] > 700 && r[1] < 2400 && r[4] >= 70 && r[4] <= 82));;
  const lv = A.LEVELS[6], best = pick => { const b = lv.build({ std: true, pick }); return E.rmse(b.p, b.p.min.w, b.tX, b.ty); };
  assert.ok(best('year') < lv.goal.rmse - 0.1); assert.ok(best('hp') > lv.goal.rmse + 0.3 && best('acc') > lv.goal.rmse + 0.3);
  for (const lr of lv.lrs) assert.ok(!A.passes(lv, { lr, std: false, pick: 'year' }));
});
test('the page scripts load in order and register the level list and the end card', () => {
  const w = load('assets/js/core.js', 'assets/js/cases.js', 'assets/js/shell.js', 'games/descent/engine.js', 'games/descent/cars.js', 'games/descent/levels.js', 'games/descent/briefing.js', 'games/descent/scene.js');
  assert.equal(w.DE_LEVELS.LEVELS.length, 7); assert.ok(w.PAI.cases.descent.scale.rows.length === 3); assert.equal(w.DE_BRIEF.pages.length, 5); assert.equal(typeof w.PAI_SCENES.descent.draw, 'function');
});
