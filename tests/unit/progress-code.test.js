const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../../assets/js/progress-code.js');
const date = new Date(2026, 0, 5, 12);
const progress = { knn: { levels: { 1: { stars: 3 }, 2: { stars: 1 }, 7: { stars: 2 } } }, confusion: { played: 4, bestAccuracy: 88 }, branch: { seenBrief: true } };

test('a code round-trips, with any name', () => {
  for (const name of ['Sam', 'Zoë van den Berg', '李雷', 'a:b,c.d|e', '5512345']) {
    const d = C.decode(C.encode({ name, date, progress }));
    assert.deepEqual(d, { ok: true, name, date: '2026-01-05', games: { knn: { stars: [3, 1, 0, 0, 0, 0, 2] }, confusion: { played: 4, best: 88 } } });
  }
});
test('nothing played still gives a valid code', () => assert.deepEqual(C.decode(C.encode({ name: 'x', date, progress: {} })).games, {}));
test('a name cannot smuggle in a field', () => { const d = C.decode(C.encode({ name: 'Eve\n05:3333333', date, progress: {} })); assert.equal(d.name, 'Eve 05:3333333'); assert.deepEqual(d.games, {}); });
test('damage is caught: one changed character, or a cut end', () => {
  const c = C.encode({ name: 'Sam', date, progress });
  for (let i = 5; i < c.length; i++) { const ch = c[i] === 'a' ? 'b' : 'a'; if (c[i] === '.') continue; assert.equal(C.decode(c.slice(0, i) + ch + c.slice(i + 1)).ok, false, `position ${i}`); }
  for (let k = 1; k < 12; k++) assert.equal(C.decode(c.slice(0, -k)).ok, false);
});
test('a pasted list is read, with text around the codes and line breaks inside them', () => {
  const a = C.encode({ name: 'Ann', date, progress }), b = C.encode({ name: 'Bo', date, progress: {} });
  const r = C.decodeAll(`Ann: ${a}\nhello\n${b.slice(0, 14)}\n${b.slice(14)}\nPAI1.broken`);
  assert.deepEqual(r.map(x => x.ok ? x.name : 'bad'), ['Ann', 'Bo', 'bad']);
});
