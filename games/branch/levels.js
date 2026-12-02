/* Branch Out: levels. Each level builds a seeded train set and a hidden test set,
   so every student sees exactly the same points.
   goal.on says which accuracy decides the level: the training points you can see, or the hidden test points. */
(function (root) {
  'use strict';

  /* a tiny seeded generator, independent of the page so the levels also run in Node */
  function rngFor(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = (() => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; })();
    const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    next.normal = () => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return next;
  }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r2 = v => Math.round(v * 100) / 100;
  const pt = (x, y, c) => ({ x: r2(clamp(x, -2.9, 2.9)), y: r2(clamp(y, -2.9, 2.9)), c });
  const blob = (rng, n, mx, my, sx, sy, c) => Array.from({ length: n }, () => pt(mx + sx * rng.normal(), my + sy * rng.normal(), c));
  const shuffle = (rng, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const LEVELS = [
    {
      id: 1, name: 'One Cut', concept: 'splits and Gini impurity', star: 'a clean split',
      case: { title: 'Is it spam?', names: ['legit', 'spam'], plural: ['legitimate emails', 'spam emails'], noun: 'emails', simulated: true,
        axes: { x: { name: 'links in the email', short: 'links', lo: 0, hi: 12, dec: 0 }, y: { name: 'exclamation marks', short: 'marks', lo: 0, hi: 18, dec: 0 } },
        story: 'Your inbox receives two kinds of mail. Spam tends to carry more links. Can a single question about the number of links split the two?',
        real: 'Spam filters began as simple rules on message features, such as how many links or exclamation marks a message has, long before deep models. A one-question tree is the smallest such rule.' },
      blurb: 'Two groups, one line between them. Learn the mechanics.',
      lesson: ['A decision tree asks yes/no questions about one feature at a time. Each question draws a <b>line</b> across the plane.', '<b>Gini impurity</b> measures how mixed a region is: 0 means pure, 0.5 means a 50/50 mix. A good split makes the two sides purer.', 'Click on the plane to cut. The numbers below show what each cut does before you commit.'],
      goal: { on: 'train', acc: 0.97, maxLeaves: 2 }, par: 2, submits: 99,
      gen(rng) { return { train: shuffle(rng, [...blob(rng, 28, -1.4, 0.2, 0.55, 0.9, 0), ...blob(rng, 28, 1.4, -0.1, 0.55, 0.9, 1)]), test: [...blob(rng, 20, -1.4, 0.2, 0.55, 0.9, 0), ...blob(rng, 20, 1.4, -0.1, 0.55, 0.9, 1)] }; },
    },
    {
      id: 2, name: 'Three Zones', concept: 'choosing where to cut next', star: 'a second question',
      case: { title: 'Who will cancel?', names: ['stays', 'cancels'], plural: ['loyal customers', 'customers who cancel'], noun: 'customers', simulated: true,
        axes: { x: { name: 'months as a customer', short: 'months', lo: 0, hi: 36, dec: 0 }, y: { name: 'calls to support', short: 'calls', lo: 0, hi: 12, dec: 0 } },
        story: 'A phone company knows how long each customer has stayed and how often they called support. One question is not enough: new customers who call a lot behave differently from long-term ones.',
        real: 'Customer-churn tables are a textbook use of trees. A cut on tenure, then one on support calls, gives a rule a retention team can read and act on.' },
      blurb: 'One cut is not enough. Decide which region to split next.',
      lesson: ['After the first cut you have two regions. You can split <b>either</b> one further.', 'Each new cut works only inside the region you click in. That is how the tree grows downward.', 'Try the <b>best split</b> hint to see the cut with the largest <b>information gain</b>.'],
      goal: { on: 'train', acc: 0.96, maxLeaves: 3 }, par: 3, submits: 99,
      gen(rng) { const g = (n) => [...blob(rng, n, -1.6, 0, 0.5, 0.95, 0), ...blob(rng, n, 1.4, 1.4, 0.55, 0.55, 1), ...blob(rng, n, 1.4, -1.3, 0.55, 0.55, 0)]; return { train: shuffle(rng, g(18)), test: g(14) }; },
    },
    {
      id: 3, name: 'The XOR Trap', concept: 'greedy splitting has limits', star: 'a useless first cut',
      case: { title: 'Two light switches', names: ['off', 'on'], plural: ['lamps that are off', 'lamps that are on'], noun: 'lamps', simulated: true,
        axes: { x: { name: 'switch 1', short: 'sw 1', lo: 0, hi: 6, dec: 0, fmt: z => (z === -1 ? 'down' : z === 1 ? 'up' : ''), say: () => 'sw 1 down' }, y: { name: 'switch 2', short: 'sw 2', lo: 0, hi: 6, dec: 0, fmt: z => (z === -1 ? 'down' : z === 1 ? 'up' : ''), say: () => 'sw 2 down' } },
        story: 'A staircase light has a switch at the bottom and one at the top. The lamp is on when exactly one of the switches is up. Look at either switch alone and you learn nothing.',
        real: 'Two-way staircase lights are the textbook XOR. Any method that asks about one feature at a time sees no pattern in the first question, which is why trees need depth and why XOR is the classic hard case for greedy learners.' },
      blurb: 'Every first cut looks useless. Cut anyway.',
      lesson: ['Here the classes sit in opposite corners. Whatever single line you draw, <b>both sides stay 50/50</b>: the gain is zero.', 'A greedy algorithm that only looks one cut ahead would give up. But two cuts together solve it perfectly.', 'Make any sensible first cut, then split each half again.'],
      goal: { on: 'train', acc: 0.95, maxLeaves: 4 }, par: 4, submits: 99,
      gen(rng) { const g = (n) => [...blob(rng, n, -1.3, -1.3, 0.5, 0.5, 0), ...blob(rng, n, 1.3, 1.3, 0.5, 0.5, 0), ...blob(rng, n, -1.3, 1.3, 0.5, 0.5, 1), ...blob(rng, n, 1.3, -1.3, 0.5, 0.5, 1)]; return { train: shuffle(rng, g(15)), test: g(12) }; },
    },
    {
      id: 4, name: 'Noisy Field', concept: 'overfitting and pruning', star: 'a tree that memorised',
      case: { title: 'Will the loan be repaid?', names: ['repaid', 'defaults'], plural: ['loans repaid', 'loans in default'], noun: 'loans', simulated: true,
        axes: { x: { name: 'debt ratio (%)', short: 'debt', lo: 0, hi: 60, dec: 0 }, y: { name: 'income (thousand euros)', short: 'income', lo: 10, hi: 70, dec: 0 } },
        story: 'A bank studies past loans. Repayment mostly follows the debt ratio, but a few outcomes are plain bad luck. A tree that explains every single loan has learned the luck too.',
        real: 'Credit data is noisy: two borrowers with identical numbers can end up differently. A tree that memorises that luck looks perfect on old loans and fails on new ones, which is why real credit models are pruned and tested on loans they have not seen.' },
      blurb: 'The groups are easy to tell apart, but some labels are wrong. Perfect on the training points is a trap.',
      lesson: ['Some points sit on the wrong side on purpose: the labels are noisy.', 'A deep tree can carve a tiny box around every odd point and score 100% on training data. That is <b>overfitting</b>.', 'What counts here is accuracy on <b>hidden test points</b>. You can submit twice. Prune what does not generalise.'],
      goal: { on: 'test', acc: 0.78, maxLeaves: 4 }, par: 3, submits: 2,
      gen(rng) {
        const mk = (n) => [...blob(rng, n, -1.2, 0, 0.8, 1.1, 0), ...blob(rng, n, 1.2, 0, 0.8, 1.1, 1)].map(p => (rng() < 0.12 ? Object.assign(p, { c: 1 - p.c }) : p));
        return { train: shuffle(rng, mk(40)), test: mk(60) };
      },
    },
    {
      id: 5, name: 'The Diagonal', concept: 'axis-aligned cuts', star: 'a staircase',
      case: { title: 'Will the student pass?', names: ['fails', 'passes'], plural: ['students who fail', 'students who pass'], noun: 'students', simulated: true,
        axes: { x: { name: 'hours on screens a week', short: 'screens', lo: 0, hi: 12, dec: 0 }, y: { name: 'hours of study a week', short: 'study', lo: 0, hi: 12, dec: 0 } },
        story: 'Students pass when they study more than they spend on screens. The rule compares two numbers, but a tree can only ask about one number at a time.',
        real: 'When the real rule is a difference or a ratio, tree models need many steps to copy it. That is why analysts often add a new column, such as “study minus screens”, before fitting a tree: feature engineering.' },
      blurb: 'The true boundary is a diagonal. Every cut you make is straight up or across.',
      lesson: ['A tree can only cut <b>parallel to an axis</b>. A diagonal boundary has to be approximated with a staircase.', 'More steps get closer to the diagonal but cost more leaves.', 'Find the smallest staircase that is good enough.'],
      goal: { on: 'train', acc: 0.93, maxLeaves: 5 }, par: 5, submits: 99,
      gen(rng) { const mk = (n) => Array.from({ length: n }, () => { const x = (rng() * 2 - 1) * 2.7, y = (rng() * 2 - 1) * 2.7; return pt(x, y, y > x + 0.25 * rng.normal() ? 1 : 0); }); return { train: mk(90), test: mk(120) }; },
    },
    {
      id: 6, name: 'Two Moons', concept: 'generalisation vs a greedy bot', star: 'two crescents',
      case: { title: 'Two bird species', names: ['robin', 'finch'], plural: ['robin sightings', 'finch sightings'], noun: 'sightings', simulated: true,
        axes: { x: { name: 'east–west (km)', short: 'east', lo: 0, hi: 12, dec: 0 }, y: { name: 'north–south (km)', short: 'north', lo: 0, hi: 12, dec: 0 } },
        story: 'Two bird species keep to territories that curve around each other. Only straight cuts along the map grid are allowed.',
        real: 'Curved boundaries are everywhere in maps and sensor data. A tree copies them with a staircase of straight cuts; a model that can bend, such as k-nearest neighbours or a neural network, follows the curve in one move.' },
      blurb: 'Interlocking crescents. A greedy CART bot is on the same leaf budget. Can you do better on the test points?',
      lesson: ['The classes interlock, so no small tree is perfect.', 'The bot grows its tree greedily: always the single best cut next. You get to look further ahead.', 'Aim for the highest accuracy on the <b>hidden test points</b>. You have two submits.'],
      goal: { on: 'test', acc: 0.9, maxLeaves: 5 }, par: 4, submits: 2, bot: true,
      gen(rng) {
        const mk = (n) => { const out = []; for (let i = 0; i < n; i++) { const t = Math.PI * rng(); out.push(pt((Math.cos(t) - 0.5 + 0.27 * rng.normal()) * 2.1, (Math.sin(t) - 0.25 + 0.27 * rng.normal()) * 2.1, 0)); } for (let i = 0; i < n; i++) { const t = Math.PI * rng(); out.push(pt((1 - Math.cos(t) - 0.5 + 0.27 * rng.normal()) * 2.1, (0.5 - Math.sin(t) - 0.25 + 0.27 * rng.normal()) * 2.1, 1)); } return out; };
        return { train: shuffle(rng, mk(45)), test: mk(60) };
      },
    },
    {
      id: 7, name: 'Real Patients', concept: 'real data and a simple tree', star: 'a readable rule', real: true,
      case: { title: 'Real patients', names: ['benign', 'malignant'], plural: ['benign tumours', 'malignant tumours'], noun: 'patients', simulated: false,
        axes: { x: { name: 'cell radius', short: 'radius', lo: 5, hi: 29, dec: 1 }, y: { name: 'concave points', short: 'concave', lo: -0.02, hi: 0.22, dec: 3 } },
        story: 'This is real data: cells from breast biopsies, measured from images by researchers at the University of Wisconsin. You learn from 70 patients and are tested on 120 hidden ones. How few questions does a good rule need?',
        real: 'You grew a diagnostic rule from real patient data, and it stayed readable: a couple of questions about cell size and how dented the outline is. More cuts fit the training patients better and the hidden ones no better. That trade-off is why simple, testable rules are often preferred where a decision must be explained.' },
      blurb: 'Real measurements from real patients. Do not let the tree memorise them.',
      lesson: ['Each point is a patient: cell <b>radius</b> across, how <b>dented</b> the outline is (concave points), and whether the tumour was benign or malignant.', 'Reach <b>90%</b> on <b>hidden test patients</b> with at most <b>3 leaves</b>. You have two tests.', 'Try one cut first. Then see what a second cut buys, and what a seventh would.'],
      goal: { on: 'test', acc: 0.9, maxLeaves: 3 }, par: 3, submits: 2, bot: true,
      gen() {
        const R = realData();
        const ax = this.case.axes, z = (v, a) => Math.round((-3 + 6 * (v - a.lo) / (a.hi - a.lo)) * 1000) / 1000;
        const mk = a => a.map(q => ({ x: z(q[0], ax.x), y: z(q[1], ax.y), c: q[2] }));
        return { train: mk(R.tree.train), test: mk(R.tree.test) };
      },
    },
  ];

  /* the real measurements live in assets/js/real-data.js (window.PAI_REAL); Node loads the same file */
  function realData() {
    if (root.PAI_REAL) return root.PAI_REAL;
    const fs = require('fs'), path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../../assets/js/real-data.js'), 'utf8');
    return new Function('window', src + '; return window.PAI_REAL;')({});
  }

  function dataFor(level) { const r = rngFor('branch-out:' + level.id); return level.gen(r); }
  /* new cases to drop down the tree: the same generator with another seed (the real level reuses its hidden patients) */
  function visitorsFor(level) { return level.real ? dataFor(level).test.slice() : level.gen(rngFor('visitors:' + level.id)).test; }

  const API = { LEVELS, dataFor, visitorsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BR = API;
})(typeof window !== 'undefined' ? window : globalThis);
