/* Call It: the deck. */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { load, ROOT } = require('../lib/load.js');
const D = load('games/confusion/deck.js').ML_DECK;

test('104 cards, 26 themes of four, 26 of each outcome', () => {
  assert.equal(D.length, 104); assert.equal(new Set(D.map(c => c.id)).size, 104);
  const by = k => D.reduce((m, c) => ((m[c[k]] = (m[c[k]] || 0) + 1), m), {});
  assert.deepEqual(by('label'), { TP: 26, TN: 26, FP: 26, FN: 26 });
  const themes = by('theme'); assert.equal(Object.keys(themes).length, 26); assert.ok(Object.values(themes).every(n => n === 4));
  for (const t of Object.keys(themes)) assert.equal(D.filter(c => c.theme === t).map(c => c.label).sort().join(), 'FN,FP,TN,TP', t);
});
test('every label follows from the prediction and the truth', () => {
  for (const c of D) assert.equal(c.label, (c.pred === c.actual ? 'T' : 'F') + (c.pred === 'pos' ? 'P' : 'N'), `card ${c.id}`);
});
test('every card has a picture, a caption and a colour', () => {
  for (const c of D) { assert.ok(fs.existsSync(path.join(ROOT, c.img)), c.img); assert.ok(c.caption.length > 3); assert.match(c.color, /^#[0-9a-f]{6}$/i); assert.ok(c.w > 0 && c.h > 0); }
});
