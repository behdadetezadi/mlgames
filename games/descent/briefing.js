/* Roll Downhill: the briefing. Five pages: the slope, the step, the learning rate (a demo to play with), two weights at once, valleys and noise. */
(function (root) {
  'use strict';
  const T = String.raw, el = PAI.el;
  const fig = (h, body, label) => `<svg class="fg" viewBox="0 0 440 ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const ball = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${(r || 8) + 7}" fill="#00a6d6" opacity=".3"/><circle cx="${x}" cy="${y}" r="${r || 8}" fill="#fff" stroke="#081a31" stroke-width="2"/>`;
  const line = (f, x0, x1, X, Y) => { let d = ''; for (let i = 0; i <= 80; i++) { const x = x0 + (x1 - x0) * i / 80; d += `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(f(x)).toFixed(1)}`; } return d; };

  /* 1: a slope under your feet */
  const figSlope = () => {
    const X = x => 30 + x * 38, Y = y => 220 - y * 13, f = x => 0.5 * (x - 5.4) ** 2 + 0.6;
    const x = 1.6, s = x - 5.4, p = d => `${X(x + d).toFixed(1)} ${Y(f(x) + s * d).toFixed(1)}`;
    return fig(270, `<path d="${line(f, 0.1, 10, X, Y)}" class="ln ln--live" style="stroke-width:3.4"/><path d="M${p(-0.9)}L${p(1.3)}" class="ln ln--hot" style="stroke-width:3"/>` +
      `<path d="M${X(x) + 34} ${Y(f(x)) - 4}q46 20 58 66" class="ln ln--ok" stroke-dasharray="5 6"/><path d="M${X(x) + 98} ${Y(f(x)) + 52}l-5 12l-10 -8" class="ln ln--ok"/>` + ball(X(x), Y(f(x))) +
      `<text x="${X(x) + 26}" y="${Y(f(x)) - 16}" class="tl thot">down is to the right</text><text x="${X(5.4)}" y="${Y(0.6) + 24}" text-anchor="middle" class="tl tok">lowest loss</text>` +
      '<path d="M20 252H424" class="ln ln--dim"/><text x="222" y="267" text-anchor="middle" class="tl">w, the number you can change →</text>', 'A ball on a curved slope, with the tangent line at the ball and an arrow pointing down towards the lowest point');
  };

  /* 2: one step, worked */
  const figStep = () => {
    const box = (x, w, top, big, cls) => `<rect x="${x}" y="70" width="${w}" height="74" rx="8" class="bx bx--${cls}"/><text x="${x + w / 2}" y="94" text-anchor="middle" class="tl">${top}</text><text x="${x + w / 2}" y="126" text-anchor="middle" class="tb" style="font-size:21px">${big}</text>`;
    return fig(250, box(20, 84, 'w now', '4', 'live') + '<text x="121" y="114" text-anchor="middle" class="tb">−</text>' + box(138, 84, 'η', '0.1', 'warn') + '<text x="239" y="114" text-anchor="middle" class="tb">×</text>' + box(256, 84, 'slope', '30', 'hot') +
      '<text x="357" y="114" text-anchor="middle" class="tb">=</text><text x="398" y="118" text-anchor="middle" class="tb tok" style="font-size:30px">1</text><text x="398" y="142" text-anchor="middle" class="tl">new w</text>' +
      '<text x="220" y="40" text-anchor="middle" class="tl">a positive slope: uphill is to the right, so go left</text><text x="220" y="184" text-anchor="middle" class="tw">4 − 0.1 × 30 = 4 − 3 = 1</text><text x="220" y="212" text-anchor="middle" class="tl">steep slope, big step · gentle slope, small step</text><text x="220" y="230" text-anchor="middle" class="tl">flat, no step at all</text>', 'A worked step: 4 minus 0.1 times 30 is 1');
  };

  /* 3: the demo. One slider, six steps, and the whole story of the learning rate */
  function demo(host) {
    const RATES = [0.05, 0.1, 0.3, 0.6, 1, 1.4, 1.8, 1.95, 2, 2.1, 2.3], X = x => 220 + x * 37, Y = y => 212 - y * 15.5, f = x => 0.5 * x * x, N = 8;
    host.innerHTML = '';
    const wrap = el('div', { class: 'demo' }), pic = el('div'), ctl = el('div', { class: 'demo__ctl' }), msg = el('p', { class: 'demo__msg', 'aria-live': 'polite' });
    const inp = el('input', { type: 'range', min: 0, max: RATES.length - 1, step: 1, value: 1, id: 'dmEta' }), out = el('output', { class: 'num', for: 'dmEta' }), lab = el('label', { for: 'dmEta' }, ['Learning rate η']); lab.append(out);
    ctl.append(lab, inp); wrap.append(pic, ctl, msg); host.append(wrap);
    /* the briefing uses the arrow keys to turn pages; on the slider they belong to the slider */
    const keep = e => { if (e.target === inp && /^Arrow/.test(e.key)) { e.stopImmediatePropagation(); if (e.type === 'keydown') { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1; inp.value = +inp.value + d; e.preventDefault(); start(); } } };
    window.addEventListener('keydown', keep, true);
    let timer = 0;
    function draw(eta, upto) {
      let x = -4.6, d = `M${X(x)} ${Y(f(x))}`, dots = '', cx = X(x), cy = Y(f(x)), gone = false;
      for (let i = 1; i <= upto && !gone; i++) { const n = x - eta * x, ax = X(x), ay = Y(f(x)), bx = X(n), by = Y(f(n)); d += `Q${(ax + bx) / 2} ${Math.min(ay, by) - 14 - Math.abs(bx - ax) * 0.12} ${bx} ${by}`; x = n; cx = bx; cy = by; dots += `<circle cx="${bx}" cy="${by}" r="3.4" fill="#ec6842"/>`; if (Math.abs(n) > 5.6) gone = true; }
      pic.innerHTML = `<svg class="fg" viewBox="0 0 440 236" style="display:block;width:100%;height:auto;border:1px solid var(--line-2);border-radius:4px;background:rgba(8,26,49,.6)" role="img" aria-label="A ball on a bowl after ${upto} steps with learning rate ${eta}"><path d="${line(f, -5.6, 5.6, X, Y)}" class="ln ln--live" style="stroke-width:3.2"/><path d="${d}" class="ln ln--hot"/>${dots}${gone ? `<text x="${clampX(cx)}" y="26" text-anchor="middle" class="tl thot">gone!</text>` : ball(cx, cy, 7)}<text x="220" y="22" text-anchor="middle" class="tl">step ${upto} of ${N}</text></svg>`;
      return gone;
    }
    const clampX = v => Math.min(410, Math.max(30, v));
    function say(e) { return e < 0.3 ? 'Creeping. Every step is safe and tiny.' : e < 1 ? 'Smooth. Most of the distance is gone after a few steps.' : e === 1 ? 'One step, straight to the bottom. Only possible because this bowl is so simple.' : e < 1.9 ? 'It overshoots and swings from side to side, but still settles.' : e < 2 ? 'It swings for a very long time.' : e === 2 ? 'It bounces between the same two spots for ever.' : 'Every swing is bigger than the last. This is divergence.'; }
    function start() { const e = RATES[+inp.value]; out.textContent = String(e); inp.setAttribute('aria-valuetext', String(e)); msg.textContent = say(e); clearInterval(timer); if (PAI.reduced) { draw(e, N); return; } let k = 0; draw(e, 0); timer = setInterval(() => { k++; if (draw(e, k) || k >= N) clearInterval(timer); }, 260); }
    inp.addEventListener('input', start); start();
    return () => { clearInterval(timer); window.removeEventListener('keydown', keep, true); };
  }

  /* 4: a round bowl and a canyon, both rolled with the engine */
  const figMaps = () => {
    const panel = (cx, a, b, eta, n, cap, cls) => {
      let r = '', x = -60, y = 52, d = `M${cx + x} ${112 + y}`; for (const s of [1, 0.76, 0.54, 0.34, 0.16]) r += `<ellipse cx="${cx}" cy="112" rx="${(s * 88 / Math.sqrt(a)).toFixed(1)}" ry="${(s * 88 / Math.sqrt(b)).toFixed(1)}" class="ct"/>`;
      for (let i = 0; i < n; i++) { x -= eta * a * x; y -= eta * b * y; d += `L${(cx + x).toFixed(1)} ${(112 + y).toFixed(1)}`; }
      return `<g clip-path="url(#bm${cx})">${r}</g><rect x="${cx - 92}" y="20" width="184" height="184" rx="6" class="bx" style="fill:none"/><path d="${d}" class="ln ln--hot" style="stroke-linejoin:round"/><circle cx="${cx - 60}" cy="164" r="5" fill="#fff"/><circle cx="${cx}" cy="112" r="4" fill="#6cc24a"/><text x="${cx}" y="226" text-anchor="middle" class="tl ${cls}">${cap}</text><clipPath id="bm${cx}"><rect x="${cx - 92}" y="20" width="184" height="184"/></clipPath>`;
    };
    return fig(262, panel(112, 0.06, 1, 1.86, 16, 'raw units: zigzag', 'thot') + panel(328, 1, 1, 0.4, 9, 'standardised: straight in', 'tok') + '<text x="220" y="252" text-anchor="middle" class="tl">seen from above · each ring joins points of equal loss</text>', 'Two maps seen from above. In a long canyon the path zigzags; in a round bowl it runs straight to the middle');
  };

  /* 5: two valleys */
  const figValleys = () => {
    const f = x => 60 + 0.9 * (x - 5.6) ** 2 * 2 - 70 * Math.exp(-((x - 2.4) ** 2) / 0.9) - 118 * Math.exp(-((x - 7.4) ** 2) / 1.6), X = x => 14 + x * 41, Y = y => 168 - y;
    return fig(270, `<path d="${line(f, 0.2, 10, X, Y)}" class="ln ln--live" style="stroke-width:3.4"/>` +
      `<path d="M${X(1.02)} ${Y(f(1.02)) - 10}C${X(1.7)} ${Y(f(2.4)) - 30} ${X(2.6)} ${Y(f(2.4)) - 20} ${X(3.3)} ${Y(f(3.4)) - 16}S${X(5.4)} ${Y(f(5)) - 34} ${X(6.9)} ${Y(f(6.9)) - 22}" class="ln ln--hot flow"/>` + ball(X(1), Y(f(1)) - 8) +
      `<text x="${X(2.4)}" y="${Y(f(2.4)) + 24}" text-anchor="middle" class="tl thot">a local minimum</text><text x="${X(7.4)}" y="${Y(f(7.4)) + 22}" text-anchor="middle" class="tl tok">the deepest valley</text>` +
      `<text x="${X(5)}" y="30" text-anchor="middle" class="tl">momentum carries the ball over the ridge</text>`, 'A curve with a shallow hollow and a deeper valley. A ball with momentum rolls through the first and reaches the second');
  };

  const PAGES = [
    { kicker: 'The idea', title: 'Down is the way the slope says',
      body: '<p>A model has numbers it can change, its <b>weights</b>. The <b>loss</b> says how wrong the model is. Put the two together and you get a landscape: every setting is a place, and its height is the loss.</p><p>Training means finding a low place, in fog. You cannot see the valley. You can only feel the <b>slope</b> where you stand, and step the other way.</p>',
      figure: h => { h.innerHTML = figSlope(); } },
    { kicker: 'One step', title: 'Slope times learning rate',
      body: '<p>The slope is multiplied by a small number, the <b>learning rate η</b> (eta), and subtracted. That is one step of <b>gradient descent</b>. Then you measure the slope again and repeat.</p>',
      formulas: [{ label: 'The step', tex: T`w_{\text{new}} = w - \eta \cdot \dfrac{\partial L}{\partial w}`, note: 'The fraction is the slope: how much the loss L rises when w grows a little.' }],
      figure: h => { h.innerHTML = figStep(); } },
    { kicker: 'Try it', title: 'How big a step?',
      body: '<p>Move the slider and watch eight steps. Too small, and the ball creeps. Too large, and it jumps over the valley and climbs out on the other side.</p><p>The limit depends on how sharply the valley bends, its <b>curvature</b>. In this bowl the curvature is 1.</p>',
      formulas: [{ label: 'The speed limit in a bowl', tex: T`\eta < \dfrac{2}{\text{curvature}}` }],
      figure: demo },
    { kicker: 'Many weights', title: 'A map instead of a curve',
      body: '<p>With two weights the landscape is a map, and the slope has two parts: the <b>gradient</b>. With a million weights nobody can draw it, but the step stays the same.</p><p>If one feature has much bigger numbers than another, the valley turns into a <b>canyon</b>. Dividing each feature by its spread (<b>standardising</b>) makes it round again.</p>',
      formulas: [{ label: 'Standardise', tex: T`x' = \dfrac{x - \text{average}}{\text{spread}}`, note: 'The spread is the standard deviation.' }],
      figure: h => { h.innerHTML = figMaps(); } },
    { kicker: 'Rough country', title: 'Hollows and noise',
      body: '<p>Real landscapes have hollows that are not the deepest. <b>Momentum β</b> lets each step keep part of the last one, so the ball can coast through.</p><p>Measuring the slope on all data is slow, so people use a handful of examples: a <b>mini-batch</b>. The steps get noisy, and a learning rate that <b>decays</b> calms them at the end.</p>',
      formulas: [{ label: 'Momentum', tex: T`\begin{gathered} v \leftarrow \beta v + \text{slope} \\ w \leftarrow w - \eta\, v \end{gathered}` }],
      figure: h => { h.innerHTML = figValleys(); } },
  ];
  root.DE_BRIEF = { pages: PAGES };
})(window);
