/* Draw the Line: the game. */
(function () {
  'use strict';
  const { $, $$, el, esc, clamp } = PAI, ui = PAI.ui, E = window.LN, { LEVELS, rngFor } = window.LN_LEVELS;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.append(n); return n; };
  const pct = v => (isNaN(v) ? '–' : Math.round(v * 100) + '%'), pts = v => Math.round(v * 100), euro = v => '€' + v.toLocaleString('en-GB');
  const D = { svg: $('#crowd'), status: $('#status'), inspect: $('#inspect'), seg: $('#seg'), seg2: $('#seg2'), levers: $('#levers'), hint: $('#btnHint'), pairs: $('#btnPairs'), submit: $('#btnSubmit'), submitLbl: $('#submitLbl'), live: $('#live') };

  /* t: the two lines. linked: both move together. shown: 'past' or 'new' people (level 7). */
  const S = { lv: null, data: null, t: [50, 50], linked: true, model: 'A', crowd: 'clinic', adj: false, round: 0, hints: 0, tries: 0, seen: null, pairs: null, guess: null, truth: null, kept: null, shown: 'past', goalBands: null, done: false, note: '', firstTry: true, bills: [], active: 0 };
  let P = [];      // the panels on screen

  const kind = () => S.lv.kind, grouped = () => !!S.lv.groups;

  /* ------------------------------------------------------------ who is on screen */

  const adjust = s => Math.round(E.adjust(s, S.lv.base.clinic, S.lv.base.town) * 10) / 10;
  function people() {
    const d = S.data;
    if (kind() === 'roc') return d[S.model];
    if (kind() === 'shift') return S.crowd === 'town' && S.adj ? (d.adj = d.adj || d.town.map(p => ({ s: adjust(p.s), y: p.y, g: 0 }))) : d[S.crowd];
    return S.shown === 'new' ? S.test : d;
  }
  function panels() {
    const ps = people(), lv = S.lv;
    if (grouped()) return lv.groups.map((title, g) => ({ title, people: ps.filter(p => p.g === g), ti: g }));
    if (kind() === 'roc') return [{ title: `Model ${S.model}`, people: ps, ti: 0 }];
    if (kind() === 'shift') return [{ title: S.crowd === 'clinic' ? 'The clinic · 200 people, 80 have it' : 'The town · 600 people, 24 have it', people: ps, ti: 0 }];
    if (kind() === 'cost') return [{ title: `${lv.rounds[S.round].name} · 120 parts`, people: ps, ti: 0 }];
    return [{ title: '100 people', people: ps, ti: 0 }];
  }
  /* the town may be shown with adjusted scores; the goal always judges the same people being flagged */
  const judge = (t, who) => {
    if (kind() === 'shift') return S.lv.judge({ t, people: S.adj && S.crowd === 'town' ? { town: people() } : S.data });
    return S.lv.judge({ t, people: who || (kind() === 'roc' ? S.data : people()), model: S.model, round: S.round });
  };

  /* ------------------------------------------------------------ the picture: drawn in CSS pixels, rebuilt on resize */

  const BAND = 26, STRIP = 24;
  function build(drop) {
    const W = D.svg.clientWidth, H = D.svg.clientHeight; if (!W || !H) return;
    D.svg.textContent = ''; D.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    P = panels(); S.size = [W, H];
    const wide = H < 420 && W > H * 1.25, gap = 14; let boxes;
    if (kind() === 'roc') {
      const side = wide ? Math.min(H, W * 0.44) : Math.min(H * 0.5, W * 0.62);
      boxes = wide ? [{ x: 0, y: 0, w: W - side - gap, h: H }] : [{ x: 0, y: 0, w: W, h: H - side - gap }];
      buildRoc(wide ? { x: W - side, y: (H - side) / 2, s: side } : { x: 0, y: H - side, s: side, w: W });
    } else if (P.length === 2) boxes = wide ? [0, 1].map(i => ({ x: i * (W + gap) / 2, y: 0, w: (W - gap) / 2, h: H })) : [0, 1].map(i => ({ x: 0, y: i * (H + gap) / 2, w: W, h: (H - gap) / 2 }));
    else boxes = [{ x: 0, y: 0, w: W, h: H }];
    P.forEach((p, i) => buildPanel(p, boxes[i], drop));
    paint(true);
  }

  function buildPanel(p, b, drop) {
    const g = sv('g', null, D.svg), pad = 14, head = 22, x0 = b.x + pad, w = b.w - 2 * pad;
    const top = b.y + head + STRIP, bottom = b.y + b.h - STRIP - 2, room = bottom - top - BAND;
    /* the largest dot for which everyone fits. People sit in bands of 5 points, several columns to a band; inside a band they keep
       their order and move sideways only when their own column is full, so nobody is drawn more than a band away from their score */
    let d = 26, m, up, dn; const N = 20, bw = w / N, bins = [0, 1].map(y => Array.from({ length: N }, (_, i) => p.people.filter(q => q.y === y && clamp(Math.floor(q.s / 5), 0, N - 1) === i).sort((u, v) => u.s - v.s)));
    for (; d > 2; d -= 0.25) {
      m = Math.max(1, Math.floor(bw / d)); if (bw / m < d - 0.01 && m === 1 && d > bw) continue;
      [dn, up] = bins.map(B => Math.max(...B.map(q => Math.ceil(q.length / m))));
      if ((up + dn) * d <= room) break;
    }
    const cw = bw / m, place = (list, cap) => {
      const fill = Array(m).fill(0); let last = 0;
      return list.map((q, k) => { const hi = m - 1 - Math.floor((list.length - 1 - k) / cap); let col = Math.min(Math.max(last, Math.floor((q.s % 5) / 5 * m)), Math.max(0, hi)); col = Math.max(col, last); while (fill[col] >= cap && col < m - 1) col++; last = col; return { q, col, j: fill[col]++ }; });
    };
    const spare = Math.max(0, room - (up + dn) * d), axisY = top + up * d + spare * (up / (up + dn || 1)) + BAND / 2;
    const X = s => x0 + s / 100 * w;
    Object.assign(p, { g, X, x0, w, top, bottom, axisY, box: b, d });
    sv('rect', { class: 'pn-box', x: b.x + 0.5, y: b.y + head + 0.5, width: b.w - 1, height: b.h - head - 1, rx: 4 }, g);
    const title = sv('text', { class: 'pn-title', x: b.x + 2, y: b.y + 14 }, g); title.textContent = p.title;
    if (b.w > 520) { const s = sv('text', { class: 'pn-sub', x: b.x + b.w - 2, y: b.y + 14, 'text-anchor': 'end' }, g); s.textContent = `■ ${S.lv.words.pos} · ● ${S.lv.words.neg} · white ring: a mistake`; }
    p.side = sv('rect', { class: 'pn-side', y: b.y + head + 1, height: b.h - head - 2 }, g);
    p.goal = sv('g', null, g);
    sv('line', { class: 'pn-axis', x1: x0, x2: x0 + w, y1: axisY - BAND / 2 + 1, y2: axisY - BAND / 2 + 1 }, g); sv('line', { class: 'pn-axis', x1: x0, x2: x0 + w, y1: axisY + BAND / 2 - 1, y2: axisY + BAND / 2 - 1 }, g);
    (b.w > 420 ? [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] : [0, 25, 50, 75, 100]).forEach(v => { const t = sv('text', { class: 'pn-tick', x: X(v), y: axisY + 4, 'text-anchor': v === 0 ? 'start' : v === 100 ? 'end' : 'middle' }, g); t.textContent = v; });
    p.dots = []; const r = d / 2 - 0.6, dg = sv('g', { style: `--ring:${clamp(d / 8, 0.9, 2.2).toFixed(2)}` }, g);
    [1, 0].forEach(y => bins[y].forEach((list, i) => place(list, y ? up : dn).forEach(({ q, col, j }) => {
      const cx = x0 + i * bw + (col + 0.5) * cw, cy = y ? axisY - BAND / 2 - (j + 0.5) * d : axisY + BAND / 2 + (j + 0.5) * d;
      const e = y ? sv('rect', { class: 'pp pp--1', x: cx - r, y: cy - r, width: 2 * r, height: 2 * r, rx: r * 0.35 }, dg) : sv('circle', { class: 'pp pp--0', cx, cy, r }, dg);
      if (drop && !PAI.reduced) { e.classList.add('is-in'); e.style.setProperty('--dl', Math.round(i / N * 420 + j * 9) + 'ms'); e.style.setProperty('--from', (y ? -60 : 60) + 'px'); }
      p.dots.push({ q, e, f: null, cx, cy });
    })));
    if (drop && !PAI.reduced) setTimeout(() => p.dots.forEach(o => o.e.classList.remove('is-in')), 1500);
    /* the line itself: a slider for the keyboard and for screen readers */
    const h = p.h = sv('g', { class: 'ln-h', tabindex: 0, role: 'slider', 'aria-label': p.title + ': your line', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-orientation': 'horizontal' }, g);
    p.line = sv('line', { class: 'ln-line', y1: b.y + head + 1, y2: b.y + b.h - 1 }, h);
    const gr = p.grip = sv('g', { class: 'ln-grip' }, h);
    sv('rect', { x: -27, y: axisY - 13, width: 54, height: 26, rx: 6 }, gr); sv('path', { d: `M-19 ${axisY - 4} l-4 4 l4 4 M19 ${axisY - 4} l4 4 l-4 4` }, gr);
    p.val = sv('text', { y: axisY + 4.5 }, gr);
    /* the four corners */
    p.q = {}; [['fn', x0, b.y + head + 18, 'start', 1], ['tp', x0 + w, b.y + head + 18, 'end', 0], ['tn', x0, b.y + b.h - 9, 'start', 0], ['fp', x0 + w, b.y + b.h - 9, 'end', 1]].forEach(([k, x, y, a, err]) => { p.q[k] = sv('text', { class: 'pn-q' + (err ? ' pn-q--err' : ''), x, y, 'text-anchor': a }, g); });
    p.pairG = sv('g', { class: 'pairs' }, g);
    h.addEventListener('focus', () => { S.active = p.ti; });
    h.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
      const v = k ? S.t[p.ti] + k * (e.shiftKey ? 5 : 1) : e.key === 'Home' ? 0 : e.key === 'End' ? 100 : null;
      if (v == null) return; e.preventDefault(); e.stopPropagation(); setLine(p.ti, v);
    });
  }

  const cornerText = (node, n, word, room) => { node.textContent = ''; const a = sv('tspan', { class: 'n' }, node); a.textContent = n; if (room) { const b = sv('tspan', { dx: 6 }, node); b.textContent = word; } };

  function paint(quiet) {
    let flips = 0;
    P.forEach(p => {
      const t = S.t[p.ti], x = p.X(t), c = E.counts(p.people, t), W = S.lv.words;
      p.side.setAttribute('x', x); p.side.setAttribute('width', Math.max(0, p.box.x + p.box.w - 1 - x));
      p.line.setAttribute('x1', x); p.line.setAttribute('x2', x);
      p.grip.setAttribute('transform', `translate(${clamp(x, p.x0 + 16, p.x0 + p.w - 16)},0)`); p.val.textContent = t;
      p.dots.forEach(o => { const f = o.q.s >= t; if (f === o.f) return; const first = o.f == null; o.f = f; o.e.classList.toggle('is-err', f !== !!o.q.y); if (!first) { flips++; if (!quiet && !PAI.reduced) { o.e.classList.remove('is-flip'); void o.e.getBoundingClientRect(); o.e.classList.add('is-flip'); } } });
      const room = p.box.w > 330; Object.keys(p.q).forEach(k => cornerText(p.q[k], c[k], W[k], room));
      p.h.setAttribute('aria-valuenow', t); p.h.setAttribute('aria-valuetext', `${t}. ${W.tp} ${c.tp}, ${W.fn} ${c.fn}, ${W.fp} ${c.fp}`);
      p.goal.textContent = '';
      if (S.goalBands && S.goalBands[p.ti]) {
        const [a, b] = S.goalBands[p.ti], xa = p.X(a), wb = Math.max(p.X(b) - xa, 6);
        sv('rect', { class: 'pn-goal', x: xa, y: p.box.y + 23, width: wb, height: p.box.h - 24 }, p.goal);
      }
    });
    if (flips && !quiet) tick();
    if (kind() === 'roc') paintRoc();
    paintSide();
  }
  let lastTick = 0;
  function tick() { const now = performance.now(); if (now - lastTick > 45) { lastTick = now; PAI.sfx.type(); } }

  /* ------------------------------------------------------------ the ROC curve (level 3) */

  let R = null;
  function buildRoc(o) {
    const g = sv('g', null, D.svg), l = 40, bt = 34, tp = 8, s = o.s - bt - tp, x = o.x + l + (o.w ? Math.max(0, (o.w - o.s - 260) / 2) : 0), y = o.y + tp, w = Math.min(s, o.s - l);
    R = { g, X: v => x + v * w, Y: v => y + (1 - v) * s };
    sv('rect', { class: 'roc-frame', x, y, width: w, height: s }, g); sv('rect', { class: 'roc-lim', x, y, width: w * 0.05, height: s }, g);
    sv('line', { class: 'roc-diag', x1: x, y1: y + s, x2: x + w, y2: y }, g);
    const T = (t, a, c) => { const n = sv('text', Object.assign({ class: c || 'pn-tick' }, a), g); n.textContent = t; return n; };
    T('0', { x: x - 6, y: y + s + 4, 'text-anchor': 'end' }); T('1', { x: x - 6, y: y + 10, 'text-anchor': 'end' }); T('1', { x: x + w, y: y + s + 14, 'text-anchor': 'end' });
    T('honest removed →', { x: x + w / 2, y: y + s + 15, 'text-anchor': 'middle' }); T('fakes caught →', { x: x - 20, y: y + s / 2, 'text-anchor': 'middle', transform: `rotate(-90 ${x - 20} ${y + s / 2})` });
    if (s > 150) T('coin flip', { x: x + w * 0.72, y: y + s * 0.36 + 12, transform: `rotate(${-Math.atan2(s, w) * 57.3} ${x + w * 0.72} ${y + s * 0.36 + 12})`, 'text-anchor': 'middle' });
    R.a = sv('path', { class: 'roc-a' }, g); R.b = sv('path', { class: 'roc-b' }, g); R.pt = sv('circle', { class: 'roc-pt', r: 6 }, g);
    /* what the picture says, to the right of the square when there is room */
    R.txt = []; const tx = x + w + 22, free = o.w ? o.x + o.w - tx : 0;
    if (free > 120) { const big = s > 200 && free > 230, ys = big ? [16, 46, 68, 122, 152, 174] : [16, 38, 0, 78, 100, 0]; ys.forEach((dy, i) => { const n = T('', { x: tx, y: y + dy }, i % 3 === 0 ? 'roc-k ' + (i ? 'roc-k--b' : 'roc-k--a') : i % 3 === 1 ? 'roc-n' : 'pn-sub'); if (!dy) n.setAttribute('visibility', 'hidden'); if (!big && i % 3 === 1) n.setAttribute('style', 'font-size:16px'); R.txt.push(n); }); }
  }
  const rocAt = (m, t) => E.rates(E.counts(S.data[m], t));
  const traced = m => { let n = 0; for (let t = 0; t <= 100; t++) if (S.seen[m][t]) n++; return n; };
  const isTraced = m => S.seen[m].every((v, t) => v || t < 3 || t > 97);
  function paintRoc() {
    ['A', 'B'].forEach(m => {
      let d = '', pen = false;
      for (let t = 100; t >= 0; t--) { if (!S.seen[m][t]) { pen = false; continue; } const r = rocAt(m, t); d += `${pen ? 'L' : 'M'}${R.X(r.fa).toFixed(1)} ${R.Y(r.hit).toFixed(1)} `; pen = true; }
      const n = R[m.toLowerCase()]; n.setAttribute('d', d); n.classList.toggle('is-off', m !== S.model);
    });
    const r = rocAt(S.model, S.t[0]); R.pt.setAttribute('cx', R.X(r.fa)); R.pt.setAttribute('cy', R.Y(r.hit));
    if (R.txt.length) { const say = m => (isTraced(m) ? `AUC ${E.auc(S.data[m]).toFixed(2)}` : `${traced(m)}% traced`), n = m => (S.pairs[m].n ? `${S.pairs[m].w} of ${S.pairs[m].n} pairs in the right order` : isTraced(m) ? 'press Draw pairs to test it' : 'drag the line from end to end'); ['—— Model A', say('A'), n('A'), '- - Model B', say('B'), n('B')].forEach((t, i) => { R.txt[i].textContent = t; }); }
  }
  function drawPairs() {
    if (kind() !== 'roc' || S.done) return;
    const ps = P[0], pos = ps.dots.filter(o => o.q.y), neg = ps.dots.filter(o => !o.q.y), T = S.pairs[S.model]; let last;
    for (let i = 0; i < 10; i++) { const a = pos[Math.floor(S.rng() * pos.length)], b = neg[Math.floor(S.rng() * neg.length)], ok = a.q.s > b.q.s; T.n++; T.w += a.q.s === b.q.s ? 0.5 : ok ? 1 : 0; last = [a, b, ok]; }
    const [a, b, ok] = last, k = ok ? 'is-ok' : 'is-bad'; ps.pairG.textContent = '';
    sv('line', { class: 'pair-l ' + k, x1: a.cx, y1: a.cy, x2: b.cx, y2: b.cy }, ps.pairG); [a, b].forEach(o => sv('circle', { class: 'pair-r ' + k, cx: o.cx, cy: o.cy, r: ps.d * 0.75 + 2 }, ps.pairG));
    S.lastPair = `The last pair: the fake scored ${a.q.s.toFixed(1)}, the honest one ${b.q.s.toFixed(1)}. ${ok ? 'Right order.' : a.q.s === b.q.s ? 'A tie, counted as half.' : 'Wrong order.'}`;
    PAI.sfx[ok ? 'soft' : 'tick'](); paintRoc(); paintSide();
  }

  /* ------------------------------------------------------------ moving the line */

  function setLine(i, v, quiet) {
    if (S.done) return;
    v = clamp(Math.round(v), 0, 100); if (S.shown === 'new') { S.shown = 'past'; S.note = ''; S.t[i] = v; if (S.linked) S.t = [v, v]; build(); paintControls(); return; }
    const old = S.t[i]; if (v === old && (!S.linked || S.t[0] === S.t[1])) return;
    if (S.linked || !grouped()) S.t = [v, v]; else S.t[i] = v;
    if (S.seen) for (let t = Math.min(old, v); t <= Math.max(old, v); t++) (kind() === 'roc' ? S.seen[S.model] : S.seen)[t] = true;
    S.note = S.tip = ''; S.moved = true; if (P[0] && P[0].pairG) P[0].pairG.textContent = ''; S.lastPair = '';
    if (kind() === 'clash') { const j = judge(S.t); ['flag', 'err'].forEach(k => { if (j[k] && !S.kept[k]) { S.kept[k] = true; PAI.sfx.unlock(); shell.banner('Kept', k === 'flag' ? 'promise 1: a flag means the same in both groups' : 'promise 2: the same mistakes in both groups', 'ok'); } }); }
    paint(quiet); paintControls();
  }

  let drag = null;
  const local = e => { const r = D.svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  D.svg.addEventListener('pointerdown', e => {
    if (e.button || S.done) return; const q = local(e), p = P.find(k => q.x >= k.box.x && q.x <= k.box.x + k.box.w && q.y >= k.box.y && q.y <= k.box.y + k.box.h); if (!p) return;
    drag = { ti: p.ti, id: e.pointerId }; S.active = p.ti; try { D.svg.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer */ }
    setLine(p.ti, (q.x - p.x0) / p.w * 100); const now = P.find(k => k.ti === drag.ti); if (now) now.h.focus({ preventScroll: true });
    e.preventDefault();
  });
  D.svg.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const p = P.find(k => k.ti === drag.ti); setLine(drag.ti, (local(e).x - p.x0) / p.w * 100); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => D.svg.addEventListener(k, () => { if (drag) { drag = null; say(); } }));
  const say = () => { const p = P[S.active] || P[0]; if (p) D.live.textContent = p.h.getAttribute('aria-valuetext'); };

  /* ------------------------------------------------------------ the side panel: numbers and the arithmetic behind them */

  const row = (name, sub, sum, res) => `<div class="sums__r"><span>${name}${sub ? `<small>${sub}</small>` : ''}</span><code>${sum} = <b>${res}</b></code></div>`;
  function stats(list) { while (D.status.children.length < list.length) D.status.append(el('div', { class: 'stat' })); while (D.status.children.length > list.length) D.status.lastChild.remove(); list.forEach((s, i) => shell.stat(D.status.children[i], s)); }
  const st = ok => (ok ? 'ok' : ''), lim = ok => (ok ? 'ok' : 'bad');
  const plain = c => { const r = E.rates(c), W = S.lv.words; return row('Hit rate', `of all “${W.pos}”, how many are flagged`, `${c.tp} / (${c.tp} + ${c.fn})`, pct(r.hit)) + row('False-alarm rate', `of all “${W.neg}”, how many are flagged`, `${c.fp} / (${c.fp} + ${c.tn})`, pct(r.fa)) + row('Precision', 'of all flags, how many are right', `${c.tp} / (${c.tp} + ${c.fp})`, pct(r.prec)); };
  const gapCell = (v, ok) => `<td class="gap${ok == null ? '' : ok ? ' is-ok' : ' is-bad'}">${isNaN(v) ? '–' : pts(v)}</td>`;
  function groupTable(g, rows) {
    return `<table class="gt"><thead><tr><th scope="col"><span class="sr-only">Measure</span></th>${S.lv.groups.map(n => `<th scope="col">${esc(n)}</th>`).join('')}<th scope="col">gap</th></tr></thead><tbody>${rows.map(([name, sub, key, ok]) => `<tr><th scope="row">${name}<small>${sub}</small></th><td>${pct(g.r[0][key])}</td><td>${pct(g.r[1][key])}</td>${gapCell(Math.abs(g.r[0][key] - g.r[1][key]), ok)}</tr>`).join('')}</tbody></table>`;
  }

  function billChart() {
    const pr = S.lv.rounds[S.round], p = []; for (let t = 0; t <= 100; t++) p.push([t, S.seen[t] ? E.cost(E.counts(S.data, t), pr.price) : NaN]);
    const top = Math.max(pr.max * 2.2, 1); return ui.chart({ series: [{ name: 'bill', color: '#ffb81c', pts: p, width: 3, dots: S.seen.filter(Boolean).length < 6 }], x: [0, 100], y: [0, top], yTicks: [0, pr.max, pr.max * 2], hline: { y: pr.max, color: '#6cc24a' }, vline: { x: S.t[0], color: '#c9d1da' }, fy: v => '€' + Math.round(v).toLocaleString('en-GB'), pl: 52, h: 150, xLabel: 'line', label: 'The bill for every line you have tried' });
  }
  function calHtml(ps) {
    return `<p class="label">Does the score mean what it says?</p><div class="cal">${E.calibration(ps).map(b => `<div class="cal__r"><span>${b.lo}–${b.hi}</span><span class="cal__b" aria-hidden="true">${b.n ? `<i style="width:${pct(b.real)}"></i><u style="left:${pct(b.said)}"></u>` : ''}</span><span>${b.n ? `${pct(b.said)} → ${pct(b.real)}` : 'nobody'}</span></div>`).join('')}</div><p class="gloss">White mark: what the scores in that band say on average. Orange bar: how many of them really have it.</p>`;
  }

  function paintSide() {
    const lv = S.lv, t = S.t, ps = people(), c = E.counts(ps, t), r = E.rates(c), g = lv.goal; let html = '';
    if (kind() === 'one') {
      stats([{ label: 'Ill people found', value: `${c.tp} / 40`, frac: r.hit, goal: g.tp / 40, state: st(c.tp >= g.tp) }, { label: 'False alarms', value: `${c.fp} / ${g.fp} max`, frac: c.fp / 60, goal: g.fp / 60, state: lim(c.fp <= g.fp) }]);
      html = `<div class="sums">${plain(c)}</div>`;
      shell.todo([['Drag the line and watch the dots change sides', S.moved], ['Find 36 of the 40 ill people', S.moved && c.tp >= g.tp], ['Then move right as far as you can, to spare healthy people. <b>Hold this line</b>', S.done]]);
    } else if (kind() === 'cost') {
      const rd = lv.rounds[S.round], v = E.cost(c, rd.price); let low = Infinity; S.seen.forEach((k, i) => { if (k) low = Math.min(low, E.cost(E.counts(ps, i), rd.price)); });
      stats([{ label: 'The bill', value: euro(v), frac: v / (rd.max * 2.2), goal: 1 / 2.2, state: lim(v <= rd.max) }, { label: 'Lowest you have seen', value: euro(low) }]);
      html = `<div class="sums">${row('Shipped cracked', '', `${c.fn} × ${euro(rd.price.miss)}`, euro(c.fn * rd.price.miss))}${row('Scrapped for nothing', '', `${c.fp} × ${euro(rd.price.fa)}`, euro(c.fp * rd.price.fa))}</div>${billChart()}`;
      shell.todo([['Garden chairs: find the bottom of the valley, then <b>Hold this line</b>', S.round > 0 || S.done], ['Lifts: same camera, new prices. Find the new valley', S.done]]);
    } else if (kind() === 'roc') {
      stats([{ label: 'Fakes caught', value: pct(r.hit), frac: r.hit, goal: g.hit, state: st(r.hit >= g.hit) }, { label: 'Honest removed', value: pct(r.fa), frac: r.fa, goal: g.fa, state: lim(r.fa <= g.fa) }]);
      const T = S.pairs[S.model], au = isTraced(S.model);
      html = `<div class="sums">${row('Up', 'fakes caught', `${c.tp} / 60`, pct(r.hit))}${row('Across', 'honest removed', `${c.fp} / 120`, pct(r.fa))}</div>` +
        `<p class="say">${T.n ? `<b>Random pairs, Model ${S.model}:</b> the fake scored higher in <b>${T.w} of ${T.n}</b> (${pct(T.w / T.n)}).${au ? ` The area under its curve is <b>${E.auc(ps).toFixed(2)}</b>: the share you get closer to as you draw more pairs.` : ''} ${S.lastPair || ''}` : au ? `The area under this curve, <b>AUC</b>, is <b>${E.auc(ps).toFixed(2)}</b>. Draw some pairs to see what that number means.` : `You have traced <b>${traced(S.model)}%</b> of Model ${S.model}’s curve. Drag from one end to the other.`}</p>`;
      shell.todo([['Drag the line from end to end to trace <b>Model A</b>', isTraced('A')], ['Switch and trace <b>Model B</b>', isTraced('B')], ['Stay inside the green strip (5%). Which model catches more there? <b>Hold this line</b>', S.done]]);
    } else if (kind() === 'shift') {
      const town = S.crowd === 'town';
      stats([{ label: 'Flags that are right', sub: 'precision', value: pct(r.prec), frac: r.prec || 0, goal: town ? g.prec : null, state: town ? lim(r.prec >= g.prec) : '' }, { label: 'Sick people found', sub: 'hit rate', value: pct(r.hit), frac: r.hit, goal: town ? g.hit : null, state: town ? st(r.hit >= g.hit) : '' }]);
      const n = c.tp + c.fp;
      html = (S.guess != null && town ? `<p class="say say--warn">You guessed <b>${S.guess}%</b> of the flags at 50 would be right. In town it is <b>${pct(S.truth)}</b>. The model still finds about the same share of the sick, but ${600 - 24} healthy people send it far more false alarms.</p>` : '') +
        `<div class="sums">${row('Precision', 'of all flags, how many are right', `${c.tp} / (${c.tp} + ${c.fp})`, pct(r.prec))}${row('Hit rate', 'same model, same line', `${c.tp} / ${c.tp + c.fn}`, pct(r.hit))}${row('False-alarm rate', `but of ${c.fp + c.tn} healthy people`, `${c.fp} / ${c.fp + c.tn}`, pct(r.fa))}</div>` + calHtml(ps);
      shell.todo([['In the clinic, look at how many flags are right at 50', S.guess != null], ['<b>Take it to the town</b>, and guess first', S.guess != null], ['Move the line until half of the flags in town are right, but still find 60%', S.done]]);
      void n;
    } else if (kind() === 'groups') {
      const G = E.gaps(ps, t), used = c.tp + c.fp;
      stats([{ label: 'Gap in hit rate', value: `${pts(G.hit)} points`, frac: G.hit / 0.4, goal: g.gap / 0.4, state: lim(G.hit <= g.gap + 1e-9) }, { label: 'Mentors used', value: `${used} / ${g.places}`, frac: used / 120, goal: g.places / 120, state: lim(used <= g.places) }, { label: 'Found overall', value: pct(r.hit), frac: r.hit, goal: g.hit, state: st(r.hit >= g.hit) }]);
      html = groupTable(G, [['Hit rate', 'needs help and is flagged', 'hit', G.hit <= g.gap + 1e-9], ['False-alarm rate', 'would pass, but is flagged', 'fa'], ['Precision', 'flagged, and needs help', 'prec']]) + `<p class="say">${S.linked ? 'One line looks fair because it is the same for everyone. But it treats the same <b>score</b> alike, not the same <b>need</b>.' : 'Two lines. Now the same need gives a more equal chance of being offered a mentor.'}</p>`;
      shell.todo([['Move one line for everybody. Can you close the gap?', S.moved], ['Switch to <b>A line each</b>', !S.linked], ['Bring the hit rates within 5 points, with 84 mentors at most', S.done]]);
    } else if (kind() === 'clash') {
      const G = E.gaps(ps, t), j = judge(t);
      stats([{ label: 'Promise 1', sub: 'a flag means the same', value: j.flag ? 'kept' : 'broken', state: lim(j.flag) }, { label: 'Promise 2', sub: 'equal mistakes', value: j.err ? 'kept' : 'broken', state: lim(j.err) }]);
      html = groupTable(G, [['Precision', 'promise 1: gap of 4 at most', 'prec', G.prec <= g.prec + 1e-9], ['Hit rate', 'promise 2: gap of 5 at most', 'hit', G.hit <= g.err + 1e-9], ['False-alarm rate', 'promise 2: gap of 5 at most', 'fa', G.fa <= g.err + 1e-9]]) + (j.floor ? '' : `<p class="say say--bad">${j.why}</p>`) + (S.kept.flag && S.kept.err ? '<p class="say say--warn">You have kept each promise, but never both at once. With 45% against 20% mistakes in the forms, no pair of lines that meets the goal can.</p>' : '');
      shell.todo([['Give each group its own line and keep <b>promise 1</b>', S.kept.flag], ['Now keep <b>promise 2</b>. What happens to the first?', S.kept.err], ['Choose one, <b>hold the line</b> and defend it', S.done]]);
    } else {
      const G = E.gaps(ps, t), v = E.cost(c, lv.price), nw = S.shown === 'new';
      stats([{ label: 'Cost', sub: nw ? 'on the hidden loans' : 'on the 500 you can see', value: String(v), frac: v / 640, goal: g.cost / 640, state: lim(v <= g.cost) }, { label: 'Gap', sub: 'good payers turned down', value: `${pts(G.fa)} points`, frac: G.fa / 0.3, goal: g.gap / 0.3, state: lim(G.fa <= g.gap + 1e-9) }]);
      html = `<div class="sums">${row('Cost', 'lent and lost × 5 + good, turned down × 1', `${c.fn} × 5 + ${c.fp}`, v)}</div>` + groupTable(G, [['Good payers turned down', 'false-alarm rate', 'fa', G.fa <= g.gap + 1e-9], ['Bad loans stopped', 'hit rate', 'hit'], ['Bad loans among those turned down', 'precision', 'prec']]) + '<p class="gloss">Outcomes are as recorded by the bank, and only for people who were given a loan. A line cannot fix a label that was unfair to begin with.</p>';
      shell.todo([['Use the prices to find a cheap line', S.moved && v <= g.cost], ['Give each age group its own line, and compare the good payers turned down', !S.linked && G.fa <= g.gap + 1e-9], ['<b>Test</b> on the 500 hidden loans', S.done]]);
    }
    D.inspect.innerHTML = (S.note ? `<p class="say say--bad">${S.note}</p>` : S.tip ? `<p class="say say--warn">${S.tip}</p>` : '') + html;
  }

  /* ------------------------------------------------------------ the controls under the panel */

  function seg(host, label, opts, cur, pick) {
    host.hidden = !opts; if (!opts) return; host.setAttribute('aria-label', label);
    if (host.dataset.k !== opts.map(o => o[1]).join('|')) { host.dataset.k = opts.map(o => o[1]).join('|'); host.innerHTML = ''; opts.forEach(o => host.append(el('button', { type: 'button', role: 'radio', 'data-v': o[0], text: o[1] }))); }
    host.onkeydown = e => {      // one tab stop, and the arrows choose, as in any radio group
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation();
      const on = [...host.children].filter(b => !b.disabled), to = on[(on.indexOf(document.activeElement) + d + on.length) % on.length]; if (to && to !== document.activeElement) { to.focus(); to.click(); }
    };
    [...host.children].forEach((b, i) => { b.setAttribute('aria-checked', String(opts[i][0] === cur)); b.tabIndex = opts[i][0] === cur ? 0 : -1; b.disabled = S.done || !!opts[i][2]; b.onclick = () => { pick(opts[i][0]); PAI.sfx.tick(); }; });
  }
  function setLinked(v) { if (S.done || !grouped()) return; S.linked = v; if (v) S.t = [S.t[0], S.t[0]]; if (S.shown === 'new') { S.shown = 'past'; S.note = ''; build(); } else paint(); paintControls(); }
  function setModel(m) { if (S.done || kind() !== 'roc') return; S.model = m; S.seen[m][S.t[0]] = true; S.lastPair = S.tip = S.note = ''; S.goalBands = null; build(true); paintControls(); }
  function setCrowd(k) { if (S.done || kind() !== 'shift' || (k === 'town' && S.guess == null)) return; if (k === 'clinic' && S.adj) setAdj(false); S.crowd = k; S.goalBands = null; S.tip = S.note = ''; build(true); paintControls(); }
  /* the line keeps flagging the same people when the scores are relabelled */
  function setAdj(v) {
    if (S.adj === v || S.done) return; const n = c => c.tp + c.fp, raw = S.data.town, before = n(E.counts(people(), S.t[0])); S.adj = v; S.goalBands = null; S.tip = S.note = '';
    const now = people(); let best = 0, gap = Infinity; for (let t = 0; t <= 100; t++) { const d = Math.abs(n(E.counts(now, t)) - before); if (d < gap) { gap = d; best = t; } } void raw;
    S.t = [best, best]; build(); paintControls();
  }

  function paintControls() {
    const lv = S.lv;
    seg(D.seg, kind() === 'roc' ? 'Which model' : kind() === 'shift' ? 'Which crowd' : 'How many lines',
      kind() === 'roc' ? [['A', 'Model A'], ['B', 'Model B']] : kind() === 'shift' ? [['clinic', 'Clinic'], ['town', 'Town', S.guess == null]] : grouped() ? [[true, 'One line for all'], [false, 'A line each']] : null,
      kind() === 'roc' ? S.model : kind() === 'shift' ? S.crowd : S.linked, kind() === 'roc' ? setModel : kind() === 'shift' ? setCrowd : setLinked);
    seg(D.seg2, 'Which score', kind() === 'shift' && S.crowd === 'town' ? [[false, 'Clinic score'], [true, 'Adjusted score']] : null, S.adj, setAdj);
    const want = grouped() && !S.linked ? lv.groups : [grouped() ? 'Both' : 'Line'];
    if (D.levers.dataset.k !== want.join()) {
      D.levers.dataset.k = want.join(); D.levers.innerHTML = '';
      want.forEach((name, i) => {
        const inp = el('input', { type: 'range', min: 0, max: 100, step: 1, 'aria-label': want.length > 1 ? `Line for ${name}` : 'Your line' }), out = el('output', { class: 'num lever__val' });
        const nudge = d => el('button', { class: 'btn btn--icon btn--sm', type: 'button', 'aria-label': `${want.length > 1 ? name + ': ' : ''}move the line ${d > 0 ? 'up' : 'down'} by one`, html: PAI.icon(d > 0 ? 'plus' : 'minus'), onclick: () => { S.active = i; setLine(i, S.t[i] + d); say(); } });
        inp.addEventListener('input', () => { S.active = i; setLine(i, +inp.value); }); inp.addEventListener('change', say);
        D.levers.append(el('div', { class: 'lever' }, [el('span', { class: 'lever__name' + (name.length > 7 ? ' lever__name--long' : ''), text: name }), el('div', { class: 'lever__ctl' }, [nudge(-1), inp, nudge(1), out])]));
      });
    }
    $$('.lever', D.levers).forEach((n, i) => { const inp = $('input', n); if (+inp.value !== S.t[i]) inp.value = S.t[i]; inp.disabled = S.done; $('output', n).textContent = S.t[i]; $$('button', n).forEach(b => { b.disabled = S.done; }); });
    D.pairs.hidden = kind() !== 'roc'; D.pairs.disabled = D.hint.disabled = S.done; D.submit.disabled = S.done && !S.ended;
    const left = Math.max(0, S.tries), word = lv.hidden ? ['look', 'looks'] : ['try', 'tries'];
    D.submitLbl.innerHTML = S.ended ? 'Play this level again' : kind() === 'shift' && S.guess == null ? 'Take it to the town' : kind() === 'shift' && S.crowd !== 'town' ? 'Back to the town' : `${lv.hidden ? 'Test on hidden loans' : 'Hold this line'}<span class="sub__n"> (${left} ${word[left === 1 ? 0 : 1]})</span>`;
  }

  /* ------------------------------------------------------------ hint: where the goal is met */

  /* a bill can dip under its limit, rise and dip again: the band must hold passing lines only */
  function longestRun(ts) { let best = [ts[0], ts[0]], a = ts[0]; ts.forEach((t, i) => { if (i && t !== ts[i - 1] + 1) a = t; if (t - a > best[1] - best[0]) best = [a, t]; }); return best; }
  function hint() {
    if (S.done) return; const ok = [];
    if (kind() === 'shift' && S.guess == null) { ui.toast('Press “Take it to the town” and make a guess. There is no wrong one.'); return; }
    if (kind() === 'roc' && !(isTraced('A') && isTraced('B'))) { ui.toast('First trace both curves from end to end. The answer is in the green strip on the left.'); return; }
    if (kind() === 'shift' && S.crowd !== 'town') setCrowd('town');      // the goal is about the town
    S.hints++; PAI.sfx.unlock(); S.goalBands = null;
    if (!grouped()) {
      for (let t = 0; t <= 100; t++) if (judge([t, t]).ok) ok.push(t);
      if (!ok.length && kind() === 'roc') S.note = 'Model A never reaches the goal inside the 5% strip, wherever you put the line. Its higher AUC is earned further right. Try Model B.'; else S.goalBands = [longestRun(ok)];
    } else {
      if (S.linked) { setLinked(false); }
      let best = null; const need = kind() === 'clash' ? (S.kept.flag && !S.kept.err ? 'err' : 'flag') : 'ok';
      /* the pair of lines deepest inside the goal: the one with most passing neighbours */
      const pass = new Set(), base = S.shown === 'new' ? S.data : people(); for (let a = 0; a <= 100; a++) for (let b = 0; b <= 100; b++) if (S.lv.judge({ t: [a, b], people: base })[need]) pass.add(a * 101 + b);
      pass.forEach(k => { const a = Math.floor(k / 101), b = k % 101; let n = 0; for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) if (a + x >= 0 && b + y >= 0 && b + y <= 100 && pass.has((a + x) * 101 + b + y)) n++; if (!best || n > best.n) best = { a, b, n }; });
      S.goalBands = [[best.a - 1, best.a + 1], [best.b - 1, best.b + 1]]; S.solution = [best.a, best.b];
    }
    if (S.goalBands) S.tip = grouped() ? 'Put each line inside its yellow band.' : 'The goal is met inside the yellow band.';
    D.live.textContent = S.goalBands ? S.goalBands.map(([a, b], i) => `${grouped() ? S.lv.groups[i] + ': ' : ''}the goal is met between ${a} and ${b}.`).join(' ') : S.note;
    paint(true); paintControls();
  }

  /* ------------------------------------------------------------ submit */

  function submit() {
    if (shell.busy()) return; if (S.ended) { shell.load(shell.idx, true); return; } if (S.done) return;
    if (kind() === 'shift' && S.guess == null) return askGuess();
    if (kind() === 'shift' && S.crowd !== 'town') { setCrowd('town'); return; }
    if (S.lv.hidden) { S.shown = 'new'; build(true); }
    const j = judge(S.t); S.tries--;
    if (!j.ok) {
      S.firstTry = false; PAI.sfx.bad(); S.note = j.why + (S.lv.hidden && S.tries > 0 ? ' Move a line to go back to the loans you can see.' : '');
      if (S.tries <= 0) return lose(j.why);
      shell.banner('Not yet', S.lv.hidden ? 'on the hidden loans' : '', 'hot'); paint(true); paintControls(); D.live.textContent = j.why; const sc = $('.side__scroll'); D.inspect.scrollIntoView ? sc.scrollTo({ top: Math.max(0, D.inspect.offsetTop - sc.offsetTop - 12) }) : 0; return;
    }
    if (kind() === 'cost') {
      S.bills.push({ t: S.t[0], v: j.value, min: E.cheapest(S.data, S.lv.rounds[S.round].price).cost });
      if (S.round === 0) { S.round = 1; S.seen = Array(101).fill(false); S.seen[S.t[0]] = true; S.goalBands = null; S.note = ''; PAI.sfx.ok(); shell.banner('New customer', 'Lifts: a miss now costs €400', 'warn'); S.tip = `Garden chairs cost ${euro(j.value)}. Now the same parts and the same scores, with new prices.`; D.live.textContent = S.tip; $('#goalText').innerHTML = S.lv.rounds[1].html; build(true); paintControls(); return; }
    }
    if (kind() === 'clash') return defend(j);
    win(j);
  }

  function askGuess() {
    const c = E.counts(S.data.clinic, 50), r = E.rates(c);
    const m = ui.modal({ title: 'Guess first.', html: `<div class="guess"><p>In the clinic, <b>${pct(r.prec)}</b> of the people flagged at 50 really have the disease. Now the same model, with the same line at 50, goes to the town, where only <b>4 in 100</b> people have it.</p><label for="gs">Of every 100 people flagged in town, how many really have it?</label><output id="gsOut" for="gs">50</output><input type="range" id="gs" min="0" max="100" value="50"></div>`,
      actions: [{ label: 'Lock in my guess', kind: 'go', icon: 'lock', onClick: () => { S.guess = +inp.value; S.truth = E.rates(E.counts(S.data.town, 50)).prec; S.t = [50, 50]; S.crowd = 'town'; build(true); paintControls(); D.live.textContent = `In town ${pct(S.truth)} of the flags are right. You said ${S.guess}%.`; PAI.sfx.whoosh(true); shell.banner(pct(S.truth), `of the flags are right. You said ${S.guess}%`, Math.abs(S.guess - pts(S.truth)) <= 15 ? 'ok' : 'hot'); } }] });
    const inp = $('#gs', m.el); inp.addEventListener('input', () => { $('#gsOut', m.el).textContent = inp.value; }); inp.focus();
  }

  /* level 6: either promise wins, but someone will ask about the other one */
  function defend(j) {
    S.tries++;                                    // a kept promise is never a used-up try
    const G = E.gaps(S.data, S.t), a = G.r[0], b = G.r[1], flag = j.flag, A = {
      flag: { kept: `You kept promise 1: a flag is right ${pct(a.prec)} of the time in Group 1 and ${pct(b.prec)} in Group 2.`, q: `“My form was correct and you still held it. In Group 1 you hold ${pct(a.fa)} of the correct forms, in Group 2 ${pct(b.fa)}. How is that fair?”`, who: 'someone whose correct form was held',
        r: [['“A flag has to mean the same for everyone, or nobody can act on it.”', 'You put the people who <b>use</b> the flag first. The price is paid by people with correct forms in the group where mistakes are more common.'], ['“The mistakes really are more common there. The score is honest about that.”', 'True in this crowd. But ask where the difference comes from: if one group gets harder forms or less help, an honest score passes that on.'], ['“It is not fair to you. I will make being held cost you as little as possible.”', 'You moved the question from the line to what a flag <b>does</b>. Often that is the change that helps most.']] },
      err: { kept: `You kept promise 2: hit rates of ${pct(a.hit)} and ${pct(b.hit)}, false alarms of ${pct(a.fa)} and ${pct(b.fa)}.`, q: `“When I open a flagged form from Group 1, there is a mistake in it ${pct(a.prec)} of the time. For Group 2 it is ${pct(b.prec)}. Why should I trust the flag?”`, who: 'the colleague who checks the forms',
        r: [['“Because nobody should wait more often just for being in one group.”', 'You put the people who are <b>flagged</b> first. The price: a flag now means something different in each group, and the checker has to know that.'], ['“I would rather you do some checks for nothing than miss more mistakes in one group.”', 'You accept extra work to treat the groups alike. That is a decision about resources, and it should be made in the open.'], ['“You should not trust it blindly, in either group.”', 'Fair. Then the flag is a reason to look, not a verdict, and the checker needs time to look properly.']] } }[flag ? 'flag' : 'err'];
    const m = ui.modal({ title: 'Defend your line.', html: `<p>${A.kept}</p><blockquote class="quote">${A.q}<cite>${A.who}</cite></blockquote><p>What do you answer? There is no wrong answer, but each one commits you to something.</p><div class="reasons">${A.r.map((r, i) => `<button class="lv" type="button" data-r="${i}"><span>${r[0]}</span>${PAI.icon('chevron-right')}</button>`).join('')}</div>` });
    $$('.reasons .lv', m.el).forEach(n => n.addEventListener('click', () => { const r = A.r[+n.dataset.r]; m.close(); win(Object.assign({ said: r }, j)); }));
    const f = $('.reasons .lv', m.el); if (f) f.focus();
  }

  /* ------------------------------------------------------------ the end of a level */

  const vary = (fn, step) => { const p = []; for (let t = 0; t <= 100; t += step || 1) p.push([t, fn(t)]); return p; };
  function resultBits(j) {
    const lv = S.lv, ps = people(), t = S.t, c = E.counts(ps, t), r = E.rates(c), k = kind(), PC = { fy: v => Math.round(v * 100) + '%', y: [0, 1], x: [0, 100], xLabel: 'line' };
    if (k === 'one') return { nums: [{ label: 'Found', value: `${c.tp} of 40`, cls: 'c-test' }, { label: 'False alarms', value: c.fp }, { label: 'Your line', value: t[0] }],
      chart: ui.chart(Object.assign({ series: [{ name: 'ill people flagged', color: '#ec6842', pts: vary(x => E.rates(E.counts(ps, x)).hit) }, { name: 'healthy people flagged', color: '#00a6d6', dash: '6 5', pts: vary(x => E.rates(E.counts(ps, x)).fa) }], vline: { x: t[0], color: '#ffb81c' }, label: 'Share flagged for every possible line' }, PC)),
      learn: '<b>Both curves fall together.</b> Every step to the right spares healthy people and loses ill ones. The model sets how far apart the curves are. You set where to stand on them.' };
    if (k === 'cost') return { nums: S.bills.map((b, i) => ({ label: lv.rounds[i].name, value: euro(b.v) })).concat(S.bills.map((b, i) => ({ label: i ? 'line for lifts' : 'line for chairs', value: b.t }))),
      chart: ui.chart({ series: lv.rounds.map((rd, i) => { const mx = E.cheapest(ps, rd.price).cost; return { name: rd.name, color: i ? '#ec6842' : '#00a6d6', dash: i ? '6 5' : '', pts: vary(x => E.cost(E.counts(ps, x), rd.price) / mx) }; }), x: [0, 100], y: [0, 6], yTicks: [1, 3, 6], fy: v => v + '×', xLabel: 'line', label: 'The bill for every line, as a multiple of the cheapest' }),
      learn: `<b>Same model, two lines.</b> The chart shows each bill as a multiple of its cheapest. If the scores are honest, the best line is the price of a false alarm divided by both prices together: 30 ÷ 40 = <b>75</b> for chairs, 20 ÷ 420 = <b>5</b> for lifts. You used ${S.bills.map(b => b.t).join(' and ')}.` };
    if (k === 'roc') { const cv = m => E.roc(S.data[m]).map(p => [p.fa, p.hit]); return { nums: [{ label: 'Model', value: S.model }, { label: 'Fakes caught', value: pct(r.hit), cls: 'c-test' }, { label: 'Honest removed', value: pct(r.fa), cls: 'c-train' }],
      chart: ui.chart({ series: [{ name: `Model A, AUC ${E.auc(S.data.A).toFixed(2)}`, color: '#eef3f7', pts: cv('A') }, { name: `Model B, AUC ${E.auc(S.data.B).toFixed(2)}`, color: '#6cc24a', dash: '7 5', pts: cv('B') }], x: [0, 1], y: [0, 1], vline: { x: 0.05, color: '#ffb81c' }, fx: PC.fy, fy: PC.fy, xLabel: 'honest reviews removed', h: 210, label: 'ROC curves of both models' }),
      learn: '<b>The curves cross.</b> Model A has the larger area, but left of the yellow line, where this shop has to work, Model B catches more. Compare models at the line you will use, not only by AUC.' }; }
    if (k === 'shift') { const W = b => vary(x => { const q = E.rates(E.counts(S.data.clinic, x)); return x > 96 ? NaN : E.precisionAt(q.hit, q.fa, b); }); return { nums: [{ label: 'Your guess', value: S.guess + '%' }, { label: 'At 50 it was', value: pct(S.truth), cls: 'c-test' }, { label: 'Now', value: pct(r.prec) }],
      chart: ui.chart(Object.assign({ series: [{ name: 'clinic, 40% have it', color: '#eef3f7', pts: W(0.4) }, { name: 'town, 4% have it', color: '#ffb81c', dash: '6 5', pts: W(0.04) }], label: 'Precision for every line, in the clinic and in the town' }, PC, { xLabel: 'line (clinic score)' })),
      learn: `<b>The model did not change, the crowd did.</b> With the same hit rate and false-alarm rate, precision depends on how common the disease is. ${S.adj ? 'You also adjusted the score, so that 30 means 30 in 100 again, here in town.' : 'Try <b>Adjusted score</b> next time: it relabels the scores so that 30 means 30 in 100 again.'}` }; }
    if (k === 'groups') { const G = E.gaps(ps, t), one = E.gaps(ps, 40); return { nums: [{ label: 'Group 1 found', value: pct(G.r[0].hit) }, { label: 'Group 2 found', value: pct(G.r[1].hit) }, { label: 'Mentors', value: j.used || c.tp + c.fp }],
      chart: ui.chart(Object.assign({ series: [{ name: 'Group 1', color: '#eef3f7', pts: vary(x => E.gaps(ps, x).r[0].hit) }, { name: 'Group 2', color: '#ffb81c', dash: '6 5', pts: vary(x => E.gaps(ps, x).r[1].hit) }], label: 'Hit rate in each group for every line' }, PC)),
      learn: `<b>Equal treatment of scores was not equal treatment of people.</b> One line at 40 finds ${pct(one.r[0].hit)} of Group 1 and ${pct(one.r[1].hit)} of Group 2. Two lines (${t.join(' and ')}) repair the chance, not the cause: a better cure is a model that reads both groups equally well.` }; }
    if (k === 'clash') { const G = E.gaps(ps, t), ks = j.flag ? '1' : '2'; return { nums: [{ label: 'Promise kept', value: ks }, { label: 'Precision gap', value: pts(G.prec) }, { label: 'Hit-rate gap', value: pts(G.hit) }, { label: 'False-alarm gap', value: pts(G.fa) }],
      extra: j.said ? `<div class="casebox"><span class="label">Your answer</span><p>${j.said[0]}</p><p>${j.said[1]}</p></div>` : '',
      learn: `<b>It is arithmetic, not bad will.</b> Give both groups the same hit rate of 70% and false-alarm rate of 20%. Then a flag is right ${pct(E.precisionAt(0.7, 0.2, 0.45))} of the time where 45% of forms have a mistake, and ${pct(E.precisionAt(0.7, 0.2, 0.2))} where 20% have. Only equal base rates, or flags that are never wrong, would escape this.` }; }
    const G = E.gaps(ps, t), one = E.gaps(ps, 17), oc = E.cost(E.counts(ps, 17), lv.price); return { nums: [{ label: 'Cost, hidden loans', value: E.cost(c, lv.price) }, { label: 'Gap', value: `${pts(G.fa)} pts` }, { label: 'Your lines', value: t.join(' · ') }],
      chart: ui.chart({ series: [{ name: 'cost with one line for all', color: '#ffb81c', pts: vary(x => E.cost(E.counts(ps, x), lv.price)) }], x: [0, 100], y: [200, 760], hline: { y: lv.goal.cost, color: '#6cc24a' }, xLabel: 'line', label: 'Cost on the hidden loans for every single line' }),
      extra: '<p class="say">What this does not settle: whether using age to set a line is allowed or right, whether these outcomes were recorded fairly, and what happened to everyone who was never given a loan.</p>',
      learn: `<b>The usual cut at 50 would cost ${E.cost(E.counts(ps, 50), lv.price)}.</b> One line at 17, straight from the prices, costs ${oc} but turns down ${pct(one.r[0].fa)} of the good payers aged 25 or under against ${pct(one.r[1].fa)} of the others. Your two lines cost ${E.cost(c, lv.price)} with a gap of ${pts(G.fa)} points. The model never saw anyone’s age.` };
  }

  function starsFor() {
    const k = kind(), lv = S.lv, ctx = { t: S.t, people: S.data };
    const best = k === 'one' || k === 'groups' ? lv.best(ctx) : k === 'cost' ? S.bills.every(b => b.v <= b.min * 1.05) : k === 'roc' ? S.firstTry && isTraced('A') && isTraced('B') : k === 'shift' ? Math.abs(S.guess - pts(S.truth)) <= 15 : k === 'clash' ? S.kept.flag && S.kept.err : S.firstTry;
    return { best, n: clamp((best ? 3 : 2) - (S.hints > 1 ? 1 : 0), 1, 3) };
  }
  /* the shared dialog focuses its main button, which scrolls a long result to the end: start at the stars instead */
  const fromTheTop = n => { const r = $('.modal .result'); if (r) { r.closest('.modal__card').scrollTop = 0; if (S.done) { S.ended = true; paintControls(); } } else if (n < 60) setTimeout(() => fromTheTop(n + 1), 50); };
  const endState = () => { fromTheTop(0); S.done = true; S.note = ''; paint(true); paintControls(); };
  function win(j) {
    const bits = resultBits(j), s = starsFor(); endState();
    shell.finish(Object.assign({ success: true, stars: s.n, burstAt: D.svg, sub: '' }, bits, { extra: (bits.extra || '') + (s.n < 3 ? `<p class="starnote">Third star: ${S.lv.star}${S.hints > 1 ? ', with one hint at most' : ''}.</p>` : '') }));
  }
  function lose(why) { endState(); shell.finish({ success: false, lost: why, learn: '<b>Look at both numbers before you hold the line.</b> Moving it always helps one of them and hurts the other.' }); }

  /* ------------------------------------------------------------ levels */

  function onLoad(lv) {
    Object.assign(S, { lv, data: lv.people(), test: lv.test ? lv.test() : null, t: lv.start.slice(), linked: true, model: 'A', crowd: 'clinic', adj: false, round: 0, hints: 0, tries: lv.tries, guess: null, truth: null, kept: { flag: false, err: false }, shown: 'past', goalBands: null, solution: null, done: false, ended: false, note: '', firstTry: true, bills: [], active: 0, moved: false, tip: '', lastPair: '', rng: rngFor('line-pairs'), pairs: { A: { n: 0, w: 0 }, B: { n: 0, w: 0 } }, seen: null });
    if (lv.kind === 'cost') { S.seen = Array(101).fill(false); S.seen[S.t[0]] = true; $('#goalText').innerHTML = lv.rounds[0].html; }
    if (lv.kind === 'roc') { S.seen = { A: Array(101).fill(false), B: Array(101).fill(false) }; S.seen.A[S.t[0]] = true; }
    D.levers.dataset.k = ''; D.seg.dataset.k = ''; build(true); paintControls();
  }

  const shell = PAI.shell({
    key: 'line', title: 'Draw the Line', levels: LEVELS, brief: Object.assign({ doneLabel: 'Draw the line' }, window.LN_BRIEF), onLoad,
    /* a key that is held down must not spend hints or tries */
    keys: { h: e => e.repeat || hint(), p: drawPairs, m: () => setModel(S.model === 'A' ? 'B' : 'A'), l: () => setLinked(!S.linked), 1: () => focusLine(0), 2: () => focusLine(1), Enter: e => e.repeat || submit() },
  });
  function focusLine(i) { const p = P.find(k => k.ti === i); if (p) p.h.focus(); }

  D.hint.addEventListener('click', hint); D.pairs.addEventListener('click', drawPairs); 
  D.submit.addEventListener('click', e => { if (e.detail < 2) submit(); });      // a double click is one answer, not two
  D.submit.addEventListener('keydown', e => { if (e.repeat) e.preventDefault(); });
  /* arrows move the line even when nothing is focused; a focused slider handles its own */
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || shell.busy() || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    if (e.target.closest && e.target.closest('input, select, textarea, .side__scroll')) return;
    e.preventDefault(); setLine(S.active, S.t[S.active] + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1));
  });
  new ResizeObserver(() => { const w = D.svg.clientWidth, h = D.svg.clientHeight; if (S.lv && (!S.size || S.size[0] !== w || S.size[1] !== h)) build(); }).observe(D.svg);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => S.lv && !S.done && paintSide());

  shell.start();

  /* plays the current level to a win through the same functions the controls call (used by the browser tests) */
  function solve() {
    const go = (i, v) => setLine(i, v), k = kind();
    if (k === 'cost') { go(0, 75); submit(); go(0, 3); submit(); return; }
    if (k === 'roc') { go(0, 0); go(0, 100); setModel('B'); go(0, 0); go(0, 100); go(0, 81); submit(); return; }
    if (k === 'shift') { if (S.guess == null) { submit(); $('#gs').value = 35; $('.modal .btn--go').click(); } go(0, 80); submit(); return; }
    if (k === 'one') { go(0, 34); submit(); return; }
    setLinked(false); hint(); const s = S.solution; go(0, s[0]); go(1, s[1]);
    if (k === 'clash') { hint(); go(0, S.solution[0]); go(1, S.solution[1]); submit(); $('.reasons .lv').click(); return; }
    submit();
  }
  window.PAI_GAME = { shell, S, solve, setLine };
})();
