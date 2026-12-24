/* Pay Attention in a real browser. */
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js');
const URL = 'games/attend/index.html?unlock=all&level=';
let B; test.before(async () => { B = await launch(); }); test.after(async () => { await B.close(); });
const clean = p => assert.deepEqual(p.problems, []);
const solved = p => p.waitForSelector('.modal .stars', { timeout: 6000 });
/* a point of the 640 x 640 picture, in page pixels */
const at = (p, x, y) => p.evaluate(([a, b]) => { const m = document.querySelector('#view').getScreenCTM(); return [a * m.a + m.e, b * m.d + m.f]; }, [x, y]);

for (let l = 1; l <= 7; l++) test(`level ${l}: loads, fits every size, and solve() wins`, async () => {
  const p = await B.open(URL + l); assert.deepEqual(await B.auditSizes(p), []);
  await p.setViewportSize({ width: 1366, height: 768 }); await p.evaluate(() => window.PAI_GAME.solve()); await solved(p); await p.waitForTimeout(700);
  assert.deepEqual(await B.auditSizes(p, [[1366, 768], [375, 812], [812, 375]]), []);
  const saved = await p.evaluate(k => JSON.parse(localStorage['pai.progress']).attend.levels[k], l); assert.equal(saved.stars, 3); clean(p);
});

test('level 1 by keyboard: type six scores, pick twice, three stars', async () => {
  const p = await B.open(URL + 1);
  for (const [scores, k] of [[['(-1)(1) + 3*3', '0', '-1'], 0], [['0', '8', '−5'], 1]]) {
    await p.waitForSelector('#ans'); await p.focus('#ans'); for (const s of scores) { await p.keyboard.type(s); await p.keyboard.press('Enter'); }
    for (let i = 0; i < k; i++) await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
  }
  await solved(p); assert.equal(await p.locator('.modal .stars .on').count(), 3); clean(p);
});

test('level 1 by mouse with one slip gives two stars, four slips lose', async () => {
  const p = await B.open(URL + 1);
  await p.fill('#ans', '4'); await p.click('.calc .btn'); assert.match(await p.textContent('#inspect'), /Not 4/);
  for (const s of ['8', '0', '-1']) { await p.fill('#ans', s); await p.click('.calc .btn'); } await p.click('.tools .seg button:has-text("cup")'); await p.waitForSelector('#ans');
  for (const s of ['0', '8', '-5']) { await p.fill('#ans', s); await p.click('.calc .btn'); } const b = await at(p, 470, 350); await p.mouse.click(...b); await solved(p); assert.equal(await p.locator('.modal .stars .on').count(), 2); clean(p);
  const q = await B.open(URL + 1); for (let i = 0; i < 4; i++) { await q.fill('#ans', '99'); await q.press('#ans', 'Enter'); }
  await q.waitForSelector('.modal'); assert.match(await q.textContent('.modal h2'), /Not this time/); assert.equal(await q.locator('.modal .stars').count(), 0); clean(q);
});

test('level 2: the blind size shows nothing before the test', async () => {
  const p = await B.open(URL + 2); await p.click('.tools [data-v="2"]'); assert.equal(await p.textContent('#stat1 b'), '?');
  await p.click('#btnSubmit'); assert.equal(await p.evaluate(() => PAI_GAME.S.tests), 0, 'an unready test must not cost a try'); clean(p);
});

test('level 3: drag the arrow with the mouse and win', async () => {
  const p = await B.open(URL + 3), a = await at(p, 270, 463), b = await at(p, 447, 285);
  await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 6 }); await p.mouse.up(); await p.click('#btnSubmit'); await solved(p); clean(p);
});

test('level 4: the sliders work from the keyboard', async () => {
  const p = await B.open(URL + 4); await p.focus('#ls'); for (let i = 0; i < 16; i++) await p.keyboard.press('ArrowRight');
  await p.focus('#view'); for (let i = 0; i < 22; i++) await p.keyboard.press('ArrowLeft'); assert.deepEqual(await p.evaluate(() => PAI_GAME.S.st), { s: 4, d: -65 }); await p.keyboard.press('Enter'); await solved(p); clean(p);
});

test('level 5: keyboard only, and a losing path', async () => {
  const p = await B.open(URL + 5); await p.focus('#view');
  for (let i = 0; i < 5; i++) { for (let j = i + 1; j < 6; j++) { await p.keyboard.press('Space'); if (j < 5) await p.keyboard.press('ArrowRight'); } await p.keyboard.press('ArrowDown'); for (let k = 0; k < 5 - i - 2; k++) await p.keyboard.press('ArrowLeft'); }
  assert.equal(await p.textContent('#stat1 b'), '15 / 36'); await p.focus('.tools [data-v="before"]'); await p.keyboard.press('Enter'); await p.focus('#btnSubmit'); await p.keyboard.press('Enter'); await solved(p); clean(p);
  const q = await B.open(URL + 5); await q.mouse.click(...await at(q, 340, 130)); await q.click('#btnSubmit'); assert.match(await q.textContent('#inspect'), /Still leaking/); await q.click('#btnSubmit');
  await q.waitForSelector('.modal'); assert.match(await q.textContent('.modal h2'), /Not this time/); await q.click('.modal .btn:has-text("Try again")'); assert.equal(await q.evaluate(() => PAI_GAME.S.done), false); clean(q);
});

test('levels 6 and 7 through the buttons', async () => {
  const p = await B.open(URL + 6); await p.click('[data-w="look"][data-v="prev"]'); await p.click('[data-w="key"][data-v="note"]'); await p.click('#btnSubmit'); await solved(p); clean(p);
  const q = await B.open(URL + 7); for (const [i, j] of ['next', 'same', 'prev', 'self', 'first'].entries()) { await q.click(`[data-g="h"] [data-v="${i}"]`); await q.click(`[data-j="${j}"]`); }
  await q.click('#btnSubmit'); await solved(q); await q.click('.modal .btn--go'); await q.waitForSelector('.finale'); assert.match(await q.textContent('.finale'), /9,216/); await q.waitForTimeout(700); assert.deepEqual(await B.audit(q), []); clean(q);
});

test('first visit: the briefing pages fit, then the case opens', async () => {
  for (const size of [[1366, 768], [375, 812]]) {
    const p = await B.open('games/attend/index.html', { fresh: true, size }); await p.waitForSelector('.brief');
    for (let i = 0; i < 5; i++) { await p.waitForTimeout(150); assert.deepEqual(await B.audit(p), [], `page ${i + 1}`); if (i === 1) { await p.fill('#bfL', '3'); assert.match(await p.textContent('.demo__msg'), /takes almost everything/); } await p.click('[data-next]'); }
    await p.waitForSelector('.modal .casebox'); assert.match(await p.textContent('.casebox'), /made up for this game/); clean(p);
  }
});

test('with motion on: the hint, the shortcuts and the level list', async () => {
  const p = await B.open(URL + 3, { motion: true }); await p.keyboard.press('h'); assert.match(await p.textContent('#inspect .note'), /plural/); await p.keyboard.press('n'); assert.equal(await p.getAttribute('.sent[data-k="1"]', 'aria-pressed'), 'true');
  await p.keyboard.press('r'); await p.click('#btnLevels'); assert.equal(await p.locator('.lv').count(), 7); await p.click('.lv[data-i="4"]'); assert.match(await p.textContent('#lvName'), /No Peeking/); clean(p);
});

test('level 3: a press on the sentence does not move the arrow', async () => {
  const p = await B.open(URL + 3), q = () => p.evaluate(() => PAI_GAME.S.st.q.join()), was = await q(); await p.mouse.click(...await at(p, 200, 158)); assert.equal(await q(), was);
  await p.mouse.click(...await at(p, 400, 300)); assert.notEqual(await q(), was); clean(p);
});

test('results are announced: a slip, the aim, the divisor and the wiring', async () => {
  const live = p => p.textContent('#live');
  const a = await B.open(URL + 1); await a.fill('#ans', '4'); await a.press('#ans', 'Enter'); assert.match(await live(a), /Not 4/); clean(a);
  const b = await B.open(URL + 3); await b.focus('#view'); await b.keyboard.press('ArrowRight'); assert.match(await live(b), /Worst of the three: \d+%/); clean(b);
  const c = await B.open(URL + 2); await c.focus('#div'); await c.keyboard.press('ArrowRight'); assert.match(await live(c), /film \d+%, not \d+%/); clean(c);
  const d = await B.open(URL + 6); await d.click('[data-w="key"][data-v="note"]'); assert.match(await live(d), /It copies the word: .+ We want Quill/); clean(d);
});
