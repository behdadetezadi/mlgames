/* Find the Flock: the briefing. Five short pages: no labels, the two steps (with a demo you step through), how many groups, bad starts, what near means. */
(function (root) {
  'use strict';
  const T = String.raw, F = root.FL, COL = ['#00a6d6', '#ec6842', '#ffd15c'], NAVY = '#081a31';
  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  /* a dot in the shape of its group: 0 circle, 1 square, 2 triangle, -1 no group yet */
  const dot = (x, y, g, r) => { r = r || 5.5; const e = `stroke="${NAVY}" stroke-width="1.2"`; return g < 0 ? `<circle cx="${x}" cy="${y}" r="${r * 0.9}" fill="none" stroke="#9aa9bb" stroke-width="2"/>` : g === 0 ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${COL[0]}" ${e}/>` : g === 1 ? `<rect x="${x - r * 0.9}" y="${y - r * 0.9}" width="${r * 1.8}" height="${r * 1.8}" fill="${COL[1]}" ${e}/>` : `<path d="M${x} ${y - r * 1.25} L${x + r * 1.1} ${y + r * 0.65} L${x - r * 1.1} ${y + r * 0.65} Z" fill="${COL[2]}" ${e}/>`; };
  const big = (x, y, g) => `<g stroke="#fff" stroke-width="3">${dot(x, y, g, 11).replace(/stroke="#081a31" stroke-width="1.2"/, '')}</g>`;
  const cloud = (seed, n, cx, cy, s) => { const r = F.rngFor(seed); return Array.from({ length: n }, () => [Math.round(cx + s * r.normal()), Math.round(cy + s * r.normal())]); };

  const figIdea = () => { const c = [cloud('b1', 12, 64, 80, 17), cloud('b2', 11, 150, 178, 18), cloud('b3', 10, 158, 66, 15)]; const at = (dx, g) => c.map((q, i) => q.map(([x, y]) => dot(x + dx, y, g ? i : -1)).join('')).join('');
    return fig(440, 270, `<rect x="10" y="20" width="200" height="210" rx="6" class="bx"/><rect x="230" y="20" width="200" height="210" rx="6" class="bx bx--ok"/>${at(0, false)}${at(220, true)}<text x="110" y="254" text-anchor="middle" class="tl">what you get</text><text x="330" y="254" text-anchor="middle" class="tl tok">what you look for</text>`, 'The same points twice: first all grey, then sorted into three groups with their own colour and shape'); };

  /* the demo: press Next step and watch assign and move take turns */
  function demo(host) {
    const pts = [...cloud('d1', 13, 90, 70, 24), ...cloud('d2', 12, 330, 85, 26), ...cloud('d3', 13, 220, 190, 24)], start = [[300, 220], [340, 190], [380, 150]];
    host.innerHTML = '<div class="demo"><canvas width="880" height="500" role="img" aria-label="Points and three centres. The text below says what each step does."></canvas><div class="demo__ctl"><button class="btn btn--go btn--sm" type="button" data-step>Next step</button><button class="btn btn--sm" type="button" data-again>Start again</button></div><p class="demo__msg" aria-live="polite"></p></div>';
    const c = host.querySelector('canvas').getContext('2d'), msg = host.querySelector('.demo__msg'), btn = host.querySelector('[data-step]'); let C, L, show, turn, n, raf = 0, done;
    const shape = (x, y, g, r) => { c.beginPath(); if (g === 1) c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8); else if (g === 2) { c.moveTo(x, y - r * 1.25); c.lineTo(x + r * 1.1, y + r * 0.65); c.lineTo(x - r * 1.1, y + r * 0.65); c.closePath(); } else c.arc(x, y, r, 0, 7); };
    function draw() {
      c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 440, 250);
      if (L) pts.forEach((p, i) => { c.strokeStyle = COL[L[i]]; c.globalAlpha = 0.4; c.lineWidth = 1.2; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(show[L[i]][0], show[L[i]][1]); c.stroke(); }); c.globalAlpha = 1;
      pts.forEach((p, i) => { shape(p[0], p[1], L ? L[i] : 0, 5); if (L) { c.fillStyle = COL[L[i]]; c.fill(); c.strokeStyle = NAVY; c.lineWidth = 1.2; } else { c.strokeStyle = '#9aa9bb'; c.lineWidth = 2; } c.stroke(); });
      show.forEach((q, j) => { shape(q[0], q[1], j, 10); c.fillStyle = COL[j]; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); });
    }
    function reset() { cancelAnimationFrame(raf); C = show = start; L = null; turn = 'assign'; n = 0; done = false; btn.disabled = false; btn.textContent = 'Step 1: assign'; msg.innerHTML = 'Three centres in poor places. First step: every point joins its nearest centre.'; draw(); }
    function step() {
      if (done) return; cancelAnimationFrame(raf);
      if (turn === 'assign') { const L2 = F.assign(pts, C); if (F.same(L, L2)) { done = true; btn.disabled = true; msg.innerHTML = `<b>Settled</b> after ${n} rounds: no point changes its centre any more.`; draw(); return; } L = L2; show = C; turn = 'move'; msg.innerHTML = '<b>Assign.</b> Every point joined its nearest centre.'; btn.textContent = 'Step 2: move'; draw(); return; }
      const from = C, to = F.move(pts, L, C); C = to; turn = 'assign'; n++; msg.innerHTML = '<b>Move.</b> Every centre went to the average of its points. Some points are now closer to another centre.'; btn.textContent = 'Step 1: assign';
      if (root.PAI.reduced) { show = to; draw(); return; }
      const t0 = performance.now(); (function go(now) { const k = Math.min(1, Math.max(0, (now - t0) / 500)), e = 1 - (1 - k) ** 3; show = from.map((a, j) => a.map((v, d) => v + (to[j][d] - v) * e)); draw(); if (k < 1) raf = requestAnimationFrame(go); })(t0);
    }
    btn.addEventListener('click', step); host.querySelector('[data-again]').addEventListener('click', reset); reset();
    return () => cancelAnimationFrame(raf);
  }

  const figElbow = () => {
    const v = [1, 0.52, 0.31, 0.13, 0.105, 0.09, 0.075, 0.065], x = i => 56 + i * 50, y = u => 216 - u * 176;
    return fig(440, 270, [0, 0.5, 1].map(u => `<line x1="46" x2="424" y1="${y(u)}" y2="${y(u)}" stroke="rgba(170,195,225,.14)"/>`).join('') + `<path d="${v.map((u, i) => `${i ? 'L' : 'M'}${x(i)} ${y(u)}`).join(' ')}" class="ln ln--live" stroke-width="3"/>` + v.map((u, i) => `<circle cx="${x(i)}" cy="${y(u)}" r="${i === 3 ? 8 : 4.5}" class="mk ${i === 3 ? 'mk--ok' : 'mk--live'}"/><text x="${x(i)}" y="238" text-anchor="middle" class="tl">${i + 1}</text>`).join('') + `<text x="${x(3) + 6}" y="${y(0.13) - 40}" class="tb tok">the elbow</text><path d="M${x(3) + 22} ${y(0.13) - 34} L${x(3) + 5} ${y(0.13) - 11}" class="ln ln--ok"/><text x="16" y="30" class="tl">spread</text><text x="240" y="260" text-anchor="middle" class="tl">k, the number of groups</text>`, 'Spread falls steeply up to four groups and then flattens out: the bend at four is the elbow');
  };
  const figStuck = () => { const g = [cloud('s1', 9, 60, 76, 11), cloud('s2', 9, 128, 76, 11), cloud('s3', 12, 94, 184, 15)]; const side = (dx, lab, cs, cls, text) => `<rect x="${dx + 10}" y="20" width="200" height="210" rx="6" class="bx ${cls}"/>` + g.map((q, i) => q.map(([x, y]) => dot(x + dx + 16, y, lab(i, x), 5)).join('')).join('') + cs.map(([x, y, j]) => big(x + dx + 16, y, j)).join('') + `<text x="${dx + 110}" y="254" text-anchor="middle" class="tl">${text}</text>`;
    return fig(440, 270, side(0, (i, x) => (i < 2 ? 0 : x < 94 ? 1 : 2), [[94, 76, 0], [82, 184, 1], [107, 184, 2]], 'bx--hot', 'settled, and stuck') + side(220, i => i, [[60, 76, 0], [128, 76, 1], [94, 184, 2]], 'bx--ok', 'settled, and good'), 'Two results on the same points. Left: one centre covers two clumps while two centres share the third. Right: one centre per clump'); };
  const figUnits = () => { const p = [[0, 0], [1, 0.15], [0.12, 1], [0.95, 0.9], [0.1, 0.12], [0.86, 0.02], [0.02, 0.86], [1.05, 1.02]];
    return fig(440, 270, `<text x="70" y="26" text-anchor="middle" class="tl">raw units</text><rect x="62" y="40" width="16" height="186" rx="3" class="bx bx--hot"/>` + p.map(q => dot(66 + q[0] * 8, 56 + q[1] * 152, q[1] < 0.5 ? 0 : 1, 5)).join('') + `<text x="70" y="252" text-anchor="middle" class="tl thot">only trips count</text><path d="M126 130 L172 130 M164 123 L172 130 L164 137" class="ln ln--dim"/><text x="318" y="26" text-anchor="middle" class="tl">both standardised</text><rect x="222" y="40" width="192" height="186" rx="6" class="bx bx--ok"/>` + p.map(q => dot(244 + q[0] * 142, 58 + q[1] * 146, q[0] < 0.5 ? 0 : 1, 6)).join('') + `<text x="318" y="252" text-anchor="middle" class="tl tok">both count</text>`, 'The same eight points in raw units, squeezed into a thin column, and standardised, spread over a square'); };

  const PAGES = [
    { kicker: 'The idea', title: 'Groups that nobody labelled',
      body: '<p>In the games before this one, every example came with its answer: spam or not, benign or malignant. Here there are <b>no answers</b>, only points.</p><p><b>Clustering</b> asks a looser question: which points belong together? The best-known method is <b>k-means</b>. You choose how many groups, k, and it places one <b>centre</b> in each.</p>',
      figure: h => { h.innerHTML = figIdea(); } },
    { kicker: 'Try it', title: 'Two steps, over and over',
      body: '<p><b>Assign:</b> every point joins its nearest centre.</p><p><b>Move:</b> every centre goes to the average of its points.</p><p>Repeat until nothing changes. Step through it in the figure.</p>',
      formulas: [{ label: 'Assign point i', tex: T`c_i = \arg\min_j \,\lVert x_i - \mu_j \rVert^2` }, { label: 'Move centre j', tex: T`\mu_j = \frac{1}{n_j} \sum_{i:\, c_i = j} x_i`, note: 'x is a point, μ a centre, and n<sub>j</sub> the number of points in group j.' }], figure: demo },
    { kicker: 'How good, how many', title: 'Spread, and the elbow',
      body: '<p>The <b>spread</b> is the average squared distance from a point to its own centre. Neither step can ever raise it.</p><p>But more centres lower it too, whether the groups are real or not. So to choose k, look for the <b>elbow</b>: where one more centre stops helping much.</p>',
      formulas: [{ label: 'Spread', tex: T`J = \frac{1}{n} \sum_{i=1}^{n} \lVert x_i - \mu_{c_i} \rVert^2`, note: 'Textbooks often leave out 1/n and call the sum inertia.' }, { label: 'Silhouette of a point', tex: T`s = \frac{b - a}{\max(a,\, b)}`, note: 'a: average distance to its own group. b: to the nearest other group.' }], figure: h => { h.innerHTML = figElbow(); } },
    { kicker: 'Limits', title: 'Settled does not mean good',
      body: '<p>k-means only takes steps that help right away. From an unlucky start it settles in a spot that no single step can improve, a <b>local optimum</b>.</p><p>The cure is a better start: several tries, or starting centres that are spread out (<b>k-means++</b>).</p>',
      formulas: [{ label: 'k-means++: chance of the next start', tex: T`P(x) = \frac{D(x)^2}{\sum_{x'} D(x')^2}`, note: 'D is the distance to the closest centre chosen so far, so far-away points are favoured.' }], figure: h => { h.innerHTML = figStuck(); } },
    { kicker: 'Your job', title: 'You decide what “near” means',
      body: '<p>k-means only sees numbers. Measure one thing in kilometres and another in hundreds of trips, and the big numbers decide everything. <b>Standardising</b> gives each measurement the same say.</p><p>And if “near” does not match the groups you see, you can measure something else.</p>',
      formulas: [{ label: 'Standardise', tex: T`z = \frac{x - \text{mean}}{\text{standard deviation}}` }], figure: h => { h.innerHTML = figUnits(); } },
  ];
  root.FL_BRIEF = { pages: PAGES };
})(typeof window !== 'undefined' ? window : globalThis);
