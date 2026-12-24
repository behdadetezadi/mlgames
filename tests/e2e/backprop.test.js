/* Trace the Net in a real browser. */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js'), { sweep } = require('../lib/sweep.js');
const URL = 'games/backprop/index.html', ids = [0, 1, 2, 3, 4, 5, 6];
const seen = extra => ({ 'pai.progress': { backprop: { flags: { seenBrief: true, tutorialDone: true }, briefed: Object.fromEntries(ids.map(i => [i, true])), ...extra } } });
let B; before(async () => { B = await launch(); }); after(() => B.close());
const open = (q, extra) => B.open(URL + q, { storage: seen(extra) });
const saved = p => p.evaluate(() => PAI.progress.get('backprop'));

/* types the right answer to every remaining step, as a student with a calculator would */
async function answerAll(p) {
  const n = await p.evaluate(() => BPGame.S.gen.steps.length);
  for (let i = await p.evaluate(() => BPGame.S.i); i < n; i++) {
    await p.waitForFunction(i => BPGame.S.i === i && !BPGame.S.busy, i);
    await p.fill('#ans', String(await p.evaluate(i => BPGame.S.gen.steps[i].answer, i))); await p.press('#ans', 'Enter');
  }
  await p.waitForSelector('.modal');
}

for (const id of ids) test(`level ${id} loads and fits every window size`, async () => {
  const p = await open(`?unlock=all&level=${id}`);
  assert.equal(await p.evaluate(() => BPGame.ALL[BPGame.S.idx].id), id);
  assert.deepEqual(await sweep(B, p), []);
  /* the fullest console: every hint short of the answer is showing */
  for (let k = 0; k < 4; k++) if (await p.isEnabled('#btnHint') && !/answer/i.test(await p.textContent('#btnHint'))) await p.click('#btnHint');
  assert.deepEqual(await sweep(B, p, [[1366, 768], [375, 812], [812, 375]]), []);
  assert.deepEqual(p.problems, []); await p.close();
});

test('level 1 is won by typing the answers, wrong tries are explained, and the result survives a reload', async () => {
  const p = await open('?level=1');
  await p.fill('#ans', 'abc'); await p.press('#ans', 'Enter'); assert.match(await p.textContent('#fb'), /can't read that/);
  await p.fill('#ans', '-1.2'); await p.press('#ans', 'Enter'); assert.match(await p.textContent('#fb'), /bias is missing/);
  await p.fill('#ans', '-0,4*3 + 0,5'); await p.press('#ans', 'Enter');       // an expression with decimal commas
  await p.waitForFunction(() => BPGame.S.i === 1 && !BPGame.S.busy);
  await answerAll(p);
  assert.match(await p.textContent('.modal h2'), /Clean run/); assert.deepEqual(await sweep(B, p), []);
  assert.equal((await saved(p)).levels[1].stars, 3);
  await p.click('.modal .btn--go'); assert.equal(await p.textContent('#levelLabel'), 'Level 2');
  await p.reload(); assert.equal((await saved(p)).levels[1].stars, 3);
  await p.click('#btnLevels'); assert.equal(await p.isEnabled('.lv[data-i="2"]'), true); assert.equal(await p.isEnabled('.lv[data-i="3"]'), false);
  assert.deepEqual(p.problems, []); await p.close();
});
test('the last level ends with the closing card', async () => {
  const p = await open('?unlock=all&level=6'); await answerAll(p);
  await p.click('.modal .btn--go'); await p.waitForSelector('.finale'); assert.deepEqual(await sweep(B, p), []); assert.deepEqual(p.problems, []); await p.close();
});
test('Solve for me walks through a level to the end', async () => {
  const p = await open('?level=1'); await p.click('#btnSolve');
  const n = await p.evaluate(() => BPGame.S.gen.steps.length);
  for (let i = 0; i < n; i++) { await p.waitForFunction(() => !document.querySelector('#solveNext').disabled); await p.click('#solveNext'); await p.waitForFunction(() => BPGame.S.solveShown && !BPGame.S.busy); await p.click('#solveNext'); }
  await p.waitForSelector('.modal'); assert.equal((await saved(p)).levels[1].stars, 1); assert.deepEqual(p.problems, []); await p.close();
});
test('the briefing opens, pages, closes, and fits', async () => {
  const p = await B.open(URL, { fresh: true }); await p.waitForSelector('.brief');
  for (let i = 0; await p.$('.brief'); i++) { assert.ok(i < 15); assert.deepEqual(await sweep(B, p, [[1366, 768], [375, 812], [812, 375]]), [], `page ${i + 1}`); await p.click('.brief [data-next]'); }
  await p.waitForSelector('.modal'); await p.keyboard.press('Escape');
  await p.click('[data-help]'); await p.waitForSelector('.brief'); await p.keyboard.press('Escape'); assert.equal(await p.locator('.brief').count(), 0);
  await p.reload(); await p.waitForTimeout(500); assert.equal(await p.locator('.brief').count(), 0, 'shown once'); assert.deepEqual(p.problems, []); await p.close();
});
test('locked levels stay locked, by list and by address', async () => {
  const p = await open('?level=5'); assert.equal(await p.textContent('#levelLabel'), 'Level 1');
  await p.click('#btnLevels'); assert.equal(await p.locator('.lv[disabled]').count(), 5); assert.deepEqual(await sweep(B, p), []); await p.close();
});
