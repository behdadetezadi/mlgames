/* Ask Around: the game. */
(function () {
  'use strict';
  const { $, $$, el, sleep, clamp } = PAI;
  const { LEVELS, dataFor } = window.KLV, K = window.KN;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.append(n); return n; };

  const D = {
    plane: $('#plane'), inspect: $('#inspect'), banner: $('#banner'),
    lvName: $('#lvName'), lvConcept: $('#lvConcept'), goalText: $('#goalText'), levelLabel: $('#levelLabel'),
    stat: [$('#stat1'), $('#stat2')],
    lev: { k: $('[data-lever="k"]'), vote: $('[data-lever="vote"]'), std: $('[data-lever="std"]'), w2: $('[data-lever="w2"]'), keep: $('[data-lever="keep"]') },
    kRange: $('#kRange'), kOut: $('#kOut'), kUp: $('#kUp'), kDown: $('#kDown'), kMark: $('#kMark'), wRange: $('#wRange'), wOut: $('#wOut'), wMark: $('#wMark'),
    btnHint: $('#btnHint'), hintLbl: $('#hintLbl'), btnUndo: $('#btnUndo'), btnAsk: $('#btnAsk'), btnSubmit: $('#btnSubmit'), submitLbl: $('#submitLbl'),
    legendTest: $('.legend__test'), legendDrop: $('.legend__drop'), legA: $('#legA'), legB: $('#legB'), todo: $('#todo'), reads: $('#reads'), readsList: $('#readsList'),
  };

  /* the plot sits in a 640 x 640 viewBox; P is its rectangle for the current level */
  const BOX = { l: 52, t: 14, s: 570 };
  let P = null;
  const X = x => P.l + (x - S.lv.view.x0) / (S.lv.view.x1 - S.lv.view.x0) * P.w;
  const Y = y => P.t + (S.lv.view.y1 - y) / (S.lv.view.y1 - S.lv.view.y0) * P.h;
  const toWorld = (px, py) => { const v = S.lv.view; return { x: v.x0 + (px - P.l) / P.w * (v.x1 - v.x0), y: v.y1 - (py - P.t) / P.h * (v.y1 - v.y0) }; };
  const inside = w => { const v = S.lv.view; return w && w.x >= v.x0 && w.x <= v.x1 && w.y >= v.y0 && w.y <= v.y1; };
  const dia = (x, y, r) => `M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z`;

  const S = { idx: 0, lv: null, train: [], test: [], mystery: [], params: null, keep: new Set(), hist: [], probe: null, pinned: false, sel: -1, solved: {}, mistakes: 0, hint: null, hints: 0, looks: 0, revealed: false, done: false, model: null, ref: [], loo: null, cover: null, regionImg: null, raf: 0, fast: false, arithOpen: false, dotEls: [], mqEls: [], bot: null, did: {} };
  const L = {};
  const rc = document.createElement('canvas'), rctx = rc.getContext('2d');

  /* ------------------------------------------------------------ progress */

  const prog = {
    get() { return PAI.progress.get('knn'); },
    level(id) { return (this.get().levels || {})[id]; },
    set(id, d) { PAI.progress.merge('knn', { levels: Object.assign({}, this.get().levels, { [id]: d }) }); },
    unlocked() { if (PAI.unlockAll()) return LEVELS.length; let n = 1; while (n < LEVELS.length && this.level(LEVELS[n - 1].id)) n++; return n; },
  };

  const pct = v => Math.round(v * 100) + '%';
  const f2 = v => (+v).toFixed(2);
  const fmtD = d => (d >= 1000 ? Math.round(d).toLocaleString('en-GB') : d >= 100 ? d.toFixed(1) : d.toFixed(3));
  const coord = p => (S.lv.coord ? S.lv.coord(p.x, p.y) : `(${f2(p.x)}, ${f2(p.y)})`);
  const letter = c => (c ? 'B' : 'A');
  /* the case gives the two classes real names; letter() stays for CSS classes */
  const nm = c => { const n = S.lv && S.lv.case && S.lv.case.names; return n ? n[c] : letter(c); };
  const grp = c => { const p = S.lv && S.lv.case && S.lv.case.plural; return p ? p[c] : `class ${letter(c)}`; };

  /* ------------------------------------------------------------ the plane */

  function buildPlane() {
    const lv = S.lv, v = lv.view, svg = D.plane, spanX = v.x1 - v.x0, spanY = v.y1 - v.y0;
    let w = BOX.s, h = BOX.s;
    if (!lv.unequal) { const u = BOX.s / Math.max(spanX, spanY); w = spanX * u; h = spanY * u; }
    P = { l: BOX.l + (BOX.s - w) / 2, t: BOX.t + (BOX.s - h) / 2, w, h };
    svg.textContent = ''; svg.classList.toggle('is-keep', lv.mode === 'keep');
    const defs = sv('defs', null, svg), cp = sv('clipPath', { id: 'plotClip' }, defs);
    sv('rect', { x: P.l, y: P.t, width: P.w, height: P.h }, cp);
    ['grid', 'regions', 'ring', 'links', 'pts', 'test', 'mystery', 'probe', 'hint', 'axes'].forEach(k => (L[k] = sv('g', { class: 'L-' + k }, svg)));
    ['regions', 'ring', 'links', 'probe'].forEach(k => L[k].setAttribute('clip-path', 'url(#plotClip)'));
    S.regionImg = sv('image', { class: 'regimg', x: P.l, y: P.t, width: P.w, height: P.h, preserveAspectRatio: 'none' }, L.regions);
    lv.ticks.x.forEach(t => {
      sv('line', { class: 'grid-line' + (t === 0 ? ' grid-line--major' : ''), x1: X(t), y1: P.t, x2: X(t), y2: P.t + P.h }, L.grid);
      const tx = sv('text', { class: 'axis-t', x: X(t), y: P.t + P.h + 16, 'text-anchor': 'middle' }, L.axes); tx.textContent = lv.fmt.x(t);
    });
    lv.ticks.y.forEach(t => {
      sv('line', { class: 'grid-line' + (t === 0 ? ' grid-line--major' : ''), x1: P.l, y1: Y(t), x2: P.l + P.w, y2: Y(t) }, L.grid);
      const ty = sv('text', { class: 'axis-t', x: P.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, L.axes); ty.textContent = lv.fmt.y(t);
    });
    sv('rect', { class: 'frame', x: P.l, y: P.t, width: P.w, height: P.h }, L.axes);
    const nx = sv('text', { class: 'axis-n', x: P.l + P.w / 2, y: P.t + P.h + 36, 'text-anchor': 'middle' }, L.axes); nx.textContent = lv.labels.x;
    const yx = lv.unequal ? 12 : Math.max(14, P.l - 40), ny = sv('text', { class: 'axis-n', x: yx, y: P.t + P.h / 2, 'text-anchor': 'middle', transform: `rotate(-90 ${yx} ${P.t + P.h / 2})` }, L.axes); ny.textContent = lv.labels.y;
    S.dotEls = S.train.map(p => (p.c
      ? sv('rect', { class: 'dot dot--B', x: X(p.x) - 5.5, y: Y(p.y) - 5.5, width: 11, height: 11, rx: 2 }, L.pts)
      : sv('circle', { class: 'dot dot--A', cx: X(p.x), cy: Y(p.y), r: 6 }, L.pts)));
    S.mqEls = S.mystery.map((q, i) => {
      const g = sv('g', { class: 'mq', 'data-i': i }, L.mystery);
      sv('path', { class: 'mq__d', d: dia(X(q.x), Y(q.y), 10) }, g);
      const t = sv('text', { class: 'mq__t', x: X(q.x), y: Y(q.y) + 4 }, g); t.textContent = '?';
      return g;
    });
  }

  /* what the memory would call at every spot, painted as a faint wash under the points */
  function paintRegions() {
    S.raf = 0;
    if (S.lv.mode === 'calls' && !S.done) { S.regionImg.removeAttribute('href'); return; }      // the vote is yours to count, so the answer is not painted on the map
    const res = S.fast ? 56 : 128, u = res / Math.max(P.w, P.h), nx = Math.max(8, Math.round(P.w * u)), ny = Math.max(8, Math.round(P.h * u));
    const g = K.grid(S.ref, S.model, S.lv.view, nx, ny);
    rc.width = nx; rc.height = ny;
    const img = rctx.createImageData(nx, ny), d = img.data;
    if (!g.empty) {
      for (let i = 0; i < nx * ny; i++) {
        const m = Math.abs(g.margin[i]), o = i * 4;
        if (g.label[i]) { d[o] = 236; d[o + 1] = 104; d[o + 2] = 66; } else { d[o] = 0; d[o + 1] = 166; d[o + 2] = 214; }
        d[o + 3] = Math.round(255 * (0.05 + 0.11 * m));
      }
    }
    rctx.putImageData(img, 0, 0);
    S.regionImg.setAttribute('href', rc.toDataURL());
  }
  function scheduleRegions(fast) {
    S.fast = fast;
    if (!fast) { if (S.raf) cancelAnimationFrame(S.raf); paintRegions(); return; }
    if (!S.raf) S.raf = requestAnimationFrame(paintRegions);
  }

  function markDots() {
    const lv = S.lv, wrong = new Set(lv.mode === 'tune' ? S.loo.wrong : lv.mode === 'keep' ? S.cover.wrong : []);
    S.train.forEach((p, i) => {
      const e = S.dotEls[i], kept = lv.mode !== 'keep' || S.keep.has(p.id);
      e.classList.toggle('is-bad', wrong.has(p.id) && lv.mode !== 'keep');
      e.classList.toggle('is-dropped', !kept);
      e.classList.toggle('is-kept', lv.mode === 'keep' && kept);
    });
  }

  /* ------------------------------------------------------------ what to do, and how to read the plot */

  /* [text, flag]: a step is ticked when its flag has happened (several flags with |). The first unticked step is the one to do now. */
  const TASKS = {
    1: [['Click a <b>?</b> on the plot to ask its 3 nearest neighbours', 'ask'], ['Count how many of the 3 are each kind, then press the winning button', 'call'], ['Do the same for all 6 question marks', 'done']],
    2: [['Move the mouse over the plot. The dashed ring holds the <b>k</b> nearest points, and they vote', 'ask'], ['Drag <b>k</b> and watch the shading change: a small k makes islands, a large k blurs everything', 'k'], ['Press <b>Test</b> when the practice score is high. You get 2 tries on hidden points', 'test']],
    3: [['Click a spot and read the distances: income in pounds dwarfs age in years', 'ask'], ['Switch to <b>Standardised</b> so both features count equally', 'std'], ['Raise the practice score to the goal', 'done']],
    4: [['Hover over the plot: the neighbours it picks are far apart in hours of use', 'ask'], ['Drag the <b>ID weight</b> toward 0 to switch that column off', 'w'], ['Raise the practice score to the goal', 'done']],
    5: [['Hover over a fraud square: most of its neighbours are legit, so it loses the vote', 'ask'], ['Lower <b>k</b>, or choose <b>Closer counts more</b>, so a nearby fraud can win', 'k|vote'], ['Press <b>Test</b>: you need the accuracy and the share of fraud found. 2 tries', 'test']],
    6: [['Click a point to <b>remember</b> it. Click it again to forget it', 'keep'], ['Stay within 12 points. Stuck? Press <b>Best point</b>', 'hint'], ['Press <b>Test</b> to check your memory on hidden points', 'test']],
    7: [['Hover over a few points and read the distances: texture, the bigger number, decides everything', 'ask'], ['Switch to <b>Standardised</b>, then try different values of <b>k</b>', 'std'], ['Press <b>Test</b>: 90% right and 80% of the malignant cases found', 'test']],
  };
  const did = flag => { if (S.did[flag]) return; S.did[flag] = true; renderTask(); };
  function renderTask() {
    const steps = TASKS[S.lv.id] || [], ok = f => f.split('|').some(x => (x === 'done' ? S.done : !!S.did[x]));
    let cur = -1; steps.forEach(([, f], i) => { if (cur < 0 && !ok(f)) cur = i; });
    D.todo.innerHTML = steps.map(([t, f], i) => `<li class="${ok(f) ? 'is-done' : i === cur ? 'is-now' : ''}"><i aria-hidden="true">${ok(f) ? '✓' : i + 1}</i><span>${t}</span></li>`).join('');
  }

  /* a legend for the plot, matched to what this level shows */
  function renderReads() {
    const lv = S.lv, m = lv.mode, a = nm(0), b = nm(1);
    const sw = c => `<i class="sw sw--${c}" aria-hidden="true"></i>`;
    const items = [];
    items.push([sw('a') + sw('b'), `<b>Dots and squares</b> are examples we already know: ${a} and ${b}.`]);
    if (m === 'calls') {
      items.push([sw('q'), `<b>A ? </b> is a new case with no answer yet. Click it to see who its neighbours are.`]);
      items.push([sw('ring'), `<b>The dashed ring</b> holds its 3 nearest examples. They vote.`]);
    } else {
      items.push([sw('wash'), `<b>The shaded background</b> is what the model would answer if a new point landed there: blue means ${a}, orange means ${b}. A deeper shade means it is more sure.`]);
      items.push([sw('ring'), `<b>The dashed ring</b> (move the mouse over the plot) holds the ${lv.levers.k && lv.levers.k.fixed ? lv.start.k : 'k'} nearest examples to the pointer. They vote.`]);
      if (m === 'tune') items.push([sw('bad'), `<b>A white outline</b> marks an example the model gets wrong when it is judged by all the others.`]);
      if (m === 'keep') items.push([sw('drop'), `<b>A faded dot</b> is forgotten: the model no longer remembers it.`]);
      if (lv.goal.on === 'test') items.push([sw('test'), `<b>Hollow diamonds</b> are the hidden test cases. They appear when you press Test.`]);
    }
    D.readsList.innerHTML = items.map(([s2, t]) => `<li><span class="reads__sw">${s2}</span><span>${t}</span></li>`).join('');
  }

  /* ------------------------------------------------------------ the numbers beside the plane */

  function setStat(i, o) {
    const n = D.stat[i], bar = $('.bar', n), fill = $('.bar i', n), goal = $('.bar u', n), dots = $('.dots', n), val = $('b', n);
    $('.label', n).textContent = o.label; $('.stat__sub', n).textContent = o.sub || ''; val.textContent = o.value;
    val.classList.toggle('is-ok', !!o.ok); val.classList.toggle('is-bad', !!o.bad);
    bar.hidden = o.bar == null;
    if (o.bar != null) { fill.style.width = pct(o.bar); fill.classList.toggle('is-ok', !!o.ok); goal.hidden = o.goal == null; if (o.goal != null) goal.style.left = pct(o.goal); }
    if (dots) { dots.hidden = !o.dots; if (o.dots) { dots.innerHTML = ''; o.dots.forEach(c => dots.append(el('i', { class: c }))); } }
  }

  function renderStats() {
    const lv = S.lv, g = lv.goal;
    if (lv.mode === 'calls') {
      const n = Object.keys(S.solved).length;
      setStat(0, { label: 'Calls right', sub: 'neighbours decide', value: `${n} / ${g.total}`, bar: n / g.total, ok: n === g.total });
      setStat(1, { label: 'Mistakes', value: String(S.mistakes), bad: S.mistakes > 0 });
    } else if (lv.mode === 'keep') {
      const n = S.keep.size, cap = g.maxKeep, acc = S.cover.acc, dots = [];
      for (let i = 0; i < Math.max(cap, n); i++) dots.push(i >= cap ? 'over' : i < n ? 'on' : '');
      setStat(0, { label: 'Fits all the points', sub: 'what your memory would answer', value: pct(acc), bar: acc, goal: g.acc, ok: acc >= g.acc && n <= cap });
      setStat(1, { label: 'Memory', sub: 'points remembered', value: `${n} / ${cap}`, bad: n > cap, ok: n > 0 && n <= cap, dots });
    } else {
      const e = S.loo;
      if (g.on === 'loo') {
        setStat(0, { label: 'Practice score', sub: 'each point judged by all the others', value: pct(e.acc), bar: e.acc, goal: g.acc, ok: e.acc >= g.acc });
        setStat(1, { label: 'Misses', sub: 'points it gets wrong', value: `${e.wrong.length} of ${e.n}` });
      } else {
        setStat(0, { label: 'Practice score', sub: 'your guide: each point judged by the others', value: pct(e.acc), bar: e.acc });
        if (g.recall != null) setStat(1, { label: `${nm(1)} found`, sub: 'in the practice score', value: `${e.hit[1]} of ${e.cnt[1]}`, bar: e.recall[1], goal: g.recall, ok: e.recall[1] >= g.recall });
        else setStat(1, { label: 'Test tries left', sub: 'each look at hidden points uses one', value: `${S.looks} of ${S.lv.submits}` });
      }
    }
    D.btnUndo.disabled = S.hist.length < 2 || S.done || S.lv.mode === 'calls';
  }

  /* ------------------------------------------------------------ the question: neighbours, ring and vote */

  const defaultHint = () => {
    const m = S.lv.mode, k = S.params ? S.params.k : '';
    const keys = m === 'calls' ? ' No mouse? Tab to the plot and use the arrow keys to step between the <b>?</b> points.' : m === 'keep' ? ' No mouse? Tab to the plot, step between points with the arrow keys, and press Enter to remember or forget one.' : ' No mouse? Tab to the plot and move the question with the arrow keys.';
    return (m === 'calls' ? 'Click a <b>?</b> on the plot. You will see its 3 nearest examples, how far away each one is, and the vote.' : m === 'keep' ? 'Move the mouse over the plot to see what your memory would answer there. Click a point to remember it or forget it.' : `Move the mouse over the plot. The <b>${k} nearest</b> examples to the pointer will be listed here, nearest first, with their vote. Click to pin the question.`) + keys;
  };
  const inspectEmpty = msg => { D.inspect.innerHTML = `<p class="empty">${msg || defaultHint()}</p>`; };

  function arithmetic(q, r) {
    const m = S.model, n = r.neigh[0], dx = q.x - n.p.x, dy = q.y - n.p.y, ax = dx * m.s[0], ay = dy * m.s[1], scaled = Math.abs(m.s[0] - 1) > 1e-9 || Math.abs(m.s[1] - 1) > 1e-9;
    const sf = v => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-GB') : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2));
    const sc = (v, s) => (Math.abs(s - 1) > 1e-9 ? ` × ${s >= 0.1 ? s.toFixed(3) : s.toExponential(2)} = ${sf(v * s)}` : '');
    const lines = [
      `<p>Nearest point: ${coord(n.p)}</p>`,
      `<p>Δx₁ = ${sf(q.x)} − ${sf(n.p.x)} = ${sf(dx)}${sc(dx, m.s[0])}</p>`,
      `<p>Δx₂ = ${sf(q.y)} − ${sf(n.p.y)} = ${sf(dy)}${sc(dy, m.s[1])}</p>`,
      m.p === 1 ? `<p>d = |${sf(ax)}| + |${sf(ay)}| = <b>${fmtD(n.d)}</b></p>` : `<p>d = √(${sf(ax)}² + ${sf(ay)}²) = <b>${fmtD(n.d)}</b></p>`,
    ];
    if (scaled) lines.push('<p>Each difference is multiplied by its feature\'s scale before it is squared.</p>');
    if (m.vote === 'inverse') lines.push(`<p>Its vote: 1 / ${fmtD(n.d)} = <b>${(1 / Math.max(n.d, 1e-9)).toFixed(3)}</b></p>`);
    return lines.join('');
  }

  function pollHtml(q, r, reveal, title) {
    const m = S.model, k = r.neigh.length, rad = r.radius || 1;
    if (!k) return `<p class="empty">Nothing is remembered yet, so there is nobody to ask. Click a point to remember it.</p>`;
    const rows = r.neigh.slice(0, 5).map((n, i) => `<li><span class="nb__rank">${i + 1}</span><span class="nb__cls nb__cls--${letter(n.p.c)}" title="class ${letter(n.p.c)}"></span><span class="nb__bar"><i style="width:${Math.max(6, n.d / rad * 100).toFixed(0)}%"></i></span><span class="nb__d num">${fmtD(n.d)}</span></li>`).join('');
    const more = k > 5 ? `<p class="nb__more">… and ${k - 5} more, out to ${fmtD(r.radius)}</p>` : '';
    const inv = m.vote === 'inverse', wa = r.w[0], wb = r.w[1], tot = (wa + wb) || 1;
    const tally = reveal ? `<div class="tally"><div class="tally__bar" aria-hidden="true"><i class="a" style="width:${(wa / tot * 100).toFixed(1)}%"></i><i class="b" style="width:${(wb / tot * 100).toFixed(1)}%"></i></div>
      <div class="tally__txt">${inv ? `<span class="a">${nm(0)} ${wa.toFixed(2)}</span><span class="b">${nm(1)} ${wb.toFixed(2)}</span>` : `<span class="a">${nm(0)} ${r.n[0]}</span><span class="b">${nm(1)} ${r.n[1]}</span>`}</div>
      <div class="verdict">→ ${nm(r.label)}<small>${inv ? 'votes of 1 / distance' : `${Math.max(r.n[0], r.n[1])} of ${k} votes`}</small></div></div>
      <details class="arith"${S.arithOpen ? ' open' : ''}><summary>Show the arithmetic</summary><div class="arith__body">${arithmetic(q, r)}</div></details>` : '';
    return `<div class="askline"><span>${title || 'Question'} <b>${coord(q)}</b></span><span class="askline__k">${k} nearest, nearest first</span></div><ol class="nbrs">${rows}</ol>${more}${tally}`;
  }

  function drawRing(q, rad) {
    const m = S.model, v = S.lv.view, ux = P.w / (v.x1 - v.x0), uy = P.h / (v.y1 - v.y0), cx = X(q.x), cy = Y(q.y);
    const rx = m.s[0] > 1e-6 ? rad / m.s[0] * ux : Infinity, ry = m.s[1] > 1e-6 ? rad / m.s[1] * uy : Infinity;
    if (!isFinite(rx) && !isFinite(ry)) return;
    if (!isFinite(rx)) sv('rect', { class: 'ring', x: P.l - 2, y: cy - ry, width: P.w + 4, height: ry * 2 }, L.ring);
    else if (!isFinite(ry)) sv('rect', { class: 'ring', x: cx - rx, y: P.t - 2, width: rx * 2, height: P.h + 4 }, L.ring);
    else if (m.p === 1) sv('path', { class: 'ring', d: `M${cx} ${cy - ry} L${cx + rx} ${cy} L${cx} ${cy + ry} L${cx - rx} ${cy} Z` }, L.ring);
    else sv('ellipse', { class: 'ring', cx, cy, rx, ry }, L.ring);
  }

  function renderProbe() {
    L.ring.textContent = ''; L.links.textContent = ''; L.probe.textContent = '';
    S.mqEls.forEach((g, i) => { g.classList.toggle('is-sel', i === S.sel); });
    const q = S.probe;
    if (!q) { if (!S.hint) inspectEmpty(); return; }
    const r = K.predict(S.ref, q, S.model);
    if (r.neigh.length) {
      drawRing(q, r.radius);
      if (r.neigh.length <= 9) r.neigh.forEach((n, i) => sv('line', { class: 'link' + (i === 0 ? ' link--first' : ''), x1: X(q.x), y1: Y(q.y), x2: X(n.p.x), y2: Y(n.p.y) }, L.links));
      r.neigh.forEach((n, i) => {
        sv('circle', { class: 'nbhl', cx: X(n.p.x), cy: Y(n.p.y), r: 9.5 }, L.links);
        if (r.neigh.length <= 5) { const t = sv('text', { class: 'rank', x: X(n.p.x), y: Y(n.p.y) - 13 }, L.links); t.textContent = i + 1; }
      });
    }
    const hidden = S.lv.mode === 'calls' && !(S.sel >= 0 && S.solved[S.sel] != null);      // in the by-hand level the answer is never painted for you
    const lab = r.neigh.length ? r.label : 0;
    if (!hidden && r.neigh.length) sv('path', { class: 'probe probe--' + letter(lab), d: dia(X(q.x), Y(q.y), 8.5) }, L.probe); else sv('path', { class: 'probe', fill: 'rgba(234,243,255,.2)', d: dia(X(q.x), Y(q.y), 8.5) }, L.probe);
    S.last = r;
    if (S.hint && S.lv.mode !== 'keep') S.hint = null;
    if (S.lv.mode === 'calls' && S.sel >= 0) {
      const done = S.solved[S.sel] != null;
      D.inspect.innerHTML = pollHtml(q, r, done, `Point ${S.sel + 1} of ${S.mystery.length}`) + (done
        ? `<p class="note note--ok">Called ${nm(S.solved[S.sel])}: correct.</p>`
        : `<div class="call"><span class="call__q">Which class wins the vote?</span><button class="btn" data-call="0" type="button">${nm(0)}</button><button class="btn" data-call="1" type="button">${nm(1)}</button></div>`);
    } else D.inspect.innerHTML = pollHtml(q, r, S.lv.mode !== 'calls', S.pinned ? 'Pinned question' : 'Question');
  }

  function setProbe(q, pin) {
    if (q) did('ask');
    S.probe = q; if (pin != null) S.pinned = pin;
    if (!q) { S.pinned = false; S.sel = -1; }
    renderProbe();
  }

  /* ------------------------------------------------------------ the controls */

  const snap = () => ({ params: Object.assign({}, S.params), keep: [...S.keep] });
  function restore(s) { S.params = Object.assign({}, s.params); S.keep = new Set(s.keep); }
  function pushSnap() { S.hist.push(snap()); }

  function markAt(mark, input, f) {
    const lever = input.closest('.lever'), a = lever.getBoundingClientRect(), b = input.getBoundingClientRect();
    mark.style.left = `${b.left - a.left + 8 + (b.width - 16) * clamp(f, 0, 1)}px`; mark.hidden = false;
  }
  function clearHintMarks() {
    D.kMark.hidden = true; D.wMark.hidden = true;
    $$('.toolbar .seg button.is-hint').forEach(b => b.classList.remove('is-hint'));
  }

  function renderControls() {
    const lv = S.lv, p = S.params, kc = lv.levers.k;
    D.kRange.value = p.k; D.kOut.textContent = p.k; D.wRange.value = p.w2; D.wOut.textContent = (+p.w2).toFixed(2);
    D.kDown.disabled = p.k <= kc.min; D.kUp.disabled = p.k >= kc.max;
    $$('[data-vote]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.vote === p.vote)));
    $$('[data-std]').forEach(b => b.setAttribute('aria-checked', String((b.dataset.std === '1') === !!p.std)));
  }

  function refresh(fast) {
    const lv = S.lv, p = S.params;
    S.ref = lv.mode === 'keep' ? S.train.filter(q => S.keep.has(q.id)) : S.train;
    S.model = K.modelFrom(S.train, { k: p.k, vote: p.vote, std: p.std, w: [1, p.w2] });
    if (lv.mode === 'tune') S.loo = K.evaluate(S.train, S.train, S.model, true);
    if (lv.mode === 'keep') S.cover = S.ref.length ? K.evaluate(S.ref, S.train, S.model, false) : { acc: 0, wrong: [], n: S.train.length };
    scheduleRegions(!!fast);
    markDots(); renderStats(); renderControls(); renderProbe(); renderTest();
  }

  function commit() {
    pushSnap(); refresh(false); PAI.sfx.tick(); checkGoal();
  }
  function setK(k) { S.params.k = clamp(k, S.lv.levers.k.min, S.lv.levers.k.max); clearHintMarks(); did('k'); }
  function undo() {
    if (S.hist.length < 2 || S.done) return;
    S.hist.pop(); restore(S.hist[S.hist.length - 1]); clearHintMarks(); S.hint = null; PAI.sfx.flip(); refresh(false);
  }

  function toggleKeep(p) {
    if (S.done) return;
    did('keep');
    if (S.keep.has(p.id)) S.keep.delete(p.id); else S.keep.add(p.id);
    S.hint = null; L.hint.textContent = ''; commit();
  }

  /* ------------------------------------------------------------ hints */

  function showHint() {
    const lv = S.lv, g = lv.goal;
    if (S.done || lv.mode === 'calls') return;
    did('hint');
    if (lv.mode === 'keep') {
      if (!S.bot) S.bot = K.greedyKeep(S.train, g.maxKeep);
      const next = S.bot.find(id => !S.keep.has(id));
      S.hints++; PAI.sfx.unlock(); L.hint.textContent = '';
      if (next == null) { S.hint = { done: true }; D.inspect.innerHTML = `<p class="empty">You already remember every point the bot would pick. Forget any others to stay inside the budget.</p><p class="note">Hints used: ${S.hints}</p>`; return; }
      const p = S.train.find(q => q.id === next);
      sv('circle', { class: 'hint-ring', cx: X(p.x), cy: Y(p.y), r: 15 }, L.hint);
      const lab = sv('text', { class: 'hint-label', x: X(p.x) + 20, y: Y(p.y) - 14 }, L.hint); lab.textContent = 'remember this';
      S.hint = { id: next };
      D.inspect.innerHTML = `<p class="empty">The best next point to remember is ringed: it is the one that fixes the most of the points your memory gets wrong.</p><p class="note">Hints used: ${S.hints}</p>`;
      return;
    }
    const score = g.recall != null ? (st => Math.min(st.acc - g.acc, st.recall[1] - g.recall)) : null;
    const r = K.search(S.train, lv.space, score), p = r.best.params, st = r.best.st;
    S.hints++; PAI.sfx.unlock(); S.hint = { params: p, st };
    clearHintMarks();
    if (lv.levers.k && !lv.levers.k.fixed) markAt(D.kMark, D.kRange, (p.k - lv.levers.k.min) / (lv.levers.k.max - lv.levers.k.min));
    if (lv.levers.w2) markAt(D.wMark, D.wRange, p.w[1]);
    if (lv.levers.vote) $(`[data-vote="${p.vote}"]`).classList.add('is-hint');
    if (lv.levers.std) $(`[data-std="${p.std ? 1 : 0}"]`).classList.add('is-hint');
    const bits = [];
    if (lv.levers.k && !lv.levers.k.fixed) bits.push(`k = <b>${p.k}</b>`);
    if (lv.levers.vote) bits.push(p.vote === 'inverse' ? '<b>closer counts more</b>' : '<b>one vote each</b>');
    if (lv.levers.std) bits.push(p.std ? '<b>standardised</b>' : '<b>raw units</b>');
    if (lv.levers.w2) bits.push(`x₂ weight <b>${(+p.w[1]).toFixed(2)}</b>`);
    const out = g.recall != null ? ` It finds ${st.hit[1]} of the ${st.cnt[1]} ${grp(1)} and gets ${pct(st.acc)} right.` : ` Leaving each point out, it gets ${pct(st.acc)} right.`;
    D.inspect.innerHTML = `<div class="askline"><span>Best by leave-one-out</span></div><p class="empty" style="color:var(--fg-2)">${bits.join(' · ')}.${out}</p><p class="note">Hints used: ${S.hints}. The marker sits under the control to move.</p>`;
  }

  /* ------------------------------------------------------------ calls (level 1) */

  function call(c) {
    if (S.done || S.sel < 0 || S.solved[S.sel] != null) return;
    const q = S.mystery[S.sel], r = K.predict(S.ref, q, S.model);
    did('call');
    if (c === r.label) {
      S.solved[S.sel] = c; PAI.sfx.ok();
      const g = S.mqEls[S.sel]; g.classList.add('is-done', 'mq--' + letter(c)); $('.mq__t', g).textContent = '✓';
      renderProbe(); renderStats();
      if (Object.keys(S.solved).length === S.mystery.length) finish(true);
    } else {
      S.mistakes++; PAI.sfx.bad(); renderStats();
      const box = $('.call', D.inspect); if (box) { box.classList.remove('is-shaking'); void box.offsetWidth; box.classList.add('is-shaking'); }
      let note = $('.note--bad', D.inspect); if (!note) { note = el('p', { class: 'note note--bad' }); D.inspect.append(note); }
      note.textContent = 'That is not what the neighbours say. Count each side again.';
    }
  }

  /* ------------------------------------------------------------ test, goal, results */

  function renderTest() {
    L.test.textContent = '';
    if (!S.revealed) return;
    S.test.forEach(p => {
      const ok = K.predict(S.ref, p, S.model).label === p.c;
      sv('path', { class: `tdot tdot--${letter(p.c)}${ok ? '' : ' is-bad'}`, d: dia(X(p.x), Y(p.y), 6.6) }, L.test);
    });
  }
  function revealTest() { S.revealed = true; D.legendTest.hidden = false; renderTest(); }

  const testEval = () => (S.ref.length ? K.evaluate(S.ref, S.test, S.model, false) : { acc: 0, recall: [0, 0], hit: [0, 0], cnt: [0, 0], wrong: [], n: S.test.length });
  const meets = e => { const g = S.lv.goal; return e.acc >= g.acc - 1e-9 && (g.recall == null || e.recall[1] >= g.recall - 1e-9); };

  function checkGoal() {
    const lv = S.lv, g = lv.goal;
    if (S.done || lv.mode !== 'tune' || g.on !== 'loo') return;
    if (meets(S.loo)) finish(true);
  }

  function banner(label, sub, color) {
    D.banner.innerHTML = ''; if (PAI.reduced) return;
    const w = el('div', null, [el('span', { text: label }), el('small', { text: sub || '' })]);
    w.firstChild.style.setProperty('--bn', `var(--${color || 'chalk'})`); D.banner.append(w);
    setTimeout(() => { if (D.banner.firstChild === w) D.banner.innerHTML = ''; }, 2000);
  }

  function submit() {
    const lv = S.lv, g = lv.goal;
    if (S.done || g.on !== 'test') return;
    if (lv.mode === 'keep' && S.keep.size === 0) { PAI.ui.toast('Remember some points first.'); return; }
    did('test'); S.looks--; revealTest();
    const e = testEval(), over = lv.mode === 'keep' && S.keep.size > g.maxKeep, ok = meets(e) && !over;
    PAI.sfx[ok ? 'ok' : 'bad']();
    renderStats();
    if (ok) return finish(true, e);
    if (S.looks <= 0) return finish(false, e);
    setSubmitLabel('Test again', 'Again', `${S.looks} left`);
    const why = over ? `That is ${S.keep.size} points; the budget is ${g.maxKeep}.` : g.recall != null && e.acc >= g.acc ? `It finds ${e.hit[1]} of ${e.cnt[1]} ${grp(1)}; you need ${pct(g.recall)}.` : `The goal is ${pct(g.acc)}${g.recall != null ? ` with ${pct(g.recall)} of the ${grp(1)} found` : ''}.`;
    banner(pct(e.acc), 'on the hidden test points', 'hot');
    D.inspect.innerHTML = `<p class="empty"><b>${pct(e.acc)}</b> on the hidden test points${g.recall != null ? `, finding ${e.hit[1]} of ${e.cnt[1]} ${grp(1)}` : ''}. ${why} Change the model and try once more. Each look at the test points makes it a worse test, which is why you only get ${lv.submits}.</p>`;
  }

  function curveSvg(rows, kNow, kmax) {
    const W = 420, H = 176, pl = 38, pr = 12, pt = 12, pb = 26;
    const xs = k => pl + ((k - 1) / Math.max(1, kmax - 1)) * (W - pl - pr), lo = 0.3, ys = v => pt + (1 - (clamp(v, lo, 1) - lo) / (1 - lo)) * (H - pt - pb);
    let g = '';
    [0.5, 0.75, 1].forEach(v => { g += `<line x1="${pl}" y1="${ys(v)}" x2="${W - pr}" y2="${ys(v)}" stroke="rgba(170,195,225,.15)"/><text x="${pl - 6}" y="${ys(v) + 3}" text-anchor="end">${Math.round(v * 100)}%</text>`; });
    const step = kmax > 20 ? 5 : 2;
    for (let k = 1; k <= kmax; k += (k === 1 ? step - 1 : step)) g += `<text x="${xs(k)}" y="${H - 8}" text-anchor="middle">${k}</text>`;
    const path = key => rows.map((r, i) => `${i ? 'L' : 'M'}${xs(r.k).toFixed(1)} ${ys(r[key]).toFixed(1)}`).join(' ');
    g += `<line x1="${xs(kNow)}" y1="${pt}" x2="${xs(kNow)}" y2="${H - pb}" stroke="rgba(108, 194, 74,.6)" stroke-dasharray="3 4"/>`;
    g += `<path d="${path('resub')}" fill="none" stroke="#00a6d6" stroke-width="3" stroke-linecap="round"/><path d="${path('loo')}" fill="none" stroke="#6cc24a" stroke-width="2.6" stroke-linecap="round"/><path d="${path('test')}" fill="none" stroke="#ec6842" stroke-width="2.4" stroke-dasharray="6 5"/>`;
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Accuracy for every k: on the training points counting themselves, leaving each one out, and on the hidden test points">${g}</svg>`;
  }

  function learnText(ctx) {
    const lv = ctx.lv, p = ctx.p, pc = pct;
    switch (lv.id) {
      case 1: return `<b>That is the whole algorithm.</b> To label a new point, measure its distance to every stored point, take the ${p.k} closest and count their votes. There is nothing else to learn: the data is the model.`;
      case 2: return `<b>Why k = 1 looked so good.</b> On the points it had already seen, k = 1 scores ${pc(ctx.rows[0].resub)}, because every point is its own nearest neighbour. Leaving each point out it managed ${pc(ctx.rows[0].loo)}, and on the hidden points ${pc(ctx.rows[0].test)}. Your k = ${p.k} got ${pc(ctx.test.acc)}. Push k too high and the vote reaches across to the wrong corner.`;
      case 3: return `<b>Units decide who is near.</b> Left raw, income swamped age and leave-one-out accuracy was ${pc(ctx.raw.acc)}. Standardised, both features count equally: ${pc(ctx.std.acc)}. Always put features on a common scale before using distances.`;
      case 4: return `<b>A useless feature still adds distance.</b> With the weight on x₂ at 1, leave-one-out accuracy was ${pc(ctx.w1.acc)}. At ${(+p.w2).toFixed(2)} it is ${pc(ctx.loo.acc)}. Real data can have dozens of irrelevant features, which is why kNN needs feature selection or weights.`;
      case 5: return `<b>Equal votes forget the rare class.</b> With only ${ctx.cnt} fraud cases in the training set, a vote of ${ctx.k0} neighbours could never go to fraud, so it vanished (${pc(ctx.start.recall[1])} found). Your model finds ${pc(ctx.test.recall[1])} of the fraud. Fewer neighbours, or votes weighted by distance, give a rare class a chance.`;
      case 7: return `<b>Units and stakes.</b> Left raw, texture swamped the other feature and the model found only ${pc(ctx.rawT.recall[1])} of the malignant cases (${pc(ctx.rawT.acc)} right). Standardised it finds ${pc(ctx.test.recall[1])} (${pc(ctx.test.acc)} right). On real patients, recall on the dangerous class matters as much as accuracy.`;
      default: return `<b>Less can be enough.</b> Your ${ctx.keepN} remembered points score ${pc(ctx.test.acc)} on the hidden points; remembering all ${ctx.trainN} scores ${pc(ctx.all.acc)}. Every extra stored point costs memory and makes every prediction slower, and the ones deep inside a cluster add nothing.`;
    }
  }

  function finish(success, tEval) {
    S.done = true; renderTask(); revealTest(); renderStats(); scheduleRegions(false);
    const lv = S.lv, g = lv.goal, p = S.params;
    const test = tEval || testEval(), loo = lv.mode === 'keep' ? S.cover : S.loo;
    const ctx = { test, loo, lv, p: Object.assign({}, p), keepN: S.keep.size, trainN: S.train.length, idx: S.idx };
    let rows = null, bot = null;
    if (lv.mode === 'tune' && !lv.levers.k.fixed) {
      const kmax = lv.levers.k.max, resub = K.curve(S.train, S.train, S.model, kmax, false), looc = K.curve(S.train, S.train, S.model, kmax, true), te = K.curve(S.train, S.test, S.model, kmax, false);
      rows = resub.map((v, i) => ({ k: i + 1, resub: v, loo: looc[i], test: te[i] }));
    }
    ctx.rows = rows;
    if (lv.id === 7) ctx.rawT = K.evaluate(S.train, S.test, K.modelFrom(S.train, { k: p.k, vote: p.vote, std: false }), false);
    if (lv.id === 3) { const ev = std => K.evaluate(S.train, S.train, K.modelFrom(S.train, { k: p.k, vote: p.vote, std }), true); ctx.raw = ev(false); ctx.std = ev(true); }
    if (lv.id === 4) ctx.w1 = K.evaluate(S.train, S.train, K.modelFrom(S.train, { k: p.k, w: [1, 1] }), true);
    if (lv.id === 5) { ctx.start = K.evaluate(S.train, S.test, K.modelFrom(S.train, { k: lv.start.k, vote: lv.start.vote }), false); ctx.k0 = lv.start.k; ctx.cnt = S.train.filter(q => q.c).length; }
    if (lv.mode === 'keep') {
      ctx.all = K.evaluate(S.train, S.test, S.model, false);
      const ids = K.greedyKeep(S.train, g.maxKeep), ref = S.train.filter(q => ids.includes(q.id)); bot = K.evaluate(ref, S.test, S.model, false);
    }
    const looksUsed = lv.submits - S.looks;
    let stars = 0;
    if (success) {
      if (lv.mode === 'calls') stars = S.mistakes === 0 ? 3 : S.mistakes <= 2 ? 2 : 1;
      else if (lv.mode === 'keep') stars = S.keep.size <= lv.par.keep ? (S.hints <= 1 ? 3 : 2) : (S.hints <= 1 ? 2 : 1);
      else if (g.on === 'loo') stars = S.hints === 0 ? 3 : S.hints === 1 ? 2 : 1;
      else stars = S.hints === 0 && looksUsed <= 1 ? 3 : S.hints <= 1 ? 2 : 1;
      const prev = prog.level(lv.id); prog.set(lv.id, { stars: Math.max(stars, prev ? prev.stars : 0) });
    }
    const hasNext = ctx.idx + 1 < LEVELS.length;
    if (success) { PAI.sfx.win(); const r = D.plane.getBoundingClientRect(); PAI.ui.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 50, speed: 9 }); banner('Solved', lv.mode === 'calls' ? `${S.mistakes} mistake${S.mistakes === 1 ? '' : 's'}` : `${pct(test.acc)} on test`, 'ok'); } else PAI.sfx.lose();
    const nums = [];
    if (lv.mode === 'calls') nums.push(['Calls', `${Object.keys(S.solved).length}/${S.mystery.length}`], ['Mistakes', String(S.mistakes)]);
    else {
      nums.push([lv.mode === 'keep' ? 'Fits all points' : 'Leave-one-out', pct(loo.acc), 'c-train'], ['Hidden test', pct(test.acc), 'c-test']);
      if (g.recall != null) nums.push([`${nm(1)} found`, `${test.hit[1]}/${test.cnt[1]}`]);
      if (lv.mode === 'keep') nums.push(['Remembered', `${S.keep.size}/${g.maxKeep}`], ['Bot, same budget', pct(bot.acc)]);
    }
    const goalTxt = lv.mode === 'calls' ? '' : `<p>The goal was ${pct(g.acc)}${g.recall != null ? ` with ${pct(g.recall)} of the ${grp(1)} found` : ''} on the ${g.on === 'test' ? 'hidden test points' : 'training points, leaving each one out'}${g.maxKeep ? `, with at most ${g.maxKeep} points remembered` : ''}.</p>`;
    sleep(success ? 1300 : 300).then(() => {
      if (S.lv !== lv || !S.done) return;          // the player has already moved on
      PAI.ui.modal({
        title: success ? (stars === 3 ? 'Neatly done.' : 'Solved.') : 'Not this time.',
        html: `<div class="result">
          ${success ? `<div>${PAI.ui.starsHtml(stars)}</div>` : goalTxt}
          <div class="result__nums">${nums.map(([l, v, c]) => `<div><span class="label">${l}</span><b${c ? ` class="${c}"` : ''}>${v}</b></div>`).join('')}</div>
          ${g.on === 'test' && lv.mode !== 'keep' ? `<p class="stakes">On ${test.n} new ${lv.case.noun}: <b>${test.cnt[1] - test.hit[1]}</b> ${nm(1)} missed, <b>${test.cnt[0] - test.hit[0]}</b> ${nm(0)} wrongly flagged as ${nm(1)}.</p>` : ''}
          ${rows ? `<div><p class="label" style="margin-bottom:8px">Accuracy for every k, with your other settings</p>${curveSvg(rows, p.k, lv.levers.k.max)}<p class="label" style="margin-top:6px"><span style="color:#00a6d6">━ training, counting itself</span> &nbsp; <span style="color:#6cc24a">━ leave-one-out</span> &nbsp; <span style="color:#ec6842">╍ hidden test</span> &nbsp; k →</p></div>` : ''}
          <p class="learn">${learnText(ctx)}</p>
          ${success ? PAI.ui.realLine(lv.case.real) : ''}
          ${bot ? `<p class="learn" style="border-color:rgba(255, 184, 28,.5);background:rgba(255, 184, 28,.08)"><b>The bot.</b> A greedy bot with the same ${g.maxKeep}-point budget reaches ${pct(bot.acc)} on the test points. ${test.acc >= bot.acc - 1e-9 ? 'You matched or beat it.' : 'It did a little better this time.'}</p>` : ''}
        </div>`,
        actions: [
          { label: 'Try again', onClick: () => loadLevel(ctx.idx, true) },
          success && hasNext ? { label: 'Next level', kind: 'go', icon: 'chevron-right', onClick: () => loadLevel(ctx.idx + 1) } : success ? { label: 'What you just did', kind: 'go', icon: 'chevron-right', onClick: () => setTimeout(() => PAI.ui.finale('knn'), 60) } : { label: 'All levels', kind: 'go', onClick: () => openLevels() },
        ],
      });
    });
  }

  /* ------------------------------------------------------------ levels, modals */

  /* the button says the long thing where there is room and the short thing on a phone */
  function setSubmitLabel(long, short, n) { D.submitLbl.innerHTML = `<span class="sub__a">${long}</span><span class="sub__b">${short}</span> <span class="sub__n">(${n})</span>`; }

  function configure(lv) {
    const lev = lv.levers, kc = lev.k;
    D.lev.k.hidden = !kc || !!kc.hide; D.lev.k.classList.toggle('is-fixed', !!(kc && kc.fixed));
    if (kc) { D.kRange.min = kc.min; D.kRange.max = kc.max; D.kRange.step = 1; }
    D.lev.vote.hidden = !lev.vote; D.lev.std.hidden = !lev.std; D.lev.w2.hidden = !lev.w2; D.lev.keep.hidden = lv.mode !== 'keep';
    D.btnHint.hidden = lv.mode === 'calls'; D.hintLbl.textContent = lv.mode === 'keep' ? 'Best point' : 'Best setting';
    D.btnSubmit.hidden = lv.goal.on !== 'test'; setSubmitLabel('Test my model', 'Test', `${lv.submits} looks`);
    D.legendDrop.hidden = lv.mode !== 'keep'; D.legendTest.hidden = true;
    clearHintMarks();
  }

  function goalText(lv) {
    const g = lv.goal;
    if (lv.mode === 'calls') return `Call the vote for all <b>${g.total}</b> mystery points. The neighbours decide, not your eyes.`;
    if (lv.mode === 'keep') return `Get <b>${pct(g.acc)}</b> on <b>hidden test points</b> remembering at most <b>${g.maxKeep} points</b>. ${lv.submits} tests allowed.`;
    if (g.on === 'loo') return `Reach <b>${pct(g.acc)}</b> leave-one-out accuracy. Each training point is classified by all the others, never by itself.`;
    return `Get <b>${pct(g.acc)}</b>${g.recall != null ? ` with <b>${pct(g.recall)} of the ${grp(1)} found</b>` : ''} on <b>hidden test points</b>. ${lv.submits} tests allowed.`;
  }

  function loadLevel(idx, quiet) {
    const lv = LEVELS[idx]; S.idx = idx; S.lv = lv;
    const d = dataFor(lv); S.train = d.train; S.test = d.test; S.mystery = d.mystery || [];
    Object.assign(S, { params: Object.assign({}, lv.start), keep: new Set(), hist: [], probe: null, pinned: false, sel: -1, solved: {}, mistakes: 0, hint: null, hints: 0, looks: lv.submits, revealed: false, done: false, bot: null, last: null, loo: null, cover: null, did: {} });
    S.hist.push(snap());
    buildPlane(); configure(lv);
    D.lvName.textContent = lv.name; D.lvConcept.textContent = `Case ${lv.id} · ${lv.case.title}`; D.legA.textContent = nm(0); D.legB.textContent = nm(1); D.levelLabel.textContent = `Level ${lv.id}`;
    D.goalText.innerHTML = goalText(lv);
    document.title = `${lv.id}. ${lv.name} · Ask Around · Practical AI`;
    refresh(false); inspectEmpty(); renderTask(); renderReads(); D.reads.open = lv.id <= 2;
    banner(`Level ${lv.id}`, lv.name, 'chalk');
    try { history.replaceState(null, '', `?level=${lv.id}${PAI.params.get('unlock') ? '&unlock=' + PAI.params.get('unlock') : ''}`); } catch (e) { /* file:// */ }
    if (!quiet && !(prog.get().briefed || {})[lv.id]) { PAI.progress.merge('knn', { briefed: Object.assign({}, prog.get().briefed, { [lv.id]: true }) }); setTimeout(() => intro(lv), 250); }
  }

  function intro(lv) {
    PAI.ui.modal({ title: `${lv.id}. ${lv.name}`, html: `${PAI.ui.caseStory(lv.case, lv.id)}<p class="chip chip--live" style="justify-self:start">${lv.concept}</p><ul class="lesson">${lv.lesson.map(l => `<li>${l}</li>`).join('')}</ul>`, actions: [{ label: 'Start', kind: 'go', icon: 'play' }] });
  }

  function openLevels() {
    const unlocked = prog.unlocked();
    const rows = LEVELS.map((lv, i) => { const p = prog.level(lv.id), locked = i >= unlocked; return `<button class="lv${i === S.idx ? ' is-current' : ''}" data-i="${i}" ${locked ? 'disabled' : ''} type="button"><span class="lv__n">${lv.id}</span><span class="lv__t"><b>${lv.name}</b><span>${lv.concept}</span></span>${locked ? PAI.icon('lock') : p ? PAI.ui.starsHtml(p.stars) : ''}</button>`; }).join('');
    const m = PAI.ui.modal({ title: 'Choose a level', html: `<div class="lv-grid">${rows}</div><p class="label">Each level unlocks when you solve the one before.</p>` });
    $$('.lv', m.el).forEach(b => b.addEventListener('click', () => { m.close(); loadLevel(+b.dataset.i); }));
  }

  function openBriefing(then) {
    PAI.briefing({ label: 'Briefing · Ask Around', pages: window.KN_BRIEF.pages, doneLabel: 'Start asking', onDone: reason => { if (then) then(reason); } });
  }

  /* ------------------------------------------------------------ events */

  function pointerWorld(e) { const m = D.plane.getScreenCTM(); if (!m) return null; const pt = D.plane.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(m.inverse()); return toWorld(q.x, q.y); }
  const pxDist = (a, b) => Math.hypot(X(a.x) - X(b.x), Y(a.y) - Y(b.y));
  const nearest = (list, w, within) => { let best = -1, bd = within; list.forEach((p, i) => { const d = pxDist(p, w); if (d < bd) { bd = d; best = i; } }); return best; };

  D.plane.addEventListener('pointermove', e => {
    if (S.done || S.pinned || e.pointerType === 'touch') return;
    const w = pointerWorld(e); setProbe(inside(w) ? w : null);
  });
  D.plane.addEventListener('pointerleave', e => { if (e.pointerType === 'touch' || S.pinned) return; setProbe(null); });
  D.plane.addEventListener('pointerdown', e => {
    if (S.done || e.button > 0) return;
    const w = pointerWorld(e); if (!inside(w)) return;
    if (S.lv.mode === 'calls') { const i = nearest(S.mystery, w, 20); if (i >= 0) { S.sel = i; setProbe({ x: S.mystery[i].x, y: S.mystery[i].y }, true); return; } }
    if (S.lv.mode === 'keep') { const i = nearest(S.train, w, 14); if (i >= 0) { toggleKeep(S.train[i]); return; } }
    if (S.pinned && S.probe && pxDist(w, S.probe) < 14 && S.sel < 0) { setProbe(null); return; }
    S.sel = -1; setProbe(w, true);
  });
  D.btnAsk.hidden = !(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  D.btnAsk.addEventListener('click', () => { const v = S.lv.view; S.sel = -1; setProbe({ x: (v.x0 + v.x1) / 2, y: (v.y0 + v.y1) / 2 }, true); });

  /* the keyboard path through the plot (WCAG 2.1.1). Asking anywhere: the arrows move the pinned question (Shift for
     bigger steps). Picking points (the by-hand calls, choosing what to remember): the arrows jump to the nearest point in
     that direction, and Enter calls it or remembers / forgets it. */
  const kb = { lv: null, i: -1 };
  const VEC = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function stepTo(list, from, key) {
    const [vx, vy] = VEC[key]; let best = -1, bs = Infinity;
    list.forEach((p, i) => {
      const dx = X(p.x) - X(from.x), dy = Y(p.y) - Y(from.y), along = dx * vx + dy * vy, off = Math.abs(dx * vy - dy * vx);
      if (along <= 1 || off > 2 * along) return;   // only points within about 60° of the arrow count as "that way"
      const s = Math.hypot(dx, dy) + off; if (s < bs) { bs = s; best = i; }
    });
    return best;
  }
  function keyPick(key, big) {
    const lv = S.lv, v = lv.view, mid = { x: (v.x0 + v.x1) / 2, y: (v.y0 + v.y1) / 2 };
    if (kb.lv !== lv) { kb.lv = lv; kb.i = -1; }
    if (lv.mode === 'calls') {
      let i = S.sel;
      if (i < 0) { i = S.mystery.findIndex((_, j) => S.solved[j] == null); if (i < 0) i = 0; }
      else if (key) { const j = stepTo(S.mystery, S.mystery[i], key); if (j >= 0) i = j; }
      if (!S.mystery[i]) return;
      S.sel = i; setProbe({ x: S.mystery[i].x, y: S.mystery[i].y }, true); return;
    }
    if (lv.mode === 'keep') {
      let i = kb.i;
      if (i < 0 || !S.probe) i = nearest(S.train, mid, Infinity);
      else if (key) { const j = stepTo(S.train, S.train[i], key); if (j >= 0) i = j; }
      if (!S.train[i]) return;
      kb.i = i; S.sel = -1; setProbe({ x: S.train[i].x, y: S.train[i].y }, true); return;
    }
    const q = S.probe ? { x: S.probe.x, y: S.probe.y } : mid;
    if (S.probe && key) {
      const f = big ? 8 : 32, [vx, vy] = VEC[key];
      q.x = clamp(q.x + vx * (v.x1 - v.x0) / f, v.x0, v.x1); q.y = clamp(q.y - vy * (v.y1 - v.y0) / f, v.y0, v.y1);
    }
    S.sel = -1; setProbe(q, true);
  }
  D.plane.addEventListener('keydown', e => {
    if (S.done || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal, .brief')) return;
    if (VEC[e.key]) keyPick(e.key, e.shiftKey);
    else if (e.key === 'Enter' || e.key === ' ') {
      if (!S.probe) keyPick(null);
      else if (S.lv.mode === 'keep' && kb.i >= 0) toggleKeep(S.train[kb.i]);
      else if (S.lv.mode === 'calls') { const b = $('[data-call]', D.inspect); if (b) b.focus(); }
    } else if (e.key === 'Escape') setProbe(null);
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  D.plane.addEventListener('focus', () => { if (!S.probe && !S.done && D.plane.matches(':focus-visible')) keyPick(null); });

  D.inspect.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-call]'); if (b) call(+b.dataset.call); });
  D.inspect.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('.arith')) S.arithOpen = e.target.open; }, true);

  D.kRange.addEventListener('input', () => { setK(+D.kRange.value); S.params.k = +D.kRange.value; refresh(true); });
  D.kRange.addEventListener('change', () => { setK(+D.kRange.value); commit(); });
  D.kDown.addEventListener('click', () => { setK(S.params.k - 1); commit(); });
  D.kUp.addEventListener('click', () => { setK(S.params.k + 1); commit(); });
  D.wRange.addEventListener('input', () => { S.params.w2 = +D.wRange.value; clearHintMarks(); did('w'); refresh(true); });
  D.wRange.addEventListener('change', () => { S.params.w2 = +D.wRange.value; commit(); });
  $$('[data-vote]').forEach(b => b.addEventListener('click', () => { if (S.params.vote === b.dataset.vote) return; S.params.vote = b.dataset.vote; clearHintMarks(); did('vote'); commit(); }));
  $$('[data-std]').forEach(b => b.addEventListener('click', () => { const on = b.dataset.std === '1'; if (!!S.params.std === on) return; S.params.std = on; clearHintMarks(); did('std'); commit(); }));
  D.btnHint.addEventListener('click', showHint);
  D.btnUndo.addEventListener('click', undo);
  D.btnSubmit.addEventListener('click', submit);
  $('#btnLevels').addEventListener('click', openLevels);
  PAI.init({ help: () => openBriefing() });

  document.addEventListener('keydown', e => {
    if (document.querySelector('.modal, .brief') || e.ctrlKey || e.metaKey || e.altKey || PAI.keyOwnedByControl(e)) return;
    const k = e.key.toLowerCase(), lv = S.lv;
    if (k === 'escape') { if (S.pinned) setProbe(null); return; }
    if (k === 'u') undo(); else if (k === 'h') showHint();
    else if (k === 'enter' && !D.btnSubmit.hidden) submit();
    else if ((k === 'arrowup' || k === '+' || k === '=') && lv.levers.k && !lv.levers.k.fixed && document.activeElement !== D.kRange) { e.preventDefault(); setK(S.params.k + 1); commit(); }
    else if ((k === 'arrowdown' || k === '-') && lv.levers.k && !lv.levers.k.fixed && document.activeElement !== D.kRange) { e.preventDefault(); setK(S.params.k - 1); commit(); }
    else if (k === 'v' && lv.levers.vote) { S.params.vote = S.params.vote === 'equal' ? 'inverse' : 'equal'; clearHintMarks(); did('vote'); commit(); }
    else if (k === 's' && lv.levers.std) { S.params.std = !S.params.std; clearHintMarks(); did('std'); commit(); }
  });

  const q = +PAI.params.get('level'), un = prog.unlocked();
  const firstOpen = LEVELS.findIndex(l => !prog.level(l.id));
  loadLevel(q >= 1 && q <= LEVELS.length && q <= un ? q - 1 : (firstOpen < 0 ? LEVELS.length - 1 : Math.min(firstOpen, un - 1)), true);
  const introNow = () => { if (!(prog.get().briefed || {})[S.lv.id]) { PAI.progress.merge('knn', { briefed: Object.assign({}, prog.get().briefed, { [S.lv.id]: true }) }); intro(S.lv); } };
  if (!prog.get().seenBrief) { PAI.progress.merge('knn', { seenBrief: true }); setTimeout(() => openBriefing(introNow), 300); }
  else setTimeout(introNow, 400);

  window.AskGame = { S, K, loadLevel, refresh, commit, setK, submit, call, finish, toggleKeep, showHint, setProbe };
})();
