/* Pay Attention: the game. One view (an svg), one state (S.st, the shape each level defines) and one small "mode" object per kind of level.
   Every change goes through set(), so the picture, the arithmetic and the buttons always agree. */
(function () {
  'use strict';
  const { $, $$, el, esc, clamp } = PAI, A = window.AT, LEVELS = window.AT_LEVELS;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, parent, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; if (parent) parent.append(n); return n; };
  const D = { view: $('#view'), legend: $('#legend'), panel: $('#panel'), inspect: $('#inspect'), tools: $('#tools'), hint: $('#btnHint'), reset: $('#btnReset'), submit: $('#btnSubmit'), lbl: $('#submitLbl'), live: $('#live') };
  const S = { lv: null, st: null, tries: 0, tests: 0, hints: 0, slips: 0, focus: 0, cand: 0, round: 0, row: 0, cur: [0, 1], head: 0, revealed: false, done: false, msg: '', ghost: null, leakRow: -1 };
  let M = null, shell = null, svg = null;

  const pc = v => Math.round(v * 100) + '%';
  /* a share next to a goal must never round to a pass while it still fails: need is a minimum, or a maximum with most = true */
  const pcg = (v, need, most) => { let k = Math.round(v * 100); if (need != null && v < need && !most && k >= need * 100) k = Math.ceil(need * 100) - 1; if (most && v > need && k <= need * 100) k = Math.floor(need * 100) + 1; return k + '%'; };
  const pcd = v => pcg(v, S.lv.need);
  const nn = (v, dp) => { const s = dp == null ? String(+v.toFixed(2)) : v.toFixed(dp); return s.replace('-', '−'); };
  const vec = v => `(${v.map(x => nn(x)).join(', ')})`;
  const ord = n => n + (['', 'st', 'nd', 'rd'][n] || 'th');            // sentences here have fewer than 21 words
  const say = t => { D.live.textContent = t; };
  const sayWorst = () => say(`Worst of the three: ${pcd(Math.min(...S.lv.check(S.st).p.slice(0, 3)))}`);
  const topOf = p => p.indexOf(Math.max(...p));

  /* ------------------------------------------------------------ the sentence on a line, with arcs */

  const LINE = 158;
  function fitWords(words, max, size, gap) {
    let fs = size, w;
    const probe = sv('text', { class: 'w', x: -999, y: -999 }, svg);
    for (;;) { probe.setAttribute('font-size', fs); w = words.map(t => { probe.textContent = t; return probe.getComputedTextLength() + (words.length > 9 ? 9 : 14); }); const sum = w.reduce((a, b) => a + b, 0) + gap * (words.length - 1); if (sum <= max || fs <= 13) { probe.remove(); return { fs, w, sum }; } fs -= 0.5; }
  }
  /* o: { words, from, shares, goal: [index], act, onPick(i), pick: [index], hide } */
  function strip(o) {
    const gap = o.words.length > 9 ? 1 : 4, { fs, w, sum } = fitWords(o.words, 636, 25, gap), n = o.words.length, X = [];
    let x = 320 - sum / 2; w.forEach(k => { X.push(x + k / 2); x += k + gap; });
    const gA = sv('g', null, svg), goal = o.goal || [], top = o.shares ? topOf(o.shares) : -1;
    for (let i = 0; i < n; i++) {
      const p = o.shares ? o.shares[i] : null; if (p == null || p < 0.004) { if (o.idle && o.idle.includes(i)) arc(gA, X[o.from], X[i], null, 'arc--idle'); continue; }
      arc(gA, X[o.from], X[i], p, goal.includes(i) ? 'arc--goal' : '', i === top);
    }
    for (let i = 0; i < n; i++) {
      const pick = o.pick && o.pick.includes(i), g = sv('g', { class: pick ? 'hit' : null }, svg);
      sv('rect', { class: 'wbox' + (i === o.from ? ' wbox--from' : i === o.act ? ' wbox--act' : goal.includes(i) ? ' wbox--goal' : ''), x: X[i] - w[i] / 2 + 1, y: LINE - fs, width: w[i] - 2, height: fs * 1.5, rx: 6 }, g);
      sv('text', { class: 'w' + (i === o.from ? ' w--from' : goal.includes(i) || i === o.act || pick ? ' w--goal' : ''), x: X[i], y: LINE + fs * 0.12, 'font-size': fs, 'text-anchor': 'middle' }, g, o.words[i]);
      const p = o.shares && o.shares[i];
      if (p != null) sv('text', { class: 'pc' + (goal.includes(i) ? ' pc--ok' : i === top ? ' pc--top' : ''), x: X[i], y: LINE + fs * 0.5 + 19, 'text-anchor': 'middle' }, g, o.hide ? '?' : p < 0.005 ? '0' : goal.includes(i) ? pcd(p) : pc(p));
      if (pick) g.addEventListener('click', () => o.onPick(i));
    }
    return X;
  }
  function arc(g, x0, x1, p, cls, flow) {
    const y = LINE - 30, same = Math.abs(x0 - x1) < 2, h = same ? 44 : Math.min(150, 34 + Math.abs(x1 - x0) * 0.42);
    const d = same ? `M${x0 - 9} ${y} C${x0 - 26} ${y - h} ${x0 + 26} ${y - h} ${x0 + 9} ${y}` : `M${x0} ${y} C${x0} ${y - h} ${x1} ${y - h} ${x1} ${y}`;
    sv('path', { class: 'arc ' + cls, d, 'stroke-width': p == null ? 2 : (1.5 + 13 * p).toFixed(1), opacity: p == null ? 1 : (0.3 + 0.7 * p).toFixed(2) }, g);
    if (flow && p > 0.3) sv('path', { class: 'arcflow', d }, g);
  }

  /* ------------------------------------------------------------ the key plane */

  function plane(R, cy, half, axes) {
    const cx = 320, k = half / R, P = { X: x => cx + x * k, Y: y => cy - y * k, k, cx, cy };
    P.world = (px, py) => [(px - cx) / k, (cy - py) / k];
    sv('rect', { class: 'pl-box', x: cx - half, y: cy - half, width: 2 * half, height: 2 * half, rx: 6 }, svg);
    for (let i = Math.ceil(-R) + 0; i < R; i++) if (i > -R) { sv('line', { class: i ? 'pl-grid' : 'pl-axis', x1: P.X(i), y1: cy - half, x2: P.X(i), y2: cy + half }, svg); sv('line', { class: i ? 'pl-grid' : 'pl-axis', x1: cx - half, y1: P.Y(i), x2: cx + half, y2: P.Y(i) }, svg); }
    sv('text', { class: 'cap', x: cx + half - 8, y: cy + half - 9, 'text-anchor': 'end' }, svg, axes[0] + ' →');
    sv('text', { class: 'cap', x: cx - half + 9, y: cy - half + 20 }, svg, '↑ ' + axes[1]);
    return P;
  }
  function arrow(x0, y0, x1, y1, cls, head) {
    sv('line', { class: cls, x1: x0, y1: y0, x2: x1, y2: y1 }, svg);
    if (head) { const a = Math.atan2(y1 - y0, x1 - x0), r = 13, f = d => `${x1 + r * Math.cos(a + d)} ${y1 + r * Math.sin(a + d)}`; sv('path', { d: `M${f(0)} L${f(2.4)} L${f(-2.4)} Z`, fill: head }, svg); }
  }

  /* ------------------------------------------------------------ the grid: rows look, columns are looked at */

  function grid(o) {
    const n = o.words.length, x0 = 262, size = o.size || 368, c = size / n, y0 = o.y || 112, fs = Math.min(21, c * 0.52 + 3), X = j => x0 + j * c, Y = i => y0 + i * c;
    const defs = sv('defs', null, svg), pt = sv('pattern', { id: 'hatch', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    sv('rect', { width: 10, height: 10, fill: 'rgba(170,195,225,.07)' }, pt); sv('rect', { width: 3, height: 10, fill: 'rgba(170,195,225,.25)' }, pt);
    /* arcs from the row that is looking, down the left side */
    const f = o.row, mid = i => Y(i) + c / 2, ax = 128, top = topOf(o.shares[f]);
    o.shares[f].forEach((p, j) => {
      if (p < 0.01) return; const h = Math.min(116, 30 + Math.abs(j - f) * c * 0.55), same = j === f;
      const d = same ? `M${ax} ${mid(f) - 7} C${ax - 46} ${mid(f) - 20} ${ax - 46} ${mid(f) + 20} ${ax} ${mid(f) + 7}` : `M${ax} ${mid(f)} C${ax - h} ${mid(f)} ${ax - h} ${mid(j)} ${ax} ${mid(j)}`;
      sv('path', { class: 'arc', d, 'stroke-width': (1.5 + 12 * p).toFixed(1), opacity: (0.3 + 0.7 * p).toFixed(2) }, svg); if (j === top && p > 0.3) sv('path', { class: 'arcflow', d }, svg);
    });
    o.words.forEach((w, i) => {
      sv('text', { class: 'w' + (i === f ? ' w--from' : ''), x: 140, y: mid(i) + fs * 0.34, 'font-size': fs }, svg, w);
      sv('text', { class: 'w' + (i === top ? ' w--goal' : ' w--dim'), 'font-size': Math.min(17, fs), transform: n > 7 ? `translate(${X(i) + c / 2 + 5},${y0 - 9}) rotate(-90)` : `translate(${X(i) + c / 2},${y0 - 12})`, 'text-anchor': n > 7 ? 'start' : 'middle' }, svg, w);
    });
    o.words.forEach((_, i) => o.words.forEach((__, j) => {
      const blocked = o.blocked && o.blocked[i][j], p = o.shares[i][j], none = p == null;
      sv('rect', { class: blocked ? 'cell--block' : none ? 'cell cell--off' : 'cell', x: X(j), y: Y(i), width: c, height: c, rx: 4, fill: blocked || none ? null : `rgba(0,166,214,${(0.07 + 0.93 * p).toFixed(3)})` }, svg);
      if (blocked) sv('text', { class: 'cell__t cell__t--x', x: X(j) + c / 2, y: Y(i) + c / 2 + 5 }, svg, '✕');
      else if (!none && (o.all || (i === f && p >= 0.05))) sv('text', { class: 'cell__t', x: X(j) + c / 2, y: Y(i) + c / 2 + 5, style: c < 40 ? 'font-size:12.5px' : null }, svg, String(Math.round(p * 100)));
    }));
    sv('rect', { class: 'rowmark', x: x0 - 1, y: Y(f), width: size + 2, height: c, rx: 5 }, svg);
    return { X, Y, c, x0, y0, size, cell: (px, py) => { const j = Math.floor((px - x0) / c), i = Math.floor((py - y0) / c); return i >= 0 && i < n && j >= 0 && j < n ? [i, j] : null; }, rowAt: py => { const i = Math.floor((py - y0) / c); return i >= 0 && i < n ? i : null; } };
  }

  /* ------------------------------------------------------------ pieces for the panel and the toolbar */

  const seg = (label, items) => `<div class="seg" role="radiogroup" aria-label="${label}">${items.map(it => `<button type="button" role="radio" data-v="${it.v}" aria-checked="${!!it.on}"${it.off ? ' disabled' : ''}${it.title ? ` title="${it.title}"` : ''}>${it.html}</button>`).join('')}</div>`;
  const onSeg = (host, fn) => $$('.seg button', host).forEach(b => b.addEventListener('click', () => fn(b.dataset.v, b)));
  const lever = (id, name, sub, o, v, out) => `<div class="lever"><span class="lever__name">${name}<small>${sub}</small></span><div class="lever__ctl"><input type="range" id="${id}" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}" aria-label="${name}, ${sub}"><output class="num lever__val" for="${id}">${out}</output></div></div>`;

  /* the list of sentences that one setting must serve. p: shares of the right word */
  function sentenceList(lv, items, p, words, fromTo) {
    D.panel.innerHTML = items.map((s, k) => {
      const hid = s.hidden && !S.revealed, ok = p[k] >= lv.need;
      return `<button class="sent" type="button" data-k="${k}" aria-pressed="${k === S.focus}"${hid ? ' disabled' : ''}><span>${hid ? '<i>hidden until you test</i>' : words(s).map((w, i) => { const c = fromTo(s, i); return c ? `<b class="${c}">${esc(w)}</b>` : esc(w); }).join(' ')}</span><span class="sent__v${!hid && ok ? ' is-ok' : ''}">${hid ? '?' : (ok ? '✓ ' : '') + pcd(p[k])}</span><span class="bar" aria-hidden="true"><i class="${!hid && ok ? 'is-ok' : ''}" style="width:${hid ? 0 : p[k] * 100}%"></i><u style="left:${lv.need * 100}%"></u></span></button>`;
    }).join('');
    $$('.sent', D.panel).forEach(b => b.addEventListener('click', () => { const k = +b.dataset.k; S.focus = k; PAI.sfx.tick(); render(); const again = $(`.sent[data-k="${k}"]`); if (again) again.focus(); }));
  }
  const cycle = n => { let k = S.focus; do k = (k + 1) % n; while (S.lv[S.lv.sentences ? 'sentences' : 'texts'][k].hidden && !S.revealed); S.focus = k; PAI.sfx.tick(); render(); };

  /* ============================================================ the modes */

  const MODES = {};

  /* ------------------------------------------------------------ 1: scores by hand */
  MODES.score = {
    enter() { S.round = 0; S.cand = 0; },
    cur() { return S.lv.rounds[S.round]; },
    complete() { return S.st.typed[S.round].every(v => v != null); },
    render() {
      const lv = S.lv, r = this.cur(), done = this.complete(), typed = S.st.typed[S.round];
      const shares = Array(r.words.length).fill(null); if (done) { const p = A.softmax(typed); lv.cand.forEach((c, i) => (shares[r.at[i]] = p[i])); }
      strip({ words: r.words, from: r.from, shares: done ? shares : null, idle: r.at, act: done ? -1 : r.at[S.cand], goal: S.st.pick[S.round] != null ? [r.at[S.st.pick[S.round]]] : [], pick: S.done ? null : r.at, onPick: i => this.choose(r.at.indexOf(i)) });
      const P = plane(4, 425, 200, lv.axes);
      lv.cand.forEach((c, i) => {
        const on = i === S.cand && !done, x = P.X(c.key[0]), y = P.Y(c.key[1]);
        if (on) { const q = r.q, t = A.dot(q, c.key) / A.dot(q, q); sv('line', { class: 'proj', x1: x, y1: y, x2: P.X(q[0] * t), y2: P.Y(q[1] * t) }, svg); }
        const g = sv('g', { class: S.done ? null : 'hit', opacity: on || done ? 1 : 0.55 }, svg), keep = svg; svg = g; arrow(P.cx, P.cy, x, y, 'key', '#00a6d6'); svg = keep;
        const far = c.key[0] > 2, ax = c.key[0] < 0 ? x + 4 : far ? x : x + 16, ay = c.key[1] < 0 ? y + 26 : far ? y - 36 : y, an = far ? 'middle' : 'start';
        sv('text', { class: 'kname', x: ax, y: ay, 'text-anchor': an }, g, c.word); sv('text', { class: 'knum', x: ax, y: ay, dy: '1.2em', 'text-anchor': an }, g, vec(c.key));
        g.addEventListener('click', () => this.choose(i));
      });
      arrow(P.cx, P.cy, P.X(r.q[0]), P.Y(r.q[1]), 'q', '#ec6842');
      const qx = P.X(r.q[0]), qy = P.Y(r.q[1]), lft = r.q[0] < 0; sv('text', { class: 'kname cap--hot', x: qx + (lft ? -16 : 0), y: qy + (lft ? 0 : 30), 'text-anchor': lft ? 'end' : 'middle' }, svg, 'query of “it”'); sv('text', { class: 'knum', x: qx + (lft ? -16 : 0), y: qy + (lft ? 0 : 30), dy: '1.2em', 'text-anchor': lft ? 'end' : 'middle' }, svg, vec(r.q));
      D.legend.innerHTML = '<span style="color:var(--hot)">→ <em>query: it wants</em></span><span style="color:var(--live)">→ <em>key: a word is</em></span>';
      shell.todo(lv.rounds.flatMap((x, i) => { const t = S.st.typed[i].every(v => v != null); return [[`Round ${i + 1}, ${x.say}: score the three words`, t], ['Say who “it” is', S.st.pick[i] != null]]; }));
      shell.stat('#stat1', { label: 'Round', value: `${S.round + 1} / ${lv.rounds.length}` });
      shell.stat('#stat2', { label: 'Slips', value: `${S.slips} / ${lv.slips}`, state: S.slips > 1 ? 'bad' : '' });
      const c = lv.cand[S.cand], q = r.q;
      const line = (cc, i) => `<p class="mathline"><span class="cq">it</span> · <span class="ck">${cc.word}</span> = <b>${typed[i] == null ? '?' : nn(typed[i])}</b></p>`;
      const how = S.round === 0 && S.cand === 0 && !done ? `<p class="mathline"><span class="cq">${nn(q[0])}</span> × <span class="ck">${nn(c.key[0])}</span> + <span class="cq">${nn(q[1])}</span> × <span class="ck">${nn(c.key[1])}</span> = ?</p>` : '';
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') +
        (done ? `<p class="say">Three scores. A high score means the word is what “it” is looking for.${S.round ? ' The keys did not change. Only the query did.' : ''}</p>` : `<p>Multiply the first numbers, multiply the second numbers, add the two.</p><p class="mathline"><span class="cq">query ${vec(q)}</span> · <span class="ck">key ${vec(c.key)}</span></p>${how}`) + lv.cand.map(line).join('');
    },
    tools() {
      const lv = S.lv, done = this.complete();
      if (S.done) { D.tools.innerHTML = ''; return; }
      if (done) {
        D.tools.innerHTML = `<p class="ask">In this sentence, <b>“it”</b> is the …</p>` + seg('Who is it?', lv.cand.map((c, i) => ({ v: i, html: c.word }))); onSeg(D.tools, v => this.choose(+v));
      } else {
        const c = lv.cand[S.cand];
        D.tools.innerHTML = `<form class="calc" autocomplete="off"><label for="ans">it · ${c.word} =</label><input id="ans" type="text" inputmode="text" aria-label="Dot product of it and ${c.word}" placeholder="answer"><button class="btn btn--go" type="submit">Check</button></form>`;
        $('form', D.tools).addEventListener('submit', e => { e.preventDefault(); this.type($('#ans').value); });
      }
    },
    type(raw) {
      const r = PAI.expr.evaluate(raw), lv = S.lv, c = lv.cand[S.cand], want = A.dot(this.cur().q, c.key);
      if (!r.ok) { S.msg = 'Type a number, or a sum such as 2*3 + 1*1.'; PAI.sfx.soft(); render(); say(S.msg); return; }
      if (Math.abs(r.value - want) > 1e-6) { const q = this.cur().q; this.slip(`Not ${nn(r.value)}. ${nn(q[0])} × ${nn(c.key[0])} is ${nn(q[0] * c.key[0])}, and ${nn(q[1])} × ${nn(c.key[1])} is ${nn(q[1] * c.key[1])}. Add them.`); return; }
      S.msg = ''; S.st.typed[S.round][S.cand] = want; PAI.sfx.ok(); say(`${c.word} scores ${want}`);
      const next = S.st.typed[S.round].findIndex(v => v == null); if (next >= 0) S.cand = next;
      refresh(); const f = $('#ans') || $('.seg button', D.tools); if (f) f.focus({ preventScroll: true });
    },
    choose(i) {
      if (S.done || i < 0) return;
      if (!this.complete()) { if (S.st.typed[S.round][i] == null && i !== S.cand) { S.cand = i; S.msg = ''; PAI.sfx.tick(); refresh(); } return; }
      if (S.st.pick[S.round] != null) return;
      const r = this.cur(), lv = S.lv;
      if (i !== r.ans) { this.slip(`“${lv.cand[i].word}” scores ${nn(S.st.typed[S.round][i])}. Another word scores higher.`); return; }
      S.st.pick[S.round] = i; S.msg = ''; PAI.sfx.hole(); shell.banner(lv.cand[i].word, `“it” is the ${lv.cand[i].word}`, 'ok'); render();
      if (S.round + 1 < lv.rounds.length) { const run = shell.lv; S.wait = true; setTimeout(() => { if (shell.lv !== run || S.done || !S.wait) return; S.wait = false; S.round++; S.cand = 0; refresh(); const f = $('#ans'); if (f && !shell.busy()) f.focus({ preventScroll: true }); }, PAI.reduced ? 60 : 1500); }
      else win();
    },
    slip(msg) {
      S.slips++; S.msg = msg; PAI.sfx.bad();
      if (S.slips > S.lv.slips) { S.done = true; refresh(); lose(`More than ${S.lv.slips} slips. The recipe is always the same: first times first, second times second, add.`); return; }
      refresh(); say(msg); const f = $('#ans'); if (f) { f.focus({ preventScroll: true }); f.classList.add('is-shaking'); }
    },
    hint() { if (this.complete()) return 'The query and the winning key point the same way. Which score is highest?'; const q = this.cur().q, c = S.lv.cand[S.cand]; return `${nn(q[0])} × ${nn(c.key[0])} = ${nn(q[0] * c.key[0])} and ${nn(q[1])} × ${nn(c.key[1])} = ${nn(q[1] * c.key[1])}. Add the two.`; },
    stars: () => (S.slips + S.hints === 0 ? 3 : S.slips + S.hints <= 2 ? 2 : 1),
    learn: () => '<b>Same keys, other query, other answer.</b> The cup and the bag never changed. “Big” and “small” changed what “it” was looking for.',
    nums: () => [{ label: 'Scores by hand', value: '6' }, { label: 'Slips', value: S.slips }],
  };

  /* ------------------------------------------------------------ 2: softmax and scaling */
  MODES.soft = {
    enter() { S.round = 0; },
    judge(i) { return S.lv.judge(S.lv.rounds[i].d, S.st.div[i]); },
    known: i => !S.lv.rounds[i].blind || S.revealed,
    render() {
      const lv = S.lv, r = lv.rounds[S.round], div = S.st.div[S.round], j = this.judge(S.round), know = this.known(S.round), raw = lv.scores(r.d), top = Math.max(...raw.map(Math.abs));
      strip({ words: lv.words, from: lv.from, shares: know ? j.p : lv.words.map(() => 1 / 7), hide: !know, goal: lv.want });
      const y0 = 268, rh = 47, sx = 218, sw = 74, px = 388, pw = 176;
      sv('text', { class: 'cap', x: sx, y: y0 - 22, 'text-anchor': 'middle' }, svg, `score ÷ ${nn(div)}`); sv('text', { class: 'cap', x: px, y: y0 - 22 }, svg, 'share after softmax');
      lv.words.forEach((w, i) => {
        const y = y0 + i * rh, want = lv.want.includes(i), v = raw[i] / div, len = v / top * sw;
        sv('text', { class: 'w' + (i === lv.from ? ' w--from' : want ? ' w--goal' : ''), x: 104, y: y + 6, 'font-size': 21, 'text-anchor': 'end' }, svg, w);
        sv('rect', { class: 'track', x: sx - sw, y: y - 11, width: sw * 2, height: 22, rx: 3 }, svg); sv('line', { class: 'pl-axis', x1: sx, y1: y - 14, x2: sx, y2: y + 14 }, svg);
        sv('rect', { class: 'sb' + (want ? ' sb--want' : ''), x: Math.min(sx, sx + len), y: y - 11, width: Math.max(1, Math.abs(len)), height: 22, rx: 3 }, svg);
        sv('text', { class: 'pc', x: sx + sw + 8, y: y + 5 }, svg, nn(v, 1));
        sv('rect', { class: 'track', x: px, y: y - 11, width: pw, height: 22, rx: 3 }, svg);
        if (know) sv('rect', { class: 'pb' + (want ? ' pb--want' : ''), x: px, y: y - 11, width: Math.max(1, j.p[i] * pw), height: 22, rx: 3 }, svg);
        if (want) sv('line', { class: 'needline', x1: px + lv.need * pw, y1: y - 16, x2: px + lv.need * pw, y2: y + 16 }, svg);
        sv('text', { class: 'pc' + (want ? ' pc--ok' : ''), x: px + pw + 10, y: y + 5 }, svg, know ? (want ? pcd(j.p[i]) : pc(j.p[i])) : '?');
      });
      sv('text', { class: 'cap--b', x: 320, y: 618, 'text-anchor': 'middle' }, svg, know ? (j.ok ? `d = ${r.d}: both words are heard` : j.rest > lv.rest ? `d = ${r.d}: too even, everyone mumbles` : `d = ${r.d}: too sharp, one word shouts`) : `d = ${r.d}: blind. Set the divisor, then test`);
      D.legend.innerHTML = '<span style="color:var(--ok)">▮ <em>a word we need</em></span><span style="color:var(--warn)">┆ <em>minimum, 22%</em></span>';
      const oks = lv.rounds.map((_, i) => this.known(i) && this.judge(i).ok);
      shell.todo([[`d = 4: find a divisor that lets both words be heard`, oks[0]], [`d = 16: do it again. What is the rule?`, oks[1]], [`d = 100: use the rule <b>blind</b>, then test`, S.done && oks[2]]]);
      const a = j.p[lv.want[0]], b = j.p[lv.want[1]];
      shell.stat('#stat1', know ? { label: 'Weaker of the two', value: pcd(Math.min(a, b)), frac: Math.min(a, b), goal: lv.need, state: Math.min(a, b) >= lv.need ? 'ok' : 'bad' } : { label: 'Weaker of the two', value: '?', frac: 0, goal: lv.need });
      shell.stat('#stat2', know ? { label: 'All other words', value: pcg(j.rest, lv.rest, true), frac: j.rest, goal: lv.rest, state: j.rest <= lv.rest ? 'ok' : 'bad' } : { label: 'All other words', value: '?', frac: 0, goal: lv.rest });
      const e = raw.map(v => Math.exp(v / div)), sum = e.reduce((x, y) => x + y, 0), k = lv.want[1], big = x => (x >= 1e5 ? x.toExponential(1).replace('e+', ' × 10^') : x >= 100 ? String(Math.round(x)) : x.toFixed(1));
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') + (know
        ? `<p>Raise e to each score, then divide by the total:</p><p class="mathline">“not”: ${nn(raw[k], 1)} ÷ ${nn(div)} = <b>${nn(raw[k] / div, 1)}</b></p><p class="mathline">e^${nn(raw[k] / div, 1)} = <b>${big(e[k])}</b>, all seven add up to <b>${big(sum)}</b></p><p class="mathline">${big(e[k])} ÷ ${big(sum)} = <b>${pc(j.p[k])}</b></p>`
        : `<p>With 100 numbers in every key, the score of “not” is ${nn(raw[k], 1)}. At d = 4 it was ${nn(lv.scores(4)[k], 1)}.</p><p class="say">Your divisors so far: <b>${nn(S.st.div[0])}</b> for d = 4 and <b>${nn(S.st.div[1])}</b> for d = 16. What is it for 100?</p>`);
    },
    tools() {
      const lv = S.lv, oks = lv.rounds.map((_, i) => this.known(i) && this.judge(i).ok);
      D.tools.innerHTML = seg('Size of the keys', lv.rounds.map((r, i) => ({ v: i, on: i === S.round, html: `d = ${r.d}${oks[i] ? ' <span class="ok">✓</span>' : r.blind && !S.revealed ? ' <small>blind</small>' : ''}` }))) + lever('div', '÷', 'divisor', lv.slider, S.st.div[S.round], nn(S.st.div[S.round]));
      onSeg(D.tools, v => { S.round = +v; S.msg = ''; PAI.sfx.tick(); refresh(); const b = $(`.seg [data-v="${v}"]`, D.tools); if (b) b.focus(); });
      const inp = $('#div'); inp.disabled = S.done;
      inp.addEventListener('input', () => { const was = this.known(S.round) && this.judge(S.round).ok; S.st.div[S.round] = +inp.value; $('output', D.tools).textContent = nn(+inp.value); S.msg = ''; const now = this.known(S.round) && this.judge(S.round).ok; if (now && !was) PAI.sfx.ok(); else PAI.sfx.type(); render(); });
      inp.addEventListener('change', () => { const had = document.activeElement === inp; this.tools(); if (had) $('#div').focus(); if (this.known(S.round)) { const p = this.judge(S.round).p; say(S.lv.want.map(i => `${S.lv.words[i]} ${pcd(p[i])}`).join(', ')); } });
    },
    ready() { const bad = [0, 1].filter(i => !this.judge(i).ok); return bad.length ? `First get d = ${S.lv.rounds[bad[0]].d} right: both words above 22%, the rest at most 25%.` : null; },
    onFail() { S.round = 2; const j = this.judge(2); S.msg = `Blind test at d = 100 with divisor ${nn(S.st.div[2])}: ${j.rest > S.lv.rest ? 'too even, the other words drown them out' : 'too sharp, one word takes nearly everything'}. Compare d with the divisor that worked: 4 → 2, 16 → 4, 100 → ?`; },
    onOk() { S.round = 2; },
    hint: () => 'A good divisor for d = 4 is 2, and for d = 16 it is 4. Try taking the square root.',
    reset() { S.round = 0; },
    learn: () => '<b>You found √d.</b> Adding up d products makes scores spread out like √d, so dividing by √d keeps the choice equally sharp at any size. That is the √d in the attention formula.',
    nums: () => S.lv.rounds.map((r, i) => ({ label: `d = ${r.d}`, value: '÷ ' + nn(S.st.div[i]) })),
  };

  /* ------------------------------------------------------------ 3: aim the query */
  MODES.aim = {
    focusable: 'Key plane. The orange arrow is the query. Arrow keys move its tip, with Shift for bigger steps.', drag: 'is-drag',
    enter() { S.focus = 0; },
    render() {
      const lv = S.lv, s = lv.sentences[S.focus], q = S.st.q, sh = lv.share(S.focus, q), all = [...sh, null];
      strip({ words: s.words, from: s.words.length - 1, shares: all, goal: [s.t] });
      const P = (this.P = plane(3.2, 425, 204, lv.axes));
      sv('circle', { class: 'reach', cx: P.cx, cy: P.cy, r: lv.reach * P.k }, svg);
      const shown = lv.sentences.map((x, k) => ({ x, k })).filter(o => !o.x.hidden || S.revealed);
      shown.filter(o => o.k !== S.focus).forEach(o => o.x.keys.forEach((k, i) => { sv('circle', { class: 'kdot kdot--dim' + (i === o.x.t ? ' kdot--goal' : ''), cx: P.X(k[0]), cy: P.Y(k[1]), r: 6 }, svg); }));
      if (S.ghost) sv('line', { class: 'ghost', x1: P.cx, y1: P.cy, x2: P.X(S.ghost[0]), y2: P.Y(S.ghost[1]) }, svg);
      const qx = P.X(q[0]), qy = P.Y(q[1]);
      arrow(P.cx, P.cy, qx, qy, 'q', null);
      const seen = {};
      s.keys.forEach((k, i) => {
        const id = k.join(), x = P.X(k[0]), y = P.Y(k[1]); if (seen[id]) return; seen[id] = 1;
        const names = [...new Set(s.keys.map((kk, m) => (kk.join() === id ? s.words[m].toLowerCase() : null)).filter(Boolean))].join(' / ');
        sv('circle', { class: 'kdot' + (i === s.t ? ' kdot--goal' : ''), cx: x, cy: y, r: 6 + 9 * sh[i] }, svg);
        const rt = x > 440; sv('text', { class: 'kname', x: x + (rt ? -14 : 14), y: y - 9, 'text-anchor': rt ? 'end' : 'start' }, svg, i === 0 ? s.words[0] : names);
      });
      sv('circle', { class: 'qring', cx: qx, cy: qy, r: 20 }, svg); sv('circle', { class: 'qh', cx: qx, cy: qy, r: 10 }, svg);
      D.legend.innerHTML = '<span style="color:var(--hot)">● <em>query: drag it</em></span><span style="color:var(--live)">● <em>keys</em></span><span style="color:var(--ok)">● <em>the real subject</em></span>';
      const c = lv.check(S.st), len = Math.hypot(q[0], q[1]);
      sentenceList(lv, lv.sentences, c.p, x => x.words, (x, i) => (i === x.t ? 't' : i === x.words.length - 1 ? 'f' : ''));
      shell.todo([['Drag the arrow until all three sentences reach <b>65%</b>', c.shown], ['Test it on two hidden sentences', S.done && c.ok]]);
      const w = Math.min(...c.p.slice(0, 3));
      shell.stat('#stat1', { label: 'Worst of the three', value: pcd(w), frac: w, goal: lv.need, state: w >= lv.need ? 'ok' : '' });
      shell.stat('#stat2', { label: 'Arrow length', value: nn(len, 1), frac: len / lv.reach });
      const order = s.keys.map((_, i) => i).sort((a, b) => sh[b] - sh[a]).slice(0, 3);
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') + `<p class="mathline"><span class="cq">query ${vec(q)}</span></p>` + order.map(i => { const k = s.keys[i]; return `<p class="mathline">${esc(s.words[i])} <span class="ck">${vec(k)}</span>: score ${nn(A.dot(q, k), 1)} → <b>${pc(sh[i])}</b></p>`; }).join('') + '<p class="gloss">Scores are divided by √2 here, because d = 2.</p>';
    },
    move(q) { const r = Math.hypot(q[0], q[1]), R = S.lv.reach, k = r > R ? R / r : 1, was = S.lv.check(S.st).shown; S.st.q = q.map(v => +(v * k).toFixed(2)); S.msg = ''; S.ghost = null; const now = S.lv.check(S.st).shown; if (now && !was) { PAI.sfx.ok(); say('All three sentences pass. Test it.'); } render(); if (!now) sayWorst(); },
    pointer(p, first) { if (first) this.off = p.y < 215; if (!this.off) this.move(this.P.world(p.x, p.y)); },      // a press on the sentence above the plane is not an aim
    key(e) { const d = e.shiftKey ? 0.5 : 0.1, v = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key]; if (!v) return false; this.move([S.st.q[0] + v[0], S.st.q[1] + v[1]]); PAI.sfx.type(); return true; },
    ready: () => (S.lv.check(S.st).shown ? null : 'First get all three sentences to 65%.'),
    onFail() { const c = S.lv.check(S.st), k = c.p.findIndex(v => v < S.lv.need); S.focus = k; S.msg = `Hidden sentence: “${S.lv.sentences[k].words[S.lv.sentences[k].t]}” only gets ${pcd(c.p[k])}. Aim at every plural noun, not just the ones you saw, and use the length of the arrow.`; },
    next: () => cycle(S.lv.sentences.length),
    hint() { S.ghost = [1.5, 1.7]; return 'Up is plural, right is noun. Aim between them, up and to the right, and make the arrow long.'; },
    learn: () => '<b>One way of asking, any sentence.</b> The query does not know “keys” or “cats”. It asks for a direction, plural and noun, and every sentence answers. The length of the arrow set how sure it was.',
    nums: () => [{ label: 'Worst sentence', value: pcd(Math.min(...S.lv.check(S.st).p)) }, { label: 'Your query', value: vec(S.st.q) }],
  };

  /* ------------------------------------------------------------ 4: word order */
  MODES.clock = {
    focusable: 'A clock face. Every word sits at the hour of its place in the sentence. Left and right turn the hand, up and down change its strength.', drag: 'is-drag',
    enter() { S.focus = 0; },
    render() {
      const lv = S.lv, s = lv.sentences[S.focus], st = S.st, sc = lv.scores(S.focus, st), sh = A.softmax(sc), n = s.words.length;
      strip({ words: s.words, from: s.from, shares: sh, goal: [s.t] });
      const cx = 320, cy = 428, R = 128, at = (i, r) => [cx + r * Math.sin(i * lv.step), cy - r * Math.cos(i * lv.step)], hand = s.from * lv.step + st.d * Math.PI / 180;
      sv('circle', { class: 'dial', cx, cy, r: R }, svg);
      for (let i = 0; i < 8; i++) { const [a, b] = at(i, R - 11), [c, d] = at(i, R); sv('line', { class: 'tickm', x1: a, y1: b, x2: c, y2: d, opacity: i < n ? 1 : 0.35 }, svg); }
      /* where the hand gives extra: the lobe of cos around it, as large as the clock is strong */
      if (st.s > 0) { let d = `M${cx} ${cy}`; const L = R * (0.25 + 0.7 * st.s / lv.slider.s.max); for (let k = -90; k <= 90; k += 6) { const a = hand + k * Math.PI / 180, r = L * Math.cos(k * Math.PI / 180); d += ` L${(cx + r * Math.sin(a)).toFixed(1)} ${(cy - r * Math.cos(a)).toFixed(1)}`; } sv('path', { class: 'lobe', d: d + ' Z' }, svg); }
      if (S.ghost != null) { const a = s.from * lv.step + S.ghost * Math.PI / 180; sv('line', { class: 'ghost', x1: cx, y1: cy, x2: cx + (R - 6) * Math.sin(a), y2: cy - (R - 6) * Math.cos(a) }, svg); }
      const hx = cx + (R - 18) * Math.sin(hand), hy = cy - (R - 18) * Math.cos(hand);
      const ln = sv('line', { class: 'q', x1: cx, y1: cy, x2: hx, y2: hy, 'stroke-width': 3 }, svg); if (!st.s) ln.setAttribute('stroke-dasharray', '2 9');
      sv('circle', { class: 'qh', cx: hx, cy: hy, r: 10, opacity: st.s ? 1 : 0.6 }, svg); sv('circle', { cx, cy, r: 6, fill: '#ec6842' }, svg);
      s.words.forEach((w, i) => {
        const [x, y] = at(i, R), sin = Math.sin(i * lv.step), a = sin > 0.3 ? 'start' : sin < -0.3 ? 'end' : 'middle', tx = x + (a === 'start' ? 20 : a === 'end' ? -20 : 0), ty = y + (a !== 'middle' ? 0 : Math.cos(i * lv.step) > 0 ? -36 : 34);
        sv('circle', { class: i === s.from ? 'qh' : 'kdot' + (i === s.t ? ' kdot--goal' : ''), cx: x, cy: y, r: i === s.from ? 9 : 6 + 9 * sh[i] }, svg);
        sv('text', { class: 'kname' + (i === s.from ? ' cap--hot' : ''), x: tx, y: ty, 'text-anchor': a }, svg, w);
        const b = sc[i] - s.c[i]; sv('text', { class: 'knum', x: tx, y: ty, dy: '1.2em', 'text-anchor': a }, svg, `${nn(s.c[i])} ${b < -0.05 ? '−' : '+'} ${Math.abs(b).toFixed(1)}`);
      });
      D.legend.innerHTML = '<span style="color:var(--hot)">● <em>“bites”: drag its hand</em></span><span style="color:var(--ok)">● <em>who bites</em></span><span><em>numbers: meaning + clock</em></span>';
      S.seen = S.seen || {}; if (st.s === 0) S.seen[S.focus] = true;
      const c = lv.check(st); sentenceList(lv, lv.sentences, c.p, x => x.words, (x, i) => (i === x.t ? 't' : i === x.from ? 'f' : ''));
      shell.todo([['Compare the first two headlines with the clock at 0', c.shown || (S.seen[0] && S.seen[1])], ['Turn the clock up and aim the hand until all three pass', c.shown], ['Test it on a longer, hidden sentence', S.done && c.ok]]);
      const w = Math.min(...c.p.slice(0, 3));
      shell.stat('#stat1', { label: 'Worst of the three', value: pcd(w), frac: w, goal: lv.need, state: w >= lv.need ? 'ok' : '' });
      const rel = st.d / 45; shell.stat('#stat2', { label: 'The hand points', value: Math.abs(rel) < 0.05 ? 'at itself' : `${nn(Math.abs(rel), 1)} ${rel < 0 ? 'back' : 'ahead'}`, sub: 'counted in words' });
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') + (st.s === 0 ? '<p class="say">With the clock at 0, only meaning counts. “dog bites man” and “man bites dog” give exactly the same scores.</p>' : '') +
        `<p class="mathline">score = meaning + ${nn(st.s)} × cos(angle)</p>` + s.words.map((x, i) => (i === s.from ? '' : `<p class="mathline">${esc(x)}: ${nn(s.c[i])} ${sc[i] - s.c[i] < -0.05 ? '−' : '+'} ${Math.abs(sc[i] - s.c[i]).toFixed(1)} = ${nn(sc[i], 1)} → <b>${pc(sh[i])}</b></p>`)).join('');
    },
    tools() {
      const lv = S.lv; D.tools.innerHTML = lever('ls', 'Clock', 'strength', lv.slider.s, S.st.s, nn(S.st.s)) + lever('ld', 'Hand', 'angle', lv.slider.d, S.st.d, nn(S.st.d) + '°');
      $('#ls').disabled = $('#ld').disabled = S.done;
      $('#ls').addEventListener('input', e => this.move(+e.target.value, S.st.d)); $('#ld').addEventListener('input', e => this.move(S.st.s, +e.target.value));
    },
    move(s, d) {
      const L = S.lv.slider, was = S.lv.check(S.st).shown; while (d < -180) d += 360; while (d > 175) d -= 360;
      S.st.s = clamp(s, L.s.min, L.s.max); S.st.d = Math.round(d / 5) * 5; S.msg = ''; S.ghost = null;
      $('#ls').value = S.st.s; $('#ld').value = S.st.d; const o = $$('output', D.tools); o[0].textContent = nn(S.st.s); o[1].textContent = nn(S.st.d) + '°';
      const now = S.lv.check(S.st).shown; if (now && !was) { PAI.sfx.ok(); say('All three sentences pass. Test it.'); } render(); if (!now) sayWorst();
    },
    pointer(p) { const x = p.x - 320, y = 428 - p.y; if (Math.hypot(x, y) < 14 || p.y < 215) return; const s = S.lv.sentences[S.focus]; this.move(S.st.s, Math.atan2(x, y) * 180 / Math.PI - s.from * 45); },
    key(e) { const v = { ArrowLeft: [0, -5], ArrowRight: [0, 5], ArrowUp: [0.25, 0], ArrowDown: [-0.25, 0] }[e.key]; if (!v) return false; const m = e.shiftKey ? 4 : 1; this.move(S.st.s + v[0] * m, S.st.d + v[1] * m); PAI.sfx.type(); return true; },
    ready: () => (S.lv.check(S.st).shown ? null : 'First get all three sentences to 75%.'),
    onFail() { S.focus = 3; S.msg = `In the longer sentence “dog” only gets ${pcd(S.lv.check(S.st).p[3])}. The one who bites is not always the word right before. Aim between one and two words back.`; },
    next: () => cycle(S.lv.sentences.length),
    hint() { S.ghost = -65; return 'The one who bites comes before the verb. Point the hand between one and two words back, and give the clock a strength of about 4.'; },
    learn: () => '<b>Meaning plus place.</b> Without the clock, both headlines were the same bag of words. The hand is measured from the verb itself, so one setting works wherever the verb stands.',
    nums: () => [{ label: 'Worst sentence', value: pcd(Math.min(...S.lv.check(S.st).p)) }, { label: 'Strength', value: nn(S.st.s) }, { label: 'Hand', value: nn(S.st.d) + '°' }],
  };

  /* ------------------------------------------------------------ 5: the causal mask */
  MODES.mask = {
    focusable: 'A grid of six words by six words. Arrow keys move between cells, Space blocks or opens a cell.', drag: 'is-paint',
    enter() { S.cur = [0, 1]; S.leakRow = -1; S.kb = false; },
    render() {
      const lv = S.lv, w = lv.words, st = S.st, shares = A.maskedShares(lv.scores, st.blocked, st.how), f = S.cur[0], sums = shares.map(r => r.reduce((a, b) => a + b, 0));
      const G = (this.G = grid({ words: w, shares, row: f, blocked: st.blocked, all: true, y: 104, size: 318 }));
      sv('text', { class: 'cap', x: 612, y: 92, 'text-anchor': 'end' }, svg, 'sum');
      sums.forEach((v, i) => { const ok = Math.abs(v - 1) < 0.005; sv('text', { class: 'pc ' + (ok ? 'pc--ok' : 'cap--bad'), x: 628, y: G.Y(i) + G.c / 2 + 5, 'text-anchor': 'end', style: ok ? null : 'fill:var(--bad)' }, svg, pc(v)); });
      sv('text', { class: 'cap cap--hot', x: 140, y: 92 }, svg, 'looks ↓');
      if (S.leakRow >= 0) sv('rect', { class: 'bad-cell', x: G.x0 - 1, y: G.Y(S.leakRow), width: G.size + 2, height: G.c, rx: 5 }, svg);
      if (S.kb) sv('rect', { class: 'cursor', x: G.X(S.cur[1]) + 2, y: G.Y(f) + 2, width: G.c - 4, height: G.c - 4, rx: 4 }, svg);
      const sees = w.filter((_, j) => !st.blocked[f][j]);
      sv('text', { class: 'cap', x: 320, y: 482, 'text-anchor': 'middle' }, svg, `the ${ord(f + 1)} row: the text so far is`);
      sv('text', { class: 'cap--b', x: 320, y: 512, 'text-anchor': 'middle', style: 'font-size:25px' }, svg, `“${w.slice(0, f + 1).join(' ')} …”`);
      sv('text', { class: 'cap', x: 320, y: 552, 'text-anchor': 'middle' }, svg, 'guess the next word while looking at');
      sv('text', { class: 'cap--b cap--live', x: 320, y: 582, 'text-anchor': 'middle', style: 'font-size:21px' }, svg, sees.length ? sees.join(' · ') : 'nothing at all');
      D.legend.innerHTML = '<span style="color:var(--live)">▮ <em>share a word gets, in %</em></span><span>▨ <em>blocked</em></span>';
      const nb = st.blocked.flat().filter(Boolean).length, full = sums.filter(v => Math.abs(v - 1) < 0.005).length;
      shell.todo([['Read a row: which cells give the next word away?', nb > 0], ['Block them in every row', S.done && lv.check(st).ok], ['Choose <b>how</b> to block, so every row still adds up', nb > 0 && full === 6], ['Test your mask', S.done && lv.check(st).ok]]);
      shell.stat('#stat1', { label: 'Cells blocked', value: `${nb} / 36`, frac: nb / 36 });
      shell.stat('#stat2', { label: 'Rows at 100%', value: `${full} / 6`, frac: full / 6, state: full === 6 ? 'ok' : 'bad' });
      const sc = lv.scores[f], before = st.how === 'before';
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') + `<p>Row <b>“${w[f]}”</b> (${ord(f + 1)}), scores into softmax:</p><p class="mathline">${sc.map((v, j) => (st.blocked[f][j] && before ? '<b>−∞</b>' : nn(v, 1))).join(' &nbsp;')}</p><p>Shares${before ? '' : ', then the blocked ones erased'}:</p><p class="mathline">${shares[f].map(v => pc(v)).join(' &nbsp;')} = <b class="${Math.abs(sums[f] - 1) < 0.005 ? 'is-ok' : 'is-bad'}">${pc(sums[f])}</b></p>` +
        (before ? '<p class="gloss">e to the power −∞ is 0, so a blocked word gets nothing and the others share it out.</p>' : '');
    },
    tools() { D.tools.innerHTML = seg('How to block a cell', [{ v: 'after', on: S.st.how === 'after', html: 'Erase share after', off: S.done }, { v: 'before', on: S.st.how === 'before', html: 'Score −∞ before', off: S.done }]); onSeg(D.tools, v => { S.st.how = v; S.msg = ''; PAI.sfx.flip(); refresh(); $(`.seg [data-v="${v}"]`, D.tools).focus(); }); },
    paint(c, first) { if (!c) return; S.kb = false; const [i, j] = c; if (first) this.to = !S.st.blocked[i][j]; if (S.st.blocked[i][j] === this.to && S.cur[0] === i) return; const ch = S.st.blocked[i][j] !== this.to; S.st.blocked[i][j] = this.to; S.cur = [i, j]; S.msg = ''; S.leakRow = -1; if (ch) PAI.sfx[this.to ? 'flip' : 'tick'](); render(); },
    pointer(p, first) { this.paint(this.G.cell(p.x, p.y), first); },
    hover(p) { const i = this.G.rowAt(p.y); if (i != null && i !== S.cur[0]) { S.cur = [i, S.cur[1]]; S.kb = false; render(); } },
    key(e) {
      const v = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (v) { S.kb = true; S.cur = [clamp(S.cur[0] + v[0], 0, 5), clamp(S.cur[1] + v[1], 0, 5)]; render(); }
      else if (e.key === ' ') { const [i, j] = S.cur; this.paint([i, j], true); S.kb = true; render(); }
      else return false;
      const [i, j] = S.cur; say(`Row ${i + 1}, ${S.lv.words[i]}, looking at word ${j + 1}, ${S.lv.words[j]}: ${S.st.blocked[i][j] ? 'blocked' : 'open'}`); return true;
    },
    ready: () => (S.st.blocked.flat().some(Boolean) ? null : 'Nothing is blocked yet. Click the cells that give the answer away.'),
    onFail() {
      const c = S.lv.check(S.st), w = S.lv.words, k = c.rows.findIndex(r => r.leaks), m = c.rows.findIndex(r => r.lost);
      if (k >= 0) { S.leakRow = k; S.cur = [k, S.cur[1]]; S.msg = `Still leaking. In row ${k + 1}, “${w.slice(0, k + 1).join(' ')} …” can look at a word that has not been written yet.`; }
      else if (m >= 0) { S.leakRow = m; S.cur = [m, S.cur[1]]; S.msg = `No leaks, but row ${m + 1} lost a word it was allowed to use. A word may look at itself and at everything before it.`; }
      else S.msg = 'The right cells are blocked, but the rows no longer add up to 100%. Erasing after softmax throws shares away. Block before it.';
    },
    hint: () => 'In the first row only “the” has been written, so the five cells to its right must go. In the second row, four. Keep the diagonal: a word may look at itself.',
    learn: () => '<b>A triangle, set before softmax.</b> Every word sees itself and the past. Because the blocked scores are −∞, softmax shares everything out among the words that are left.',
    nums: () => [{ label: 'Blocked', value: '15' }, { label: 'Leaks', value: '0' }, { label: 'Every row', value: '100%' }],
  };

  /* ------------------------------------------------------------ 6: two heads in a row */
  MODES.heads = {
    noStats: true,
    enter() { S.focus = 0; S.moves = 0; },
    render() {
      const lv = S.lv, t = lv.texts[S.focus], w = t.words, n = w.length, r = lv.run(S.focus, S.st), last = n - 1, rh = 62, y0 = 66, Y = i => y0 + i * rh, wx = 172, nx = 326;
      sv('text', { class: 'cap cap--live', x: 24, y: 26 }, svg, 'HEAD 1'); sv('text', { class: 'cap', x: wx, y: 26 }, svg, 'text'); sv('text', { class: 'cap', x: nx, y: 26, 'text-anchor': 'middle', style: 'fill:var(--warn)' }, svg, 'its note'); sv('text', { class: 'cap cap--hot', x: 616, y: 26, 'text-anchor': 'end' }, svg, 'HEAD 2');
      r.one.pay.forEach((row, i) => row.forEach((p, j) => {
        if (p < 0.12 || i === 0) return; const h = Math.min(130, 34 + Math.abs(i - j) * rh * 0.55), a = Y(i) - 4, b = Y(j) + (i === j ? 9 : 5);
        sv('path', { class: 'arc', d: i === j ? `M${wx - 12} ${Y(i) - 9} C${wx - 60} ${Y(i) - 20} ${wx - 60} ${Y(i) + 20} ${wx - 12} ${b}` : `M${wx - 12} ${a} C${wx - 12 - h} ${a} ${wx - 12 - h} ${b} ${wx - 12} ${b}`, 'stroke-width': (1 + 5 * p).toFixed(1), opacity: (0.2 + 0.6 * p).toFixed(2) }, svg);
      }));
      const x2 = 390;
      r.shares.forEach((p, j) => {
        if (p < 0.02) return; const h = Math.min(170, 44 + (last - j) * rh * 0.34), d = j === last ? `M${x2} ${Y(j) - 8} C${x2 + 50} ${Y(j) - 24} ${x2 + 50} ${Y(j) + 16} ${x2} ${Y(j) + 8}` : `M${x2} ${Y(last)} C${x2 + h} ${Y(last)} ${x2 + h} ${Y(j)} ${x2} ${Y(j)}`;
        sv('path', { class: 'arc arc--two', d, 'stroke-width': (1.5 + 13 * p).toFixed(1), opacity: (0.3 + 0.7 * p).toFixed(2) }, svg); if (p > 0.3) sv('path', { class: 'arcflow', d }, svg);
      });
      w.forEach((x, i) => {
        const y = Y(i), note = r.one.notes[i], st = S.st, used = (i === last && true) || r.shares[i] > 0.3;
        if (i === last) sv('rect', { class: 'wbox wbox--from', x: wx - 8, y: y - 22, width: 92, height: 42, rx: 7 }, svg);
        else if (r.shares[i] > 0.3) sv('rect', { class: 'wbox wbox--act', x: wx - 8, y: y - 22, width: 92, height: 42, rx: 7 }, svg);
        sv('text', { class: 'w' + (i === 0 ? ' w--start' : i === last ? ' w--from' : used ? ' w--goal' : ''), x: wx, y: y + 7, 'font-size': i === 0 ? 17 : 24 }, svg, x);
        sv('rect', { class: 'noteb' + (note == null ? ' noteb--none' : ''), x: nx - 48, y: y - 17, width: 96, height: 33, rx: 4 }, svg); sv('text', { class: 'notet' + (note == null ? ' notet--none' : ''), x: nx, y: y + 5 }, svg, note == null ? 'smeared' : note);
      });
      const top = r.ranked[0], ok = r.p(t.next) >= lv.need, ay = Y(last) + 50;
      sv('rect', { class: 'ansb ' + (ok ? 'ansb--ok' : 'ansb--bad'), x: 410, y: ay - 26, width: 210, height: 58, rx: 8 }, svg);
      sv('text', { class: 'cap', x: 424, y: ay - 6 }, svg, 'next word:'); sv('text', { class: 'cap--b ' + (ok ? 'cap--ok' : 'cap--bad'), x: 424, y: ay + 20, style: 'font-size:22px' }, svg, `${top && top.p > 0.2 ? top.word : 'no idea'} ${top && top.p > 0.2 ? pc(top.p) : ''} ${ok ? '✓' : ''}`);
      sv('text', { class: 'cap', x: 396, y: ay + 8, 'text-anchor': 'end' }, svg, `“… ${w[last]}” →`);
      D.legend.innerHTML = '';
      const c = lv.check(S.st), O = lv.wires, sel = o => `<div class="wire${o.head === 1 ? ' wire--all' : ''}"><span class="wire__l${o.head === 1 ? ' sr-only' : ''}" id="wl-${o.k}">${o.label}</span><div class="opts" role="radiogroup" aria-labelledby="wl-${o.k}">${o.opts.map(([v, l]) => `<button class="opt" type="button" role="radio" data-w="${o.k}" data-v="${v}" aria-checked="${S.st[o.k] === v}"${S.done ? ' disabled' : ''}>${l}</button>`).join('')}</div></div>`;
      const act = document.activeElement && document.activeElement.dataset ? [document.activeElement.dataset.w, document.activeElement.dataset.v] : [];
      D.panel.innerHTML = `<div class="wires"><h3>Head 1 <small>each word notes what it sees at …</small></h3>${sel(O[0])}</div><div class="wires wires--2"><h3>Head 2 <small>guesses the next word</small></h3>${O.slice(1).map(sel).join('')}</div>`;
      $$('.opt', D.panel).forEach(b => b.addEventListener('click', () => this.wire(b.dataset.w, b.dataset.v)));
      if (act[0]) { const b = $(`.opt[data-w="${act[0]}"][data-v="${act[1]}"]`, D.panel); if (b) b.focus({ preventScroll: true }); }
      shell.todo([[`Make the text about Mia end in <b>Quill</b>`, c.p[0] >= lv.need], ['The same wiring must turn “red” into <b>fox</b>', c.p[1] >= lv.need], ['Test it on words nobody has ever seen', S.done && c.ok]]);
      const st = S.st, found = r.shares.map((p, i) => (p > 0.2 ? `“${w[i]}” (${ord(i)} word)` : null)).filter(Boolean);
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') + `<p>The last word, <b class="cq">${esc(w[last])}</b>, asks: “${r.ask == null ? '<i>its note is smeared, so it asks nothing</i>' : `which ${st.key === 'word' ? 'word is' : 'note says'} <b>${esc(r.ask)}</b>?`}”</p><p>Head 2 finds: ${found.length ? found.join(' and ') : '<b>nothing clear</b>, so it spreads out over everything'}.</p><p class="say">It copies the ${st.value === 'word' ? 'word' : 'note'}: <b>${top && top.p > 0.2 ? esc(top.word) : 'a blur'}</b>.${ok ? '' : ` We want <b>${esc(t.next)}</b>.`}</p>`;
    },
    wire(k, v) { if (S.done || S.st[k] === v) return; const was = S.lv.check(S.st).shown; S.st[k] = v; S.moves++; S.msg = ''; const now = S.lv.check(S.st).shown; PAI.sfx[now && !was ? 'hole' : 'slap'](); if (now && !was) shell.banner('It copies', 'both texts continue correctly', 'ok'); render(); this.tools(); say($('.say', D.inspect).textContent); const b = $(`.opt[data-w="${k}"][data-v="${v}"]`, D.panel); if (b) b.focus({ preventScroll: true }); },
    tools() { const lv = S.lv; D.tools.innerHTML = seg('Which text', lv.texts.map((t, i) => ({ v: i, on: i === S.focus, off: t.hidden && !S.revealed, html: t.hidden && !S.revealed ? 'hidden' : esc(`${t.words[t.words.length - 1]} → ${t.next}`) + (lv.run(i, S.st).p(t.next) >= lv.need ? ' <span class="ok">✓</span>' : '') }))); onSeg(D.tools, v => { S.focus = +v; PAI.sfx.tick(); refresh(); $(`.seg [data-v="${v}"]`, D.tools).focus(); }); },
    ready: () => (S.lv.check(S.st).shown ? null : 'First make both visible texts continue correctly.'),
    onOk() { S.focus = 2; }, onFail() { S.focus = 2; S.msg = 'It fails on the invented words.'; },
    next() { cycle(S.lv.texts.length); this.tools(); },
    hint: () => 'You want to land on “Quill”, and what is special about Quill is the word before it. So let head 1 write that on the note, and let head 2 search the notes.',
    stars: () => 3 - (S.hints ? 1 : 0) - (S.moves > 12 || S.tests > 1 ? 1 : 0),
    learn: () => '<b>Two simple heads, one clever trick.</b> Head 1 noted the word before. Head 2 looked for “my word” among the notes and landed one place later. It works on invented words, because it follows a pattern, not a vocabulary.',
    nums: () => [{ label: 'zib mok tarn →', value: 'olu' }, { label: 'Switches flipped', value: S.moves }],
  };

  /* ------------------------------------------------------------ 7: real heads */
  MODES.real = {
    noStats: true,
    focusable: 'A grid of attention shares from GPT-2. Up and down choose the word that is looking, left and right choose the head.',
    enter() { S.head = 0; S.focus = 0; S.row = 8; },
    letter: i => 'ABCDE'[i],
    render() {
      const lv = S.lv, t = lv.data.sentences[S.focus], n = t.words.length, rows = t.heads[S.head]; S.row = Math.min(S.row, n - 1);
      const shares = rows.map(r => Array.from({ length: n }, (_, j) => (j < r.length ? r[j] / 100 : null)));
      const G = (this.G = grid({ words: t.words, shares, row: S.row, y: 124, size: 368 }));
      const f = S.row, best = topOf(rows[f]);
      sv('text', { class: 'cap--b', x: 22, y: 40, style: 'font-size:24px' }, svg, `Head ${this.letter(S.head)}${S.done ? ` = layer ${lv.data.heads[S.head][0]}, head ${lv.data.heads[S.head][1]}` : ''}`);
      sv('text', { class: 'cap cap--hot', x: 140, y: 110 }, svg, 'looks ↓');
      sv('text', { class: 'cap', x: 320, y: 542, 'text-anchor': 'middle' }, svg, `the ${ord(f + 1)} word, “${t.words[f]}”, looks mostly at`);
      sv('text', { class: 'cap--b cap--live', x: 320, y: 576, 'text-anchor': 'middle', style: 'font-size:26px' }, svg, `“${t.words[best]}”, the ${ord(best + 1)} word: ${rows[f][best]}%`);
      D.legend.innerHTML = '<span style="color:var(--live)">▮ <em>brighter = larger share</em></span><span><em>dark = later words</em></span>';
      S.seenT = S.seenT || new Set(); S.seenT.add(S.focus); S.seenH = S.seenH || new Set(); S.seenH.add(S.head);
      const st = S.st.job, setN = st.filter(Boolean).length;
      const act = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.j : null;
      D.panel.innerHTML = `<p class="ask"><b>Head ${this.letter(S.head)}</b> looks at …</p><div class="jobs" role="radiogroup" aria-label="The job of head ${this.letter(S.head)}">${lv.jobs.map(j => { const k = st.indexOf(j.k), mine = k === S.head; return `<button class="job" type="button" role="radio" data-j="${j.k}" aria-checked="${mine}"${S.done ? ' disabled' : ''}><i aria-hidden="true"></i><span>${j.label}</span>${k >= 0 && !mine ? `<em>${this.letter(k)}</em>` : '<span></span>'}</button>`; }).join('')}</div>`;
      $$('.job', D.panel).forEach(b => b.addEventListener('click', () => this.give(b.dataset.j)));
      if (act) { const b = $(`.job[data-j="${act}"]`, D.panel); if (b) b.focus({ preventScroll: true }); }
      shell.todo([['Look at all five heads on the first text', S.seenH && S.seenH.size === 5], ['Find a text that <b>separates</b> the look-alikes', S.seenT && S.seenT.size > 1], [`Give every head a different job (${setN} of 5), then test`, S.done && lv.check(S.st).ok]]);
      
      const again = t.words.slice(0, f).lastIndexOf(t.words[f]);
      D.inspect.innerHTML = (S.msg ? `<p class="is-bad">${S.msg}</p>` : '') + `<p><b class="cq">${esc(t.words[f])}</b> (${ord(f + 1)}) gives: ${rows[f].map((v, j) => ({ v, j })).filter(o => o.v >= 3).sort((a, b) => b.v - a.v).slice(0, 4).map(o => `<b>${esc(t.words[o.j])}</b> (${ord(o.j + 1)}) ${o.v}%`).join(', ')}.</p>` +
        (again >= 0 ? `<p>“${esc(t.words[f])}” stood here before, as the ${ord(again + 1)} word. After it came “${esc(t.words[again + 1])}”.</p>` : `<p>“${esc(t.words[f])}” has not appeared before in this text.</p>`);
    },
    tools() {
      const lv = S.lv;
      D.tools.innerHTML = `<div data-g="t">${seg('Text', lv.data.sentences.map((t, i) => ({ v: i, on: i === S.focus, html: ['Letter', 'Anna', 'Word list'][i], title: esc(t.words.join(' ')) })))}</div><div data-g="h">${seg('Head', lv.truth.map((_, i) => ({ v: i, on: i === S.head, html: `${this.letter(i)}${S.st.job[i] ? ' <span class="ok" aria-label="has a job">✓</span>' : ''}`, title: 'Head ' + this.letter(i) })))}</div>`;
      onSeg($('[data-g="t"]'), v => { S.focus = +v; S.row = 8; PAI.sfx.tick(); refresh(); $(`[data-g="t"] [data-v="${v}"]`).focus(); });
      onSeg($('[data-g="h"]'), v => { S.head = +v; S.msg = ''; PAI.sfx.pulse(+v); refresh(); $(`[data-g="h"] [data-v="${v}"]`).focus(); });
    },
    give(j) { if (S.done) return; const st = S.st.job, k = st.indexOf(j); if (k === S.head) st[k] = null; else { if (k >= 0) st[k] = null; st[S.head] = j; } S.msg = ''; PAI.sfx.stamp(); render(); this.tools(); const b = $(`.job[data-j="${j}"]`, D.panel); if (b) b.focus({ preventScroll: true }); },
    hover(p) { const i = this.G.rowAt(p.y); if (i != null && i < S.lv.data.sentences[S.focus].words.length && i !== S.row) { S.row = i; render(); } },
    pointer(p) { this.hover(p); },
    key(e) {
      const n = S.lv.data.sentences[S.focus].words.length;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { S.row = clamp(S.row + (e.key === 'ArrowUp' ? -1 : 1), 0, n - 1); render(); const t = S.lv.data.sentences[S.focus], r = t.heads[S.head][S.row], b = topOf(r); say(`Word ${S.row + 1}, ${t.words[S.row]}, looks at word ${b + 1}, ${t.words[b]}, ${r[b]} percent`); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { S.head = (S.head + (e.key === 'ArrowLeft' ? 4 : 1)) % 5; PAI.sfx.pulse(S.head); refresh(); say('Head ' + this.letter(S.head)); }
      else return false; return true;
    },
    ready: () => (S.st.job.every(Boolean) ? null : `Give every head a job first. ${S.st.job.filter(j => !j).length} still to go.`),
    onFail() { S.msg = `${S.lv.check(S.st).right} of 5 are right. ${S.seenT.size < 2 ? 'You only looked at one text. Two heads can look the same on it and still do different jobs.' : 'Look at a word that appears for the second time.'}`; },
    next() { S.focus = (S.focus + 1) % 3; PAI.sfx.tick(); refresh(); },
    hint() { S.focus = 2; S.row = 8; refresh(); return 'The word list says everything twice. Go to the second “cloud” and compare the heads: the word after the first cloud was “mirror”.'; },
    learn: () => '<b>Look-alikes.</b> On the letter, two heads both stare at the first word and two both look at themselves. Only a repeated word shows which one is searching. The text you test on decides what you can see.',
    nums: () => [{ label: 'Heads identified', value: '5 / 5' }, { label: 'Heads in GPT-2 small', value: '144' }],
    extra: () => `<table class="reveal"><tr><th>Head</th><th>Looks at</th><th>In GPT-2</th></tr>${S.lv.truth.map((j, i) => `<tr><td>${'ABCDE'[i]}</td><td>${S.lv.jobs.find(x => x.k === j).label}</td><td>${S.lv.data.heads[i].join('.')}</td></tr>`).join('')}</table>`,
  };

  /* ============================================================ the frame around the modes */

  function render() { svg = D.view; svg.textContent = ''; M.render(); }
  function refresh() { render(); if (M.tools) M.tools(); else D.tools.innerHTML = ''; buttons(); }
  function buttons() {
    const lv = S.lv; D.submit.hidden = !lv.submits; D.submit.disabled = S.done; D.hint.disabled = S.done; D.reset.disabled = S.done; D.reset.hidden = lv.mode === 'score';
    D.lbl.textContent = S.tests ? `Test again (${S.tries} left)` : `Test (${S.tries} tries)`;
  }

  function onLoad(lv) {
    M = MODES[lv.mode];
    Object.assign(S, { lv, st: lv.start(), tries: lv.submits, tests: 0, hints: 0, slips: 0, focus: 0, cand: 0, round: 0, row: 0, revealed: false, done: false, msg: '', ghost: null, seen: null, seenT: null, seenH: null, wait: false, moves: 0 });
    D.view.setAttribute('class', 'plot ' + (M.drag || ''));
    if (M.focusable) { D.view.setAttribute('tabindex', '0'); D.view.setAttribute('role', 'application'); D.view.setAttribute('aria-label', M.focusable); }
    else { D.view.removeAttribute('tabindex'); D.view.setAttribute('role', 'img'); D.view.setAttribute('aria-label', 'The sentence, with arcs from the word that is looking to the words it looks at. The numbers are repeated in the side panel.'); }
    D.panel.innerHTML = ''; say(''); $('.status').hidden = !!M.noStats;
    M.enter(); refresh();
  }

  function win() {
    S.done = true; S.revealed = true; if (M.onOk) M.onOk(); refresh();
    const stars = M.stars ? M.stars() : 3 - (S.hints ? 1 : 0) - (S.tests > 1 ? 1 : 0);
    shell.finish({ success: true, stars: Math.max(1, stars), nums: M.nums(), learn: M.learn(), extra: M.extra ? M.extra() : '', burstAt: D.view });
  }
  function lose(why) { S.done = true; S.revealed = true; refresh(); shell.finish({ success: false, lost: why }); }

  function submit() {
    if (S.done || !S.lv.submits) return;
    const no = M.ready && M.ready(); if (no) { PAI.sfx.soft(); PAI.ui.toast(no); return; }
    S.tries--; S.tests++;
    if (S.lv.check(S.st).ok) { PAI.sfx.ok(); win(); return; }
    S.revealed = true; M.onFail();
    if (S.tries <= 0) { lose(S.msg); return; }
    PAI.sfx.bad(); shell.banner('Not yet', `${S.tries} ${S.tries === 1 ? 'try' : 'tries'} left`, 'hot'); refresh(); say(S.msg);
    D.inspect.scrollIntoView({ block: 'nearest' });
  }
  function hint() { if (S.done) return; const t = M.hint(); S.hints++; S.msg = ''; PAI.sfx.unlock(); render(); D.inspect.insertAdjacentHTML('afterbegin', `<p class="note">${t}</p>`); say(t); D.inspect.scrollIntoView({ block: 'nearest' }); }
  function reset() { if (S.done || S.lv.mode === 'score') return; S.st = S.lv.start(); S.msg = ''; S.ghost = null; if (M.reset) M.reset(); PAI.sfx.whoosh(false); refresh(); }

  /* ------------------------------------------------------------ events */

  const at = e => { const m = D.view.getScreenCTM(); if (!m) return null; const p = D.view.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  let down = false;
  D.view.addEventListener('pointerdown', e => { if (S.done || !M.pointer || e.button > 0) return; down = true; try { D.view.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic event */ } M.pointer(at(e), true); });
  D.view.addEventListener('pointermove', e => { if (down && !S.done && M.pointer) M.pointer(at(e), false); else if (M.hover && !shell.busy()) M.hover(at(e)); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => D.view.addEventListener(k, () => { down = false; }));
  D.view.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || shell.busy() || S.done || !M.key) return; if (M.key(e)) { e.preventDefault(); e.stopPropagation(); } });
  D.submit.addEventListener('click', submit); D.hint.addEventListener('click', hint); D.reset.addEventListener('click', reset);

  shell = PAI.shell({ key: 'attend', title: 'Pay Attention', levels: LEVELS, brief: { pages: window.AT_BRIEF.pages, doneLabel: 'Start looking' }, onLoad, keys: { h: hint, r: reset, n: () => { if (M.next && !S.done) M.next(); }, Enter: submit } });
  shell.start();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.lv) render(); });

  /* plays the current level to a win, for the browser tests */
  function solve() {
    const lv = S.lv;
    if (lv.mode === 'score') { const step = () => { if (S.done) return; if (!M.complete()) { M.type(String(A.dot(M.cur().q, lv.cand[S.cand].key))); step(); } else { M.choose(M.cur().ans); if (!S.done) setTimeout(step, PAI.reduced ? 90 : 1600); } }; step(); return; }
    S.st = lv.solution(); refresh(); submit();
  }
  window.PAI_GAME = { shell, S, solve };
})();
