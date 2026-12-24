/* The dialogs that every game shares. */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), { launch } = require('../lib/browser.js');
let B; before(async () => { B = await launch(); }); after(() => B.close());
const URL = 'games/line/index.html?unlock=all&level=1';

test('a double click on a button that opens a dialog leaves the dialog open, and a later click outside closes it', async () => {
  const p = await B.open(URL); await p.dblclick('#btnLevels'); assert.equal(await p.locator('.modal').count(), 1);
  await p.waitForTimeout(500); await p.mouse.click(5, 400); assert.equal(await p.locator('.modal').count(), 0); assert.deepEqual(p.problems, []);
});
test('opening the level list just after a win does not stack a second dialog; the result follows when it closes', async () => {
  const p = await B.open(URL); await p.evaluate(() => { PAI_GAME.solve(); PAI_GAME.shell.openLevels(); });
  await p.waitForTimeout(600); assert.equal(await p.locator('.modal').count(), 1); await p.keyboard.press('Escape');
  await p.waitForSelector('.modal .stars'); assert.equal(await p.locator('.modal').count(), 1); assert.deepEqual(p.problems, []);
});
test('choosing another level from that list drops the old result', async () => {
  const p = await B.open(URL); await p.evaluate(() => { PAI_GAME.solve(); PAI_GAME.shell.openLevels(); }); await p.click('.lv[data-i="2"]');
  await p.waitForTimeout(700); assert.equal(await p.textContent('#levelLabel'), 'Level 3'); assert.equal(await p.locator('.modal').count(), 0);
});
test('a long result opens at its top on a phone', async () => {
  const p = await B.open(URL, { size: [375, 667] }); await p.evaluate(() => PAI_GAME.solve()); await p.waitForSelector('.modal .stars'); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.querySelector('.modal__card').scrollTop), 0);
});
