/* Trace the Net: the briefing. Six short pages: the four moves, each with its formula and a figure. */
(function (root) {
  'use strict';
  const T = String.raw;

  const defs = () => `<defs>${['live', 'hot', 'ok', 'dim'].map(c => `<marker id="m-${c}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5 z" class="mk mk--${c}"/></marker>`).join('')}</defs>`;
  const ar = (x1, y1, x2, y2, c, flow) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="ln ln--${c}${flow ? ' flow' : ''}" marker-end="url(#m-${c})"/>`;
  const box = (x, y, w, h, title, sub, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" class="bx bx--${c}"/><text x="${x + w / 2}" y="${y + h / 2 - (sub ? 3 : -5)}" text-anchor="middle" class="tb">${title}</text>${sub ? `<text x="${x + w / 2}" y="${y + h / 2 + 15}" text-anchor="middle" class="tl">${sub}</text>` : ''}`;
  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${defs()}${body}</svg>`;

  /* 1: the loop */
  const figLoop = () => fig(440, 300,
    box(24, 40, 150, 56, 'Forward', 'prediction', 'live') + box(266, 40, 150, 56, 'Loss', 'how wrong', 'live') +
    box(266, 204, 150, 56, 'Backward', 'who is to blame', 'hot') + box(24, 204, 150, 56, 'Update', 'step downhill', 'ok') +
    ar(176, 68, 262, 68, 'live', true) + ar(341, 98, 341, 200, 'hot', true) + ar(262, 232, 178, 232, 'ok', true) + ar(99, 200, 99, 100, 'ok', true) +
    `<text x="220" y="156" text-anchor="middle" class="tb">repeat</text><text x="220" y="176" text-anchor="middle" class="tl">until the loss is small</text>`,
    'The loop: forward, loss, backward, update, and back to forward');

  /* 2: one neuron */
  const figNeuron = () => fig(460, 250,
    `<circle cx="46" cy="140" r="26" class="bx bx--live"/><text x="46" y="146" text-anchor="middle" class="tb">x</text>` +
    ar(74, 140, 132, 140, 'live', true) + `<text x="103" y="128" text-anchor="middle" class="tw">× w</text>` +
    `<circle cx="178" cy="140" r="44" class="bx bx--live"/><text x="178" y="136" text-anchor="middle" class="tb">Σ</text><text x="178" y="156" text-anchor="middle" class="tl">sum</text>` +
    `<line x1="178" y1="40" x2="178" y2="94" class="ln ln--warn" marker-end="url(#m-dim)"/><text x="178" y="30" text-anchor="middle" class="tw">+ b</text>` +
    ar(224, 140, 282, 140, 'live', true) + `<text x="253" y="128" text-anchor="middle" class="tl">z</text>` +
    `<rect x="286" y="112" width="74" height="56" rx="10" class="bx bx--live"/><text x="323" y="146" text-anchor="middle" class="tb">f(z)</text>` +
    ar(362, 140, 400, 140, 'live', true) + `<circle cx="424" cy="140" r="26" class="bx bx--ok"/><text x="424" y="146" text-anchor="middle" class="tb">ŷ</text>` +
    `<text x="230" y="222" text-anchor="middle" class="tl">weight scales the input · bias shifts the sum · f may squash it</text>`,
    'One neuron: the input is scaled by a weight, a bias is added, an activation squashes the sum into the prediction');

  /* 3: the loss bowl */
  const figLoss = () => {
    const pts = []; for (let x = -2.2; x <= 2.21; x += 0.1) pts.push(`${(220 + x * 78).toFixed(1)},${(262 - 0.5 * x * x * 40).toFixed(1)}`);
    return fig(440, 300,
      `<line x1="40" y1="58" x2="400" y2="58" class="ln ln--dim"/>` +
      `<line x1="220" y1="44" x2="220" y2="72" class="ln ln--ok"/><text x="220" y="36" text-anchor="middle" class="tl tok">target y</text>` +
      `<circle cx="344" cy="58" r="7" fill="var(--live)"/><text x="344" y="86" text-anchor="middle" class="tl tlive">prediction ŷ</text>` +
      `<path d="M226 50 H338" class="ln ln--hot" marker-end="url(#m-hot)" transform="translate(0,16)"/><text x="283" y="38" text-anchor="middle" class="tw thot">error ŷ − y</text>` +
      `<polyline points="${pts.join(' ')}" class="ln ln--dim" style="stroke:var(--chalk-2)"/>` +
      `<circle cx="${220 + 1.6 * 78}" cy="${262 - 0.5 * 1.6 * 1.6 * 40}" r="7" fill="var(--hot)"/>` +
      `<line x1="220" y1="262" x2="220" y2="150" class="ln ln--dim" stroke-dasharray="3 5"/>` +
      `<text x="220" y="288" text-anchor="middle" class="tl">loss L: zero at ŷ = y, growing with the square of the error</text>`,
      'The loss is a bowl: zero when the prediction equals the target, rising as the error grows');
  };

  /* 4: the chain */
  const figChain = () => {
    const xs = [60, 170, 280, 390], names = ['w', 'z', 'ŷ', 'L'], loc = ['∂z/∂w', '∂ŷ/∂z', '∂L/∂ŷ'];
    return fig(460, 230,
      xs.map((x, i) => `<circle cx="${x}" cy="84" r="27" class="bx bx--${i === 3 ? 'hot' : 'live'}"/><text x="${x}" y="90" text-anchor="middle" class="tb">${names[i]}</text>`).join('') +
      [0, 1, 2].map(i => ar(xs[i] + 30, 62, xs[i + 1] - 30, 62, 'live', true)).join('') +
      [0, 1, 2].map(i => ar(xs[i + 1] - 30, 110, xs[i] + 30, 110, 'hot', true) + `<text x="${(xs[i] + xs[i + 1]) / 2}" y="136" text-anchor="middle" class="tw thot">${loc[i]}</text>`).join('') +
      `<text x="230" y="186" text-anchor="middle" class="tl">forward values travel right · blame travels left</text>` +
      `<text x="230" y="208" text-anchor="middle" class="tw">∂L/∂w = ∂L/∂ŷ · ∂ŷ/∂z · ∂z/∂w</text>`,
      'The chain from the weight w to the loss L: z, the prediction, then the loss. Each link has a local derivative.');
  };

  /* 5: stepping downhill */
  const figStep = () => {
    const f = x => 250 - 0.0034 * (x - 230) * (x - 230), pts = []; for (let x = 40; x <= 420; x += 10) pts.push(`${x},${f(x).toFixed(1)}`);
    const a = 96, b = 150, c = 192, d = 218;
    return fig(440, 300,
      `<polyline points="${pts.join(' ')}" class="ln" style="stroke:var(--chalk-2)"/>` +
      [a, b, c, d].map((x, i) => `<circle cx="${x}" cy="${f(x)}" r="${i ? 5 : 8}" fill="${i ? 'var(--ok)' : 'var(--hot)'}" opacity="${i ? 0.9 : 1}"/>`).join('') +
      [[a, b], [b, c], [c, d]].map(([p, q]) => `<path d="M${p + 6} ${f(p) - 14} Q${(p + q) / 2} ${f(p) - 38} ${q - 4} ${f(q) - 14}" class="ln ln--ok" marker-end="url(#m-ok)"/>`).join('') +
      `<line x1="${a - 46}" y1="${f(a) - 0.0034 * 2 * (a - 230) * -46}" x2="${a + 46}" y2="${f(a) - 0.0034 * 2 * (a - 230) * 46}" class="ln ln--hot" stroke-dasharray="4 5"/>` +
      `<text x="${a - 4}" y="${f(a) + 28}" text-anchor="middle" class="tw thot">slope ∂L/∂w</text>` +
      `<text x="230" y="60" text-anchor="middle" class="tb">w ← w − η · ∂L/∂w</text>` +
      `<text x="230" y="82" text-anchor="middle" class="tl">each step goes against the slope, scaled by η</text>` +
      `<text x="220" y="288" text-anchor="middle" class="tl">the loss, as a function of one weight</text>`,
      'A loss curve with a ball stepping down the slope in small steps');
  };

  /* 6: the console, as it will look */
  const figConsole = () => fig(440, 330,
    `<rect x="40" y="14" width="360" height="302" rx="10" class="bx"/>` +
    `<rect x="58" y="30" width="78" height="22" rx="11" class="bx bx--live"/><text x="97" y="45" text-anchor="middle" class="tl tlive">FORWARD</text><text x="382" y="45" text-anchor="end" class="tl">1 / 7</text>` +
    `<text x="58" y="82" class="tb">Prediction ŷ</text>` +
    `<rect x="58" y="94" width="324" height="44" rx="6" class="bx"/><text x="220" y="122" text-anchor="middle" class="tw">ŷ = w · x + b</text>` +
    `<text x="58" y="162" class="tl">AMOUNTS</text>` +
    [['w', '0.5'], ['x', '2'], ['b', '0.1']].map(([k, v], i) => `<rect x="${58 + i * 82}" y="172" width="74" height="26" rx="13" class="bx"/><text x="${68 + i * 82}" y="189" class="tw">${k}</text><text x="${126 + i * 82}" y="189" text-anchor="end" class="tw twarn">${v}</text>`).join('') +
    `<text x="58" y="236" class="tw">ŷ =</text><line x1="92" y1="240" x2="262" y2="240" class="ln ln--live"/><text x="98" y="234" class="tw twarn">1.1</text>` +
    `<rect x="290" y="218" width="92" height="30" rx="5" fill="var(--ok)"/><text x="336" y="238" text-anchor="middle" class="tb" style="fill:var(--bp-950)">Check</text>` +
    `<text x="58" y="278" class="tw tok">✓ Right. A weight scales its input.</text><text x="58" y="300" class="tl">type a number or 0.5*2 + 0.1</text>`,
    'The panel: the step, the general formula, the amounts to plug in, an answer box');

  const PAGES = [
    {
      kicker: 'The loop', title: 'Training is four moves, repeated',
      body: '<p>A neural network is a chain of small calculations. To teach it, we run the same four moves again and again.</p>' +
        '<p><b>Forward</b> computes a prediction. <b>Loss</b> says how wrong it was. <b>Backward</b> works out how much each parameter is to blame. <b>Update</b> nudges every parameter to be a little less wrong.</p>',
      figure: host => { host.innerHTML = figLoop(); },
    },
    {
      kicker: 'Move 1 · Forward', title: 'Compute the prediction',
      body: '<p>A neuron scales each input by a <b>weight</b>, adds the results, and adds a <b>bias</b>. The total is <b>z</b>. An <b>activation function</b> may then squash it into the neuron\'s output <b>a</b>.</p>',
      formulas: [
        { label: 'Weighted sum', tex: T`z = \sum_i w_i\,a_i + b` },
        { label: 'Activation', tex: T`a = f(z)`, note: 'f is the identity for a linear neuron, and σ, tanh or ReLU otherwise.' },
      ],
      figure: host => { host.innerHTML = figNeuron(); },
    },
    {
      kicker: 'Move 2 · Loss', title: 'Measure how wrong it is',
      body: '<p>The loss is one number: zero for a perfect prediction, larger the further the prediction <b>ŷ</b> is from the target <b>y</b>. Squaring counts errors in both directions, and the ½ keeps the next step tidy.</p>',
      formulas: [{ label: 'Loss', tex: T`L = \tfrac12\,(\hat y - y)^2` }],
      figure: host => { host.innerHTML = figLoss(); },
    },
    {
      kicker: 'Move 3 · Backward', title: 'Send the blame backward',
      body: '<p>If this weight changed a little, how much would the loss change? The <b>chain rule</b> answers by multiplying the small effects along the path from the weight to the loss.</p>' +
        '<p>Each neuron does one small job, so the whole answer is built from a few local rules.</p>',
      formulas: [
        { label: 'Chain rule', tex: T`\dfrac{\partial L}{\partial w} = \dfrac{\partial L}{\partial \hat y}\cdot\dfrac{\partial \hat y}{\partial z}\cdot\dfrac{\partial z}{\partial w}` },
        { label: 'Local rules', tex: T`\begin{gathered} \dfrac{\partial L}{\partial \hat y} = \hat y - y \\[4pt] \dfrac{\partial z}{\partial w} = a_{\text{in}},\quad \dfrac{\partial z}{\partial b} = 1 \end{gathered}` },
      ],
      figure: host => { host.innerHTML = figChain(); },
    },
    {
      kicker: 'Move 4 · Update', title: 'Step downhill',
      body: '<p>The gradient points uphill, so every parameter moves the opposite way, by a step scaled with the <b>learning rate η</b>. Then run forward again: the loss should be lower.</p>',
      formulas: [{ label: 'Update', tex: T`w \leftarrow w - \eta\,\dfrac{\partial L}{\partial w}`, note: 'The same rule updates every weight and every bias.' }],
      figure: host => { host.innerHTML = figStep(); },
    },
    {
      kicker: 'Your turn', title: 'How the game works',
      body: '<p>Each step asks for one number. The panel shows the <b>general formula</b> and the <b>amounts</b> it needs. Plug the amounts in, work out the arithmetic and press <b>Enter</b>.</p>' +
        '<p>You can type an expression such as <b>0.5*2 + 0.1</b>. A camera follows the part of the network each step is about.</p>' +
        '<p>The <b>Tutorial</b> level shows everything, including the numbers plugged in. From level 1 the help fades, and hints cost stars.</p>',
      figure: host => { host.innerHTML = figConsole(); },
    },
  ];

  root.BP_BRIEF = { pages: PAGES };
})(typeof window !== 'undefined' ? window : globalThis);
