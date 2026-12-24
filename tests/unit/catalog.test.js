const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { load, ROOT } = require('../lib/load.js');
const { GAMES } = require('../../assets/js/catalog.js');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('sheet numbers run in order and match each page', () => GAMES.forEach((g, i) => {
  assert.equal(g.n, String(i + 1).padStart(2, '0'));
  const html = read(`games/${g.key}/index.html`);
  assert.ok(html.includes(`SHEET ${g.n} / ${GAMES.length}`), g.key); assert.ok(html.includes(`<h1>${g.title}</h1>`), g.key);
}));
test('every game has its icon and every script and style it asks for exists', () => GAMES.forEach(g => {
  assert.ok(fs.existsSync(path.join(ROOT, `assets/brand/svg/game-${g.slug}.svg`)), g.slug);
  for (const m of read(`games/${g.key}/index.html`).matchAll(/(?:src|href)="([^"#?]+\.(?:js|css|svg|png|webp))"/g)) assert.ok(fs.existsSync(path.join(ROOT, 'games', g.key, m[1])), `${g.key}: ${m[1]}`);
}));
test('level counts agree with the levels files, and every new game has a complete set of texts', () => {
  const G = { descent: 'DE', flock: 'FL', window: 'WI', attend: 'AT', reward: 'RW', line: 'LN' };
  for (const [key, ns] of Object.entries(G)) {
    const scripts = [...read(`games/${key}/index.html`).matchAll(/<script src="([^"]+)"/g)].map(m => path.join('games', key, m[1])).filter(f => !/icons|katex|game\.js$/.test(f));
    const w = load(...scripts), L = w[ns + '_LEVELS'], levels = Array.isArray(L) ? L : L.LEVELS;
    assert.equal(levels.length, GAMES.find(g => g.key === key).levels, key);
    levels.forEach((lv, i) => {
      assert.equal(lv.id, i + 1); for (const f of ['name', 'concept']) assert.ok(lv[f], `${key} ${lv.id} ${f}`);
      assert.equal(typeof lv.goalHtml, 'string', `${key} ${lv.id} goalHtml`);     // '' where the goal changes per round; the browser test below reads it on the page
      assert.ok(lv.lesson.length >= 2); for (const f of ['title', 'story', 'real']) assert.ok(lv.case[f], `${key} ${lv.id} case.${f}`);
    });
    const c = w.PAI.cases[key]; assert.ok(c && c.title && c.lead && c.scale.rows.length && c.real.body && c.bridge, `${key} finale`);
    assert.ok(w[ns + '_BRIEF'].pages.length >= 4, `${key} briefing`);
  }
});
