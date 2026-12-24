/* Learn by Doing in a real browser. */
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js');
let B; test.before(async () => { B = await launch(); }); test.after(async () => { await B.close(); });
const url = (n, all = true) => `games/reward/index.html?level=${n}${all ? '&unlock=all' : ''}`;
const idle = p => p.waitForFunction(() => !window.PAI_GAME.S.busy, null, { timeout: 30000 });
const title = async p => { await p.waitForSelector('.modal h2', { timeout: 30000 }); return p.textContent('.modal h2'); };
const WAY = ['ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight'];

for (let n = 1; n <= 7; n++) test(`level ${n}: loads clean, fits every size, and can be solved`, async () => {
  const p = await B.open(url(n)); assert.deepEqual(await B.auditSizes(p), []);
  await p.setViewportSize({ width: 1366, height: 768 }); await p.evaluate(() => window.PAI_GAME.solve()); assert.equal(await title(p), 'Three stars.'); assert.deepEqual(await B.auditSizes(p), []);
  assert.ok((await p.evaluate(n => JSON.parse(localStorage.getItem('pai.progress')).reward.levels[n].stars, n)) === 3); assert.deepEqual(p.problems, []);
});

test('level 1 with real clicks: drive, get one wrong, answer with a sum, and win two stars', async () => {
  const p = await B.open(url(1, false)); const box = s => p.locator(`[data-s="${s}"]`);
  const trip = async () => { for (const s of [6, 1, 2, 3, 8, 9]) { await idle(p); if (await p.isVisible('#answer')) break; await box(s).click(); } };
  await trip(); await p.fill('#ansIn', '7'); await p.click('#answer button'); assert.ok(await p.isVisible('#answer'), 'a wrong answer keeps the question'); await p.fill('#ansIn', '0 + 0.5 * (10 - 0)'); await p.click('#answer button'); await p.waitForSelector('#answer', { state: 'hidden' });
  await trip(); await p.fill('#ansIn', '2,25'); await p.keyboard.press('Enter'); assert.equal(await title(p), 'Solved.'); assert.deepEqual(p.problems, []);
});

test('level 1 from the keyboard alone, then on to level 2', async () => {
  const p = await B.open(url(1, false)); for (let t = 0; t < 2; t++) { for (const k of WAY) { await idle(p); if (await p.isVisible('#answer')) break; await p.keyboard.press(k); } await p.keyboard.type(t ? '2.25' : '5'); await p.keyboard.press('Enter'); }
  assert.equal(await title(p), 'Three stars.'); await p.keyboard.press('Enter'); await p.waitForSelector('.modal', { state: 'detached' }); assert.equal(await p.textContent('#levelLabel'), 'Level 2');
  await p.focus('#plot'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.keyboard.press('2'); assert.match(await p.textContent('#inspect'), /8 of your 10 left/);
  await p.focus('#levers input'); for (let i = 0; i < 2; i++) await p.keyboard.press('ArrowRight'); assert.equal(await p.textContent('.lever__val'), '10%'); await p.focus('#btnSubmit'); await p.keyboard.press('Enter');     // Enter on the slider belongs to the slider
  assert.equal(await title(p), 'Three stars.'); assert.deepEqual(p.problems, []);
});

test('using up every try loses the level, and trying again starts afresh', async () => {
  const p = await B.open(url(3)); for (let i = 0; i < 3; i++) { await p.click('#btnSubmit'); await idle(p); } assert.equal(await title(p), 'Not this time.'); assert.ok(!(await p.evaluate(() => (JSON.parse(localStorage.getItem('pai.progress')).reward.levels || {})[3])));
  await p.click('.modal__foot .btn:first-child'); assert.match(await p.textContent('#submitLbl'), /3 tries left/); assert.deepEqual(p.problems, []);
});

test('hints cost a star', async () => { const p = await B.open(url(4)); await p.click('#btnHint'); assert.match(await p.textContent('#inspect'), /Hint 1/); await p.evaluate(() => window.PAI_GAME.solve()); assert.equal(await title(p), 'Solved.'); });

test('level 6 with its own buttons', async () => {
  const p = await B.open(url(6)), more = async (n, k) => { for (let i = 0; i < k; i++) await p.click(`[aria-label="${n}"]`); };
  await p.click('#btnSubmit'); await idle(p); assert.match(await p.textContent('#inspect'), /loophole/); assert.deepEqual(await B.auditSizes(p), []); await p.setViewportSize({ width: 1366, height: 768 });
  await more('More for pick up', 4); await more('Less for put down', 5); await more('More for park', 3); await p.click('#btnSubmit'); assert.equal(await title(p), 'Three stars.'); assert.deepEqual(p.problems, []);
});

test('level 7: after training you can play it, with the keyboard too', async () => {
  const p = await B.open(url(7)); await p.evaluate(() => window.PAI_GAME.solve()); await title(p); await p.click('.modal [data-x]'); await p.click('#btnReplay'); await p.focus('#plot');
  const over = () => p.evaluate(() => window.PAI_GAME.S.play.over);
  for (let g = 0; g < 9 && !(await over()); g++) { const free = await p.evaluate(() => window.PAI_GAME.S.play.b.findIndex(v => !v)); await p.locator(`[data-c="${free}"]`).click(); await p.waitForFunction(() => window.PAI_GAME.S.play.over || window.PAI_GAME.S.play.turn === 'you'); }
  assert.ok(await over()); assert.doesNotMatch(await p.textContent('#inspect'), /You won/); await p.keyboard.press('Enter'); await p.waitForFunction(() => window.PAI_GAME.S.play.turn === 'you'); assert.equal(await over(), false); assert.deepEqual(p.problems, []);
});

test('with motion on: training animates, and leaving mid-way is safe', async () => {
  const p = await B.open(url(6), { motion: true }); await p.click('#btnSubmit'); await p.waitForTimeout(300); await p.click('#btnLevels'); await p.click('.lv[data-i="4"]'); assert.match(await p.textContent('#submitLbl'), /3 tries left/);
  await p.evaluate(() => window.PAI_GAME.solve()); assert.equal(await title(p), 'Three stars.'); assert.deepEqual(p.problems, []);
});

test('the first visit opens the briefing, whose slider works, then the case', async () => {
  const p = await B.open('games/reward/index.html', { fresh: true }); await p.waitForSelector('.brief'); for (let i = 0; i < 3; i++) await p.click('[data-next]'); const a = await p.textContent('.demo__msg'); await p.fill('#gRange', '0.6'); assert.notEqual(await p.textContent('.demo__msg'), a); assert.deepEqual(await B.auditSizes(p), []);
  await p.click('[data-next]'); await p.click('[data-next]'); assert.match(await title(p), /First Steps/); assert.deepEqual(p.problems, []);
});
test('level 6: watching again counts the points of the reward it was trained on, not of the new settings', async () => {
  const p = await B.open(url(6)); await p.click('#btnSubmit'); await idle(p); const a = await p.textContent('#stat1'); for (let i = 0; i < 4; i++) await p.click('[aria-label="More for pick up"]');
  await p.click('#btnReplay'); await idle(p); assert.equal(await p.textContent('#stat1'), a); assert.deepEqual(p.problems, []);
});

test('level 6: a robot that is paid for every move is not told that nothing gives it a reason to park', async () => {
  const p = await B.open(url(6)); await p.evaluate(() => { const c = (n, k) => { for (let i = 0; i < k; i++) document.querySelector(`[aria-label="${n}"]`).click(); }; c('More for pick up', 4); c('Less for put down', 5); c('More for each move', 1); c('More for park', 3); });
  await p.click('#btnSubmit'); await idle(p); assert.match(await p.textContent('#inspect'), /never parks.*going home would end the income/); assert.deepEqual(p.problems, []);
});

test('level 3: watching again keeps the battery, so the robot does not reach the far parcel after all', async () => {
  const p = await B.open(url(3)); await p.fill('#levers input', '0.95'); await p.click('#btnSubmit'); await idle(p); assert.match(await p.textContent('#inspect'), /Too patient/);
  await p.click('#btnReplay'); await idle(p); assert.match(await p.textContent('.toasts'), /battery is flat/); assert.equal(await p.evaluate(() => window.PAI_GAME.S.env.isEnd(window.PAI_GAME.S.at)), false); assert.deepEqual(p.problems, []);
});

test('level 5: arrow keys choose the rule, and a plan that leads nowhere is not given a length', async () => {
  const p = await B.open(url(5)); await p.focus('[data-v="q"]'); await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => document.activeElement.dataset.v + window.PAI_GAME.S.v.rule), 'sarsasarsa');
  for (let i = 0; i < 3; i++) { await p.click('#btnSubmit'); await idle(p); } assert.equal(await title(p), 'Not this time.'); assert.match(await p.textContent('.result__nums'), /no clear path/); assert.deepEqual(p.problems, []);
});

test('asking for the same hint again costs nothing, and the chart can be read on a phone', async () => {
  const p = await B.open(url(1), { size: [375, 812] }); for (const k of WAY) await p.keyboard.press(k); for (let i = 0; i < 4; i++) await p.click('#btnHint'); assert.equal(await p.evaluate(() => window.PAI_GAME.S.hints), 1);
  const px = await p.evaluate(() => { const n = document.querySelector('.ch-a'); return parseFloat(getComputedStyle(n).fontSize) * n.getScreenCTM().a; }); assert.ok(px >= 9, `${px} px`); assert.deepEqual(p.problems, []);
});
