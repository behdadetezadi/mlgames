/* Branch Out in a real browser. */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js'), { sweep } = require('../lib/sweep.js');
const URL = 'games/branch/index.html', SOME = [[1366, 768], [375, 812], [812, 375]];
let B; before(async () => { B = await launch(); }); after(() => B.close());
const saved = p => p.evaluate(() => PAI.progress.get('branch'));
const leaves = p => p.evaluate(() => TR.leaves(BranchGame.S.tree).length);
/* clicks the plot at a point of the plane (-3..3 on both axes) */
async function clickPlane(p, x, y) {
  const q = await p.evaluate(([x, y]) => { const s = document.querySelector('#plane'), pt = s.createSVGPoint(); pt.x = 44 + (x + 3) * 96; pt.y = 16 + (3 - y) * 96; const r = pt.matrixTransform(s.getScreenCTM()); return [r.x, r.y]; }, [x, y]);
  await p.mouse.move(...q); await p.mouse.down(); await p.mouse.up();
}

for (let id = 1; id <= 7; id++) test(`level ${id} loads and fits every window size, previewing, cut and with a case dropped`, async () => {
  const p = await B.open(`${URL}?unlock=all&level=${id}`); assert.equal(await p.evaluate(() => BranchGame.S.lv.id), id);
  assert.deepEqual(await sweep(B, p), []);
  await p.focus('#plane'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.evaluate(() => document.querySelectorAll('.side details').forEach(d => (d.open = true)));
  assert.deepEqual(await sweep(B, p), [], 'with a preview and the arithmetic open');
  await p.keyboard.press('Enter'); assert.equal(await leaves(p), 2);
  if (!(await p.$('.modal'))) { await p.click('#btnVisit'); await p.waitForSelector('.visit__verdict'); assert.deepEqual(await sweep(B, p, SOME), [], 'with a case dropped'); }
  assert.deepEqual(p.problems, []); await p.close();
});

test('level 1 is won with one click, and the result survives a reload', async () => {
  const p = await B.open(URL + '?level=1'); await clickPlane(p, 0, 0); await p.waitForSelector('.modal .result');
  assert.deepEqual(await sweep(B, p), [], 'the result card'); assert.equal((await saved(p)).levels[1].stars, 3);
  await p.reload(); assert.equal((await saved(p)).levels[1].stars, 3); await p.click('#btnLevels'); assert.equal(await p.isEnabled('.lv[data-i="1"]'), true); assert.equal(await p.locator('.lv[disabled]').count(), 5);
  assert.deepEqual(p.problems, []); await p.close();
});
test('level 1 is won without a mouse', async () => {
  const p = await B.open(URL + '?level=1'); await p.focus('#plane'); let best = -1;
  for (let i = 0; i < 60; i++) { const g = await p.evaluate(() => { const S = BranchGame.S; return S.preview ? [S.preview.gain, TR.bestSplit(S.train).gain] : [0, 1]; }); best = g[0]; if (g[0] >= g[1] - 1e-9) break; await p.keyboard.press((await p.evaluate(() => BranchGame.S.preview && BranchGame.S.preview.t > TR.bestSplit(BranchGame.S.train).t)) ? 'ArrowLeft' : 'ArrowRight'); }
  assert.ok(best > 0.4); await p.keyboard.press('Enter'); await p.waitForSelector('.modal .result'); await p.close();
});
test('Y turns the cut, Undo and pruning take cuts back', async () => {
  const p = await B.open(URL + '?unlock=all&level=4'); await p.keyboard.press('y'); await clickPlane(p, 0, 0); assert.equal(await p.evaluate(() => BranchGame.S.tree.split.axis), 'y');
  await p.keyboard.press('x'); await clickPlane(p, 0, 1.5); assert.equal(await leaves(p), 3);
  await p.keyboard.press('u'); assert.equal(await leaves(p), 2); await p.locator('.tn--int').first().click(); assert.equal(await leaves(p), 1); await p.close();
});
test('two failed tests end a level and save nothing', async () => {
  const p = await B.open(URL + '?unlock=all&level=6'); await p.click('#btnSubmit'); assert.match(await p.textContent('#btnSubmit'), /1 left/); await p.click('#btnSubmit');
  await p.waitForSelector('.modal .result'); assert.match(await p.textContent('.modal h2'), /Not this time/); assert.deepEqual(await sweep(B, p, SOME), []); assert.equal((await saved(p)).levels, undefined); await p.close();
});
test('a result never opens over a level the player has already moved on to', async () => {
  const p = await B.open(URL + '?unlock=all&level=1'); await clickPlane(p, 0, 0); await p.waitForFunction(() => BranchGame.S.done);
  await p.click('#btnLevels'); await p.click('.lv[data-i="3"]'); await p.waitForTimeout(1700);
  assert.equal(await p.textContent('#levelLabel'), 'Level 4'); assert.equal(await p.locator('.modal .result').count(), 0, 'the level 1 result opened over level 4'); await p.close();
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
