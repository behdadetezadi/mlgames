/* The shared runtime: the calculator students type into, the seeded generator, progress and class codes. */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { load } = require('../lib/load.js');
const { PAI } = load('assets/js/core.js');

const near = (src, want) => { const r = PAI.expr.evaluate(src); assert.ok(r.ok, `${src}: ${r.error}`); assert.ok(Math.abs(r.value - want) < 1e-9, `${src} gave ${r.value}, expected ${want}`); };
const fails = src => assert.equal(PAI.expr.evaluate(src).ok, false, `${JSON.stringify(src)} should be refused`);

test('expressions: precedence and associativity', () => {
  near('1+2*3', 7); near('(1+2)*3', 9); near('10-4-3', 3); near('12/2/3', 2); near('2*3^2', 18); near('2^3^2', 512); near('2**3', 8);
});
test('expressions: a minus sign binds looser than a power', () => {
  near('-2^2', -4); near('(-2)^2', 4); near('2^-1', 0.5); near('-(-3)', 3); near('2*-3', -6); near('1--1', 2); near('+5', 5);
});
test('expressions: decimal comma, unless the comma separates arguments', () => {
  near('0,5*2', 1); near('1,25 + 0,75', 2); near('max(0, -0.3)', 0); near('max(1,2)', 2); near('pow(2,3)', 8); near('min(4, 0.5)', 0.5);
});
test('expressions: percent', () => { near('50%', 0.5); near('12.5 % * 8', 1); near('200*10%', 20); });
test('expressions: implicit multiplication', () => { near('2(3)', 6); near('(1)(2)', 2); near('(-0.4)(2)', -0.8); near('2pi', 2 * Math.PI); near('0.5(1+1)', 1); });
test('expressions: typographic signs and functions', () => {
  near('−0.4×2', -0.8); near('3·2÷4', 1.5); near('σ(0)', 0.5); near('1/(1+exp(-0.2))', 1 / (1 + Math.exp(-0.2))); near('tanh(0.5)', Math.tanh(0.5)); near('relu(-3)', 0); near('exp 2', Math.exp(2)); near('ln(e)', 1); near('1e-3', 0.001);
});
test('expressions: rubbish is refused, never thrown', () => {
  ['', '   ', 'abc', '2+', '(2', '2)', '1/0', 'sqrt(-1)', '2 $ 3', 'max(1)', 'foo(2)', '*3', 'constructor', 'toString(1)', '__proto__'].forEach(fails);
});

test('rng: the same seed gives the same stream, another seed another', () => {
  const take = s => { const r = PAI.rng(s); return Array.from({ length: 20 }, () => r()); };
  assert.deepEqual(take('week1'), take('week1')); assert.notDeepEqual(take('week1'), take('week2'));
  assert.ok(take('x').every(v => v >= 0 && v < 1));
});
test('rng: this seed must keep giving these numbers, or every shared class link changes', () => {
  const r = PAI.rng('week1');
  assert.deepEqual(Array.from({ length: 5 }, () => r.int(1000)), GOLD);
});
const GOLD = [115, 590, 298, 349, 59];
test('rng: shuffle keeps every item and leaves the input alone', () => {
  const a = Array.from({ length: 30 }, (_, i) => i), b = PAI.rng('s').shuffle(a);
  assert.deepEqual(a, Array.from({ length: 30 }, (_, i) => i)); assert.notDeepEqual([...b], a); assert.deepEqual([...b].sort((x, y) => x - y), a);
});

test('progress: merge keeps other games, best keeps the better value', () => {
  PAI.progress.merge('knn', { levels: { 1: { stars: 2 } } }); PAI.progress.merge('branch', { seenBrief: true }); PAI.progress.merge('knn', { seenBrief: true });
  assert.equal(PAI.progress.get('knn').levels[1].stars, 2); assert.equal(PAI.progress.get('knn').seenBrief, true); assert.equal(PAI.progress.get('branch').seenBrief, true);
  assert.equal(PAI.progress.best('confusion', 'bestAccuracy', 60, true), true); assert.equal(PAI.progress.best('confusion', 'bestAccuracy', 40, true), false);
  assert.equal(PAI.progress.get('confusion').bestAccuracy, 60);
});

test('class codes survive a round trip and refuse nonsense', () => {
  const o = { seed: 'week 1', cards: 17, bots: 3, level: 'medium' };
  assert.deepEqual({ ...PAI.classCode.parse(PAI.classCode.make(o)) }, o);
  assert.equal(PAI.classCode.parse('week1/500/3/hard').cards, 104);
  ['week1', 'week1/17/9/medium', 'week1/17/3/brutal', ''].forEach(s => assert.equal(PAI.classCode.parse(s), null));
});
test('numbers never print as minus zero', () => { assert.equal(PAI.fmt.n(-0.0001, 2), '0.00'); assert.equal(PAI.fmt.n(-0.5, 1), '-0.5'); assert.equal(PAI.fmt.signed(0.5, 1), '+0.5'); });
