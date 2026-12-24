/* Find the Flock in a real browser. */
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js');
const URL = 'games/flock/index.html';
let B; test.before(async () => { B = await launch(); }); test.after(async () => { await B.close(); });
const at = level => `${URL}?unlock=all&level=${level}`;
const clean = p => assert.deepEqual(p.problems, []);
const dialog = async (p, re) => { await p.waitForSelector('.modal .result'); assert.match(await p.textContent('.modal h2'), re); };
const WON = /Three stars|Solved/;
/* where a place on the 0..6 km map is on the screen (the frame is 54, 14, 572 wide in a 640 box, centred) */
async function spot(p, x, y) { const r = await p.locator('#plane').boundingBox(), s = Math.min(r.width, r.height) / 640; return [r.x + (r.width - 640 * s) / 2 + (54 + x / 6 * 572) * s, r.y + (r.height - 640 * s) / 2 + (14 + (1 - y / 6) * 572) * s]; }

for (let lv = 1; lv <= 7; lv++) test(`level ${lv}: loads, fits every size, and can be solved`, async () => {
  const p = await B.open(at(lv)); assert.deepEqual(await B.auditSizes(p), []); await p.setViewportSize({ width: 1366, height: 768 });
  assert.equal(await p.evaluate(() => PAI_GAME.shell.done), false); assert.equal(await p.evaluate(() => PAI_GAME.solve()), true);
  await dialog(p, WON); assert.deepEqual(await B.auditSizes(p), []); assert.equal(await p.locator('.modal .stars .on').count(), 3);
  assert.ok(await p.evaluate(l => JSON.parse(localStorage.getItem('pai.progress')).flock.levels[l].stars === 3, lv)); clean(p);
});

test('level 1 with a real mouse: drop, assign and move until settled', async () => {
  const p = await B.open(URL); for (const [x, y] of [[1.6, 5.3], [3.1, 4.2], [1.2, 0.8], [4.4, 2.6]]) await p.mouse.click(...await spot(p, x, y));
  await p.mouse.move(...await spot(p, 1.6, 5.3)); assert.match(await p.textContent('#inspect'), /Centre 1/);
  for (let i = 0; i < 12 && !(await p.evaluate(() => PAI_GAME.shell.done)); i++) { await p.click('#btnAssign'); if (await p.isEnabled('#btnMove')) await p.click('#btnMove'); }
  await dialog(p, WON); await p.click('.modal .btn--go'); await p.waitForFunction(() => PAI_GAME.S.lv.id === 2); clean(p);
});
test('level 1, stuck: two centres in one clump settle without a win; dragging one out rescues it', async () => {
  const p = await B.open(URL); for (const [x, y] of [[1.6, 0.9], [1.9, 1.5], [2, 4.7], [4.8, 2]]) await p.mouse.click(...await spot(p, x, y));
  const rounds = async () => { for (let i = 0; i < 14 && (await p.evaluate(() => PAI_GAME.S.phase !== 'settled')); i++) { await p.click('#btnAssign'); if (await p.isEnabled('#btnMove')) await p.click('#btnMove'); } };
  await rounds(); assert.equal(await p.evaluate(() => PAI_GAME.shell.done), false); assert.match(await p.textContent('#inspect'), /stuck/);
  const C = await p.evaluate(() => PAI_GAME.S.C); await p.mouse.move(...await spot(p, ...C[0])); await p.mouse.down(); await p.mouse.move(...await spot(p, 2.4, 3.5)); await p.mouse.move(...await spot(p, 2.7, 4.8)); await p.mouse.up();
  await rounds(); await dialog(p, WON); clean(p);
});
test('level 1 from the keyboard only', async () => {
  const p = await B.open(URL), key = async (k, n = 1) => { for (let i = 0; i < n; i++) await p.keyboard.press(k); };
  for (let i = 0; i < 12 && !(await p.evaluate(() => document.activeElement.id === 'plane')); i++) await key('Tab');
  await key('ArrowLeft', 9); await key('ArrowUp', 9); await key('Enter'); await key('ArrowRight', 7); await key('Enter'); await key('ArrowDown', 18); await key('ArrowLeft', 4); await key('Enter'); await key('ArrowRight', 15); await key('ArrowUp', 4); await key('Enter');
  assert.equal(await p.evaluate(() => PAI_GAME.S.C.length), 4); for (let i = 0; i < 20 && !(await p.evaluate(() => PAI_GAME.shell.done)); i++) await key(i % 2 ? 'm' : 'a');
  await dialog(p, WON); clean(p);
});
test('level 2: the same answer twice costs nothing, two wrong ones lose', async () => {
  const p = await B.open(at(2)); await p.fill('#kRange', '3'); await p.click('#btnSubmit'); await p.click('#btnSubmit'); assert.equal(await p.evaluate(() => PAI_GAME.S.left), 1);
  await p.click('#kUp'); await p.click('#btnSubmit'); await dialog(p, /Not this time/); clean(p);
});
test('level 3: a real drag repairs the start; four random starts lose', async () => {
  const p = await B.open(at(3)); const C = await p.evaluate(() => PAI_GAME.S.C); await p.mouse.move(...await spot(p, ...C[1])); await p.mouse.down(); await p.mouse.move(...await spot(p, 3, 4)); await p.mouse.move(...await spot(p, 5.3, 4)); await p.mouse.up(); await p.click('#btnSubmit'); await dialog(p, WON); clean(p);
  const q = await B.open(at(3)); for (let i = 0; i < 4; i++) { await q.waitForFunction(() => !PAI_GAME.S.busy); await q.click('#btnRandom'); } await dialog(q, /Not this time/); clean(q);
});
test('level 4 with the buttons, and level 5 with chips and a dragged pin', async () => {
  const p = await B.open(at(4)); await p.click('#btnSubmit'); assert.match(await p.textContent('#inspect'), /Not yet/); await p.click('#wM'); await p.click('#wStd'); await p.click('#btnSubmit'); await dialog(p, WON); clean(p);
  const q = await B.open(at(5)); for (const i of [2, 0, 1]) await q.click(`.fchip[data-i="${i}"]`); const pin = await q.evaluate(() => PAI_GAME.S.pin); await q.mouse.move(...await spot(q, pin[0] / 100, pin[1] / 100 + 0.2)); await q.mouse.down(); await q.mouse.move(...await spot(q, 3.0, 3.0)); await q.mouse.move(...await spot(q, 3.3, 2.75)); await q.mouse.up(); await q.click('#btnSubmit'); await dialog(q, WON); clean(q);
});
test('level 6: eight colours are not enough without the kite; click it, then save', async () => {
  const p = await B.open(at(6)); await p.fill('#kRange', '8'); await p.click('#btnSubmit'); assert.match(await p.textContent('#inspect'), /kite/);
  const r = await p.locator('#plane').boundingBox(), s = Math.min(r.width / 800, r.height / 604); await p.mouse.click(r.x + (r.width - 800 * s) / 2 + (40 + 66.5 * 7.5) * s, r.y + (r.height - 604 * s) / 2 + (12 + 15.5 * 7.5) * s);
  assert.equal(await p.evaluate(() => PAI_GAME.S.picks.length), 1); await p.click('#btnSubmit'); await dialog(p, WON); clean(p);
});
test('level 7: keyboard on the plot, two wrong looks lose, and the finale opens after a win', async () => {
  const p = await B.open(at(7)); await p.focus('#plane'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowUp'); assert.match(await p.textContent('#inspect'), /This penguin/);
  await p.click('#btnSubmit'); await p.click('#kUp'); await p.click('#btnSubmit'); await dialog(p, /Not this time/); await p.click('.modal__foot .btn >> nth=0');
  await p.evaluate(() => PAI_GAME.solve()); await dialog(p, WON); await p.click('.modal .btn--go'); await p.waitForSelector('.finale'); assert.deepEqual(await B.auditSizes(p), []); clean(p);
});
test('with motion on, hints and a change of level in the middle of a run do no harm', async () => {
  const p = await B.open(at(3), { motion: true }); await p.click('#btnHint'); await p.click('#btnSpread'); await p.waitForTimeout(300); await p.evaluate(() => PAI_GAME.shell.load(0, true)); await p.waitForTimeout(900);
  assert.equal(await p.evaluate(() => PAI_GAME.S.C.length + ' ' + PAI_GAME.S.busy), '0 false'); for (let i = 1; i < 7; i++) { await p.evaluate(n => PAI_GAME.shell.load(n, true), i); await p.keyboard.press('h'); await p.waitForTimeout(60); } clean(p);
});
test('the first visit opens the briefing, its demo settles, and the story follows', async () => {
  const p = await B.open(URL, { fresh: true }); await p.waitForSelector('.brief'); await p.click('[data-next]'); for (let i = 0; i < 20 && await p.isEnabled('[data-step]'); i++) await p.click('[data-step]');
  assert.match(await p.textContent('.demo__msg'), /Settled/); for (let i = 0; i < 4; i++) { assert.deepEqual(await B.auditSizes(p, [[1366, 768], [375, 812], [812, 375]]), []); await p.click('[data-next]'); } await p.waitForSelector('.modal .casebox'); clean(p);
});
test('the keys A and M belong to level 1 and do nothing elsewhere', async () => {
  for (let l = 2; l <= 7; l++) { const p = await B.open(at(l)), L = await p.evaluate(() => JSON.stringify(PAI_GAME.S.L)); await p.keyboard.press('a'); await p.keyboard.press('m'); assert.equal(await p.evaluate(() => JSON.stringify(PAI_GAME.S.L)), L); clean(p); }
});
test('a hint does not send a good centre away', async () => {
  const p = await B.open(at(1)); for (const c of [[1.2, 4.8], [2.6, 4.6], [1.8, 1.2], [4.8, 2]]) await p.mouse.click(...await spot(p, ...c)); await p.keyboard.press('h'); assert.match(await p.textContent('#inspect'), /good enough/); assert.equal(await p.evaluate(() => PAI_GAME.S.mark), null);
  const q = await B.open(at(3)); await q.evaluate(() => { PAI_GAME.S.hints = 0; }); await q.keyboard.press('h'); assert.match(await q.textContent('#inspect'), /Drag one of the pair over/); clean(p); clean(q);
});
test('on a phone the verdict on an answer is on the screen; arrow keys change the scale', async () => {
  const p = await B.open(at(7), { size: [375, 812] }); for (const l of [2, 4, 5, 6, 7]) { await p.evaluate(i => PAI_GAME.shell.load(i, true), l - 1); await p.click('#btnSubmit'); assert.ok(await p.evaluate(() => document.querySelector('.side__scroll').getBoundingClientRect().bottom - document.querySelector('#inspect').getBoundingClientRect().top) >= 60, `level ${l}`); }
  await p.focus('#sRaw'); await p.keyboard.press('ArrowRight'); assert.deepEqual(await p.evaluate(() => [document.activeElement.id, PAI_GAME.S.std]), ['sStd', true]); clean(p);
});
