/* Ask Around: the briefing. Seven short pages: the idea, distance, voting, choosing k, units and noise, the cost, how to play.
   The figures are drawn from the real engine and the real level data, so what the briefing shows is what the game does. */
(function (root) {
  'use strict';
  const T = String.raw;
  const KN = root.KN, KLV = root.KLV;

  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const A = '#00a6d6', B = '#ec6842', OK = '#6cc24a', WARN = '#ffb81c', CHALK = '#eef3f7';
  const dotA = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r || 5.5}" fill="${A}" stroke="#081a31" stroke-width="1.2"/>`;
  const dotB = (x, y, r) => { r = r || 5; return `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" rx="2" fill="${B}" stroke="#081a31" stroke-width="1.2"/>`; };
  const dot = (p, r) => (p.c ? dotB(p.x, p.y, r) : dotA(p.x, p.y, r));
  const ask = (x, y) => `<path d="M${x} ${y - 9} L${x + 9} ${y} L${x} ${y + 9} L${x - 9} ${y} Z" fill="rgba(234,243,255,.18)" stroke="${CHALK}" stroke-width="2" stroke-dasharray="3.5 3"/><text x="${x}" y="${y + 4}" text-anchor="middle" style="font:700 12px var(--font-mono);fill:${CHALK}">?</text>`;
  const mix = (x, y, w, a, b, h) => { const n = a + b || 1, wa = w * a / n; return `<rect x="${x}" y="${y}" width="${wa.toFixed(1)}" height="${h || 14}" rx="3" fill="${A}"/><rect x="${(x + wa).toFixed(1)}" y="${y}" width="${(w - wa).toFixed(1)}" height="${h || 14}" rx="3" fill="${B}"/>`; };

  /* 1: a question and its five nearest neighbours */
  const FIG1 = {
    a: [[62, 66], [108, 92], [150, 58], [92, 140], [134, 118], [58, 176], [118, 192], [170, 150], [186, 92], [84, 226], [152, 232], [202, 188], [40, 120], [176, 212]],
    b: [[332, 58], [378, 96], [300, 92], [348, 140], [398, 164], [312, 172], [372, 206], [286, 218], [258, 112], [408, 62], [336, 232], [240, 196], [420, 120]],
    q: { x: 214, y: 150 },
  };
  const figIdea = () => {
    const pts = [...FIG1.a.map((p, i) => ({ id: i + 1, x: p[0], y: p[1], c: 0 })), ...FIG1.b.map((p, i) => ({ id: 100 + i, x: p[0], y: p[1], c: 1 }))];
    const q = FIG1.q, r = KN.predict(pts, q, { k: 5, p: 2, vote: 'equal', s: [1, 1] });
    return fig(440, 270,
      `<circle cx="${q.x}" cy="${q.y}" r="${r.radius.toFixed(1)}" fill="rgba(108, 194, 74,.06)" stroke="${OK}" stroke-width="2" stroke-dasharray="6 5"/>` +
      r.neigh.map(n => `<line x1="${q.x}" y1="${q.y}" x2="${n.p.x}" y2="${n.p.y}" stroke="${CHALK}" stroke-width="1.6" opacity=".7"/>`).join('') +
      pts.map(p => dot(p)).join('') +
      r.neigh.map(n => `<circle cx="${n.p.x}" cy="${n.p.y}" r="9.5" fill="none" stroke="#fff" stroke-width="2.2"/>`).join('') +
      ask(q.x, q.y) +
      `<text x="220" y="262" text-anchor="middle" class="tl">k = 5 · votes A ${r.n[0]}, B ${r.n[1]} → ${r.label ? 'B' : 'A'}</text>`,
      'A scatter of two classes, a new point, and the five points nearest to it. Three of them are class A and two are class B, so the vote says A');
  };

  /* 2: Euclidean and Manhattan distance between two points */
  const figDistance = () => fig(440, 270,
    `<line x1="110" y1="190" x2="300" y2="190" stroke="${WARN}" stroke-width="2.4" stroke-dasharray="6 5"/><line x1="300" y1="190" x2="300" y2="70" stroke="${WARN}" stroke-width="2.4" stroke-dasharray="6 5"/>` +
    `<line x1="110" y1="190" x2="300" y2="70" stroke="#00a6d6" stroke-width="3.2" stroke-linecap="round"/>` +
    `<circle cx="110" cy="190" r="6.5" fill="${CHALK}" stroke="#081a31" stroke-width="1.4"/><circle cx="300" cy="70" r="6.5" fill="${CHALK}" stroke="#081a31" stroke-width="1.4"/>` +
    `<text x="110" y="214" text-anchor="middle" class="tl">(1, 0)</text><text x="300" y="56" text-anchor="middle" class="tl">(3, 2)</text>` +
    `<text x="205" y="210" text-anchor="middle" class="tl twarn">Δx₁ = 2</text><text x="314" y="134" class="tl twarn">Δx₂ = 2</text>` +
    `<text x="24" y="34" class="tl tlive">Euclidean · the straight line · √(2² + 2²) = 2.83</text><text x="24" y="54" class="tl twarn">Manhattan · along the blocks · |2| + |2| = 4</text>`,
    'Two points, one at (1, 0) and one at (3, 2). The straight line between them is 2.83 long. Walking along the axes instead is 4');

  /* 3: the same five neighbours, counted two ways */
  const figVote = () => {
    const nb = [[0, 0.9], [0, 1.0], [0, 1.1], [1, 0.3], [1, 0.4]], inv = nb.reduce((s, n) => { s[n[0]] += 1 / n[1]; return s; }, [0, 0]);
    return fig(440, 270,
      `<text x="24" y="26" class="tl">five neighbours, nearest first</text>` +
      [...nb].sort((a, b) => a[1] - b[1]).map((n, i) => { const y = 48 + i * 24; return `${n[0] ? dotB(34, y, 5) : dotA(34, y, 5.5)}<rect x="52" y="${y - 3}" width="${(n[1] / 1.2 * 250).toFixed(0)}" height="6" rx="3" fill="rgba(170,195,225,.45)"/><text x="${52 + n[1] / 1.2 * 250 + 8}" y="${y + 4}" class="tl">d = ${n[1].toFixed(1)}</text>`; }).join('') +
      `<text x="24" y="188" class="tw">One vote each</text>${mix(130, 176, 130, 3, 2)}<text x="272" y="188" class="tw">A 3 · B 2 → A</text>` +
      `<text x="24" y="222" class="tw">Votes of 1 / d</text>${mix(130, 210, 130, inv[0], inv[1])}<text x="272" y="222" class="tw tok">A ${inv[0].toFixed(1)} · B ${inv[1].toFixed(1)} → B</text>` +
      `<text x="220" y="256" text-anchor="middle" class="tl">two close Bs outvote three far As once distance counts</text>`,
      'Five neighbours with their distances. With one vote each class A wins three to two. Weighting each vote by one over its distance, class B wins');
  };

  /* 4: accuracy against k, from level 2's own data */
  const figK = () => {
    const lv = KLV.LEVELS[1], d = KLV.dataFor(lv), kmax = 31, m = KN.modelFrom(d.train, { k: 1 });
    const resub = KN.curve(d.train, d.train, m, kmax, false), loo = KN.curve(d.train, d.train, m, kmax, true), te = KN.curve(d.train, d.test, m, kmax, false);
    const W = 440, H = 270, pl = 42, pr = 14, pt = 26, pb = 40, lo = 0.3;
    const xs = k => pl + ((k - 1) / (kmax - 1)) * (W - pl - pr), ys = v => pt + (1 - (Math.min(1, Math.max(lo, v)) - lo) / (1 - lo)) * (H - pt - pb);
    const path = a => a.map((v, i) => `${i ? 'L' : 'M'}${xs(i + 1).toFixed(1)} ${ys(v).toFixed(1)}`).join(' ');
    const bestK = te.reduce((b, v, i) => (v > te[b] ? i : b), 0) + 1;
    let g = [0.5, 0.75, 1].map(v => `<line x1="${pl}" y1="${ys(v)}" x2="${W - pr}" y2="${ys(v)}" stroke="rgba(170,195,225,.14)"/><text x="${pl - 6}" y="${ys(v) + 4}" text-anchor="end" class="tl">${Math.round(v * 100)}%</text>`).join('');
    g += [1, 5, 10, 15, 20, 25, 31].map(k => `<text x="${xs(k)}" y="${H - 22}" text-anchor="middle" class="tl">${k}</text>`).join('');
    g += `<text x="${W / 2}" y="${H - 6}" text-anchor="middle" class="tl">k, the number of neighbours</text>`;
    g += `<line x1="${xs(bestK)}" y1="${pt}" x2="${xs(bestK)}" y2="${H - pb}" stroke="rgba(108, 194, 74,.55)" stroke-dasharray="3 4"/>`;
    g += `<path d="${path(resub)}" fill="none" stroke="${A}" stroke-width="3.2" stroke-linecap="round"/><path d="${path(loo)}" fill="none" stroke="${OK}" stroke-width="2.6" stroke-linecap="round"/><path d="${path(te)}" fill="none" stroke="${B}" stroke-width="2.4" stroke-dasharray="6 5"/>`;
    g += `<text x="${pl + 4}" y="${pt - 10}" class="tl tlive">━ training</text><text x="${pl + 92}" y="${pt - 10}" class="tl tok">━ leave-one-out</text><text x="${pl + 214}" y="${pt - 10}" class="tl thot">╍ hidden test</text>`;
    g += `<text x="${xs(1) + 6}" y="${ys(te[0]) + 18}" class="tl twarn">islands</text><text x="${xs(kmax) - 4}" y="${ys(0.4)}" text-anchor="end" class="tl twarn">too blurry</text>`;
    return fig(W, H, g, 'Accuracy for k from 1 to 31 on noisy data. Training accuracy starts at 100 percent and falls. Leave-one-out and hidden test accuracy rise, peak in the middle and fall again at large k');
  };

  /* 5: the same question in raw units and standardised, from level 3's own data */
  const figScale = () => {
    const lv = KLV.LEVELS[2], d = KLV.dataFor(lv), v = lv.view, tr = d.train, S = 190;
    const q0 = { id: -1, x: 40, y: 52000 }, sd = KN.scales(tr, true, [1, 1]);
    const mu = [KN.mean(tr.map(p => p.x)), KN.mean(tr.map(p => p.y))];
    const draw = (ox, mode) => {
      const raw = mode === 'raw', m = { k: 5, p: 2, vote: 'equal', s: raw ? [1, 1] : sd }, r = KN.predict(tr, q0, m);
      const px = p => (raw ? ox + (p.x - v.x0) / (v.x1 - v.x0) * S : ox + (( (p.x - mu[0]) * sd[0]) + 2.6) / 5.2 * S);
      const py = p => (raw ? 34 + (1 - (p.y - v.y0) / (v.y1 - v.y0)) * S : 34 + (1 - (((p.y - mu[1]) * sd[1]) + 2.6) / 5.2) * S);
      let g = `<rect x="${ox}" y="34" width="${S}" height="${S}" rx="3" fill="rgba(8, 26, 49,.5)" stroke="rgba(176,214,255,.34)"/>`;
      g += raw ? `<rect x="${ox}" y="${(py(q0) - r.radius / (v.y1 - v.y0) * S).toFixed(1)}" width="${S}" height="${(2 * r.radius / (v.y1 - v.y0) * S).toFixed(1)}" fill="rgba(108, 194, 74,.1)" stroke="${OK}" stroke-dasharray="6 4" stroke-width="1.6"/>` : `<circle cx="${px(q0).toFixed(1)}" cy="${py(q0).toFixed(1)}" r="${(r.radius / 5.2 * S).toFixed(1)}" fill="rgba(108, 194, 74,.08)" stroke="${OK}" stroke-dasharray="6 4" stroke-width="1.8"/>`;
      g += tr.map(p => `<g transform="translate(${px(p).toFixed(1)} ${py(p).toFixed(1)})">${p.c ? `<rect x="-3.2" y="-3.2" width="6.4" height="6.4" rx="1.4" fill="${B}"/>` : `<circle r="3.6" fill="${A}"/>`}</g>`).join('');
      g += r.neigh.map(n => `<line x1="${px(q0).toFixed(1)}" y1="${py(q0).toFixed(1)}" x2="${px(n.p).toFixed(1)}" y2="${py(n.p).toFixed(1)}" stroke="${CHALK}" stroke-width="1.3" opacity=".8"/><circle cx="${px(n.p).toFixed(1)}" cy="${py(n.p).toFixed(1)}" r="6.6" fill="none" stroke="#fff" stroke-width="1.8"/>`).join('');
      g += `<g transform="translate(${px(q0).toFixed(1)} ${py(q0).toFixed(1)})"><path d="M0 -7 L7 0 L0 7 L-7 0 Z" fill="rgba(234,243,255,.25)" stroke="${CHALK}" stroke-width="1.8"/></g>`;
      g += `<text x="${ox + S / 2}" y="24" text-anchor="middle" class="tb" style="font-size:13px">${raw ? 'raw units' : 'standardised'}</text>`;
      g += `<text x="${ox + S / 2}" y="${34 + S + 18}" text-anchor="middle" class="tl">${raw ? 'the neighbours form a stripe' : 'the neighbours form a circle'}</text>`;
      return g;
    };
    return fig(440, 270, draw(14, 'raw') + draw(236, 'std'), 'The same question asked in two ways. In raw units income decides and the five nearest points form a thin horizontal stripe. Standardised, they form a circle and both features count');
  };

  /* 6: distances flatten out as features pile up */
  const figCurse = () => {
    const dims = [1, 2, 3, 5, 10, 20, 50, 100], rng = KLV.rngFor('curse-of-dimensionality'), ratios = [];
    for (const dd of dims) {
      let sum = 0; const trials = 30;
      for (let t = 0; t < trials; t++) {
        const q = Array.from({ length: dd }, () => rng());
        let mn = Infinity, mx = 0;
        for (let i = 0; i < 100; i++) { let s = 0; for (let j = 0; j < dd; j++) { const e = rng() - q[j]; s += e * e; } const dist = Math.sqrt(s); if (dist < mn) mn = dist; if (dist > mx) mx = dist; }
        sum += mn / mx;
      }
      ratios.push(sum / trials);
    }
    const W = 440, H = 270, pl = 44, pr = 16, pt = 30, pb = 54;
    const xs = i => pl + (i / (dims.length - 1)) * (W - pl - pr), ys = v => pt + (1 - v) * (H - pt - pb);
    let g = [0, 0.5, 1].map(v => `<line x1="${pl}" y1="${ys(v)}" x2="${W - pr}" y2="${ys(v)}" stroke="rgba(170,195,225,.14)"/><text x="${pl - 6}" y="${ys(v) + 4}" text-anchor="end" class="tl">${v.toFixed(1)}</text>`).join('');
    g += dims.map((dd, i) => `<text x="${xs(i)}" y="${H - 34}" text-anchor="middle" class="tl">${dd}</text>`).join('');
    g += `<text x="${W / 2}" y="${H - 16}" text-anchor="middle" class="tl">number of features</text>`;
    g += `<path d="${ratios.map((r, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)} ${ys(r).toFixed(1)}`).join(' ')}" fill="none" stroke="${WARN}" stroke-width="3" stroke-linecap="round"/>`;
    g += ratios.map((r, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(r).toFixed(1)}" r="4.2" fill="${WARN}" stroke="#081a31" stroke-width="1.2"/>`).join('');
    g += `<text x="${pl}" y="18" class="tl twarn">nearest ÷ farthest distance</text>`;
    g += `<text x="${W - pr}" y="${ys(ratios[ratios.length - 1]) - 14}" text-anchor="end" class="tl">near ≈ far</text>`;
    return fig(W, H, g, 'The ratio of the nearest to the farthest distance among 100 random points, as the number of features grows from 1 to 100. It climbs from near 0 to about 0.8: everything ends up about equally far away');
  };

  const PAGES = [
    {
      kicker: 'The idea', title: 'Ask the nearest neighbours',
      body: '<p>k-nearest neighbours (kNN) has no training step. It simply <b>stores</b> every labelled point.</p><p>To label a new point it finds the <b>k closest</b> stored points and lets them vote. Move over the plane in the game and you will see exactly that.</p>',
      formulas: [{ label: 'The prediction', tex: T`\hat y(x) = \operatorname{majority}\bigl\{\, y_i : i \in N_k(x) \,\bigr\}`, note: 'N<sub>k</sub>(x) is the set of the k stored points closest to x. Nothing is learned in advance: the stored data is the model.' }],
      figure: host => { host.innerHTML = figIdea(); },
    },
    {
      kicker: 'Measuring near', title: 'Nearest means a distance',
      body: '<p>"Closest" needs a number. The usual choice is <b>Euclidean distance</b>: the straight line, from Pythagoras. Add up the squared gap in every feature, then take the root.</p><p>Manhattan distance adds the gaps instead, as if walking city blocks. Ask Around uses the straight line.</p>',
      formulas: [
        { label: 'Euclidean distance', tex: T`d(x, x') = \sqrt{\textstyle\sum_j (x_j - x'_j)^2}` },
        { label: 'Manhattan distance', tex: T`d_1(x, x') = \textstyle\sum_j \lvert x_j - x'_j \rvert` },
      ],
      figure: host => { host.innerHTML = figDistance(); },
    },
    {
      kicker: 'Counting votes', title: 'The neighbours vote',
      body: '<p>With <b>one vote each</b>, the majority class among the k neighbours wins. With <b>distance weighting</b> a near neighbour counts for more than a far one, which can change the answer.</p><p>With two classes an odd k avoids ties. If there is a tie, the nearest neighbour decides.</p>',
      formulas: [
        { label: 'The vote', tex: T`\hat y(x) = \arg\max_c \sum_{i \in N_k(x)} w_i \,[\, y_i = c \,]` },
        { label: 'A neighbour\'s weight', tex: T`w_i = 1 \quad\text{or}\quad w_i = \dfrac{1}{d_i}`, note: 'One vote each, or closer counts more.' },
      ],
      figure: host => { host.innerHTML = figVote(); },
    },
    {
      kicker: 'Choosing k', title: 'Too small overfits, too big blurs',
      body: '<p><b>Small k</b> follows every wiggle, noise included: a boundary full of little islands. <b>Large k</b> averages over so many points that real structure is smoothed away.</p><p>Beware: with k = 1 a stored point is its own nearest neighbour, so accuracy on the training points is always 100%. <b>Leave-one-out</b> accuracy asks each point to be classified by all the others.</p>',
      formulas: [{ label: 'Leave-one-out accuracy', tex: T`\mathrm{LOO} = \tfrac{1}{n} \textstyle\sum_i \,[\, \hat y_{-i}(x_i) = y_i \,]`, note: 'ŷ₋ᵢ is the prediction made with point i left out of the memory.' }],
      figure: host => { host.innerHTML = figK(); },
    },
    {
      kicker: 'Features', title: 'Units decide who is near',
      body: '<p>Distance adds up the gaps in every feature, so a feature measured in big numbers drowns out one measured in small numbers. <b>Standardise</b> first: subtract the mean and divide by the spread.</p><p>An irrelevant feature adds distance without information. A <b>weight</b> turns it down, and a weight of 0 switches it off.</p>',
      formulas: [
        { label: 'Standardise a feature', tex: T`z_j = \dfrac{x_j - \mu_j}{\sigma_j}` },
        { label: 'Weighted distance', tex: T`d_w(x, x') = \sqrt{\textstyle\sum_j w_j^2 \,(x_j - x'_j)^2}` },
      ],
      figure: host => { host.innerHTML = figScale(); },
    },
    {
      kicker: 'The cost', title: 'Many features, a long memory',
      body: '<p>In many dimensions every point ends up about as far from every other, and "nearest" stops meaning much. This is the <b>curse of dimensionality</b>.</p><p>kNN also keeps all its data and compares every new point with all of it. Remembering fewer, well-chosen points saves memory and time.</p>',
      formulas: [{ label: 'Work for one prediction', tex: T`\text{work} \approx n \times d`, note: 'n stored points, d features: one distance to every stored point.' }],
      figure: host => { host.innerHTML = figCurse(); },
    },
    {
      kicker: 'Your turn', title: 'How the game works',
      body: '<p><b>Move over the plane</b> to ask the neighbours of any spot, or click to pin the question. The dashed ring just reaches the k-th neighbour, and the panel lists them nearest first and counts the vote.</p>' +
        '<p>Each level gives you different controls and a goal. Watch the <b>leave-one-out</b> guide, then test on <b>hidden points</b> when you are ready: you only get two looks.</p>' +
        '<p>Keys: <kbd>↑</kbd> <kbd>↓</kbd> change k, <kbd>V</kbd> vote, <kbd>S</kbd> scaling, <kbd>H</kbd> hint, <kbd>U</kbd> undo, <kbd>Esc</kbd> unpin.</p>',
    },
  ];

  root.KN_BRIEF = { pages: PAGES };
})(typeof window !== 'undefined' ? window : globalThis);
