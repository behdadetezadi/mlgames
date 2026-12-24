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
test('the arrow keys choose inside every group of radio buttons', async () => {
  const p = await B.open('index.html'), seen = []; let groups = 0;
  for (const [g, levels] of Object.entries({ knn: [3, 5, 7], branch: [2], descent: [4, 7], flock: [7], window: [5], attend: [6, 7], reward: [7], line: [3, 5] })) for (const l of levels) {
    await p.goto(`${B.base}games/${g}/index.html?unlock=all&level=${l}`);
    const all = p.locator('[role=radiogroup]:visible');
    for (let i = 0; i < await all.count(); i++) {
      const radios = all.nth(i).locator('[role=radio]:visible:enabled'), n = await radios.count(); if (n < 2) continue;
      const on = () => radios.evaluateAll(a => a.findIndex(b => b.getAttribute('aria-checked') === 'true')), was = Math.max(0, await on()), next = (was + 1) % n;
      await radios.nth(was).focus(); await p.keyboard.press('ArrowRight'); groups++;
      const focused = await radios.nth(next).evaluate(b => b === document.activeElement);
      if (await on() !== next || !focused) seen.push(`${g} level ${l}, group ${i + 1}: chose ${await on()}, wanted ${next}, focus ${focused}`);
    }
  }
  assert.deepEqual(seen, []); assert.ok(groups >= 10, `${groups} groups`); assert.deepEqual(p.problems, []);
});
