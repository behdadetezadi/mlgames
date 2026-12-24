/* Call It: the confusion-matrix card duel against the computer. */
(function () {
  'use strict';
  const { $, $$, el, esc, sleep, clamp } = PAI;
  const DECK = window.ML_DECK;
  const IMG = c => '../../' + c.img;          // deck paths are relative to the project root
  const app = $('#app');

  /* ------------------------------------------------------------ data */

  const ORDER = ['TP', 'FP', 'TN', 'FN'];                 // the order of the cards in your hand: keys 1-4
  const LAB = {
    TP: { w1: 'True', w2: 'Positive', name: 'True Positive', right: true, said: 'pos', real: 'pos' },
    FP: { w1: 'False', w2: 'Positive', name: 'False Positive', right: false, said: 'pos', real: 'neg' },
    TN: { w1: 'True', w2: 'Negative', name: 'True Negative', right: true, said: 'neg', real: 'neg' },
    FN: { w1: 'False', w2: 'Negative', name: 'False Negative', right: false, said: 'neg', real: 'pos' },
  };

  const LEVELS = {
    easy:   { name: 'Easy',   base: 2.9, err: 0.15, helper: 2, note: 'Slower opponents. The question helper and the 2×2 grid stay on screen.' },
    medium: { name: 'Medium', base: 2.0, err: 0.10, helper: 1, note: 'Opponents at a steady clip. The two questions stay on screen.' },
    hard:   { name: 'Hard',   base: 1.35, err: 0.06, helper: 0, note: 'Fast opponents, no helper. The four calls should be automatic by now.' },
  };

  /* four opponents, each with a different way of being wrong */
  const BOTS = [
    { id: 'pete',  name: 'Pete',        tag: 'Trusts his eyes. Ignores what the model said.', speed: 0.82, slip: 1.5, flaw: 'item',   accent: '#00a6d6' },
    { id: 'rhea',  name: 'Rhea',        tag: 'Mixes up True and False.',                       speed: 1.0,  slip: 1.1, flaw: 'flip',   accent: '#ffb81c' },
    { id: 'prior', name: 'Prof. Prior', tag: 'Slow, careful, rarely wrong.',                   speed: 1.32, slip: 0.3, flaw: 'random', accent: '#6cc24a' },
    { id: 'otto',  name: 'Otto',        tag: 'Believes whatever the model says.',              speed: 0.95, slip: 1.4, flaw: 'pred',   accent: '#ec6842' },
  ];
  const ROSTER = { 1: ['rhea'], 2: ['pete', 'prior'], 3: ['pete', 'rhea', 'prior'], 4: ['pete', 'rhea', 'prior', 'otto'] };
  const FLAW_TEXT = {
    item: 'went by the picture alone and ignored the prediction',
    pred: 'took the prediction at face value and never checked the picture',
    flip: 'swapped True and False',
    random: 'slipped',
  };

  const AV = {
    pete: '<svg class="av" viewBox="0 0 64 64" style="--accent:#00a6d6" aria-hidden="true"><rect class="bg" width="64" height="64" rx="14"/><path class="ln" d="M15 40c0-12 7-20 17-20s17 8 17 20-7 14-17 14-17-2-17-14z"/><circle class="ln" cx="26" cy="37" r="5.6"/><circle class="ln" cx="39" cy="37" r="5.6"/><circle class="fl" cx="28.4" cy="37" r="2.3"/><circle class="fl" cx="41.4" cy="37" r="2.3"/><path class="ln" d="M28 48h9"/><path class="acc" d="M35 6l-9 14h7l-3 10 11-15h-7z"/></svg>',
    rhea: '<svg class="av" viewBox="0 0 64 64" style="--accent:#ffb81c" aria-hidden="true"><rect class="bg" width="64" height="64" rx="14"/><path class="ln" d="M15 40c0-12 7-19 17-19s17 7 17 19-7 14-17 14-17-2-17-14z"/><circle class="fl" cx="26" cy="38" r="2.6"/><circle class="fl" cx="38" cy="38" r="2.6"/><path class="ln" d="M27 47q5 3 10 0"/><path class="acs" d="M22 13h18l-4-4M42 20H24l4 4"/></svg>',
    prior: '<svg class="av" viewBox="0 0 64 64" style="--accent:#6cc24a" aria-hidden="true"><rect class="bg" width="64" height="64" rx="14"/><rect class="ln" x="15" y="23" width="34" height="31" rx="9"/><circle class="ln" cx="26" cy="36" r="6.4"/><circle class="ln" cx="38" cy="36" r="6.4"/><path class="ln" d="M32.4 36h-.8M19.6 35l-4-1.6M44.4 35l4-1.6"/><circle class="fl" cx="26" cy="36" r="1.9"/><circle class="fl" cx="38" cy="36" r="1.9"/><path class="ln" d="M28 47h8"/><path class="acc" d="M32 8l17 7-17 7-17-7zM22 20v6q10 5 20 0v-6z"/></svg>',
    otto: '<svg class="av" viewBox="0 0 64 64" style="--accent:#ec6842" aria-hidden="true"><rect class="bg" width="64" height="64" rx="14"/><circle class="ln" cx="32" cy="36" r="17"/><path class="ln" d="M24 33q2-3 4 0M36 33q2-3 4 0"/><path class="ln" d="M24 41q8 8 16 0"/><path class="acs" d="M32 8v6M16 14l4 4M48 14l-4 4M10 28h6M48 28h6"/></svg>',
    you: '<svg class="av" viewBox="0 0 64 64" style="--accent:#6cc24a" aria-hidden="true"><rect class="bg" width="64" height="64" rx="14"/><circle class="ln" cx="32" cy="26" r="9"/><path class="ln" d="M14 54c2-12 9-17 18-17s16 5 18 17"/></svg>',
  };

  /* ------------------------------------------------------------ helpers */

  const lum = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const fmtS = ms => (ms / 1000).toFixed(2) + ' s';
  const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;

  function mxHtml(on) {
    const c = l => `<div class="mx__c mx__c--${l}${on === l ? ' is-on' : ''}">${l}</div>`;
    return `<div class="mx" aria-hidden="true"><span></span><span>said +</span><span>said −</span><span class="mx__row">really +</span>${c('TP')}${c('FN')}<span class="mx__row">really −</span>${c('FP')}${c('TN')}</div>`;
  }
  const chip = (l, cls) => `<span class="callchip callchip--${l}${cls ? ' ' + cls : ''}">${l}${cls && cls.includes('is-right') ? PAI.icon('check') : cls && cls.includes('is-wrong') ? PAI.icon('x') : ''}</span>`;

  /* ------------------------------------------------------------ config + setup */

  const P = PAI.params;
  const cfg = {
    cards: clamp(+P.get('cards') || 17, 8, 104),
    bots: clamp(+P.get('bots') || 3, 1, 4),
    level: LEVELS[P.get('level')] ? P.get('level') : 'medium',
    seed: (P.get('seed') || '').slice(0, 24) || PAI.newSeed(),
  };

  const U = { cards: $('#cards'), out: $('#cardsOut'), presets: $('#presets'), botsSeg: $('#botsSeg'), roster: $('#roster'), lvlSeg: $('#lvlSeg'), lvlNote: $('#lvlNote'), seed: $('#seed') };

  function paintSetup() {
    U.cards.value = cfg.cards; U.out.textContent = cfg.cards;
    $$('button', U.presets).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === cfg.cards)));
    $$('button', U.botsSeg).forEach(b => b.setAttribute('aria-checked', String(+b.dataset.n === cfg.bots)));
    $$('button', U.lvlSeg).forEach(b => b.setAttribute('aria-checked', String(b.dataset.l === cfg.level)));
    U.lvlNote.textContent = LEVELS[cfg.level].note;
    U.roster.innerHTML = ROSTER[cfg.bots].map(id => { const b = BOTS.find(x => x.id === id); return `<span class="rbot" title="${esc(b.tag)}">${AV[b.id]}${esc(b.name)}</span>`; }).join('');
    U.seed.value = cfg.seed;
    const q = new URLSearchParams({ cards: cfg.cards, bots: cfg.bots, level: cfg.level, seed: cfg.seed });
    try { history.replaceState(null, '', '?' + q); } catch (e) { /* file:// */ }
  }
  [8, 17, 26, 52, 104].forEach(n => U.presets.append(el('button', { type: 'button', 'data-n': n, text: n, 'aria-pressed': 'false' })));
  [1, 2, 3, 4].forEach(n => U.botsSeg.append(el('button', { type: 'button', role: 'radio', 'data-n': n, text: n, 'aria-checked': 'false' })));
  Object.keys(LEVELS).forEach(l => U.lvlSeg.append(el('button', { type: 'button', role: 'radio', 'data-l': l, text: LEVELS[l].name, 'aria-checked': 'false' })));
  U.presets.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cfg.cards = +b.dataset.n; paintSetup(); PAI.sfx.tick(); } });
  U.cards.addEventListener('input', () => { cfg.cards = +U.cards.value; paintSetup(); });
  U.botsSeg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cfg.bots = +b.dataset.n; paintSetup(); PAI.sfx.tick(); } });
  U.lvlSeg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cfg.level = b.dataset.l; paintSetup(); PAI.sfx.tick(); } });
  U.seed.addEventListener('input', () => {
    const cc = PAI.classCode.parse(U.seed.value);    /* a pasted class code sets everything at once */
    if (cc) { Object.assign(cfg, cc); paintSetup(); PAI.ui.toast('Class code applied.', 'ok'); return; }
    cfg.seed = U.seed.value.trim().slice(0, 24) || cfg.seed;
  });
  U.seed.addEventListener('change', paintSetup);
  $('#btnShuffle').addEventListener('click', () => { cfg.seed = PAI.newSeed(); paintSetup(); PAI.sfx.flip(); });
  $('#btnCopy').addEventListener('click', () => {
    if (PAI.hosted) { PAI.ui.copy(PAI.classCode.make(cfg), 'Class code copied. Paste it into the seed box.'); return; }
    const q = new URLSearchParams({ cards: cfg.cards, bots: cfg.bots, level: cfg.level, seed: cfg.seed });
    const url = (document.baseURI || location.href).split(/[?#]/)[0] + '?' + q;
    PAI.ui.copy(url, 'Class link copied. Same seed, same deck.');
  });

  /* ------------------------------------------------------------ game state */

  const G = { phase: 'setup', deck: [], i: -1, players: [], bots: [], dealer: null, round: null, history: [], runId: 0, t0: 0, timers: [], manual: false, pending: null };
  const T = { stage: $('#stage'), judge: $('#judge'), seats: $('#seats'), hand: $('#hand'), deck: $('#deck'), deckCount: $('#deckCount'), deckCta: $('#deckCta'), hudCard: $('#hudCard'), hudDeck: $('#hudDeck'), hudTip: $('#hudTip'), myPile: $('#myPile'), myStreak: $('#myStreak') };
  const seatEls = {};

  function show(screen) {
    app.dataset.screen = screen;
    $('#setup').hidden = screen !== 'setup'; $('#table').hidden = screen !== 'table'; $('#end').hidden = screen !== 'end';
    $('#btnQuit').hidden = screen !== 'table';
    window.scrollTo(0, 0);
  }

  /* a deck that is balanced across the four outcomes, seeded, with no theme twice in a row */
  function buildDeck(n, rng) {
    const by = { TP: [], FP: [], TN: [], FN: [] };
    DECK.forEach(c => by[c.label].push(c));
    ORDER.forEach(l => (by[l] = rng.shuffle(by[l])));
    const per = Math.floor(n / 4), rem = n - per * 4, order = rng.shuffle(ORDER.slice());
    let picked = [];
    order.forEach((l, k) => { picked = picked.concat(by[l].slice(0, per + (k < rem ? 1 : 0))); });
    picked = rng.shuffle(picked);
    for (let i = 1; i < picked.length; i++) {
      if (picked[i].theme !== picked[i - 1].theme) continue;
      for (let j = i + 1; j < picked.length; j++) {
        if (picked[j].theme !== picked[i - 1].theme && (!picked[i + 1] || picked[j].theme !== picked[i + 1].theme || j === i + 1)) { [picked[i], picked[j]] = [picked[j], picked[i]]; break; }
      }
    }
    return picked;
  }

  /* ------------------------------------------------------------ building the table */

  function buildSeats() {
    T.seats.innerHTML = '';
    G.bots.forEach(b => {
      const s = el('div', { class: 'seat', 'data-id': b.id });
      s.innerHTML = `${AV[b.id]}<div class="seat__who"><b>${esc(b.name)}</b><span>${esc(b.tag)}</span></div><div class="seat__right"><span class="pile">${PAI.icon('layers')}<b class="num" data-pile>0</b></span><span data-call></span></div>`;
      T.seats.append(s);
      seatEls[b.id] = { root: s, pile: $('[data-pile]', s), call: $('[data-call]', s), pileWrap: $('.pile', s) };
    });
  }

  function buildHand() {
    T.hand.innerHTML = '';
    ORDER.forEach((l, i) => {
      const b = el('button', { class: `rcard rcard--${l}`, type: 'button', 'data-label': l, 'aria-label': `${LAB[l].name}, key ${i + 1}`, disabled: true });
      b.innerHTML = `<span class="rcard__key"><kbd>${i + 1}</kbd></span><span class="rcard__word"><small>${LAB[l].w1}</small>${LAB[l].w2}</span>${mxHtml(l)}`;
      b.addEventListener('click', () => humanPlay(l));
      T.hand.append(b);
    });
  }

  function itemCard(card, back) {
    const dark = lum(card.color) < 0.3;
    const c = el('div', { class: 'icard' + (back ? ' is-back' : '') });
    c.style.setProperty('--theme', card.color); c.style.setProperty('--theme-ink', dark ? '#fbfaf6' : '#14181f');
    const pred = card.pred === 'pos' ? `<b>${esc(card.theme)}</b>` : `<b class="neg">not ${esc(card.theme)}</b>`;
    c.innerHTML = `<div class="icard__inner">
      <div class="icard__face icard__front">
        <header class="icard__head"><span class="icard__no">#${card.id}</span><h3>${esc(card.theme)}</h3></header>
        <p class="icard__pred"><span>prediction =</span>${pred}</p>
        <figure class="icard__photo" style="--img:url('${IMG(card)}')"><img src="${IMG(card)}" alt="${esc(card.caption)}" decoding="async"></figure>
        <p class="icard__pred flip"><span>prediction =</span>${pred}</p>
        <footer class="icard__head flip"><h3>${esc(card.theme)}</h3></footer>
      </div>
      <div class="icard__face icard__back"></div></div>`;
    return c;
  }

  /* ------------------------------------------------------------ starting a game */

  function startGame() {
    G.runId++;
    const rng = PAI.rng(cfg.seed + ':deck:' + cfg.cards);
    Object.assign(G, { phase: 'wait-flip', deck: buildDeck(cfg.cards, rng), i: -1, dealer: null, round: null, history: [], manual: false, pending: null });
    G.bots = ROSTER[cfg.bots].map(id => Object.assign({ pile: 0 }, BOTS.find(b => b.id === id)));
    G.me = { pile: 0, streak: 0, best: 0 };
    G.timers.forEach(clearTimeout); G.timers = [];
    T.stage.innerHTML = ''; T.judge.innerHTML = '';
    buildSeats(); buildHand();
    T.myPile.textContent = '0'; T.myStreak.textContent = '';
    Object.keys(seatEls).forEach(k => { if (!G.bots.find(b => b.id === k)) delete seatEls[k]; });
    $('#btnQuit').hidden = false;
    show('table');
    paintHud();
    setDeck(false, 'Dealing…');
    G.deck.slice(0, 3).forEach(c => (new Image().src = IMG(c)));
    PAI.sfx.flip();
    sleep(700).then(() => flipNext(G.runId));
  }

  function paintHud() {
    const n = G.deck.length;
    T.hudCard.textContent = `${Math.max(G.i + 1, 0)} / ${n}`;
    const left = n - Math.max(G.i + 1, 0);
    T.hudDeck.textContent = left; T.deckCount.textContent = left;
    $('.deck__stack', T.deck).style.opacity = left ? 1 : 0.15;
  }
  function setDeck(ready, cta) { T.deck.disabled = !ready; T.deck.classList.toggle('is-ready', !!ready); T.deckCta.textContent = cta || ''; }
  function tip(text) { T.hudTip.textContent = text || ''; }

  /* ------------------------------------------------------------ one round */

  async function flipNext(run) {
    if (run !== G.runId || (G.phase !== 'wait-flip')) return;
    G.phase = 'flipping';
    setDeck(false, '');
    const prevCard = G.round && G.round.cardEl, prevWinner = G.round && G.round.winner;
    G.i++;
    const card = G.deck[G.i];
    G.round = { card, events: [], locked: new Set(), winner: null, you: null, plans: [], i: G.i, cardEl: null }; G.pending = null;
    paintHud();
    T.judge.innerHTML = '';
    clearSeatMarks();
    $$('.rcard', T.hand).forEach(b => b.classList.remove('is-played', 'is-wrong', 'is-right', 'is-dim'));
    /* the old card goes to its winner while the new one comes in */
    if (prevCard) flyToPile(prevCard, prevWinner);
    const c = itemCard(card, true);
    T.stage.append(c);
    G.round.cardEl = c;
    const dr = T.deck.getBoundingClientRect(), cr = c.getBoundingClientRect();
    if (!PAI.reduced && cr.width) {
      const from = dr.width ? `translate(${dr.left + dr.width / 2 - (cr.left + cr.width / 2)}px, ${dr.top + dr.height / 2 - (cr.top + cr.height / 2)}px) scale(0.32) rotate(-8deg)` : 'translateY(-40px) scale(0.9)';
      c.animate([{ transform: from, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
    PAI.sfx.flip();
    await sleep(420); if (run !== G.runId) return;
    c.classList.remove('is-back');
    await sleep(520); if (run !== G.runId) return;
    /* live */
    G.phase = 'live'; G.t0 = performance.now();
    $$('.rcard', T.hand).forEach(b => (b.disabled = false));
    const lv = LEVELS[cfg.level];
    tip(lv.helper >= 1 ? 'Two questions. Was the model right (true or false)? What did it say (positive or negative)?' : '');
    planBots();
    (G.deck[G.i + 1] || G.deck[G.i + 2]) && [1, 2].forEach(k => { const n = G.deck[G.i + k]; if (n) new Image().src = IMG(n); });
  }

  function planBots() {
    const R = G.round, r = PAI.rng(`${cfg.seed}:r${R.i}`), lv = LEVELS[cfg.level];
    const hard = R.card.label === 'FP' || R.card.label === 'FN';
    G.bots.forEach(b => {
      const t = clamp(lv.base * 1000 * b.speed * Math.exp(r.normal() * 0.28) * (hard ? 1.18 : 1) + 450, 650, 9000);
      let label = R.card.label;
      const p = clamp(lv.err * b.slip * (b.flaw === 'item' || b.flaw === 'pred' ? 1.8 : 1), 0, 0.6);
      if (r() < p) { const f = flawLabel(b.flaw, R.card, r); if (f !== R.card.label) label = f; }
      R.plans.push({ bot: b, t, label });
      G.timers.push(setTimeout(() => botPlay(b, label, t, G.runId, R.i), t));
      const s = seatEls[b.id]; s.call.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span>';
    });
  }

  function flawLabel(flaw, card, r) {
    if (flaw === 'item') return card.actual === 'pos' ? 'TP' : 'TN';
    if (flaw === 'pred') return card.pred === 'pos' ? 'TP' : 'TN';
    if (flaw === 'flip') return { TP: 'FP', FP: 'TP', TN: 'FN', FN: 'TN' }[card.label];
    return r.pick(ORDER.filter(l => l !== card.label));
  }

  /* opponents never take a card while the tab is hidden, and wait a moment after you come back */
  let resumeAt = 0;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resumeAt = performance.now() + 1800; });
  function botPlay(b, label, t, run, ri) {
    if (run !== G.runId || G.phase !== 'live' || G.round.i !== ri) return;
    if (document.hidden || performance.now() < resumeAt) { G.timers.push(setTimeout(() => botPlay(b, label, t, run, ri), 300)); return; }
    onPlay(b.id, label, t);
  }

  function humanPlay(label) {
    if (G.phase !== 'live' || G.round.locked.has('you') || G.round.you) return;
    onPlay('you', label, performance.now() - G.t0);
  }

  function onPlay(who, label, t) {
    const R = G.round, correct = label === R.card.label;
    R.events.push({ who, label, t, correct });
    PAI.sfx.slap();
    if (who === 'you') {
      R.you = { label, t, correct };
      $$('.rcard', T.hand).forEach(b => { const me = b.dataset.label === label; b.classList.toggle('is-played', me); b.classList.toggle('is-dim', !me); b.disabled = true; if (me) b.classList.add(correct ? 'is-right' : 'is-wrong'); });
    } else {
      const s = seatEls[who];
      s.call.innerHTML = chip(label, correct ? 'is-right' : 'is-wrong');
    }
    if (correct && !R.winner) { R.winner = who; endRound(); return; }
    R.locked.add(who);
    if (R.locked.size >= G.bots.length + 1) endRound();
  }

  function clearSeatMarks() {
    Object.values(seatEls).forEach(s => { s.root.classList.remove('is-winner', 'is-late'); s.call.innerHTML = ''; });
  }

  async function endRound() {
    if (G.phase !== 'live') return;
    G.phase = 'resolved';
    G.timers.forEach(clearTimeout); G.timers = [];
    const R = G.round, card = R.card, w = R.winner, run = G.runId;
    /* who was too slow */
    Object.keys(seatEls).forEach(id => { const done = R.events.some(e => e.who === id); if (!done) { seatEls[id].root.classList.add('is-late'); seatEls[id].call.innerHTML = ''; } });
    if (w && w !== 'you') { seatEls[w].root.classList.add('is-winner'); }
    /* tally */
    if (w === 'you') { G.me.pile++; G.me.streak++; G.me.best = Math.max(G.me.best, G.me.streak); }
    else { if (R.you && !R.you.correct) G.me.streak = 0; else if (w) G.me.streak = 0; }
    if (w && w !== 'you') G.bots.find(b => b.id === w).pile++;
    T.myPile.textContent = G.me.pile;
    T.myStreak.textContent = G.me.streak >= 2 ? `${G.me.streak} in a row` : '';
    G.bots.forEach(b => { seatEls[b.id].pile.textContent = b.pile; });
    G.history.push({ card, winner: w, events: R.events.slice(), you: R.you });
    /* the stamp */
    const stamp = el('div', { class: `stamp stamp--${card.label}` });
    stamp.innerHTML = `${LAB[card.label].w1}<br>${LAB[card.label].w2}<small>${LAB[card.label].right ? 'model right' : 'model wrong'} · said ${LAB[card.label].said === 'pos' ? 'yes' : 'no'}</small>`;
    R.cardEl.append(stamp);
    R.cardEl.classList.add('is-bump');
    PAI.sfx.stamp();
    if (R.you) { sleep(160).then(() => (R.you.correct && w === 'you' ? PAI.sfx.ok() : PAI.sfx.bad())); }
    if (w === 'you') { const r = R.cardEl.getBoundingClientRect(); PAI.ui.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 34, speed: 8 }); }
    showJudge();
    /* what happens next */
    const last = G.i + 1 >= G.deck.length;
    const humanWon = w === 'you', humanErr = R.you && !R.you.correct;
    if (w) G.dealer = w;
    if (last) {
      tip('That was the last card.');
      setDeck(false, '');
      appendNext('See the results', () => endGame(run));
      return;
    }
    if (humanWon || humanErr || !w) {
      G.manual = true; G.phase = 'wait-flip';
      setDeck(true, humanWon ? 'You won it. Flip the next card' : 'Flip the next card');
      tip(humanErr ? 'Read the verdict, then flip.' : '');
      appendNext('Next card', () => flipNext(run));
    } else {
      G.manual = false; G.phase = 'wait-flip';
      const dealer = G.bots.find(b => b.id === w);
      setDeck(false, `${dealer.name} flips…`);
      tip(`${dealer.name} won it and flips the next card.`);
      await sleep(2100); if (run !== G.runId) return;
      flipNext(run);
    }
  }

  function appendNext(label, fn) {
    const b = el('button', { class: 'btn btn--go judge__next', type: 'button', html: `${esc(label)} <kbd>Space</kbd>` });
    b.addEventListener('click', fn);
    const card = $('.judge__card', T.judge); if (card) card.append(b);
    G.pending = fn;
  }
  T.deck.addEventListener('click', () => { if (G.phase === 'wait-flip' && G.manual && !T.deck.disabled) flipNext(G.runId); });

  function showJudge() {
    const R = G.round, card = R.card, L = LAB[card.label];
    const posName = esc(card.theme), negName = 'not ' + posName;
    const w = R.winner, winB = w && w !== 'you' ? G.bots.find(b => b.id === w) : null;
    const who = !w ? 'Nobody got it right, so nobody takes the card.' : w === 'you' ? `You called it in <b>${fmtS(R.events.find(e => e.who === 'you' && e.correct).t)}</b>.` : `${esc(winB.name)} called it in <b>${fmtS(R.events.find(e => e.who === w).t)}</b>.`;
    const rule = {
      TP: `The model said <b>positive</b> and the picture really is a ${posName}. The model is right, so <b>True</b>. It said positive: <b>True Positive</b>.`,
      FP: `The model said <b>positive</b> but the picture is not a ${posName}. The model is wrong, so <b>False</b>. It said positive: <b>False Positive</b>.`,
      TN: `The model said <b>negative</b> and the picture is not a ${posName}. The model is right, so <b>True</b>. It said negative: <b>True Negative</b>.`,
      FN: `The model said <b>negative</b> but the picture is a ${posName}. The model is wrong, so <b>False</b>. It said negative: <b>False Negative</b>.`,
    }[card.label];
    let yours = '';
    if (R.you) yours = `<p><span>Your call</span><span>${chip(R.you.label, R.you.correct ? 'is-right' : 'is-wrong')} ${R.you.correct ? '' : `It was ${chip(card.label)}`}</span></p>`;
    else if (w) yours = `<p><span>Your call</span><span>You did not call this one.</span></p>`;
    const wrongBots = R.events.filter(e => e.who !== 'you' && !e.correct).map(e => { const b = G.bots.find(x => x.id === e.who); return `${esc(b.name)} called ${e.label}`; });
    T.judge.innerHTML = `<div class="judge__card">
      <div class="judge__verdict">${chip(card.label)}<h3>${L.name}</h3></div>
      <div class="judge__rows">
        <p><span>Picture</span><span><b>${esc(card.caption)}</b></span></p>
        <p><span>Really is</span><span><b>${card.actual === 'pos' ? posName : negName}</b> (${card.actual === 'pos' ? 'positive' : 'negative'})</span></p>
        <p><span>Model said</span><span><b>${card.pred === 'pos' ? posName : negName}</b> (${card.pred === 'pos' ? 'positive' : 'negative'})</span></p>
        ${yours}
      </div>
      <p class="judge__rule">${rule}</p>
      ${LEVELS[cfg.level].helper === 2 ? mxHtml(card.label) : ''}
      <p class="judge__who">${PAI.icon('timer')}<span>${who}${wrongBots.length ? ' Wrong calls: ' + wrongBots.join(', ') + '.' : ''}</span></p>
    </div>`;
  }

  /* the winner takes the card */
  function flyToPile(cardEl, winner) {
    if (!cardEl || !cardEl.isConnected) return;
    const target = !winner ? null : winner === 'you' ? $('.me__pile') : seatEls[winner].pileWrap;
    if (PAI.reduced) { cardEl.remove(); return; }
    if (!target) {                                         // nobody took it: it slips away
      const an = cardEl.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(24px) scale(0.92)' }], { duration: 380, easing: 'ease-in', fill: 'forwards' });
      an.onfinish = () => cardEl.remove();
      return;
    }
    const a = cardEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    const clone = cardEl; clone.style.position = 'fixed'; clone.style.left = a.left + 'px'; clone.style.top = a.top + 'px'; clone.style.width = a.width + 'px'; clone.style.height = a.height + 'px'; clone.style.zIndex = 60; clone.style.pointerEvents = 'none';
    document.body.append(clone);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const an = clone.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(0.12) rotate(14deg)`, opacity: 0.2 }], { duration: 560, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' });
    an.onfinish = () => clone.remove();
    PAI.sfx.flip();
  }

  /* ------------------------------------------------------------ the end */

  async function endGame(run) {
    if (run !== G.runId || G.phase === 'over') return;
    G.phase = 'over';
    const last = G.round && G.round.cardEl; if (last) flyToPile(last, G.round.winner);
    await sleep(350); if (run !== G.runId) return;
    renderEnd();
    show('end');
  }

  function renderEnd() {
    const H = G.history, n = G.deck.length;
    const mine = H.filter(h => h.you);
    const correct = mine.filter(h => h.you.correct);
    const wins = G.me.pile;
    const board = [{ id: 'you', name: 'You', pile: G.me.pile }].concat(G.bots.map(b => ({ id: b.id, name: b.name, pile: b.pile })));
    board.sort((a, b) => b.pile - a.pile);
    const top = board[0], youRank = board.findIndex(b => b.id === 'you') + 1;
    const tie = board.filter(b => b.pile === top.pile).length > 1;
    const head = tie && board[youRank - 1].pile === top.pile ? 'A tie at the top.' : top.id === 'you' ? `You took ${wins} of ${n}.` : `${top.name} took the deck.`;
    const sub = top.id === 'you' && !tie ? 'Fastest and right, more often than anyone at the table.' : `You finished ${['first', 'second', 'third', 'fourth', 'fifth'][youRank - 1]} with ${plural(wins, 'card')}.`;
    const times = correct.map(h => h.you.t).sort((a, b) => a - b);
    const med = times.length ? times[Math.floor(times.length / 2)] : 0;
    const acc = mine.length ? Math.round((correct.length / mine.length) * 100) : 0;

    /* the player's own confusion matrix over the four outcomes */
    const M = {}; ORDER.forEach(a => { M[a] = {}; ORDER.forEach(b => (M[a][b] = 0)); });
    mine.forEach(h => { M[h.card.label][h.you.label]++; });
    let worst = null, wc = 0; ORDER.forEach(a => ORDER.forEach(b => { if (a !== b && M[a][b] > wc) { wc = M[a][b]; worst = [a, b]; } }));
    const slip = worst ? `Your most common slip: calling <b>${worst[1]}</b> when it was <b>${worst[0]}</b> (${wc}×). ${slipHint(worst[0], worst[1])}` : mine.length ? 'No slips. Every call you made was right.' : 'You did not make any calls.';

    /* the model's own confusion matrix on this deck */
    const C = { TP: 0, FP: 0, TN: 0, FN: 0 }; G.deck.forEach(c => C[c.label]++);
    const f1 = (2 * C.TP) / Math.max(1, 2 * C.TP + C.FP + C.FN);
    const prec = C.TP / Math.max(1, C.TP + C.FP), rec = C.TP / Math.max(1, C.TP + C.FN), accM = (C.TP + C.TN) / n;
    const pct = x => (x * 100).toFixed(0) + '%';

    /* opponents' slips */
    const slips = G.bots.map(b => {
      const bad = H.flatMap(h => h.events.filter(e => e.who === b.id && !e.correct).map(e => `${h.card.label} called ${e.label}`));
      return { b, bad };
    });
    const wrongs = mine.filter(h => !h.you.correct);

    const rows = ORDER.map(a => `<tr><th><span class="tag tag--${a}">${a}</span></th>${ORDER.map(b => { const v = M[a][b]; return `<td class="${a === b ? 'is-diag' : v ? 'is-miss' : ''}${v ? '' : ' is-zero'}">${v}</td>`; }).join('')}</tr>`).join('');

    $('#end').innerHTML = `
      <div class="end__head">
        <h2>${head}</h2><p>${sub}</p>
        <div class="end__actions">
          <button class="btn btn--go btn--lg" id="eAgain">${PAI.icon('rotate-ccw')}Same deck again</button>
          <button class="btn btn--lg" id="eNew">${PAI.icon('shuffle')}New deck</button>
          <button class="btn btn--lg" id="eSetup">${PAI.icon('settings-2')}Change settings</button>
          <button class="btn btn--lg" id="eCase">${PAI.icon('flask-conical')}What you just did</button>
        </div>
      </div>

      <section>
        <h3>Final piles</h3>
        <div class="stand">${board.map((p, i) => `<div class="stand__row${p.id === 'you' ? ' is-you' : ''}${i === 0 ? ' is-top' : ''}">${AV[p.id]}<b>${esc(p.name)}</b><div class="stand__bar"><i style="width:${(p.pile / Math.max(1, top.pile)) * 100}%;animation-delay:${i * 0.08}s"></i></div><span class="num">${p.pile}</span></div>`).join('')}</div>
      </section>

      <div class="end__cols">
        <section>
          <h3>Your calls</h3>
          <div class="stats">
            <span class="chip chip--ok">${correct.length} of ${mine.length} right (${acc}%)</span>
            ${times.length ? `<span class="chip">fastest ${fmtS(times[0])}</span><span class="chip">typical ${fmtS(med)}</span>` : ''}
            <span class="chip">${G.me.best} best streak</span>
          </div>
          <table class="tbl" aria-label="Your calls: rows are the right answer, columns are what you called">
            <thead><tr><th>right ↓ / you called →</th>${ORDER.map(l => `<th>${l}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <p class="note">${slip}</p>
          <p class="note">This table is a confusion matrix too, with four classes instead of two. The diagonal is what you got right.</p>
        </section>

        <section>
          <h3>The model on these ${n} cards</h3>
          <div class="model2" role="img" aria-label="Model confusion matrix: TP ${C.TP}, FN ${C.FN}, FP ${C.FP}, TN ${C.TN}">
            <span></span><span>said positive</span><span>said negative</span>
            <span class="mx__row">really positive</span>
            <div class="model2__c model2__c--TP"><b>${C.TP}</b><span>TP</span></div><div class="model2__c model2__c--FN"><b>${C.FN}</b><span>FN</span></div>
            <span class="mx__row">really negative</span>
            <div class="model2__c model2__c--FP"><b>${C.FP}</b><span>FP</span></div><div class="model2__c model2__c--TN"><b>${C.TN}</b><span>TN</span></div>
          </div>
          <p class="note">Every card you called is one cell of this table. Count the green and red cells: how good do you think this model is?</p>
          <details class="next">
            <summary><span>What comes next: accuracy, precision, recall</span>${PAI.icon('chevron-down')}</summary>
            <div class="metrics">
              <div class="metric"><b>${pct(accM)}</b><span>accuracy<br>(TP + TN) / all = ${C.TP + C.TN} / ${n}</span></div>
              <div class="metric"><b>${pct(prec)}</b><span>precision<br>TP / (TP + FP) = ${C.TP} / ${C.TP + C.FP}</span></div>
              <div class="metric"><b>${pct(rec)}</b><span>recall<br>TP / (TP + FN) = ${C.TP} / ${C.TP + C.FN}</span></div>
              <div class="metric"><b>${pct(f1)}</b><span>F1<br>2·TP / (2·TP + FP + FN)</span></div>
            </div>
          </details>
        </section>
      </div>

      <section>
        <h3>Table talk</h3>
        <div class="stats">${slips.map(s => `<span class="chip">${esc(s.b.name)}: ${s.bad.length ? plural(s.bad.length, 'wrong call') + ' (' + s.bad.slice(0, 3).join(', ') + (s.bad.length > 3 ? '…' : '') + ')' : 'no wrong calls'}</span>`).join('')}</div>
        <p class="note">${slips.filter(s => s.bad.length).map(s => `<b>${esc(s.b.name)}</b> ${FLAW_TEXT[s.b.flaw]}.`).join(' ') || 'Nobody at the table slipped.'}</p>
      </section>

      ${wrongs.length ? `<section><h3>Worth another look</h3><div class="review">${wrongs.slice(0, 12).map(h => `<div class="rev"><div class="rev__img"><img src="${IMG(h.card)}" alt="${esc(h.card.caption)}" loading="lazy"></div><div class="rev__t"><b>${esc(h.card.theme)}</b><span>${esc(h.card.caption)}, prediction = ${h.card.pred === 'pos' ? esc(h.card.theme) : 'not ' + esc(h.card.theme)}</span><span class="rev__calls">You called ${chip(h.you.label, 'is-wrong')} It was ${chip(h.card.label)}</span></div></div>`).join('')}</div></section>` : ''}
    `;
    $('#eAgain').addEventListener('click', startGame);
    $('#eNew').addEventListener('click', () => { cfg.seed = PAI.newSeed(); paintSetup(); startGame(); });
    $('#eSetup').addEventListener('click', () => { show('setup'); paintSetup(); });
    $('#eCase').addEventListener('click', () => PAI.ui.finale('confusion', { actions: [{ label: 'Close', kind: 'go' }] }));
    PAI.sfx[top.id === 'you' ? 'win' : 'lose']();
    PAI.progress.merge('confusion', { played: (PAI.progress.get('confusion').played || 0) + 1 });
    PAI.progress.best('confusion', 'bestAccuracy', acc, true);
    if (top.id === 'you' && !tie) PAI.progress.merge('confusion', { won: (PAI.progress.get('confusion').won || 0) + 1 });
    if (top.id === 'you') { PAI.ui.burst(innerWidth / 2, innerHeight / 3, { count: 60, speed: 9 }); }
  }

  function slipHint(real, called) {
    const r = LAB[real], c = LAB[called];
    if (r.said === c.said && r.right !== c.right) return 'Same prediction, but you misjudged whether the model was right. Check the picture against what the model said.';
    if (r.right === c.right && r.said !== c.said) return 'You got right or wrong correctly but misread what the model said. Check the prediction line.';
    return 'You mixed up both questions. Take it one at a time: was the model right, then what did it say.';
  }

  /* ------------------------------------------------------------ rules + boot */

  function openRules(onClose) {
    PAI.ui.modal({
      title: 'The four calls',
      html: `
        <p>A model looks at a picture and answers one yes or no question: <b>is this a Banana?</b> Each card tells you the model's answer (<b>prediction</b>) and shows you the truth (the <b>picture</b>).</p>
        <div class="mx-wrap">${mxHtml('')}</div>
        <p>Ask yourself two questions, in this order:</p>
        <ol class="how" style="margin:0;padding:0">
          <li><span><b>Was the model right?</b> That is the first word: <b>True</b> or <b>False</b>.</span></li>
          <li><span><b>What did it say?</b> That is the second word: <b>Positive</b> (yes, it is one) or <b>Negative</b> (no, it is not).</span></li>
        </ol>
        <p><b>Example.</b> Prediction = Banana, picture = a green apple. The model said positive, but the picture is not a banana, so it was wrong. <b>False Positive.</b></p>
        <p><b>How the duel works.</b> Everyone calls the card. The fastest correct call takes it. A wrong call puts you out for that card. The winner flips the next one. Most cards wins. Keys <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd> play your cards.</p>`,
      actions: [{ label: 'Got it', kind: 'go' }], onClose,
    });
  }
  PAI.init({ help: () => openRules() });
  $('#setupForm').addEventListener('submit', e => { e.preventDefault(); startGame(); });
  $('#btnQuit').addEventListener('click', () => { G.runId++; G.timers.forEach(clearTimeout); G.timers = []; show('setup'); paintSetup(); });

  document.addEventListener('keydown', e => {
    if (app.dataset.screen !== 'table' || document.querySelector('.modal') || e.ctrlKey || e.metaKey || e.altKey || PAI.keyOwnedByControl(e)) return;
    if (e.key >= '1' && e.key <= '4') { e.preventDefault(); humanPlay(ORDER[+e.key - 1]); }
    else if ((e.key === ' ' || e.key === 'Enter') && G.phase === 'resolved' && G.pending) { e.preventDefault(); G.pending(); }     // the last card: on to the results
    else if ((e.key === ' ' || e.key === 'Enter') && G.phase === 'wait-flip' && G.manual && G.pending) { e.preventDefault(); if (!$('.judge__next', T.judge)) flipNext(G.runId); else G.pending(); }
  });

  paintSetup();
  show('setup');
  PAI.mountFx($('#ground'), 'halftone-screen', { source: 0, cell: 11, angle: 24, secondInk: 1, contrast: 1.5, drift: 0.015, calm: 0.55, calmX: 0.2, calmY: 0.5, size: 1.1 }, 5);
  if (!PAI.progress.get('confusion').seenRules) { PAI.progress.merge('confusion', { seenRules: true }); setTimeout(() => openRules(), 350); }

  window.CallIt = { G, cfg, startGame };
})();
