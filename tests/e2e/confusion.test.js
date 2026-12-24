/* Call It in a real browser. */
const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const { launch } = require('../lib/browser.js'), { sweep } = require('../lib/sweep.js');
const URL = 'games/confusion/index.html', storage = { 'pai.progress': { confusion: { seenRules: true } } };
/* By design, not faults: the setup page is one that scrolls, and its Deal button floats over the end of the form (sticky, with a dark
   surround) so it can always be reached. On a phone on its side the form starts below the introduction. */
const setupFaults = l => l.filter(i => !/x button#btnDeal\.btn/.test(i) && !/^812x375: main action off screen: button#btnDeal/.test(i));
/* By design too: on small screens the verdict is a sheet that slides over the card and the hand. So the sheet and what lies under it
   are audited one after the other, never against each other. */
async function sweepVerdict(p) {
  const out = [];
  for (const css of ['.judge { visibility: hidden }', '#table > :not(.judge), .stage, .deck { visibility: hidden } .judge { visibility: visible }']) {
    const tag = await p.addStyleTag({ content: css }); out.push(...await sweep(B, p)); await tag.evaluate(n => n.remove());
  }
  return out;
}
let B; before(async () => { B = await launch(); }); after(() => B.close());
const open = q => B.open(URL + q, { storage });
const phase = (p, f) => p.waitForFunction(f, null, { timeout: 15000 });
const saved = p => p.evaluate(() => PAI.progress.get('confusion'));

/* plays every card with the number keys; after the last one the results button is on the table */
async function playAll(p) {
  const n = await p.evaluate(() => CallIt.G.deck.length);
  for (let i = 0; i < n; i++) {
    await p.waitForFunction(i => CallIt.G.phase === 'live' && CallIt.G.i === i, i, { timeout: 15000 });
    await p.keyboard.press(await p.evaluate(() => String(['TP', 'FP', 'TN', 'FN'].indexOf(CallIt.G.round.card.label) + 1)));
    if (i < n - 1) { await phase(p, () => CallIt.G.phase === 'wait-flip'); await p.keyboard.press('Space'); }
  }
  await p.waitForSelector('.judge__next');
}

test('the setup screen fits every window size', async () => {
  const p = await open('?cards=17&bots=4');
  assert.deepEqual(setupFaults(await sweep(B, p)), []); assert.deepEqual(p.problems, []); await p.close();
});
test('a whole game from the keyboard: Space goes on to the results, which count one game', async () => {
  const p = await open('?cards=8&bots=1&level=easy&seed=t1'); await p.click('#btnDeal');
  await phase(p, () => CallIt.G.phase === 'live'); assert.deepEqual(await sweep(B, p), [], 'a live card');
  await playAll(p); assert.deepEqual(await sweepVerdict(p), [], 'the verdict');
  for (const [width, height] of [[768, 1024], [375, 812], [812, 375]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(150);
    const r = await p.evaluate(() => { const j = document.querySelector('.judge'), b = j.querySelector('.judge__next').getBoundingClientRect(), q = j.getBoundingClientRect(); j.scrollTop = 0; return { top: j.querySelector('.judge__card').getBoundingClientRect().top - q.top, next: b.bottom <= q.bottom + 1 && b.top >= q.top }; });
    assert.ok(r.top >= -1, `${width}x${height}: the top of the verdict is cut off by ${-r.top}px and cannot be scrolled to`); assert.ok(r.next, `${width}x${height}: the next button is in view`);
  }
  await p.keyboard.press('Space');                                  // the button says "See the results [Space]"
  await p.waitForSelector('#end:not([hidden])', { timeout: 3000 });
  assert.match(await p.textContent('#end h2'), /^(You took \d of 8|A tie|Rhea)/); assert.match(await p.textContent('#end .stats'), /\d of \d right/);
  assert.deepEqual(await sweep(B, p), [], 'the results');
  assert.equal((await saved(p)).played, 1); await p.reload(); assert.equal((await saved(p)).played, 1); assert.deepEqual(p.problems, []); await p.close();
});
test('a double click on the results button does not count the game twice', async () => {
  const p = await open('?cards=8&bots=1&level=easy&seed=t2'); await p.click('#btnDeal'); await playAll(p);
  await p.dblclick('.judge__next'); await p.waitForSelector('#end:not([hidden])'); await p.waitForTimeout(500);
  assert.equal((await saved(p)).played, 1); await p.click('#eCase'); await p.waitForSelector('.finale'); assert.deepEqual(await sweep(B, p), []); await p.close();
});
test('the same seed deals the same cards; decks are balanced and never repeat a theme back to back', async () => {
  const p = await open('?cards=17&seed=week3');
  const deal = (seed, cards) => p.evaluate(([seed, cards]) => { Object.assign(CallIt.cfg, { seed, cards }); CallIt.startGame(); return CallIt.G.deck.map(c => ({ id: c.id, theme: c.theme, label: c.label })); }, [seed, cards]);
  assert.deepEqual(await deal('week3', 17), await deal('week3', 17)); assert.notDeepEqual(await deal('week3', 17), await deal('week4', 17));
  for (const n of [8, 17, 26, 52, 104]) for (let s = 0; s < 12; s++) {
    const d = await deal('s' + s, n), c = {}; d.forEach(x => (c[x.label] = (c[x.label] || 0) + 1));
    assert.equal(d.length, n); assert.equal(new Set(d.map(x => x.id)).size, n); assert.ok(Math.max(...Object.values(c)) - Math.min(...Object.values(c)) <= 1, JSON.stringify(c));
    const rep = d.findIndex((x, i) => i && x.theme === d[i - 1].theme); assert.equal(rep, -1, `seed s${s}, ${n} cards: ${d[rep] && d[rep].theme} twice in a row at ${rep}`);
  }
  await p.close();
});
test('opponents make the same calls for the same seed', async () => {
  const plans = async () => { const p = await open('?cards=8&bots=4&seed=same'); await p.click('#btnDeal'); await phase(p, () => CallIt.G.phase === 'live'); const r = await p.evaluate(() => CallIt.G.round.plans.map(x => [x.bot.id, x.label, Math.round(x.t)])); await p.close(); return r; };
  const a = await plans(); assert.equal(a.length, 4); assert.deepEqual(a, await plans());
});
test('the rules open on the first visit only, and a class link sets everything', async () => {
  const p = await B.open(URL + '?cards=26&bots=2&level=hard&seed=abc', { fresh: true }); await p.waitForSelector('.modal'); assert.deepEqual(setupFaults(await sweep(B, p)), []);
  await p.keyboard.press('Escape'); assert.deepEqual(await p.evaluate(() => ({ ...CallIt.cfg })), { cards: 26, bots: 2, level: 'hard', seed: 'abc' });
  await p.fill('#seed', 'week1/40/4/easy'); assert.deepEqual(await p.evaluate(() => ({ ...CallIt.cfg })), { cards: 40, bots: 4, level: 'easy', seed: 'week1' });
  await p.reload(); await p.waitForTimeout(600); assert.equal(await p.locator('.modal').count(), 0); assert.deepEqual(p.problems, []); await p.close();
});
