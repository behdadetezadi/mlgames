/* Slide the Window in a real browser: every level, by script and by hand, with mouse and keyboard only. */
const test = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js');
const URL7 = l => `games/window/index.html?unlock=all&level=${l}`, title = p => p.locator('.modal h2').innerText(), stars = p => p.locator('.modal .stars .on').count();
let B; test.before(async () => { B = await launch(); }); test.after(() => B.close());
const clean = p => assert.deepEqual(p.problems, []);

test('every level: loads clean, fits every size, and can be solved', async () => {
  await Promise.all([[1, 4, 7], [2, 5], [3, 6]].map(async ls => { for (const l of ls) {
    const p = await B.open(URL7(l)); assert.match(await p.locator('#levelLabel').innerText(), new RegExp(`${l}$`)); assert.deepEqual(await B.auditSizes(p), [], `level ${l}`);
    /* the view redraws itself after a resize, so give it a moment; an overflow that lasts still fails, and says where */
    const wide = () => p.evaluate(() => ['.side', '.side__scroll', '.toolbar', '#board'].filter(s => { const n = document.querySelector(s); return n.scrollWidth > n.clientWidth + 1; }).join(' '));
    for (const [width, height] of [[812, 375], [375, 812]]) { await p.setViewportSize({ width, height }); let w = await wide(); for (let i = 0; w && i < 10; i++) { await p.waitForTimeout(200); w = await wide(); } assert.equal(w, '', `level ${l}: wider than its box at ${width}`); }
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.evaluate(() => PAI_GAME.solve()); await p.waitForSelector('.modal .stars'); assert.equal(await stars(p), 3, `level ${l}`); assert.deepEqual(await B.audit(p), [], `level ${l} result`);
    assert.equal(await p.evaluate(i => JSON.parse(localStorage['pai.progress']).window.levels[i].stars, l), 3); clean(p); await p.context().close();
  } }));
});
test('level 1 by typing: a wrong sign is explained, sums and expressions count, and level 2 opens', async () => {
  const p = await B.open('games/window/index.html'); assert.match(await p.locator('#levelLabel').innerText(), /1$/);
  const type = async v => { await p.fill('#ans', v); await p.click('#ansF button'); };
  await type('-13'); assert.match(await p.innerText('#inspect'), /wrong sign/); await type('5+5+5-1-1'); assert.match(await p.innerText('#stat1'), /1 \/ 4/);
  await p.fill('#ans', '−2'); await p.press('#ans', 'Enter'); await type('12'); await type('1'); await p.waitForSelector('.modal .stars'); assert.equal(await stars(p), 2, 'one slip costs a star');
  await p.click('.modal .btn--go'); await p.waitForFunction(() => document.querySelector('#levelLabel').textContent === 'Level 2'); clean(p);
});
test('level 2 with the mouse: paint by dragging, undo, check', async () => {
  const p = await B.open(URL7(2)), at = async i => { const b = await p.locator('.kern__c').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const col = async (v, a, b) => { await p.click(`.brush [data-v="${v}"]`); await p.mouse.move(...await at(a)); await p.mouse.down(); await p.mouse.move(...await at((a + b) / 2), { steps: 4 }); await p.mouse.move(...await at(b), { steps: 4 }); await p.mouse.up(); };
  await p.click('#btnSubmit'); assert.match(await p.innerText('#inspect'), /add up to 1/); await col(-1, 0, 6); await col(1, 2, 8); await p.click('#btnUndo'); assert.equal(await p.locator('.kern__c').nth(2).innerText(), '0'); await col(1, 2, 8);
  await p.click('.brush [data-v="0"]'); await p.mouse.click(...await at(4)); await p.click('#btnSubmit'); await p.waitForSelector('.modal .stars'); assert.equal(await stars(p), 3); clean(p);
});
test('level 4 can be lost: wasted slides end the level', async () => {
  const p = await B.open(URL7(4)); for (let i = 0; i < 3; i++) { await p.click('#btnSubmit'); await p.waitForTimeout(80); } await p.waitForSelector('.modal'); assert.match(await title(p), /Not this time/); assert.equal(await p.evaluate(() => (JSON.parse(localStorage['pai.progress']).window.levels || {})[4]), undefined); await p.click('.modal .btn:has-text("Try again")'); assert.match(await p.innerText('#stat2'), /6/); clean(p);
});
test('level 5: drag the sign, fail the test twice, lose', async () => {
  const p = await B.open(URL7(5)), b = await p.locator('[data-hit="sign"]').boundingBox(), c = b.width / 12; await p.mouse.move(b.x + 6 * c, b.y + 6 * c); await p.mouse.down(); await p.mouse.move(b.x + 8 * c, b.y + 8 * c, { steps: 6 }); await p.mouse.up();
  assert.deepEqual(await p.evaluate(() => PAI_GAME.S.off), [2, 2]); await p.click('#btnSubmit'); assert.match(await p.innerText('#inspect'), /36 of 100/); await p.click('#btnSubmit'); await p.waitForSelector('.modal'); assert.match(await title(p), /Not this time/); clean(p);
});
test('keyboard only: levels 2 and 6, and stepping through real digits', async () => {
  await Promise.all([async () => {
    const p = await B.open(URL7(2)); for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => document.activeElement.classList.contains('kern__c'))) break; }
    for (const k of ['-', '1', 'ArrowDown', '-', '1', 'ArrowDown', '-', '1', 'ArrowRight', 'ArrowRight', '1', 'ArrowUp', '1', 'ArrowUp', '1', 'ArrowDown', 'ArrowLeft', '0']) await p.keyboard.press(k);
    await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Enter'); await p.waitForSelector('.modal .stars'); assert.equal(await stars(p), 3); clean(p);
  }, async () => {
    const p = await B.open(URL7(6)), add = async n => { await p.locator('#tools .seg button').nth(n).focus(); await p.keyboard.press('Enter'); }; await add(0); await add(0); await add(0); await p.focus('#btnSubmit'); await p.keyboard.press('Enter'); await p.waitForFunction(() => PAI_GAME.S.round === 1);
    await add(3); await add(3); await add(0); await add(0); await p.focus('#btnSubmit'); await p.keyboard.press('Enter'); await p.waitForSelector('.modal .stars'); assert.equal(await stars(p), 3); clean(p);
  }, async () => {
    const p = await B.open(URL7(7)); await p.focus('#view'); await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => PAI_GAME.S.sel), 1); assert.match(await p.locator('#view').textContent(), /a real 8/); await p.click('#btnSubmit'); assert.match(await p.innerText('#inspect'), /hidden writers/); clean(p);
  }].map(f => f()));
});
test('first visit: briefing with a working slider, then the case, on a phone, with motion on', async () => {
  const p = await B.open('games/window/index.html', { fresh: true, motion: true, size: [375, 812], touch: true }); await p.waitForSelector('.brief'); await p.fill('#wdPos', '3'); assert.match(await p.innerText('.demo__msg'), /−21/);
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(700); assert.deepEqual(await B.audit(p), [], `briefing page ${i + 1}`); await p.click('[data-next]'); } await p.waitForSelector('.modal .casebox'); await p.click('.modal .btn--go'); await p.evaluate(() => PAI_GAME.solve()); await p.waitForSelector('.modal .stars', { timeout: 12000 }); clean(p);
});
test('result texts agree with the rules: 110 of 120 reads 91%, one round is singular, and a filter that does not add up to 0 is not praised for it', async () => {
  const p = await B.open(URL7(7)); await p.evaluate(() => { const S = PAI_GAME.S; S.kers = [[[2, -1, 2], [-2, 1, 2], [2, 2, 0]], [[0, 0, 2], [0, -1, 0], [-2, -1, -1]]]; S.model = WI_LV.digitModel(S.kers); }); assert.equal(await p.evaluate(() => Math.round(PAI_GAME.S.model.test().acc * 120)), 110);
  await p.click('#btnSubmit'); assert.match(await p.innerText('#inspect'), /91% on hidden writers/); clean(p);
  const q = await B.open(URL7(4)); await q.evaluate(async () => { for (let i = 0; i < 3; i++) { PAI_GAME.S.v = { ...WI_LEVELS[3].rounds[i].sol }; document.querySelector('#btnSubmit').click(); while (PAI_GAME.S.round === i) await new Promise(r => setTimeout(r, 20)); } });
  for (let i = 0; i < 3; i++) { await q.click('#btnSubmit'); await q.waitForTimeout(80); } await q.waitForSelector('.modal'); assert.match(await q.innerText('.modal'), /0 slides left and 1 round to go/); clean(q);
  const r = await B.open(URL7(2)); await r.evaluate(() => { PAI_GAME.S.kers = [[[-2, -1, 2], [-2, 1, 1], [-1, -1, 2]]]; document.querySelector('#btnSubmit').click(); }); await r.waitForSelector('.modal .stars'); assert.match(await r.innerText('.modal .learn'), /add up to −1, just close enough to 0/); clean(r);
});
test('the panel is not read aloud at every stop of the sliding window', async () => {
  const p = await B.open(URL7(2), { motion: true }), live = () => p.getAttribute('#inspect', 'aria-live'); assert.equal(await live(), 'polite'); assert.equal(await p.getAttribute('.prods', 'aria-live'), 'off');
  await p.click('#btnPlay'); assert.equal(await live(), 'off'); await p.click('#btnPlay'); assert.equal(await live(), 'polite'); await p.click('#btnPlay'); await p.waitForFunction(() => !PAI_GAME.S.playing); assert.equal(await live(), 'polite'); clean(p);
});
