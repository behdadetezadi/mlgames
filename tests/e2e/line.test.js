/* Draw the Line in a real browser: every level loads clean, fits every size and can be won; plus mouse, keyboard, losing and motion paths. */
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js');
let B; test.before(async () => { B = await launch(); }); test.after(() => B.close());
const url = n => `games/line/index.html?unlock=all&level=${n}`;
const solved = async p => { await p.waitForSelector('.modal .result .stars', { timeout: 6000 }); return p.evaluate(() => ({ stars: document.querySelectorAll('.modal .stars .on').length, saved: PAI.progress.get('line').levels })); };
const X = (p, i, v) => p.evaluate(([i, v]) => { const g = document.querySelectorAll('.ln-h')[i], r = document.querySelector('#crowd').getBoundingClientRect(), t = [...g.parentNode.querySelectorAll('.pn-tick')], f = n => t.find(k => k.textContent === String(n)); const a = +f(0).getAttribute('x'), b = +f(100).getAttribute('x'); return { x: r.left + a + (b - a) * v / 100, y: r.top + +f(0).getAttribute('y') - 4 }; }, [i, v]);
const drag = async (p, i, from, to) => { const a = await X(p, i, from), b = await X(p, i, to); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 }); await p.mouse.move(b.x, b.y, { steps: 6 }); await p.mouse.up(); };

for (let n = 1; n <= 7; n++) test(`level ${n}: loads, fits every size, and can be won`, async () => {
  const p = await B.open(url(n)); assert.deepEqual(await B.auditSizes(p), []); await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(150);
  await p.evaluate(() => window.PAI_GAME.solve()); const r = await solved(p); assert.ok(r.stars >= 2, `stars ${r.stars}`); assert.equal(r.saved[n].stars, r.stars); await p.waitForTimeout(100); assert.deepEqual(await B.audit(p), []); assert.deepEqual(p.problems, []);
});

test('level 1 by mouse: drag the line, hold it, three stars, next level', async () => {
  const p = await B.open(url(1)); await drag(p, 0, 80, 35); assert.equal(await p.evaluate(() => PAI_GAME.S.t[0]), 35); await p.click('#btnSubmit'); assert.equal((await solved(p)).stars, 3);
  await p.click('.modal .btn--go'); assert.equal(await p.textContent('#levelLabel'), 'Level 2'); assert.deepEqual(p.problems, []);
});

test('level 1 lost: three bad lines end the level and save nothing', async () => {
  const p = await B.open(url(1)); for (let i = 0; i < 3; i++) await p.click('#btnSubmit'); await p.waitForSelector('.modal .result'); assert.match(await p.textContent('.modal h2'), /Not this time/); assert.equal(await p.evaluate(() => PAI.progress.get('line').levels), undefined);
  await p.click('.modal .btn:not(.btn--go):not([data-x])'); assert.equal(await p.evaluate(() => PAI_GAME.S.tries), 3);
});

test('keyboard only: arrows move the line, Enter holds it, dialogs can be answered', async () => {
  const p = await B.open(url(1)); for (let i = 0; i < 9; i++) await p.keyboard.press('Shift+ArrowLeft'); assert.equal(await p.evaluate(() => PAI_GAME.S.t[0]), 35); await p.keyboard.press('Enter'); await solved(p);
  const q = await B.open(url(5)); await q.keyboard.press('l'); await q.keyboard.press('1'); assert.equal(await q.evaluate(() => document.activeElement.getAttribute('aria-valuenow')), '50');
  await q.keyboard.press('Home'); for (let i = 0; i < 38; i++) await q.keyboard.press('ArrowRight'); await q.keyboard.press('2'); await q.keyboard.press('Home'); for (let i = 0; i < 14; i++) await q.keyboard.press('ArrowUp');
  assert.deepEqual(await q.evaluate(() => PAI_GAME.S.t), [38, 14]); await q.keyboard.press('Enter'); await solved(q);
  const s = await B.open(url(4)); await s.keyboard.press('Enter'); await s.waitForSelector('#gs'); assert.equal(await s.evaluate(() => document.activeElement.id), 'gs'); for (let i = 0; i < 3; i++) await s.keyboard.press('PageDown'); await s.keyboard.press('Tab'); await s.keyboard.press('Enter');
  assert.equal(await s.evaluate(() => PAI_GAME.S.crowd), 'town'); assert.deepEqual([...p.problems, ...q.problems, ...s.problems], []);
});

test('the slider in the panel and the line in the picture stay in step', async () => {
  const p = await B.open(url(1)); await p.focus('.lever input'); await p.keyboard.press('ArrowLeft'); assert.equal(await p.evaluate(() => PAI_GAME.S.t[0]), 79); assert.equal(await p.getAttribute('.ln-h', 'aria-valuenow'), '79'); await p.click('.lever button >> nth=1'); assert.equal(await p.textContent('.lever__val'), '80');
});

test('level 3: both curves are traced by dragging, and pairs agree with AUC', async () => {
  const p = await B.open(url(3)); await drag(p, 0, 50, 0); await drag(p, 0, 0, 100); await p.click('#seg button >> nth=1'); await drag(p, 0, 99, 0); await drag(p, 0, 0, 100);
  assert.equal(await p.locator('#todo .is-done').count(), 2); for (let i = 0; i < 30; i++) await p.click('#btnPairs'); const T = await p.evaluate(() => PAI_GAME.S.pairs.B); assert.equal(T.n, 300); assert.ok(Math.abs(T.w / T.n - 0.82) < 0.07, String(T.w / T.n));
  await drag(p, 0, 90, 81); await p.click('#btnSubmit'); assert.equal((await solved(p)).stars, 3); assert.deepEqual(p.problems, []);
});

test('level 4: adjusting the score keeps the same people flagged', async () => {
  const p = await B.open(url(4)); await p.click('#btnSubmit'); await p.click('.modal .btn--go'); await p.evaluate(() => PAI_GAME.setLine(0, 80)); const c = () => p.evaluate(() => [...document.querySelectorAll('.pn-q .n')].map(n => +n.textContent)); const a = await c(); await p.click('#seg2 button >> nth=1'); const b = await c(); assert.ok(Math.abs(a[1] + a[3] - b[1] - b[3]) <= 2, `${a} / ${b}`); assert.ok(await p.evaluate(() => PAI_GAME.S.t[0]) < 40);
  await p.click('#btnSubmit'); await solved(p);
});

test('level 6: either promise wins, and closing the question is not an answer', async () => {
  for (const want of ['flag', 'err']) {
    const p = await B.open(url(6)); const t = await p.evaluate(w => { const lv = PAI_GAME.S.lv, d = PAI_GAME.S.data; for (let a = 20; a < 80; a++) for (let b = 0; b < 80; b++) if (lv.judge({ people: d, t: [a, b] })[w]) return [a, b]; }, want);
    await p.click('#seg button >> nth=1'); await p.evaluate(t => t.forEach((v, i) => PAI_GAME.setLine(i, v)), t); await p.click('#btnSubmit'); await p.waitForSelector('.reasons'); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => PAI_GAME.S.done), false);
    await p.click('#btnSubmit'); await p.click('.reasons .lv >> nth=2'); await solved(p); assert.deepEqual(p.problems, []);
  }
});

test('level 7: a failed look shows the hidden loans, moving a line goes back, two bad looks lose', async () => {
  const p = await B.open(url(7)); await p.click('#btnSubmit'); assert.equal(await p.evaluate(() => PAI_GAME.S.shown), 'new'); await p.click('.lever button >> nth=0'); assert.equal(await p.evaluate(() => PAI_GAME.S.shown), 'past'); await p.click('#btnSubmit'); await p.waitForSelector('.modal .result'); assert.match(await p.textContent('.modal h2'), /Not this time/); assert.deepEqual(p.problems, []);
});

test('with motion on, first visit: briefing, story, then the level plays', async () => {
  const p = await B.open('games/line/index.html', { fresh: true, motion: true }); await p.waitForSelector('.brief'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); await p.focus('#lnRatio'); for (let i = 0; i < 10; i++) await p.keyboard.press('Home'); assert.match(await p.textContent('#lnMsg'), /expensive/);
  await p.keyboard.press('Escape'); await p.waitForSelector('.modal .casebox'); await p.click('.modal .btn--go'); await drag(p, 0, 80, 35); await p.click('#btnSubmit'); await solved(p); assert.deepEqual(p.problems, []);
});

test('briefing pages and the guess dialog fit phones', async () => {
  for (const size of [[375, 812], [812, 375], [1366, 768]]) { const p = await B.open(url(4), { size }); await p.click('[data-help]'); for (let i = 0; i < 5; i++) { await p.waitForTimeout(60); assert.deepEqual(await B.audit(p), [], `page ${i + 1} at ${size}`); await p.keyboard.press('ArrowRight'); } await p.keyboard.press('Escape'); await p.click('#btnSubmit'); assert.deepEqual(await B.audit(p), [], `guess at ${size}`); }
});

test('a double click or a held Enter is one answer, not several', async () => {
  const p = await B.open(url(1)); await p.dblclick('#btnSubmit'); assert.equal(await p.evaluate(() => PAI_GAME.S.tries), 2);
  const q = await B.open(url(2)); await q.evaluate(() => PAI_GAME.setLine(0, 75)); await q.dblclick('#btnSubmit'); assert.deepEqual(await q.evaluate(() => [PAI_GAME.S.round, PAI_GAME.S.tries]), [1, 3]);
  for (const focus of [false, true]) { const r = await B.open(url(1)); if (focus) await r.focus('#btnSubmit'); for (let i = 0; i < 6; i++) await r.keyboard.down('Enter'); await r.keyboard.up('Enter'); assert.equal(await r.evaluate(() => PAI_GAME.S.tries), 2, `focus on the button: ${focus}`); }
});

test('every line inside a hint band meets the goal, and the band is read out', async () => {
  for (const [n, round] of [[1, 0], [2, 0], [2, 1], [4, 0]]) {
    const p = await B.open(url(n)); if (round) { await p.evaluate(() => PAI_GAME.setLine(0, 75)); await p.click('#btnSubmit'); }
    if (n === 4) { await p.click('#btnSubmit'); await p.click('.modal .btn--go'); await p.click('#seg button >> nth=0'); assert.match(await p.textContent('#submitLbl'), /^Back to the town/); }
    await p.click('#btnHint'); const r = await p.evaluate(() => { const S = PAI_GAME.S, [a, b] = S.goalBands[0], bad = []; for (let t = a; t <= b; t++) if (!S.lv.judge({ t: [t, t], people: S.data, round: S.round }).ok) bad.push(t); return { a, b, bad, crowd: S.crowd, live: document.querySelector('#live').textContent }; });
    assert.deepEqual(r.bad, [], `level ${n}, round ${round}`); assert.ok(r.b - r.a >= 4); assert.ok(r.live.includes(`between ${r.a} and ${r.b}`), r.live); if (n === 4) assert.equal(r.crowd, 'town');
  }
});

test('arrows on a focused choice change the choice, not the line; closing the result leaves a way on', async () => {
  const p = await B.open(url(3)); await p.focus('#seg button'); await p.keyboard.press('ArrowRight'); assert.deepEqual(await p.evaluate(() => [PAI_GAME.S.model, PAI_GAME.S.t[0], document.activeElement.textContent]), ['B', 50, 'Model B']); assert.equal(await p.locator('#seg [tabindex="0"]').count(), 1);
  await p.evaluate(() => PAI_GAME.solve()); await solved(p); await p.keyboard.press('Escape'); await p.click('#btnSubmit'); assert.deepEqual(await p.evaluate(() => [PAI_GAME.S.done, PAI_GAME.S.tries]), [false, 3]); assert.deepEqual(p.problems, []);
});
