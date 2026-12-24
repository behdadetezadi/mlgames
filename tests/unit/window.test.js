/* Slide the Window: the maths against independent calculations, and every level's calibration. */
const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('../lib/load.js');
const w = load('assets/js/core.js', 'assets/js/cases.js', 'games/window/engine.js', 'games/window/digits.js', 'games/window/levels.js', 'games/window/briefing.js', 'games/window/scene.js');
const W = w.WI, L = w.WI_LEVELS, H = w.WI_LV, J = v => JSON.parse(JSON.stringify(v));
const eq = (a, b, m) => assert.deepEqual(J(a), J(b), m);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const rng = s => w.PAI.rng(s), randKer = (g, lo, hi) => W.grid(3, 3, () => lo + g.int(hi - lo + 1));

test('convolution: worked example, and a matrix-product version agrees', () => {
  const img = [[1, 2, 3, 0], [0, 1, 2, 3], [3, 0, 1, 2], [2, 3, 0, 1]], k = [[1, 0, -1], [2, 0, -2], [1, 0, -1]];
  eq(W.conv(img, k), [[(1 + 0 + 3) - (3 + 4 + 1), (2 + 2 + 0) - (0 + 6 + 2)], [(0 + 6 + 2) - (2 + 2 + 0), (1 + 0 + 3) - (3 + 4 + 1)]]);
  /* independent: build the (outputs x pixels) matrix and multiply */
  const g = rng('conv'), n = 7;
  for (const [s, p] of [[1, 0], [2, 1], [3, 2]]) {
    const im = W.grid(n, n, () => g.int(10)), kr = randKer(g, -3, 3), m = Math.floor((n + 2 * p - 3) / s) + 1, flat = im.flat(), out = [];
    for (let r = 0; r < m; r++) { out.push([]); for (let c = 0; c < m; c++) { const row = new Array(n * n).fill(0); kr.forEach((q, i) => q.forEach((v, j) => { const y = r * s + i - p, x = c * s + j - p; if (y >= 0 && x >= 0 && y < n && x < n) row[y * n + x] = v; })); out[r].push(row.reduce((a, v, i) => a + v * flat[i], 0)); } }
    eq(W.conv(im, kr, { stride: s, pad: p }), out);
  }
});
test('output size: the formula agrees with counting the stops', () => {
  for (let n = 5; n <= 14; n++) for (let k = 2; k <= 5; k++) for (let s = 1; s <= 4; s++) for (let p = 0; p <= 3; p++) { let c = 0, last = 0; for (let x = 0; x + k <= n + 2 * p; x += s) { c++; last = x + k; } const o = W.outSize(n, k, s, p); assert.equal(o.size, c); assert.equal(o.rest, n + 2 * p - last); assert.equal(o.exact, last === n + 2 * p); }
  assert.equal(W.outSize(227, 11, 4, 0).size, 55); assert.equal(W.outSize(227, 11, 4, 0).exact, true); assert.equal(W.outSize(224, 11, 4, 0).exact, false);
});
test('pooling and shifting', () => {
  const g = [[1, 5, 0, 2], [3, 4, 1, 1], [0, 0, 9, 8], [0, 4, 7, 0]];
  eq(W.pool(g, 2, 'max'), [[5, 2], [4, 9]]); eq(W.pool(g, 2, 'avg'), [[3.25, 1], [1, 6]]); eq(W.pool(g, 1, 'max'), g);
  eq(W.shift([[1, 2], [3, 4]], 1, 0), [[0, 0], [1, 2]]); eq(W.shift(W.shift(L[4].sign('up'), 2, -1), -2, 1), L[4].sign('up'));
});
test('receptive field: agrees with switching pixels on one at a time', () => {
  const seen = (ids, n) => { let cells = [Math.floor(W.stack(ids.map(i => H.BLOCKS[i]), n).size / 2)]; for (const id of ids.slice().reverse()) { const b = H.BLOCKS[id], o = new Set(); cells.forEach(c => { for (let i = 0; i < b.k; i++) o.add(b.s === 2 ? c * 2 + i : c - (b.k - 1) / 2 + i); }); cells = [...o]; } return cells.length; };
  for (const ids of [['c3'], ['c3', 'c3', 'c3'], ['c7'], ['p2', 'p2', 'c3', 'c3'], ['c3', 'p2', 'c3', 'p2', 'c3'], ['c5', 'p2', 'c3']]) assert.equal(W.stack(ids.map(i => H.BLOCKS[i]), 64).r, seen(ids, 64), ids.join());
});
test('the straight line is Fisher\'s discriminant', () => {
  const g = rng('lda'), F = [], y = []; for (let i = 0; i < 300; i++) { const c = i % 2, a = g.normal(), b = g.normal(); y.push(c); F.push([a + 2 * c, 0.6 * a + b + c]); }
  const l = W.lda(F, y), J2 = a => { const p = [[], []]; F.forEach((f, i) => p[y[i]].push(Math.cos(a) * f[0] + Math.sin(a) * f[1])); const m = p.map(v => v.reduce((s, x) => s + x, 0) / v.length), v = p.map((q, i) => q.reduce((s, x) => s + (x - m[i]) ** 2, 0)); return (m[1] - m[0]) ** 2 / (v[0] + v[1]); };
  let best = 0, at = 0; for (let a = 0; a < Math.PI; a += 0.001) if (J2(a) > best) { best = J2(a); at = a; }
  near(J2(Math.atan2(l.w[1], l.w[0])), best, best * 1e-4); assert.ok(at > 0); near(l.w[0] * (l.m[0][0] + l.m[1][0]) / 2 + l.w[1] * (l.m[0][1] + l.m[1][1]) / 2 + l.c, 0);
});

test('seven complete levels and an end card', () => {
  assert.equal(L.length, 7); L.forEach((l, i) => { assert.equal(l.id, i + 1); assert.equal(l.lesson.length, 3); for (const k of ['title', 'story', 'real', 'note']) assert.ok(l.case[k], `${l.id} ${k}`); assert.ok(l.goalHtml || l.rounds); });
  assert.ok(w.PAI.cases.window.scale.rows.length === 3); assert.equal((32 * 32) ** 2, 1048576); assert.ok(w.WI_BRIEF.pages.length >= 4); assert.equal(typeof w.PAI_SCENES.window.draw, 'function');
});
test('level 1: no single lazy answer works for the four cells', () => {
  const o = W.conv(L[0].img, L[0].ker), t = L[0].targets.map(([r, c]) => o[r][c]); assert.equal(new Set(t).size, 4); assert.ok(!t.includes(0)); assert.ok(t.some(v => v < 0) && t.some(v => v > 0));
});
test('level 2: start fails, the edge filter gets three stars, random filters fail', () => {
  const l = L[1], kind = W.kinds(l.clean), sc = k => W.edgeScore(W.conv(l.img, k), kind, l.T), ok = s => s.lit === 1 && s.dark === 1;
  assert.ok(!ok(sc(l.start))); assert.ok(ok(sc(l.solution)) && sc(l.solution).ratio >= 2); assert.ok(ok(sc(l.solution.map(r => r.map(v => -v)))), 'mirrored works too'); assert.ok(ok(sc([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]])), 'Sobel works');
  assert.ok(!ok(sc(W.EDGE_Y))); assert.ok(!ok(sc([[0, 0, 0], [-2, 0, 2], [0, 0, 0]])), 'one row is not enough');
  const g = rng('l2'); let n = 0; for (let i = 0; i < 4000; i++) if (ok(sc(randKer(g, -2, 2)))) n++; assert.ok(n < 40, `${n} of 4000 random filters pass`);
});
test('level 3: the lone pixel prints each filter upside down, and only the right filter matches', () => {
  const l = L[2], [r, c] = l.dot; assert.equal(l.img[r][c], 1);
  l.targets.forEach(t => { const o = W.conv(l.img, t.k, { scale: t.scale }); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) near(o[r - 2 + i][c - 2 + j], t.k[2 - i][2 - j] * t.scale); assert.ok(W.match(W.conv(l.img, l.start, { scale: t.scale }), o, 0.05) < 0.2); t.k.flat().forEach(v => assert.ok(l.brush.includes(v), `${v} is on the palette`)); const g = rng(t.name); for (let i = 0; i < 300; i++) { const k = randKer(g, -1, 1); if (!W.same(k, t.k)) assert.ok(W.match(W.conv(l.img, k, { scale: t.scale }), o, 0.05) < 1); } });
  const e = l.targets[2]; assert.equal(W.match(W.conv(l.img, e.k.slice().reverse()), W.conv(l.img, e.k), 0.05), 0, 'copying the patch without turning it fails');
});
test('level 4: starts fail, solutions pass, few settings work', () => {
  L[3].rounds.forEach(rd => { assert.ok(!H.sizeOk(rd, rd.start), rd.title); assert.ok(H.sizeOk(rd, rd.sol), rd.title); let ok = 0, n = 0; for (let k = rd.ks ? rd.ks[0] : rd.k; k <= (rd.ks ? rd.ks[1] : rd.k); k++) for (let s = rd.s[0]; s <= rd.s[1]; s++) for (let p = rd.p[0]; p <= rd.p[1]; p++) { n++; if (H.sizeOk(rd, { k, s, p })) ok++; } assert.equal(ok, 1, `${rd.title}: ${ok} of ${n}`); });
});
test('level 5: no pooling and one giant tile fail, a middle tile passes', () => {
  const l = L[4], sc = (m, k) => H.shakeTest(l, m, k), pass = []; for (const k of ['max', 'avg']) for (const m of l.sizes) { const t = sc(m, k); assert.equal(t.n, 100); if (t.ok >= l.goal) pass.push(k + m); }
  eq(pass, ['max4', 'avg4']); assert.ok(sc(1, 'max').ok < 50); assert.equal(sc(12, 'max').ok, 0);
});
test('level 6: single big filters and pure pooling fail, few stacks pass', () => {
  const l = L[5]; l.rounds.forEach(rd => { assert.ok(!H.stackOk(rd, [], l.n)); assert.ok(H.stackOk(rd, rd.sol, l.n)); let n = 0, ok = 0, best = 1e9; (function go(a) { n++; if (H.stackOk(rd, a, l.n)) { ok++; best = Math.min(best, W.stack(a.map(i => H.BLOCKS[i]), l.n).w); } if (a.length < l.maxLayers) rd.blocks.forEach(b => go([...a, b])); })([]); assert.ok(ok > 0 && ok / n < 0.02, `${ok} of ${n}`); assert.equal(best, rd.par); });
  assert.ok(!H.stackOk(l.rounds[0], ['c7'], l.n)); assert.ok(!H.stackOk(l.rounds[1], ['p2', 'p2', 'p2', 'p2', 'p2'], l.n));
});
test('level 7: real digits, balanced and complete', () => {
  const D = w.WI_DIGITS; for (const k of ['train', 'test']) { assert.equal(D[k].length, 120); assert.equal(D[k].filter(d => d.y).length, 60); D[k].forEach(d => { assert.equal(d.img.length, 8); d.img.flat().forEach(v => assert.ok(v >= 0 && v <= 16)); }); }
  const key = d => d.img.flat().join(); const seen = new Set(D.train.map(key)); assert.ok(!D.test.some(d => seen.has(key(d))), 'no digit is in both sets');
});
test('level 7: start fails, the solution passes with room, random filters mostly fail', () => {
  const l = L[6], acc = k => H.digitModel(k).test().acc; assert.ok(acc(l.start) < 0.85); assert.ok(acc(l.solution) >= 0.96, String(acc(l.solution))); assert.ok(acc([W.EDGE_X, [[1, 0, -1], [1, 0, -1], [1, 0, -1]]]) < l.goal, 'reusing the level 2 filter fails'); assert.ok(acc([W.grid(3, 3, 0), W.grid(3, 3, 0)]) <= 0.5);
  const g = rng('l7'); let n = 0; for (let i = 0; i < 400; i++) if (acc([randKer(g, -2, 2), randKer(g, -2, 2)]) >= l.goal) n++; assert.ok(n / 400 < 0.1, `${n} of 400`);
});
