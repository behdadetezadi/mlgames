/* Ask Around in a real browser. */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js'), { sweep } = require('../lib/sweep.js');
const URL = 'games/knn/index.html', SOME = [[1366, 768], [375, 812], [812, 375]];
let B; before(async () => { B = await launch(); }); after(() => B.close());
const saved = p => p.evaluate(() => PAI.progress.get('knn'));
const answer = p => p.evaluate(() => AskGame.K.predict(AskGame.S.ref, AskGame.S.mystery[AskGame.S.sel], AskGame.S.model).label);

for (let id = 1; id <= 7; id++) test(`level ${id} loads and fits every window size, asked, hinted and finished`, async () => {
  const p = await B.open(`${URL}?unlock=all&level=${id}`); assert.equal(await p.evaluate(() => AskGame.S.lv.id), id);
  assert.deepEqual(await sweep(B, p), []);
  await p.focus('#plane'); await p.keyboard.press('Enter'); await p.evaluate(() => document.querySelectorAll('.side details').forEach(d => (d.open = true)));
  assert.deepEqual(await sweep(B, p), [], 'with a question asked and the arithmetic open');
  if (id > 1) { await p.click('#btnHint'); assert.deepEqual(await sweep(B, p, SOME), [], 'with a hint'); }
  await p.evaluate(() => AskGame.finish(true)); await p.waitForSelector('.modal .result'); assert.deepEqual(await sweep(B, p, SOME), [], 'the result card');
  assert.deepEqual(p.problems, []); await p.close();
});

test('level 1 is won with the mouse; a miscount costs a mistake; the result survives a reload', async () => {
  const p = await B.open(URL + '?level=1'); const n = await p.evaluate(() => AskGame.S.mystery.length);
  for (let i = 0; i < n; i++) {
    await p.click(`.mq[data-i="${i}"]`); const right = await answer(p);
    if (i === 0) { await p.click(`[data-call="${1 - right}"]`); assert.match(await p.textContent('#inspect'), /not what the neighbours say/); }
    await p.click(`[data-call="${right}"]`);
  }
  await p.waitForSelector('.modal .result'); assert.equal((await saved(p)).levels[1].stars, 2);
  await p.reload(); assert.equal((await saved(p)).levels[1].stars, 2); assert.equal(await p.textContent('#levelLabel'), 'Level 1');
  await p.click('#btnLevels'); assert.equal(await p.isEnabled('.lv[data-i="1"]'), true); assert.equal(await p.locator('.lv[disabled]').count(), 5);
  assert.deepEqual(p.problems, []); await p.close();
});
test('level 1 is won without a mouse', async () => {
  const p = await B.open(URL + '?level=1'), left = () => p.evaluate(() => AskGame.S.mystery.map((_, i) => i).filter(i => AskGame.S.solved[i] == null));
  await p.focus('#plane'); await p.keyboard.press('Enter');
  const reached = new Set(); let r = 7;                               // a fixed, scrambled walk over the four arrows
  for (let step = 0; step < 150 && (await left()).length; step++) {
    const sel = await p.evaluate(() => AskGame.S.sel); reached.add(sel);
    if ((await left()).includes(sel)) {
      await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => document.activeElement.dataset.call), '0', 'Enter moves to the vote buttons');
      if (await answer(p)) await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
    }
    await p.focus('#plane'); r = (r * 1103515245 + 12345) % 2147483648; await p.keyboard.press(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'][(r >> 16) % 4]);
  }
  assert.deepEqual(await left(), [], `arrows reached only ${[...reached]}`); await p.waitForSelector('.modal .result'); await p.close();
});
test('level 3 is won with the S key, and the to-do list notices', async () => {
  const p = await B.open(URL + '?unlock=all&level=3'); await p.focus('body'); await p.keyboard.press('s');
  assert.match(await p.locator('#todo li').nth(1).getAttribute('class'), /is-done/, 'the "switch to Standardised" step is ticked');
  await p.waitForSelector('.modal .result'); assert.equal((await saved(p)).levels[3].stars, 3); await p.close();
});
test('level 5: the V key ticks its step too, and two failed looks end the level', async () => {
  const p = await B.open(URL + '?unlock=all&level=5'); await p.keyboard.press('v'); assert.match(await p.locator('#todo li').nth(1).getAttribute('class'), /is-done/);
  await p.keyboard.press('v'); await p.click('#btnSubmit'); assert.match(await p.textContent('#btnSubmit'), /1 left/); await p.click('#btnSubmit');
  await p.waitForSelector('.modal .result'); assert.match(await p.textContent('.modal h2'), /Not this time/); assert.equal((await saved(p)).levels, undefined); await p.close();
});
test('level 6: points are remembered from the keyboard and Undo forgets them', async () => {
  const p = await B.open(URL + '?unlock=all&level=6'); await p.focus('#plane'); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => AskGame.S.keep.size), 2); await p.click('#btnUndo'); assert.equal(await p.evaluate(() => AskGame.S.keep.size), 1); await p.close();
});
test('the briefing opens, pages, closes, and fits', async () => {
  const p = await B.open(URL, { fresh: true }); await p.waitForSelector('.brief');
  for (let i = 0; await p.$('.brief'); i++) { assert.ok(i < 15); assert.deepEqual(await sweep(B, p, SOME), [], `page ${i + 1}`); await p.click('.brief [data-next]'); }
  await p.waitForSelector('.modal .casebox'); assert.deepEqual(await sweep(B, p), []); await p.keyboard.press('Escape');
  await p.click('[data-help]'); await p.waitForSelector('.brief'); await p.keyboard.press('Escape'); assert.equal(await p.locator('.brief').count(), 0);
  await p.reload(); await p.waitForTimeout(700); assert.equal(await p.locator('.brief, .modal').count(), 0, 'shown once'); assert.deepEqual(p.problems, []); await p.close();
});
test('locked levels stay locked, by list and by address', async () => {
  const p = await B.open(URL + '?level=4'); assert.equal(await p.textContent('#levelLabel'), 'Level 1');
  await p.click('#btnLevels'); assert.equal(await p.locator('.lv[disabled]').count(), 6); assert.deepEqual(await sweep(B, p), []); await p.close();
});
