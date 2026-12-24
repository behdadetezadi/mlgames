/* Find the Flock: seven levels, the picture for level 6, and the end-of-game card.
   Every data set is seeded, so every student sees the same points. Points are in real units: { x, y }.
   mode: hand (by hand), k (choose k), start (repair a bad start), scale (units), shape (features), palette (a picture), real (penguins). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, F = node ? require('./engine.js') : root.FL, PENG = node ? require('./penguins.js') : root.FL_PENGUINS;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r2 = v => Math.round(v * 100) / 100;
  const shuffle = (rng, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cloud = (rng, n, mx, my, sx, sy, lim, t) => Array.from({ length: n }, () => ({ x: r2(clamp(mx + sx * rng.normal(), lim[0], lim[1])), y: r2(clamp(my + sy * rng.normal(), lim[2], lim[3])), t }));
  const KM = [0.08, 5.92, 0.08, 5.92], CITY = { x0: 0, x1: 6, y0: 0, y1: 6 }, SIX = [0, 1, 2, 3, 4, 5, 6];
  const FEATURES = [
    { key: 'bl', name: 'bill length', short: 'bill length', unit: 'mm', lo: 30, hi: 62, ticks: [30, 40, 50, 60] },
    { key: 'bd', name: 'bill depth', short: 'bill depth', unit: 'mm', lo: 12, hi: 22, ticks: [12, 14, 16, 18, 20, 22] },
    { key: 'fl', name: 'flipper length', short: 'flipper', unit: 'mm', lo: 168, hi: 236, ticks: [170, 190, 210, 230] },
    { key: 'bm', name: 'body mass', short: 'body mass', unit: 'g', lo: 2500, hi: 6500, ticks: [3000, 4000, 5000, 6000] },
  ];

  const LEVELS = [
    {
      id: 1, name: 'By Hand', concept: 'assign, then move', mode: 'hand', k: 4,
      case: { title: 'Lunch by bike', simulated: true,
        story: 'A lunch service has four couriers and a map of yesterday’s orders. Nobody has marked which orders belong together. Where should the four couriers wait, so that every order starts close to one of them?',
        real: 'Choosing where depots, chargers or ambulances wait so that people are close to one is called facility location. Repeating “everyone goes to the nearest one, then move each one to the middle of its own people” is k-means.' },
      lesson: ['There are <b>no labels</b> here: no right answers to learn from. The only thing to go on is which points lie close together.', '<b>k-means</b> repeats two steps. <b>Assign:</b> every point joins its nearest centre. <b>Move:</b> every centre goes to the average of its points.', 'Click the map to drop four centres, then press Assign and Move in turn until nothing changes. If they settle in a poor spot, drag one and go on.'],
      goalHtml: 'Drop <b>4 centres</b>, then repeat the two steps until they <b>settle</b> with a spread of <b>0.35 km²</b> or less.',
      view: CITY, ticks: { x: SIX, y: SIX }, labels: { x: 'east (km)', y: 'north (km)' }, unit: 'km', noun: 'orders', goal: { spread: 0.35 }, par: 3,
      gen(rng) { return shuffle(rng, [...cloud(rng, 17, 1.15, 4.75, 0.38, 0.38, KM), ...cloud(rng, 15, 2.6, 4.6, 0.33, 0.36, KM), ...cloud(rng, 18, 1.75, 1.2, 0.42, 0.38, KM), ...cloud(rng, 16, 4.75, 2.0, 0.42, 0.42, KM)]); },
    },
    {
      id: 2, name: 'How Many?', concept: 'choosing k', mode: 'k', kMax: 9, kStart: 1, truth: 5,
      case: { title: 'A bookshop’s readers', simulated: true,
        story: 'A bookshop knows how often each member visits and how many books they take home. The owner wants to write one newsletter per <b>type</b> of reader. How many types are there?',
        real: 'Splitting customers into segments is one of the most common uses of clustering. In real customer data there is rarely one true number of groups, so teams combine these charts with a plainer question: can we act on this many segments?' },
      lesson: ['k-means finds as many groups as you ask for, whether they are there or not. Choosing <b>k</b> is your job.', '<b>Spread always falls</b> as k grows, down to zero when every point is its own group. So look for the <b>elbow</b>: the k after which another centre buys little.', 'The <b>silhouette</b> asks whether points are closer to their own group than to the next one. It is highest when the groups are tight and apart.'],
      goalHtml: 'Find <b>how many kinds of reader</b> there are. You have <b>2 answers</b>.',
      view: { x0: 0, x1: 12, y0: 0, y1: 12 }, ticks: { x: [0, 2, 4, 6, 8, 10, 12], y: [0, 2, 4, 6, 8, 10, 12] }, labels: { x: 'visits per month', y: 'books per visit' }, unit: '', noun: 'members', submits: 2,
      gen(rng) {
        const lim = [0.15, 11.85, 0.15, 11.85], s = 1.0;
        return shuffle(rng, [...cloud(rng, 28, 2.2, 9.4, s, s, lim), ...cloud(rng, 30, 6.7, 7.4, s, s, lim), ...cloud(rng, 26, 2.8, 3.4, s, s, lim), ...cloud(rng, 30, 10.0, 3.6, s * 0.95, s, lim), ...cloud(rng, 22, 10.2, 10.3, s * 0.8, s * 0.8, lim)]);
      },
    },
    {
      id: 3, name: 'A Bad Start', concept: 'local optimum, k-means++', mode: 'start', k: 8, runs: 4, seeds: { random: 'g', spread: 's12' },
      case: { title: 'Eight ambulance posts', simulated: true,
        story: 'Eight ambulances wait at eight posts, and k-means has already settled. It has settled badly: two posts sit in the same neighbourhood while a third one covers two. No single step improves it, so it stopped there.',
        real: 'This happens in practice, so libraries start carefully. scikit-learn, a widely used Python library, spreads its starting centres out by default with k-means++ (Arthur and Vassilvitskii, 2007). With purely random starts, it runs several times and keeps the best.' },
      lesson: ['k-means only ever walks downhill. From a bad start it stops in a <b>local optimum</b>: settled, but not good.', 'You can <b>repair</b> it: drag a centre that is not needed to a place that needs one, then run again.', 'Or start over. A <b>random start</b> picks 8 points blindly. A <b>spread-out start</b> (k-means++) prefers points far from the centres it already has.'],
      goalHtml: 'Get the spread down to <b>0.13 km²</b> within <b>4 runs</b>.',
      view: CITY, ticks: { x: SIX, y: SIX }, labels: { x: 'east (km)', y: 'north (km)' }, unit: 'km', noun: 'calls', goal: { spread: 0.13 },
      groups: [[0.8, 4.9], [2.0, 5.2], [1.1, 3.7], [4.6, 5.0], [5.3, 4.1], [1.2, 1.4], [3.4, 2.8], [4.9, 1.3]],
      start: [[0.65, 4.95], [1.05, 4.75], [1.9, 5.3], [1.1, 3.7], [4.9, 4.6], [1.2, 1.4], [3.4, 2.8], [4.9, 1.3]],
      gen(rng) { return shuffle(rng, this.groups.flatMap(([x, y]) => cloud(rng, 16, x, y, 0.24, 0.24, KM))); },
    },
    {
      id: 4, name: 'Metres or Kilometres', concept: 'units decide the groups', mode: 'scale', k: 4,
      case: { title: 'Bike-share stations', simulated: true,
        story: 'A bike-share company groups its stations by distance from the centre and by trips per day, so that each group gets its own refill plan. Distance runs from 0 to 8 km. Trips run from 0 to 800. To the computer, 800 is simply a bigger number than 8.',
        real: 'The same table in kilometres or in metres gives different groups, although nothing about the stations has changed. That is why measurements are usually put on a common scale before k-means, most often by standardising each one.' },
      lesson: ['k-means adds up squared differences. A measurement with <b>big numbers</b> makes big differences, so it decides everything.', 'The plot shows the stations <b>as the computer sees them</b>, with both directions drawn to the same scale. In kilometres they are almost a line.', 'Slide to choose what 1 km is worth, or <b>standardise</b>: divide each measurement by its own spread. Good groups are alike in <b>both</b> measurements.'],
      goalHtml: 'Make 4 groups that explain at least <b>85%</b> of the differences in distance <b>and</b> in trips.',
      view: { x0: 0, x1: 8, y0: 0, y1: 800 }, ticks: { x: [0, 2, 4, 6, 8], y: [0, 200, 400, 600, 800] }, labels: { x: 'distance from the centre', y: 'trips per day' }, noun: 'stations', goal: { share: 0.85 }, wStart: 1,
      gen(rng) { const lim = [0.1, 7.9, 10, 790]; return shuffle(rng, [...cloud(rng, 24, 1.7, 590, 0.75, 62, lim), ...cloud(rng, 22, 6.2, 540, 0.75, 62, lim), ...cloud(rng, 24, 1.9, 190, 0.75, 62, lim), ...cloud(rng, 24, 6.3, 150, 0.75, 62, lim)].map(p => ({ x: p.x, y: Math.round(p.y) }))); },
    },
    {
      id: 5, name: 'Rings', concept: 'the right feature', mode: 'shape', k: 3, submits: 2,
      case: { title: 'Phones at a stadium', simulated: true,
        story: 'Phones around a stadium: players and staff on the pitch, the crowd in the stands around them, and stewards at the gates outside. Any eye sees three groups. k-means cuts them like a pizza, because it only knows round, compact groups.',
        real: 'k-means assumes compact groups. For rings and winding shapes people either build a better feature, as you did, or use a method made for such shapes, such as DBSCAN, which follows dense areas, or spectral clustering.' },
      lesson: ['k-means gives each centre the area nearest to it, so its borders are <b>straight lines</b>. It cannot draw a ring.', 'But you decide what “near” means. Compute a <b>new feature</b> for every point and cluster on that instead.', 'Drag the <b>pin</b> and measure from it. The strip in the side panel shows the points as k-means then sees them: you want three clear clumps.'],
      goalHtml: 'Choose features so that the 3 groups match the <b>3 real ones</b> for <b>90%</b> of the phones. <b>2 looks</b>.',
      view: { x0: 0, x1: 600, y0: 0, y1: 600 }, ticks: { x: [0, 200, 400, 600], y: [0, 200, 400, 600] }, labels: { x: 'east (m)', y: 'north (m)' }, unit: 'm', noun: 'phones', kinds: ['pitch', 'crowd', 'gates'], goal: { share: 0.9 },
      centre: [330, 275], pin: [110, 480],
      gen(rng) {
        const [cx, cy] = this.centre, ring = (n, R, s, t) => Array.from({ length: n }, () => { const a = 2 * Math.PI * rng(), q = Math.abs(R + s * rng.normal()); return { x: Math.round(clamp(cx + q * Math.cos(a), 6, 594)), y: Math.round(clamp(cy + q * Math.sin(a), 6, 594)), t }; });
        return shuffle(rng, [...ring(24, 0, 24, 0), ...ring(50, 125, 9, 1), ...ring(66, 235, 9, 2)]);
      },
    },
    {
      id: 6, name: 'Eight Crayons', concept: 'clustering colours', mode: 'palette', kMax: 32, kStart: 2, submits: 3,
      case: { title: 'A tiny picture', simulated: true, note: 'The picture was drawn by code for this game. The file sizes are real arithmetic.',
        story: 'This picture must fit in 2,400 bytes. Storing three numbers for each of its 6,144 pixels takes 18,432. So keep a short <b>palette</b>, and store only a colour number per pixel. The points are now pixels, and their three coordinates are red, green and blue.',
        real: 'GIF and 8-bit PNG files work like this: a palette of at most 256 colours, and one number per pixel. Choosing the palette is a clustering problem, and small details in a rare colour are the first thing to go.' },
      lesson: ['Clustering is not only for maps. Here each <b>pixel</b> is a point in red-green-blue space, and each <b>centre</b> is a colour of the palette.', 'k colours need just enough bits to count to k: 8 colours take 3 bits per pixel, 9 already take 4. So some colours are <b>free</b>.', 'k-means minimises the <b>average</b> squared error, and a small red kite hardly counts in an average. Click the picture to give a colour a starting centre of its own.'],
      goalHtml: 'Rebuild the picture in at most <b>2,400 bytes</b> with a colour error of <b>24.5</b> or less, and <b>keep the kite red</b>.',
      goal: { bytes: 2400, err: 24.5, kite: 40 }, noun: 'pixels',
    },
    {
      id: 7, name: 'Real Penguins', concept: 'do the groups mean anything?', mode: 'real', kMax: 6, kStart: 2, submits: 2, features: FEATURES, on: [2, 3],
      case: { title: 'Three species, no names', simulated: false, note: 'Real measurements: 342 penguins from the Palmer Archipelago, Antarctica (palmerpenguins, CC0).',
        story: 'Researchers measured penguins on three islands in Antarctica. You get the measurements, not the names. The only other thing they tell you is that there are <b>three species</b>. Can the measurements alone find them?',
        real: 'You sorted real animals into species without a single label. Notice what it took: someone who knew there were three, the right measurements, and one common scale. The groups come from the data, and what they mean comes from people.' },
      lesson: ['Choose the <b>measurements</b>, the <b>scale</b> and <b>k</b>. k-means never sees the species. They are used only to check you.', 'Body mass runs in thousands of grams, bills in tens of millimetres. You know what that does.', 'The silhouette has an opinion about k. It measures how separate the groups look, not whether they are species.'],
      goalHtml: 'Find groups that match the <b>species</b> for at least <b>90%</b> of the birds. <b>2 looks</b>.',
      noun: 'penguins', kinds: PENG.names, goal: { share: 0.9 },
    },
  ];

  const cache = {};
  function dataFor(lv) {
    if (cache[lv.id]) return cache[lv.id];
    if (lv.mode === 'palette') return (cache[lv.id] = picture());
    if (lv.mode === 'real') return (cache[lv.id] = PENG.rows.map((f, i) => ({ f, t: PENG.species[i] })));
    return (cache[lv.id] = lv.gen(F.rngFor('flock-level-' + lv.id)));
  }

  /* ------------------------------------------------------------ the picture: 96 x 64 pixels, drawn in code. kite marks the pixels of the kite */
  function picture() {
    const w = 96, h = 64, rng = F.rngFor('flock-kite'), px = [], kite = [];
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), n = s => s * rng.normal();
    const far = x => 39 - 5 * Math.sin(x / 15 + 0.6) - 2.5 * Math.sin(x / 6.5), near = x => 47 + 3 * Math.sin(x / 19 + 2.2) + 1.2 * Math.sin(x / 7);
    const oval = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let c = mix([64, 124, 196], [252, 214, 170], clamp(y / 40, 0, 1) ** 1.25), k = 0;
      const sun = Math.hypot(x - 20, y - 27); c = sun < 6.2 ? [255, 244, 205] : mix(c, [255, 232, 180], 0.55 * Math.exp(-(sun - 6) / 7));
      if (oval(x, y, 44, 9, 9, 2.6) || oval(x, y, 49, 7.4, 5, 2.6) || oval(x, y, 84, 20, 8, 2) || oval(x, y, 88, 18.6, 4, 2)) c = mix(c, [250, 250, 248], 0.8);
      if (y > far(x)) c = mix([92, 128, 116], [60, 100, 92], clamp((y - far(x)) / 12, 0, 1));
      if (y > near(x)) { const e = n(7); c = mix([148, 176, 84], [74, 112, 48], clamp((y - near(x)) / 16, 0, 1)).map(v => v + e); }
      if (Math.hypot((x - 14) / 1.15, y - 42) < 6.4) { const e = n(6); c = [38 + e, 70 + e, 44 + e]; } else if (Math.abs(x - 14) < 1 && y >= 47 && y < 54) c = [84, 60, 44];
      const path = 70 - (y - 50) * 1.6; if (y > 49 && Math.abs(x - path) < 1 + (y - 49) * 0.22) { const e = n(5); c = [214 + e, 188 + e, 146 + e]; }
      const dy = y - 15; if (Math.abs(x - 66) / 3.2 + Math.abs(dy) / 4.4 <= 1 || (dy > 4 && dy < 14 && Math.abs(x - (66 + 1.6 * Math.sin(dy / 1.7) - dy * 0.25)) < 0.55)) { c = [214, 40, 52]; k = 1; }
      px.push(c.map(v => Math.round(clamp(v + n(1.6), 0, 255)))); kite.push(k);
    }
    return { w, h, px, kite };
  }

  /* k-means on the pixels. picks are pixel numbers whose colours start as centres; the rest start spread out, always in the same way */
  const PAL = {
    solve(pic, k, picks) { return F.run(pic.px, F.spreadStart(pic.px, k, F.rngFor('palette-' + PAL.seed), picks.slice(0, k).map(i => pic.px[i])), 25); },
    seed: 1,
    /* the typical distance between a pixel and its palette colour */
    err: r => Math.sqrt(r.spread),
    kite(pic, r) { let s = 0, n = 0; pic.kite.forEach((v, i) => { if (v) { s += Math.sqrt(F.d2(pic.px[i], r.C[r.L[i]])); n++; } }); return s / n; },
  };

  const API = { LEVELS, dataFor, picture, PAL, FEATURES };
  if (node) module.exports = API; else root.FL_LEVELS = API;

  if (root.PAI && root.PAI.cases) root.PAI.cases.flock = {
    kicker: 'What you just did',
    title: 'You found groups nobody had named.',
    lead: 'k-means has two steps, assign and move, repeated until nothing changes. You ran them by hand, chose how many groups to look for, rescued a bad start, put the measurements on one scale, built a feature that made rings simple, squeezed a picture and sorted real penguins. There was no right answer to learn from in any of it.',
    scale: { label: 'The same two steps, at three sizes', rows: [['Your lunch orders', '66 points, 2 numbers each'], ['The picture', '6,144 points, 3 numbers each'], ['A 12-megapixel photo', '12 million points, 3 numbers each']] },
    real: { title: 'The real case: grouping without labels', body: 'Most data has no labels, because labelling takes people and time. Clustering is a first look at it: segments of customers, kinds of cells, topics in a pile of documents, a palette for a picture. Stuart Lloyd described the method at Bell Labs in 1957 as a way to turn signals into a few standard levels. It is still one of the first things people try.' },
    bridge: 'k-means always gives you k groups, even when there are none. Whether they mean something is a question about the world, and you answered it with the penguins only because biologists had already named them.',
  };
})(typeof window !== 'undefined' ? window : globalThis);
