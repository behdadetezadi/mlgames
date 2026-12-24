/* Trace the Net: the game. */
(function () {
  'use strict';
  const { $, $$, el, sleep, clamp } = PAI;
  const BP = window.BP, LV = window.BP_LEVELS, ALL = [LV.tutorial].concat(LV);     // ALL[k].id === k
  const T = String.raw, tex = PAI.tex;
  const fv = x => { if (x == null || isNaN(x)) return ''; let s = String(Number((+x).toFixed(6))); if (s === '-0') s = '0'; return s.replace('-', '−'); };

  const D = {
    wrap: $('#netwrap'), net: $('#net'), banner: $('#banner'), btnOverview: $('#btnOverview'),
    railPhases: $('#railPhases'), railBar: $('#railBar'),
    phaseChip: $('#phaseChip'), stepCount: $('#stepCount'), title: $('#taskTitle'), fSym: $('#formulaSym'), fNum: $('#formulaNum'),
    amounts: $('#amounts'), needs: $('#needs'), why: $('#why'), entry: $('#entry'), ans: $('#ans'), ansLabel: $('#ansLabel'), keypad: $('#keypad'),
    fb: $('#fb'), btnHint: $('#btnHint'), btnAuto: $('#btnAuto'), btnSheet: $('#btnSheet'), rounding: $('#rounding'), values: $('#values'), valuesGrid: $('#valuesGrid'),
    levelLabel: $('#levelLabel'),
    btnMaths: $('#btnMaths'), btnSolve: $('#btnSolve'), solvebar: $('#solvebar'), solveMsg: $('#solveMsg'), solveNext: $('#solveNext'), solvePlay: $('#solvePlay'), solveStop: $('#solveStop'), skipHint: $('#skipHint'),
  };

  const PHASES = [
    { id: 'forward', label: 'Forward', sub: 'Inputs go in, a prediction comes out', color: 'live' },
    { id: 'loss', label: 'Loss', sub: 'How wrong is the prediction?', color: 'live' },
    { id: 'backward', label: 'Backward', sub: 'Send the blame back, layer by layer', color: 'hot' },
    { id: 'update', label: 'Update', sub: 'Step every parameter against its gradient', color: 'ok' },
    { id: 'check', label: 'Check', sub: 'Run it again with the new numbers', color: 'live' },
  ];

  const S = {
    idx: 0, gen: null, i: 0, done: [], known: new Set(), order: [], after: new Set(), afterL: false,
    wrong: 0, hints: 0, reveals: 0, autofills: 0, tries: 0, hintLevel: 0, revealArmed: false, revealed: false, firstTry: [],
    startedAt: 0, finished: false, busy: false, runId: 0, net: null,
    anim: true, solving: false, solveShown: false, auto: false,
  };

  /* ------------------------------------------------------------ storage */

  const prog = {
    get() { return PAI.progress.get('backprop'); },
    level(id) { return (this.get().levels || {})[id]; },
    setLevel(id, data) { const lv = Object.assign({}, this.get().levels); lv[id] = data; PAI.progress.merge('backprop', { levels: lv }); },
    flag(k) { return !!(this.get().flags || {})[k]; },
    setFlag(k) { PAI.progress.merge('backprop', { flags: Object.assign({}, this.get().flags, { [k]: true }) }); },
    briefed(id) { return !!(this.get().briefed || {})[id]; },
    setBriefed(id) { PAI.progress.merge('backprop', { briefed: Object.assign({}, this.get().briefed, { [id]: true }) }); },
    /* how many of the six numbered levels are open (the tutorial is always open) */
    unlocked() {
      if (PAI.unlockAll()) return LV.length;
      let n = 1; while (n < LV.length && this.level(LV[n - 1].id)) n++;
      return n;
    },
  };

  /* ------------------------------------------------------------ small helpers */

  const val = key => S.gen.values[key];
  const scaffold = () => S.gen.spec.scaffold;
  const stepNow = () => S.gen.steps[S.i];

  /* ------------------------------------------------------------ rail and banner */

  function buildRail() {
    D.railPhases.innerHTML = '';
    PHASES.forEach(p => D.railPhases.append(el('li', { 'data-phase': p.id, text: p.label })));
  }
  function paintRail() {
    const cur = S.finished ? 'check' : stepNow().phase;
    const order = PHASES.map(p => p.id), ci = order.indexOf(cur);
    $$('li', D.railPhases).forEach((li, i) => {
      li.classList.toggle('is-done', i < ci || (S.finished && li.dataset.phase !== 'check') || (S.finished && li.dataset.phase === 'check' && S.afterL));
      li.classList.toggle('is-now', i === ci && !(S.finished && S.afterL));
    });
    const n = S.gen.steps.length, d = S.done.filter(Boolean).length;
    D.railBar.style.width = (S.finished ? 100 : (d / n) * 100) + '%';
  }

  function banner(label, subtitle, color) {
    D.banner.innerHTML = '';
    if (PAI.reduced) return;
    const w = el('div', null, [el('span', { text: label }), el('small', { text: subtitle || '' })]);
    w.firstChild.style.setProperty('--bn', `var(--${color || 'live'})`);
    D.banner.append(w);
    setTimeout(() => { if (D.banner.firstChild === w) D.banner.innerHTML = ''; }, 1700);
  }

  /* ------------------------------------------------------------ the console */

  /* hints, in the order they are given; what a level shows for free depends on its scaffold */
  function helpLayers() {
    const sc = scaffold();
    return sc === 'guided' ? ['reveal'] : sc === 'amounts' ? ['numbers', 'why', 'reveal'] : sc === 'formula' ? ['amounts', 'numbers', 'why', 'reveal'] : ['formula', 'amounts', 'numbers', 'why', 'reveal'];
  }
  const used = layer => helpLayers().slice(0, S.hintLevel).includes(layer);
  const shown = layer => {
    const sc = scaffold();
    if (S.solving) return layer !== 'reveal';
    if (sc === 'guided') return layer !== 'reveal';
    if (layer === 'formula') return sc !== 'minimal' || used('formula');
    if (layer === 'amounts') return sc === 'amounts' || used('amounts');
    return used(layer);
  };

  function renderNeeds(step) {
    D.needs.innerHTML = '';
    step.needs.forEach(k => D.needs.append(el('span', { class: 'need', html: `${tex(S.gen.symOf(k, true))}<b>${fv(val(k))}</b>` })));
  }

  /* A formula starts at a size chosen from the length of its TeX, then shrinks until it fits its box,
     so a phone, a narrow window or a zoomed page never makes it scroll sideways. */
  const TEX_SIZES = ['', ' is-sm', ' is-xs', ' is-xxs'];
  function fitTex(node, base, src) {
    let k = src.length > 120 ? 2 : src.length > 78 ? 1 : 0;
    node.className = base + TEX_SIZES[k];
    while (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1 && k < TEX_SIZES.length - 1) node.className = base + TEX_SIZES[++k];
    node.dataset.src = src;
  }
  addEventListener('resize', () => {
    if (!D.fSym) return;
    if (!D.fSym.hidden && D.fSym.dataset.src) fitTex(D.fSym, 'formula', D.fSym.dataset.src);
    if (!D.fNum.hidden && D.fNum.dataset.src) fitTex(D.fNum, 'formula formula--num', D.fNum.dataset.src);
  });

  function renderHelp(isNew) {
    const s = stepNow();
    const f = shown('formula'), a = shown('amounts'), n = shown('numbers'), w = shown('why');
    D.fSym.hidden = !f; D.amounts.hidden = !a; D.fNum.hidden = !n; D.why.hidden = !w;
    if (f) { D.fSym.innerHTML = tex(s.tex, true); fitTex(D.fSym, 'formula', s.tex); }
    if (a) renderNeeds(s);
    if (n) { D.fNum.innerHTML = tex(s.subst, true); fitTex(D.fNum, 'formula formula--num', s.subst); }
    if (w) D.why.textContent = s.why;
    if (isNew) [D.fSym, D.amounts, D.fNum, D.why].forEach(n2 => { n2.classList.remove('is-new'); void n2.offsetWidth; n2.classList.add('is-new'); });
  }

  function updateHintButton() {
    const layers = helpLayers(), next = layers[S.hintLevel], b = D.btnHint, lbl = $('span', b);
    b.disabled = !next;
    b.classList.toggle('is-nudge', S.tries >= 2 && !!next && next !== 'reveal');
    const names = { formula: 'Show the formula', amounts: 'Show the amounts', numbers: 'Plug in the numbers', why: 'Why this formula?' };
    lbl.textContent = !next ? 'No more hints' : next === 'reveal' ? (S.revealArmed ? 'Really show it?' : 'Show the answer') : names[next];
  }

  /* autofill only ever covers a contiguous run of the same repeated update, after two clean ones in a row */
  function groupInfo() {
    const steps = S.gen.steps, s = steps[S.i], rest = [];
    for (let j = S.i; j < steps.length && steps[j].group === s.group && !S.done[j]; j++) rest.push(steps[j]);
    const p1 = steps[S.i - 1], p2 = steps[S.i - 2];
    const eligible = !!S.gen.spec.autofill && s.phase === 'update' && !!p1 && !!p2 && p1.group === s.group && p2.group === s.group && !!S.firstTry[S.i - 1] && !!S.firstTry[S.i - 2];
    return { rest, eligible };
  }
  function updateAuto() {
    const { rest, eligible } = groupInfo();
    D.btnAuto.hidden = !(eligible && rest.length > 0);
    $('span', D.btnAuto).textContent = `Autofill the other ${rest.length} update${rest.length === 1 ? '' : 's'}`;
  }

  function renderValues() {
    const g = S.gen, V = g.values;
    D.valuesGrid.innerHTML = '';
    S.order.forEach(k => D.valuesGrid.append(el('span', { class: 'need', html: `${tex(g.symOf(k, true))}<b>${fv(V[k])}</b>` })));
    D.valuesGrid.scrollTop = D.valuesGrid.scrollHeight;
  }

  function showStep(opts) {
    opts = opts || {};
    const g = S.gen, s = stepNow(), ph = PHASES.find(p => p.id === s.phase);
    D.phaseChip.textContent = ph.label;
    D.phaseChip.className = 'chip chip--' + (ph.color === 'live' ? 'live' : ph.color === 'hot' ? 'hot' : 'ok');
    D.stepCount.textContent = `${S.i + 1} / ${g.steps.length}`;
    D.title.textContent = s.title;
    S.tries = 0; S.hintLevel = 0; S.revealArmed = false; S.revealed = false;
    renderHelp(true);
    D.ansLabel.innerHTML = tex(g.symOf(s.key, true) + ' =');
    D.ans.value = ''; D.ans.classList.remove('is-bad');
    D.fb.className = 'feedback'; D.fb.innerHTML = '';
    D.rounding.textContent = g.dp == null ? '' : `rounded to ${g.dp} decimals`;
    updateHintButton(); updateAuto();
    S.net.focus(s, { camera: !opts.skipCamera });
    if (scaffold() === 'minimal' && S.i === 0) D.values.open = true;
    if (!opts.noFocus) D.ans.focus({ preventScroll: true });
    paintRail();
  }

  /* ------------------------------------------------------------ answering */

  const setFb = (kind, html) => { D.fb.className = 'feedback' + (kind ? ' is-' + kind : ''); D.fb.innerHTML = html; };
  function shake() { D.entry.classList.remove('is-shaking'); void D.entry.offsetWidth; D.entry.classList.add('is-shaking'); }

  function checkAnswer(raw) {
    const g = S.gen, s = stepNow();
    const r = PAI.expr.evaluate(raw);
    if (!r.ok) { setFb('bad', raw.trim() ? `I can't read that. Type a number, or an expression such as <b>0.5*2 + 0.1</b>.` : 'Type your answer first.'); shake(); return; }
    const v = r.value, tol = BP.tolerance(s.answer, g.dp);
    if (Math.abs(v - s.answer) <= tol) return correct(v);
    S.tries++; S.wrong++; S.firstTry[S.i] = false;
    PAI.sfx.bad(); shake(); D.ans.classList.add('is-bad'); setTimeout(() => D.ans.classList.remove('is-bad'), 700);
    let msg = '', specific = true;
    const ratio = Math.abs(v) > 1e-9 && Math.abs(s.answer) > 1e-9 ? Math.abs(Math.log10(Math.abs(v / s.answer))) : 0;
    const trap = s.traps.find(t => Math.abs(v - t.v) <= BP.tolerance(t.v, g.dp));
    if (trap) msg = trap.msg;
    else if (Math.abs(v + s.answer) <= tol) msg = 'Right size, wrong sign.';
    else if (Math.abs(v - s.answer) <= tol * 6) msg = `Very close. Check your rounding: keep ${g.dp} decimals at each step.`;
    else if (ratio >= 0.95 && ratio <= 1.05) msg = 'Off by a factor of ten. Check a decimal point.';
    else { specific = false; msg = S.tries >= 2 ? (v > s.answer ? 'Too high.' : 'Too low.') : 'Not quite.'; }
    if (S.tries >= 2 && specific) msg += v > s.answer ? ' (Too high.)' : ' (Too low.)';
    if (S.tries >= 2 && helpLayers()[S.hintLevel]) msg += ' A hint is available.';
    setFb('bad', `<b>${fv(v)}</b> is not it. ${msg}`);
    updateHintButton();
    D.ans.select();
  }

  function popFor(step) {
    if (!step || !S.net) return;
    if (step.node) S.net.pop(step.node);
    if (step.edge && step.edge[0] === 'w') S.net.popEdge(step.edge);
  }

  /* the maths acted out on the network (after a right answer, or while solving). Resolves when it ends or is skipped. */
  async function playMaths(step, run) {
    if (!S.anim) return;
    D.skipHint.hidden = PAI.reduced;
    try { await S.net.explain(step); } finally { D.skipHint.hidden = true; }
  }

  async function correct(v, opts) {
    opts = opts || {};
    if (S.busy) return;
    const g = S.gen, s = stepNow(), run = S.runId;
    S.busy = true;
    if (S.tries === 0 && !opts.revealed) S.firstTry[S.i] = S.firstTry[S.i] !== false;
    else S.firstTry[S.i] = false;
    PAI.sfx.ok();
    const r = D.entry.getBoundingClientRect(); PAI.ui.burst(r.right - 40, r.top + 20, { count: 20, speed: 5, spread: 2.4, angle: -Math.PI / 2 });
    setFb('ok', `<b>${fv(s.answer)}</b> ${PAI.icon('check')} <span class="fb__why">${s.why}</span>`);
    await playMaths(s, run); if (run !== S.runId) return;
    S.done[S.i] = true; S.known.add(s.key); S.order.push(s.key);
    S.net.update(); popFor(s); renderValues(); paintRail();
    await advance(s, run);
  }

  /* on to the next step: the signal between phases, the camera, the new task */
  async function advance(s, run) {
    const g = S.gen, next = g.steps[S.i + 1];
    if (!next) { S.i = g.steps.length - 1; finishSteps(); return; }
    S.busy = true;
    const phaseChange = next.phase !== s.phase;
    if (phaseChange) {
      if (s.phase === 'forward') S.net.signalToLoss();
      else if (s.phase === 'loss') S.net.signalFromLoss();
    }
    S.i++;
    await sleep(phaseChange ? 420 : S.solving ? 80 : 260);
    if (run !== S.runId) return;
    showStep({ noFocus: S.solving });
    if (phaseChange) {
      const ph = PHASES.find(p => p.id === next.phase);
      banner(ph.label, ph.sub, ph.color);
      if (next.phase === 'update') PAI.sfx.unlock();
    }
    /* without the maths film, a quiet pulse along the connections leads in to the next step */
    if (!S.anim && next.node && next.node !== 'L') {
      const n = g.graph.byId[next.node];
      if (next.phase === 'forward' && (next.kind === 'z' || next.kind === 'out')) S.net.signalIn(n);
      else if (next.phase === 'backward' && next.kind === 'da' && n.kind !== 'output') S.net.signalBack(n);
    }
    S.busy = false;
  }

  /* ------------------------------------------------------------ solve for me: every answer, one at a time */

  function updateSolveUi() {
    const n = S.gen ? S.gen.steps.length : 0;
    D.solveMsg.textContent = S.finished ? 'Done' : `Step ${Math.min(S.i + 1, n)} of ${n}`;
    D.solveNext.textContent = S.solveShown ? 'Next step' : 'Show the answer';
    D.solveNext.disabled = S.busy || S.finished;
    D.solvePlay.textContent = S.auto ? 'Pause' : 'Play all';
    D.solvePlay.disabled = S.finished;
    D.solveStop.disabled = S.busy && !S.auto;
  }

  function setSolving(on) {
    S.solving = on; S.auto = false; S.solveShown = false;
    D.solvebar.hidden = !on; D.entry.hidden = on; D.keypad.hidden = on; D.btnSolve.hidden = on;
    if (on) { D.ans.blur(); renderHelp(false); setFb('', ''); }
    else if (S.gen && !S.finished) { renderHelp(false); updateHintButton(); }
    updateSolveUi();
  }

  async function solveStep() {
    if (!S.solving || S.busy || S.finished || S.solveShown) return;
    const s = stepNow(), run = S.runId;
    S.busy = true; updateSolveUi();
    S.reveals++; S.firstTry[S.i] = false; S.tries = 1;
    setFb('hint', 'Watch the numbers on the network.');
    await playMaths(s, run); if (run !== S.runId) return;
    S.done[S.i] = true; S.known.add(s.key); S.order.push(s.key);
    PAI.sfx.ok();
    setFb('ok', `${tex(S.gen.symOf(s.key, true) + ' =')} <b>${fv(s.answer)}</b> ${PAI.icon('check')} <span class="fb__why">${s.why}</span>`);
    S.net.update(); popFor(s); renderValues(); paintRail();
    S.solveShown = true; S.busy = false; updateSolveUi();
  }
  async function solveAdvance() {
    if (!S.solving || !S.solveShown || S.busy) return;
    S.solveShown = false;
    const moving = advance(stepNow(), S.runId);     // marks the game busy straight away, so the button is not offered while a click would be lost
    updateSolveUi(); await moving;
    updateSolveUi();
  }
  async function solveAuto() {
    const run = S.runId;
    while (S.solving && S.auto && !S.finished && run === S.runId) {
      if (!S.solveShown) await solveStep();
      if (!(S.solving && S.auto) || run !== S.runId) break;
      await sleep(PAI.reduced ? 0 : 1500);
      if (!(S.solving && S.auto) || run !== S.runId) break;
      await solveAdvance();
      await sleep(PAI.reduced ? 0 : 350);
    }
    updateSolveUi();
  }

  /* hints */
  function hint() {
    const layers = helpLayers(), next = layers[S.hintLevel];
    if (!next) return;
    const guided = scaffold() === 'guided';
    if (next === 'reveal') {
      if (!S.revealArmed && !guided) { S.revealArmed = true; updateHintButton(); setFb('hint', 'This shows the answer and costs you a star. Press again to confirm.'); return; }
      if (!guided) S.reveals++;
      S.hintLevel++;
      const s = stepNow();
      D.ans.value = String(s.answer);
      setFb('hint', `The answer is <b>${fv(s.answer)}</b>. Press Check to continue.`);
      S.tries = Math.max(S.tries, 1); S.revealed = true;
      updateHintButton(); D.ans.focus({ preventScroll: true });
      return;
    }
    S.hintLevel++; if (next !== 'why') S.hints++;
    S.firstTry[S.i] = false;
    renderHelp(false); updateHintButton();
    if (next === 'formula') setFb('hint', 'Here is the formula. Next, find the amounts it needs.');
    else if (next === 'amounts') setFb('hint', 'These are the amounts the formula needs. Plug them in yourself.');
    else if (next === 'numbers') setFb('hint', 'The numbers are plugged in. Work out the arithmetic.');
    D.ans.focus({ preventScroll: true });
  }

  function autofill() {
    const { rest } = groupInfo();
    if (!rest.length) return;
    S.autofills += rest.length;
    rest.forEach(t => { const i = S.gen.steps.indexOf(t); S.done[i] = true; S.firstTry[i] = true; S.known.add(t.key); S.order.push(t.key); });
    PAI.sfx.unlock();
    const last = S.gen.steps.indexOf(rest[rest.length - 1]);
    S.net.update(); renderValues();
    rest.forEach(t => popFor(t));
    if (last + 1 >= S.gen.steps.length) { S.i = S.gen.steps.length - 1; finishSteps(); return; }
    S.i = last + 1;
    showStep();
  }

  /* ------------------------------------------------------------ the check run and the results */

  async function finishSteps() {
    const g = S.gen, run = S.runId;
    if (S.solving) setSolving(false);
    S.finished = true; S.busy = true;
    paintRail();
    await sleep(520); if (run !== S.runId) return;
    banner('Check', 'Run it again with the new numbers', 'live');
    D.title.textContent = 'Running the network again';
    D.fSym.hidden = D.fNum.hidden = D.amounts.hidden = D.why.hidden = true;
    D.phaseChip.textContent = 'Check'; D.phaseChip.className = 'chip chip--live';
    D.ansLabel.innerHTML = ''; D.ans.value = ''; D.ans.disabled = true; D.btnHint.disabled = true; D.btnAuto.hidden = true;
    setFb('', 'Same inputs, same network, new parameters.');
    S.after = new Set(); S.net.update();
    for (const n of g.graph.neurons) {
      if (run !== S.runId) return;
      S.net.focus({ phase: 'forward', node: n.id, kind: 'z' });
      await S.net.signalIn(n);
      S.after.add(n.id); S.net.update(); S.net.pop(n.id);
      PAI.sfx.pulse(n.layer);
      await sleep(180);
    }
    S.net.focus({ phase: 'loss', node: 'L' });
    await S.net.signalToLoss();
    S.afterL = true; S.net.update(); S.net.pop('L');
    paintRail();
    PAI.sfx.hole();
    const rr = D.wrap.getBoundingClientRect(); PAI.ui.burst(rr.left + rr.width * 0.8, rr.top + rr.height / 2, { count: 46, speed: 8 });
    await sleep(900); if (run !== S.runId) return;
    S.net.overview();
    await sleep(700); if (run !== S.runId) return;
    showResult();
  }

  function stars() {
    const n = S.gen.steps.length, score = S.wrong + S.hints * 0.5 + S.reveals * 2;
    return score <= Math.max(2, n * 0.08) ? 3 : score <= Math.max(6, n * 0.3) ? 2 : 1;
  }

  /* the real case each level is a small version of (shown when the level is solved) */
  const REAL = {
    1: 'A trend line fitted in a spreadsheet is one neuron. Fitting it by gradient steps, instead of by a formula, is exactly what you just did.',
    2: 'A sigmoid neuron is logistic regression: it squashes any number into a probability between 0 and 1. Scores for spam, fraud and credit risk are often built from it.',
    3: 'With two layers the output reaches the first layer only through the second, so the chain rule multiplies the gradient layer by layer on its way back. That is the whole idea of backpropagation.',
    4: 'A hidden layer is the smallest deep network. ResNet-50 stacks fifty layers of this kind, and backpropagation passes the gradient back through every one of them.',
    5: 'When one neuron feeds several outputs, its gradient is the sum over every path. That is how a network with several tasks can train a shared layer from all of them at once.',
    6: 'A ReLU neuron whose input is always negative passes no gradient and stops learning. These dead neurons are a real failure that practitioners look for, and a reason variants such as Leaky ReLU exist.',
  };

  function showResult() {
    const lv = ALL[S.idx], g = S.gen, guided = lv.scaffold === 'guided', st = stars(), time = Date.now() - S.startedAt;
    const drop = Math.round((1 - g.after.L / g.before.L) * 100);
    const hasNext = S.idx + 1 < ALL.length;
    PAI.sfx.win();
    if (guided) prog.setFlag('tutorialDone');
    else { const prev = prog.level(lv.id); prog.setLevel(lv.id, { stars: Math.max(st, prev ? prev.stars : 0), wrong: prev ? Math.min(prev.wrong, S.wrong) : S.wrong, time: prev ? Math.min(prev.time, time) : time }); }
    const html = `<div class="result">
      <div class="result__big"><span class="result__loss"><s>${fv(g.before.L)}</s><i aria-hidden="true">→</i><em>${fv(g.after.L)}</em></span><span class="result__drop">${drop}% lower</span></div>
      ${guided ? '' : `<div>${PAI.ui.starsHtml(st)}</div>`}
      <p>${guided ? 'That is the whole loop: forward, loss, backward, update. Every network, however big, trains by repeating it. From here the amounts are yours to plug in.' : 'One full step of gradient descent: the new parameters predict better than the old ones. Training a network is this loop, repeated.'}</p>
      ${guided ? '' : `<div class="result__stats"><span class="chip">${S.wrong} wrong ${S.wrong === 1 ? 'try' : 'tries'}</span><span class="chip">${S.hints} hint${S.hints === 1 ? '' : 's'}</span><span class="chip">${S.reveals} shown</span><span class="chip">${PAI.fmt.time(time)}</span></div>
      <p class="result__star-name">You charted <b>${lv.star}</b>.</p>${PAI.ui.realLine(REAL[lv.id])}`}</div>`;
    PAI.ui.modal({
      title: guided ? 'Tutorial complete.' : st === 3 ? 'Clean run.' : 'Level complete.', html,
      actions: [
        { label: 'All levels', onClick: () => openLevels() },
        { label: 'Replay', onClick: () => loadLevel(S.idx) },
        hasNext ? { label: guided ? 'Start level 1' : 'Next level', kind: 'go', icon: 'chevron-right', onClick: () => loadLevel(S.idx + 1) } : { label: 'What you just did', kind: 'go', icon: 'chevron-right', onClick: () => setTimeout(() => PAI.ui.finale('backprop'), 60) },
      ],
    });
  }

  /* ------------------------------------------------------------ levels, sheet, briefing */

  function openLevels() {
    const unlocked = prog.unlocked();
    const rows = ALL.map((lv, i) => {
      const guided = lv.scaffold === 'guided', p = guided ? null : prog.level(lv.id), locked = !guided && i > unlocked;
      const right = locked ? PAI.icon('lock') : guided ? (prog.flag('tutorialDone') ? PAI.icon('check') : `<span class="lv__star">${lv.star}</span>`) : (p ? PAI.ui.starsHtml(p.stars) : `<span class="lv__star">${lv.star}</span>`);
      return `<button class="lv${i === S.idx ? ' is-current' : ''}" data-i="${i}" ${locked ? 'disabled' : ''} type="button">
        <span class="lv__n">${guided ? 'T' : lv.id}</span>
        <span class="lv__t"><b>${lv.name}</b><span>${lv.concept}</span></span>${right}
      </button>`;
    }).join('');
    const m = PAI.ui.modal({ title: 'Choose a level', html: `<div class="lv-grid">${rows}</div><p class="label">Each level unlocks when you finish the one before. The tutorial is always open.</p>` });
    $$('.lv', m.el).forEach(b => b.addEventListener('click', () => { m.close(); loadLevel(+b.dataset.i); }));
  }

  const fcard = f => `<div class="fcard"><span class="label">${f.label}</span><div class="fcard__tex">${tex(f.tex, true)}</div>${f.note ? `<p class="fcard__note">${f.note}</p>` : ''}</div>`;

  const CORE_SHEET = [
    { label: 'Weighted sum', tex: T`z = \sum_i w_i\,a_i + b` },
    { label: 'Loss', tex: T`L = \tfrac12\,(\hat y - y)^2` },
    { label: 'Gradient at the output', tex: T`\dfrac{\partial L}{\partial \hat y} = \hat y - y` },
    { label: 'Gradient of a weight', tex: T`\dfrac{\partial L}{\partial w} = \dfrac{\partial L}{\partial z}\,a_{\text{in}}` },
    { label: 'Gradient of a bias', tex: T`\dfrac{\partial L}{\partial b} = \dfrac{\partial L}{\partial z}` },
    { label: 'Update', tex: T`w \leftarrow w - \eta\,\dfrac{\partial L}{\partial w}` },
  ];
  function sheetItems() {
    const own = (S.gen.spec.formulas || []);
    return CORE_SHEET.concat(own.filter(f => !CORE_SHEET.some(c => c.label === f.label)));
  }
  function openSheet() {
    if (scaffold() === 'minimal') return;
    const cards = sheetItems().map(fcard).join('');
    PAI.ui.modal({ title: 'Formula sheet', html: `<p>The general formulas. Plug the amounts in yourself.</p><div class="sheet-grid">${cards}</div>`, actions: [{ label: 'Close', kind: 'go' }] });
  }

  function openBriefing(then) {
    PAI.briefing({ label: 'Briefing · Trace the Net', pages: window.BP_BRIEF.pages, doneLabel: S.idx === 0 ? 'Start the tutorial' : 'Got it', onDone: reason => { if (then) then(reason); } });
  }

  function levelIntro(lv, then) {
    const fc = (lv.formulas || []).map(fcard).join('');
    const html = `<p class="chip chip--live" style="justify-self:start">${lv.concept}</p><ul class="lesson">${lv.lesson.map(l => `<li>${l}</li>`).join('')}</ul>${fc ? `<div class="sheet-grid">${fc}</div>` : ''}`;
    PAI.ui.modal({ title: lv.id ? `${lv.id}. ${lv.name}` : 'Tutorial: one neuron', html, actions: [{ label: lv.id ? 'Start' : 'Begin', kind: 'go', icon: 'play', onClick: then }] });
  }

  function loadLevel(idx, quiet) {
    S.runId++;
    if (S.net) S.net.destroy();
    const lv = ALL[idx];
    Object.assign(S, { idx, gen: BP.generate(lv), i: 0, done: [], known: new Set(), order: [], after: new Set(), afterL: false, wrong: 0, hints: 0, reveals: 0, autofills: 0, tries: 0, firstTry: [], finished: false, busy: false, revealed: false, startedAt: Date.now() });
    D.ans.disabled = false;
    setSolving(false);
    const g = S.gen;
    /* starting knowledge: inputs, targets, learning rate, parameters */
    const init = [];
    g.graph.nodes.filter(n => n.kind === 'input').forEach(n => init.push(n.id));
    ['y', 'y1', 'y2'].forEach(k => { if (k in g.values) init.push(k); });
    init.push('lr'); Object.keys(g.params).forEach(k => init.push(k));
    S.order = init.slice();
    D.levelLabel.textContent = lv.id ? `Level ${lv.id}` : 'Tutorial';
    D.btnSheet.hidden = lv.scaffold === 'minimal';
    D.btnOverview.setAttribute('aria-pressed', 'false'); $('span', D.btnOverview).textContent = 'Whole network';
    document.title = `${lv.id ? lv.id + '. ' : ''}${lv.name} · Trace the Net · Practical AI`;
    D.keypad.innerHTML = '';
    buildKeypad(lv);
    S.net = BPNet.create({ svg: D.net, wrap: D.wrap }, g, S);
    buildRail(); renderValues();
    D.values.open = lv.scaffold === 'minimal';
    showStep({ noFocus: true, skipCamera: true });
    S.net.intro(stepNow());
    banner(PHASES[0].label, PHASES[0].sub, 'live');
    try { history.replaceState(null, '', `?level=${lv.id}${PAI.params.get('unlock') ? '&unlock=' + PAI.params.get('unlock') : ''}`); } catch (e) { /* file:// */ }
    const start = () => { S.startedAt = Date.now(); D.ans.focus({ preventScroll: true }); };
    if (!quiet && !prog.briefed(lv.id)) { prog.setBriefed(lv.id); levelIntro(lv, start); } else start();
  }

  /* keypad: functions that fit the level; operators on touch screens */
  function buildKeypad(lv) {
    const add = (label, ins, cls) => { const b = el('button', { type: 'button', class: cls || '', text: label, 'aria-label': 'insert ' + label }); b.addEventListener('click', () => insert(ins)); D.keypad.append(b); };
    ['(', ')', '−', '×', '÷', '^'].forEach(k => add(k, k === '−' ? '-' : k === '×' ? '*' : k === '÷' ? '/' : k, 'op'));
    (lv.keys || []).forEach(k => add(k === 'σ' ? 'σ(' : k === 'max' ? 'max(0,' : k + '(', k === 'σ' ? 'σ(' : k === 'max' ? 'max(0,' : k + '('));
    const del = el('button', { type: 'button', class: 'op', text: '⌫', 'aria-label': 'delete' }); del.addEventListener('click', () => { D.ans.value = D.ans.value.slice(0, -1); D.ans.focus(); }); D.keypad.append(del);
  }
  function insert(text) {
    const a = D.ans, s = a.selectionStart == null ? a.value.length : a.selectionStart, e = a.selectionEnd == null ? s : a.selectionEnd;
    a.value = a.value.slice(0, s) + text + a.value.slice(e);
    const p = s + text.length; a.focus({ preventScroll: true }); a.setSelectionRange(p, p);
  }

  /* ------------------------------------------------------------ boot */

  D.entry.addEventListener('submit', e => { e.preventDefault(); if (S.finished || S.busy || S.solving) return; if (S.revealed) { S.revealed = false; return revealedAnswer(); } checkAnswer(D.ans.value); });
  function revealedAnswer() { const r = PAI.expr.evaluate(D.ans.value); correct(r.ok ? r.value : stepNow().answer, { revealed: true }); }
  D.btnHint.addEventListener('click', hint);
  D.btnAuto.addEventListener('click', autofill);
  D.btnSheet.addEventListener('click', openSheet);
  D.btnSolve.addEventListener('click', () => { if (!S.finished && !S.busy) setSolving(true); });
  D.solveNext.addEventListener('click', () => (S.solveShown ? solveAdvance() : solveStep()));
  D.solvePlay.addEventListener('click', () => { S.auto = !S.auto; updateSolveUi(); if (S.auto) solveAuto(); });
  D.solveStop.addEventListener('click', async () => { S.auto = false; if (S.solveShown && !S.busy) await solveAdvance(); setSolving(false); });
  const paintMaths = () => { D.btnMaths.setAttribute('aria-pressed', String(S.anim)); $('span', D.btnMaths).textContent = S.anim ? 'Show the maths' : 'Maths off'; };
  D.btnMaths.addEventListener('click', () => { S.anim = !S.anim; if (!S.anim) S.net.skip(); PAI.progress.merge('backprop', { anim: S.anim }); paintMaths(); });
  S.anim = prog.get().anim !== false; paintMaths();
  D.wrap.addEventListener('pointerdown', e => { if (!e.target.closest('.netctl')) S.net.skip(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') S.net.skip();
    else if (S.solving && !document.querySelector('.modal, .brief') && (e.key === 'ArrowRight' || (e.key === 'Enter' && document.activeElement === document.body))) { e.preventDefault(); (S.solveShown ? solveAdvance : solveStep)(); }
  });
  D.btnOverview.addEventListener('click', () => {
    const on = D.btnOverview.getAttribute('aria-pressed') !== 'true';
    D.btnOverview.setAttribute('aria-pressed', String(on)); $('span', D.btnOverview).textContent = on ? 'Follow the action' : 'Whole network';
    S.net.setOverview(on);
  });
  document.addEventListener('keydown', e => { if (e.altKey && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); if (!D.btnHint.disabled) hint(); } });
  D.ans.addEventListener('input', () => { D.ans.classList.remove('is-bad'); });
  $('#btnLevels').addEventListener('click', openLevels);
  $('#btnRestart').addEventListener('click', () => loadLevel(S.idx, true));
  PAI.init({ help: () => openBriefing() });

  /* where to start: the level in the address, else the tutorial for a newcomer, else the first level not solved yet */
  const startIdx = (() => {
    const q = +PAI.params.get('level'), unlocked = prog.unlocked();
    if (PAI.params.has('level') && q >= 0 && q <= LV.length && (q === 0 || q <= unlocked)) return q;
    const firstOpen = LV.findIndex(l => !prog.level(l.id));
    if (firstOpen === 0 && !prog.flag('tutorialDone')) return 0;
    return 1 + (firstOpen < 0 ? LV.length - 1 : Math.min(firstOpen, unlocked - 1));
  })();
  if (!prog.flag('seenBrief')) {
    loadLevel(startIdx, true);
    prog.setFlag('seenBrief');
    openBriefing(() => { const lv = ALL[S.idx]; if (!prog.briefed(lv.id)) { prog.setBriefed(lv.id); levelIntro(lv, () => D.ans.focus({ preventScroll: true })); } else D.ans.focus({ preventScroll: true }); });
  } else loadLevel(startIdx);

  window.BPGame = { S, loadLevel, correct, checkAnswer, openBriefing, ALL, setSolving, solveStep, solveAdvance, solveAuto };   // handy in the console
})();
