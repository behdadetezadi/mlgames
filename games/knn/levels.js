/* Ask Around: levels. Every level builds a seeded training set (and a hidden test set), so every student sees exactly the same points.
   mode   'calls': you vote by hand; 'tune': you set k and friends; 'keep': you choose which points to remember
   goal.on  says what decides the level: your calls, leave-one-out accuracy on the training points, or the hidden test points
   levers   which controls the level offers (the rest stay out of the way) */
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
  const shuffle = (rng, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pt = (x, y, c) => ({ x: r2(clamp(x, -2.9, 2.9)), y: r2(clamp(y, -2.9, 2.9)), c });
  const blob = (rng, n, mx, my, sx, sy, c) => Array.from({ length: n }, () => pt(mx + sx * rng.normal(), my + sy * rng.normal(), c));
  const flip = (rng, pts, p) => pts.map(q => (rng() < p ? Object.assign(q, { c: 1 - q.c }) : q));

  const SQUARE = { x0: -3, x1: 3, y0: -3, y1: 3 };
  const SQ_TICKS = { x: [-3, -2, -1, 0, 1, 2, 3], y: [-3, -2, -1, 0, 1, 2, 3] };
  const plain = v => String(v);

  /* the three nearest training points of q, as a vote [A, B] (used to place the mystery points of level 1) */
  function vote3(train, q) {
    const d = train.map(p => ({ c: p.c, d: (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) })).sort((a, b) => a.d - b.d).slice(0, 3);
    return [d.filter(e => !e.c).length, d.filter(e => e.c).length];
  }
  function mysteryPoints(rng, train, wants) {
    const out = [];
    for (const want of wants) {
      for (let tries = 0; tries < 4000; tries++) {
        const q = { x: r2((rng() * 2 - 1) * 2.4), y: r2((rng() * 2 - 1) * 1.9), c: -1 };
        const v = vote3(train, q);
        if (v[0] !== want[0] || v[1] !== want[1]) continue;
        if (train.some(p => Math.hypot(p.x - q.x, p.y - q.y) < 0.28)) continue;
        if (out.some(o => Math.hypot(o.x - q.x, o.y - q.y) < 0.9)) continue;
        out.push(q); break;
      }
    }
    return out;
  }

  /* give every point a stable id: training 1.., hidden test 1001.., mystery 2001.. */
  function ids(d) {
    d.train.forEach((p, i) => (p.id = i + 1));
    d.test.forEach((p, i) => (p.id = 1001 + i));
    (d.mystery || []).forEach((p, i) => (p.id = 2001 + i));
    return d;
  }

  const LEVELS = [
    {
      id: 1, name: 'Nearest Wins', concept: 'distance and voting', mode: 'calls',
      case: { title: 'Which playlist?', names: ['chill', 'workout'], plural: ['chill songs', 'workout songs'], noun: 'songs', simulated: true,
        story: 'A music app has sorted songs into two playlists. A new batch has arrived with no playlist yet. Which playlist does each one belong in? Ask the songs that are most like it.',
        real: 'Recommendations in streaming and shopping apps often start from this same move: find the items closest to what you already like, and let them vote.' },
      blurb: 'A new point has no label. Ask the points around it.',
      lesson: ['k-nearest neighbours has no training step. To label a new point it finds the <b>k closest</b> labelled points and lets them <b>vote</b>.', 'Here k is 3. Click a <b>?</b> to see its three nearest neighbours and how far away each one is.', 'Count the votes and call the class. There are six points to call.'],
      view: SQUARE, ticks: SQ_TICKS, fmt: { x: plain, y: plain }, labels: { x: 'x₁ · tempo', y: 'x₂ · energy' },
      levers: { k: { min: 3, max: 3, fixed: true } }, start: { k: 3, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'calls', total: 6 }, submits: 0,
      gen(rng) {
        const train = shuffle(rng, [...blob(rng, 20, -1.4, 0.2, 0.6, 0.9, 0), ...blob(rng, 20, 1.4, -0.1, 0.6, 0.9, 1)]);
        const test = [...blob(rng, 15, -1.4, 0.2, 0.6, 0.9, 0), ...blob(rng, 15, 1.4, -0.1, 0.6, 0.9, 1)];
        const mystery = shuffle(rng, mysteryPoints(rng, train, [[3, 0], [0, 3], [2, 1], [1, 2], [2, 1], [1, 2]]));
        return ids({ train, test, mystery });
      },
    },
    {
      id: 2, name: 'How Many Neighbours?', concept: 'choosing k, overfitting', mode: 'tune',
      case: { title: 'Does the plug fit?', names: ['fits', 'does not fit'], plural: ['fitting listings', 'non-fitting listings'], noun: 'listings', simulated: true,
        story: 'An online shop lists plugs and sockets, and sellers tick “fits” or “does not fit”. A plug fits when its size matches the socket, small with small, large with large. About one seller in eight ticks the wrong box.',
        real: 'Human labels are never perfect. A 2021 study of ten popular benchmark datasets found about 3.4% of the test labels wrong on average. A model that believes every label (k = 1) learns the mistakes too.' },
      blurb: 'The same corners that stumped the tree, with a few wrong labels. One neighbour believes every one of them.',
      lesson: ['With <b>k = 1</b> the nearest point decides alone, so a single mislabelled point carves out a little island around itself.', 'A bigger k lets more neighbours vote and smooths those islands away. Too big, and the vote reaches across to the wrong corner.', 'Your own points flatter you: a point is its own nearest neighbour. <b>Leave-one-out</b> accuracy asks each point to be classified by all the others, never by itself. What counts is the <b>hidden test points</b>, and you get two looks.'],
      view: SQUARE, ticks: SQ_TICKS, fmt: { x: plain, y: plain }, labels: { x: 'x₁ · plug size', y: 'x₂ · socket size' },
      levers: { k: { min: 1, max: 31 } }, start: { k: 1, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'test', acc: 0.82 }, submits: 2,
      space: { k: Array.from({ length: 31 }, (_, i) => i + 1) },
      gen(rng) {
        const mk = n => flip(rng, [...blob(rng, n, -1.3, -1.3, 0.6, 0.6, 0), ...blob(rng, n, 1.3, 1.3, 0.6, 0.6, 0), ...blob(rng, n, -1.3, 1.3, 0.6, 0.6, 1), ...blob(rng, n, 1.3, -1.3, 0.6, 0.6, 1)], 0.12);
        return ids({ train: shuffle(rng, mk(14)), test: mk(20) });
      },
    },
    {
      id: 3, name: 'Different Units', concept: 'feature scaling', mode: 'tune',
      case: { title: 'Who upgrades?', names: ['free', 'premium'], plural: ['free users', 'premium users'], noun: 'users', simulated: true,
        story: 'An app wants to know which free users will pay for premium. For each user it knows their age in years and their income in pounds. Who counts as “similar”?',
        real: 'Banks, shops and apps score people on columns with very different units. Left raw, the column with the biggest numbers silently decides everything. Scaling features is the default first step before any distance-based model.' },
      blurb: 'Age in years, income in pounds. Which one decides who is near?',
      lesson: ['Distance adds up the differences in every feature. A gap of £1,000 is a far bigger number than a gap of 20 years, so income decides and age is ignored.', '<b>Standardising</b> divides each feature by its spread, so every feature counts on the same scale.', 'Click a spot to see its neighbours before and after you standardise.'],
      view: { x0: 15, x1: 75, y0: 0, y1: 100000 }, unequal: true, ticks: { x: [20, 30, 40, 50, 60, 70], y: [0, 25000, 50000, 75000, 100000] },
      fmt: { x: plain, y: v => (v === 0 ? '0' : '£' + v / 1000 + 'k') }, labels: { x: 'x₁ · age (years)', y: 'x₂ · income (£)' },
      coord: (x, y) => `(${x.toFixed(1)} yrs, £${Math.round(y).toLocaleString('en-GB')})`,
      levers: { k: { min: 1, max: 15 }, std: true }, start: { k: 5, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'loo', acc: 0.82 }, submits: 0,
      space: { k: Array.from({ length: 15 }, (_, i) => i + 1), std: [false, true] },
      gen(rng) {
        const person = c => ({ x: clamp(Math.round((45 + 12 * ((c ? 1 : -1) * 1.0 + 0.8 * rng.normal())) * 10) / 10, 18, 72), y: clamp(Math.round((50000 + 25000 * ((c ? 1 : -1) * 0.35 + 0.8 * rng.normal())) / 100) * 100, 3000, 97000), c });
        const mk = n => [...Array.from({ length: n }, () => person(0)), ...Array.from({ length: n }, () => person(1))];
        return ids({ train: shuffle(rng, mk(30)), test: mk(40) });
      },
    },
    {
      id: 4, name: 'A Noisy Feature', concept: 'irrelevant features', mode: 'tune',
      case: { title: 'Who leaves?', names: ['stays', 'leaves'], plural: ['loyal customers', 'customers who leave'], noun: 'customers', simulated: true,
        story: 'A phone company tracks hours of use per week, which says a lot about who will leave, and each customer’s ID number, which says nothing. Both feed the distance.',
        real: 'Real tables are full of columns that mean nothing for the question: IDs, timestamps, codes. Dropping or down-weighting them is called feature selection, the standard cure for this weakness of nearest neighbours.' },
      blurb: 'x₂ says nothing about the class, but it still adds to every distance.',
      lesson: ['A feature that carries no information still adds random distance between points that should be close. Add enough of them and "nearest" stops meaning anything.', 'Each feature can be given a <b>weight</b>. A weight of 0 switches a feature off.', 'Lower the weight on x₂ until the neighbours line up with the classes.'],
      view: { x0: -1.5, x1: 1.5, y0: -3, y1: 3 }, ticks: { x: [-1, 0, 1], y: [-3, -2, -1, 0, 1, 2, 3] }, fmt: { x: plain, y: plain }, labels: { x: 'x₁ · hours of use', y: 'x₂ · ID number' },
      levers: { k: { min: 7, max: 7, fixed: true }, w2: true }, start: { k: 7, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'loo', acc: 0.93 }, submits: 0,
      space: { k: [7], w2: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
      gen(rng) {
        const noise = () => (rng() * 2 - 1) * 2.8;
        const mk = n => [...Array.from({ length: n }, () => ({ x: r2(-0.3 + 0.15 * rng.normal()), y: r2(noise()), c: 0 })), ...Array.from({ length: n }, () => ({ x: r2(0.3 + 0.15 * rng.normal()), y: r2(noise()), c: 1 }))];
        return ids({ train: shuffle(rng, mk(15)), test: mk(30) });
      },
    },
    {
      id: 5, name: 'Lopsided', concept: 'class imbalance, weighted votes', mode: 'tune',
      case: { title: 'Catch the fraud', names: ['legit', 'fraud'], plural: ['legit payments', 'fraudulent payments'], noun: 'payments', simulated: true,
        story: 'A bank watches card payments. Almost all of them are fine and a few are fraud. The fraud is rare, and it is the part that costs money.',
        real: 'In a well-known public card-payments dataset, 492 of 284,807 transactions are fraud (0.17%). Calling everything legit is 99.8% accurate and catches no fraud at all, which is why fraud teams track recall and precision, not accuracy.' },
      blurb: 'Class B is rare. Plain majority voting forgets it exists.',
      lesson: ['When one class has far more points, it wins most votes just by being everywhere. The rare class is swallowed.', 'Accuracy hides this: calling everything A is already about 90% right. <b>Recall</b> asks how many of the real Bs you found.', 'A smaller k, or votes weighted by distance, lets a close neighbour count for more. Find the Bs without wrecking the rest.'],
      view: SQUARE, ticks: SQ_TICKS, fmt: { x: plain, y: plain }, labels: { x: 'x₁ · amount', y: 'x₂ · distance from home' },
      levers: { k: { min: 1, max: 31 }, vote: true }, start: { k: 21, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'test', acc: 0.93, recall: 0.75 }, submits: 2,
      space: { k: Array.from({ length: 31 }, (_, i) => i + 1), vote: ['equal', 'inverse'] },
      gen(rng) {
        const mk = (na, nb) => [...blob(rng, na, -0.5, -0.1, 1.05, 1.1, 0), ...blob(rng, nb, 1.4, 0.7, 0.25, 0.25, 1)];
        return ids({ train: shuffle(rng, mk(72, 8)), test: mk(144, 16) });
      },
    },
    {
      id: 6, name: 'Keep Only What You Need', concept: 'memory and prototypes', mode: 'keep',
      case: { title: 'A smartwatch', names: ['walking', 'running'], plural: ['walking samples', 'running samples'], noun: 'samples', simulated: true,
        story: 'A watch must tell walking from running, but it only has room for twelve reference samples. Which twelve of the ninety recorded ones should it remember?',
        real: 'Phones and watches have little memory. Keeping only a few representative points instead of all of them goes back to the condensed nearest-neighbour rule (Hart, 1968), and it trades a little accuracy for a lot of space.' },
      blurb: 'k-nearest neighbours remembers every training point. You may remember only twelve.',
      lesson: ['k-nearest neighbours stores <b>all</b> its training data and compares every new point against all of it. That costs memory and time.', 'A few well-placed points often do nearly as well: the ones near the boundary matter, the ones deep inside a cluster hardly do.', 'Click a point to remember it, click again to forget it. The shading shows what the points you remember would call. Stay within the budget.'],
      view: SQUARE, ticks: SQ_TICKS, fmt: { x: plain, y: plain }, labels: { x: 'x₁ · step rate', y: 'x₂ · arm swing' },
      levers: { k: { min: 1, max: 1, fixed: true, hide: true }, keep: true }, start: { k: 1, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'test', acc: 0.9, maxKeep: 12 }, submits: 2, bot: true, par: { keep: 10 },
      gen(rng) {
        const NZ = 0.34;
        const moons = n => {
          const out = [];
          for (let i = 0; i < n; i++) { const t = Math.PI * rng(); out.push(pt((Math.cos(t) - 0.5 + NZ * rng.normal()) * 2.1, (Math.sin(t) - 0.25 + NZ * rng.normal()) * 2.1, 0)); }
          for (let i = 0; i < n; i++) { const t = Math.PI * rng(); out.push(pt((1 - Math.cos(t) - 0.5 + NZ * rng.normal()) * 2.1, (0.5 - Math.sin(t) - 0.25 + NZ * rng.normal()) * 2.1, 1)); }
          return out;
        };
        return ids({ train: shuffle(rng, moons(45)), test: moons(60) });
      },
    },
    {
      id: 7, name: 'Real Patients', concept: 'real data, scaling, recall', mode: 'tune', real: true,
      case: { title: 'Real patients', names: ['benign', 'malignant'], plural: ['benign tumours', 'malignant tumours'], noun: 'patients', simulated: false,
        story: 'This is real data: cells from 569 breast biopsies, measured from images by researchers at the University of Wisconsin. You learn from 100 patients and are tested on 100 hidden ones. A missed cancer is the worst mistake here.',
        real: 'You just built a screening classifier on real patient data, using two measurements. The same method on all 569 patients and all 30 standardised measurements gets about 97% right and finds about 93% of the malignant cases (k = 5, leave-one-out, checked for this game). Scaling, choosing k and checking recall are what a real model needs before anyone relies on it.' },
      blurb: 'Real measurements from real patients. The two features come in very different units, and missing a cancer costs far more than a false alarm.',
      lesson: ['<b>Texture</b> is a number between about 10 and 40. <b>Concave points</b> is a fraction between 0 and 0.2. Left raw, texture decides every neighbourhood and the other feature is ignored.', '<b>Standardise</b> first, then choose k. Watch the hidden test points: you get two looks.', 'Accuracy is not enough. You must also <b>find at least 80% of the malignant cases</b>: a false alarm costs a second test, a miss can cost a life.'],
      view: { x0: 8, x1: 34, y0: -0.012, y1: 0.215 }, unequal: true, ticks: { x: [10, 15, 20, 25, 30], y: [0, 0.05, 0.1, 0.15, 0.2] },
      fmt: { x: plain, y: v => (v === 0 ? '0' : v.toFixed(2)) }, labels: { x: 'x₁ · texture', y: 'x₂ · concave points' },
      coord: (x, y) => `(texture ${x.toFixed(1)}, concave ${y.toFixed(3)})`,
      levers: { k: { min: 1, max: 25 }, std: true }, start: { k: 5, vote: 'equal', std: false, w2: 1 },
      goal: { on: 'test', acc: 0.9, recall: 0.8 }, submits: 2,
      space: { k: Array.from({ length: 25 }, (_, i) => i + 1), std: [false, true] },
      gen() {
        const R = realData();
        const mk = a => a.map(q => ({ x: q[0], y: q[1], c: q[2] }));
        return ids({ train: mk(R.knn.train), test: mk(R.knn.test) });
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

  function dataFor(level) { return level.gen(rngFor('ask-around:' + level.id)); }

  const API = { LEVELS, dataFor, rngFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KLV = API;
})(typeof window !== 'undefined' ? window : globalThis);
