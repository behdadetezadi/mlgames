/* Roll Downhill in a real browser. */
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js');
let B; test.before(async () => { B = await launch(); }); test.after(() => B.close());
const page = (l, o) => B.open(`games/descent/index.html?unlock=all&level=${l}`, o);
const title = p => p.locator('.modal h2').first();
const clean = p => assert.deepEqual(p.problems, []);
const done = async p => { await p.close(); };

for (let l = 1; l <= 7; l++) test(`level ${l}: loads clean, fits every size, and can be solved`, async () => {
  const p = await page(l); assert.deepEqual(await B.auditSizes(p), []);
  /* nothing in the panel may be wider than the panel (the audit cannot see what a clipping parent hides) */
  for (const [width, height] of [[375, 812], [812, 375], [1024, 768]]) { await p.setViewportSize({ width, height }); const o = await p.evaluate(() => { const s = document.querySelector('.side'), r = s.getBoundingClientRect(); return [...s.querySelectorAll('button, output, .chip, p, li')].filter(n => n.offsetParent && n.getBoundingClientRect().right > r.right + 1).map(n => n.id || n.className || n.tagName); }); assert.deepEqual(o, [], `${width}x${height}`); }
  await p.setViewportSize({ width: 1366, height: 768 }); await p.evaluate(() => PAI_GAME.solve());
  await p.waitForSelector('.modal .stars'); assert.match(await title(p).textContent(), /Smooth landing|Solved/); assert.equal(await p.locator('.modal .stars .on').count(), 3);
  assert.deepEqual(await B.auditSizes(p, [[1366, 768], [375, 812], [812, 375]]), []);
  assert.equal(await p.evaluate(l => PAI.progress.get('descent').levels[l].stars, l), 3); clean(p); await done(p);
});

test('level 1 by mouse: a wrong sum, the right one, then a learning rate that lands', async () => {
  const p = await page(1); assert.ok(await p.locator('#btnRoll').isDisabled());
  await p.fill('#handIn', '0'); await p.click('#hand button'); assert.match(await p.locator('.byhand .msg').textContent(), /signs/);
  await p.fill('#handIn', '1 - 0.2*(-5)'); await p.click('#hand button'); await p.waitForSelector('.verdict--ok');
  await p.click('#btnRoll'); await p.waitForSelector('.verdict--warn'); assert.match(await p.locator('.verdict').textContent(), /Too slow/);
  for (let i = 0; i < 5; i++) await p.click('#lrUp'); assert.equal(await p.locator('#lrOut').textContent(), '0.8');
  await p.click('#btnRoll'); await p.waitForSelector('.modal .stars'); clean(p);
  await p.click('.modal .btn--go'); assert.equal(await p.locator('#lvName').textContent(), 'Too Fast'); await done(p);
});

test('level 1 from the keyboard alone', async () => {
  const p = await page(1); await p.focus('#handIn'); await p.keyboard.type('2'); await p.keyboard.press('Enter'); await p.waitForSelector('.verdict--ok');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'lr'); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
  await p.focus('#plot'); const a = await p.evaluate(() => PAI_GAME.S.pos[0]); await p.keyboard.press('Shift+ArrowRight'); assert.ok(await p.evaluate(() => PAI_GAME.S.pos[0]) > a); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => PAI_GAME.S.pos[0]), 1);
  await p.keyboard.press('Enter'); await p.waitForSelector('.modal .stars'); clean(p); await done(p);
});

test('level 2: running out of runs loses, and saves nothing', async () => {
  const p = await page(2); for (let i = 0; i < 5; i++) { assert.equal(await p.locator('.modal').count(), 0); await p.click('#btnRoll'); await p.waitForFunction(n => PAI_GAME.S.runs === n && !PAI_GAME.S.rolling, i + 1); }
  await p.waitForSelector('.modal'); assert.match(await title(p).textContent(), /Not this time/); assert.equal(await p.evaluate(() => (PAI.progress.get('descent').levels || {})[2]), undefined);
  await p.click('.modal .btn:has-text("Try again")'); assert.equal(await p.evaluate(() => PAI_GAME.S.runs), 0); clean(p); await done(p);
});

test('level 2: landing first does not skip the blow-up', async () => {
  const p = await page(2); for (let i = 0; i < 4; i++) await p.keyboard.press('+'); assert.equal(await p.locator('#lrOut').textContent(), '0.2');
  await p.keyboard.press('Enter'); await p.waitForSelector('.verdict--ok'); assert.equal(await p.locator('.modal').count(), 0); assert.match(await p.locator('.verdict').textContent(), /blows up/); clean(p); await done(p);
});

test('level 3: dragging the ball moves the line, dragging the line moves the ball', async () => {
  const p = await page(3), at = (x, y) => p.evaluate(([x, y]) => { const s = document.querySelector('#plot'), q = s.createSVGPoint(); q.x = x; q.y = y; const r = q.matrixTransform(s.getScreenCTM()); return [r.x, r.y]; }, [x, y]);
  assert.ok(await p.locator('#btnRoll').isDisabled()); const y0 = await p.locator('.fl').getAttribute('y2');
  const a = await at(124.6, 528.6), b = await at(300, 300); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 5 }); await p.mouse.up(); assert.notEqual(await p.locator('.fl').getAttribute('y2'), y0);
  const w0 = await p.evaluate(() => PAI_GAME.S.pos.slice()); const h = await p.locator('.fh').nth(1).boundingBox(); await p.mouse.move(h.x + 8, h.y + 8); await p.mouse.down(); await p.mouse.move(h.x + 8, h.y - 6, { steps: 3 }); await p.mouse.up();
  assert.notDeepEqual(await p.evaluate(() => PAI_GAME.S.pos), w0);
  await p.evaluate(() => { PAI_GAME.S.did.drag = false; }); const c = await at(44 + (1.9 + 3) / 10 * 576, 16 + (15.5 - 12) / 10 * 576); await p.mouse.move(...c); await p.mouse.down(); await p.mouse.up(); assert.ok(await p.locator('#btnRoll').isEnabled()); clean(p); await done(p);
});

test('level 5: the start stays inside its zone; one step at a time counts as one run', async () => {
  const p = await page(5); await p.focus('#plot'); for (let i = 0; i < 12; i++) await p.keyboard.press('Shift+ArrowRight'); assert.equal(await p.evaluate(() => PAI_GAME.S.start[0]), -0.5);
  await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => PAI_GAME.S.start[0]), -4.1); await p.click('#btnStep'); await p.click('#btnStep'); assert.deepEqual(await p.evaluate(() => [PAI_GAME.S.runs, PAI_GAME.S.run.k]), [1, 2]); clean(p); await done(p);
});

test('level 7: two bad tests lose', async () => {
  const p = await page(7); await p.click('[data-v="1"]:has-text("Standardised")'); await p.evaluate(() => { const r = document.querySelector('#lr'); r.value = 12; r.dispatchEvent(new Event('input')); });
  for (let i = 0; i < 2; i++) { await p.click('#btnRoll'); await p.waitForFunction(() => !PAI_GAME.S.rolling); await p.click('#btnTest'); } await p.waitForSelector('.modal'); assert.match(await title(p).textContent(), /Not this time/); clean(p); await done(p);
});

test('with motion on, a roll plays out and lands; the first visit opens the briefing, then the case', async () => {
  const p = await B.open('games/descent/index.html', { fresh: true, motion: true }); await p.waitForSelector('.brief'); for (let i = 0; i < 2; i++) await p.click('[data-next]');
  await p.focus('#dmEta'); await p.keyboard.press('ArrowRight'); assert.equal(await p.locator('[data-count]').textContent(), '3 / 5'); assert.equal(await p.locator('.demo output').textContent(), '0.3');
  await p.keyboard.press('Escape'); await p.waitForSelector('.modal .casebox'); await p.keyboard.press('Escape');
  await p.evaluate(() => PAI_GAME.solve()); await p.waitForSelector('.modal .stars', { timeout: 15000 }); clean(p); await done(p);
});
test('changing level while the ball is in the air leaves the new level alone', async () => {
  const p = await B.open('games/descent/index.html?unlock=all&level=3', { motion: true }); await p.evaluate(() => { PAI_GAME.solve(); }); await p.waitForTimeout(350); assert.ok(await p.evaluate(() => PAI_GAME.S.rolling));
  await p.evaluate(() => PAI_GAME.shell.load(1, true)); await p.waitForTimeout(500); assert.deepEqual(await p.evaluate(() => PAI_GAME.S.pos), [1]); clean(p); await done(p);
});
