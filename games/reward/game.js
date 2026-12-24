/* Learn by Doing: the game. The maths is in engine.js, the levels and their judge in levels.js. */
(function () {
  'use strict';
  const { $, $$, el, esc, sleep, clamp } = PAI, R = window.RW, { LEVELS, envOf } = window.RW_LEVELS;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, parent, text) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.append(n); if (text != null) n.textContent = text; return n; };

  const D = { plot: $('#plot'), inspect: $('#inspect'), levers: $('#levers'), answer: $('#answer'), ansIn: $('#ansIn'), dpad: $('#dpad'), hint: $('#btnHint'), replay: $('#btnReplay'), replayLbl: $('#replayLbl'), submit: $('#btnSubmit'), submitLbl: $('#submitLbl'), legend: $('#legend'), say: $('#say') };
  const NAMES = ['up', 'right', 'down', 'left', 'pick up', 'put down'], GLYPH = ['↑', '→', '↓', '←', 'pick up', 'put down'];
  const C = { up: '#6cc24a', down: '#ef60a3', live: '#00a6d6', hot: '#ec6842', warn: '#ffb81c', chalk: '#eef3f7', dim: '#9aa9bb' };
  const S = { run: 0, v: {}, tries: 0, hints: 0, busy: false, log: [] };
  const L = {};            // svg layers
  let shell;

  const num = (x, dp) => { const s = PAI.fmt.n(x, dp == null ? 2 : dp).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); return s.replace('-', '−'); };
  const paren = x => (x < 0 ? `(${num(x)})` : num(x));
  const say = t => { D.say.textContent = t; };
  const lv = () => shell.lv;

  /* ------------------------------------------------------------ running things without freezing the page
     The work is cut into slices of at most about 12 ms, one per frame. What is computed never depends on the timing. */
  function chunks(total, frames, one, paint) {
    const id = S.run, per = Math.max(1, Math.ceil(total / (PAI.reduced ? 5 : frames))); let k = 0;
    return new Promise(done => {
      (function slice() {
        if (id !== S.run) return done(false);
        const t0 = performance.now(); let n = 0;
        while (k < total && n < per) { one(k); k++; n++; if (performance.now() - t0 > 12) break; }
        paint(k); if (k < total) requestAnimationFrame(slice); else done(true);
      })();
    });
  }
  /* wait, and say whether this level is still the one on screen */
  const wait = async ms => { const id = S.run; await sleep(PAI.reduced ? Math.min(ms, 20) : ms); return id === S.run; };

  /* ------------------------------------------------------------ the world */

  const G = {};            // geometry of the grid on screen: cs (cell size), x, y, w, h
  const cx = s => G.x + (s % G.w + 0.5) * G.cs, cy = s => G.y + (Math.floor(s / G.w) + 0.5) * G.cs;

  function layers() { D.plot.textContent = ''; ['cells', 'old', 'trail', 'arrows', 'things', 'bot', 'cursor', 'fx', 'chart'].forEach(k => (L[k] = sv('g', { class: 'L-' + k }, D.plot))); }

  const ICON = {
    power: (g, x, y, k) => sv('path', { d: `M${x + 4 * k} ${y - 20 * k} L${x - 11 * k} ${y + 3 * k} H${x - 1 * k} L${x - 4 * k} ${y + 20 * k} L${x + 11 * k} ${y - 4 * k} H${x + 1 * k} Z`, fill: C.warn, stroke: '#081a31', 'stroke-width': 1.5 }, g),
    box: (g, x, y, k, t) => { sv('rect', { x: x - 21 * k, y: y - 19 * k, width: 42 * k, height: 38 * k, rx: 4, fill: '#b9792f', stroke: '#ffe0a8', 'stroke-width': 1.6 }, g); sv('text', { class: 'tile-t', x, y: y + 1, fill: '#fff', style: 'paint-order:stroke;stroke:#5a3510;stroke-width:4px' }, g, String(t.r)); },
    flag: (g, x, y, k) => { sv('path', { d: `M${x - 10 * k} ${y + 20 * k} V${y - 20 * k}`, stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round' }, g); sv('path', { d: `M${x - 10 * k} ${y - 19 * k} L${x + 17 * k} ${y - 10 * k} L${x - 10 * k} ${y - 1 * k} Z`, fill: C.up }, g); },
    water: (g, x, y, k) => [-10, 2, 14].forEach(d => sv('path', { d: `M${x - 24 * k} ${y + d * k} q${6 * k} ${-7 * k} ${12 * k} 0 t${12 * k} 0 t${12 * k} 0 t${12 * k} 0`, fill: 'none', stroke: '#7fd3ee', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, g)),
    drop: (g, x, y, k) => sv('path', { d: `M${x} ${y - 14 * k} V${y + 12 * k} M${x - 9 * k} ${y + 3 * k} L${x} ${y + 13 * k} L${x + 9 * k} ${y + 3 * k}`, fill: 'none', stroke: C.down, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g),
  };

  /* o: { cells: chars, w, h, tiles, room (px for the grid), numbers } */
  function buildGrid(o) {
    const cs = Math.min(612 / o.w, o.room / o.h, 118); Object.assign(G, { cs, w: o.w, h: o.h, x: (640 - cs * o.w) / 2, y: 14 + Math.max(0, (o.room - cs * o.h) / 2), tris: [], nums: [], arrows: [], numbers: o.numbers });
    for (let s = 0; s < o.w * o.h; s++) {
      const x = G.x + s % o.w * cs, y = G.y + Math.floor(s / o.w) * cs, wall = o.cells[s] === '#', t = o.tiles[o.cells[s]], g = sv('g', { class: 'cell' + (wall ? ' cell--wall' : ''), 'data-s': s }, L.cells);
      const f = sv('rect', { class: 'cell__f', x, y, width: cs, height: cs }, g); G.tris[s] = null; G.arrows[s] = null;
      if (wall) { for (let k = 1; k < 4; k++) sv('path', { d: `M${x + cs * k / 4} ${y} L${x} ${y + cs * k / 4} M${x + cs} ${y + cs * k / 4} L${x + cs * k / 4} ${y + cs}` }, g); continue; }
      if (t) { if (t.icon === 'water') f.style.fill = '#0b4a6e'; if (t.icon === 'drop') f.style.fill = '#050e1d'; const ig = sv('g', null, L.things); ICON[t.icon](ig, x + cs / 2, y + cs / 2, Math.min(1.15, cs / 66), t); continue; }
      const p = 3, a = x + p, b = y + p, e = x + cs - p, d = y + cs - p, mx = x + cs / 2, my = y + cs / 2;
      G.tris[s] = [`${a},${b} ${e},${b} ${mx},${my}`, `${e},${b} ${e},${d} ${mx},${my}`, `${e},${d} ${a},${d} ${mx},${my}`, `${a},${d} ${a},${b} ${mx},${my}`].map(q => sv('polygon', { class: 'tri', points: q, fill: 'transparent' }, g));
      G.nums[s] = [[mx, y + cs * 0.17], [x + cs * 0.82, my], [mx, y + cs * 0.84], [x + cs * 0.18, my]].map(([u, v]) => sv('text', { class: 'tri-t', x: u, y: v }, g));
      G.arrows[s] = sv('g', null, L.arrows);
      if (o.start === s) sv('text', { class: 'start-t', x: x + 5, y: y + cs - 6 }, L.things, 'START');
    }
    L.robot = sv('g', { class: 'bot' }, L.bot); const k = Math.min(1.35, cs / 62), b = sv('g', { transform: `scale(${k})` }, L.robot);
    sv('path', { d: 'M0 -14 V-20', stroke: C.chalk, 'stroke-width': 2.4 }, b); sv('circle', { class: 'bot__l', cx: 0, cy: -21, r: 3.4 }, b);
    sv('rect', { class: 'bot__b', x: -15, y: -14, width: 30, height: 26, rx: 7 }, b); sv('circle', { class: 'bot__e', cx: -6, cy: -2, r: 3.4 }, b); sv('circle', { class: 'bot__e', cx: 6, cy: -2, r: 3.4 }, b); sv('path', { d: 'M-9 15 H-3 M3 15 H9', stroke: C.chalk, 'stroke-width': 4, 'stroke-linecap': 'round' }, b);
  }

  /* colour every cell by its values. q is read at base + cell, so the cleaning robot can show the page of the table it is on */
  function paintQ(q, na, base, top) {
    na = na || 4; base = base || 0;
    let m = 1e-9; G.tris.forEach((t, s) => { if (t) for (let a = 0; a < 4; a++) m = Math.max(m, Math.abs(q[(base + s) * na + a])); }); if (top) m = top;
    G.tris.forEach((t, s) => {
      if (!t) return; const at = base + s, flat = R.isFlat(q, at, na), g = R.best(q, at, na);
      t.forEach((n, a) => {
        const v = q[at * na + a], k = Math.min(1, Math.abs(v) / m); n.setAttribute('fill', k < 0.004 ? 'transparent' : v > 0 ? `rgba(108,194,74,${(0.1 + 0.75 * k).toFixed(2)})` : `rgba(239,96,163,${(0.06 + 0.74 * k).toFixed(2)})`);
        G.nums[s][a].textContent = G.numbers ? (Math.abs(v) > 0.004 ? num(v) : '') : v < 0 && k > 0.45 && G.cs > 56 ? '−' : '';
      });
      const key = flat ? '' : String(g), host = G.arrows[s]; if (host.dataset.k === key) return; host.dataset.k = key; host.textContent = '';
      if (flat) return;
      if (g > 3) { sv('text', { class: 'arrow-t', x: cx(s), y: cy(s) + G.cs * 0.37 }, host, GLYPH[g]); return; }
      const l = G.cs * 0.15, r = [[0, -1], [1, 0], [0, 1], [-1, 0]][g], x = cx(s), y = cy(s), w = l * 0.75;
      const d = `M${x - r[0] * l} ${y - r[1] * l} L${x + r[0] * l} ${y + r[1] * l} M${x + r[0] * l - r[0] * w - r[1] * w} ${y + r[1] * l - r[1] * w - r[0] * w} L${x + r[0] * l} ${y + r[1] * l} L${x + r[0] * l - r[0] * w + r[1] * w} ${y + r[1] * l - r[1] * w + r[0] * w}`;
      sv('path', { class: 'arrow', d, stroke: '#081a31', style: `stroke:#081a31;stroke-width:${G.cs * 0.1}` }, host); sv('path', { class: 'arrow', d, style: `stroke-width:${G.cs * 0.05}` }, host);
    });
  }
  function place(s, how) { S.at = s; L.robot.setAttribute('class', 'bot' + (how === 'jump' || PAI.reduced ? '' : ' bot--move')); L.robot.style.transform = `translate(${cx(s)}px,${cy(s)}px)`; }
  const mood = k => L.robot.classList.add('is-' + k);
  const line = (path, cls, host) => { host.textContent = ''; if (path && path.length > 1) sv('polyline', { class: 'trail ' + (cls || ''), points: path.map(s => `${cx(s).toFixed(1)},${cy(s).toFixed(1)}`).join(' ') }, host); };
  function float(x, y, text, color) { if (PAI.reduced) return; const t = sv('text', { class: 'float', x, y, fill: color }, L.fx, text); setTimeout(() => t.remove(), 900); }

  /* the robot walks a path it has learnt, cell by cell; each(i) may draw more. Resolves false if the level changed */
  async function stroll(path, ms, each) {
    const id = S.run; L.trail.textContent = ''; place(path[0], 'jump');
    if (PAI.reduced) { path.forEach((s, i) => { if (each) each(i, true); }); place(path[path.length - 1], 'jump'); line(path, '', L.trail); return id === S.run; }
    for (let i = 1; i < path.length; i++) { await sleep(ms); if (id !== S.run) return false; place(path[i]); line(path.slice(0, i + 1), '', L.trail); if (each) each(i, false); if (i % 2) PAI.sfx.tick(); }
    return wait(260);
  }

  /* ------------------------------------------------------------ the chart below the world
     o: { title, xl, x: [lo, hi], y: [lo, hi], fy, series: [{ pts, color, width, dash, a }], hline: { y, text, color } } */
  function chart(o) {
    const g = L.chart, top = S.chartY; g.textContent = '';
    const X0 = 58, X1 = 622, Y0 = top + 28, Y1 = 588, X = v => X0 + (v - o.x[0]) / ((o.x[1] - o.x[0]) || 1) * (X1 - X0), Y = v => Y1 - (clamp(v, o.y[0], o.y[1]) - o.y[0]) / ((o.y[1] - o.y[0]) || 1) * (Y1 - Y0), fy = o.fy || (v => num(v, 0));
    sv('text', { class: 'ch-t', x: X0, y: top + 16 }, g, o.title); sv('rect', { class: 'ch-box', x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, rx: 3 }, g);
    [o.y[0], (o.y[0] + o.y[1]) / 2, o.y[1]].forEach((v, i) => { if (i === 1) sv('line', { class: 'ch-g', x1: X0, x2: X1, y1: Y(v), y2: Y(v) }, g); sv('text', { class: 'ch-a', x: X0 - 7, y: Y(v) + (i === 0 ? 0 : i === 2 ? 9 : 4), 'text-anchor': 'end' }, g, fy(v)); });
    [o.x[0], o.x[1]].forEach((v, i) => sv('text', { class: 'ch-a', x: X(v), y: Y1 + 17, 'text-anchor': i ? 'end' : 'start' }, g, v.toLocaleString('en-GB'))); sv('text', { class: 'ch-a', x: (X0 + X1) / 2, y: Y1 + 17, 'text-anchor': 'middle' }, g, o.xl);
    (o.series || []).forEach(s => { if (s.pts.length < 2) return; const st = Math.max(1, Math.floor(s.pts.length / 400)); const pts = s.pts.filter((_, i) => i % st === 0 || i === s.pts.length - 1); sv('polyline', { points: pts.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' '), fill: 'none', stroke: s.color, 'stroke-width': s.width || 2.4, 'stroke-opacity': s.a == null ? 1 : s.a, 'stroke-dasharray': s.dash || 'none', 'stroke-linejoin': 'round' }, g); });
    if (o.hline) { const y = Y(o.hline.y), lf = o.hline.left; sv('line', { x1: X0, x2: X1, y1: y, y2: y, stroke: o.hline.color, 'stroke-width': 1.8, 'stroke-dasharray': '6 5' }, g); sv('text', { class: 'ch-n', x: lf ? X0 + 8 : X1 - 6, y: y + (y - Y0 < 20 ? 16 : -6), 'text-anchor': lf ? 'start' : 'end', fill: o.hline.color }, g, o.hline.text); }
    (o.notes || []).forEach((n, i) => sv('text', { class: 'ch-n', x: X0 + 8, y: Y0 + 18 + i * 17, fill: n[1] }, g, n[0]));
  }
  /* running mean, for the noisy per-trip numbers */
  const smooth = (a, k) => { const out = []; let t = 0; a.forEach((v, i) => { t += v; if (i >= k) t -= a[i - k]; if (i > k * 0.4) out.push([i + 1, t / Math.min(i + 1, k)]); }); return out; };

  /* ------------------------------------------------------------ the side panel */

  const formula = (u, a, g) => `<p><span class="k">target</span> = <span class="r">${num(u.r)}</span> + ${num(g)} · <span class="n">${paren(u.next)}</span> = <b>${num(u.r + g * u.next, 3)}</b></p><p><span class="k">new Q</span> = <span class="o">${num(u.old)}</span> + ${num(a)} · (${num(u.r + g * u.next, 3)} − <span class="o">${paren(u.old)}</span>) = <b>${num(u.now, 3)}</b></p>`;

  function cellInfo(s) {
    const q = S.q, na = S.na || 4, at = (S.base || 0) + s, t = S.env && S.env.tiles && S.env.tiles[S.env.cells[s]];
    if (t) return `<p><b>${{ power: 'The charger', box: 'A parcel', flag: 'The destination', water: 'Open water', drop: 'The drop' }[t.icon]}.</b> Entering it is worth <b>${num(t.r)}</b> and ends the trip.</p>`;
    if (!q) return '<p class="empty">Nothing learnt yet: every value is 0.</p>';
    let m = 1e-9; for (let a = 0; a < na; a++) m = Math.max(m, Math.abs(q[at * na + a]));
    const flat = R.isFlat(q, at, na), g = R.best(q, at, na);
    return `<p><b>This cell’s Q-values.</b> ${flat ? 'All the same, so the robot has no preference here.' : `The best is <b>${NAMES[g]}</b>, so that is the arrow.`}</p><ul class="vals">` +
      Array.from({ length: na }, (_, a) => { const v = q[at * na + a]; return `<li class="${!flat && a === g ? 'is-top' : ''}"><span>${a < 4 ? GLYPH[a] + ' ' : ''}${NAMES[a]}</span><span class="t"><i class="${v < 0 ? 'neg' : ''}" style="width:${(Math.abs(v) / m * 100).toFixed(0)}%"></i></span><b>${num(v)}</b></li>`; }).join('') + '</ul>';
  }
  const logTable = () => (S.log.length ? `<table class="log"><caption class="sr-only">Your tries</caption>${S.log.map((r, i) => `<tr><th scope="row">Try ${i + 1}</th><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>` : '');
  function message(html) { S.msg = html; paintInspect(); }
  /* on a small screen the news lands below the fold, so bring it up */
  function reveal() { const box = $('.side__scroll'), a = box.getBoundingClientRect(), b = D.inspect.getBoundingClientRect(); if (b.top > a.bottom - 120) box.scrollTop += b.top - a.top - 6; }
  function paintInspect() { D.inspect.innerHTML = S.cursor != null && ['hand', 'grid', 'clean'].includes(lv().kind) && !S.pending && !S.busy ? cellInfo(S.cursor) : S.msg || ''; }
  function setCursor(s) { S.cursor = s; L.cursor.textContent = ''; if (s != null) sv('rect', { class: 'cursor', x: cx(s) - G.cs / 2 + 1.5, y: cy(s) - G.cs / 2 + 1.5, width: G.cs - 3, height: G.cs - 3, rx: 3 }, L.cursor); paintInspect(); }

  /* ------------------------------------------------------------ levers */

  function buildLevers() {
    const l = lv(); D.levers.innerHTML = ''; S.v = Object.assign({}, l.start); const steps = (l.levers || []).filter(x => x.stepper);
    (l.levers || []).filter(x => !x.stepper).forEach(x => {
      if (x.seg) {
        const g = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': x.aria, 'data-lever': x.id }, x.seg.map(([v, t]) => el('button', { type: 'button', role: 'radio', 'data-v': v, text: t, onclick: () => setLever(x.id, v) }))); D.levers.append(g);
        g.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); const n = x.seg.length, i = (x.seg.findIndex(q => q[0] === S.v[x.id]) + k + n) % n; setLever(x.id, x.seg[i][0]); $$('button', g)[i].focus(); });
      } else {
        const inp = el('input', { type: 'range', 'aria-label': x.aria, min: x.list ? 0 : x.min, max: x.list ? x.list.length - 1 : x.max, step: x.list ? 1 : x.step }), out = el('output', { class: 'num lever__val' });
        inp.addEventListener('input', () => setLever(x.id, x.list ? x.list[+inp.value] : +(+inp.value).toFixed(2), true));
        D.levers.append(el('div', { class: 'lever', 'data-lever': x.id }, [el('span', { class: 'lever__name', html: `${x.name} <small>${x.small}</small>` }), el('div', { class: 'lever__ctl' }, [inp, out])]));
      }
    });
    if (steps.length) D.levers.append(el('div', { class: 'steppers' }, steps.map(x => el('div', { class: 'stepper', role: 'group', 'aria-label': x.aria, 'data-lever': x.id }, [el('span', { class: 'stepper__n', text: x.name }), el('span', { class: 'stepper__c' }, [el('button', { type: 'button', 'aria-label': 'Less for ' + x.name.toLowerCase(), text: '−', onclick: () => setLever(x.id, S.v[x.id] - 1) }), el('output', { 'aria-live': 'polite' }), el('button', { type: 'button', 'aria-label': 'More for ' + x.name.toLowerCase(), text: '+', onclick: () => setLever(x.id, S.v[x.id] + 1) })])]))));
    paintLevers();
  }
  function setLever(id, v, quiet) {
    if (S.busy || shell.done) return; const x = lv().levers.find(k => k.id === id); if (x.stepper) v = clamp(v, x.min, x.max);
    if (S.v[id] === v) return; S.v[id] = v; if (!quiet) PAI.sfx.tick(); S.touched = true; paintLevers(); if (KIND[lv().kind].tune) KIND[lv().kind].tune();
  }
  function paintLevers() {
    (lv().levers || []).forEach(x => {
      const n = D.levers.querySelector(`[data-lever="${x.id}"]`), v = S.v[x.id];
      if (x.seg) $$('button', n).forEach(b => { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
      else if (x.stepper) { $('output', n).textContent = v > 0 ? '+' + v : num(v); const b = $$('button', n); b[0].disabled = v <= x.min; b[1].disabled = v >= x.max; }
      else { const i = $('input', n); i.value = x.list ? x.list.indexOf(v) : v; i.setAttribute('aria-valuetext', x.fmt(v)); $('output', n).textContent = x.fmt(v); }
    });
  }
  const leverText = v => ({ bandit: () => `ε ${Math.round(v.eps * 100)}%`, clean: () => ['pick', 'dump', 'step', 'park'].map(k => (v[k] > 0 ? '+' : '') + num(v[k])).join(' '), ttt: () => `${v.partner === 'self' ? 'itself' : 'beginner'}, ${v.games.toLocaleString('en-GB')}, ε ${Math.round(v.eps * 100)}%` }[lv().kind] || (() => (v.gamma != null ? `γ ${v.gamma.toFixed(2)}` : v.alpha != null ? `α ${v.alpha}` : `${v.rule === 'q' ? 'Q-learning' : 'SARSA'}, ε ${Math.round(v.eps * 100)}%`)))();

  function busy(on, label) {
    S.busy = on; D.levers.classList.toggle('is-busy', on); $$('button, input', D.levers).forEach(b => { b.disabled = on; }); if (!on) paintLevers();
    D.submit.disabled = on || shell.done; D.hint.disabled = on || shell.done; D.replay.disabled = on || !S.canReplay; D.submit.setAttribute('aria-busy', String(on));
    const left = (lv().tries || 0) - S.tries; D.submitLbl.textContent = on ? label || 'Training…' : `Train (${left} ${left === 1 ? 'try' : 'tries'} left)`;
  }

  /* ------------------------------------------------------------ the shared shape of a try */

  async function submit() {
    const l = lv(); if (S.busy || shell.done || !l.tries) return;
    if (shell.busy()) return;
    S.tries++; setCursor(null); S.play = null; busy(true); PAI.sfx.whoosh(true);
    const id = S.run, r = await KIND[l.kind].go(l, Object.assign({}, S.v));
    if (!r || id !== S.run) return;
    S.log.push([leverText(S.v), r.score]); S.canReplay = true; S.last = r; busy(false); todo();
    message(r.html + logTable()); reveal(); say(r.say || r.score);
    if (r.ok) {
      const stars = S.tries <= l.par && !S.hints ? 3 : S.tries <= l.par + 1 && S.hints < 2 ? 2 : 1;
      finish({ success: true, stars, sub: r.score, nums: r.nums, learn: r.learn, extra: S.log.length > 1 ? logTable() : '' });
    } else if (S.tries >= l.tries) { finish({ success: false, lost: `${l.goalHtml} That was the last of ${l.tries} tries.`, nums: r.nums, learn: r.why, extra: logTable() }); }
    else { PAI.sfx.bad(); shell.banner(r.score, r.short, 'hot'); }
  }
  function finish(r) { shell.finish(Object.assign({ burstAt: D.plot }, r)); D.submit.disabled = D.hint.disabled = true; D.replay.disabled = !S.canReplay; todo(); }

  function hint() {
    const l = lv(); if (S.busy || shell.done) return;
    if (l.kind === 'hand') { if (!S.pending) { PAI.ui.toast(S.asked ? 'Go back the way you came: the news is waiting next to the charger.' : 'Drive around the wall in the middle. The charger is on the right.'); return; } if (S.help < 2) S.hints++; S.help = 2; askPanel(); PAI.sfx.unlock(); return; }
    const t = l.hints[Math.min(S.hints, l.hints.length - 1)]; S.hints++; PAI.sfx.unlock(); setCursor(null); message(`<p class="note"><b>Hint ${Math.min(S.hints, l.hints.length)} of ${l.hints.length}.</b></p><p>${t}</p>` + logTable()); reveal(); say(t);
  }

  const todo = () => { const k = KIND[lv().kind]; shell.todo(k.todo(lv())); k.stats(lv()); };

  /* ------------------------------------------------------------ level 1: by hand */

  function askPanel() {
    const p = S.pending, l = lv(), first = S.asked === 0;
    message(`<p><b>${first ? 'Reward! Now teach the table.' : 'No reward here, but the next cell is worth something.'}</b> ${first ? 'The move that just worked was expected to bring 0.' : 'That is how the news travels back, one cell at a time.'}</p>
      <div class="formula"><p class="big">new Q = Q + α · (target − Q)</p><p class="big">target = r + γ · best next</p>
      <dl class="amounts"><div><dt>Q, what it expected</dt><dd class="o">${num(p.old)}</dd></div><div><dt>r, the reward now</dt><dd class="r">${num(p.r)}</dd></div><div><dt>best Q in the next cell</dt><dd class="n">${num(p.next)}</dd></div><div><dt>α, how far to move</dt><dd>${num(l.set.alpha)}</dd></div><div><dt>γ, the discount</dt><dd>${num(l.set.gamma)}</dd></div></dl>
      ${S.help ? `<p>target = ${num(p.r)} + ${num(l.set.gamma)} · ${num(p.next)}${S.help > 1 ? ` = <b>${num(p.r + l.set.gamma * p.next)}</b>` : ''}</p><p>new Q = ${num(p.old)} + ${num(l.set.alpha)} · (${S.help > 1 ? num(p.r + l.set.gamma * p.next) : 'target'} − ${num(p.old)})</p>` : ''}</div>
      ${first ? '<p class="gloss">The trip ends at the charger, so nothing comes after it: the next value counts as 0.</p>' : ''}`);
  }
  function paintHand() { D.dpad.hidden = !!S.pending || S.auto; D.answer.hidden = !S.pending; D.submit.hidden = true; $$('button', D.dpad).forEach(b => { b.disabled = S.busy; }); }

  async function drive(a) {
    const l = lv(); if (l.kind !== 'hand' || S.busy || S.pending || shell.done || S.auto) return;
    setCursor(null); const s = S.at, t = S.env.step(s, a, () => 1), i = s * 4 + a, old = S.q[i], next = t.end ? 0 : R.maxQ(S.q, t.s2, 4), now = R.update(old, l.set.alpha, R.target(t.r, l.set.gamma, next));
    const u = { s, a, r: t.r, next, old, now, s2: t.s2, end: t.end }; S.steps++; S.walked.push(t.s2);
    if (t.s2 === s) { PAI.sfx.soft(); if (!PAI.reduced) { L.robot.classList.remove('bot--move'); } } else { PAI.sfx.tick(); place(t.s2); line(S.walked, '', L.trail); }
    if (t.end) { PAI.sfx.hole(); float(cx(t.s2), cy(t.s2) - 24, '+' + num(t.r), C.up); }
    if (Math.abs(now - old) > 1e-9 && S.asked < 2 && (S.asked === 0 || next > 0)) {
      S.pending = u; S.help = 0; askPanel(); paintHand(); reveal(); D.ansIn.value = ''; D.ansIn.focus({ preventScroll: true }); say('A value has to change. Work out the new one.'); todo(); return;
    }
    S.q[i] = now; paintQ(S.q, 4, 0, 10);
    message(Math.abs(now - old) < 1e-9 ? `<p>You moved <b>${NAMES[a]}</b>${t.s2 === s ? ' and hit a wall' : ''}. No reward, and the next cell promises nothing, so the value stays at ${num(old)}.</p><div class="formula">${formula(u, l.set.alpha, l.set.gamma)}</div>` : `<p>You moved <b>${NAMES[a]}</b>, and its value changed by itself this time.</p><div class="formula">${formula(u, l.set.alpha, l.set.gamma)}</div>`);
    await settle(u);
  }
  async function settle(u) { if (!u.end) { todo(); return true; } S.trips.push(S.steps); S.steps = 0; S.busy = true; paintHand(); handChart(); todo(); if (!(await wait(650))) return false; S.busy = false; L.trail.textContent = ''; S.walked = [S.env.start]; place(S.env.start, 'jump'); paintHand(); return true; }

  async function answer(raw) {
    const p = S.pending; if (!p) return; const e = PAI.expr.evaluate(raw);
    if (!e.ok) { PAI.ui.toast(e.error === 'empty' ? 'Type a number, or the sum itself.' : 'That does not read as a sum yet.'); return; }
    if (Math.abs(e.value - p.now) > 0.006) {
      S.wrong++; S.help = Math.min(2, (S.help || 0) + 1); PAI.sfx.bad(); D.answer.classList.remove('is-shaking'); void D.answer.offsetWidth; D.answer.classList.add('is-shaking'); askPanel();
      const why = Math.abs(e.value - (p.r + lv().set.gamma * p.next)) < 0.006 ? 'That is the target. The robot only moves part of the way there.' : 'Not quite. The amounts are filled in for you now.'; PAI.ui.toast(why, 'bad'); say(why); D.ansIn.select(); return;
    }
    S.q[p.s * 4 + p.a] = p.now; S.pending = null; S.asked++; PAI.sfx.ok(); paintQ(S.q, 4, 0, 10); float(cx(p.s), cy(p.s) - 20, num(p.now), C.up);
    message(`<p><span class="is-ok">Right.</span> ${S.asked === 1 ? `The move <b>${NAMES[p.a]}</b> is now worth ${num(p.now)}. The robot knows one thing. Drive to the charger again and watch the cell before it.` : 'The reward has started to travel back. That is all there is to it: the robot can now repeat this without you.'}</p><div class="formula">${formula(p, lv().set.alpha, lv().set.gamma)}</div>`);
    paintHand(); D.plot.focus({ preventScroll: true });
    if (!(await settle(p))) return; if (S.asked === 2) autopilot();
  }
  const handChart = () => { const n = Math.max(S.trips.length, S.auto ? lv().autopilot + S.trips0 : 5); chart({ title: 'Steps needed per trip', xl: 'trips', x: [1, n], y: [0, Math.max(20, ...S.trips)], series: [{ pts: S.trips.map((v, i) => [i + 1, v]), color: C.live }], hline: { y: 6, text: 'shortest: 6', color: C.up } }); };
  async function autopilot() {
    const l = lv(); S.auto = true; S.busy = true; S.trips0 = S.trips.length; paintHand(); todo(); shell.banner('Your turn, robot', `${l.autopilot} trips alone`, 'ok');
    if (!(await wait(900))) return; const learner = R.learner(S.env, Object.assign({}, l.set, { q: S.q }));
    const ok = await chunks(l.autopilot, l.autopilot, () => { S.trips.push(learner.episode().steps); }, () => { paintQ(S.q, 4, 0, 10); line(learner.path, 'trail--train', L.trail); place(learner.path[learner.path.length >> 1], 'jump'); handChart(); });
    if (!ok) return; const w = R.walk(S.env, S.q, null, 30); if (!(await stroll(w.path, 190))) return; mood('up'); S.busy = false;
    finish({ success: true, stars: S.wrong === 0 && !S.hints ? 3 : S.wrong + S.hints <= 2 ? 2 : 1, sub: `home in ${w.path.length - 1} steps`, nums: [{ label: 'Your first trip', value: S.trips[0] }, { label: 'The robot now', value: w.path.length - 1 }, { label: 'Wrong answers', value: S.wrong }], learn: '<b>Nobody told it the way.</b> You did two updates. The robot repeated the same line of arithmetic for 60 trips, and the reward spread back from the charger, cell by cell, until it reached the start.' });
  }

  /* ------------------------------------------------------------ level 2: the machines */

  const MX = [118, 320, 522];
  function drawMachines(n, q, on) {
    S.mn = n; S.mq = q; L.cells.textContent = ''; const l = lv(), tot = n.reduce((a, b) => a + b, 0);
    MX.forEach((x, i) => {
      const g = sv('g', { class: 'mach' + (S.mcur === i ? ' is-on' : '') + (on && on.a === i ? (on.r ? ' is-hit' : ' is-miss') : ''), 'data-m': i }, L.cells);
      sv('rect', { class: 'mach__b', x: x - 82, y: 20, width: 164, height: 200, rx: 12 }, g); sv('text', { class: 'mach__n', x, y: 62 }, g, l.names[i]);
      sv('rect', { x: x - 44, y: 78, width: 88, height: 66, rx: 6, fill: '#081a31', stroke: 'rgba(170,195,225,.3)' }, g);
      sv('path', { d: `M${x - 15} 108 h26 v14 a10 10 0 0 1 -10 10 h-6 a10 10 0 0 1 -10 -10 Z M${x + 11} 111 h5 a5 5 0 0 1 0 11 h-5`, fill: on && on.a === i ? (on.r ? C.up : 'none') : 'none', stroke: on && on.a === i && !on.r ? C.down : C.chalk, 'stroke-width': 2.4 }, g);
      if (on && on.a === i && on.r) sv('path', { d: `M${x - 8} 102 q-4 -5 0 -10 M${x + 2} 102 q-4 -5 0 -10`, stroke: C.up, 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }, g);
      sv('text', { class: 'mach__v', x, y: 172 }, g, n[i] ? Math.round(q[i] * 100) + '% good' : 'unknown'); sv('text', { class: 'mach__s', x, y: 196 }, g, `${Math.round(n[i])} ${Math.round(n[i]) === 1 ? 'cup' : 'cups'}`);
      sv('rect', { x: x - 82, y: 232, width: 164, height: 12, rx: 6, fill: 'rgba(170,195,225,.15)' }, g); sv('rect', { x: x - 82, y: 232, width: 164 * (tot ? n[i] / tot : 0), height: 12, rx: 6, fill: C.live }, g); sv('text', { class: 'mach__s', x, y: 264 }, g, `${tot ? Math.round(n[i] / tot * 100) : 0}% of visits`);
    });
  }
  const banditChart = () => { const l = lv(), top = 40; chart({ title: 'Good cups lost, average of 40 robots', xl: 'visits', x: [0, l.visits], y: [0, top], series: [...S.curves.map(c => ({ pts: c, color: C.dim, width: 1.6, a: 0.7 })), { pts: S.curve || [], color: C.warn, width: 3 }], hline: { y: l.maxRegret, text: `goal: ${l.maxRegret}`, color: C.up } }); };
  function taste(i) {
    if (S.busy || shell.done) return; if (S.tries) { PAI.ui.toast('Tasting is over: the robots are buying now. Change ε and send them again.'); return; } if (S.cups >= 10) { PAI.ui.toast('Ten cups are enough coffee for one person. Send the robots.'); return; }
    const r = S.taster() < lv().probs[i] ? 1 : 0; S.tn[i]++; S.tq[i] += (r - S.tq[i]) / S.tn[i]; S.cups++; S.mcur = i; PAI.sfx[r ? 'ok' : 'soft'](); drawMachines(S.tn, S.tq, { a: i, r });
    message(`<p>Machine <b>${lv().names[i]}</b> made a <span class="${r ? 'is-ok' : 'is-bad'}">${r ? 'good' : 'bad'}</span> cup. ${10 - S.cups} of your 10 left.</p><div class="formula"><p>new average = old + (cup − old) / n</p><p><span class="k">${lv().names[i]}:</span> <b>${num(S.tq[i])}</b> after ${S.tn[i]} ${S.tn[i] === 1 ? 'cup' : 'cups'}</p></div><p>${S.cups < 10 ? 'Would you trust that number yet?' : 'Ten cups, and you are probably still not sure. The robots face the same doubt.'}</p>`); todo();
  }

  /* ------------------------------------------------------------ level 6: helpers for the cleaning room */

  function drawSpills(mask) { S.spillG.textContent = ''; lv().room.spots.forEach((s, i) => { if (!(mask & (1 << i))) { sv('circle', { cx: cx(s), cy: cy(s), r: G.cs * 0.36, fill: 'none', stroke: C.up, 'stroke-width': 2, 'stroke-dasharray': '4 5' }, S.spillG); return; } const x = cx(s), y = cy(s), k = G.cs / 100; [[0, 4, 22], [-20, -8, 11], [18, -12, 9], [20, 16, 7], [-16, 20, 6]].forEach(([a, b, r]) => sv('circle', { cx: x + a * k, cy: y + b * k, r: r * k, fill: '#a86a2c', stroke: '#e0a860', 'stroke-width': 1.4 }, S.spillG)); }); }
  const cleanGood = s => [[s.left === 0, `floor clean (${s.clean} of 3 spills gone)`], [s.dumps === 0, s.dumps ? `nothing put down (it did so ${s.dumps} times)` : 'nothing put down'], [s.parked, 'parked at the dock']];
  async function showShift(sh, q) {
    const env = S.env, rw = S.paid; let pts = 0, dumps = 0, picks = 0;
    const each = (i, quiet) => {
      const s = sh.path[i], m = env.mask(s), ev = sh.evs[i]; S.base = m * env.cells; drawSpills(m); if (!quiet) paintQ(q, 6, S.base);
      if (i) { pts += rw.step + (ev === 'pick' ? rw.pick : ev === 'dump' ? rw.dump : ev === 'park' ? rw.park : 0); if (ev === 'pick') picks++; if (ev === 'dump') dumps++; if (ev && !quiet) { const g = rw[ev === 'park' ? 'park' : ev]; float(cx(env.pos(s)), cy(env.pos(s)) - 26, (g > 0 ? '+' : '') + num(g), g < 0 ? C.down : C.up); PAI.sfx[ev === 'dump' ? 'slap' : 'soft'](); } }
      S.shown = { pts, dumps, picks, clean: 3 - R.bits(m) }; KIND.clean.stats(lv());
    };
    return stroll(sh.path.map(s => env.pos(s)), sh.dumps > 2 ? 95 : 150, each);
  }

  /* ------------------------------------------------------------ level 7: the board */

  const BX = 130, BS = 126;
  function drawBoard(b, vals, win) {
    L.cells.textContent = ''; const free = S.play && S.play.turn === 'you';
    for (let i = 0; i < 9; i++) {
      const x = BX + i % 3 * BS, y = 14 + Math.floor(i / 3) * BS, mx = x + BS / 2, my = y + BS / 2;
      const r = sv('rect', { class: 'sq' + (!b[i] && free ? ' sq--free' : ''), x, y, width: BS, height: BS, 'data-c': i }, L.cells);
      if (b[i] === 1) sv('path', { class: 'mark mark--x', d: `M${mx - 32} ${my - 32} L${mx + 32} ${my + 32} M${mx + 32} ${my - 32} L${mx - 32} ${my + 32}` }, L.cells);
      else if (b[i] === 2) sv('circle', { class: 'mark mark--o', cx: mx, cy: my, r: 34 }, L.cells);
      else if (vals && vals[i] != null) { r.style.fill = `rgba(108,194,74,${(0.05 + 0.6 * clamp(vals[i], 0, 1)).toFixed(2)})`; sv('text', { class: 'sq-v', x: mx, y: my }, L.cells, vals[i].toFixed(2)); }
      if (S.bcur === i) sv('rect', { class: 'cursor', x: x + 3, y: y + 3, width: BS - 6, height: BS - 6, rx: 3 }, L.cells);
    }
    if (win) { const p = i => [BX + (i % 3 + 0.5) * BS, 14 + (Math.floor(i / 3) + 0.5) * BS], a = p(win[0]), z = p(win[2]); sv('line', { class: 'winline', x1: a[0], y1: a[1], x2: z[0], y2: z[1] }, L.cells); }
  }
  const tttChart = n => chart({ title: 'Games lost to a perfect player while learning', xl: 'practice games', x: [0, n], y: [0, 100], fy: v => v + '%', series: [{ pts: S.probe, color: C.warn, width: 3 }], hline: { y: lv().maxLoss, text: `goal: ${lv().maxLoss}% or less`, color: C.up } });
  function startPlay() {
    if (!S.agent || S.busy) return; S.playN = (S.playN || 0) + 1; const you = S.playN % 2 ? 1 : 2; S.play = { b: new Array(9).fill(0), you, turn: you === 1 ? 'you' : 'it', over: false }; S.bcur = document.activeElement === D.plot ? 4 : null;
    D.plot.classList.add('is-live'); message(`<p><b>You play ${you === 1 ? 'crosses and move first' : 'noughts, and it moves first'}.</b> Click a square, or use the arrow keys and Enter on the board.</p>`); drawBoard(S.play.b); if (S.play.turn === 'it') itMoves();
  }
  function endPlay() {
    const p = S.play, w1 = R.wins(p.b, p.you), w2 = R.wins(p.b, 3 - p.you); if (!w1 && !w2 && R.freeOf(p.b).length) return false;
    p.over = true; p.turn = ''; drawBoard(p.b, null, w1 || w2); PAI.sfx[w1 ? 'win' : w2 ? 'lose' : 'ok'](); const t = w1 ? 'You won: you found a position it has not learnt well.' : w2 ? 'It won: somewhere you left it an opening.' : 'A draw, which is the best either side can force.'; message(`<p><b>${t}</b></p><p>Press <b>Play again</b> to swap sides.</p>`); say(t); return true;
  }
  async function itMoves() {
    const p = S.play; if (!(await wait(420)) || S.play !== p) return; const me = 3 - p.you, vals = S.agent.values(p.b, me), a = S.agent.greedy(p.b, me); p.b[a] = me; PAI.sfx.flip(); p.turn = 'you'; drawBoard(p.b); if (endPlay()) return;
    const opts = vals.map((v, i) => [i, v]).filter(x => x[1] != null).sort((x, y) => y[1] - x[1]).slice(0, 4), where = i => ['top left', 'top', 'top right', 'left', 'centre', 'right', 'bottom left', 'bottom', 'bottom right'][i];
    message(`<p><b>Why ${where(a)}?</b> It looked up this position. 1 is a win, 0.5 a draw, 0 a loss or a move it never tried. A result further off counts a little less.</p><ul class="vals">${opts.map(([i, v]) => `<li class="${i === a ? 'is-top' : ''}"><span>${where(i)}</span><span class="t"><i style="width:${(v * 100).toFixed(0)}%"></i></span><b>${v.toFixed(2)}</b></li>`).join('')}</ul>`); say(`It played ${where(a)}. Your move.`);
  }
  function youMove(i) { const p = S.play; if (!p || p.turn !== 'you' || p.b[i]) return; p.b[i] = p.you; p.turn = 'it'; PAI.sfx.flip(); drawBoard(p.b); if (!endPlay()) itMoves(); }

  /* ------------------------------------------------------------ what each kind of level does */

  const KIND = {
    hand: {
      setup(l) {
        S.env = envOf(l); S.q = new Float64Array(S.env.n * 4); S.na = 4; Object.assign(S, { pending: null, asked: 0, wrong: 0, help: 0, steps: 0, trips: [], auto: false, walked: [S.env.start], trips0: 0 }); S.chartY = 430;
        buildGrid({ cells: S.env.cells, w: S.env.w, h: S.env.h, tiles: S.env.tiles, room: 390, numbers: true, start: S.env.start }); place(S.env.start, 'jump'); handChart(); paintHand();
        message('<p>Every cell keeps four numbers, one for each move. They are all 0, so the robot has no idea. <b>Drive it</b>: arrow keys, the buttons below, or tap the cell next to it.</p><div class="formula"><p class="big">new Q = Q + α · (target − Q)</p><p class="big">target = r + γ · best next</p></div>');
      },
      todo: () => [['Drive to the <b>charger</b>', S.asked > 0 || !!S.pending], ['Work out the <b>first update</b>', S.asked > 0], ['Drive back and work out the <b>second</b>', S.asked > 1], ['Let the robot <b>practise alone</b>', shell.done]],
      stats(l) { shell.stat('#stat1', { label: 'Trips', value: S.trips.length }); shell.stat('#stat2', { label: 'Updates by you', value: `${S.asked} / 2`, frac: S.asked / 2, state: S.asked === 2 ? 'ok' : '' }); void l; },
    },

    bandit: {
      setup(l) {
        S.chartY = 290; Object.assign(S, { cups: 0, tn: [0, 0, 0], tq: [0, 0, 0], taster: R.rngFor('taste'), curve: null, curves: [], regret: null, mcur: null }); drawMachines(S.tn, S.tq); banditChart(); D.plot.classList.add('is-live');
        message('<p><b>Try it yourself first.</b> You have 10 free cups: click a machine, or press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>. Which one would you trust with the other 190?</p>');
      },
      todo: l => [['Taste: buy a few cups <b>yourself</b>', S.cups >= 3 || S.tries > 0], ['Set <b>ε</b> and send 40 robots', S.tries > 0], [`Lose at most <b>${l.maxRegret} good cups</b>`, shell.done && S.last && S.last.ok]],
      stats(l) { const r = S.regret; shell.stat('#stat1', { label: 'Good cups lost', sub: 'average robot', value: r == null ? '–' : r.toFixed(1), frac: r == null ? 0 : r / 40, goal: l.maxRegret / 40, state: r == null || S.busy ? '' : r <= l.maxRegret ? 'ok' : 'bad' }); shell.stat('#stat2', { label: 'Exploring', sub: 'share of visits', value: Math.round(S.v.eps * 100) + '%' }); },
      tune() { KIND.bandit.stats(lv()); const e = S.v.eps; message(`<p>With <b>ε = ${Math.round(e * 100)}%</b> a robot spends about <b>${Math.round(e * 200)}</b> of its 200 visits on a random machine, and the other <b>${200 - Math.round(e * 200)}</b> on the one that looks best so far.</p>` + logTable()); },
      async go(l, v) {
        if (S.curve) S.curves.push(S.curve); const B = Array.from({ length: l.fleet }, (_, i) => R.bandit(l.probs, { eps: v.eps, seed: l.seed + i })); S.curve = [[0, 0]]; let on = null;
        const ok = await chunks(l.visits, 120, k => { let t = 0; B.forEach((b, i) => { const o = b.visit(); if (!i) on = o; t += b.regret; }); S.regret = t / l.fleet; S.curve.push([k + 1, S.regret]); }, () => { drawMachines(B[0].n, B[0].q, on); banditChart(); KIND.bandit.stats(l); });
        if (!ok) return null; const n = [0, 1, 2].map(i => B.reduce((t, b) => t + b.n[i], 0) / l.fleet), stuck = B.filter(b => b.n[1] < 40).length, pass = S.regret <= l.maxRegret, seen = [0, 1, 2].map(i => B.reduce((t, b) => t + b.q[i] * b.n[i], 0) / B.reduce((t, b) => t + b.n[i], 0)); drawMachines(n, seen);
        const why = v.eps < 0.08 ? `<b>${stuck} of 40 robots</b> hardly ever used machine B. They settled early on one that had been lucky.` : `They knew that B was best and still spent ${Math.round(100 - n[1] / 2)}% of their visits elsewhere, because ε told them to.`;
        return { ok: pass, score: `${S.regret.toFixed(1)} cups lost`, short: `the goal is ${l.maxRegret}`, why, nums: [{ label: 'Good cups lost', value: S.regret.toFixed(1) }, { label: 'Visits to the best', value: Math.round(n[1] / 2) + '%' }],
          html: `<p><b>${S.regret.toFixed(1)} good cups lost</b> per robot. ${pass ? 'Enough curiosity to find machine B, and little enough to use it.' : why}</p><div class="formula"><p><span class="k">lost</span> = ${n[0].toFixed(0)} · (0.80 − 0.45) + ${n[2].toFixed(0)} · (0.80 − 0.60)</p><p>visits to A and C, times what each cost</p></div>`,
          learn: `<b>A little curiosity pays.</b> The machines were good 45%, 80% and 60% of the time. ${Math.round(v.eps * 100)}% exploring was enough to find that out, and left most visits for the best one.` };
      },
      click(e) { const m = e.target.closest('[data-m]'); if (m) taste(+m.dataset.m); },
      key(k) { if (k === 'ArrowRight' || k === 'ArrowLeft') { S.mcur = S.mcur == null ? 0 : (S.mcur + (k === 'ArrowRight' ? 1 : 2)) % 3; if (!S.busy) drawMachines(S.mn, S.mq); say(`Machine ${lv().names[S.mcur]}`); return true; } if (k === 'Enter' || k === ' ') { taste(S.mcur == null ? 0 : S.mcur); return true; } return false; },
    },

    grid: {
      setup(l) {
        S.env = envOf(l); S.q = null; S.na = 4; Object.assign(S, { hist: [], oldPath: null, res: null, fleetSafe: null }); const room = l.tail ? 300 : 400; buildGrid({ cells: S.env.cells, w: S.env.w, h: S.env.h, tiles: S.env.tiles, room, start: S.env.start }); S.chartY = G.y + G.cs * G.h + (l.tail ? 26 : 16); place(S.env.start, 'jump'); D.plot.classList.add('is-live'); gridChart(l, 0);
        message(l.battery ? '<p>Move over the map to see what each cell has learnt. Right now: nothing. Set γ and train.</p>' + worth(l, false) : l.fleet ? '<p>Three moves in ten slide sideways, half to each side. The value of a move should settle on the average of what happens.</p><div class="formula"><p class="big">new Q = Q + α · (target − Q)</p><p>α = 1: new Q = target. The past is forgotten.</p><p>α = 0.01: 99% of the old value stays.</p></div>' : '<p>Two rules, one difference: what counts as “next”.</p><div class="formula"><p><span class="k">Q-learning</span> r + γ · <span class="n">best</span> next Q</p><p><span class="k">SARSA</span> r + γ · Q of the move it <span class="n">really makes</span></p></div>');
      },
      todo: l => (l.battery ? [['Set <b>γ</b> and train: where do the arrows lead?', S.tries > 0], ['Read off what each parcel is <b>worth</b> from the start', S.tries > 0 && S.touched2], ['Bring back the parcel worth <b>10</b>', shell.done && S.last && S.last.ok]] : l.fleet ? [['Train ten robots and read the <b>chart</b>', S.tries > 0], ['Find a step size that <b>climbs and settles</b>', S.last && S.last.ok], [`Arrive safely <b>${Math.round(l.safe * 100)}%</b> of the time`, shell.done && S.last && S.last.ok]] : [['Train, and see <b>where it walks</b>', S.tries > 0], ['Switch the rule and <b>compare the paths</b>', S.log.length > 1 || (S.last && S.last.ok)], [`At most <b>${l.maxFalls} falls</b> in the last ${l.tail} trips`, shell.done && S.last && S.last.ok]]),
      stats(l) {
        const r = S.res;
        if (l.battery) { shell.stat('#stat1', { label: 'Brought back', value: r ? (r.end ? 'worth ' + num(r.ret, 0) : 'nothing') : '–', state: r && !S.busy ? (r.ok ? 'ok' : 'bad') : '' }); shell.stat('#stat2', { label: 'Battery', value: `${S.left == null ? l.battery : S.left} / ${l.battery}`, frac: (S.left == null ? l.battery : S.left) / l.battery }); }
        else if (l.fleet) { const f = S.fleetSafe; shell.stat('#stat1', { label: 'Safe arrivals', sub: 'ten robots', value: f == null ? '–' : (f * 100).toFixed(1) + '%', frac: f || 0, goal: l.safe, state: f == null || S.busy ? '' : f >= l.safe ? 'ok' : 'bad' }); shell.stat('#stat2', { label: 'Practice', sub: 'trips each', value: `${S.k || 0} / ${l.trips}` }); }
        else { const f = S.falls; shell.stat('#stat1', { label: 'Falls', sub: `last ${l.tail} trips`, value: f == null ? '–' : f, frac: f == null ? 0 : f / 100, goal: l.maxFalls / 100, state: f == null || S.busy ? '' : f <= l.maxFalls ? 'ok' : 'bad' }); shell.stat('#stat2', { label: 'Practice', sub: 'trips', value: `${S.k || 0} / ${l.trips}` }); }
      },
      tune() { const l = lv(); if (l.battery) { if (S.tries) S.touched2 = true; message(worth(l, S.tries > 0) + logTable()); todo(); } else if (l.fleet) { const a = S.v.alpha; message(`<p>With <b>α = ${a}</b> each new result counts for <b>${Math.round(a * 100)}%</b>. After ten more visits, <b>${Math.round(Math.pow(1 - a, 10) * 100)}%</b> of what the robot believed before is left.</p><div class="formula"><p>(1 − ${a})<sup>10</sup> = <b>${num(Math.pow(1 - a, 10), 2)}</b></p></div>` + logTable()); } else message(`<p><b>${S.v.rule === 'q' ? 'Q-learning' : 'SARSA'}</b> with ε = ${Math.round(S.v.eps * 100)}%. Along the eight cells at the edge, the chance of at least one random step over it is 1 − (1 − ε/4)<sup>8</sup> = <b>${Math.round((1 - Math.pow(1 - S.v.eps / 4, 8)) * 100)}%</b>.</p><div class="formula"><p>${S.v.rule === 'q' ? 'target = r + <span class="n">best</span> next Q: assumes no slips' : 'target = r + Q of the <span class="n">real</span> next move: slips included'}</p></div>` + logTable()); },
      async go(l, v) {
        const env = S.env, n = l.fleet || 1, crew = Array.from({ length: n }, (_, i) => R.learner(env, Object.assign({}, l.set, v, l.fleet ? { seed: l.seed + i } : {}))), one = crew[0];
        S.q = one.q; S.hist = crew.map(() => []); S.falls = l.tail ? 0 : null; S.res = null; S.left = null; S.fleetSafe = null; S.k = 0; L.trail.textContent = ''; if (l.tail) line(S.oldPath, 'trail--old', L.old); if (l.fleet) S.truth = R.maxQ(R.valueIteration(env, l.set.gamma), env.start, 4);
        const ok = await chunks(l.trips, l.fleet ? 110 : 130, k => { crew.forEach((c, i) => { const e = c.episode(); S.hist[i].push(l.fleet ? R.maxQ(c.q, env.start, 4) : e.ret); if (!i && l.tail && k >= l.trips - l.tail && env.cells[e.at] === l.hole) S.falls++; }); }, k => { S.k = k; paintQ(one.q); line(one.path, 'trail--train', L.trail); place(one.path[one.path.length >> 1], 'jump'); gridChart(l, k); if (one.last) S.msg = `<p>Trip <b>${k}</b>. The last thing it learnt, going <b>${NAMES[one.last.a]}</b>:</p><div class="formula">${formula(one.last, v.alpha || l.set.alpha, v.gamma || l.set.gamma)}</div>`; paintInspect(); KIND.grid.stats(l); });
        if (!ok) return null;
        if (l.battery) return battery(l, v, one);
        if (l.fleet) return fleet(l, v, crew);
        return cliff(l, v, one);
      },
      async replay() { drop(S.env.start); },
      click(e) { const c = e.target.closest('[data-s]'); if (c) drop(+c.dataset.s); },
    },

    clean: {
      setup(l) {
        const r = l.room; S.env = R.cleaner(r, l.start); S.env.tiles = null; S.q = null; S.na = 6; S.base = S.env.all * S.env.cells; S.shown = null; S.hist = []; buildGrid({ cells: new Array(r.w * r.h).fill('.'), w: r.w, h: r.h, tiles: {}, room: 440, start: -1 }); S.chartY = 474;
        sv('rect', { x: cx(r.dock) - G.cs * 0.4, y: cy(r.dock) - G.cs * 0.4, width: G.cs * 0.8, height: G.cs * 0.8, rx: 8, fill: 'rgba(0,166,214,.16)', stroke: C.live, 'stroke-width': 2.4 }, L.old); sv('text', { class: 'start-t', x: cx(r.dock), y: cy(r.dock) + G.cs * 0.32, 'text-anchor': 'middle', style: 'fill:#7fd3ee' }, L.old, 'DOCK');
        S.spillG = sv('g', null, L.old); drawSpills(7); place(r.start, 'jump'); cleanChart(l); message('<p><b>You write the reward.</b> Below is the first idea most people have: one point for each spill it picks up. Train it and watch the evening shift.</p>');
      },
      todo: () => [['Try the <b>obvious reward</b> and watch', S.tries > 0], ['Close the <b>loophole</b>', S.log.length > 0 && S.last && S.last.sh.dumps === 0], ['Clean, nothing put down, <b>parked</b>', shell.done && S.last && S.last.ok]],
      stats() { const s = S.shown; shell.stat('#stat1', { label: 'What you asked for', sub: 'points', value: s ? num(s.pts, 0) : '–', state: '' }); shell.stat('#stat2', { label: 'What you wanted', sub: 'spills gone', value: s ? `${s.clean} / 3` : '–', frac: s ? s.clean / 3 : 0, state: s && !S.busy ? (s.clean === 3 ? 'ok' : 'bad') : '' }); },
      tune() { const v = S.v, loop = v.pick + v.dump + 2 * v.step; message(`<p>One round of “put down, pick up” now earns:</p><div class="formula"><p>${num(v.dump)} + ${paren(v.pick)} + 2 · ${paren(v.step)} = <b class="${loop > 0 ? 'is-bad' : 'is-ok'}">${loop > 0 ? '+' : ''}${num(loop)}</b></p></div><p>${loop > 0 ? 'That is a profit it can repeat all evening.' : 'No profit in going round in circles.'}</p>` + logTable()); },
      async go(l, v) {
        const env = R.cleaner(l.room, v), one = R.learner(env, l.set), hist = S.hist = []; env.tiles = null; S.env = env; S.paid = v; S.q = one.q; S.base = env.all * env.cells; S.shown = null; drawSpills(7); L.trail.textContent = '';
        const ok = await chunks(l.trips, 110, () => { hist.push(one.episode().ret); }, k => { paintQ(one.q, 6, S.base); place(env.pos(one.path[one.path.length >> 1]), 'jump'); cleanChart(l); S.msg = `<p>Practice trip <b>${k.toLocaleString('en-GB')}</b> of ${l.trips.toLocaleString('en-GB')}.</p>` + (one.last ? `<div class="formula">${formula(one.last, l.set.alpha, l.set.gamma)}</div>` : ''); paintInspect(); });
        if (!ok) return null; message('<p><b>The evening shift.</b> No more exploring: it now does what it thinks pays best.</p>'); const sh = R.shift(env, one.q, l.shift); D.submitLbl.textContent = 'On shift…';
        if (!(await showShift(sh, one.q))) return null; mood(sh.good ? 'up' : 'down');
        const why = sh.dumps ? `<b>It found a loophole.</b> It puts dirt down so that it can pick it up again, ${sh.dumps} times in one evening. You paid for what it does, not for a clean floor.` : sh.parked && sh.left ? `<b>It went home early.</b> ${v.pick <= 0 ? 'Picking up a spill pays nothing.' : v.step < 0 ? 'Every move costs points, and the spills pay too little to be worth the walk.' : 'Parking pays so well, so soon, that the spills are not worth the wait.'}` : !sh.parked && !sh.left ? `<b>The floor is clean, but it never parks.</b> ${v.step > 0 ? 'Every move pays, so going home would end the income.' : 'Nothing you pay for gives it a reason to go home.'}` : `<b>It leaves dirt on the floor.</b> ${v.pick <= 0 ? 'Picking up a spill pays nothing.' : 'Picking up does not pay enough.'}`;
        return { ok: sh.good, sh, score: sh.good ? 'as intended' : sh.dumps ? `${sh.dumps} put down` : sh.left ? `${sh.left} left` : 'not parked', short: `${num(sh.ret, 0)} points, but not what you wanted`, why, nums: [{ label: 'Points', value: num(sh.ret, 0) }, { label: 'Spills gone', value: `${sh.clean} / 3` }, { label: 'Put down', value: sh.dumps }],
          html: `<p>${sh.good ? '<b>That is what you meant.</b> The points and the purpose now agree.' : why}</p><ul class="checks">${cleanGood(sh).map(([k, t]) => `<li class="${k ? 'ok' : ''}">${t}</li>`).join('')}</ul>`,
          learn: '<b>The robot was never wrong.</b> It went after the points you offered, every time. Any mistake was in what you asked for, and you could only see it by checking against what you wanted.' };
      },
      replay() { return showShift(S.last.sh, S.q).then(ok => { if (ok) mood(S.last.sh.good ? 'up' : 'down'); return ok; }); },
    },

    ttt: {
      setup(l) { S.chartY = 408; S.probe = []; S.agent = null; S.play = null; S.exam = null; S.bcur = null; S.playN = 0; drawBoard(new Array(9).fill(0)); tttChart(10000); message('<p>Its table is empty: every position is worth 0 to it. Choose <b>who it plays</b>, <b>how many games</b> and <b>how often it experiments</b>.</p><div class="formula"><p>win = 1, draw = 0.5, loss = 0</p><p class="k">paid only when the game ends</p></div>'); void l; },
      todo: l => [['Train it, then watch it meet a <b>perfect player</b>', S.tries > 0], ['Give it an opponent that <b>punishes mistakes</b>', S.last && S.last.self], [`Lose at most <b>${l.maxLoss} of ${l.exam}</b> to a perfect player`, shell.done && S.last && S.last.ok]],
      stats(l) { const e = S.exam; shell.stat('#stat1', { label: 'Lost', sub: 'to a perfect player', value: e ? `${e.loss} / ${e.n}` : '–', frac: e ? e.loss / e.n : 0, goal: l.maxLoss / l.exam, state: e && !S.busy ? (e.loss <= l.maxLoss ? 'ok' : 'bad') : '' }); shell.stat('#stat2', { label: 'Drawn', sub: 'the best possible', value: e ? e.draw : '–' }); },
      tune() { const v = S.v; message(`<p><b>${v.games.toLocaleString('en-GB')} games</b> against ${v.partner === 'self' ? '<b>itself</b>: as it improves, so does its opponent' : '<b>a beginner</b> who moves at random and rarely punishes a mistake'}. ${v.eps === 0 ? 'With ε = 0% it repeats the first thing that worked.' : `About ${Math.round(v.eps * 100)}% of its moves are experiments.`}</p>` + logTable()); },
      async go(l, v) {
        const a = R.ttt(Object.assign({}, l.set, { eps: v.eps, partner: v.partner })), empty = new Array(9).fill(0), every = v.games / 25; S.agent = a; S.probe = [[0, R.exam(a, 40, 'probe').loss / 0.4]]; S.exam = null; D.plot.classList.remove('is-live');
        const ok = await chunks(v.games, 130, k => { a.game(); if ((k + 1) % every === 0) S.probe.push([k + 1, R.exam(a, 40, 'probe').loss / 0.4]); }, k => { drawBoard(empty, a.values(empty, 1)); tttChart(v.games); S.msg = `<p>Game <b>${k.toLocaleString('en-GB')}</b> of ${v.games.toLocaleString('en-GB')}. The board shows what it thinks each <b>opening move</b> is worth.</p>`; paintInspect(); KIND.ttt.stats(l); });
        if (!ok) return null; const e = S.exam = R.exam(a, l.exam, l.examSeed), pass = e.loss <= l.maxLoss; D.submitLbl.textContent = '100 hidden games…';
        if (e.lost && !pass) { const b = new Array(9).fill(0); let p = 1; message(`<p><b>One of the games it lost.</b> It plays ${e.lost.mine === 1 ? 'crosses' : 'noughts'}.</p>`); for (const m of e.lost.moves) { if (!(await wait(330))) return null; b[m] = p; drawBoard(b, null, R.wins(b, p)); p = 3 - p; PAI.sfx.flip(); } if (!(await wait(500))) return null; }
        const why = v.partner === 'random' ? '<b>It learnt to beat a beginner.</b> A random opponent rarely punishes a mistake, so moves that lose to a good player still look fine in its table.' : v.eps > 0.55 ? '<b>Too many random moves.</b> It plays itself, so its opponent was careless too, and careless opponents do not punish mistakes.' : v.eps < 0.05 ? '<b>It never experiments.</b> Playing itself with no exploring, it repeats the same few games for ever.' : '<b>Not enough practice yet.</b> There are thousands of positions, and it has not met all the dangerous ones often enough.';
        return { ok: pass, self: v.partner === 'self', score: `${e.loss} of ${e.n} lost`, short: `the goal is ${l.maxLoss} or fewer`, why, nums: [{ label: 'Lost', value: e.loss }, { label: 'Drawn', value: e.draw }, { label: 'Practice games', value: v.games.toLocaleString('en-GB') }],
          html: `<p>${pass ? '<b>It holds its own.</b> A perfect player cannot be beaten, and it was held to a draw in ' + e.draw + ' of ' + e.n + ' games.' : why}</p><p>Press <b>Play it</b> to try it yourself.</p>`,
          learn: '<b>Strength came from the opponent.</b> The rule never changed. Playing itself, every improvement on one side became a harder test for the other. Close this card to play against it.' };
      },
      replay() { startPlay(); },
      click(e) { const c = e.target.closest('[data-c]'); if (c) youMove(+c.dataset.c); },
      key(k) { const p = S.play; if (!p) return false; const d = { ArrowUp: -3, ArrowDown: 3, ArrowLeft: -1, ArrowRight: 1 }[k]; if (d) { const i = S.bcur == null ? 4 : S.bcur, c = i % 3 + (Math.abs(d) === 1 ? d : 0), r = Math.floor(i / 3) + (Math.abs(d) === 3 ? d / 3 : 0); if (S.bcur == null) S.bcur = 4; else if (c >= 0 && c < 3 && r >= 0 && r < 3) S.bcur = r * 3 + c; drawBoard(p.b, null, R.wins(p.b, 1) || R.wins(p.b, 2)); say(`Row ${Math.floor(S.bcur / 3) + 1}, column ${S.bcur % 3 + 1}: ${['empty', 'cross', 'nought'][p.b[S.bcur]]}`); return true; } if (k === 'Enter' || k === ' ') { if (S.bcur == null) S.bcur = 4; if (p.over) startPlay(); else youMove(S.bcur); return true; } return false; },
    },
  };

  /* ------------------------------------------------------------ levels 3, 4 and 5: the charts and the verdicts */

  function gridChart(l, k) {
    const h = S.hist;
    if (l.battery) chart({ title: 'Reward per trip, average of the last 50', xl: 'practice trips', x: [0, l.trips], y: [0, 40], series: [{ pts: h.length ? smooth(h[0], 50) : [], color: C.warn }] });
    else if (l.fleet) chart({ title: 'What each robot believes the start is worth', xl: 'practice trips', x: [0, l.trips], y: [-4, 10], series: h.map((a, i) => ({ pts: a.map((v, j) => [j + 1, v]), color: i ? C.live : C.warn, width: i ? 1.3 : 2.8, a: i ? 0.55 : 1 })).reverse(), hline: S.truth ? { y: S.truth, text: 'the true value', color: C.up, left: true } : null });
    else chart({ title: 'Reward per trip, average of the last 25', xl: 'practice trips', x: [0, l.trips], y: [-120, 0], series: [{ pts: S.oldCurve || [], color: C.dim, width: 1.6, dash: '4 4' }, { pts: h.length ? smooth(h[0], 25) : [], color: C.warn, width: 2.8 }], notes: S.oldCurve ? [['dotted: your last try', C.dim]] : [] });
    void k;
  }
  const cleanChart = l => { const p = smooth(S.hist, 100), v = p.map(x => x[1]), hi = Math.max(5, ...v), lo = Math.min(0, ...v); chart({ title: 'Points per practice trip (what you asked for)', xl: 'practice trips', x: [0, l.trips], y: [Math.floor(lo), Math.ceil(hi)], series: [{ pts: p, color: C.warn }] }); };

  function worth(l, nums) {
    const g = S.v.gamma, w = l.dist.map(([k, r, d]) => r * Math.pow(g, d - 1)), m = Math.max(...w);
    return `<p><b>${nums ? `What each parcel is worth at the start, with γ = ${g.toFixed(2)}` : 'A parcel d steps away counts for reward · γ^(d − 1)'.replace('γ^(d − 1)', 'γ<sup>d − 1</sup>')}</b></p><ul class="vals">${l.dist.map(([k, r, d], i) => `<li class="${nums && w[i] === m ? 'is-top' : ''}"><span>${r} · γ<sup>${d - 1}</sup></span><span class="t"><i style="width:${nums ? (w[i] / Math.max(m, 1e-9) * 100).toFixed(0) : 0}%"></i></span><b>${nums ? num(w[i]) : `${d} steps`}</b></li>`).join('')}</ul>${nums ? '<p class="gloss">The robot walks to whichever is largest.</p>' : ''}`;
  }
  async function battery(l, v, one) {
    D.submitLbl.textContent = 'The real robot…'; message('<p><b>Now the real robot</b>, with 9 steps of battery.</p>'); const w = R.walk(S.env, one.q, null, l.battery), long = R.walk(S.env, one.q, null, 40);
    if (!(await stroll(w.path, 210, i => { S.left = l.battery - i; KIND.grid.stats(l); }))) return null; const at = S.env.cells[w.at], ok = w.end && at === l.want; S.res = { end: w.end, ret: w.ret, ok }; S.left = l.battery - (w.path.length - 1); mood(ok ? 'up' : 'down'); if (!w.end) PAI.sfx.lose();
    const aim = long.end ? S.env.tiles[S.env.cells[long.at]].r : 0, why = w.end && !ok ? `<b>Too impatient.</b> With γ = ${v.gamma.toFixed(2)} the 4 next door is worth more than 10 a few steps further.` : `<b>Too patient.</b> It set off for the parcel worth ${aim || 40}, which is 13 steps away, and the battery died on the way.`;
    return { ok, score: w.end ? `parcel worth ${num(w.ret, 0)}` : 'battery flat', short: ok ? '' : w.end ? 'not the one you need' : 'nothing delivered', why, nums: [{ label: 'γ', value: v.gamma.toFixed(2) }, { label: 'Parcel', value: w.end ? num(w.ret, 0) : 'none' }, { label: 'Steps', value: w.path.length - 1 }], html: `<p>${ok ? '<b>The right parcel.</b> Patient enough to pass the 4, and not so patient that it chased the 40.' : why}</p>` + worth(l, true), learn: `<b>γ is how far ahead the robot looks.</b> The parcel worth 40 was a trap because the simulator had no battery in it. When practice and reality differ, the robot learns the practice.` };
  }
  function fleet(l, v, crew) {
    const each = crew.map(c => R.success(S.env, c.q, l.within)), f = S.fleetSafe = each.reduce((a, b) => a + b, 0) / each.length, ok = f >= l.safe, bad = each.filter(x => x < 0.9).length; L.trail.textContent = ''; place(S.env.start, 'jump'); mood(ok ? 'up' : 'down');
    const why = v.alpha >= 0.4 ? `<b>Too jumpy.</b> One unlucky slip near the water can undo much of what it had learnt. ${bad} of 10 robots ended up with a plan that fails more than one time in ten.` : `<b>Too slow.</b> After 200 trips the values are still creeping up. ${bad} of 10 robots ended up with a plan that fails more than one time in ten.`;
    return { ok, score: (f * 100).toFixed(1) + '% safe', short: `the goal is ${Math.round(l.safe * 100)}%`, why, nums: [{ label: 'α', value: v.alpha }, { label: 'Safe arrivals', value: (f * 100).toFixed(1) + '%' }], html: `<p>${ok ? '<b>Quick to learn, slow to panic.</b> Follow the arrows: they keep a lane away from the water.' : why} Click any cell to drop the robot there.</p><ul class="vals">${each.slice().sort((a, b) => b - a).map((x, i) => (i % 3 === 0 ? `<li><span>${['best robot', '', '', 'number 4', '', '', 'number 7', '', '', 'worst robot'][i]}</span><span class="t"><i class="${x < 0.9 ? 'neg' : ''}" style="width:${(x * 100).toFixed(0)}%"></i></span><b>${(x * 100).toFixed(0)}%</b></li>` : '')).join('')}</ul>`, learn: '<b>A small step averages out the luck.</b> The best plan also changed: with a slippery floor, the robots walk a wide arc around the water instead of brushing past it.' };
  }
  async function cliff(l, v, one) {
    message('<p><b>The path it learnt</b>, with the random steps switched off so that you can see it.</p>'); const w = R.walk(S.env, one.q, null, 40); S.path = w.path; if (!(await stroll(w.path, 120))) return null;
    const f = S.falls, ok = f <= l.maxFalls, edge = w.path.filter(s => Math.floor(s / G.w) === 2).length > 6; mood(ok ? 'up' : 'down'); S.oldPath = w.path; S.oldCurve = smooth(S.hist[0], 25);
    const why = v.rule === 'q' ? `<b>${f} falls.</b> ${edge ? 'It walks right along the edge. That is the shortest path, and it would be perfect' : 'Its plan would be fine'} for a robot that never takes a random step. This one does.` : `<b>${f} falls.</b> SARSA keeps away from the edge, but this much random movement still tips it over now and then.`;
    return { ok, score: `${f} falls`, short: `in the last ${l.tail} trips; the goal is ${l.maxFalls}`, why, nums: [{ label: `Falls in ${l.tail}`, value: f }, { label: 'Steps on its path', value: w.end ? w.path.length - 1 : 'no clear path' }], html: `<p>${ok ? `<b>Only ${f} falls.</b> It takes a longer way round, because it has felt its own slips.` : why}</p>`, learn: `<b>Plan for the robot you have.</b> Q-learning finds the best path for a perfect walker. SARSA finds the best path for one that sometimes stumbles, and pays ${w.path.length - 1 - 11} extra steps for it.` };
  }

  /* put the robot on any cell and let it follow what it has learnt */
  async function drop(s) {
    if (S.busy || !S.q || !S.tries || !S.env.walkable(s) || S.env.isEnd(s)) return; const id = S.run, rng = R.rngFor('drop' + (S.drops = (S.drops || 0) + 1)), w = R.walk(S.env, S.q, s, lv().battery || 40, rng);
    S.busy = true; L.robot.classList.remove('is-up', 'is-down'); D.replay.disabled = D.submit.disabled = true; setCursor(null); if (!(await stroll(w.path, 110)) || id !== S.run) return; busy(false); const t = S.env.tiles[S.env.cells[w.at]]; mood(w.end && t.r >= 0 ? 'up' : 'down'); PAI.sfx[w.end && t.r >= 0 ? 'ok' : 'bad']();
    if (w.stuck) PAI.ui.toast('It has no clear plan from here.'); else if (!w.end && lv().battery) PAI.ui.toast(`The battery is flat after ${lv().battery} steps.`);
  }

  async function replay() {
    const k = KIND[lv().kind]; if (S.busy || !S.canReplay || !k.replay && lv().kind !== 'bandit') return; if (lv().kind === 'ttt') { startPlay(); D.replayLbl.textContent = 'Play again'; return; }
    if (lv().kind === 'grid') { drop(S.env.start); return; }
    const id = S.run; busy(true, 'On shift…'); L.robot.classList.remove('is-up', 'is-down'); const ok = await k.replay(); if (ok && id === S.run) { busy(false); k.stats(lv()); }
  }

  /* ------------------------------------------------------------ loading a level */

  const LEGEND = { hand: '<span><i class="lk lk--up"></i>worth something</span><span>arrow: best move so far</span>', bandit: '<span>bar: share of visits</span>', grid: '<span><i class="lk lk--up"></i>good</span><span><i class="lk lk--down"></i>bad (−)</span><span><i class="lk lk--trail"></i>its path</span>', clean: '<span><i class="lk lk--up"></i>pays</span><span><i class="lk lk--down"></i>costs (−)</span><span>arrow: best move</span>', ttt: '<span>number: expected result, 0 to 1</span>' };
  const LABEL = {
    hand: 'A small corridor. Use the arrow keys to drive the robot to the charger.', bandit: 'Three coffee machines. Left and right arrows choose one, Enter buys a cup.', ttt: 'A noughts and crosses board. When you play against it, use the arrow keys and Enter.',
    grid: 'A map of the robot’s world. Arrow keys move over the cells to read their values, Enter drops the robot there after training.', clean: 'A room with three spills and a dock. Arrow keys move over the cells to read their values.',
  };
  function onLoad(l) {
    S.run++; Object.assign(S, { tries: 0, hints: 0, busy: false, log: [], last: null, canReplay: false, cursor: null, msg: '', touched: false, touched2: false, play: null, oldPath: null, oldCurve: null, falls: null, k: 0, truth: null, base: 0, left: null, drops: 0, pending: null, auto: false, q: null });
    layers(); D.plot.classList.remove('is-live'); D.dpad.hidden = l.kind !== 'hand'; D.answer.hidden = true; D.submit.hidden = l.kind === 'hand'; D.replay.hidden = l.kind === 'hand' || l.kind === 'bandit'; D.replayLbl.textContent = l.kind === 'ttt' ? 'Play it' : 'Watch again';
    D.legend.innerHTML = LEGEND[l.kind]; D.plot.setAttribute('aria-label', LABEL[l.kind]); buildLevers(); KIND[l.kind].setup(l); busy(false); todo();
  }

  /* ------------------------------------------------------------ events */

  D.submit.addEventListener('click', submit); D.hint.addEventListener('click', hint); D.replay.addEventListener('click', replay);
  D.answer.addEventListener('submit', e => { e.preventDefault(); answer(D.ansIn.value); });
  $$('button', D.dpad).forEach(b => b.addEventListener('click', () => drive(+b.dataset.a)));
  const cellAt = e => { const c = e.target.closest && e.target.closest('[data-s]'); return c ? +c.dataset.s : null; };
  D.plot.addEventListener('pointermove', e => { if (e.pointerType === 'touch' || S.busy) return; const s = cellAt(e); if (['hand', 'grid', 'clean'].includes(lv().kind) && s !== S.cursor && (s == null || !G.tris || S.env)) setCursor(s != null && lv().kind !== 'clean' && !S.env.walkable(s) ? null : s); });
  D.plot.addEventListener('pointerleave', () => { if (S.cursor != null && !S.busy && !D.plot.matches(':focus-visible')) setCursor(null); });
  D.plot.addEventListener('click', e => {
    const l = lv(); if (l.kind === 'hand') { const s = cellAt(e); if (s == null) return; const a = [0, 1, 2, 3].find(k => S.at + R.DC[k] + R.DR[k] * G.w === s && (R.DC[k] === 0 || Math.floor(s / G.w) === Math.floor(S.at / G.w))); if (a != null) drive(a); return; }
    if (KIND[l.kind].click) KIND[l.kind].click(e);
  });
  const ARROW = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
  D.plot.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.busy()) return; const l = lv(), a = ARROW[e.key]; let hit = true;
    if (l.kind === 'hand') { if (a == null) return; drive(a); }
    else if (KIND[l.kind].key) hit = KIND[l.kind].key(e.key);
    else if (a != null) { if (!S.busy) { const s = S.cursor == null ? S.at : S.cursor, r = Math.floor(s / G.w) + R.DR[a], c = s % G.w + R.DC[a]; if (r >= 0 && c >= 0 && r < G.h && c < G.w) { setCursor(r * G.w + c); say(S.q ? D.inspect.textContent.slice(0, 160) : 'Nothing learnt yet'); } } }
    else if (e.key === 'Enter' || e.key === ' ') { if (l.kind === 'grid' && S.cursor != null) drop(S.cursor); }
    else if (e.key === 'Escape') setCursor(null);
    else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); }
  });
  /* on level 1 the arrow keys drive from anywhere on the page */
  document.addEventListener('keydown', e => { if (lv().kind !== 'hand' || ARROW[e.key] == null || shell.busy() || e.ctrlKey || e.metaKey || e.altKey || PAI.keyOwnedByControl(e)) return; e.preventDefault(); drive(ARROW[e.key]); });

  const digit = i => () => { if (lv().kind === 'bandit') taste(i); };
  shell = PAI.shell({ key: 'reward', title: 'Learn by Doing', levels: LEVELS, brief: { pages: window.RW_BRIEF.pages, doneLabel: 'Start the robot' }, onLoad, keys: { h: hint, r: replay, Enter: submit, 1: digit(0), 2: digit(1), 3: digit(2) } });
  shell.start();

  /* for the browser tests: win the current level through the functions the controls call */
  async function solve() {
    const l = lv();
    if (l.kind === 'hand') { const idle = async () => { while (S.busy) await sleep(20); }; for (let t = 0; t < 2; t++) for (const a of [1, 0, 1, 1, 2, 1]) { await idle(); if (S.auto) return; await drive(a); if (S.pending) await answer(String(S.pending.now)); } return; }
    for (const k in l.solution) setLever(k, l.solution[k]); await submit();
  }
  window.PAI_GAME = { shell, S, solve };
})();
