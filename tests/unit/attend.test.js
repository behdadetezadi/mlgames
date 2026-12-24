/* Pay Attention: the maths against independent sums, and every level's calibration. */
const test = require('node:test'), assert = require('node:assert/strict');
const AT = require('../../games/attend/engine.js'), { LEVELS } = require('../../games/attend/levels.js'), GPT = require('../../games/attend/gpt2-heads.js');
const { load } = require('../lib/load.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const L = id => LEVELS[id - 1], sum = a => a.reduce((x, y) => x + y, 0);

test('softmax: known values, scaling, shifting, -Infinity', () => {
  const p = AT.softmax([0, Math.log(2), Math.log(5)]); near(p[0], 1 / 8); near(p[1], 2 / 8); near(p[2], 5 / 8);
  AT.softmax([3, 1, -2]).forEach((v, i) => near(v, AT.softmax([103, 101, 98])[i]));
  AT.softmax([3, 1, -2], 2).forEach((v, i) => near(v, AT.softmax([1.5, 0.5, -1])[i]));
  assert.deepEqual(AT.softmax([1, -Infinity, 1]), [0.5, 0, 0.5]);
  assert.deepEqual(AT.softmax([-Infinity, -Infinity]), [0, 0]);
  near(sum(AT.softmax([1000, 999, -1000])), 1);
});

test('the spread of a dot product grows like the square root of d (the rule level 2 is about)', () => {
  const rng = load('assets/js/core.js').PAI.rng('spread');
  for (const d of [4, 16, 100]) {
    let s = 0; const N = 6000; for (let i = 0; i < N; i++) { const v = AT.dot(Array.from({ length: d }, rng.normal), Array.from({ length: d }, rng.normal)); s += v * v; }
    near(Math.sqrt(s / N) / Math.sqrt(d), 1, 0.06);
  }
});

test('the clock bonus is a dot product of two unit hands', () => {
  const step = 0.7, d = -1.1, from = 3, s = 2.5, c = [0.4, -1, 2, 0], hand = [Math.cos(from * step + d), Math.sin(from * step + d)];
  AT.clockScores(c, from, step, s, d).forEach((v, i) => near(v, c[i] + s * AT.dot(hand, [Math.cos(i * step), Math.sin(i * step)])));
});

test('masking before softmax keeps rows at 1, erasing after does not', () => {
  const sc = L(5).scores, m = AT.causalMask(6), a = AT.maskedShares(sc, m, 'before'), b = AT.maskedShares(sc, m, 'after');
  a.forEach((r, i) => { near(sum(r), 1); r.forEach((v, j) => { if (j > i) assert.equal(v, 0); }); });
  assert.ok(b.slice(0, 5).every(r => sum(r) < 0.95));
  assert.equal(m.flat().filter(Boolean).length, 15);
});

test('every level fails at the start and passes with its solution', () => {
  assert.equal(LEVELS.length, 7);
  LEVELS.forEach((lv, i) => {
    assert.equal(lv.id, i + 1); assert.equal(lv.check(lv.start()).ok, false, `level ${lv.id} starts solved`); assert.equal(lv.check(lv.solution()).ok, true, `level ${lv.id} solution fails`);
    assert.equal(lv.lesson.length, 3); assert.ok(lv.goalHtml && lv.case.title && lv.case.story && lv.case.real && lv.case.note);
    assert.notEqual(lv.start(), lv.start(), 'start() must hand out a fresh state');
  });
});

test('level 1: the winner by hand flips between the rounds although the keys stay the same', () => {
  const [a, b] = L(1).rounds.map(r => L(1).cand.map(c => r.q[0] * c.key[0] + r.q[1] * c.key[1]));
  assert.deepEqual(a, [8, 0, -1]); assert.deepEqual(b, [0, 8, -5]);
});

test('level 2: the band sits around the square root of d, and a linear guess misses the blind size', () => {
  for (const { d } of L(2).rounds) { const ok = []; for (let v = 1; v <= 30; v += 0.5) if (L(2).judge(d, v).ok) ok.push(v); assert.ok(ok.includes(Math.sqrt(d)), `d=${d}`); assert.ok(ok.length <= 8 && Math.min(...ok) >= 0.8 * Math.sqrt(d) && Math.max(...ok) <= 1.25 * Math.sqrt(d)); }
  assert.equal(L(2).judge(100, 25).ok, false); assert.equal(L(2).judge(100, 1).ok, false);
});

test('level 3: few arrows pass, and aiming at one axis alone does not', () => {
  let n = 0, ok = 0, shown = 0; for (let x = -3; x <= 3; x += 0.1) for (let y = -3; y <= 3; y += 0.1) { if (Math.hypot(x, y) > 3) continue; n++; const c = L(3).check({ q: [x, y] }); ok += c.ok; shown += c.shown; }
  assert.ok(ok / n > 0.01 && ok / n < 0.08, `share ${ok / n}`); assert.ok(shown > ok, 'the hidden sentences must matter');
  assert.equal(L(3).check({ q: [3, 0] }).ok, false); assert.equal(L(3).check({ q: [0, 3] }).ok, false);
  assert.equal(L(3).check({ q: [1, 1.1] }).ok, false, 'the right direction but too short');
});

test('level 4: without the clock the two headlines are identical, and most settings fail', () => {
  const at0 = k => AT.softmax(L(4).scores(k, { s: 0, d: -65 })); assert.deepEqual(at0(0), at0(1));
  let n = 0, ok = 0, shown = 0; for (let s = 0; s <= 6; s += 0.25) for (let d = -180; d <= 175; d += 5) { n++; const c = L(4).check({ s, d }); ok += c.ok; shown += c.shown; }
  assert.ok(ok / n > 0.05 && ok / n < 0.2, `share ${ok / n}`); assert.ok(shown > ok);
  assert.equal(L(4).check({ s: 6, d: -45 }).ok, false, 'pointing exactly at the word before must not be enough');
});

test('level 5: only the triangle passes', () => {
  const full = () => ({ blocked: AT.causalMask(6), how: 'before' });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const s = full(); s.blocked[i][j] = !s.blocked[i][j]; assert.equal(L(5).check(s).ok, false); }
  assert.equal(L(5).check(Object.assign(full(), { how: 'after' })).ok, false);
});

test('level 6: exactly one wiring in 32 copies what came next', () => {
  const W = L(6).wires, ok = [];
  for (const [a] of W[0].opts) for (const [b] of W[1].opts) for (const [c] of W[2].opts) for (const [d] of W[3].opts) { const s = { look: a, query: b, key: c, value: d }; if (L(6).check(s).ok) ok.push(s); }
  assert.deepEqual(ok, [L(6).solution()]);
});

test('level 7: the data is well formed and the labels follow from the numbers', () => {
  GPT.sentences.forEach(s => { assert.equal(s.heads.length, 5); s.heads.forEach(h => { assert.equal(h.length, s.words.length); h.forEach((r, i) => { assert.equal(r.length, i + 1); near(sum(r), 100, 5); }); }); });
  const d = (k, h) => AT.describe(GPT.sentences[k].heads[h], GPT.sentences[k].words);
  for (const k of [1, 2]) { assert.ok(d(k, 0).after > 0.6); assert.ok(d(k, 1).copy > 0.3 && d(k, 1).self > 0.6); assert.ok(d(k, 2).prev > 0.95); assert.ok(d(k, 3).self > 0.85 && d(k, 3).copy < 0.1); assert.ok(d(k, 4).first > 0.85 && d(k, 4).after < 0.05); }
  assert.ok(d(0, 0).first > 0.9 && d(0, 4).first > 0.9, 'on the letter A and E look alike'); assert.ok(d(0, 1).self > 0.9 && d(0, 3).self > 0.85, 'on the letter B and D look alike');
});

test('level 7: a random assignment almost never passes', () => {
  const j = L(7).truth; let n = 0, ok = 0; const go = (a, r) => { if (!r.length) { n++; ok += L(7).check({ job: a }).ok; return; } r.forEach((x, i) => go([...a, x], r.filter((_, k) => k !== i))); }; go([], j);
  assert.equal(n, 120); assert.equal(ok, 1);
});

test('the page loads the same data, the finale card and the home scene', () => {
  const w = load('assets/js/core.js', 'assets/js/cases.js', 'games/attend/engine.js', 'games/attend/gpt2-heads.js', 'games/attend/levels.js', 'games/attend/scene.js');
  assert.equal(w.AT_LEVELS.length, 7); assert.equal(w.PAI.cases.attend.scale.rows.length, 3);
  const calls = []; const c = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? s => ({ width: s.length * 9 }) : (...a) => { calls.push(k); a.forEach(v => typeof v === 'number' && assert.ok(Number.isFinite(v), `${String(k)} got ${v}`)); }), set: (t, k, v) => { t[k] = v; return true; } });
  const f = () => {}, K = { COL: { live: [0, 0, 0], hot: [0, 0, 0], ok: [0, 0, 0], warn: [0, 0, 0], chalk: [0, 0, 0], dim: [0, 0, 0] }, rgba: () => '#000', glow: f, rr: f, mono: f, ui: f, gridBg: f, ease: k => k, easeIO: k => k, clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)) };
  for (let t = 0; t < 12; t += 0.1) for (const [W, H] of [[540, 360], [340, 226]]) w.PAI_SCENES.attend.draw(c, t, W, H, K);
  assert.ok(calls.length > 1000);
});
