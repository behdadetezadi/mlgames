/* Draw the Line: the maths against independent calculations, and every level tried with every possible line. */
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('../lib/load.js');
const E = require('../../games/line/engine.js'), { LEVELS, crowd, rngFor } = require('../../games/line/levels.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const all = Array.from({ length: 101 }, (_, t) => t), L = id => LEVELS[id - 1];
const single = (lv, extra) => all.filter(t => lv.judge(Object.assign({ people: lv.people(), t: [t, t] }, extra)).ok);
function pairs(lv, people, key = 'ok') { const out = []; for (const a of all) for (const b of all) if (lv.judge({ people, t: [a, b] })[key]) out.push([a, b]); return out; }

const HAND = [{ s: 90, y: 1 }, { s: 80, y: 0 }, { s: 70, y: 1 }, { s: 40, y: 1 }, { s: 30, y: 0 }, { s: 10, y: 0 }];

test('counts and rates of a crowd small enough to check by hand', () => {
  const c = E.counts(HAND, 70); assert.deepEqual({ ...c }, { tp: 2, fp: 1, tn: 2, fn: 1 });      // a score equal to the line is flagged
  const r = E.rates(c); near(r.hit, 2 / 3); near(r.fa, 1 / 3); near(r.prec, 2 / 3); near(r.base, 0.5); near(r.acc, 4 / 6);
  assert.ok(Number.isNaN(E.rates(E.counts(HAND, 100)).prec), 'precision is undefined when nobody is flagged');
  assert.equal(E.cost(c, { miss: 5, fa: 1 }), 6);
});

test('AUC: pair counting, the area under the curve and a value by hand agree', () => {
  near(E.auc(HAND), 7 / 9); near(E.area(E.roc(HAND)), 7 / 9);
  near(E.auc([{ s: 5, y: 1 }, { s: 5, y: 0 }]), 0.5); near(E.area(E.roc([{ s: 5, y: 1 }, { s: 5, y: 0 }])), 0.5);
  const m = L(3).people(); for (const k of ['A', 'B']) near(E.auc(m[k]), E.area(E.roc(m[k])));
  near(E.auc(m.A), 0.864, 0.01);     // two unit normals 1.55 apart: Phi(1.55 / sqrt 2) = 0.8635
});

test('precisionAt is Bayes, and matches a counted crowd', () => {
  near(E.precisionAt(0.9, 0.09, 0.01), 0.009 / (0.009 + 0.0891));
  const p = L(4).people().town, r = E.rates(E.counts(p, 50)); near(E.precisionAt(r.hit, r.fa, r.base), r.prec);
});

test('adjusting a score: identity, there and back, and a value by hand', () => {
  near(E.adjust(37, 0.4, 0.4), 37); near(E.adjust(E.adjust(62, 0.4, 0.04), 0.04, 0.4), 62, 1e-6);
  near(E.adjust(50, 0.5, 0.1), 10); near(E.adjust(40, 0.4, 0.04), 4);                    // the average person has the base rate
});

test('probit matches the textbook quantiles', () => { [[0.5, 0], [0.975, 1.959964], [0.01, -2.326348], [0.84134475, 1]].forEach(([p, z]) => near(E.probit(p), z, 1e-5)); });

test('the cheapest line sits near the break-even formula when scores are honest', () => {
  const big = crowd(rngFor('big'), 4000, 8000, 2); for (const price of [{ miss: 1, fa: 1 }, { miss: 5, fa: 1 }, { miss: 1, fa: 3 }]) near(E.cheapest(big, price).t, E.breakEven(price), 4);
  near(E.breakEven({ miss: 5, fa: 1 }), 100 / 6);
});

test('simulated scores are calibrated; in the town they are not, until adjusted', () => {
  const big = crowd(rngFor('cal'), 4000, 6000, 2.5); E.calibration(big).forEach(b => near(b.said, b.real, 0.03));
  const town = crowd(rngFor('cal2'), 2000, 48000, 2.5, { base: 0.4 }), off = E.calibration(town)[3]; assert.ok(off.said - off.real > 0.4);
  E.calibration(town.map(p => ({ s: E.adjust(p.s, 0.4, 0.04), y: p.y }))).forEach(b => near(b.said, b.real, 0.06));
});

test('levels are well formed, and the same for every student', () => {
  assert.equal(LEVELS.length, 7);
  LEVELS.forEach((lv, i) => {
    assert.equal(lv.id, i + 1); for (const k of ['name', 'concept', 'star', 'kind']) assert.ok(lv[k], `${lv.id} ${k}`); for (const k of ['title', 'story', 'real', 'note']) assert.ok(lv.case[k]); assert.equal(lv.lesson.length, 3);
    assert.deepEqual(JSON.stringify(lv.people()), JSON.stringify(lv.people()));
  });
  assert.ok(LEVELS.slice(0, 6).every(l => l.case.simulated) && !L(7).case.simulated);
});

test('level 1: the start fails, a small window passes, and the third star is the right end of it', () => {
  const lv = L(1), ok = single(lv); assert.ok(!ok.includes(lv.start[0]) && !ok.includes(50)); assert.ok(ok.length >= 8 && ok.length <= 25, String(ok.length));
  const best = ok.filter(t => lv.best({ people: lv.people(), t: [t, t] })); assert.ok(best.length && best.at(-1) === ok.at(-1) && best.length < ok.length);
});

test('level 2: 50 fails both jobs, and no line does both', () => {
  const lv = L(2), a = single(lv, { round: 0 }), b = single(lv, { round: 1 }); assert.ok(a.length >= 5 && b.length >= 5); assert.ok(!a.includes(50) && !b.includes(50)); assert.ok(!a.some(t => b.includes(t)));
  lv.rounds.forEach((r, i) => { const c = E.cheapest(lv.people(), r.price); assert.ok((i ? b : a).includes(c.t)); near(c.t, E.breakEven(r.price), 5); });
});

test('level 3: the model with the higher AUC cannot meet the goal, the other can', () => {
  const lv = L(3), m = lv.people(); assert.ok(E.auc(m.A) > E.auc(m.B) + 0.03); assert.deepEqual(single(lv, { model: 'A' }), []); const b = single(lv, { model: 'B' }); assert.ok(b.length >= 3 && b.length <= 15 && !b.includes(50));
});

test('level 4: precision collapses in town, hit rate does not, and a higher line repairs it', () => {
  const lv = L(4), p = lv.people(), c = E.rates(E.counts(p.clinic, 50)), t = E.rates(E.counts(p.town, 50)); assert.ok(c.prec > 0.85 && t.prec < 0.35); near(c.hit, t.hit, 0.05); near(c.fa, t.fa, 0.02);
  const ok = single(lv); assert.ok(ok.length >= 8 && ok.length <= 25 && ok[0] > 60);
  const adj = { town: p.town.map(q => ({ ...q, s: E.adjust(q.s, 0.4, 0.04) })) }; assert.ok(all.some(x => lv.judge({ people: adj, t: [x, x] }).ok), 'also winnable on the adjusted score');
});

test('level 5: equal base rates, no single line works, some pairs do', () => {
  const lv = L(5), p = lv.people(), g = E.gaps(p, 50); near(g.r[0].base, g.r[1].base); assert.ok(g.hit > 0.15); assert.deepEqual(single(lv), []);
  const ok = pairs(lv, p); assert.ok(ok.length >= 40 && ok.length < 200); const best = ok.filter(t => lv.best({ people: p, t })); assert.ok(best.length >= 5 && best.length < ok.length / 2 + 1);
});

test('level 6: each promise can be kept, never both, and no single line keeps one', () => {
  const lv = L(6), p = lv.people(), flag = pairs(lv, p, 'flag'), err = pairs(lv, p, 'err'); assert.ok(flag.length > 50 && err.length > 50); const s = new Set(flag.map(String)); assert.equal(err.filter(t => s.has(String(t))).length, 0); assert.deepEqual(single(lv), []);
  err.forEach(t => assert.ok(E.gaps(p, t).prec > 0.1, 'equal mistakes leave the flags unequal'));
});

test('level 7: the real loans add up to the published counts, and lines that pass in sight also pass on the hidden half', () => {
  const lv = L(7), tr = lv.people(), te = lv.test(), every = [...tr, ...te]; assert.equal(tr.length, 500); assert.equal(te.length, 500);
  assert.equal(every.filter(p => p.y).length, 300); assert.equal(every.filter(p => p.g === 0).length, 190); near(E.auc(every), 0.785, 0.002);
  assert.deepEqual(single(lv), []); assert.deepEqual(all.filter(t => lv.judge({ people: te, t: [t, t] }).ok), [], 'no single line passes on the hidden loans');
  const see = pairs(lv, tr), hid = new Set(pairs(lv, te).map(String)), both = see.filter(t => hid.has(String(t))); assert.ok(see.length > 60 && see.length < 400); assert.ok(both.length / see.length > 0.75, `${both.length} of ${see.length}`);
  near(E.cheapest(tr, lv.price).t, E.breakEven(lv.price), 5);
});

test('random lines mostly fail every level', () => {
  const rng = rngFor('lazy'), T = () => Math.floor(rng() * 101); for (const lv of LEVELS) { const p = lv.people(); let n = 0; for (let i = 0; i < 1000; i++) if (lv.judge({ people: lv.hidden ? lv.test() : p, t: [T(), T()], model: rng() < 0.5 ? 'A' : 'B', round: 0 }).ok) n++; assert.ok(n < 300, `level ${lv.id}: ${n / 10}%`); }
});

test('the scripts also load as classic scripts and register the closing card and the scene', () => {
  const w = load('assets/js/core.js', 'assets/js/cases.js', 'games/line/engine.js', 'games/line/real-loans.js', 'games/line/levels.js', 'games/line/scene.js'); assert.equal(w.LN_LEVELS.LEVELS.length, 7); assert.ok(w.PAI.cases.line.lead && w.PAI_SCENES.line.draw);
});
