/* Slide the Window: the interface. Each level mode is an object with the same few methods; the shell does the rest.
   The board is one SVG drawn at one unit per pixel, redrawn whole on every change, plus HTML buttons for the filters. */
(function () {
  'use strict';
  const { $, $$, el, esc, sleep, clamp } = PAI, W = window.WI, LV = window.WI_LV;
  const D = { board: $('#board'), view: $('#view'), kerns: $('#kerns'), legend: $('#legend'), inspect: $('#inspect'), tools: $('#tools'), hint: $('#btnHint'), play: $('#btnPlay'), undo: $('#btnUndo'), submit: $('#btnSubmit'), submitLbl: $('#submitLbl') };
  const S = { hints: 0, reveal: Infinity, playing: 0, pos: [0, 0], brush: 1, hist: [], ker: null, round: 0, used: 0, misses: 0, msg: '' };
  let mode = null, shell = null, run = 0;            // run: bumped on every load so a running animation stops

  /* ------------------------------------------------------------ small helpers */

  const num = (v, d) => { const s = String(+(+v).toFixed(d == null ? 1 : d)); return s.replace('-', '−').replace(/^−0$/, '0'); };
  const cls = v => (v > 1e-9 ? 'pos' : v < -1e-9 ? 'neg' : 'nil');
  const mix = (a, b, t) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
  const NAVY = [10, 29, 54], PAPER = [238, 243, 247], CYAN = [0, 166, 214], ORANGE = [236, 104, 66];
  const inkFill = max => v => { const t = clamp(v / max, 0, 1); return [mix(NAVY, PAPER, t * 0.92), t > 0.5 ? '#081a31' : '#eef3f7']; };
  const signFill = max => v => { const t = clamp(Math.abs(v) / (max || 1), 0, 1); return [mix(NAVY, v < 0 ? ORANGE : CYAN, t < 1e-6 ? 0 : 0.18 + 0.82 * t), t > (v < 0 ? 0.76 : 0.67) ? '#081a31' : '#eef3f7']; };
  const maxAbs = g => Math.max(1e-9, ...g.flat().map(Math.abs));

  /* a grid of numbers. o: { x, y, cs, fill, label, d, id, show(r, c), attr(r, c) } */
  function gridSvg(g, o) {
    const cs = o.cs, h = g.length, w = g[0].length, txt = cs >= 15 && o.numbers !== false; let s = '';
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const on = !o.show || o.show(r, c), v = g[r][c], [f, ink] = on ? o.fill(v, r, c) : ['#0a1d36', '#5a7a9f'], t = on ? num(v, o.d) : o.blank == null ? '' : o.blank;
      s += `<rect class="gc" x="${o.x + c * cs}" y="${o.y + r * cs}" width="${cs}" height="${cs}" fill="${f}"/>`;
      if (txt && t !== '') { const fs = Math.min(cs * 0.44, cs * 1.5 / Math.max(2, t.length)); s += `<text class="gt" x="${(o.x + (c + 0.5) * cs).toFixed(1)}" y="${(o.y + (r + 0.53) * cs).toFixed(1)}" font-size="${fs.toFixed(1)}" fill="${ink}">${t}</text>`; }
      else if (!txt && on && v < -1e-9) s += `<rect x="${o.x + c * cs + cs * 0.25}" y="${o.y + (r + 0.42) * cs}" width="${cs * 0.5}" height="${Math.max(1, cs * 0.14)}" fill="#fff" opacity=".8"/>`;   // too small for numbers: a minus sign still says negative
    }
    return (o.label ? `<text class="gl" x="${o.x}" y="${o.y - 8}">${o.label}</text>` : '') + `<g>${s}</g><rect class="gf" x="${o.x}" y="${o.y}" width="${w * cs}" height="${h * cs}"/>` +
      (o.hit ? `<rect data-hit="${o.hit}" x="${o.x}" y="${o.y}" width="${w * cs}" height="${h * cs}" fill="transparent" class="${o.hitCls || 'pickable'}"/>` : '');
  }
  const box = (x, y, w, h, c) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`;
  const cellBox = (o, r, c, k, name, inset) => { const i = inset || 0; return box(o.x + c * o.cs + i, o.y + r * o.cs + i, k * o.cs - 2 * i, k * o.cs - 2 * i, name); };
  /* the light between the window and the output cell */
  function beam(a, r, c, k, b, R, C) {
    const x0 = a.x + (c + k) * a.cs, y0 = a.y + r * a.cs, y1 = a.y + (r + k) * a.cs, X = b.x + C * b.cs, Y = b.y + R * b.cs;
    return `<path class="beam" d="M${x0} ${y0} L${X} ${Y} L${X} ${Y + b.cs} L${x0} ${y1} Z"/>`;
  }
  const area = () => { const w = D.board.clientWidth, h = D.board.clientHeight, lg = getComputedStyle(D.legend).display !== 'none' && D.legend.innerHTML ? D.legend.offsetHeight + 14 : 0; return { w: Math.max(120, w), h: Math.max(120, h - lg) }; };
  const paint = (html, w) => { const b = D.board; D.view.setAttribute('viewBox', `0 0 ${b.clientWidth || w} ${b.clientHeight || 100}`); D.view.innerHTML = html; };
  const legend = items => { D.legend.innerHTML = items.map(([c, t]) => `<span><i class="sw sw--${c}"></i>${t}</span>`).join(''); };
  const btn = (n, on, label) => { n.hidden = !on; if (label) n.lastChild.textContent = label; };
  const say = (t, kind) => `<p class="say${kind ? ' say--' + kind : ''}">${t}</p>`;

  /* on a small screen the panel may be scrolled away from the message a button just produced: bring it into view */
  function look() { const p = $('.side__scroll'), a = p.getBoundingClientRect(), b = D.inspect.getBoundingClientRect(); if (S.msg && b.top > a.bottom - 90) p.scrollTop += b.top - a.top; }

  /* ------------------------------------------------------------ the filter you paint */

  const K = {
    boxes: [],
    build(list) {
      D.kerns.textContent = ''; K.boxes = list.map((k, n) => {
        const cells = [], g = el('div', { class: 'kern__g', role: 'group', 'aria-label': `${k.label}, nine weights` });
        for (let i = 0; i < 9; i++) { const b = el('button', { type: 'button', class: 'kern__c', 'data-n': n, 'data-i': i, tabindex: k.locked ? -1 : i ? -1 : 0 }); if (k.locked) b.disabled = true; cells.push(b); g.append(b); }
        const root = el('div', { class: 'kern' + (k.locked ? ' kern--off' : '') }, [el('span', { class: 'kern__l', html: k.label }), g]); D.kerns.append(root);
        return { root, cells, label: root.firstChild };
      });
      K.sync();
    },
    sync() {
      K.boxes.forEach((b, n) => { const k = S.kers[n], mx = Math.max(2, maxAbs(k)), f = signFill(mx); b.cells.forEach((c, i) => { const r = Math.floor(i / 3), q = i % 3, v = k[r][q], [bg, ink] = f(v); c.textContent = num(v); c.style.background = bg; c.style.color = v ? ink : ''; c.classList.toggle('is-zero', !v); c.setAttribute('aria-label', `weight row ${r + 1} column ${q + 1}: ${num(v)}`); }); });
      D.undo.disabled = !S.hist.length || shell.done;
    },
    place(n, x, y, kc) { const b = K.boxes[n]; b.root.style.cssText = `left:${x}px;top:${y - 20}px;--kc:${kc}px`; },
    set(n, i, v) {
      const r = Math.floor(i / 3), c = i % 3, lim = Math.max(...shell.lv.brush), lo = Math.min(...shell.lv.brush); v = clamp(v, Math.min(lo, -lim), lim);
      if (S.kers[n][r][c] === v || shell.done) return false;
      S.kers = S.kers.map((k, m) => (m === n ? W.clone(k) : k)); S.kers[n][r][c] = v; return true;
    },
    snap() { S.hist.push(S.kers.map(W.clone)); if (S.hist.length > 60) S.hist.shift(); },
    load(kers) { K.snap(); S.kers = kers.map(W.clone); K.changed(); },
    changed() { stopPlay(); S.msg = ''; K.sync(); mode.changed(); },
    undo() { if (!S.hist.length || shell.done) return; S.kers = S.hist.pop(); PAI.sfx.flip(); K.changed(); },
  };
  let stroke = false;
  function brushOn(e) {
    const t = document.elementFromPoint(e.clientX, e.clientY), c = t && t.closest && t.closest('.kern__c'); if (!c || c.disabled) return;
    if (K.set(+c.dataset.n, +c.dataset.i, S.brush)) { PAI.sfx.tick(); K.changed(); }
  }
  D.kerns.addEventListener('pointerdown', e => { const c = e.target.closest('.kern__c'); if (!c || c.disabled || e.button) return; stroke = true; K.snap(); try { c.releasePointerCapture(e.pointerId); } catch (x) { /* mouse */ } brushOn(e); });
  D.kerns.addEventListener('pointermove', e => { if (stroke) brushOn(e); });
  addEventListener('pointerup', () => { if (!stroke) return; stroke = false; const h = S.hist[S.hist.length - 1]; if (h && h.every((k, i) => W.same(k, S.kers[i]))) { S.hist.pop(); K.sync(); } });
  addEventListener('pointercancel', () => { stroke = false; });
  /* a filter from the keyboard: arrows move, digits set, minus flips the sign, + and [ ] step, Enter paints the brush */
  let minus = false;
  D.kerns.addEventListener('keydown', e => {
    const c = e.target.closest('.kern__c'); if (!c || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = +c.dataset.n, i = +c.dataset.i, r = Math.floor(i / 3), q = i % 3, v = S.kers[n][r][q]; let nv = null, to = null;
    if (e.key === 'ArrowLeft') to = q ? [n, i - 1] : n ? [n - 1, r * 3 + 2] : null; else if (e.key === 'ArrowRight') to = q < 2 ? [n, i + 1] : K.boxes[n + 1] ? [n + 1, r * 3] : null;
    else if (e.key === 'ArrowUp') to = r ? [n, i - 3] : null; else if (e.key === 'ArrowDown') to = r < 2 ? [n, i + 3] : null;
    else if (/^\d$/.test(e.key)) { nv = minus ? -e.key : +e.key; minus = false; } else if (e.key === '-' || e.key === '−') { if (v) nv = -v; else { minus = true; e.preventDefault(); return; } }
    else if (e.key === '+' || e.key === '=' || e.key === ']') nv = v + 1; else if (e.key === '[') nv = v - 1; else if (e.key === 'Enter' || e.key === ' ') nv = S.brush; else if (e.key === 'Delete' || e.key === 'Backspace') nv = 0; else return;
    e.preventDefault(); e.stopPropagation();
    if (to) { const b = K.boxes[to[0]].cells[to[1]]; K.boxes[to[0]].cells.forEach(x => (x.tabIndex = -1)); b.tabIndex = 0; b.focus(); minus = false; }
    if (nv != null) { K.snap(); if (K.set(n, i, nv)) { PAI.sfx.tick(); K.changed(); } else S.hist.pop(); }
  });
  function brushTool(values) {
    const wrap = el('div', { class: 'brush' }, [el('span', { class: 'label', text: 'Pick a weight, then paint the filter' })]), seg = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Weight to paint' });
    values.forEach(v => seg.append(el('button', { type: 'button', role: 'radio', 'aria-checked': String(v === S.brush), 'data-v': v, 'aria-label': `paint ${num(v)}`, text: num(v), onclick: () => { S.brush = v; PAI.sfx.tick(); $$('button', seg).forEach(b => b.setAttribute('aria-checked', String(+b.dataset.v === v))); } })));
    wrap.append(seg); return wrap;
  }
  function stepper(name, small, min, max, get, set) {
    const out = el('output', { class: 'num lever__val' }), range = el('input', { type: 'range', min, max, step: 1, 'aria-label': `${small} ${name}` });
    const put = v => { v = clamp(v, min, max); if (v !== get()) { set(v); PAI.sfx.tick(); } show(); }, show = () => { range.value = get(); out.textContent = mode.valText ? mode.valText(name, get()) : get(); };
    const b = (i, d, l) => el('button', { type: 'button', class: 'btn btn--icon btn--sm', 'aria-label': l, html: PAI.icon(i), onclick: () => put(get() + d) });
    range.addEventListener('input', () => put(+range.value)); show();
    const n = el('div', { class: 'lever' }, [el('span', { class: 'lever__name', html: `${name} <small>${small}</small>` }), el('div', { class: 'lever__ctl' }, [b('minus', -1, `less ${small}`), range, b('plus', 1, `more ${small}`), out])]); n.show = show; return n;
  }
  function segTool(label, items, get, set) {
    const seg = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }), show = () => $$('button', seg).forEach((b, i) => b.setAttribute('aria-checked', String(items[i][0] === get())));
    items.forEach(([v, t, a]) => seg.append(el('button', { type: 'button', role: 'radio', text: t, 'aria-label': a || t, onclick: () => { set(v); PAI.sfx.tick(); show(); } }))); show(); seg.show = show; return seg;
  }

  /* ------------------------------------------------------------ the window slides and the output builds up */

  const quiet = on => D.inspect.setAttribute('aria-live', on ? 'off' : 'polite');      // no reading aloud of every stop while the window slides
  function stopPlay() { S.playing = 0; S.reveal = Infinity; quiet(false); }
  async function slide(cells, after, ms) {
    const me = run, id = (S.playing = Date.now() + Math.random()); if (PAI.reduced) { S.playing = 0; S.reveal = Infinity; mode.draw(); if (after) after(); return; }
    quiet(true);
    for (let i = 0; i <= cells.length; i++) {
      if (me !== run || S.playing !== id) return;
      S.reveal = i; if (i < cells.length) S.pos = cells[i]; mode.draw(); if (mode.inspect && i % 3 === 0) mode.inspect(); if (i % 4 === 0) PAI.sfx.pulse(i / 4);
      await sleep(ms || clamp(2400 / cells.length, 14, 90));
    }
    if (me !== run || S.playing !== id) return; stopPlay(); mode.draw(); if (after) after();
  }
  const cellsOf = g => g.flatMap((r, i) => r.map((_, j) => [i, j]));

  /* ------------------------------------------------------------ shared by levels 1 to 3: picture, filter, output(s) */

  const G = {};
  /* picture on the left; output top right, filter under it. With a target: target top right, yours bottom right, filter under the picture */
  function layoutConv(two) {
    const lv = shell.lv, n = lv.img.length, m = n - 2, A = area(), top = 26, gap = Math.max(16, Math.min(64, A.w * 0.05)); let cs, kc;
    if (two) { cs = Math.min((A.w - gap - 8) / (n + m), (A.h - 2 * top - 14) / (2 * m), 46); cs = Math.floor(cs); kc = Math.floor(Math.min(54, ((2 * m - n) * cs - 30 + 14) / 3)); }
    else { cs = Math.floor(Math.min((A.w - gap - 8) / (n + m), (A.h - top - 6) / n, 78)); kc = Math.floor(Math.min(58, Math.max(29, (A.h - 2 * top - 24 - m * cs) / 3))); while (cs > 9 && m * cs + 3 * kc + 2 * top + 20 > A.h) { cs--; kc = Math.floor(Math.min(58, Math.max(29, (A.h - 2 * top - 24 - m * cs) / 3))); } }
    kc = Math.min(kc, Math.floor((A.w - Math.max(4, (A.w - (n + m) * cs - gap) / 2) - n * cs - gap - 4) / 3));
    const tw = (n + m) * cs + gap, th = two ? 2 * m * cs + 2 * top + 12 : Math.max(n * cs + top, m * cs + 3 * kc + 2 * top + 18), x0 = Math.max(4, Math.round((A.w - tw) / 2)), y0 = Math.max(0, Math.round((A.h - th) / 2)) + top, x1 = x0 + n * cs + gap;
    G.in = { x: x0, y: y0, cs }; G.kc = kc;
    if (two) { G.target = { x: x1, y: y0, cs }; G.out = { x: x1, y: y0 + m * cs + top + 12, cs }; G.k = { x: x0 + Math.max(0, (n * cs - 3 * kc) / 2), y: y0 + n * cs + top + 10 }; }
    else { G.out = { x: x1, y: y0, cs }; G.k = { x: Math.min(A.w - 3 * kc - 5, x1 + Math.max(0, (m * cs - 3 * kc) / 2)), y: y0 + m * cs + top + 12 }; }
    K.place(0, G.k.x, G.k.y, kc);
  }
  function overWeights(ker, r, c) {                      // the weights, small, in the corner of the pixels under the window
    if (G.in.cs < 34) return ''; return ker.flatMap((row, i) => row.map((w, j) => `<text class="over${w < 0 ? ' is-neg' : ''}" style="font-size:${clamp(G.in.cs * 0.2, 10, 15)}px" x="${G.in.x + (c + j + 1) * G.in.cs - 4}" y="${G.in.y + (r + i) * G.in.cs + clamp(G.in.cs * 0.22, 11, 17)}">×${num(w)}</text>`)).join('');
  }
  function prods(w, scaffold, off) {
    return `<div class="prods"${off ? ' aria-live="off"' : ''}>${w.terms.map(t => `<span class="${scaffold < 2 ? (t.v > 0 ? 'p' : t.v < 0 ? 'n' : 'z') : ''}">${num(t.x)} × ${num(t.w)}${scaffold < 1 ? ` = <em>${num(t.v)}</em>` : ''}</span>`).join('')}</div>`;
  }
  const where = p => `<div class="sumhead"><span>window at row <b>${p[0] + 1}</b>, column <b>${p[1] + 1}</b></span><span>pixel × weight</span></div>`;
  function convInspect(extra) {
    const lv = shell.lv, [r, c] = S.pos, t = mode.scale ? mode.scale() : 1, w = W.windowAt(lv.img, S.kers[0], r, c, t);
    D.inspect.innerHTML = (S.msg || '') + where(S.pos) + prods(w, 0, true) + `<div class="total"><span>sum of the nine</span><strong class="${cls(w.sum)}">${num(w.sum)}</strong>${t !== 1 ? `<span>÷ 9 =</span><strong class="${cls(w.out)}">${num(w.out)}</strong>` : ''}${extra ? extra(w, r, c) : ''}</div>`;
  }
  const kerSum = k => k.flat().reduce((a, b) => a + b, 0);
  function moveTo(r, c) { const m = shell.lv.img.length - 3; r = clamp(r, 0, m); c = clamp(c, 0, m); if (S.playing || (S.pos[0] === r && S.pos[1] === c)) return; S.pos = [r, c]; mode.draw(); mode.inspect(); }
  function convHover(p, hit) {
    const g = hit === 'in' ? G.in : hit === 'target' ? G.target : G.out, off = hit === 'in' ? 1 : 0; moveTo(Math.floor((p.y - g.y) / g.cs) - off, Math.floor((p.x - g.x) / g.cs) - off);
  }

  const MODES = {};

  /* ------------------------------------------------------------ level 1: by hand */

  MODES.sum = {
    load(lv) {
      S.kers = [W.clone(lv.ker)]; S.at = 0; S.got = new Set(); S.misses = 0; S.helped = new Set(); K.build([{ label: 'filter', locked: true }]); S.pos = lv.targets[0]; S.all = false;
      btn(D.play, false); btn(D.undo, false); btn(D.submit, false); btn(D.hint, true, 'Show the products');
      const f = el('form', { class: 'answer', id: 'ansF', autocomplete: 'off', html: '<input id="ans" type="text" aria-label="The sum for the marked window" placeholder="the sum, e.g. 5+0−1" enterkeyhint="done"><button class="btn btn--go" type="submit">Enter</button>' });
      f.addEventListener('submit', e => { e.preventDefault(); mode.answer($('#ans').value); }); D.tools.append(f);
      legend([['p', 'positive'], ['n', 'negative'], ['want', 'yours to work out']]);
    },
    draw() {
      const lv = shell.lv; layoutConv(); const out = W.conv(lv.img, lv.ker), [r, c] = S.pos, key = (a, b) => a + ',' + b, know = (a, b) => S.got.has(key(a, b)) || (S.all && a * 4 + b < S.reveal);
      paint(gridSvg(lv.img, { ...G.in, fill: inkFill(5), label: 'picture' }) + gridSvg(out, { ...G.out, fill: signFill(15), label: 'output', show: know }) +
        beam(G.in, r, c, 3, G.out, r, c) + cellBox(G.in, r, c, 3, 'win') + overWeights(lv.ker, r, c) +
        lv.targets.map(([a, b], i) => (S.got.has(key(a, b)) ? '' : cellBox(G.out, a, b, 1, 'ring ring--want', 4) + `<text class="gt" x="${G.out.x + (b + 0.5) * G.out.cs}" y="${G.out.y + (a + 0.53) * G.out.cs}" font-size="${G.out.cs * 0.4}" fill="${i === S.at ? '#ffb81c' : '#9aa9bb'}">?</text>`)).join('') + cellBox(G.out, r, c, 1, 'win win--out'));
    },
    status() {
      shell.stat('#stat1', { label: 'Cells worked out', value: `${S.got.size} / 4`, frac: S.got.size / 4, state: S.got.size === 4 ? 'ok' : '' }); shell.stat('#stat2', { label: 'Slips', value: String(S.misses) });
      shell.todo([['Multiply each pixel by the weight on top of it', S.got.size > 0], ['Add the nine products and type the sum', S.got.size > 0], ['Do the other marked cells, with less help each time', S.got.size === 4]]);
    },
    inspect() {
      if (S.at >= 4) { D.inspect.innerHTML = say('The computer does the other twelve cells with the same sum.'); return; }
      const lv = shell.lv, w = W.windowAt(lv.img, lv.ker, ...S.pos), sc = S.helped.has(S.at) ? 0 : S.at === 0 ? 0 : S.at === 1 ? 1 : 2;
      D.inspect.innerHTML = (S.msg || '') + where(S.pos) + (sc < 2 ? prods(w, sc) : say('Now read the window straight from the picture: right column minus left column.'));
    },
    answer(raw) {
      const lv = shell.lv, want = W.windowAt(lv.img, lv.ker, ...S.pos).sum, r = PAI.expr.evaluate(raw); if (shell.done || S.at >= 4) return;
      const tell = t => { S.msg = say(t, 'bad'); mode.inspect(); look(); };
      if (!r.ok) { tell('Type a number, or a sum such as 5 + 5 − 1.'); return; }
      if (Math.abs(r.value - want) > 1e-6) {
        S.misses++; PAI.sfx.bad(); mode.status(); const f = $('#ansF'); f.classList.remove('is-shaking'); void f.offsetWidth; f.classList.add('is-shaking');
        tell(want && r.value === -want ? 'Right size, wrong sign. The right column counts as plus, the left as minus.' : `Not ${num(r.value, 2)}. Add the three pixels on the right, then take away the three on the left.`); $('#ans').select(); return;
      }
      S.got.add(S.pos.join(',')); S.msg = ''; S.at++; PAI.sfx.ok(); const b = D.view.getBoundingClientRect(); PAI.ui.burst(b.left + G.out.x + (S.pos[1] + 0.5) * G.out.cs, b.top + G.out.y + (S.pos[0] + 0.5) * G.out.cs, { count: 12, speed: 4 });
      $('#ans').value = ''; if (S.at < 4) S.pos = lv.targets[S.at]; else D.tools.hidden = true;
      mode.status(); mode.draw(); mode.inspect();
      if (S.at === 4) { S.all = true; slide(cellsOf(W.conv(lv.img, lv.ker)), () => {
        const stars = S.misses === 0 && !S.hints ? 3 : S.misses + S.hints <= 2 ? 2 : 1;
        shell.finish({ success: true, stars, sub: 'the line is found', burstAt: D.view, nums: [{ label: 'Slips', value: S.misses }, { label: 'Multiplications for the whole output', value: 144 }], learn: '<b>One filter, nine numbers.</b> Blue marks where dark road turns to paint, orange where paint turns back to road. Plain road gives almost nothing, because the plus and the minus cancel.' });
      }); }
    },
    hint() { if (S.at >= 4 || S.helped.has(S.at) || S.at === 0) { PAI.ui.toast('Add up the nine products on screen.'); return; } S.hints++; S.helped.add(S.at); PAI.sfx.unlock(); mode.inspect(); },
    solve() { const lv = shell.lv; while (S.at < 4) mode.answer(String(W.windowAt(lv.img, lv.ker, ...S.pos).sum)); },
  };

  /* ------------------------------------------------------------ level 2: light the door posts */

  MODES.edges = {
    load(lv) {
      S.kers = [W.clone(lv.start)]; S.kind = W.kinds(lv.clean); S.pos = [4, 2]; S.brush = 1; K.build([{ label: 'your filter' }]); D.tools.append(brushTool(lv.brush)); S.touched = false;
      btn(D.play, true); btn(D.undo, true); btn(D.submit, true, 'Check my filter'); btn(D.hint, true, 'Hint');
      legend([['p', 'positive'], ['n', 'negative'], ['want', 'door post, still dark'], ['bad', 'lit, should be dark']]);
    },
    out() { return W.conv(shell.lv.img, S.kers[0]); },
    score() { return W.edgeScore(mode.out(), S.kind, shell.lv.T); },
    draw() {
      const lv = shell.lv; layoutConv(); const out = mode.out(), [r, c] = S.pos, n = out.length, f = signFill(Math.max(24, maxAbs(out) * 0.8)), show = (a, b) => a * n + b < S.reveal; let marks = '';
      if (S.reveal === Infinity) out.forEach((row, a) => row.forEach((v, b) => { const k = S.kind[a][b], lit = Math.abs(v) >= lv.T; if (k === 'v' && !lit) marks += cellBox(G.out, a, b, 1, 'ring ring--want', 2); else if (k !== 'v' && k !== 'corner' && lit) marks += cellBox(G.out, a, b, 1, 'ring ring--bad', 2); }));
      paint(gridSvg(lv.img, { ...G.in, fill: inkFill(10), label: 'picture', hit: 'in' }) + gridSvg(out, { ...G.out, fill: (v, a, b) => (S.kind[a][b] === 'corner' ? ['#14304f', '#9aa9bb'] : f(v)), label: 'output', show, hit: 'out' }) + marks + beam(G.in, r, c, 3, G.out, r, c) + cellBox(G.in, r, c, 3, 'win') + overWeights(S.kers[0], r, c) + cellBox(G.out, r, c, 1, 'win win--out'));
    },
    status() {
      const s = mode.score(), sum = kerSum(S.kers[0]);
      shell.stat('#stat1', { label: 'Door posts lit', value: `${s.nLit} / ${s.nV}`, frac: s.lit, state: s.lit === 1 ? 'ok' : '' }); shell.stat('#stat2', { label: 'Others dark', value: `${s.nDark} / ${s.nO}`, frac: s.dark, state: s.dark === 1 ? 'ok' : '' });
      shell.todo([['Pick a number and paint the filter', S.touched], [`Weights add up to <b>${num(sum)}</b>. Aim for 0`, S.touched && sum === 0], ['Light the posts, keep the rest dark', s.lit === 1 && s.dark === 1]]);
      D.submit.classList.toggle('is-ready', s.lit === 1 && s.dark === 1 && !shell.done);
    },
    inspect() { convInspect((w, r, c) => { const k = S.kind[r][c], lit = Math.abs(w.sum) >= shell.lv.T; return `<span>${lit ? 'lit (12 or more)' : 'dark (under 12)'} · ${{ v: 'on a door post', h: 'on a horizontal edge', flat: 'on a plain area', corner: 'on a corner, not counted' }[k]}</span>`; }); },
    changed() { S.touched = true; mode.draw(); mode.status(); mode.inspect(); },
    submit() {
      const s = mode.score(), sum = kerSum(S.kers[0]);
      if (s.lit === 1 && s.dark === 1) {
        const stars = S.hints ? (S.hints > 1 ? 1 : 2) : s.ratio >= 2 ? 3 : 2;
        shell.finish({ success: true, stars, sub: 'the posts are lit', burstAt: D.view, nums: [{ label: 'Weakest post cell', value: num(s.weakest) }, { label: 'Strongest other cell', value: num(s.strongest) }],
          extra: showKers([['Your filter', S.kers[0]]]), learn: `<b>Difference across, agreement down.</b> ${sum === 0 ? 'Your weights add up to 0, so plain wall cancels.' : `Your weights add up to ${num(sum)}, just close enough to 0 to pass here. At exactly 0, plain wall cancels however bright it is.`} ${S.kers[0].every(r => r.some(v => v)) ? 'Using all three rows evens out some of the noise.' : 'Using all three rows would even out more of the noise.'} ${s.ratio >= 2 ? 'The posts stand out at least twice as strongly as anything else.' : 'For three stars, make the weakest post cell at least twice as strong as the strongest other cell.'}` });
        return;
      }
      PAI.sfx.bad(); shell.banner('Not yet', `${s.nLit} of ${s.nV} posts, ${s.nO - s.nDark} wrongly lit`, 'hot');
      S.msg = say(sum !== 0 ? `The nine weights add up to ${num(sum)}. On a plain bright area that leaves an answer that is not zero. Make them cancel.` : s.lit === 1 ? 'Every post is lit, but other cells are too. Is the filter also reacting to top and bottom?' : s.dark === 1 ? 'Nothing is wrongly lit, but some posts are too weak. Let more rows, or larger weights, take part.' : 'Compare the left of the window with its right. Up and down should not matter.', 'bad'); mode.inspect();
    },
    hint() {
      S.hints++; PAI.sfx.unlock();
      if (S.hints === 1) { S.pos = [4, 2]; S.msg = say('A door post is dark on one side and bright on the other. Give one <b>column</b> of the filter minus and the opposite column plus.'); mode.draw(); mode.inspect(); } else { K.load([[[-1, 0, 0], [-1, 0, 0], [-1, 0, 0]]]); S.msg = say('The left column is set. What must the right column be to cancel it?'); mode.inspect(); }
    },
    solve() { K.load([shell.lv.solution]); mode.submit(); },
  };
  const showKers = list => `<div class="kshow">${list.map(([t, k]) => `<div><p class="label" style="margin-bottom:8px">${t}</p><table><tbody>${k.map(r => `<tr>${r.map(v => { const [bg, ink] = signFill(Math.max(2, maxAbs(k)))(v); return `<td style="background:${bg};color:${ink}">${num(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}</div>`;

  /* ------------------------------------------------------------ level 3: rebuild the hidden filters */

  MODES.copy = {
    load(lv) { S.t = 0; S.found = []; S.brush = 1; S.dotHint = false; S.kers = [W.clone(lv.start)]; K.build([{ label: 'your filter' }]); D.tools.append(brushTool(lv.brush)); mode.next(); btn(D.play, true); btn(D.undo, true); btn(D.submit, false); btn(D.hint, true, 'Hint'); legend([['p', 'positive'], ['n', 'negative'], ['ok', 'matches the target']]); },
    next() { const t = shell.lv.targets[S.t]; S.kers = [W.clone(shell.lv.start)]; S.hist = []; S.want = W.conv(shell.lv.img, t.k, { scale: t.scale }); S.pos = [2, 2]; K.boxes[0].label.innerHTML = `your filter${t.scaleText ? ` <b>${t.scaleText}</b>` : ''}`; K.sync(); },
    scale() { return shell.lv.targets[S.t].scale; },
    out() { return W.conv(shell.lv.img, S.kers[0], { scale: mode.scale() }); },
    draw() {
      const lv = shell.lv, t = lv.targets[S.t]; layoutConv(true); const out = mode.out(), [r, c] = S.pos, n = out.length, f = signFill(maxAbs(S.want)); let ok = '';
      if (S.reveal === Infinity && S.touched) out.forEach((row, a) => row.forEach((v, b) => { const w = S.want[a][b]; if ((Math.abs(v) > 1e-9 || Math.abs(w) > 1e-9) && Math.abs(v - w) < 0.05) ok += cellBox(G.out, a, b, 1, 'ring ring--ok', 1.5); }));
      const [dr, dc] = lv.dot, hint = S.dotHint ? cellBox(G.in, dr, dc, 1, 'ring ring--hint') + cellBox(G.target, dr - 2, dc - 2, 3, 'ring ring--hint') : '';
      paint(gridSvg(lv.img, { ...G.in, fill: inkFill(9), label: 'photo', hit: 'in' }) + gridSvg(S.want, { ...G.target, fill: f, label: `target: ${t.name}`, hit: 'target' }) + gridSvg(out, { ...G.out, fill: f, label: 'yours', show: (a, b) => a * n + b < S.reveal, hit: 'out' }) + ok + hint +
        beam(G.in, r, c, 3, G.out, r, c) + cellBox(G.in, r, c, 3, 'win') + cellBox(G.out, r, c, 1, 'win win--out') + cellBox(G.target, r, c, 1, 'win win--out win--soft'));
    },
    status() {
      const m = mode.out ? W.match(mode.out(), S.want, 0.05) : 0, T = shell.lv.targets;
      shell.stat('#stat1', { label: `Match · ${T[S.t].name}`, value: Math.round(m * 100) + '%', frac: m, state: m === 1 ? 'ok' : '' }); shell.stat('#stat2', { label: 'Filters found', value: `${S.found.length} / 3`, frac: S.found.length / 3 });
      shell.todo(T.map((t, i) => [`${t.name}${i < S.found.length ? ': ' + t.say : ''}`, i < S.found.length]));
    },
    inspect() { convInspect((w, r, c) => `<span>target here: <b>${num(S.want[r][c])}</b></span>`); },
    changed() {
      S.touched = true; mode.draw(); mode.status(); mode.inspect(); if (W.match(mode.out(), S.want, 0.05) < 1 || S.found.length > S.t) return;
      const t = shell.lv.targets[S.t]; S.found.push(t.name); mode.status(); PAI.sfx.ok(); const me = run;
      if (S.t === 2) { shell.finish({ success: true, stars: S.hints === 0 ? 3 : S.hints <= 2 ? 2 : 1, sub: 'three filters rebuilt', burstAt: D.view, nums: [{ label: 'Hints', value: S.hints }], extra: showKers(shell.lv.targets.map(x => [x.name + (x.scaleText ? ' ' + x.scaleText : ''), x.k])), learn: '<b>The lone pixel gives it away.</b> As the window slides over a single 1, each weight lands on it once, so the output prints the whole filter, upside down and back to front. Blur and Sharpen look the same both ways round. Edges does not.' }); return; }
      shell.banner(t.name, 'filter found', 'ok'); sleep(PAI.reduced ? 30 : 1200).then(() => { if (me !== run) return; S.t++; S.touched = false; mode.next(); S.msg = say(`Next button: <b>${shell.lv.targets[S.t].name}</b>.`); mode.draw(); mode.status(); mode.inspect(); });
    },
    hint() {
      S.hints++; PAI.sfx.unlock(); const t = shell.lv.targets[S.t];
      if (!S.dotHint) { S.dotHint = true; const [r, c] = shell.lv.dot; S.pos = [r - 2, c - 2]; S.msg = say('Look at the lone 1 in the photo and the nine target cells around it. With the window in its first position there, only the filter’s <b>bottom right</b> weight touches the 1.'); mode.draw(); mode.inspect(); return; }
      for (let i = 0; i < 9; i++) { const v = t.k[Math.floor(i / 3)][i % 3]; if (S.kers[0][Math.floor(i / 3)][i % 3] !== v) { K.snap(); K.set(0, i, v); K.changed(); if (S.found.length === S.t) { S.msg = say(`One weight set for you: row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1} is ${num(v)}.`); mode.inspect(); } return; } }
    },
    async solve() { for (let i = S.t; i < 3; i++) { K.load([shell.lv.targets[i].k]); if (i < 2) await sleep(PAI.reduced ? 80 : 1300); } },
  };

  /* ------------------------------------------------------------ level 4: stride and padding */

  MODES.size = {
    load(lv) { S.round = 0; S.used = 0; S.tries = []; S.hinted = false; mode.next(); btn(D.play, false); btn(D.undo, false); btn(D.submit, true); btn(D.hint, true, 'Show the size'); legend([['p', 'window positions'], ['want', 'padding (zeros)'], ['bad', 'left over']]); },
    rd() { return shell.lv.rounds[S.round]; },
    next() {
      const r = mode.rd(); S.v = { ...r.start }; S.show = null; S.hinted = false; D.tools.textContent = ''; const set = k => v => { S.v[k] = v; S.show = null; S.hinted = false; S.msg = ''; mode.refresh(); };
      if (r.ks) D.tools.append(stepper('k', 'window', r.ks[0], r.ks[1], () => S.v.k, set('k'))); D.tools.append(stepper('s', 'stride', r.s[0], r.s[1], () => S.v.s, set('s')), stepper('p', 'padding', r.p[0], r.p[1], () => S.v.p, set('p')));
    },
    refresh() { mode.draw(); mode.status(); mode.inspect(); },
    status() {
      const lv = shell.lv, r = mode.rd(), left = lv.slides - S.used;
      shell.stat('#stat1', { label: `Round ${S.round + 1} of 4`, sub: r.title, value: `${r.n} → ${r.want}` }); shell.stat('#stat2', { label: 'Slides left', sub: 'for all rounds', value: String(left), state: left < 4 - S.round ? 'bad' : '' });
      shell.todo(lv.rounds.map((x, i) => [`${x.ask}${i === S.round ? ` <b>${x.n} in, ${x.want} out.</b>` : ''}`, i < S.round])); D.submitLbl.textContent = `Slide it (${left} left)`;
    },
    inspect() {
      const r = mode.rd(), { k, s, p } = S.v, o = W.outSize(r.n, k, s, p), known = S.show || S.hinted, res = o.exact ? o.size : (o.raw).toFixed(2);
      D.inspect.innerHTML = (S.msg || '') + `<div class="sizef">${PAI.tex(`\\text{out} = ${D.inspect.clientWidth < 370 ? '' : '\\frac{n + 2p - k}{s} + 1 = '}\\frac{${r.n} + 2\\cdot${p} - ${k}}{${s}} + 1 ${known ? '= ' + res : '= \\;?'}`, true)}</div>` + (r.maxW ? say(`This window has ${k} × ${k} = <b>${k * k}</b> weights. The limit is ${r.maxW}.`, k * k > r.maxW ? 'bad' : '') : '') +
        (S.tries.length ? `<ul class="tries">${S.tries.slice(-4).map(t => `<li class="${t.ok ? 'ok' : 'no'}">${t.ok ? '✓' : '✗'} n=${t.n} k=${t.k} s=${t.s} p=${t.p}: ${t.exact ? `out ${t.size}` : `out ${t.size}, ${t.rest} px left over`}, wanted ${t.want}</li>`).join('')}</ul>` : say('out = (n + 2p − k) / s + 1, with n the width of the picture and k the width of the window. Nothing is used up until you press <b>Slide it</b>.'));
    },
    draw() {
      const r = mode.rd(), { k, s, p } = S.v, o = W.outSize(r.n, k, s, p), A = area(), N = r.n + 2 * p, top = 26, big = r.n > 40, shown = S.show ? o.size : 0, ow = Math.max(r.want, shown || 1), gap = 40;
      const maxN = big ? r.n + 6 : r.n + 6, narrow = A.w < A.h * 1.15, cs = narrow ? Math.min((A.w - 12) / maxN, (A.h - 2 * top - 24) / (maxN + 5 * (big ? 6 : 0.9))) : Math.min((A.w - gap - 16) / (maxN + (big ? 90 : Math.max(7, ow))), (A.h - top - 12) / maxN);
      const x0 = narrow ? (A.w - maxN * cs) / 2 : Math.max(4, (A.w - (maxN * cs + gap + (big ? 90 : 7) * cs)) / 2), y0 = top + (narrow ? 0 : Math.max(0, (A.h - top - maxN * cs) / 2)), ox = x0 + (3 - p) * cs, oy = y0 + (3 - p) * cs, ix = x0 + 3 * cs, iy = y0 + 3 * cs; let g = '';
      g += `<text class="gl" x="${ox}" y="${oy - 8}">picture ${r.n} × ${r.n}${p ? `, padded to ${N}` : ''}</text>`;
      if (p) g += `<rect x="${ox}" y="${oy}" width="${N * cs}" height="${N * cs}" fill="rgba(255,184,28,.1)" stroke="#ffb81c" stroke-dasharray="4 4"/>`;
      if (big) { for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const a = Math.hypot(i - 11.5, j - 11.5), e = Math.hypot(i - 9, Math.abs(j - 11.5) - 4) < 1.6 || (a > 5.6 && a < 7.2 && i > 12), v = a < 10 ? (e ? 1 : 8) : 3; g += `<rect x="${ix + j * r.n * cs / 24}" y="${iy + i * r.n * cs / 24}" width="${r.n * cs / 24 + 0.4}" height="${r.n * cs / 24 + 0.4}" fill="${inkFill(9)(v)[0]}"/>`; } }
      else for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const inside = i >= p && j >= p && i < N - p && j < N - p, v = inside ? ((i - p) * 3 + (j - p) * 5) % 7 + 1 : 0; g += `<rect class="gc" x="${ox + j * cs}" y="${oy + i * cs}" width="${cs}" height="${cs}" fill="${inside ? inkFill(12)(v)[0] : 'rgba(255,184,28,.06)'}"/>` + (cs >= 15 ? `<text class="gt" x="${ox + (j + 0.5) * cs}" y="${oy + (i + 0.53) * cs}" font-size="${cs * 0.42}" fill="${inside ? '#eef3f7' : '#ffb81c'}">${v}</text>` : ''); }
      const full = S.show && S.reveal === Infinity, at = S.show && S.reveal !== Infinity ? S.pos : full ? [o.size - 1, o.size - 1] : [0, 0];
      if (full) { for (let i = 0; i < Math.min(o.size, 60); i++) g += `<rect x="${ox + i * s * cs + 1}" y="${oy + 1}" width="${k * cs - 2}" height="${k * cs - 2}" fill="none" stroke="#00a6d6" stroke-opacity="${big ? 0.35 : 0.6}"/>`; if (o.rest) g += `<rect x="${ox + (N - o.rest) * cs}" y="${oy}" width="${o.rest * cs}" height="${N * cs}" fill="rgba(239,96,163,.55)"/><rect x="${ox}" y="${oy + (N - o.rest) * cs}" width="${N * cs}" height="${o.rest * cs}" fill="rgba(239,96,163,.55)"/>`; }
      if (N >= k) g += box(ox + at[1] * s * cs, oy + at[0] * s * cs, k * cs, k * cs, 'win');
      /* the output: the size that is wanted as a dashed frame, and what was made */
      const want = r.want, oc = big ? Math.min(cs * 1.35, narrow ? (A.h - (y0 + maxN * cs) - top - 6) / ow : (A.w - x0 - maxN * cs - gap - 6) / ow, (A.w - 12) / ow) : narrow ? Math.min(cs * 0.8, (A.h - (y0 + maxN * cs) - top - 6) / Math.max(want, shown || 1), (A.w - 12) / Math.max(want, shown || 1)) : Math.min(cs, (A.h - top - 40) / Math.max(want, shown || 1), 7 * cs / Math.max(want, shown || 1)), X = narrow ? (A.w - Math.max(want, shown || 1) * oc) / 2 : x0 + maxN * cs + gap, Y = narrow ? y0 + maxN * cs + top - 4 : iy;
      g += `<text class="gl" x="${narrow ? Math.max(4, X - 40) : X}" y="${Y - 8}">${A.w < 560 ? '' : 'output, '}wanted ${want} × ${want}</text>`;
      if (S.show) { const cnt = S.reveal === Infinity ? o.size * o.size : S.reveal; if (big) g += `<rect x="${X}" y="${Y}" width="${o.size * oc}" height="${o.size * oc * Math.min(1, cnt / (o.size * o.size))}" fill="#00a6d6" fill-opacity=".45"/>`; else for (let i = 0; i < cnt; i++) g += `<rect class="gc" x="${X + (i % o.size) * oc}" y="${Y + Math.floor(i / o.size) * oc}" width="${oc}" height="${oc}" fill="#00a6d6" fill-opacity="${0.45 + 0.4 * ((i * 7) % 5) / 5}"/>`; if (full) g += `<text class="gs" x="${X}" y="${narrow ? Y - 8 : Y + Math.max(o.size, want) * oc + 20}" ${narrow ? 'hidden' : ''}>made ${o.size} × ${o.size}</text>`; }
      g += `<rect x="${X}" y="${Y}" width="${want * oc}" height="${want * oc}" fill="none" stroke="#ffb81c" stroke-width="2" stroke-dasharray="6 5"/>`;
      paint(g);
    },
    submit() {
      if (shell.done || S.playing || S.wait) return; const lv = shell.lv, r = mode.rd(), v = { ...S.v }, o = W.outSize(r.n, v.k, v.s, v.p), ok = LV.sizeOk(r, v), me = run; S.used++; S.show = true; S.wait = true; S.msg = ''; S.tries.push({ ...v, n: r.n, want: r.want, size: o.size, rest: o.rest, exact: o.exact, ok });
      const cells = []; if (o.size > 12) for (let i = 0; i < 40; i++) cells.push([Math.floor(i / 40 * o.size), (i * 7) % o.size]); else for (let i = 0; i < o.size; i++) for (let j = 0; j < o.size; j++) cells.push([i, j]);
      mode.status(); slide(cells, () => {
        S.wait = false; mode.inspect();
        if (ok) {
          if (S.round === 3) { shell.finish({ success: true, stars: S.hints ? (S.hints > 1 ? 1 : 2) : S.used === 4 ? 3 : S.used === 5 ? 2 : 1, sub: `${S.used} slides for four rounds`, burstAt: D.view, nums: [{ label: 'Slides used', value: S.used }, { label: 'Rounds', value: '4 / 4' }], learn: '<b>One formula sizes every layer.</b> To keep the size at stride 1 with an odd window, pad by (k − 1) / 2. To shrink, use the stride. When the division leaves a remainder, libraries such as PyTorch round down and silently ignore the last pixels.' }); return; }
          PAI.sfx.ok(); shell.banner('It fits', `${r.n} → ${o.size}`, 'ok'); S.wait = true; sleep(PAI.reduced ? 30 : 1300).then(() => { if (me !== run) return; S.wait = false; S.round++; mode.next(); mode.refresh(); }); return;
        }
        PAI.sfx.bad(); const left = lv.slides - S.used;
        S.msg = say(r.maxW && v.k * v.k > r.maxW ? `That window has ${v.k * v.k} weights, and the budget is ${r.maxW}. Try a smaller k.` : !o.exact ? `The window stops with <b>${o.rest} ${o.rest === 1 ? 'pixel' : 'pixels'} left over</b> (pink). n + 2p − k must divide by s.` : `That makes ${o.size}, not ${r.want}. ${o.size > r.want ? 'Too big: a larger stride or less padding shrinks it.' : 'Too small: a smaller stride or more padding grows it.'}`, 'bad'); mode.inspect(); look();
        if (left < 4 - S.round) shell.finish({ success: false, nums: [{ label: 'Rounds solved', value: `${S.round} / 4` }], lost: `You have ${left} ${left === 1 ? 'slide' : 'slides'} left and ${4 - S.round} ${S.round === 3 ? 'round' : 'rounds'} to go. Plug the numbers into the formula first, then slide.`, learn: 'Work backwards: (out − 1) × s must equal n + 2p − k. Try each stride and see which padding makes it true.' });
      });
    },
    hint() { if (S.show || S.hinted) return; S.hints++; S.hinted = true; PAI.sfx.unlock(); mode.inspect(); },
    async solve() { while (!shell.done) { const at = S.round; S.v = { ...mode.rd().sol }; $$('.lever', D.tools).forEach(n => n.show()); S.show = null; mode.refresh(); mode.submit(); if (at === 3) { await sleep(PAI.reduced ? 20 : 4000); return; } while (S.round === at) await sleep(20); } },
  };

  /* ------------------------------------------------------------ level 5: pooling and shake */

  const ARROW = { left: '←', right: '→', up: '↑', down: '↓' };
  MODES.pool = {
    load(lv) {
      S.set = { ...lv.start }; S.sign = 0; S.off = [0, 0]; S.left = lv.submits; S.seen = {}; S.dragged = false; S.poolTried = false; S.last = null; btn(D.play, false); btn(D.undo, false); btn(D.submit, true); btn(D.hint, true, 'Hint'); mode.mark();
      D.tools.append(segTool('Which sign to show', lv.signs.map((s, i) => [i, ARROW[s], `${s} sign`]), () => S.sign, i => { S.sign = i; mode.moved(); }), stepper('tile', 'pool size', 0, lv.sizes.length - 1, () => lv.sizes.indexOf(S.set.m), i => { S.set.m = lv.sizes[i]; S.poolTried = true; mode.reset(); }), segTool('What each tile keeps', [['max', 'Keep largest'], ['avg', 'Keep average']], () => S.set.kind, k => { S.set.kind = k; mode.reset(); }));
      legend([['p', 'stroke found'], ['ok', 'tile']]);
    },
    valText: (n, v) => shell.lv.sizes[v] + '×',
    kers: () => shell.lv.kers.map(k => k.k),
    img() { return W.shift(shell.lv.sign(shell.lv.signs[S.sign]), S.off[0], S.off[1]); },
    read() { const lv = shell.lv, mem = lv.signs.map(s => W.pooled(lv.sign(s), mode.kers(), S.set.m, S.set.kind)); return W.nearest(W.pooled(mode.img(), mode.kers(), S.set.m, S.set.kind), mem); },
    mark() { S.seen[S.sign + ':' + S.off.join(',')] = mode.read().pick === S.sign; },
    reset() { S.seen = {}; S.msg = ''; mode.moved(); },
    moved() { mode.mark(); mode.draw(); mode.status(); mode.inspect(); },
    move(dr, dc) { const R = shell.lv.reach, o = [clamp(S.off[0] + dr, -R, R), clamp(S.off[1] + dc, -R, R)]; if (shell.done || (o[0] === S.off[0] && o[1] === S.off[1])) return; S.off = o; S.dragged = true; PAI.sfx.tick(); mode.moved(); },
    draw() {
      const A = area(), top = 26, m = S.set.m, gap = Math.max(14, Math.min(46, A.w * 0.045)), cs = Math.floor(Math.min((A.w - 2 * gap - 8) / (12 + 2 * 9), (A.h - top - 4) / 12, (A.h - 2 * top - 16) / 18) * 10) / 10, sm = cs * 0.75, w = 12 * cs + 24 * sm + 2 * gap, x = Math.max(4, (A.w - w) / 2), h2 = 24 * sm + 2 * top + 10, y = Math.max(0, (A.h - h2) / 2) + top;
      const img = mode.img(), maps = W.maps(img, mode.kers()), pools = maps.map(g => W.pool(g, m, S.set.kind)), mh = Math.min(20, (24 * sm + top + 10 - 12 * cs - 30) / 4), yc = y + Math.max(0, (24 * sm + top + 10 - 12 * cs - 34 - 4 * mh) / 2); G.in = { x, y: yc, cs }; const x1 = x + 12 * cs + gap, x2 = x1 + 12 * sm + gap, mx = 54; let g = gridSvg(img, { ...G.in, fill: inkFill(9), label: 'camera', hit: 'sign', hitCls: 'grab', numbers: false });
      maps.forEach((q, i) => { const Y = y + i * (12 * sm + top + 10), k = shell.lv.kers[i]; g += gridSvg(q, { x: x1, y: Y, cs: sm, fill: signFill(mx), label: `strokes ${esc(k.mark)}`, d: 0 }); for (let t = 0; t <= 12; t += m) if (m > 1) g += `<path d="M${x1 + t * sm} ${Y}V${Y + 12 * sm}M${x1} ${Y + t * sm}H${x1 + 12 * sm}" stroke="#6cc24a" stroke-width="1.6"/>`; g += gridSvg(pools[i], { x: x2, y: Y, cs: sm * m, fill: signFill(S.set.kind === 'max' ? mx : Math.max(8, maxAbs(pools[i]))), label: m === 1 ? 'no pooling' : `pooled ${m}×${m}`, d: S.set.kind === 'max' ? 0 : 1 }); g += `<text class="gs" x="${x1 + 12 * sm + gap / 2}" y="${Y + 6 * sm + 4}" text-anchor="middle">→</text>`; });
      g += `<text class="gs" x="${x + 12 * cs + gap / 2}" y="${yc + 6 * cs + 4}" text-anchor="middle">→</text>`; paint(g);
      /* how far this picture is from each remembered sign */
      const rd = mode.read(), far = Math.max(1, ...rd.d), my = yc + 12 * cs + 34, W12 = 12 * cs, fs = Math.min(13, mh * 0.8); let q = `<text class="gl" x="${x}" y="${my - 10}" ${W12 < 200 ? 'style="font-size:9.5px;letter-spacing:0"' : ''}>${W12 < 200 ? 'distance to memory' : 'difference from memory'}</text>`;
      shell.lv.signs.forEach((sg, i) => { const Y = my + i * mh, on = i === rd.pick; q += `<text x="${x}" y="${Y + mh * 0.72}" style="font:700 ${fs + 3}px var(--font-mono)" fill="${on ? '#eef3f7' : '#9aa9bb'}">${ARROW[sg]}</text><rect x="${x + 24}" y="${Y + mh * 0.25}" width="${W12 - 64}" height="${mh * 0.5}" rx="3" fill="rgba(170,195,225,.16)"/><rect x="${x + 24}" y="${Y + mh * 0.25}" width="${Math.max(2, (W12 - 64) * rd.d[i] / far)}" height="${mh * 0.5}" rx="3" fill="${on ? (i === S.sign ? '#6cc24a' : '#ef60a3') : '#9aa9bb'}"/><text x="${x + W12}" y="${Y + mh * 0.72}" text-anchor="end" style="font:600 ${fs}px var(--font-mono)" fill="${on ? '#eef3f7' : '#9aa9bb'}">${num(rd.d[i], 0)}</text>`; });
      D.view.insertAdjacentHTML('beforeend', q);
    },
    status() {
      const r = mode.read(), lv = shell.lv, v = Object.values(S.seen), ok = v.filter(Boolean).length;
      shell.stat('#stat1', { label: 'The car reads', value: r.pick < 0 ? '? a tie' : `${ARROW[lv.signs[r.pick]]} ${lv.signs[r.pick]}`, state: r.pick === S.sign ? 'ok' : 'bad' }); shell.stat('#stat2', { label: 'Your shakes', value: `${ok} / ${v.length}`, frac: ok / v.length });
      shell.todo([['Drag the sign and watch the reading', S.dragged], ['Pool into bigger tiles and shake again', S.poolTried], ['Find the tile that survives, then test', shell.done]]); D.submitLbl.textContent = `Test 100 shaken signs (${S.left} left)`;
    },
    inspect() {
      const lv = shell.lv, r = mode.read(), R = lv.reach; let cells = ''; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const s = S.seen[S.sign + ':' + y + ',' + x], X = (x + R) * 19 + 1, Y = (y + R) * 19 + 1, here = S.off[0] === y && S.off[1] === x; cells += `<rect x="${X}" y="${Y}" width="17" height="17" rx="3" fill="${s == null ? 'rgba(170,195,225,.12)' : s ? '#6cc24a' : '#ef60a3'}" ${here ? 'stroke="#fff" stroke-width="2"' : ''}/>` + (s === false ? `<path d="M${X + 5} ${Y + 5}l7 7m0 -7l-7 7" stroke="#081a31" stroke-width="2"/>` : s ? `<path d="M${X + 4} ${Y + 9}l3 3l6 -7" stroke="#081a31" stroke-width="2" fill="none"/>` : ''); }
      D.inspect.innerHTML = (S.msg || '') +
        `<div class="shakes"><svg viewBox="0 0 96 96" role="img" aria-label="Shakes of this sign you have tried">${cells}</svg>${say(r.pick < 0 ? 'A tie: the tiles are so big that two signs look identical.' : `Each square is one shake of the ${lv.signs[S.sign]} sign: ✓ read correctly, ✗ misread. The nearest memory wins.`)}</div>`;
    },
    submit() {
      if (shell.done) return; const lv = shell.lv, t = LV.shakeTest(lv, S.set.m, S.set.kind), nums = [{ label: 'Read correctly', value: `${t.ok} / ${t.n}` }, { label: 'Tile', value: `${S.set.m} × ${S.set.m}` }]; S.left--;
      if (t.ok >= lv.goal) { shell.finish({ success: true, stars: S.hints ? 1 + (S.hints < 2) : S.left === lv.submits - 1 ? 3 : 2, sub: `${t.ok} of ${t.n} signs`, burstAt: D.view, nums, chart: mode.chart(), learn: '<b>What, not exactly where.</b> A tile keeps “there is a / stroke around here” and forgets which pixel. Small tiles are fooled by a shake. One giant tile finds every stroke but cannot tell ← from →.' }); return; }
      PAI.sfx.bad(); mode.status(); const why = S.set.m >= 6 ? 'The tiles are so large that the car loses track of where the strokes are.' : 'The tiles are too small: a shake pushes strokes into the next tile.';
      if (!S.left) { shell.finish({ success: false, nums, chart: mode.chart(), lost: `The goal was ${lv.goal} of 100 shaken signs.`, learn: why }); return; }
      shell.banner(`${t.ok} / 100`, 'shaken signs read', 'hot'); S.msg = say(`<b>${t.ok} of 100.</b> ${why} One test left.`, 'bad'); mode.inspect();
    },
    chart() { const lv = shell.lv, ser = k => lv.sizes.map((m, i) => [i, LV.shakeTest(lv, m, k).ok]); return '<p class="label" style="margin-bottom:8px">Shaken signs read, by tile size</p>' + PAI.ui.chart({ series: [{ name: 'largest', color: '#00a6d6', pts: ser('max'), dots: true }, { name: 'average', color: '#ec6842', pts: ser('avg'), dots: true, dash: '6 5' }], y: [0, 100], xTicks: lv.sizes.map((_, i) => i), fx: i => lv.sizes[i] + '×' + lv.sizes[i], hline: { y: lv.goal }, label: 'Signs read correctly out of 100 for each pooling tile size: low for tiny tiles, highest at 4 by 4, zero for one giant tile' }); },
    hint() { S.hints++; PAI.sfx.unlock(); S.msg = say(S.hints === 1 ? 'Push the sign <b>two</b> pixels diagonally, into a corner of the little shake map. That is the hardest case. Compare tile sizes there.' : 'The two strokes of a sign are about four pixels long. Try tiles of about that size.'); mode.inspect(); },
    keys(k) { const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k]; if (d) mode.move(...d); return !!d; },
    solve() { S.set = { ...shell.lv.solution }; $$('.lever, .seg', D.tools).forEach(n => n.show && n.show()); mode.reset(); mode.submit(); },
  };

  /* ------------------------------------------------------------ level 6: stacks */

  MODES.stack = {
    load() { S.round = 0; S.w = []; mode.next(); btn(D.play, false); btn(D.undo, true); btn(D.submit, true, 'Check my stack'); btn(D.hint, true, 'Hint'); legend([['p', 'pixels the top number depends on']]); },
    rd() { return shell.lv.rounds[S.round]; },
    next() {
      S.st = []; S.hist = []; const r = mode.rd(); D.tools.textContent = ''; const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Add a layer on top' });
      r.blocks.forEach(b => seg.append(el('button', { type: 'button', text: '+ ' + LV.BLOCKS[b].short, 'aria-label': `add a ${LV.BLOCKS[b].name}`, onclick: () => mode.add(b) }))); D.tools.append(seg); $('#goalText').innerHTML = r.ask;
    },
    info() { return W.stack(S.st.map(i => LV.BLOCKS[i]), shell.lv.n); },
    add(b) {
      const lv = shell.lv; if (shell.done || !mode.rd().blocks.includes(b)) return; if (S.st.length >= lv.maxLayers) { PAI.ui.toast(`At most ${lv.maxLayers} layers. Click a layer to take it out.`); return; }
      if (b === 'p2' && mode.info().size <= 2) { PAI.ui.toast('The output is only 2 × 2. There is nothing left to pool.'); return; } S.hist.push(S.st.slice()); S.st = [...S.st, b]; PAI.sfx.pulse(S.st.length); S.msg = ''; mode.refresh();
    },
    undo() { if (!S.hist.length || shell.done) return; S.st = S.hist.pop(); PAI.sfx.flip(); mode.refresh(); },
    remove(i) { if (shell.done) return; S.hist.push(S.st.slice()); S.st = S.st.filter((_, j) => j !== i); PAI.sfx.flip(); mode.refresh(); },
    refresh() { mode.draw(); mode.status(); mode.inspect(); },
    ok() { return LV.stackOk(mode.rd(), S.st, shell.lv.n); },
    status() {
      const r = mode.rd(), i = mode.info(); shell.stat('#stat1', { label: `Round ${S.round + 1} of 2 · sees`, value: `${i.r} × ${i.r}`, frac: i.r / r.see * 0.8, goal: 0.8, state: i.r >= r.see ? 'ok' : '' }); shell.stat('#stat2', { label: 'Weights', value: `${i.w} / ${r.budget}`, frac: i.w / r.budget, state: i.w > r.budget ? 'bad' : '' });
      shell.todo([['Add layers and watch the cone reach down', S.st.length > 0 || S.round > 0], [`Make the top number see ${shell.lv.rounds[0].see} × ${shell.lv.rounds[0].see}`, S.round > 0], [`See ${shell.lv.rounds[1].see} × ${shell.lv.rounds[1].see}, now with pooling`, shell.done]]); D.undo.disabled = !S.hist.length || shell.done; D.submit.classList.toggle('is-ready', mode.ok() && !shell.done);
    },
    inspect() {
      const i = mode.info(), rows = S.st.map((b, n) => { const a = i.steps[n + 1]; return `<tr><td>${n + 1}. ${LV.BLOCKS[b].short}</td><td>${LV.BLOCKS[b].w}</td><td>${a.size} × ${a.size}</td><td>${a.r} × ${a.r}</td></tr>`; }).join('');
      D.inspect.innerHTML = (S.msg || '') + `<table class="stk"><thead><tr><th>layer</th><th>weights</th><th>output</th><th>sees</th></tr></thead><tbody><tr><td>picture</td><td>0</td><td>32 × 32</td><td>1 × 1</td></tr>${rows}</tbody></table>` +
        (S.st.length ? say(`Each layer adds (k − 1) × step. One step at the top is now worth <b>${i.j}</b> ${i.j === 1 ? 'pixel' : 'pixels'} of the picture.`) : '') + say('For comparison, wiring every pixel to every output (fully connected) needs 1,024 × 1,024 = <b>1,048,576</b> weights.');
    },
    draw() {
      const A = area(), n = shell.lv.n, L = S.st.map(b => LV.BLOCKS[b]), info = mode.info(), narrow = A.w < A.h * 1.15, sq = narrow ? Math.min(A.h * 0.36, A.w * 0.5) : Math.min(A.h - 60, A.w * 0.34), top = 22, rx = narrow ? 6 : sq + 44, rw = A.w - rx - 8, ry = narrow ? sq + top + 26 : 24, rh = A.h - ry - 6, slots = shell.lv.maxLayers + 1, step = Math.min(70, rh / slots), bh = Math.min(26, step * 0.48), sy = narrow ? top : Math.max(top, (A.h - sq) / 2), sx = narrow ? (A.w - sq) / 2 : 6;
      const baseY = narrow ? ry + rh - bh : Math.min(A.h - 14, (A.h + step * slots) / 2) - bh, Y = l => baseY - l * step;
      /* the interval of cells that the middle number at the top depends on, layer by layer, down to the picture */
      const iv = []; let a = Math.floor(info.size / 2), b = a; iv[L.length] = [a, b]; for (let l = L.length - 1; l >= 0; l--) { if (L[l].s === 2) { a = 2 * a; b = 2 * b + 1; } else { const h = (L[l].k - 1) / 2; a -= h; b += h; } const m = info.steps[l].size; a = Math.max(0, a); b = Math.min(m - 1, b); iv[l] = [a, b]; }
      let g = ''; for (let l = 0; l <= L.length; l++) {
        const m = info.steps[l].size, cw = rw / m, y = Y(l), [p, q] = iv[l]; if (l) { const lo = iv[l - 1], cm = rw / info.steps[l - 1].size; g += `<path class="cone" d="M${rx + p * cw} ${y + bh} L${rx + (q + 1) * cw} ${y + bh} L${rx + (lo[1] + 1) * cm} ${Y(l - 1)} L${rx + lo[0] * cm} ${Y(l - 1)} Z"/>`; }
        for (let i = 0; i < m; i++) g += `<rect class="blk${i >= p && i <= q ? (l === L.length && l ? ' is-top' : ' is-on') : ''}" x="${rx + i * cw}" y="${y}" width="${cw}" height="${bh}"/>`;
        if (step - bh > 13) g += `<text class="gs" x="${rx}" y="${y - 5}">${l ? `${l}. ${L[l - 1].name}` : 'one row of the picture'}</text>`; if (l) g += `<rect class="rowhit" data-row="${l - 1}" x="${rx}" y="${y - 2}" width="${rw}" height="${bh + 4}"><title>Take this layer out</title></rect>`;
      }
      if (L.length < shell.lv.maxLayers && !shell.done) { const y = Y(L.length + 1); g += `<rect x="${rx}" y="${y}" width="${rw}" height="${bh}" rx="4" fill="none" stroke="rgba(170,195,225,.4)" stroke-dasharray="5 5"/><text class="gs" x="${rx + rw / 2}" y="${y + bh / 2 + 4}" text-anchor="middle" style="fill:#9aa9bb;font-size:${Math.min(12, bh * 0.7)}px">the next layer goes here</text>`; }
      const c = sq / n, ship = (i, j) => { const u = (j - 16) / 10, v = (i - 16) / 3.4; return Math.abs(u) < 1 && Math.abs(v) < 1 - Math.max(0, u) ** 2 * 0.95 ? (Math.abs(i - 16) < 2 && j > 9 && j < 14 ? 3 : 8) : 1 + ((i * 7 + j * 13) % 5) * 0.22; };
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g += `<rect x="${(sx + j * c).toFixed(1)}" y="${(sy + i * c).toFixed(1)}" width="${(c + 0.3).toFixed(1)}" height="${(c + 0.3).toFixed(1)}" fill="${inkFill(9)(ship(i, j))[0]}"/>`;
      const [p, q] = iv[0]; g += `<rect class="gf" x="${sx}" y="${sy}" width="${sq}" height="${sq}"/>` + box(sx + p * c, sy + p * c, (q - p + 1) * c, (q - p + 1) * c, 'win') + `<text class="gl" x="${sx}" y="${sy - 8}">the picture, 32 × 32</text>` + (narrow ? '' : `<text class="gs" x="${sx}" y="${sy + sq + 20}">the top number sees ${info.r} × ${info.r}</text>`); paint(g);
    },
    submit() {
      if (shell.done || S.wait) return; const r = mode.rd(), i = mode.info(), me = run;
      if (mode.ok()) {
        S.w.push(i.w); if (S.round === 1) { const best = S.w[0] <= shell.lv.rounds[0].par && S.w[1] <= shell.lv.rounds[1].par; shell.finish({ success: true, stars: S.hints ? (S.hints > 1 ? 1 : 2) : best ? 3 : 2, sub: `${i.r} × ${i.r} with ${i.w} weights`, burstAt: D.view, nums: [{ label: 'Bridge', value: `${S.w[0]} weights` }, { label: 'Ship', value: `${S.w[1]} weights` }], learn: `<b>Small filters, stacked, see far.</b> ${best ? 'You pooled first, so every later step was worth four pixels.' : 'It can be done with 18 weights: pool early, and every later 3 × 3 step is worth more pixels.'} The price of pooling is detail: you keep what is there and lose exactly where.` }); return; }
        PAI.sfx.ok(); shell.banner('It sees it', `${i.r} × ${i.r} with ${i.w} weights`, 'ok'); S.wait = true; sleep(PAI.reduced ? 30 : 1300).then(() => { if (me !== run) return; S.wait = false; S.round = 1; mode.next(); S.msg = say('A single 7 × 7 filter sees as much, for 49 weights. Now a bigger target, and you may pool.', 'ok'); mode.refresh(); }); return;
      }
      PAI.sfx.bad(); S.msg = say(i.w > r.budget ? `${i.w} weights is over the budget of ${r.budget}. Two small filters often do the work of a big one.` : i.r < r.see ? `The top number sees ${i.r} × ${i.r}. It needs ${r.see} × ${r.see}.${S.round ? ' Think about where in the stack a filter is worth most.' : ''}` : `The output is only ${i.size} × ${i.size}. Too much pooling: keep at least ${r.minSize} × ${r.minSize}.`, 'bad'); mode.inspect();
    },
    hint() { S.hints++; PAI.sfx.unlock(); S.msg = say(S.round === 0 ? 'Each 3 × 3 filter lets the top number see two more pixels, for 9 weights. 1, 3, 5, …' : S.hints < 2 ? 'Compare: a filter and then a pool, against a pool and then the same filter. Which one sees more?' : 'You can pool twice and still keep 8 × 8. Do that first.'); mode.inspect(); },
    async solve() { for (; ;) { const at = S.round; S.st = mode.rd().sol.slice(); mode.refresh(); mode.submit(); if (at === 1) return; while (S.round === at || S.wait) await sleep(20); } },
  };

  /* ------------------------------------------------------------ level 7: real digits */

  const DG = window.WI_DIGITS, floorPc = v => Math.floor(v * 100 + 1e-9) + '%';      // rounded down: 110 of 120 is 91.7%, and must not read as the 92% that passes
  MODES.digits = {
    load(lv) { S.kers = lv.start.map(W.clone); S.left = lv.submits; S.sel = 0; S.brush = 1; S.hidden = null; S.touched = false; S.pos = [2, 2]; K.build([{ label: 'filter 1' }, { label: 'filter 2' }]); D.tools.append(brushTool(lv.brush)); S.model = LV.digitModel(S.kers); btn(D.play, false); btn(D.undo, true); btn(D.submit, true); btn(D.hint, true, 'Hint'); legend([['c', 'a 5'], ['n', 'an 8'], ['ring', 'on the wrong side'], ['want', 'the digit shown']]); },
    changed() { S.touched = true; S.hidden = null; S.model = LV.digitModel(S.kers); mode.refresh(); },
    refresh() { mode.draw(); mode.status(); mode.inspect(); },
    pick(i) { S.sel = (i + DG.train.length) % DG.train.length; mode.draw(); mode.inspect(); },
    draw() {
      const A = area(), top = 24, narrow = A.w < A.h * 1.15, img = DG.train[S.sel].img; let cs, kc, dx, dy, px, py, pw, ph;
      if (narrow) { kc = Math.floor(clamp((A.w - 70) / 9.4, 26, 46)); const dw = Math.min(3 * kc + 8, A.w - 6 * kc - 44); cs = dw / 8; dx = 4; dy = top; K.place(0, dx + dw + 16, top, kc); K.place(1, dx + dw + 32 + 3 * kc, top, kc); px = 30; py = top + 3 * kc + 18; pw = A.w - 36; ph = A.h - py - 24; }
      else { const lw = clamp(A.w * 0.34, 150, 300); kc = Math.floor(Math.min((lw - 18) / 6, (A.h - 2 * top - 30) / 7.6, 48)); const dw = Math.min(lw, A.h - 3 * kc - 2 * top - 26, 280); cs = dw / 8; const h = dw + 3 * kc + 2 * top + 16; dx = 4; dy = Math.max(0, (A.h - h) / 2) + top; const ky = dy + dw + top + 16; K.place(0, dx, ky, kc); K.place(1, dx + 3 * kc + 18, ky, kc); px = dx + lw + 44; pw = A.w - px - 8; ph = Math.min(A.h - 46, pw * 1.05); py = Math.max(8, (A.h - ph - 30) / 2); }
      G.in = { x: dx, y: dy, cs }; const F = S.model.F, all = S.hidden ? [...F, ...S.hidden.F] : F, hi = [0, 1].map(d => Math.max(0.02, ...all.map(f => f[d])) * 1.06), X = v => px + v / hi[0] * pw, Y = v => py + ph - v / hi[1] * ph; G.plot = { X, Y };
      /* the two sides of the line: the plot rectangle clipped by it */
      const { w, c } = S.model.line, side = p => w[0] * p[0] + w[1] * p[1] + c, R = [[0, 0], [hi[0], 0], [hi[0], hi[1]], [0, hi[1]]], cut = sg => { const o = []; R.forEach((a, i) => { const b = R[(i + 1) % 4], u = sg * side(a), v = sg * side(b); if (u >= 0) o.push(a); if ((u >= 0) !== (v >= 0)) { const t = u / (u - v); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return o.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' '); };
      let g = gridSvg(img, { x: dx, y: dy, cs, fill: inkFill(16), label: `a real ${DG.names[DG.train[S.sel].y]}`, d: 0, hit: 'digit' }) + cellBox(G.in, S.pos[0], S.pos[1], 3, 'win win--soft'); g += `<polygon class="half half--0" points="${cut(-1)}"/><polygon class="half half--1" points="${cut(1)}"/><rect class="gf" x="${px}" y="${py}" width="${pw}" height="${ph}"/>`;
      const e = R.map((a, i) => [a, R[(i + 1) % 4]]).filter(([a, b]) => (side(a) > 0) !== (side(b) > 0)).map(([a, b]) => { const t = side(a) / (side(a) - side(b)); return [X(a[0] + (b[0] - a[0]) * t), Y(a[1] + (b[1] - a[1]) * t)]; }); if (e.length === 2) g += `<line class="cutl" x1="${e[0][0]}" y1="${e[0][1]}" x2="${e[1][0]}" y2="${e[1][1]}"/>`;
      const small = pw < 380, q = small ? 3.6 : 5; if (S.hidden) S.hidden.F.forEach((f, i) => { const x = X(f[0]), y = Y(f[1]), k = S.hidden.y[i]; g += `<path class="hd hd--${k}${W.lineSays(S.model.line, f) !== k ? ' is-bad' : ''}" d="M${x} ${y - q - 1}L${x + q + 1} ${y}L${x} ${y + q + 1}L${x - q - 1} ${y}Z"/>`; });
      F.forEach((f, i) => { const k = S.model.y[i], x = X(f[0]), y = Y(f[1]), bad = W.lineSays(S.model.line, f) !== k ? ' is-bad' : '', o = S.hidden ? ' opacity=".35"' : ''; g += k ? `<rect class="dg dg--1${bad}" x="${x - q}" y="${y - q}" width="${2 * q}" height="${2 * q}" rx="1.5"${o}/>` : `<circle class="dg dg--0${bad}" cx="${x}" cy="${y}" r="${q + 0.4}"${o}/>`; });
      const s = F[S.sel]; g += `<circle class="sel" cx="${X(s[0])}" cy="${Y(s[1])}" r="${q + 7}"/><path class="sel" d="M${X(s[0])} ${Y(s[1]) - q - 13}v6M${X(s[0])} ${Y(s[1]) + q + 13}v-6M${X(s[0]) - q - 13} ${Y(s[1])}h6M${X(s[0]) + q + 13} ${Y(s[1])}h-6"/><text class="ax" x="${px + pw / 2}" y="${py + ph + 18}">how much of filter 1 →</text><text class="ax" transform="translate(${px - 10} ${py + ph / 2}) rotate(-90)">how much of filter 2 →</text><rect data-hit="plot" class="pickable" x="${px}" y="${py}" width="${pw}" height="${ph}" fill="transparent"/>`; paint(g);
    },
    status() {
      const a = S.model.train, lv = shell.lv; shell.stat('#stat1', { label: 'Practice right', sub: 'a guide, not the goal', value: floorPc(a), frac: a, goal: lv.goal }); shell.stat('#stat2', { label: 'Tests left', sub: '120 hidden digits', value: `${S.left} of ${lv.submits}` });
      shell.todo([['Click points and compare the 5s with the 8s', S.looked], ['Paint two filters that pull the groups apart', a >= 0.92], ['Test on people it has never seen', shell.done]]); D.submitLbl.textContent = `Test my filters (${S.left} left)`; D.undo.disabled = !S.hist.length || shell.done;
    },
    inspect() {
      const d = DG.train[S.sel], f = S.model.F[S.sel], says = W.lineSays(S.model.line, f), map = n => { const m = W.relu(W.conv(d.img, S.kers[n])); return `<figure><figcaption>filter ${n + 1}: average <b>${(f[n]).toFixed(2)}</b></figcaption><svg viewBox="0 0 120 120" role="img" aria-label="Where filter ${n + 1} responds in this digit">${m.map((r, i) => r.map((v, j) => `<rect class="gc" x="${j * 20}" y="${i * 20}" width="20" height="20" fill="${signFill(Math.max(48, maxAbs(m)))(v)[0]}"/>`).join('')).join('')}<rect class="win win--out" x="${S.pos[1] * 20 + 1}" y="${S.pos[0] * 20 + 1}" width="18" height="18"/></svg></figure>`; };
      D.inspect.innerHTML = (S.msg || '') + `<div class="sumhead"><span>where each filter finds its pattern</span></div><div class="maps" aria-live="off">${map(0)}${map(1)}</div>` + say(`The line says <b>${DG.names[says]}</b>. It is ${'an 8a 5'.slice(d.y ? 0 : 4, d.y ? 4 : 7)}: ${says === d.y ? 'right' : '<b>wrong</b>'}.`, says === d.y ? 'ok' : 'bad') + say('Negative answers are cut to 0, then the 36 windows are averaged: “how much of this pattern is here?”');
    },
    submit() {
      if (shell.done) return; const lv = shell.lv, t = S.model.test(), pc = floorPc, wrong = DG.test.filter((d, i) => W.lineSays(S.model.line, t.F[i]) !== d.y); S.left--; S.hidden = t; mode.draw();
      const nums = [{ label: 'Practice', value: pc(S.model.train), cls: 'c-train' }, { label: 'Hidden writers', value: pc(t.acc), cls: 'c-test' }], thumb = d => `<svg viewBox="0 0 8 8" role="img" aria-label="a misread ${DG.names[d.y]}">${d.img.map((r, i) => r.map((v, j) => `<rect x="${j}" y="${i}" width="1.03" height="1.03" fill="${inkFill(16)(v)[0]}"/>`).join('')).join('')}</svg>`, extra = showKers([['Filter 1', S.kers[0]], ['Filter 2', S.kers[1]]]) + (wrong.length ? `<div><p class="label" style="margin-bottom:8px">Misread: ${wrong.length} of 120</p><div class="misses">${wrong.slice(0, 10).map(thumb).join('')}</div></div>` : '');
      if (t.acc >= lv.goal) { mode.status(); shell.finish({ success: true, stars: S.hints > 1 ? 1 : S.left === lv.submits - 1 && !S.hints ? 3 : 2, sub: `${pc(t.acc)} on new handwriting`, burstAt: D.view, nums, extra, learn: '<b>Two numbers instead of 64 pixels.</b> The right filters turned a hard picture problem into a straight line on a plot. A trained network does the same with dozens of filters per layer, and finds the weights itself.' }); return; }
      PAI.sfx.bad(); mode.status(); if (!S.left) { shell.finish({ success: false, nums, extra, lost: `The goal was ${pc(lv.goal)} on digits written by other people.`, learn: 'Look for a stretch where one digit has ink with empty paper right below it and the other does not. Level 3’s “Edges” filter finds exactly that.' }); return; }
      shell.banner(pc(t.acc), 'on hidden writers', 'hot'); S.msg = say(`<b>${pc(t.acc)}</b> on hidden writers (the diamonds). The goal is ${pc(lv.goal)}. One test left, so improve the practice plot first.`, 'bad'); mode.inspect();
    },
    hint() {
      S.hints++; PAI.sfx.unlock(); S.msg = say(S.hints === 1 ? 'An 8 closes its loops with curves. A 5 ends in flat strokes with empty paper beneath. Which filter from level 3 likes <b>ink above, paper below</b>?' : 'Filter 1 is set to “ink above, paper below”. Now look at the plot.'); if (S.hints === 2) { const m = S.msg; K.load([shell.lv.solution[0], S.kers[1]]); S.msg = m; } mode.inspect();
    },
    keys(k) { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[k]; if (d) { S.looked = true; mode.pick(S.sel + d); mode.status(); } return !!d; },
    solve() { K.load(shell.lv.solution); mode.submit(); },
  };

  /* ------------------------------------------------------------ the shell and the events */

  shell = PAI.shell({
    key: 'window', title: 'Slide the Window', levels: window.WI_LEVELS, brief: { pages: window.WI_BRIEF.pages, doneLabel: 'Start sliding' },
    onLoad(lv) {
      run++; stopPlay(); Object.assign(S, { hints: 0, hist: [], msg: '', wait: false, touched: false, looked: false, used: 0, kers: [] }); D.tools.textContent = ''; D.tools.hidden = false; D.kerns.textContent = ''; K.boxes = []; D.submit.classList.remove('is-ready'); D.undo.disabled = true;
      D.legend.innerHTML = ''; mode = MODES[lv.mode]; mode.load(lv); const arrows = ['edges', 'copy', 'pool', 'digits'].includes(lv.mode);
      if (arrows) { D.view.setAttribute('tabindex', '0'); D.view.setAttribute('role', 'application'); } else { D.view.removeAttribute('tabindex'); D.view.setAttribute('role', 'img'); }
      D.view.setAttribute('aria-label', { sum: 'A 6 by 6 picture, a filter, and the 4 by 4 output you fill in', edges: 'Picture of a door and the output of your filter. Arrow keys move the window.', copy: 'A photo, the target output and your output. Arrow keys move the window.', size: 'The picture with its padding, the window, and the output it makes', pool: 'A shaken road sign, two stroke maps and their pooled versions. Arrow keys shake the sign.', stack: 'A stack of layers and the part of the picture that one number at the top depends on', digits: 'A handwritten digit and a plot of all practice digits. Arrow keys step through the digits.' }[lv.mode]);
      mode.draw(); mode.status(); mode.inspect();
    },
    keys: { h: () => D.hint.click(), u: () => !D.undo.hidden && D.undo.click(), p: () => !D.play.hidden && D.play.click(), Enter: () => !D.submit.hidden && mode.submit && D.submit.click() },
  });

  D.hint.addEventListener('click', () => { if (!shell.done) { mode.hint(); look(); } });
  D.undo.addEventListener('click', () => (mode.undo ? mode.undo() : K.undo()));
  D.submit.addEventListener('click', () => { if (!shell.done && mode.submit) { mode.submit(); look(); } });
  D.play.addEventListener('click', () => { if (S.playing) { stopPlay(); mode.draw(); return; } S.msg = ''; slide(cellsOf(mode.out()), () => mode.inspect()); });

  const at = e => { const b = D.view.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  let drag = null;
  D.view.addEventListener('pointerdown', e => {
    const hit = e.target.dataset && e.target.dataset.hit, row = e.target.dataset && e.target.dataset.row, p = at(e);
    if (row != null) { mode.remove(+row); return; }
    if (hit === 'sign') { drag = { x: p.x, y: p.y, off: S.off.slice() }; D.view.setPointerCapture(e.pointerId); }
    else if (hit === 'plot') { let best = 0, bd = Infinity; S.model.F.forEach((f, i) => { const d = Math.hypot(G.plot.X(f[0]) - p.x, G.plot.Y(f[1]) - p.y); if (d < bd) { bd = d; best = i; } }); S.looked = true; PAI.sfx.tick(); mode.pick(best); mode.status(); }
    else if (hit) mode.hover ? mode.hover(p, hit) : over(p, hit);
  });
  function over(p, hit) { if (hit === 'digit') { S.pos = [clamp(Math.floor((p.y - G.in.y) / G.in.cs) - 1, 0, 5), clamp(Math.floor((p.x - G.in.x) / G.in.cs) - 1, 0, 5)]; mode.draw(); mode.inspect(); } else if (hit === 'in' || hit === 'out' || hit === 'target') convHover(p, hit); }
  D.view.addEventListener('pointermove', e => {
    const p = at(e); if (drag) { const c = G.in.cs, ny = drag.off[0] + Math.round((p.y - drag.y) / c), nx = drag.off[1] + Math.round((p.x - drag.x) / c); mode.move(ny - S.off[0], nx - S.off[1]); return; }
    const hit = e.target.dataset && e.target.dataset.hit; if (hit && hit !== 'plot' && hit !== 'sign' && !shell.done) over(p, hit);
  });
  ['pointerup', 'pointercancel'].forEach(n => D.view.addEventListener(n, () => { drag = null; }));
  D.view.addEventListener('keydown', e => {
    if (shell.busy() || e.ctrlKey || e.metaKey || e.altKey || !e.key.startsWith('Arrow')) return; e.preventDefault(); e.stopPropagation();
    if (mode.keys) { mode.keys(e.key); return; } const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; moveTo(S.pos[0] + d[0], S.pos[1] + d[1]);
  });
  new ResizeObserver(() => { if (mode && !S.playing) mode.draw(); }).observe(D.board);

  window.PAI_GAME = { shell, S, solve: () => mode.solve() };
  shell.start();
})();
