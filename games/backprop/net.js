/* Trace the Net: the network drawing, its camera, and the signals that travel along it.
   The diagram is quiet by default. Only the part of the network a step is about shows its numbers,
   and a camera moves to that part, so the picture stays readable at any window size. */
(function () {
  'use strict';
  const { clamp } = PAI;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.append(n);
    return n;
  };
  const fv = x => { if (x == null || isNaN(x)) return ''; let s = String(Number((+x).toFixed(6))); if (s === '-0') s = '0'; return s.replace('-', '−'); };
  const sub = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
  const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

  const R_IN = 30, R_N = 36, GAP_X = 290, GAP_Y = 186, MARGIN = 150, LOSS_W = 64, LOSS_H = 40, CALL_W = 118, ROW = 19;
  const GLYPH = {
    linear: 'M-9 5 L9 -5',
    sigmoid: 'M-10 5 C-3 5 -3 -5 0 -5 C3 -5 3 -5 10 -5',
    tanh: 'M-10 5 C-1 5 1 -5 10 -5',
    relu: 'M-10 5 L0 5 L10 -5',
  };

  function create(host, gen, S) {
    const svg = host.svg, wrap = host.wrap, g = gen.graph, V = gen.values, A = gen.after;
    svg.textContent = '';
    const defs = mk('defs', null, svg);
    defs.innerHTML =
      '<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<filter id="glowSoft" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>' +
      '<pattern id="dots" width="48" height="48" patternUnits="userSpaceOnUse"><circle cx="24" cy="24" r="1.3" fill="rgba(170,195,225,0.22)"/></pattern>';
    mk('rect', { class: 'grid', x: -3000, y: -3000, width: 7000, height: 7000, fill: 'url(#dots)' }, svg);
    const gEdges = mk('g', null, svg), gNodes = mk('g', null, svg), gCall = mk('g', null, svg), gTags = mk('g', null, svg), gFx = mk('g', null, svg);

    /* ---------------------------------------------------------- layout */
    const cols = g.layers + 2, counts = [g.nIn];
    for (let l = 1; l <= g.layers; l++) counts.push(g.neurons.filter(n => n.layer === l).length);
    const maxN = Math.max(...counts), H = GAP_Y * (maxN - 1), midY = H / 2 + MARGIN;
    const pos = {};
    for (let c = 0; c < cols - 1; c++) {
      const nodes = g.nodes.filter(n => n.layer === c);
      nodes.forEach((n, i) => { pos[n.id] = { x: MARGIN + c * GAP_X, y: midY + (i - (nodes.length - 1) / 2) * GAP_Y }; });
    }
    pos.L = { x: MARGIN + (cols - 1) * GAP_X, y: midY };
    const radius = id => (id === 'L' ? LOSS_W : id.startsWith('x') ? R_IN : R_N);
    const content = { x0: 0, y0: 0, x1: MARGIN * 2 + (cols - 1) * GAP_X, y1: MARGIN * 2 + H };

    /* ---------------------------------------------------------- parts */
    const edgeEl = {}, pillEl = {}, nodeEl = {};
    const ys = Array.isArray(gen.spec.y) ? gen.spec.y : [gen.spec.y];

    function curve(a, b, ra, rb) {
      const x1 = a.x + ra + 3, y1 = a.y, x2 = b.x - rb - 3, y2 = b.y, dx = (x2 - x1) * 0.55;
      return `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1 + dx).toFixed(1)} ${y1.toFixed(1)} ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    }

    g.edges.forEach(e => {
      const p = mk('path', { class: 'edge', d: curve(pos[e.from], pos[e.to], radius(e.from), R_N), 'data-edge': e.id }, gEdges);
      edgeEl[e.id] = p;
      const len = p.getTotalLength(), pt = p.getPointAtLength(len * 0.64);
      const grp = mk('g', { class: 'wpill', transform: `translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})` }, gTags);
      const rect = mk('rect', { x: -34, y: -11, width: 68, height: 22 }, grp);
      const t1 = mk('text', { class: 't t--sm', 'text-anchor': 'middle', y: 4 }, grp), t2 = mk('text', { class: 't t--sm', 'text-anchor': 'middle', y: 19 }, grp);
      pillEl[e.id] = { grp, rect, t1, t2, edge: e };
    });
    g.outs.forEach(o => {
      edgeEl['L:' + o.id] = mk('path', { class: 'edge edge--loss', d: curve(pos[o.id], pos.L, R_N, LOSS_W), 'data-edge': 'L:' + o.id }, gEdges);
    });

    g.nodes.forEach(n => {
      const p = pos[n.id], isIn = n.kind === 'input', r = isIn ? R_IN : R_N;
      const grp = mk('g', { class: `node node--${n.kind}`, transform: `translate(${p.x},${p.y})`, 'data-id': n.id }, gNodes);
      mk('circle', { class: 'node__glow', r: r + 8 }, grp);
      mk('circle', { class: 'node__ping', r }, grp);
      mk('circle', { class: 'node__body', r }, grp);
      const label = mk('text', { class: 't t--label', 'text-anchor': 'middle', y: -r - 12 }, grp); label.textContent = n.label;
      const val = mk('text', { class: 't t--val', 'text-anchor': 'middle', y: isIn ? 7 : 12 }, grp);
      const rec = { grp, val, n };
      if (!isIn) {
        mk('path', { class: 'node__glyph', d: GLYPH[n.act], transform: 'translate(0,-13)' }, grp);
        /* the callout under a neuron: bias, weighted sum, the gradients */
        const call = mk('g', { class: 'call', transform: `translate(${p.x},${p.y + r + 12})` }, gCall);
        mk('rect', { class: 'call__bg', x: -CALL_W / 2, y: 0, width: CALL_W, height: 10, rx: 5 }, call);
        rec.call = { grp: call, rows: [] };
        ['b', 'z', 'a', 'd'].forEach(k => {
          const row = mk('g', { class: 'call__row', 'data-k': k }, call);
          const k1 = mk('text', { class: 't t--sm t--dim', x: -CALL_W / 2 + 12, y: 0 }, row), v1 = mk('text', { class: 't t--sm', x: CALL_W / 2 - 12, 'text-anchor': 'end', y: 0 }, row);
          rec.call.rows.push({ k, row, k1, v1 });
        });
      }
      nodeEl[n.id] = rec;
      grp.addEventListener('pointerenter', () => hover(n.id, true));
      grp.addEventListener('pointerleave', () => hover(n.id, false));
    });

    /* the loss node */
    {
      const p = pos.L, grp = mk('g', { class: 'node node--loss', transform: `translate(${p.x},${p.y})`, 'data-id': 'L' }, gNodes);
      mk('rect', { class: 'node__glow', x: -LOSS_W - 8, y: -LOSS_H - 8, width: 2 * LOSS_W + 16, height: 2 * LOSS_H + 16, rx: 14 }, grp);
      mk('rect', { class: 'node__body', x: -LOSS_W, y: -LOSS_H, width: 2 * LOSS_W, height: 2 * LOSS_H, rx: 10 }, grp);
      const label = mk('text', { class: 't t--label', 'text-anchor': 'middle', y: -LOSS_H - 12 }, grp); label.textContent = 'Loss L';
      const val = mk('text', { class: 't t--val', 'text-anchor': 'middle', y: 12 }, grp);
      const tgt = mk('text', { class: 't t--sm t--dim', 'text-anchor': 'middle', y: LOSS_H + 22 }, grp);
      tgt.textContent = ys.length === 1 ? `target y = ${fv(ys[0])}` : ys.map((y, i) => `y${sub(i + 1)} = ${fv(y)}`).join('  ');
      const drop = mk('text', { class: 't t--sm t--ok', 'text-anchor': 'middle', y: LOSS_H + 42 }, grp);
      nodeEl.L = { grp, val, drop };
    }

    /* ---------------------------------------------------------- state to pixels */
    const known = k => S.known.has(k);

    function setPill(rec, l1, l2, cls2) {
      rec.t1.textContent = l1; rec.t2.textContent = l2 || '';
      rec.t2.setAttribute('class', 't t--sm ' + (cls2 || 't--hot'));
      const w = Math.max(60, 16 + Math.max(l1.length, (l2 || '').length) * 8.1);
      rec.rect.setAttribute('x', -w / 2); rec.rect.setAttribute('width', w); rec.rect.setAttribute('height', l2 ? 38 : 22);
    }

    function update() {
      /* nodes */
      g.nodes.forEach(n => {
        const o = nodeEl[n.id];
        if (n.kind === 'input') { o.val.textContent = fv(V[n.id]); o.grp.classList.add('is-done'); return; }
        const aKey = 'a:' + n.id, zKey = 'z:' + n.id, post = S.after.has(n.id), lin = n.act === 'linear';
        const showA = known(aKey) || post, showZ = !lin && (known(zKey) || post);
        o.val.textContent = showA ? fv(post ? A.a[n.id] : V[aKey]) : '·';
        o.grp.classList.toggle('is-done', showA);
        const dk = gen.deltaKey(n), hasD = known(dk) && !post;
        o.grp.classList.toggle('is-back', hasD);
        /* callout rows */
        const bNow = S.afterL || known('n' + n.bias) ? fv(V['n' + n.bias] != null && (S.afterL || known('n' + n.bias)) ? V['n' + n.bias] : V[n.bias]) : fv(V[n.bias]);
        const rows = [{ k: 'b', label: 'b', v: bNow, c: 't--warn' }];
        if (showZ) rows.push({ k: 'z', label: 'z', v: fv(post ? A.z[n.id] : V[zKey]), c: 't--live' });
        if (!lin && known('da:' + n.id) && !post) rows.push({ k: 'a', label: '∂a', v: fv(V['da:' + n.id]), c: 't--hot' });
        if (hasD) rows.push({ k: 'd', label: lin ? '∂a' : '∂z', v: fv(V[dk]), c: 't--hot' });
        /* a linear neuron's gradient is shown once */
        const seen = new Set(); const list = rows.filter(r => { const key = r.label; if (seen.has(key)) return false; seen.add(key); return true; });
        o.call.rows.forEach((row, i) => {
          const r = list[i];
          row.row.style.display = r ? '' : 'none';
          if (!r) return;
          row.row.setAttribute('transform', `translate(0,${22 + i * ROW})`);
          row.k1.textContent = r.label; row.v1.textContent = r.v; row.v1.setAttribute('class', 't t--sm ' + r.c);
        });
        o.call.grp.firstChild.setAttribute('height', 22 + list.length * ROW - 4);
      });
      /* loss */
      {
        const L = nodeEl.L;
        if (S.afterL) { L.val.textContent = fv(A.L); L.drop.textContent = V.L ? `−${Math.round((1 - A.L / V.L) * 100)}% from ${fv(V.L)}` : ''; L.grp.classList.add('is-done'); }
        else if (known('L')) { L.val.textContent = fv(V.L); L.drop.textContent = ''; L.grp.classList.add('is-done'); }
        else { L.val.textContent = '·'; L.drop.textContent = ''; L.grp.classList.remove('is-done'); }
      }
      /* edges: the line is as thick as the weight is large; pills carry the numbers */
      g.edges.forEach(e => {
        const k = e.id, n1 = 'n' + k, g1 = 'gw' + k.slice(1);
        const w = S.afterL || known(n1) ? V[n1] : V[k];
        edgeEl[k].style.strokeWidth = (1.3 + 2.4 * Math.min(1, Math.abs(w) / 1.4)).toFixed(2);
        const rec = pillEl[k], name = 'w' + sub(k.slice(1));
        if (S.afterL) setPill(rec, `${name} ${fv(gen.paramsAfter[k])}`);
        else if (known(n1)) setPill(rec, `${name} ${fv(V[k])}`, `→ ${fv(V[n1])}`, 't--ok');
        else if (known(g1)) setPill(rec, `${name} ${fv(V[k])}`, `∂ ${fv(V[g1])}`, 't--hot');
        else setPill(rec, `${name} ${fv(V[k])}`);
        rec.grp.classList.toggle('is-done', known(n1) || S.afterL);
      });
    }

    /* ---------------------------------------------------------- focus */
    let mode = 'focus', follow = true, focusSet = null, hovering = null, dead = false;

    function setFor(step) {
      const ids = new Set(), edges = new Set();
      const node = step.node && step.node !== 'L' ? g.byId[step.node] : null;
      if (step.phase === 'forward' && node) {
        ids.add(node.id);
        if (step.kind !== 'a') node.in.forEach(e => { ids.add(e.from); edges.add(e.id); });
      } else if (step.phase === 'loss') {
        ids.add('L'); g.outs.forEach(o => { ids.add(o.id); edges.add('L:' + o.id); });
      } else if (step.phase === 'backward' && node) {
        ids.add(node.id);
        if (step.kind === 'da') {
          if (node.kind === 'output') { ids.add('L'); edges.add('L:' + node.id); }
          else node.out.forEach(e => { ids.add(e.to); edges.add(e.id); });
        } else if (step.kind === 'dw') { const e = g.edges.find(x => x.id === step.edge); if (e) { ids.add(e.from); edges.add(e.id); } }
      } else if (step.phase === 'update' && step.edge) {
        if (step.edge[0] === 'w') { const e = g.edges.find(x => x.id === step.edge); if (e) { ids.add(e.from); ids.add(e.to); edges.add(e.id); } }
        else { const n = g.neurons.find(x => x.bias === step.edge); if (n) ids.add(n.id); }
      } else if (step.nodes) { step.nodes.forEach(id => ids.add(id)); (step.edgeIds || []).forEach(e => edges.add(e)); }
      return { ids, edges, primary: step.node || null, step };
    }

    function boxOf(ids) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      ids.forEach(id => {
        const p = pos[id]; if (!p) return;
        const rx = id === 'L' ? LOSS_W : radius(id), ry = id === 'L' ? LOSS_H : radius(id), below = id === 'L' ? 56 : id.startsWith('x') ? 6 : 92;
        x0 = Math.min(x0, p.x - rx); x1 = Math.max(x1, p.x + rx); y0 = Math.min(y0, p.y - ry - (id.startsWith('x') ? 26 : 92)); y1 = Math.max(y1, p.y + ry + below);
      });
      return isFinite(x0) ? { x0, y0, x1, y1 } : null;
    }

    function paintFocus() {
      const fs = focusSet, overview = mode === 'overview' || !fs;
      const near = hovering ? new Set([hovering]) : null;
      g.nodes.forEach(n => {
        const o = nodeEl[n.id], inSet = overview || (fs && fs.ids.has(n.id)), hov = near && near.has(n.id);
        o.grp.classList.toggle('is-far', !inSet && !hov);
        o.grp.classList.toggle('is-active', !overview && fs && fs.primary === n.id);
        if (o.call) o.call.grp.classList.toggle('is-shown', !overview && ((fs && fs.ids.has(n.id)) || hov));
      });
      const Lo = nodeEl.L; Lo.grp.classList.toggle('is-far', !overview && !(fs && fs.ids.has('L')));
      Lo.grp.classList.toggle('is-active', !overview && fs && fs.primary === 'L');
      const hovEdges = new Set(); if (hovering && g.byId[hovering]) { (g.byId[hovering].in || []).forEach(e => hovEdges.add(e.id)); (g.byId[hovering].out || []).forEach(e => hovEdges.add(e.id)); }
      Object.keys(edgeEl).forEach(id => {
        const inSet = overview || (fs && fs.edges.has(id)) || hovEdges.has(id);
        edgeEl[id].classList.toggle('is-far', !inSet);
        edgeEl[id].classList.toggle('is-focus', !overview && fs && fs.edges.has(id));
        if (pillEl[id]) pillEl[id].grp.classList.toggle('is-shown', overview ? true : !!((fs && fs.edges.has(id)) || hovEdges.has(id)));
        if (pillEl[id]) pillEl[id].grp.classList.toggle('is-focus', !overview && !!(fs && fs.edges.has(id) && fs.step && fs.step.edge === id));
      });
      /* the bias line of the callout is the focus when a bias is the subject */
      g.neurons.forEach(n => nodeEl[n.id].call.grp.classList.toggle('is-bias', !!(fs && fs.step && fs.step.edge === n.bias)));
    }

    function focus(step, o) {
      o = o || {};
      focusSet = setFor(step);
      const col = step.phase === 'backward' ? 'hot' : step.phase === 'update' ? 'ok' : 'live';
      svg.style.setProperty('--phase-c', `var(--${col})`);
      paintFocus();
      if (follow && mode === 'focus' && o.camera !== false) aim(focusSet, o);
    }

    /* ---------------------------------------------------------- camera */
    let view = { x: content.x0, y: content.y0, w: content.x1, h: content.y1 }, raf = 0;
    const size = () => ({ cw: wrap.clientWidth, ch: wrap.clientHeight });

    function viewFor(box, kind) {
      const { cw, ch } = size(); if (!cw || !ch) return null;
      const padX = kind === 'all' ? 30 : 70, padY = kind === 'all' ? 30 : 34;
      const bw = box.x1 - box.x0 + 2 * padX, bh = box.y1 - box.y0 + 2 * padY;
      const sFit = Math.min(cw / bw, ch / bh);
      const sMin = kind === 'all' ? 0.3 : cw < 520 ? 0.62 : 0.74, sMax = kind === 'all' ? 1.2 : 1.75;
      const s = clamp(sFit, sMin, sMax), w = cw / s, h = ch / s;
      const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
      return { x: cx - w / 2, y: cy - h / 2, w, h };
    }

    function glide(to, dur) {
      if (!to) return;
      cancelAnimationFrame(raf);
      const from = Object.assign({}, view), t0 = performance.now();
      const d = dur == null ? clamp(380 + Math.hypot(to.x - from.x, to.y - from.y) * 0.45 + Math.abs(to.w - from.w) * 0.25, 420, 1150) : dur;
      const set = v => { view = v; svg.setAttribute('viewBox', `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`); };
      if (PAI.reduced || d === 0) { set(to); return; }
      (function step(now) {
        if (dead) return;
        const k = clamp((now - t0) / d, 0, 1), e = ease(k);
        set({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e });
        if (k < 1) raf = requestAnimationFrame(step);
      })(t0);
    }

    function aim(fs, o) {
      const box = boxOf(fs.ids); if (!box) return;
      let v = viewFor(box, 'focus');
      /* a box too large for a readable zoom: keep the active neuron in the middle instead */
      const sNow = size().cw / (v ? v.w : 1);
      if (v && fs.primary && pos[fs.primary]) {
        const need = box.x1 - box.x0 + 140, have = v.w;
        if (need > have + 1) { const p = pos[fs.primary]; v = { x: p.x - have / 2, y: p.y - v.h / 2 + 36, w: v.w, h: v.h }; }
      }
      glide(v, o.dur);
    }

    function overviewNow(dur) { glide(viewFor({ x0: content.x0 + MARGIN - 70, y0: content.y0 + MARGIN - 80, x1: content.x1 - MARGIN + 70, y1: content.y1 - MARGIN + 150 }, 'all'), dur); }

    function setMode(m) {
      mode = m; paintFocus();
      if (m === 'overview') overviewNow();
      else if (focusSet) aim(focusSet, {});
    }

    let lastSize = size();
    const ro = new ResizeObserver(() => {
      const now = size(); if (dead || (now.cw === lastSize.cw && now.ch === lastSize.ch)) return;
      lastSize = now;
      if (mode === 'overview') overviewNow(0); else if (focusSet) aim(focusSet, { dur: 0 }); else overviewNow(0);
    });
    ro.observe(wrap);

    function hover(id, on) { hovering = on ? id : null; paintFocus(); }

    /* ---------------------------------------------------------- signals along the edges */
    function travel(pathEl, o) {
      o = o || {};
      if (!pathEl || PAI.reduced) return Promise.resolve();
      const len = pathEl.getTotalLength(), dur = o.dur || 640, rev = !!o.reverse, color = o.color || 'var(--live)', dots = [];
      for (let i = 0; i < 5; i++) dots.push(mk('circle', { class: 'pulse', r: Math.max(1.8, 5.5 - i * 0.85), fill: color, opacity: String(0.95 - i * 0.17) }, gFx));
      const t0 = performance.now() + (o.delay || 0);
      return new Promise(res => {
        (function step(now) {
          if (dead) { dots.forEach(d => d.remove()); return res(); }
          const k = clamp((now - t0) / dur, 0, 1);
          dots.forEach((d, i) => {
            const kk = ease(clamp(k - i * 0.035, 0, 1)), p = pathEl.getPointAtLength((rev ? 1 - kk : kk) * len);
            d.setAttribute('cx', p.x); d.setAttribute('cy', p.y); d.style.display = now < t0 ? 'none' : '';
          });
          if (k < 1) requestAnimationFrame(step); else { dots.forEach(d => d.remove()); res(); }
        })(performance.now());
      });
    }
    /* ---------------------------------------------------------- the maths, acted out on the network
       explain(step) plays one step as a short film: numbers ride along the connections, multiply at each weight tag and
       add up at the neuron. It reads the values the engine already worked out, so it shows the same arithmetic the
       formula describes. A new call, or skip(), cancels the one that is running. */
    let exRun = 0, exCancel = null;
    const alive = run => () => run === exRun && !dead;
    const rd = x => fv(Number((+x).toFixed(3)));
    const aOf = id => (id.startsWith('x') ? V[id] : V['a:' + id]);
    const wait = ms => (PAI.reduced ? Promise.resolve() : new Promise(r => setTimeout(r, ms * 0.62)));
    const clearFx = () => { while (gFx.firstChild) gFx.firstChild.remove(); };

    function bubble(x, y, text, cls) {
      const grp = mk('g', { class: 'ebub ' + (cls || ''), transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }, gFx);
      const rect = mk('rect', { class: 'ebub__bg', x: -30, y: -13, width: 60, height: 26, rx: 13 }, grp);
      const t = mk('text', { class: 't t--sm ebub__t', 'text-anchor': 'middle', y: 4.5 }, grp);
      const set = tx => { t.textContent = tx; const w = Math.max(46, 22 + tx.length * 7.7); rect.setAttribute('x', -w / 2); rect.setAttribute('width', w); };
      set(text);
      requestAnimationFrame(() => grp.classList.add('is-in'));
      return { grp, set, to(px, py) { grp.setAttribute('transform', `translate(${px.toFixed(1)},${py.toFixed(1)})`); }, remove() { grp.remove(); } };
    }

    /* move a bubble along a connection from fraction k0 to k1 of its length */
    function slide(b, pathEl, k0, k1, dur, ok) {
      dur *= 0.62;
      const len = pathEl.getTotalLength();
      const at = k => { const p = pathEl.getPointAtLength(len * k); b.to(p.x, p.y); };
      at(k0);
      if (PAI.reduced) { at(k1); return Promise.resolve(); }
      const t0 = performance.now();
      return new Promise(res => (function step(now) {
        if (!ok()) return res();
        const k = clamp((now - t0) / dur, 0, 1); at(k0 + (k1 - k0) * ease(k));
        if (k < 1) requestAnimationFrame(step); else res();
      })(t0));
    }
    const onPill = id => { const o = pillEl[id]; if (o) { o.grp.classList.add('is-shown', 'is-focus'); } };

    /* a small picture of an activation function with the input sliding up to its output */
    function actPanel(n, z, a, cls, ok) {
      const p = pos[n.id], W = 150, H = 84, x0 = -W / 2 + 14, x1 = W / 2 - 14, yT = -H + 24, yB = -24;
      const grp = mk('g', { class: 'eact ' + cls, transform: `translate(${p.x},${p.y - R_N - 30})` }, gFx);
      mk('rect', { class: 'ebub__bg', x: -W / 2, y: -H, width: W, height: H, rx: 12 }, grp);
      const F = gen.ACT[n.act].f, lo = n.act === 'tanh' ? -1 : 0, hi = n.act === 'sigmoid' ? 1 : n.act === 'tanh' ? 1 : 4;
      const X = v => x0 + (clamp(v, -4, 4) + 4) / 8 * (x1 - x0), Y = v => yB - (clamp(v, lo, hi) - lo) / (hi - lo) * (yB - yT);
      mk('path', { class: 'eact__axis', d: `M${x0} ${Y(0)} H${x1} M${X(0)} ${yT - 4} V${yB + 2}` }, grp);
      let d = ''; for (let i = 0; i <= 40; i++) { const v = -4 + i * 0.2; d += `${i ? 'L' : 'M'}${X(v).toFixed(1)} ${Y(F(v)).toFixed(1)}`; }
      mk('path', { class: 'eact__curve', d }, grp);
      const guide = mk('path', { class: 'eact__guide', d: `M${X(z)} ${Y(0)} V${Y(0)}` }, grp), dot = mk('circle', { class: 'eact__dot', cx: X(z), cy: Y(0), r: 5 }, grp);
      const name = mk('text', { class: 't t--sm t--dim', 'text-anchor': 'middle', x: 0, y: -H + 14 }, grp); name.textContent = n.act === 'sigmoid' ? 'sigmoid σ' : n.act === 'tanh' ? 'tanh' : 'ReLU';
      const tz = mk('text', { class: 't t--sm t--live', 'text-anchor': 'middle', x: X(z), y: yB + 17 }, grp); tz.textContent = `z = ${rd(z)}`;
      const ta = mk('text', { class: 't t--sm t--ok', 'text-anchor': 'start', x: x0 + 4, y: yT + 6 }, grp); ta.textContent = '';
      const fy = Y(F(z)), y0 = Y(0), done = () => { ta.textContent = `a = ${rd(a)}`; };
      if (PAI.reduced) { guide.setAttribute('d', `M${X(z)} ${y0} V${fy}`); dot.setAttribute('cy', fy); done(); return Promise.resolve(grp); }
      const t0 = performance.now();
      return new Promise(res => (function step(now) {
        if (!ok()) return res(grp);
        const k = ease(clamp((now - t0) / 650, 0, 1)), y = y0 + (fy - y0) * k;
        guide.setAttribute('d', `M${X(z)} ${y0} V${y.toFixed(1)}`); dot.setAttribute('cy', y.toFixed(1));
        if (now - t0 < 650) requestAnimationFrame(step); else { done(); res(grp); }
      })(t0));
    }

    async function play(step, run) {
      const ok = alive(run);
      const node = step.node && step.node !== 'L' ? g.byId[step.node] : null;
      const edgeOf = id => g.edges.find(e => e.id === id);
      const nodeTop = id => ({ x: pos[id].x, y: pos[id].y - R_N - 58 });
      const dkey = n => gen.deltaKey(n);

      if (step.phase === 'forward' && node && (step.kind === 'z' || step.kind === 'out')) {
        const tot = bubble(nodeTop(node.id).x, nodeTop(node.id).y, 'Σ = 0', 'is-sum');
        let sum = 0;
        for (const e of node.in) {
          if (!ok()) return;
          const path = edgeEl[e.id], a = aOf(e.from), w = V[e.id];
          light([e.id], 'is-lit', 1500); onPill(e.id);
          const tok = bubble(0, 0, rd(a), 'is-live');
          await slide(tok, path, 0, 0.64, 560, ok); if (!ok()) return;
          tok.set(`${rd(a)} × ${rd(w)}`); await wait(420); if (!ok()) return;
          tok.set(`= ${rd(a * w)}`); await wait(260); if (!ok()) return;
          await slide(tok, path, 0.64, 1, 360, ok); if (!ok()) return;
          sum += a * w; tok.remove(); tot.set(`Σ = ${rd(sum)}`); api.pop(node.id); await wait(240);
        }
        if (!ok()) return;
        tot.set(`${rd(sum)} + bias ${rd(V[node.bias])}`); await wait(620); if (!ok()) return;
        tot.set(`${step.kind === 'z' ? 'z' : 'ŷ'} = ${rd(V[step.key])}`); api.pop(node.id); await wait(700);
      } else if (step.phase === 'forward' && node && step.kind === 'a') {
        const grp = await actPanel(node, V['z:' + node.id], V['a:' + node.id], 'is-live', ok); if (!ok()) return;
        api.pop(node.id); await wait(900);
      } else if (step.phase === 'loss') {
        const L = pos.L; let total = 0; const tot = bubble(L.x, L.y - LOSS_H - 58, 'L = 0', 'is-sum');
        for (let i = 0; i < g.outs.length; i++) {
          if (!ok()) return;
          const o = g.outs[i], a = V['a:' + o.id], y = ys[i], term = 0.5 * (a - y) * (a - y), id = 'L:' + o.id;
          light([id], 'is-lit', 1500);
          const tok = bubble(0, 0, `ŷ = ${rd(a)}`, 'is-live');
          await slide(tok, edgeEl[id], 0, 0.55, 560, ok); if (!ok()) return;
          tok.set(`(${rd(a)} − ${rd(y)})² ÷ 2`); await wait(520); if (!ok()) return;
          tok.set(`= ${rd(term)}`); await wait(300); if (!ok()) return;
          await slide(tok, edgeEl[id], 0.55, 1, 320, ok); if (!ok()) return;
          total += term; tok.remove(); tot.set(`L = ${rd(total)}`); api.pop('L'); await wait(260);
        }
        await wait(500);
      } else if (step.phase === 'backward' && node && step.kind === 'da') {
        const out = node.kind === 'output', top = nodeTop(node.id);
        if (out) {
          const i = g.outs.indexOf(node), a = V['a:' + node.id], y = ys[i], id = 'L:' + node.id;
          light([id], 'is-hot', 1500);
          const tok = bubble(0, 0, `${rd(a)} − ${rd(y)}`, 'is-hot');
          await slide(tok, edgeEl[id], 1, 0.5, 560, ok); if (!ok()) return;
          tok.set(`= ${rd(a - y)}`); await wait(420); if (!ok()) return;
          await slide(tok, edgeEl[id], 0.5, 0, 460, ok); if (!ok()) return;
          tok.remove(); const fin = bubble(top.x, top.y, `∂L/∂ŷ = ${rd(V[step.key])}`, 'is-hot'); api.pop(node.id); await wait(800);
        } else {
          const tot = bubble(top.x, top.y, 'Σ = 0', 'is-sum'); let sum = 0;
          for (const e of node.out) {
            if (!ok()) return;
            const c = g.byId[e.to], dl = V[dkey(c)], w = V[e.id], path = edgeEl[e.id];
            light([e.id], 'is-hot', 1500); onPill(e.id);
            const tok = bubble(0, 0, rd(dl), 'is-hot');
            await slide(tok, path, 1, 0.64, 560, ok); if (!ok()) return;
            tok.set(`${rd(dl)} × ${rd(w)}`); await wait(420); if (!ok()) return;
            tok.set(`= ${rd(dl * w)}`); await wait(260); if (!ok()) return;
            await slide(tok, path, 0.64, 0, 360, ok); if (!ok()) return;
            sum += dl * w; tok.remove(); tot.set(`Σ = ${rd(sum)}`); api.pop(node.id); await wait(240);
          }
          if (!ok()) return;
          tot.set(`∂L/∂a = ${rd(V[step.key])}`); await wait(800);
        }
      } else if (step.phase === 'backward' && node && step.kind === 'dz') {
        const top = nodeTop(node.id), da = V['da:' + node.id], z = V['z:' + node.id], a = V['a:' + node.id], slope = gen.ACT[node.act].d(z, a);
        const b = bubble(top.x, top.y, `∂a = ${rd(da)}`, 'is-hot'); await wait(520); if (!ok()) return;
        b.set(`slope here = ${rd(slope)}`); await wait(700); if (!ok()) return;
        b.set(`${rd(da)} × ${rd(slope)} = ${rd(V[step.key])}`); api.pop(node.id); await wait(900);
      } else if (step.phase === 'backward' && node && step.kind === 'dw') {
        const e = edgeOf(step.edge), path = edgeEl[e.id], delta = V[dkey(node)], a = aOf(e.from);
        light([e.id], 'is-hot', 1700); onPill(e.id);
        const t1 = bubble(0, 0, rd(delta), 'is-hot'), t2 = bubble(0, 0, rd(a), 'is-live');
        await Promise.all([slide(t1, path, 1, 0.64, 620, ok), slide(t2, path, 0, 0.64, 620, ok)]); if (!ok()) return;
        const pt = path.getPointAtLength(path.getTotalLength() * 0.64); t2.remove(); t1.to(pt.x, pt.y - 34);
        t1.set(`${rd(delta)} × ${rd(a)}`); await wait(520); if (!ok()) return;
        t1.set(`= ${rd(V[step.key])}`); api.popEdge(e.id); await wait(900);
      } else if (step.phase === 'backward' && node && step.kind === 'db') {
        const top = nodeTop(node.id), b = bubble(top.x, top.y, `bias gradient = ${rd(V[dkey(node)])}`, 'is-hot');
        api.pop(node.id); await wait(1100);
      } else if (step.phase === 'update' && step.edge) {
        const isW = step.edge[0] === 'w', old = V[step.edge], gr = V[(isW ? 'gw' : 'gb') + step.edge.slice(1)], nv = V[step.key], lr = V.lr;
        let x, y;
        if (isW) { const path = edgeEl[step.edge], pt = path.getPointAtLength(path.getTotalLength() * 0.64); x = pt.x; y = pt.y - 36; light([step.edge], 'is-ok', 1700); onPill(step.edge); }
        else { const n = g.neurons.find(q => q.bias === step.edge), q = nodeTop(n.id); x = q.x; y = q.y; }
        const b = bubble(x, y, `old = ${rd(old)}`, 'is-ok'); await wait(520); if (!ok()) return;
        b.set(`${rd(old)} − ${rd(lr)} × ${rd(gr)}`); await wait(760); if (!ok()) return;
        b.set(`new = ${rd(nv)}`); isW ? api.popEdge(step.edge) : api.pop(g.neurons.find(q => q.bias === step.edge).id); await wait(900);
      } else await wait(300);
    }

    const light = (ids, cls, ms) => { ids.forEach(id => edgeEl[id] && edgeEl[id].classList.add(cls)); setTimeout(() => ids.forEach(id => edgeEl[id] && edgeEl[id].classList.remove(cls)), ms || 1100); };
    const signal = (ids, color, rev, cls, ms, dur) => {
      light(ids, cls, ms);
      return Promise.all(ids.map((id, i) => travel(edgeEl[id], { color, reverse: rev, delay: i * 70, dur })));
    };
    const api = {
      pos, update, focus,
      signalIn(n) { PAI.sfx.whoosh(true); return signal(n.in.map(e => e.id), 'var(--live)', false, 'is-lit'); },
      signalBack(n) { PAI.sfx.whoosh(false); return signal(n.out.map(e => e.id), 'var(--hot)', true, 'is-hot'); },
      signalToLoss() { PAI.sfx.whoosh(true); return signal(g.outs.map(o => 'L:' + o.id), 'var(--live)', false, 'is-lit', 1300, 700); },
      signalFromLoss() { PAI.sfx.whoosh(false); return signal(g.outs.map(o => 'L:' + o.id), 'var(--hot)', true, 'is-hot', 1300, 700); },
      pop(id) {
        const o = id === 'L' ? nodeEl.L : nodeEl[id] || pillEl[id]; if (!o) return;
        const el = o.grp; el.classList.remove('pop'); void el.getBoundingClientRect(); el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 560);
      },
      popEdge(id) { const o = pillEl[id]; if (o) { o.grp.classList.remove('pop'); void o.grp.getBoundingClientRect(); o.grp.classList.add('pop'); setTimeout(() => o.grp.classList.remove('pop'), 560); } },
      overview: () => { mode = 'overview'; paintFocus(); overviewNow(); },
      resume: () => { mode = 'focus'; paintFocus(); if (focusSet) aim(focusSet, {}); },
      setOverview(on) { setMode(on ? 'overview' : 'focus'); },
      /* play one step with its numbers on the network; resolves when done or skipped */
      explain(step) {
        const run = ++exRun; clearFx();
        return new Promise(resolve => { exCancel = resolve; play(step, run).catch(() => {}).then(() => { if (run === exRun) clearFx(); resolve(); }); });
      },
      skip() { exRun++; clearFx(); if (exCancel) { const c = exCancel; exCancel = null; c(); } },
      get playing() { return false; },
      get mode() { return mode; },
      /* the establishing shot: the whole network, then in on the first step */
      intro(step) {
        focusSet = setFor(step); paintFocus();
        const all = viewFor({ x0: content.x0 + MARGIN - 70, y0: content.y0 + MARGIN - 80, x1: content.x1 - MARGIN + 70, y1: content.y1 - MARGIN + 150 }, 'all');
        if (all) { view = all; svg.setAttribute('viewBox', `${all.x.toFixed(1)} ${all.y.toFixed(1)} ${all.w.toFixed(1)} ${all.h.toFixed(1)}`); }
        if (PAI.reduced) { aim(focusSet, { dur: 0 }); return; }
        setTimeout(() => { if (!dead && mode === 'focus') aim(focusSet, { dur: 1100 }); }, 650);
      },
      refit() { if (mode === 'overview') overviewNow(0); else if (focusSet) aim(focusSet, { dur: 0 }); },
      destroy() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); },
    };
    update();
    return api;
  }

  window.BPNet = { create };
})();
