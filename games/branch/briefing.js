/* Branch Out: the briefing. Five short pages: questions as cuts, Gini impurity, the gain of a cut, greedy limits, overfitting. */
(function (root) {
  'use strict';
  const T = String.raw;

  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const A = '#00a6d6', B = '#ec6842';
  const dotA = (x, y) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${A}" stroke="#081a31" stroke-width="1.2"/>`;
  const dotB = (x, y) => `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="2" fill="${B}" stroke="#081a31" stroke-width="1.2"/>`;
  /* a stacked bar: share of A and B */
  const mix = (x, y, w, a, b, h) => { const n = a + b || 1, wa = w * a / n; return `<rect x="${x}" y="${y}" width="${wa.toFixed(1)}" height="${h || 12}" rx="3" fill="${A}"/><rect x="${(x + wa).toFixed(1)}" y="${y}" width="${(w - wa).toFixed(1)}" height="${h || 12}" rx="3" fill="${B}"/>`; };
  const gini = (a, b) => { const n = a + b; return n ? 1 - ((a / n) ** 2 + (b / n) ** 2) : 0; };

  /* 1: a cut and its tree */
  const figCut = () => fig(440, 270,
    `<rect x="20" y="26" width="200" height="200" rx="6" class="bx"/><line x1="120" y1="26" x2="120" y2="226" class="ln ln--ok" stroke-dasharray="5 5"/>` +
    [[50, 70], [78, 112], [58, 150], [92, 190], [100, 84], [70, 205], [96, 140]].map(([x, y]) => dotA(x, y)).join('') +
    [[150, 58], [184, 100], [160, 150], [196, 186], [142, 206], [176, 70], [190, 140]].map(([x, y]) => dotB(x, y)).join('') +
    `<text x="120" y="248" text-anchor="middle" class="tl">x₁ ≤ 0 ?</text>` +
    `<path d="M330 66 C330 86 290 92 290 112 M330 66 C330 86 370 92 370 112" class="ln" fill="none"/>` +
    `<rect x="290" y="30" width="80" height="36" rx="8" class="bx bx--ok"/><text x="330" y="53" text-anchor="middle" class="tw">x₁ ≤ 0 ?</text>` +
    `<text x="302" y="94" class="tl">yes</text><text x="352" y="94" class="tl">no</text>` +
    `<rect x="256" y="112" width="68" height="34" rx="8" class="bx bx--live"/><text x="290" y="134" text-anchor="middle" class="tb">A</text>` +
    `<rect x="336" y="112" width="68" height="34" rx="8" class="bx bx--hot"/><text x="370" y="134" text-anchor="middle" class="tb">B</text>` +
    `<text x="330" y="190" text-anchor="middle" class="tl">each question is a line;</text><text x="330" y="208" text-anchor="middle" class="tl">each leaf is a region</text>`,
    'A scatter plot cut by a vertical line, and the tree with one question and two leaves');

  /* 2: Gini of three mixes */
  const figGini = () => {
    const rows = [[10, 0, 'pure'], [9, 1, 'mostly one class'], [5, 5, 'an even mix']];
    return fig(440, 250,
      rows.map(([a, b, note], i) => { const y = 44 + i * 64, g = gini(a, b); return `<text x="24" y="${y - 10}" class="tl">${a} A · ${b} B  ·  ${note}</text>${mix(24, y, 290, a, b, 16)}<text x="336" y="${y + 13}" class="tb">G = ${g.toFixed(2)}</text>`; }).join('') +
      `<text x="220" y="236" text-anchor="middle" class="tl">0 is pure · 0.5 is the worst a two-class region can be</text>`,
      'Three bars showing class mixes and their Gini impurity: pure is 0, a 9 to 1 mix is 0.18, an even mix is 0.5');
  };

  /* 3: the gain of a cut, worked */
  const figGain = () => {
    const gl = gini(5, 1), gp = gini(6, 6);
    return fig(440, 270,
      `<text x="220" y="24" text-anchor="middle" class="tl">before the cut: 6 A · 6 B</text>${mix(90, 32, 260, 6, 6, 16)}<text x="220" y="68" text-anchor="middle" class="tb">G = ${gp.toFixed(2)}</text>` +
      `<path d="M170 78 L110 112 M270 78 L330 112" class="ln" fill="none" marker-end="none"/>` +
      `<text x="110" y="132" text-anchor="middle" class="tl">left: 5 A · 1 B</text>${mix(40, 140, 140, 5, 1, 14)}<text x="110" y="176" text-anchor="middle" class="tb">G = ${gl.toFixed(2)}</text>` +
      `<text x="330" y="132" text-anchor="middle" class="tl">right: 1 A · 5 B</text>${mix(260, 140, 140, 1, 5, 14)}<text x="330" y="176" text-anchor="middle" class="tb">G = ${gl.toFixed(2)}</text>` +
      `<text x="220" y="214" text-anchor="middle" class="tw">weighted: 0.5 · ${gl.toFixed(2)} + 0.5 · ${gl.toFixed(2)} = ${gl.toFixed(2)}</text>` +
      `<text x="220" y="240" text-anchor="middle" class="tb tok">gain = ${gp.toFixed(2)} − ${gl.toFixed(2)} = ${(gp - gl).toFixed(2)}</text>`,
      'A worked example: a region with Gini 0.50 is split into two regions with Gini 0.28, a gain of 0.22');
  };

  /* 4: XOR */
  const figXor = () => fig(440, 270,
    `<rect x="70" y="20" width="220" height="220" rx="6" class="bx"/>` +
    [[110, 60], [140, 84], [100, 90], [244, 190], [220, 214], [260, 176]].map(([x, y]) => dotA(x, y)).join('') +
    [[250, 66], [224, 96], [262, 92], [114, 192], [140, 214], [96, 170]].map(([x, y]) => dotB(x, y)).join('') +
    `<line x1="180" y1="20" x2="180" y2="240" class="ln ln--warn" stroke-dasharray="5 5"/><line x1="70" y1="130" x2="290" y2="130" class="ln ln--warn" stroke-dasharray="5 5"/>` +
    `<text x="186" y="262" class="tl twarn">cut here: gain 0.00</text><text x="304" y="124" class="tl twarn">or here: gain 0.00</text>` +
    `<text x="304" y="170" class="tl">two cuts together</text><text x="304" y="188" class="tb tok">separate it perfectly</text>`,
    'Classes in opposite corners: any single cut leaves both sides an even mix, but two cuts separate them');

  /* 5: train against test */
  const figOver = () => {
    const xs = k => 50 + (k - 1) * 40, ys = v => 210 - (v - 0.5) * 360, tr = [0.62, 0.78, 0.86, 0.91, 0.95, 0.97, 0.99, 1, 1, 1], te = [0.6, 0.74, 0.8, 0.82, 0.8, 0.77, 0.74, 0.72, 0.7, 0.69];
    const path = a => a.map((v, i) => `${i ? 'L' : 'M'}${xs(i + 1)} ${ys(v)}`).join(' ');
    return fig(440, 270,
      [0.5, 0.75, 1].map(v => `<line x1="40" y1="${ys(v)}" x2="420" y2="${ys(v)}" stroke="rgba(170,195,225,.14)"/><text x="34" y="${ys(v) + 4}" text-anchor="end" class="tl">${Math.round(v * 100)}%</text>`).join('') +
      `<path d="${path(tr)}" fill="none" stroke="${A}" stroke-width="3.5" stroke-linecap="round"/><path d="${path(te)}" fill="none" stroke="${B}" stroke-width="2.4" stroke-dasharray="6 5"/>` +
      `<line x1="${xs(4)}" y1="26" x2="${xs(4)}" y2="228" stroke="rgba(108, 194, 74,.6)" stroke-dasharray="3 4"/><text x="${xs(4) + 6}" y="38" class="tl tok">best tree</text>` +
      `<text x="${xs(8)}" y="${ys(1) - 8}" class="tl tlive" text-anchor="middle">training</text><text x="${xs(8)}" y="${ys(0.7) + 22}" class="tl thot" text-anchor="middle">hidden test</text>` +
      `<text x="230" y="258" text-anchor="middle" class="tl">more leaves →</text>`,
      'Training accuracy keeps rising with more leaves while accuracy on hidden test points peaks and then falls');
  };

  const PAGES = [
    {
      kicker: 'The idea', title: 'A tree asks yes/no questions',
      body: '<p>A decision tree looks at one feature at a time and asks a question such as <b>x₁ ≤ 0 ?</b> Each question draws a line across the plane and splits the points in two.</p><p>Keep asking inside each part, and the plane is cut into regions. Each region, a <b>leaf</b>, predicts its majority class.</p>',
      formulas: [{ label: 'A split', tex: T`\begin{gathered} x_j \le t \;? \\ \text{yes: go left} \\ \text{no: go right} \end{gathered}` }],
      figure: host => { host.innerHTML = figCut(); },
    },
    {
      kicker: 'Measuring a mix', title: 'Gini impurity',
      body: '<p>How mixed is a region? <b>Gini impurity</b> answers with one number: 0 for a pure region, up to 0.5 for an even mix of two classes.</p>',
      formulas: [{ label: 'Gini impurity', tex: T`G = 1 - \sum_k p_k^2`, note: 'p_k is the share of class k in the region. For two classes, G = 1 − p_A² − p_B².' }],
      figure: host => { host.innerHTML = figGini(); },
    },
    {
      kicker: 'Choosing a cut', title: 'Pick the cut that purifies the most',
      body: '<p>After a cut, each side has its own impurity. Average them, weighting each side by how many points it holds. The drop from the impurity before is the <b>gain</b>.</p><p>The greedy algorithm tries every cut and takes the one with the largest gain.</p>',
      formulas: [
        { label: 'After the cut', tex: T`G_{\text{after}} = \dfrac{n_L}{n}\,G_L + \dfrac{n_R}{n}\,G_R` },
        { label: 'Gain', tex: T`\text{gain} = G_{\text{before}} - G_{\text{after}}` },
      ],
      figure: host => { host.innerHTML = figGain(); },
    },
    {
      kicker: 'Limits', title: 'Greedy looks one cut ahead, no further',
      body: '<p>Greedy takes the best cut <b>now</b>. When classes sit in opposite corners, every single cut leaves both sides an even mix, so every gain is zero and the algorithm has nothing to go on.</p><p>You can look further ahead than it can.</p>',
      figure: host => { host.innerHTML = figXor(); },
    },
    {
      kicker: 'Generalising', title: 'Fit the pattern, not the noise',
      body: '<p>A deep tree can carve a tiny box around every odd point and score 100% on the points it has seen. On points it has not seen, it does worse. That gap is <b>overfitting</b>.</p><p>Some levels are judged on hidden test points, with only a few looks. Prune what does not generalise.</p>',
      formulas: [{ label: 'The gap to watch', tex: T`\text{acc}_{\text{train}} - \text{acc}_{\text{test}}`, note: 'acc is accuracy. A small gap means the tree learned the pattern. A large one means it memorised.' }],
      figure: host => { host.innerHTML = figOver(); },
    },
    {
      kicker: 'Your turn', title: 'How the game works',
      body: '<p><b>Click the plane</b> to cut it. A cut is a straight line parallel to an axis, snapped to a position between two points. Pick <b>vertical</b> or <b>horizontal</b> under the tree.</p>' +
        '<p>Watch the bars: a good cut makes both sides purer. <b>Best cut</b> shows the greedy choice and counts as a hint.</p>' +
        '<p>Click a node in your tree to <b>prune</b> it. Keys: <kbd>X</kbd> vertical, <kbd>Y</kbd> horizontal, <kbd>U</kbd> undo, <kbd>H</kbd> best cut.</p>',
    },
  ];

  root.BR_BRIEF = { pages: PAGES };
})(typeof window !== 'undefined' ? window : globalThis);
