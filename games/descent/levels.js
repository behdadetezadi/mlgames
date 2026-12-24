/* Roll Downhill: the seven levels, their data and the end-of-game card.
   Every level has: build(set) -> { p (the landscape), start, box, ... } for the player's settings, the levers on offer, and a goal:
     goal.L      the loss a run must reach (levels 1 to 6)      goal.rmse   the typical error on hidden rows (level 7)
     steps       steps in one run        runs  how many runs you get        par  runs for three stars */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const DE = node ? require('./engine.js') : root.DE, CARS = node ? require('./cars.js') : root.DE_CARS;

  function rngFor(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = (() => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; })();
    const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    next.normal = () => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return next;
  }
  const r1 = v => Math.round(v * 10) / 10, memo = fn => { let v; return () => v || (v = fn()); };

  /* the data sets, built once */
  const DATA = {
    taxi: memo(() => { const g = rngFor('taxi-3'), rows = []; for (let i = 0; i < 24; i++) { const x = r1(1.2 + 5.6 * g()); rows.push([x, r1(3.6 + 2.2 * x + 1.0 * g.normal())]); } return rows; }),
    flats: memo(() => { const g = rngFor('flats-4'), rows = []; for (let i = 0; i < 60; i++) { const rooms = 1 + Math.floor(g() * 4.999), km = r1(0.5 + 19 * g()); rows.push([rooms, km, r1(35 + 4 * (rooms - 3) - 1.5 * (km - 10) + 1.5 * g.normal())]); } return rows; }),
    power: memo(() => { const g = rngFor('power-6'), X = [], y = []; for (let i = 0; i < 240; i++) { const s = g.normal(), a = s, b = 0.9 * s + Math.sqrt(1 - 0.81) * g.normal(); X.push([a, b]); y.push(50 + 3 * a - 2.5 * b + 1.2 * g.normal()); } return { X, y }; }),
  };

  const PICKS = {
    hp: { col: 2, name: 'horsepower', short: 'power', unit: 'hp', raw: 0.08 },
    acc: { col: 3, name: '0 to 60 mph time', short: '0 to 60', unit: 's', raw: 0.5 },
    year: { col: 4, name: 'model year', short: 'year', unit: 'year', raw: 1.2 },
  };
  const LR = [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1, 1.5, 2, 2.5];

  const LEVELS = [
    {
      id: 1, name: 'One Knob', concept: 'slope and learning rate', view: 'curve', hand: { eta: 0.2, dp: 2 },
      case: { title: 'The oven', simulated: true, note: 'An invented bakery, and a loss with the simplest shape there is.',
        story: 'A bakery is tuning one knob, the oven setting. The curve shows how much bread is wasted at every setting. You are standing at setting 1, in fog: you can feel the slope under your feet, not see the bottom.',
        real: 'Training a neural network is this move repeated, with millions or billions of knobs instead of one. The learning rate you just set is often the first number people tune.' },
      lesson: ['The <b>slope</b> tells you which way is uphill, and how steeply. Go the other way.', 'One step: <b>new w = w − η × slope</b>. The number η (eta) is the <b>learning rate</b>: how far you trust the slope.', 'Do the first step by hand. Then set η yourself and let the ball roll.'],
      goalHtml: 'Reach a loss of <b>0.01 or less</b> within <b>6 steps</b>.',
      axes: { x: 'w · oven setting', y: 'loss' }, box: { x0: -0.6, x1: 10.6, y0: -1.6, y1: 14 },
      lrs: LR, begin: { lr: 0.05 }, start: [1], steps: 6, runs: 0, par: 2, goal: { L: 0.01 }, best: { lr: 1 },
      build: () => ({ p: DE.bowl(1, 6) }),
    },
    {
      id: 2, name: 'Too Fast', concept: 'overshooting and divergence', view: 'curve', needBoom: true,
      case: { title: 'The drone', simulated: true, note: 'An invented drone and a simple bowl-shaped loss.',
        story: 'A drone should hover at 6 metres. It measures the slope of its error and corrects. With a timid correction it drifts for ages. With a bold one it overshoots, corrects even harder, and is gone.',
        real: 'A loss that suddenly shoots up, or turns into <code>NaN</code>, is a familiar sight for anyone who trains networks. Lowering the learning rate is one of the first things to try.' },
      lesson: ['This valley is steeper than the last one, so the same learning rate takes bigger steps.', '<b>Curvature</b> says how fast the slope grows as you leave the bottom. Beyond <b>η = 2 ÷ curvature</b>, every step lands further away than it started.', 'Drag the ball and read the slope: the slope divided by the distance to the bottom is the curvature.'],
      goalHtml: 'First make it <b>blow up</b>. Then reach a loss of <b>0.05 or less</b> in just <b>3 steps</b>.',
      axes: { x: 'w · height setting', y: 'loss' }, box: { x0: -0.6, x1: 12.6, y0: -9, y1: 84 },
      lrs: [0.01, 0.02, 0.05, 0.08, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.8, 1], begin: { lr: 0.05 }, start: [1], steps: 3, runs: 5, par: 2, goal: { L: 0.05 }, best: { lr: 0.2 }, boom: { lr: 0.5 },
      build: () => ({ p: DE.bowl(5, 6) }),
    },
    {
      id: 3, name: 'Fit a Line', concept: 'two weights, one landscape', view: 'map', dragGoal: 1.0, chart: 'line',
      case: { title: 'What does a taxi cost?', simulated: true, note: 'The rides are simulated.',
        story: 'You have 24 taxi receipts: distance and price. A straight line should explain them. It has two numbers, w (euros per kilometre) and b (the price of an average ride), so every possible line is <b>one spot on the map</b>.',
        real: 'Fitting a line by rolling downhill is linear regression. A small line like this can be solved exactly with a formula. A neural network has no such formula, so it has to roll.' },
      lesson: ['Move the ball and the line moves. Drag the ends of the line and the ball moves. They are the same thing, seen twice.', 'The rings join lines that fit equally well. The <b>gradient</b> is the slope in both directions at once, and it always crosses the rings at a right angle.', 'First find a good line by hand. Then let gradient descent find a better one from a bad start.'],
      goalHtml: 'By hand: a loss of <b>1.0 or less</b>. Then let it roll to <b>0.50 or less</b> in <b>12 steps</b>.',
      axes: { x: 'w · euros per km', y: 'b · price of an average ride (€)' }, box: { x0: -3, x1: 7, y0: 5.5, y1: 15.5 },
      lrs: LR, begin: { lr: 0.02 }, start: [-1.6, 6.6], steps: 12, runs: 4, par: 1, goal: { L: 0.5 }, best: { lr: 0.5 },
      build() { const d = DATA.taxi(), xm = DE.mean(d.map(r => r[0])); return { p: DE.linear(d.map(r => [r[0] - xm, 1]), d.map(r => r[1])), rows: d, xm }; },
    },
    {
      id: 4, name: 'The Long Valley', concept: 'feature scaling', view: 'map', chart: 'pred', scaling: true,
      case: { title: 'What is a flat worth?', simulated: true, note: 'The flats are simulated.',
        story: 'An estate agent predicts prices from two things: the number of rooms (1 to 5) and the distance to the centre (0 to 20 km). Kilometres vary far more than rooms, and that bends the whole landscape into a canyon.',
        real: 'This is why feature scaling comes before training in almost every recipe for gradient descent. Inside deep networks, batch and layer normalisation do a related job between the layers.' },
      lesson: ['One feature has big numbers, so its weight is <b>touchy</b>: a small change moves the loss a lot. That is the steep wall of the canyon.', 'The steep wall limits the learning rate. The flat floor needs a large one. No single η suits both.', '<b>Standardising</b> divides each feature by its spread. Try the raw units first and watch the ball zigzag.'],
      goalHtml: 'Reach a loss of <b>1.2 or less</b> within <b>20 steps</b>.',
      goalRaw: { x: 'w₁ · per extra room (€10,000)', y: 'w₂ · per extra km (€10,000)' }, goalStd: { x: 'w₁ · per typical spread in rooms', y: 'w₂ · per typical spread in km' },
      lrs: [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 0.8, 1, 1.5, 2, 2.5], begin: { lr: 0.05, std: false }, start: [0, 0], steps: 20, runs: 4, par: 2, goal: { L: 1.2 }, best: { lr: 0.8, std: true },
      build(set) {
        const d = DATA.flats(), raw = d.map(r => [r[0], r[1]]), y = d.map(r => r[2]), st = DE.statsOf(raw), X = DE.features(raw, st, set.std);
        return { p: DE.linear(X, y, DE.mean(y)), X, y, unit: 'price', box: set.std ? { x0: -6, x1: 12, y0: -14, y1: 4 } : { x0: -2, x1: 8, y0: -6, y1: 4 }, axes: set.std ? this.goalStd : this.goalRaw };
      },
    },
    {
      id: 5, name: 'Two Valleys', concept: 'local minima and momentum', view: 'map', momentum: true, linear: true,
      case: { title: 'The deepest spot', simulated: true, note: 'An invented lake, drawn from a formula.',
        story: 'A survey boat looks for the deepest point of a lake. Its sonar only sees the floor right below, so it follows the slope down. There are several hollows, and the nearest one is not the deepest.',
        real: 'The loss of a neural network is not one neat bowl. Momentum, which lets a run carry speed through a shallow hollow, is a standard setting: AlexNet was trained with momentum 0.9.' },
      lesson: ['Plain descent stops at the first flat spot. It has no idea that a deeper valley exists. That spot is a <b>local minimum</b>.', '<b>Momentum β</b> gives the ball a memory: each step keeps a share β of the last one, so it can coast through a hollow and over a ridge.', 'You can also drag the start anywhere on the shaded western side. Where you begin decides where you end.'],
      goalHtml: 'End in water <b>at least 8.8 m deep</b> after <b>60 steps</b>.',
      axes: { x: 'west – east (100 m)', y: 'south – north (100 m)' }, box: { x0: -5, x1: 5, y0: -5, y1: 5 }, zone: { x0: -5, x1: -0.5, y0: -5, y1: 5 },
      lrs: [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8], betas: [0, 0.5, 0.7, 0.8, 0.9, 0.95], begin: { lr: 0.05, beta: 0 }, start: [-4.1, 3.4], steps: 60, runs: 5, par: 3, goal: { L: -8.8 }, best: { lr: 0.2, beta: 0.9 },
      build: () => ({ p: DE.lake({ top: -3, dish: 0.16, cx: 0, cy: 0, holes: [{ x: -2.6, y: 1.6, depth: 3, r: 0.95 }, { x: 2.2, y: -1.5, depth: 7, r: 1.35 }, { x: 1.6, y: 2.9, depth: 2.4, r: 0.8 }, { x: -2.2, y: -2.8, depth: 2.2, r: 0.8 }] }) }),
    },
    {
      id: 6, name: 'Noisy Steps', concept: 'mini-batches and decay', view: 'map', batches: [1, 8, 40, 240], budget: 1200, decays: true,
      case: { title: 'The power grid', simulated: true, note: 'The readings are simulated.',
        story: 'A grid operator predicts demand from two linked signals, and may read only 1,200 meter readings per run. Read all 240 for every step and you get 5 careful steps. Read a few and you get many sloppy ones.',
        real: 'Large networks are trained on mini-batches, because one pass over all the data for a single step would be absurdly slow. Shrinking the learning rate during training is common too: GPT-3 used a cosine-shaped decay.' },
      lesson: ['A <b>mini-batch</b> is a handful of examples. Its gradient is a guess: roughly right, and much cheaper.', 'Cheap steps mean more steps. But the noise never stops, so the ball ends up <b>jittering around</b> the bottom.', '<b>Decay</b> shrinks the learning rate during the run: bold at first, careful at the end.'],
      goalHtml: 'Reach a loss of <b>0.72 or less</b> on a budget of <b>1,200 readings</b>.',
      axes: { x: 'w₁ · sunshine', y: 'w₂ · temperature' }, box: { x0: -5, x1: 5, y0: -5, y1: 5 },
      lrs: [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1, 1.5], begin: { lr: 0.1, batch: 240, decay: false }, start: [-3.4, 2.6], steps: 0, runs: 5, par: 2, goal: { L: 0.72 }, best: { lr: 0.8, batch: 8, decay: true }, dp: 3,
      build() { const d = DATA.power(); return { p: DE.linear(d.X, d.y, DE.mean(d.y)), X: d.X, y: d.y }; },
    },
    {
      id: 7, name: 'Real Cars', concept: 'the whole recipe, on real data', view: 'map', chart: 'pred', scaling: true, picks: ['hp', 'acc', 'year'], tests: 2, real: true,
      case: { title: 'Real cars', simulated: false, note: 'Real measurements of 392 cars from 1970 to 1982 (UCI Auto MPG data set).',
        story: 'How far does a car go on a gallon? You have 196 real cars to learn from and 196 more are hidden. Weight is always in the model. You choose the second feature, the units and the learning rate, then test on the hidden cars.',
        real: 'You just trained a model on real measurements and checked it on cars it had never seen. More features and more weights change the size of the landscape. The recipe stays the same: scale, roll, test.' },
      lesson: ['Weight runs into the thousands of kilograms and model year from 70 to 82. You know what that does to the valley.', 'Two features that say <b>the same thing</b> also make a long valley: heavy cars have big engines, so power adds little that weight did not already say.', 'Roll as often as you like on the 196 cars you can see. You get <b>two tests</b> on the hidden ones.'],
      goalHtml: 'Be off by <b>3.7 mpg or less</b>, typically, on <b>hidden cars</b>. Two tests allowed.',
      lrs: [1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 1e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 0.8, 1, 1.5, 2], begin: { lr: 1e-5, std: false, pick: 'hp' }, start: [0, 0], steps: 25, runs: 0, par: 1, goal: { rmse: 3.7 }, best: { lr: 0.5, std: true, pick: 'year' },
      build(set) {
        const c = PICKS[set.pick].col, raw = CARS.train.map(r => [r[1], r[c]]), y = CARS.train.map(r => r[0]), st = DE.statsOf(raw), X = DE.features(raw, st, set.std);
        const tr = CARS.test.map(r => [r[1], r[c]]), P = PICKS[set.pick];
        return { p: DE.linear(X, y, DE.mean(y)), X, y, unit: 'mpg', tX: DE.features(tr, st, set.std), ty: CARS.test.map(r => r[0]),
          box: set.std ? { x0: -11, x1: 5, y0: -7, y1: 9 } : { x0: -P.raw, x1: P.raw, y0: -P.raw, y1: P.raw },
          axes: set.std ? { x: 'w₁ · per typical spread in weight', y: `w₂ · per typical spread in ${P.short}` } : { x: 'w₁ · mpg per kg', y: `w₂ · mpg per ${P.unit}` } };
      },
    },
  ];

  /* One fixed draw of the noise, so every student gets the same run for the same settings. With this draw no constant rate passes level 6.
     Over other draws the best constant rate gets through by luck about one time in five, small batches with decay nearly always
     (tests/unit/descent.test.js checks both). */
  const NOISE = 'c';

  /* what one run looks like with these settings */
  const stepsFor = (lv, set) => (lv.budget ? Math.floor(lv.budget / set.batch) : lv.steps);
  function optsFor(lv, set, start) {
    return { start: start || lv.start, lr: set.lr, beta: set.beta || 0, steps: stepsFor(lv, set), batch: set.batch || 0, decay: !!set.decay, rng: lv.budget ? rngFor(`noise-${NOISE}-${set.batch}`) : null };
  }
  const settings = (lv, over) => Object.assign({}, lv.begin, over);
  const passes = (lv, set, start) => { const b = lv.build(set), r = DE.run(b.p, optsFor(lv, set, start)), w = DE.last(r).w; return !r.blown && (lv.goal.rmse ? DE.rmse(b.p, w, b.tX, b.ty) <= lv.goal.rmse : DE.last(r).L <= lv.goal.L); };

  const API = { LEVELS, PICKS, DATA, stepsFor, optsFor, settings, passes, rngFor };
  if (node) { module.exports = API; return; }
  root.DE_LEVELS = API;
  if (root.PAI && root.PAI.cases) root.PAI.cases.descent = {
    kicker: 'What you just did',
    title: 'You trained a model by rolling downhill.',
    lead: 'You read the slope, chose how far to trust it, straightened a canyon by scaling, coasted over a ridge with momentum and calmed noisy steps with decay. These are the knobs people turn when they train a network of any size.',
    scale: { label: 'Your last level, on real data', rows: [['Cars in the data set', '392, from 1970 to 1982'], ['Weights you trained', '2'], ['Judged on', '196 cars it had never seen']] },
    real: { title: 'The real case: AlexNet, 2012', body: 'The network that restarted interest in deep learning was trained with these same parts: gradient descent on mini-batches of 128 pictures, momentum 0.9, and a learning rate that was divided by ten whenever progress stalled. It had about 60 million weights instead of your two.' },
    bridge: 'In PyTorch the step you practised is one line: <code>torch.optim.SGD(params, lr=0.1, momentum=0.9)</code>. You now know what both numbers do, and what it looks like when they are wrong.',
  };
})(typeof window !== 'undefined' ? window : globalThis);
