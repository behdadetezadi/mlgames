const { test, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs');
const { launch } = require('../lib/browser.js'), { GAMES } = require('../../assets/js/catalog.js'), CODE = require('../../assets/js/progress-code.js');
let B; before(async () => { B = await launch(); }); after(() => B.close());
const solved = { knn: { levels: { 1: { stars: 3 }, 2: { stars: 1 } } }, branch: { levels: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => [i, { stars: 3 }])) }, confusion: { played: 2, bestAccuracy: 90 } };

test('home: lists every game, every link works, progress is counted against the real number of levels', async () => {
  const p = await B.open('index.html', { storage: { 'pai.progress': solved } });
  assert.equal(await p.locator('#index .row').count(), GAMES.length);
  for (const href of await p.locator('#index .row').evaluateAll(a => a.map(x => x.href))) assert.equal((await p.request.get(href)).status(), 200, href);
  assert.equal(await p.textContent('[data-progress="branch"]'), '7 of 7 solved'); assert.equal(await p.textContent('[data-progress="confusion"]'), '2 played · best 90%');
  assert.match(await p.textContent('#heroFoot'), /solved 9 of 62 levels/); assert.deepEqual(p.problems, []);
});
test('home: every scene draws something, at both sizes', async () => {
  const p = await B.open('index.html');
  for (const [width, height] of [[1366, 768], [375, 812]]) {
    await p.setViewportSize({ width, height });
    for (const g of GAMES) {
      await p.focus(`.row[data-game="${g.key}"]`); await p.waitForTimeout(60);
      assert.equal(await p.textContent('#tbTitle'), g.title);
      const colours = await p.evaluate(() => { const c = document.getElementById('scene'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4 * 7) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; });
      assert.ok(colours > 40, `${g.key} at ${width}: ${colours} colours`);
    }
  }
  assert.deepEqual(p.problems, []);
});
test('home: a laptop shows all ten games without scrolling', async () => {
  const p = await B.open('index.html'); const b = await p.locator('#index .row').last().boundingBox(); assert.ok(b.y + b.height <= 768, `last row ends at ${b.y + b.height}`);
});
test('home and instructor page: layout audit', async () => { for (const u of ['index.html', 'teach.html']) { const p = await B.open(u); assert.deepEqual(await B.auditSizes(p), [], u); assert.deepEqual(p.problems, []); } });
test('home: makes a progress code, and reset clears the progress', async () => {
  const p = await B.open('index.html', { storage: { 'pai.progress': solved } });
  await p.click('#makeCode'); await p.fill('#pcName', 'Zoë'); const d = CODE.decode(await p.textContent('#pcOut'));
  assert.equal(d.name, 'Zoë'); assert.deepEqual(d.games.knn.stars, [3, 1, 0, 0, 0, 0, 0]);
  await p.keyboard.press('Escape'); await p.click('#resetProg'); await p.click('.modal .btn--hot'); assert.equal(await p.textContent('[data-progress="knn"]'), 'new');
});
test('teach: reads a class, merges a second code, reports a damaged one, and the CSV is safe to open', async () => {
  const p = await B.open('teach.html'), date = new Date(), enc = (name, progress) => CODE.encode({ name, date, progress });
  await p.fill('#codeIn', [enc('Ann', solved), enc('ann ', { knn: { levels: { 3: { stars: 2 } } } }), enc('=HYPERLINK("x")', {}), enc('<img src=x onerror=alert(1)>', {}), enc('Bo', solved).slice(0, -2)].join('\n'));
  assert.match(await p.textContent('#codeMsg'), /3 students, from 4 codes\. 1 code could not be read \(number 5/);
  assert.equal(await p.locator('#codeTable img').count(), 0);
  const ann = await p.locator('#codeTable tbody tr', { hasText: 'Ann' }).textContent(); assert.ok(ann.includes('3/7') && ann.includes('7/7'), ann);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#codeCsv')]), csv = fs.readFileSync(await dl.path(), 'utf8');
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), csv); assert.equal(csv.trim().split('\r\n').length, 4); assert.deepEqual(p.problems, []);
});
test('teach: one name typed in two ways is one student, and a long list of bad codes stays readable', async () => {
  const p = await B.open('teach.html'), enc = name => CODE.encode({ name, date: new Date(), progress: solved });
  await p.fill('#codeIn', [enc('Zo\u00eb  Bos'), enc('Zoe\u0308 bos')].join('\n')); assert.match(await p.textContent('#codeMsg'), /^1 student, from 2 codes\./);
  await p.fill('#codeIn', 'PAI1.'.repeat(500)); assert.ok((await p.textContent('#codeMsg')).length < 200); assert.deepEqual(p.problems, []);
});
test('teach: every worksheet prints, with answers only when asked for; level links open that level', async () => {
  const p = await B.open('teach.html'); await p.evaluate(() => { window.printed = 0; window.print = () => window.printed++; });
  for (const g of GAMES) {
    await p.click(`#${g.key} > summary`); await p.click(`[data-print="${g.key}"]:not([data-key])`); assert.equal(await p.locator('#print .print__page').count(), 1); assert.equal(await p.locator('#print .print__a').count(), 0);
    await p.click(`[data-print="${g.key}"][data-key]`); assert.equal(await p.locator('#print .print__page').count(), 2); assert.equal(await p.locator('#print .print__a').count(), 3);
  }
  assert.equal(await p.evaluate(() => window.printed), 2 * GAMES.length);
  await p.evaluate(() => { PAI.ui.copy = t => { window.copied = t; }; }); await p.selectOption('[data-lv="knn"]', '5'); await p.click('[data-link="knn"]');
  await p.goto(await p.evaluate(() => window.copied)); assert.equal(await p.textContent('#levelLabel'), 'Level 5');
});
test('teach: paths work from the keyboard', async () => {
  const p = await B.open('teach.html'); await p.focus('#pt0'); await p.keyboard.press('ArrowRight'); assert.equal(await p.getAttribute('#pt1', 'aria-selected'), 'true'); assert.match(await p.textContent('#path'), /mixed group/);
  await p.keyboard.press('End'); assert.equal(await p.evaluate(() => document.activeElement.id), 'pt3');
});
test('every level of the new games states its goal on the page', async () => {
  const p = await B.open('index.html');
  for (const key of ['descent', 'flock', 'window', 'attend', 'reward', 'line']) for (let l = 1; l <= 7; l++) {
    await p.goto(`${B.base}games/${key}/index.html?unlock=all&level=${l}`); assert.ok((await p.textContent('#goalText')).trim().length > 20, `${key} ${l}`);
  }
});
