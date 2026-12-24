/* Branch Out: the game. */
(function () {
  'use strict';
  const { $, $$, el, esc, sleep, clamp } = PAI;
  const { LEVELS, dataFor, visitorsFor } = window.BR, T = window.TR;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.append(n); return n; };

  const D = {
    plane: $('#plane'), tree: $('#tree'), inspect: $('#inspect'), banner: $('#banner'),
    lvName: $('#lvName'), lvConcept: $('#lvConcept'), goalText: $('#goalText'), mAcc: $('#mAcc'), mAccBar: $('#mAccBar'), mAccGoal: $('#mAccGoal'), mAccLbl: $('#mAccLbl'), mLeaves: $('#mLeaves'), mDots: $('#mDots'),
    axX: $('#axX'), axY: $('#axY'), btnHint: $('#btnHint'), btnUndo: $('#btnUndo'), btnCut: $('#btnCut'), btnSubmit: $('#btnSubmit'), submitLbl: $('#submitLbl'), toolHint: $('#toolHint'), levelLabel: $('#levelLabel'),
    testLegend: $('.legend__test'), legA: $('#legA'), legB: $('#legB'), btnVisit: $('#btnVisit'),
  };

  /* plot geometry inside the 640 x 640 viewBox */
  const M = { l: 44, t: 16, size: 576 }, sc = M.size / 6;
  const X = x => M.l + (x + 3) * sc, Y = y => M.t + (3 - y) * sc;
  const toWorld = (px, py) => ({ x: (px - M.l) / sc - 3, y: 3 - (py - M.t) / sc });

  const S = { arithOpen: false, idx: 0, lv: null, train: [], test: [], tree: null, hist: [], routes: null, axis: 'x', pointer: null, preview: null, target: null, hint: null, hints: 0, submitsLeft: 0, revealed: false, done: false, lastCut: null, dotEls: [], bot: null };
  const L = {};   // svg layers

  /* ------------------------------------------------------------ progress */

  const prog = {
    get() { return PAI.progress.get('branch'); },
    level(id) { return (this.get().levels || {})[id]; },
    set(id, d) { PAI.progress.merge('branch', { levels: Object.assign({}, this.get().levels, { [id]: d }) }); },
    unlocked() { if (PAI.unlockAll()) return LEVELS.length; let n = 1; while (n < LEVELS.length && this.level(LEVELS[n - 1].id)) n++; return n; },
  };

  const pct = v => Math.round(v * 100) + '%';
  const f3 = v => v.toFixed(3);
  /* each level is a case: real names for the classes and the two features. The plane stays in -3..3 inside; the player sees real units. */
  const AXD = a => S.lv.case.axes[a];
  const nm = c => S.lv.case.names[c];
  const rv = (a, z) => AXD(a).lo + (z + 3) / 6 * (AXD(a).hi - AXD(a).lo);
  const fv = (a, z) => { const d = AXD(a); return d.fmt ? d.fmt(z) : String(+rv(a, z).toFixed(d.dec)); };
  const valText = (a, z) => { const d = AXD(a); return d.fmt ? (z < 0 ? 'down' : 'up') : rv(a, z).toFixed(d.dec); };
  const ax = a => AXD(a).short;
  const thr = (a, t) => { const d = AXD(a); return d.say ? d.say(t) : `${d.short} ≤ ${rv(a, t).toFixed(d.dec)}`; };

  /* ------------------------------------------------------------ the plane */

  function buildPlane() {
    D.plane.textContent = '';
    ['grid', 'regions', 'cuts', 'pts', 'test', 'prev', 'hint', 'visit', 'axes'].forEach(k => (L[k] = sv('g', { class: 'L-' + k }, D.plane)));
    for (let v = -3; v <= 3; v++) {
      sv('line', { class: 'grid-line' + (v === 0 ? ' grid-line--major' : ''), x1: X(v), y1: M.t, x2: X(v), y2: M.t + M.size }, L.grid);
      sv('line', { class: 'grid-line' + (v === 0 ? ' grid-line--major' : ''), x1: M.l, y1: Y(v), x2: M.l + M.size, y2: Y(v) }, L.grid);
      const tx = sv('text', { class: 'axis-t', x: X(v), y: M.t + M.size + 16, 'text-anchor': 'middle' }, L.axes); tx.textContent = fv('x', v);
      const ty = sv('text', { class: 'axis-t', x: M.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, L.axes); ty.textContent = fv('y', v);
    }
    sv('rect', { class: 'frame', x: M.l, y: M.t, width: M.size, height: M.size }, L.axes);
    const nx = sv('text', { class: 'axis-n', x: M.l + M.size / 2, y: M.t + M.size + 34, 'text-anchor': 'middle' }, L.axes); nx.textContent = AXD('x').name;
    const ny = sv('text', { class: 'axis-n', x: 14, y: M.t + M.size / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${M.t + M.size / 2})` }, L.axes); ny.textContent = AXD('y').name;
    S.dotEls = S.train.map(p => {
      const e = p.c ? sv('rect', { class: 'dot dot--B', x: X(p.x) - 5.5, y: Y(p.y) - 5.5, width: 11, height: 11, rx: 2 }, L.pts) : sv('circle', { class: 'dot dot--A', cx: X(p.x), cy: Y(p.y), r: 6 }, L.pts);
      return e;
    });
  }

  function renderRegions() {
    L.regions.textContent = '';
    T.leaves(S.tree).forEach(l => {
      const ps = S.routes.get(l.id) || [], pure = ps.length ? Math.max(l.n[0], l.n[1]) / ps.length : 1;
      sv('rect', { class: 'reg reg--' + (l.label ? 'B' : 'A'), x: X(l.b.x0), y: Y(l.b.y1), width: (l.b.x1 - l.b.x0) * sc, height: (l.b.y1 - l.b.y0) * sc, opacity: String(0.5 + 0.5 * pure) }, L.regions);
    });
  }
  function renderCuts() {
    L.cuts.textContent = '';
    T.nodes(S.tree).filter(n => n.split).forEach(n => {
      const s = n.split, b = n.b;
      const line = s.axis === 'x' ? sv('line', { class: 'cut' + (n.id === S.lastCut ? ' cut--new' : ''), x1: X(s.t), y1: Y(b.y1), x2: X(s.t), y2: Y(b.y0) }, L.cuts) : sv('line', { class: 'cut' + (n.id === S.lastCut ? ' cut--new' : ''), x1: X(b.x0), y1: Y(s.t), x2: X(b.x1), y2: Y(s.t) }, L.cuts);
      line.dataset.id = n.id;
    });
  }
  function markMisses() {
    S.train.forEach((p, i) => S.dotEls[i].classList.toggle('is-bad', T.predict(S.tree, p) !== p.c));
  }

  /* ------------------------------------------------------------ the tree diagram */

  function renderTree() {
    const svg = D.tree; svg.textContent = '';
    let slot = 0, maxD = 0; const pos = new Map();
    (function go(n, d) { maxD = Math.max(maxD, d); if (!n.split) { pos.set(n.id, { s: slot++, d }); return; } go(n.left, d + 1); go(n.right, d + 1); pos.set(n.id, { s: (pos.get(n.left.id).s + pos.get(n.right.id).s) / 2, d }); })(S.tree, 0);
    const sw = Math.max(62, Math.min(104, 400 / Math.max(slot, 1))), lh = 74, pad = 10, nw = Math.min(sw - 6, 84), nh = 40;
    const W = Math.max(slot, 1) * sw + pad * 2, H = (maxD + 1) * lh + pad * 2 - 14;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.maxWidth = Math.round(W * 1.2) + 'px';      // small trees stay small instead of filling the panel
    const cx = n => pad + pos.get(n.id).s * sw + sw / 2, cy = n => pad + pos.get(n.id).d * lh + nh / 2;
    const gE = sv('g', null, svg), gN = sv('g', null, svg);
    T.nodes(S.tree).forEach(n => {
      if (n.split) [[n.left, 'yes'], [n.right, 'no']].forEach(([c, lab]) => {
        sv('path', { class: 'te', d: `M${cx(n)} ${cy(n) + nh / 2} C${cx(n)} ${cy(n) + nh / 2 + 18} ${cx(c)} ${cy(c) - nh / 2 - 18} ${cx(c)} ${cy(c) - nh / 2}` }, gE);
        const t = sv('text', { class: 'tl', x: (cx(n) + cx(c)) / 2 + (c === n.left ? -8 : 8), y: (cy(n) + cy(c)) / 2 + 3 }, gE); t.textContent = lab;
      });
    });
    T.nodes(S.tree).forEach(n => {
      const g = sv('g', { class: 'tn ' + (n.split ? 'tn--int' : 'tn--leaf ' + (n.label ? 'lB' : 'lA')), 'data-id': n.id, transform: `translate(${cx(n) - nw / 2},${cy(n) - nh / 2})` }, gN);
      sv('rect', { width: nw, height: nh }, g);
      const t1 = sv('text', { class: 't-c', x: nw / 2, y: 17 }, g), t2 = sv('text', { class: 't-s', x: nw / 2, y: 32 }, g);
      if (n.split) { t1.textContent = thr(n.split.axis, n.split.t); t2.textContent = n.split.gain != null ? `gain ${n.split.gain.toFixed(2)}` : `${n.n[0]} · ${n.n[1]}`; const ti = sv('title', null, g); ti.textContent = `${nm(0)} ${n.n[0]} · ${nm(1)} ${n.n[1]}. Click to prune this branch.`; g.addEventListener('click', () => pruneNode(n.id)); }
      else { t1.textContent = nm(n.label); t2.textContent = `${n.n[0]} · ${n.n[1]}`; }
      g.addEventListener('pointerenter', () => hoverRegion(n)); g.addEventListener('pointerleave', () => hoverRegion(null));
    });
  }

  function hoverRegion(n) {
    L.prev.querySelectorAll('.hoverreg--tree').forEach(e => e.remove());
    if (!n) return;
    sv('rect', { class: 'hoverreg hoverreg--tree', x: X(n.b.x0), y: Y(n.b.y1), width: (n.b.x1 - n.b.x0) * sc, height: (n.b.y1 - n.b.y0) * sc }, L.prev);
  }

  /* ------------------------------------------------------------ stats */

  function renderStats() {
    const lv = S.lv, g = lv.goal, leaves = T.leaves(S.tree).length, acc = T.accuracy(S.tree, S.train);
    D.mAcc.textContent = pct(acc); D.mAccBar.style.width = pct(acc);
    const meets = acc >= g.acc;
    if (g.on === 'train') { D.mAccGoal.hidden = false; D.mAccGoal.style.left = pct(g.acc); D.mAcc.classList.toggle('is-ok', meets); D.mAccBar.classList.toggle('is-ok', meets); D.mAccLbl.textContent = 'Training accuracy'; }
    else { D.mAccGoal.hidden = true; D.mAcc.classList.remove('is-ok'); D.mAccBar.classList.remove('is-ok'); D.mAccLbl.textContent = 'Training · not the goal'; }
    D.mLeaves.textContent = `${leaves} / ${g.maxLeaves}`; D.mLeaves.classList.toggle('is-bad', leaves > g.maxLeaves); D.mLeaves.classList.toggle('is-ok', leaves <= g.maxLeaves && leaves > 1);
    D.mDots.innerHTML = '';
    for (let i = 0; i < Math.max(g.maxLeaves, leaves); i++) D.mDots.append(el('i', { class: i >= g.maxLeaves ? 'over' : i < leaves ? 'on' : '' }));
    D.btnUndo.disabled = S.hist.length < 2 || S.done;
  }

  /* ------------------------------------------------------------ the preview and the Gini arithmetic */

  function clearPrev() { [...L.prev.children].forEach(c => { if (!c.classList.contains('hoverreg--tree')) c.remove(); }); S.preview = null; }

  function inspectEmpty(msg) {
    D.inspect.innerHTML = `<p class="empty">${msg || 'Move over the plane to preview a cut: the dashed line, and what it does to <b>Gini impurity</b>. No mouse? Tab to the plot, use the arrow keys, and press Enter to cut.'}</p>`;
  }

  /* how good a cut is, in words, next to the best cut available in the same region */
  function verdict(sp, best) {
    const bg = best ? best.gain : sp.gain;
    if (bg < 0.02) return ['none', 'No cut here helps yet'];
    if (sp.gain < 0.02) return ['zero', 'Useless: both sides stay mixed'];
    const r = sp.gain / bg;
    return r >= 0.97 ? ['best', 'The best cut here'] : r >= 0.7 ? ['good', 'A good cut'] : ['weak', 'A weak cut'];
  }

  function mathHtml(sp, ps, best, title) {
    const n = ps.length, a = sp.left[0] + sp.right[0], b = sp.left[1] + sp.right[1], nl = sp.left[0] + sp.left[1], nr = sp.right[0] + sp.right[1];
    const mix = (x, y) => `<span class="mix" aria-hidden="true"><i style="width:${((x / (x + y || 1)) * 100).toFixed(1)}%"></i></span>`;
    const row = (name, x, y, g) => `<div class="mixrow"><span class="mixrow__n">${name}</span>${mix(x, y)}<span class="mixrow__c">${esc(nm(0))} ${x} · ${esc(nm(1))} ${y}</span><b class="mixrow__g">${f3(g)}</b></div>`;
    const pf = (x, y) => (x + y ? (x / (x + y)).toFixed(2) : '0');
    if (sp.parent === 0) return `<div class="cutline"><span><b>${esc(title || thr(sp.axis, sp.t))}</b></span></div><p class="note">This region is already all one kind, so there is nothing left to separate. Cutting it cannot help.</p>`;
    const [vk, vt] = verdict(sp, best), top = sp.parent || 1;
    const fill = Math.max(0, Math.min(100, sp.gain / top * 100)), mark = best ? Math.max(0, Math.min(100, best.gain / top * 100)) : fill;
    const better = best && best.gain > sp.gain + 0.005 ? ` The best cut in this region would gain <b>${f3(best.gain)}</b> (${esc(thr(best.axis, best.t))}).` : '';
    return `<div class="cutline"><span><b>${esc(title || thr(sp.axis, sp.t))}</b> · splits ${n} points</span></div>
      <div class="gainbox gainbox--${vk}">
        <div class="gainbox__top"><div class="gainbox__num"><span class="label">Gain</span><b>${f3(sp.gain)}</b></div><span class="gainbox__v">${vt}</span></div>
        <div class="gmeter" aria-hidden="true"><i style="width:${fill.toFixed(1)}%"></i>${best ? `<u style="left:${mark.toFixed(1)}%" title="the best cut in this region"></u>` : ''}</div>
        <p class="gainbox__t"><b>Gain = how much cleaner the groups get.</b> Mixed-ness falls from <b>${f3(sp.parent)}</b> to <b>${f3(sp.weighted)}</b>.${better}</p>
      </div>
      ${row('Before', a, b, sp.parent)}${row('Left', sp.left[0], sp.left[1], sp.gl)}${row('Right', sp.right[0], sp.right[1], sp.gr)}
      <p class="gloss">The number on each row is its mixed-ness (Gini): 0 = all one kind, 0.5 = a fifty-fifty mix.</p>
      <details class="arith"${S.arithOpen ? ' open' : ''}><summary>Show the arithmetic</summary><div class="arith__body">
        <p>Before: G = 1 − (${pf(a, b)}² + ${pf(b, a)}²) = <b>${f3(sp.parent)}</b></p>
        <p>After: ${nl}/${n} · ${f3(sp.gl)} + ${nr}/${n} · ${f3(sp.gr)} = <b>${f3(sp.weighted)}</b></p>
        <p>Gain: ${f3(sp.parent)} − ${f3(sp.weighted)} = <b>${f3(sp.gain)}</b></p></div></details>`;
  }

  function updatePreview() {
    clearPrev();
    const p = S.pointer;
    if (!p || S.done) { if (!S.hint) inspectEmpty(); return; }
    if (p.x < -3 || p.x > 3 || p.y < -3 || p.y > 3) return;
    const leaf = T.findLeafAt(S.tree, p.x, p.y), ps = S.routes.get(leaf.id) || [];
    S.target = leaf;
    sv('rect', { class: 'hoverreg', x: X(leaf.b.x0), y: Y(leaf.b.y1), width: (leaf.b.x1 - leaf.b.x0) * sc, height: (leaf.b.y1 - leaf.b.y0) * sc }, L.prev);
    const axis = S.axis, cands = T.candidates(ps, axis);
    if (!cands.length) { inspectEmpty(`There is nothing to separate in this region along ${AXD(axis).name}. Try the other direction or another region.`); return; }
    const v = axis === 'x' ? p.x : p.y, t = cands.reduce((b, c) => (Math.abs(c - v) < Math.abs(b - v) ? c : b), cands[0]);
    const s = T.evalSplit(ps, axis, t); s.leaf = leaf; s.ps = ps; S.preview = s;
    const b = leaf.b;
    if (axis === 'x') {
      sv('rect', { class: 'prev-side--l', x: X(b.x0), y: Y(b.y1), width: (t - b.x0) * sc, height: (b.y1 - b.y0) * sc }, L.prev);
      sv('rect', { class: 'prev-side--r', x: X(t), y: Y(b.y1), width: (b.x1 - t) * sc, height: (b.y1 - b.y0) * sc }, L.prev);
      sv('line', { class: 'prev-line', x1: X(t), y1: Y(b.y1), x2: X(t), y2: Y(b.y0) }, L.prev);
      const lab = sv('text', { class: 'prev-label', x: X(t) + 6, y: Y(b.y1) + 16 }, L.prev); lab.textContent = thr('x', t);
    } else {
      sv('rect', { class: 'prev-side--l', x: X(b.x0), y: Y(t), width: (b.x1 - b.x0) * sc, height: (t - b.y0) * sc }, L.prev);
      sv('rect', { class: 'prev-side--r', x: X(b.x0), y: Y(b.y1), width: (b.x1 - b.x0) * sc, height: (b.y1 - t) * sc }, L.prev);
      sv('line', { class: 'prev-line', x1: X(b.x0), y1: Y(t), x2: X(b.x1), y2: Y(t) }, L.prev);
      const lab = sv('text', { class: 'prev-label', x: X(b.x0) + 8, y: Y(t) - 7 }, L.prev); lab.textContent = thr('y', t);
    }
    D.inspect.innerHTML = mathHtml(s, ps, T.bestSplit(ps));
  }

  /* ------------------------------------------------------------ a new case walks down the tree */

  function clearVisit() {
    S.visiting = (S.visiting || 0) + 1;
    if (L.visit) L.visit.textContent = '';
    D.tree.querySelectorAll('.is-path, .is-path-end').forEach(e => e.classList.remove('is-path', 'is-path-end'));
  }

  async function visit() {
    if (S.done || !S.visitors.length) return;
    clearVisit(); const run = S.visiting;
    const p = S.visitors[S.visitI++ % S.visitors.length], steps = []; let n = S.tree;
    while (n.split) { const a = n.split.axis, yes = p[a] <= n.split.t; steps.push({ n, a, yes }); n = yes ? n.left : n.right; }
    const leaf = n, pred = leaf.label, right = pred === p.c, x = X(p.x), y = Y(p.y), pause = () => sleep(PAI.reduced ? 0 : 480);
    const g = sv('g', { class: 'visitor' }, L.visit);
    sv('circle', { class: 'visitor__ring', cx: x, cy: y, r: 16 }, g);
    sv('path', { class: 'visitor__d', d: `M${x} ${y - 8} L${x + 8} ${y} L${x} ${y + 8} L${x - 8} ${y} Z` }, g);
    const html = list => `<div class="visit"><div class="cutline"><span><b>A new case arrives</b></span><span class="cutline__gain">${esc(AXD('x').short)} <b>${valText('x', p.x)}</b> · ${esc(AXD('y').short)} <b>${valText('y', p.y)}</b></span></div><ol class="visit__path">${list}</ol></div>`;
    const lis = [];
    D.inspect.innerHTML = html('');
    for (const st of steps) {
      await pause(); if (run !== S.visiting) return;
      const el0 = D.tree.querySelector(`.tn[data-id="${st.n.id}"]`); if (el0) el0.classList.add('is-path');
      lis.push(`<li>${esc(thr(st.a, st.n.split.t))}? <b>${st.yes ? 'yes' : 'no'}</b></li>`);
      D.inspect.innerHTML = html(lis.join('')); PAI.sfx.tick();
    }
    await pause(); if (run !== S.visiting) return;
    const lf = D.tree.querySelector(`.tn[data-id="${leaf.id}"]`); if (lf) lf.classList.add('is-path', 'is-path-end');
    g.classList.add(p.c ? 'visitor--B' : 'visitor--A');
    PAI.sfx[right ? 'ok' : 'bad']();
    D.inspect.innerHTML = html(lis.join('')) + `<p class="visit__verdict">The tree says <b>${esc(nm(pred))}</b>. In fact it is <b>${esc(nm(p.c))}</b>: <span class="${right ? 'is-ok' : 'is-bad'}">${right ? 'right' : 'wrong'}</span>.</p>`;
  }

  /* ------------------------------------------------------------ actions */

  function snapshot() { S.hist.push(T.clone(S.tree)); }

  function commit() {
    const pv = S.preview; if (!pv || S.done) return;
    T.applySplit(S.tree, pv.leaf, pv.ps, pv.axis, pv.t);
    pv.leaf.split.gain = +pv.gain.toFixed(3);
    S.lastCut = pv.leaf.id; S.hint = null; L.hint.textContent = '';
    snapshot(); PAI.sfx.split();
    refreshAll(); updatePreview(); checkGoal();
  }

  function pruneNode(id) {
    if (S.done) return;
    const n = T.nodes(S.tree).find(x => x.id === id); if (!n || !n.split) return;
    T.prune(n); S.hint = null; L.hint.textContent = ''; S.lastCut = null; snapshot(); PAI.sfx.tick(); refreshAll(); updatePreview();
  }

  function undo() {
    if (S.hist.length < 2 || S.done) return;
    S.hist.pop(); S.tree = T.clone(S.hist[S.hist.length - 1]); S.hint = null; S.target = null; L.hint.textContent = ''; S.lastCut = null; PAI.sfx.flip(); refreshAll(); updatePreview();
  }

  function showHint() {
    if (S.done) return;
    const leaves = T.leaves(S.tree);
    const mixed = l => (S.routes.get(l.id) || []).length * (1 - Math.max(l.n[0], l.n[1]) / Math.max(1, l.n[0] + l.n[1]));
    let leaf = null, best = null;
    /* the region under the pointer, looked up again in the tree as it is now */
    if (S.target) { const cur = T.nodes(S.tree).find(x => x.id === S.target.id); if (cur && !cur.split) { leaf = cur; best = T.bestSplit(S.routes.get(cur.id) || []); } }
    /* otherwise the most mixed region that can still be cut */
    if (!best) for (const l of leaves.slice().sort((p, q) => mixed(q) - mixed(p))) { const bs = T.bestSplit(S.routes.get(l.id) || []); if (bs) { leaf = l; best = bs; break; } }
    if (!best) { PAI.ui.toast('No region can be cut any further.'); return; }
    S.hints++; PAI.sfx.unlock();
    S.hint = { leaf, best }; L.hint.textContent = '';
    const b = leaf.b, ps = S.routes.get(leaf.id) || [];
    if (best.axis === 'x') sv('line', { class: 'hint-line', x1: X(best.t), y1: Y(b.y1), x2: X(best.t), y2: Y(b.y0) }, L.hint); else sv('line', { class: 'hint-line', x1: X(b.x0), y1: Y(best.t), x2: X(b.x1), y2: Y(best.t) }, L.hint);
    const lab = sv('text', { class: 'hint-label', x: best.axis === 'x' ? X(best.t) + 6 : X(b.x0) + 8, y: best.axis === 'x' ? Y(b.y0) - 8 : Y(best.t) - 8 }, L.hint); lab.textContent = `best: ${thr(best.axis, best.t)}`;
    const note = best.gain < 0.05 ? '<p class="note">No cut here has a real gain. A greedy algorithm has nothing to go on in a layout like this. Cut anyway: the next cuts do the work.</p>' : '';
    D.inspect.innerHTML = mathHtml(T.evalSplit(ps, best.axis, best.t), ps, best, `Best cut: ${thr(best.axis, best.t)}`) + note + `<p class="note">Hints used: ${S.hints}</p>`;
  }

  function refreshAll() {
    clearVisit();
    T.refresh(S.tree, S.train);
    S.routes = T.route(S.tree, S.train);
    renderRegions(); renderCuts(); markMisses(); renderTree(); renderStats(); renderTest();
  }

  function banner(label, sub, color) {
    D.banner.innerHTML = ''; if (PAI.reduced) return;
    const w = el('div', null, [el('span', { text: label }), el('small', { text: sub || '' })]);
    w.firstChild.style.setProperty('--bn', `var(--${color || 'chalk'})`); D.banner.append(w);
    setTimeout(() => { if (D.banner.firstChild === w) D.banner.innerHTML = ''; }, 2000);
  }

  /* ------------------------------------------------------------ goal, test reveal, results */

  function checkGoal() {
    const g = S.lv.goal; if (S.done || g.on !== 'train') return;
    if (T.accuracy(S.tree, S.train) >= g.acc && T.leaves(S.tree).length <= g.maxLeaves) finish(true);
  }

  function renderTest() {
    L.test.textContent = '';
    if (!S.revealed) return;
    S.test.forEach(p => {
      const ok = T.predict(S.tree, p) === p.c, x = X(p.x), y = Y(p.y), r = 6.4;
      sv('path', { class: `tdot tdot--${p.c ? 'B' : 'A'}${ok ? '' : ' is-bad'}`, d: `M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z` }, L.test);
    });
  }
  function revealTest() { S.revealed = true; D.testLegend.hidden = false; renderTest(); }

  function submit() {
    if (S.done || S.lv.goal.on !== 'test') return;
    const lv = S.lv, g = lv.goal, leaves = T.leaves(S.tree).length;
    S.submitsLeft--; revealTest();
    const acc = T.accuracy(S.tree, S.test), ok = acc >= g.acc && leaves <= g.maxLeaves;
    PAI.sfx[ok ? 'ok' : 'bad']();
    if (ok) return finish(true);
    if (S.submitsLeft <= 0) return finish(false);
    D.submitLbl.textContent = `Test again (${S.submitsLeft} left)`;
    const why = leaves > g.maxLeaves ? `That is ${leaves} leaves; the limit is ${g.maxLeaves}.` : `The goal is ${pct(g.acc)}.`;
    banner(pct(acc), 'on the hidden test points', 'hot');
    D.inspect.innerHTML = `<p class="empty"><b>${pct(acc)}</b> on the hidden test points, against ${pct(T.accuracy(S.tree, S.train))} on the training points. ${why} Adjust the tree and try once more. Each look at the test points makes it a worse test, which is why you only get ${lv.submits}.</p>`;
  }

  function curveSvg(rows, finalLeaves, maxLeaves) {
    const W = 420, H = 176, pl = 38, pr = 12, pt = 12, pb = 26, n = Math.max(maxLeaves, ...rows.map(r => r.k));
    const xs = k => pl + ((k - 1) / Math.max(1, n - 1)) * (W - pl - pr), lo = 0.4, ys = v => pt + (1 - (clamp(v, lo, 1) - lo) / (1 - lo)) * (H - pt - pb);
    let g = '';
    [0.5, 0.75, 1].forEach(v => { g += `<line x1="${pl}" y1="${ys(v)}" x2="${W - pr}" y2="${ys(v)}" stroke="rgba(170,195,225,.15)"/><text x="${pl - 6}" y="${ys(v) + 3}" text-anchor="end">${Math.round(v * 100)}%</text>`; });
    for (let k = 1; k <= n; k++) g += `<text x="${xs(k)}" y="${H - 8}" text-anchor="middle">${k}</text>`;
    g += `<text x="${W / 2}" y="${H - 0}" text-anchor="middle" style="font-size:9px"> </text>`;
    const path = key => rows.map((r, i) => `${i ? 'L' : 'M'}${xs(r.k).toFixed(1)} ${ys(r[key]).toFixed(1)}`).join(' ');
    g += `<line x1="${xs(finalLeaves)}" y1="${pt}" x2="${xs(finalLeaves)}" y2="${H - pb}" stroke="rgba(108, 194, 74,.6)" stroke-dasharray="3 4"/>`;
    g += `<path d="${path('train')}" fill="none" stroke="#00a6d6" stroke-width="4" stroke-linecap="round"/><path d="${path('test')}" fill="none" stroke="#ec6842" stroke-width="2" stroke-dasharray="6 5"/>`;
    rows.forEach(r => { g += `<circle cx="${xs(r.k)}" cy="${ys(r.train)}" r="3.6" fill="#00a6d6"/><rect x="${xs(r.k) - 3.4}" y="${ys(r.test) - 3.4}" width="6.8" height="6.8" fill="#ec6842"/>`; });
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Training and test accuracy as your tree grew">${g}</svg>`;
  }

  function finish(success) {
    S.done = true; revealTest(); renderStats();
    const lv = S.lv, g = lv.goal, leaves = T.leaves(S.tree).length;
    const trainAcc = T.accuracy(S.tree, S.train), testAcc = T.accuracy(S.tree, S.test);
    /* the replay: the last snapshot for every leaf count */
    const byLeaves = new Map(); S.hist.forEach(t => byLeaves.set(T.leaves(t).length, t));
    const rows = [...byLeaves.entries()].sort((a, b) => a[0] - b[0]).map(([k, t]) => ({ k, train: T.accuracy(t, S.train), test: T.accuracy(t, S.test) }));
    const best = rows.reduce((b, r) => (r.test > b.test ? r : b), rows[0]);
    let bot = null; if (lv.bot) { const bt = T.greedy(S.train, g.maxLeaves).tree; bot = { test: T.accuracy(bt, S.test), train: T.accuracy(bt, S.train), leaves: T.leaves(bt).length }; }
    const stars = !success ? 0 : leaves <= lv.par ? (S.hints <= 1 && (!bot || testAcc >= bot.test - 1e-9) ? 3 : 2) : 1;
    if (success) { const prev = prog.level(lv.id); prog.set(lv.id, { stars: Math.max(stars, prev ? prev.stars : 0), leaves: prev ? Math.min(prev.leaves, leaves) : leaves }); }
    const gap = trainAcc - testAcc;
    const learn = gap >= 0.1 ? `<b>Overfit.</b> Your tree scores ${pct(trainAcc)} on the points it saw and ${pct(testAcc)} on points it did not. Past ${best.k} ${best.k === 1 ? 'leaf' : 'leaves'}, extra cuts mostly memorised noise.` : lv.id === 3 ? `<b>Greedy has limits.</b> No first cut showed any gain, yet two cuts together separate the classes perfectly.` : `<b>It generalised.</b> ${pct(trainAcc)} on training points, ${pct(testAcc)} on hidden test points. The test points are what tell you whether a tree is any good.`;
    const hasNext = S.idx + 1 < LEVELS.length;
    const missed = S.test.filter(q => q.c && T.predict(S.tree, q) !== q.c).length, flagged = S.test.filter(q => !q.c && T.predict(S.tree, q) === 1).length;
    const stakes = `<p class="stakes">On ${S.test.length} new ${lv.case.noun}: <b>${missed}</b> ${esc(nm(1))} missed, <b>${flagged}</b> ${esc(nm(0))} wrongly flagged as ${esc(nm(1))}.</p>`;
    if (success) { PAI.sfx.win(); const r = D.plane.getBoundingClientRect(); PAI.ui.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 50, speed: 9 }); banner(success ? 'Solved' : 'Not this time', `${leaves} leaves · ${pct(testAcc)} on test`, 'ok'); } else PAI.sfx.lose();
    sleep(success ? 1300 : 300).then(() => {
      if (S.lv !== lv || !S.done) return;          // the player has already moved on
      PAI.ui.modal({
        title: success ? (stars === 3 ? 'Beautiful tree.' : 'Solved.') : 'Not this time.',
        html: `<div class="result">
          ${success ? `<div>${PAI.ui.starsHtml(stars)}</div>` : `<p>The goal was ${pct(g.acc)} on the ${g.on === 'test' ? 'hidden test points' : 'training points'} with at most ${g.maxLeaves} leaves.</p>`}
          <div class="result__nums"><div><span class="label">Leaves</span><b>${leaves}</b></div><div><span class="label">Training</span><b class="c-train">${pct(trainAcc)}</b></div><div><span class="label">Hidden test</span><b class="c-test">${pct(testAcc)}</b></div>${bot ? `<div><span class="label">CART bot test</span><b>${pct(bot.test)}</b></div>` : ''}</div>
          <div><p class="label" style="margin-bottom:8px">Accuracy as your tree grew</p>${curveSvg(rows, leaves, g.maxLeaves)}<p class="label" style="margin-top:6px"><span style="color:#00a6d6">● training</span> &nbsp; <span style="color:#ec6842">■ hidden test</span> &nbsp; leaves →</p></div>
          ${g.on === 'test' ? stakes : ''}
          <p class="learn">${learn}</p>
          ${success ? PAI.ui.realLine(lv.case.real) : ''}
          ${bot ? `<p class="learn" style="border-color:rgba(255, 184, 28,.5);background:rgba(255, 184, 28,.08)"><b>The bot.</b> A greedy CART with the same budget reaches ${pct(bot.test)} on the test points. ${testAcc >= bot.test - 1e-9 ? 'You matched or beat it.' : 'It did a little better this time.'}</p>` : ''}
        </div>`,
        actions: [
          { label: 'Try again', onClick: () => loadLevel(S.idx, true) },
          success && hasNext ? { label: 'Next level', kind: 'go', icon: 'chevron-right', onClick: () => loadLevel(S.idx + 1) } : success ? { label: 'What you just did', kind: 'go', icon: 'chevron-right', onClick: () => setTimeout(() => PAI.ui.finale('branch'), 60) } : { label: 'All levels', kind: 'go', onClick: () => openLevels() },
        ],
      });
    });
  }

  /* ------------------------------------------------------------ levels + modals */

  function loadLevel(idx, quiet) {
    const lv = LEVELS[idx]; S.idx = idx; S.lv = lv;
    const d = dataFor(lv); S.train = d.train; S.test = d.test;
    S.visitors = visitorsFor(lv); S.visitI = 0;
    Object.assign(S, { tree: T.newTree(S.train), hist: [], hint: null, hints: 0, submitsLeft: lv.submits, revealed: false, done: false, lastCut: null, pointer: null, preview: null, target: null });
    S.hist.push(T.clone(S.tree));
    buildPlane(); D.testLegend.hidden = true;
    D.lvName.textContent = lv.name; D.lvConcept.textContent = `Case ${lv.id} · ${lv.case.title}`; D.legA.textContent = nm(0); D.legB.textContent = nm(1); D.levelLabel.textContent = `Level ${lv.id}`;
    const g = lv.goal;
    D.goalText.innerHTML = g.on === 'train' ? `Reach <b>${pct(g.acc)}</b> training accuracy with at most <b>${g.maxLeaves} leaves</b>.` : `Get <b>${pct(g.acc)}</b> on <b>hidden test points</b> with at most <b>${g.maxLeaves} leaves</b>. ${lv.submits} tests allowed.`;
    D.btnSubmit.hidden = g.on !== 'test'; D.submitLbl.textContent = `Test my tree (${lv.submits} tries)`;
    document.title = `${lv.id}. ${lv.name} · Branch Out · Practical AI`;
    S.axis = 'x'; setAxis('x');
    refreshAll(); inspectEmpty();
    banner(`Level ${lv.id}`, lv.name, 'chalk');
    try { history.replaceState(null, '', `?level=${lv.id}${PAI.params.get('unlock') ? '&unlock=' + PAI.params.get('unlock') : ''}`); } catch (e) { /* file:// */ }
    if (!quiet && !(prog.get().briefed || {})[lv.id]) { PAI.progress.merge('branch', { briefed: Object.assign({}, prog.get().briefed, { [lv.id]: true }) }); setTimeout(() => briefing(lv), 250); }
  }

  function briefing(lv) {
    PAI.ui.modal({ title: `${lv.id}. ${lv.name}`, html: `${PAI.ui.caseStory(lv.case, lv.id)}<p class="chip chip--live" style="justify-self:start">${lv.concept}</p><ul class="lesson">${lv.lesson.map(l => `<li>${l}</li>`).join('')}</ul>`, actions: [{ label: 'Start', kind: 'go', icon: 'play' }] });
  }

  function openLevels() {
    const unlocked = prog.unlocked();
    const rows = LEVELS.map((lv, i) => { const p = prog.level(lv.id), locked = i >= unlocked; return `<button class="lv${i === S.idx ? ' is-current' : ''}" data-i="${i}" ${locked ? 'disabled' : ''} type="button"><span class="lv__n">${lv.id}</span><span class="lv__t"><b>${lv.name}</b><span>${lv.concept}</span></span>${locked ? PAI.icon('lock') : p ? PAI.ui.starsHtml(p.stars) : ''}</button>`; }).join('');
    const m = PAI.ui.modal({ title: 'Choose a level', html: `<div class="lv-grid">${rows}</div><p class="label">Each level unlocks when you solve the one before.</p>` });
    $$('.lv', m.el).forEach(b => b.addEventListener('click', () => { m.close(); loadLevel(+b.dataset.i); }));
  }

  function openBriefing(then) {
    PAI.briefing({ label: 'Briefing · Branch Out', pages: window.BR_BRIEF.pages, doneLabel: 'Start cutting', onDone: reason => { if (then) then(reason); } });
  }

  function setAxis(a) { S.axis = a; D.axX.setAttribute('aria-checked', String(a === 'x')); D.axY.setAttribute('aria-checked', String(a === 'y')); updatePreview(); }

  /* ------------------------------------------------------------ events */

  function pointerWorld(e) { const m = D.plane.getScreenCTM(); if (!m) return null; const pt = D.plane.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(m.inverse()); return toWorld(p.x, p.y); }
  D.plane.addEventListener('pointermove', e => { S.pointer = pointerWorld(e); updatePreview(); });
  D.plane.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; S.pointer = null; updatePreview(); });   // a lifted finger keeps its preview until you tap "Cut here"
  D.btnCut.hidden = !(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  D.plane.addEventListener('pointerdown', e => {
    S.pointer = pointerWorld(e); updatePreview();
    if (e.pointerType !== 'touch' && e.button === 0) commit();
  });
  D.btnCut.addEventListener('click', commit);

  /* the keyboard path through the plot (WCAG 2.1.1): the arrows along the cut direction step from one possible cut to the
     next inside the current region, the other two arrows walk across into neighbouring regions, Enter or Space cuts. */
  const KSTEP = 0.25;
  function keyMove(key) {
    const p = S.pointer ? { x: S.pointer.x, y: S.pointer.y } : { x: 0, y: 0 };
    const ax = key === 'ArrowLeft' || key === 'ArrowRight' ? 'x' : 'y', dir = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1;
    if (S.pointer && ax === S.axis && S.preview) {
      const cands = T.candidates(S.preview.ps, ax).slice().sort((a, b) => a - b), t = S.preview.t;
      const next = dir > 0 ? cands.find(c => c > t + 1e-9) : [...cands].reverse().find(c => c < t - 1e-9);
      p[ax] = next != null ? next : p[ax] + dir * KSTEP;
    } else if (S.pointer) p[ax] += dir * KSTEP;
    p.x = clamp(p.x, -2.99, 2.99); p.y = clamp(p.y, -2.99, 2.99);
    S.pointer = p; updatePreview();
  }
  D.plane.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal, .brief')) return;
    if (e.key.startsWith('Arrow')) keyMove(e.key);
    else if (e.key === 'Enter' || e.key === ' ') { if (!S.pointer) keyMove('ArrowRight'); else commit(); }
    else if (e.key === 'Escape') { S.pointer = null; updatePreview(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  D.plane.addEventListener('focus', () => { if (!S.pointer && D.plane.matches(':focus-visible')) keyMove('ArrowRight'); });
  D.axX.addEventListener('click', () => setAxis('x'));
  D.axY.addEventListener('click', () => setAxis('y'));
  D.btnHint.addEventListener('click', showHint);
  D.btnVisit.addEventListener('click', visit);
  D.btnUndo.addEventListener('click', undo);
  D.btnSubmit.addEventListener('click', submit);
  $('#btnLevels').addEventListener('click', openLevels);
  PAI.init({ help: () => openBriefing() });
  D.inspect.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('.arith')) S.arithOpen = e.target.open; }, true);
  document.addEventListener('keydown', e => {
    if (document.querySelector('.modal, .brief') || e.ctrlKey || e.metaKey || e.altKey || PAI.keyOwnedByControl(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'x') setAxis('x'); else if (k === 'y') setAxis('y'); else if (k === 'u') undo(); else if (k === 'h') showHint(); else if (k === 'n') visit();
    else if (k === 'enter' && !D.btnSubmit.hidden) submit();
  });

  const q = +PAI.params.get('level'), un = prog.unlocked();
  const firstOpen = LEVELS.findIndex(l => !prog.level(l.id));
  loadLevel(q >= 1 && q <= LEVELS.length && q <= un ? q - 1 : (firstOpen < 0 ? LEVELS.length - 1 : Math.min(firstOpen, un - 1)), true);
  const introNow = () => { if (!(prog.get().briefed || {})[S.lv.id]) { PAI.progress.merge('branch', { briefed: Object.assign({}, prog.get().briefed, { [S.lv.id]: true }) }); briefing(S.lv); } };
  if (!prog.get().seenBrief) { PAI.progress.merge('branch', { seenBrief: true }); setTimeout(() => openBriefing(introNow), 300); }
  else setTimeout(introNow, 400);

  window.BranchGame = { S, commit, loadLevel };
})();
