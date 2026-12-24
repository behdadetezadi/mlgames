/* Slide the Window: seven levels, their pictures and the end-of-game card.
   Pictures are seeded, so every student sees the same pixels. mode says which screen a level uses:
   sum (answers by hand), edges, copy (find the hidden filter), size (stride and padding), pool, stack, digits. */
(function (root) {
  'use strict';
  const PAI = root.PAI, W = root.WI;
  const rows = s => s.trim().split(/\s+/).map(r => r.split('').map(Number));

  /* 1: a slanted lane line on dark road */
  const LANE = rows(`
    110511
    110511
    105511
    105111
    155111
    151011`);
  /* 2: a bright doorway in a dark wall, with a floor. noise: -1, 0 or +1 on every pixel */
  const doorClean = W.grid(12, 12, (r, c) => (r >= 9 ? 5 : r >= 3 && c >= 4 && c <= 8 ? 8 : 2));
  const doorNoisy = () => { const g = PAI.rng('window-door'); return doorClean.map(r => r.map(v => v + g.int(3) - 1)); };
  /* 3: a small photo with one lone pixel of value 1 in an empty corner. The output around that pixel spells out the filter, turned upside down */
  const PHOTO = rows(`
    002444200000
    024999420000
    049904994000
    049000494000
    049999994000
    049000494000
    049000490000
    024000400000
    000000000000
    000000000100
    000000000000
    000000000000`);
  /* 5: four chevrons drawn with strokes of 9 */
  const SIGNS = ['left', 'right', 'up', 'down'];
  function sign(d) {
    const g = W.grid(12, 12, 0);
    for (let i = 0; i < 4; i++) {
      const at = { left: [[5 - i, 4 + i], [6 + i, 4 + i]], right: [[5 - i, 7 - i], [6 + i, 7 - i]], up: [[4 + i, 5 - i], [4 + i, 6 + i]], down: [[7 - i, 5 - i], [7 - i, 6 + i]] }[d];
      at.forEach(([r, c]) => (g[r][c] = 9));
    }
    return g;
  }
  const STROKES = [{ name: 'rising stroke', mark: '/', k: [[-1, -1, 2], [-1, 2, -1], [2, -1, -1]] }, { name: 'falling stroke', mark: '\\', k: [[2, -1, -1], [-1, 2, -1], [-1, -1, 2]] }];

  const BLOCKS = {
    c3: { id: 'c3', name: '3 × 3 filter', short: '3 × 3', k: 3, s: 1, w: 9 },
    c5: { id: 'c5', name: '5 × 5 filter', short: '5 × 5', k: 5, s: 1, w: 25 },
    c7: { id: 'c7', name: '7 × 7 filter', short: '7 × 7', k: 7, s: 1, w: 49 },
    p2: { id: 'p2', name: '2 × 2 max pool', short: 'pool', k: 2, s: 2, w: 0 },
  };

  const LEVELS = [
    {
      id: 1, name: 'Do the Sum', concept: 'one window, one number', mode: 'sum',
      case: { title: 'Find the lane', simulated: true, note: 'A made-up 6 × 6 picture. Real camera frames are the same thing with more pixels.',
        story: 'A camera on a car looks at the road. To the computer the picture is only a grid of brightness numbers: 0 or 1 is dark road, 5 is white paint. A small filter slides over it to find where the line is.',
        real: 'Lane-finding software classically starts with an edge filter much like this one, run over every frame. You did four windows; a full-HD frame has about two million.' },
      lesson: ['A <b>filter</b> is a small grid of weights. Lay it on the picture, <b>multiply</b> each pixel by the weight on top of it, and <b>add</b> the nine products.', 'That sum is one pixel of the output. Slide the window one step and do it again.', 'This filter has −1 on its left and +1 on its right. Dark to bright gives a positive sum, bright to dark a negative one, and a plain area gives 0.'],
      goalHtml: 'Work out the <b>four marked cells</b> of the output. Type the sum or the whole expression.',
      img: LANE, ker: [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]], targets: [[0, 1], [0, 2], [2, 0], [3, 3]],
    },
    {
      id: 2, name: 'Find the Door Posts', concept: 'edges have a direction', mode: 'edges',
      case: { title: 'A robot at the door', simulated: true, note: 'A made-up picture with a little camera noise added.',
        story: 'A delivery robot must drive through an open door. The two door posts are vertical edges. The top of the door and the edge of the floor are horizontal, and they must not distract it.',
        real: 'With the middle row doubled (−1 0 1, −2 0 2, −1 0 1) this becomes the Sobel filter, shown in 1968 and still in libraries such as OpenCV. In a neural network nobody types the weights: training finds them, and the first layer regularly ends up with edge detectors like yours.' },
      lesson: ['Now you choose the nine weights. Pick a number in the toolbar and <b>paint</b> it onto the filter. The output changes at once.', 'A cell is <b>lit</b> when its answer is 12 or more, positive or negative. Light up both door posts and keep the rest dark.', 'Plain areas must cancel out, so think about what the nine weights should <b>add up to</b>. And the picture is noisy: one row of the filter is not much evidence.'],
      goalHtml: 'Light <b>every cell on a door post</b> and keep <b>every other cell dark</b>. Corners do not count.',
      img: doorNoisy(), clean: doorClean, T: 12, start: [[0, 0, 0], [0, 1, 0], [0, 0, 0]], brush: [-2, -1, 0, 1, 2], solution: W.EDGE_X,
    },
    {
      id: 3, name: 'Name That Filter', concept: 'reading a filter from its output', mode: 'copy',
      case: { title: 'The photo app', simulated: true, note: 'A made-up 12 × 12 picture.',
        story: 'A photo app has three buttons: Blur, Sharpen and Edges. Each is one 3 × 3 filter, and nobody wrote the weights down. You have the photo and what each button does to it. Rebuild the filters.',
        real: 'Photo editors really do work this way: the free editor GIMP has a “convolution matrix” tool where you type the weights yourself. And one tiny point of light really does give a blur away: astronomers read the blur of their telescope, and of the air above it, from the picture of a single star.' },
      lesson: ['On the left, the photo. On the right, the output you must reproduce, and the output of the filter you are building.', 'A cell is matched when the two numbers agree. Blank corners do not count.', 'Look for the <b>lone pixel of brightness 1</b>, far from everything else. What does a window print when it holds a single 1?'],
      goalHtml: 'Match all three buttons: <b>Blur</b>, <b>Sharpen</b> and <b>Edges</b>.',
      img: PHOTO, dot: [9, 9], start: [[0, 0, 0], [0, 1, 0], [0, 0, 0]], brush: [-1, 0, 1, 2, 5, 8],
      targets: [
        { name: 'Blur', k: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], scale: 1 / 9, scaleText: '÷ 9', say: 'Every pixel becomes the average of its neighbourhood.' },
        { name: 'Sharpen', k: [[0, -1, 0], [-1, 5, -1], [0, -1, 0]], scale: 1, scaleText: '', say: 'The pixel, exaggerated against its four neighbours.' },
        { name: 'Edges', k: [[1, 1, 1], [0, 0, 0], [-1, -1, -1]], scale: 1, scaleText: '', say: 'Bright above, dark below: the lower edge of every shape.' },
      ],
    },
    {
      id: 4, name: 'Make It Fit', concept: 'stride and padding', mode: 'size',
      case: { title: 'Plumbing a network', simulated: true, note: 'The last round uses the real numbers of a famous network.',
        story: 'Layers of a network are plugged into each other like pipes, and the sizes must match. The next layer expects a picture of an exact size. You set how far the window jumps and how much empty border to add.',
        real: 'The last round was the first layer of AlexNet, the network that won the ImageNet contest in 2012: 11 × 11 windows, stride 4, output 55 × 55. The paper says its pictures are 224 wide, but the sum only works out with 227, a slip that has puzzled students ever since.' },
      lesson: ['<b>Stride</b> s is how many pixels the window jumps. A bigger stride gives a smaller output.', '<b>Padding</b> p adds a ring of zeros around the picture, so the window can sit further out.', 'The window must land <b>exactly on the last pixel</b>, with nothing left over. You have <b>six slides</b> for four rounds, so work it out before you press.'],
      goalHtml: 'Four rounds, <b>six slides</b>. Get the exact output size with no pixels left over.',
      slides: 6,
      rounds: [
        { title: 'Same size out', n: 7, want: 7, k: 3, s: [1, 3], p: [0, 3], start: { k: 3, s: 2, p: 0 }, sol: { k: 3, s: 1, p: 1 }, ask: 'The output must be as large as the picture.' },
        { title: 'Half the size', n: 8, want: 4, k: 4, s: [1, 3], p: [0, 3], start: { k: 4, s: 1, p: 0 }, sol: { k: 4, s: 2, p: 1 }, ask: 'Shrink the picture to half its width.' },
        { title: 'On a budget', n: 10, want: 4, k: null, ks: [2, 5], s: [1, 3], p: [0, 3], maxW: 9, start: { k: 5, s: 1, p: 0 }, sol: { k: 3, s: 3, p: 1 }, ask: 'Choose the window too, with at most 9 weights.' },
        { title: 'The real one', n: 227, want: 55, k: 11, s: [1, 6], p: [0, 3], start: { k: 11, s: 1, p: 0 }, sol: { k: 11, s: 4, p: 0 }, ask: 'The first layer of a famous network.' },
      ],
    },
    {
      id: 5, name: 'Shaky Camera', concept: 'max pooling and small shifts', mode: 'pool',
      case: { title: 'Which way?', simulated: true, note: 'Made-up signs, 12 × 12 pixels.',
        story: 'A car reads arrow signs. It remembers what each of the four signs looks like after two stroke filters. But the camera shakes, and the sign is rarely in the same place twice.',
        real: 'Max pooling has been used in image networks for decades for this reason. It helps, but only up to a point: studies in 2018 and 2019 showed that well-known networks can still change their answer when a picture moves by a single pixel.' },
      lesson: ['Two filters find the strokes / and \\ in the sign. The car compares their maps with the four it remembers and picks the nearest.', '<b>Drag the sign.</b> One pixel of shake and every number has moved to another cell, so the memory no longer fits.', '<b>Pooling</b> cuts each map into tiles and keeps one number per tile. Bigger tiles forgive more shake, but they also forget <b>where</b> a stroke was. Find the balance.'],
      goalHtml: 'Read <b>80 of 100</b> signs that shake by up to <b>two pixels</b> in any direction.',
      sizes: [1, 2, 3, 4, 6, 12], reach: 2, goal: 80, submits: 2, start: { m: 1, kind: 'max' }, solution: { m: 4, kind: 'max' },
      signs: SIGNS, sign, kers: STROKES,
    },
    {
      id: 6, name: 'A Bigger View', concept: 'stacks and receptive fields', mode: 'stack',
      case: { title: 'A ship from space', simulated: true, note: 'A made-up 32 × 32 satellite tile.',
        story: 'You look for ships in satellite pictures. A 3 × 3 window sees nine pixels, which is a scrap of deck. To know it is a ship, one number deep in the network must depend on the whole of it.',
        real: 'Three 3 × 3 filters see as much as one 7 × 7, with 27 weights in place of 49. That argument is in the 2014 paper on VGG, whose best-known versions use only 3 × 3 filters. Between them sits a step that cuts negative answers to 0 (a ReLU). Without it, the three would only add up to one 7 × 7 filter.' },
      lesson: ['Stack layers and each number at the top depends on a wider patch of the picture: its <b>receptive field</b>. The cone shows it.', 'Every weight must be learned, so weights are the price. A 3 × 3 filter costs 9, a 7 × 7 costs 49, pooling costs nothing.', '<b>Pooling</b> halves the picture. After it, each step of a window covers twice as many of the original pixels.'],
      goalHtml: '',
      n: 32, maxLayers: 6,
      rounds: [
        { title: 'See the bridge', see: 7, budget: 30, minSize: 32, blocks: ['c3', 'c5', 'c7'], sol: ['c3', 'c3', 'c3'], par: 27, ask: 'See at least <b>7 × 7</b> pixels with at most <b>30 weights</b>. No pooling yet.' },
        { title: 'See the ship', see: 20, budget: 27, minSize: 8, blocks: ['c3', 'c5', 'c7', 'p2'], sol: ['p2', 'p2', 'c3', 'c3'], par: 18, ask: 'See at least <b>20 × 20</b> pixels with at most <b>27 weights</b>, and keep the output at least <b>8 × 8</b>.' },
      ],
    },
    {
      id: 7, name: 'Real Handwriting', concept: 'filters as features', mode: 'digits',
      case: { title: 'Five or eight?', simulated: false, note: 'Real handwriting: 240 digits from the UCI Optical Recognition of Handwritten Digits data set. The hidden ones were written by other people than the ones you practise on.',
        story: 'A sorting machine confuses 5 and 8. You may give it two filters. For each digit it measures how much of each filter’s pattern the picture contains, and that places the digit on a plot. A straight line then splits the two groups.',
        real: 'You did by hand what a convolutional network learns: filters that turn pixels into something a simple rule can separate. LeNet-5, published in 1998, learned its filters from examples, and systems built on it read handwritten bank cheques.' },
      lesson: ['Each digit becomes one point: across, how much of filter 1 it contains; up, how much of filter 2.', 'The straight line is fitted for you, live. Your job is to find filters that pull the <b>5s</b> and the <b>8s</b> apart.', 'Look at the two shapes. Where does one have an edge the other lacks? You get <b>two tests</b> on people whose writing you have not seen.'],
      goalHtml: 'Get <b>92%</b> of <b>120 hidden digits</b> right, written by other people. 2 tests allowed.',
      start: [[[0, 0, 0], [0, 1, 0], [0, 0, 0]], [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]]], brush: [-2, -1, 0, 1, 2], goal: 0.92, submits: 2,
      solution: [[[1, 1, 1], [0, 0, 0], [-1, -1, -1]], [[-1, 2, -1], [-1, 2, -1], [-1, 2, -1]]],
    },
  ];

  /* level 5: every shake of every sign, and how many are read correctly */
  function shakeTest(lv, m, kind) {
    const kers = lv.kers.map(k => k.k), R = lv.reach, memory = lv.signs.map(s => W.pooled(lv.sign(s), kers, m, kind)); let ok = 0, n = 0; const by = lv.signs.map(() => 0);
    lv.signs.forEach((s, i) => { for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { n++; if (W.nearest(W.pooled(W.shift(lv.sign(s), y, x), kers, m, kind), memory).pick === i) { ok++; by[i]++; } } });
    return { ok, n, by };
  }
  /* level 7: features on a 0 to 1 scale of ink, the fitted line, and the scores */
  function digitModel(kers) {
    const D = root.WI_DIGITS, f = d => kers.map(k => W.feature(d.img, k) / 16), F = D.train.map(f), y = D.train.map(d => d.y), line = W.lda(F, y);
    return { F, y, line, train: W.lineAcc(line, F, y), test() { const T = D.test.map(f), z = D.test.map(d => d.y); return { F: T, y: z, acc: W.lineAcc(line, T, z) }; } };
  }
  const sizeOk = (rd, v) => { const o = W.outSize(rd.n, v.k, v.s, v.p); return o.exact && o.size === rd.want && (!rd.maxW || v.k * v.k <= rd.maxW); };
  const stackOk = (rd, ids, n) => { const s = W.stack(ids.map(i => BLOCKS[i]), n); return s.r >= rd.see && s.w <= rd.budget && s.size >= rd.minSize; };

  root.WI_LEVELS = LEVELS;
  root.WI_LV = { LEVELS, BLOCKS, shakeTest, digitModel, sizeOk, stackOk };

  PAI.cases.window = {
    kicker: 'What you just did',
    title: 'You built the eyes of a neural network.',
    lead: 'One small filter, slid over a whole picture: multiply, add, move on. Stack a few layers of that, pool in between, and you have a convolutional network, the design that made computers good at photos, scans and handwriting.',
    scale: { label: 'Weights to learn, for a 32 × 32 picture in and a 32 × 32 map out', rows: [['One 3 × 3 filter, used everywhere', '9'], ['Three of them, stacked', '27'], ['Every pixel wired to every output (fully connected)', '1,048,576']] },
    real: { title: 'The real case: reading handwriting', body: 'In 1998 Yann LeCun and colleagues described LeNet-5: filters, pooling, filters, pooling, then a small classifier, with about 60,000 weights in all. It read handwritten digits, and systems built on this work read bank cheques. AlexNet, ResNet and the networks that read medical scans grew out of the same recipe.' },
    bridge: 'You chose the weights by looking. <code>Conv2d(1, 2, 3)</code> in PyTorch makes the same two 3 × 3 filters, starts them at random, and lets backpropagation do the choosing.',
  };
})(window);
