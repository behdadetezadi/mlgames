/* Pay Attention: the briefing. Five short pages: asking and answering, shares, order, the past only, many heads. */
(function (root) {
  'use strict';
  const T = String.raw, A = root.AT;
  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const chip = (x, y, w, t, cls, tc) => `<rect x="${x - w / 2}" y="${y - 15}" width="${w}" height="30" rx="7" class="bx ${cls || ''}"/><text x="${x}" y="${y + 5}" text-anchor="middle" class="${tc || 'tw'}">${t}</text>`;
  const arc = (x0, x1, y, w, col, op) => { const h = 26 + Math.abs(x1 - x0) * 0.42; return `<path d="M${x0} ${y} C${x0} ${y - h} ${x1} ${y - h} ${x1} ${y}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${op || 1}"/>`; };
  const C = '#00a6d6', H = '#ec6842', K = '#6cc24a';

  /* 1: one word looks back */
  const figLook = () => fig(440, 250,
    arc(352, 92, 118, 13, K) + arc(352, 180, 118, 3, C, 0.6) + arc(352, 266, 118, 2, C, 0.45) +
    chip(92, 140, 70, 'cat', 'bx--ok') + chip(180, 140, 70, 'was', '') + chip(266, 140, 76, 'hungry', '') + chip(352, 140, 60, 'it', 'bx--hot') +
    '<text x="92" y="180" text-anchor="middle" class="tl tok">key: “an animal”</text><text x="352" y="180" text-anchor="middle" class="tl thot">query:</text><text x="352" y="197" text-anchor="middle" class="tl thot">“who is it?”</text>' +
    '<text x="220" y="232" text-anchor="middle" class="tl">thicker arc = larger share of the attention</text>',
    'The word it looks back at cat, was and hungry. The arc to cat is by far the thickest');

  /* 2: the query you can turn */
  function figTurn(host) {
    const keys = [['cat', [1.3, 1.1]], ['ran', [-1.4, 0.7]], ['red', [0.3, -1.5]]];
    host.innerHTML = `<div class="demo"><svg class="fg" viewBox="0 0 440 250" role="img" aria-label="A query arrow among three keys, with the share each key gets"></svg>
      <div class="demo__ctl"><label for="bfA">direction<output>40°</output></label><input id="bfA" type="range" min="-180" max="180" step="5" value="40"></div>
      <div class="demo__ctl"><label for="bfL">length<output>1.0</output></label><input id="bfL" type="range" min="0" max="3" step="0.1" value="1"></div>
      <p class="demo__msg" aria-live="polite"></p></div>`;
    const svg = host.querySelector('svg'), a = host.querySelector('#bfA'), l = host.querySelector('#bfL'), o = host.querySelectorAll('output'), msg = host.querySelector('.demo__msg');
    const paint = () => {
      const an = +a.value * Math.PI / 180, L = +l.value, q = [L * Math.cos(an), L * Math.sin(an)], r = A.attend(q, keys.map(k => k[1]), 1), X = x => 125 + x * 36, Y = y => 125 - y * 36, top = r.shares.indexOf(Math.max(...r.shares));
      o[0].textContent = a.value + '°'; o[1].textContent = L.toFixed(1);
      svg.innerHTML = '<line x1="10" y1="125" x2="240" y2="125" class="ln ln--dim"/><line x1="125" y1="10" x2="125" y2="240" class="ln ln--dim"/>' +
        keys.map(([w, k], i) => `<circle cx="${X(k[0])}" cy="${Y(k[1])}" r="${(5 + 10 * r.shares[i]).toFixed(1)}" class="mk mk--live"/><text x="${X(k[0])}" y="${Y(k[1]) - 18}" text-anchor="middle" class="tb">${w}</text>`).join('') +
        `<line x1="125" y1="125" x2="${X(q[0]).toFixed(1)}" y2="${Y(q[1]).toFixed(1)}" stroke="${H}" stroke-width="4.5" stroke-linecap="round"/><circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="7" fill="${H}" stroke="#fff" stroke-width="2"/>` +
        keys.map(([w], i) => { const y = 62 + i * 56; return `<text x="262" y="${y}" class="tw">${w}</text><text x="428" y="${y}" text-anchor="end" class="tl">score ${r.scores[i].toFixed(1).replace('-', '−')}</text><rect x="262" y="${y + 8}" width="122" height="12" rx="3" fill="rgba(170,195,225,.12)"/><rect x="262" y="${y + 8}" width="${(122 * r.shares[i]).toFixed(1)}" height="12" rx="3" fill="${i === top ? K : C}"/><text x="428" y="${y + 19}" text-anchor="end">${Math.round(r.shares[i] * 100)}%</text>`; }).join('');
      msg.innerHTML = L < 0.25 ? 'An arrow with no length asks for nothing, so everyone gets the same share.' : r.shares[top] > 0.9 ? `<b>${keys[top][0]}</b> takes almost everything. Make the arrow shorter to soften it.` : `<b>${keys[top][0]}</b> lies closest to the arrow. Make the arrow longer and the choice gets sharper.`;
    };
    a.addEventListener('input', paint); l.addEventListener('input', paint); paint();
  }

  /* 3: a bag of words */
  const figBag = () => fig(440, 250,
    '<text x="110" y="30" text-anchor="middle" class="tl">not news</text><text x="330" y="30" text-anchor="middle" class="tl">front page</text>' +
    [[110, ['dog', 'bites', 'man']], [330, ['man', 'bites', 'dog']]].map(([x, w]) => w.map((t, i) => chip(x - 66 + i * 66, 62, 60, t, t === 'bites' ? 'bx--hot' : t === 'dog' ? 'bx--live' : 'bx--ok')).join('')).join('') +
    '<path d="M110 88 C110 116 190 112 200 132 M330 88 C330 116 250 112 240 132" class="ln"/>' +
    '<rect x="126" y="138" width="190" height="62" rx="12" class="bx bx--warn"/>' + chip(163, 169, 48, 'man', 'bx--ok') + chip(217, 169, 48, 'dog', 'bx--live') + chip(275, 169, 56, 'bites', 'bx--hot') +
    '<text x="220" y="228" text-anchor="middle" class="tl">to dot products, both are the same bag of words</text>',
    'Dog bites man and man bites dog both fall into the same bag of three words');

  /* 4: the past only */
  const figPast = () => {
    const w = ['the', 'cat', 'sat', 'on'], x0 = 170, c = 42, y0 = 50;
    return fig(440, 250, w.map((t, i) => `<text x="${x0 - 12}" y="${y0 + i * c + 26}" text-anchor="end" class="tw">${t}</text><text x="${x0 + i * c + c / 2}" y="${y0 - 10}" text-anchor="middle" class="tl">${t}</text>`).join('') +
      w.map((_, i) => w.map((__, j) => `<rect x="${x0 + j * c}" y="${y0 + i * c}" width="${c - 3}" height="${c - 3}" rx="4" fill="${j > i ? 'rgba(170,195,225,.07)' : `rgba(0,166,214,${(0.25 + 0.5 * (j + 1) / (i + 1)).toFixed(2)})`}"/>${j > i ? `<text x="${x0 + j * c + 20}" y="${y0 + i * c + 25}" text-anchor="middle" class="tl">?</text>` : ''}`).join('')).join('') +
      '<text x="70" y="140" text-anchor="middle" class="tl thot">looks ↓</text><text x="220" y="240" text-anchor="middle" class="tl">should a word see what comes after it?</text>',
      'A grid of who may look at whom for the words the, cat, sat, on. The cells above the diagonal carry question marks');
  };

  /* 5: many heads */
  const figHeads = () => fig(440, 250,
    arc(330, 110, 96, 8, C) + arc(330, 256, 96, 8, H) +
    chip(110, 118, 64, 'Anna', 'bx--live') + chip(184, 118, 56, 'met', '') + chip(256, 118, 64, 'Boris', 'bx--hot') + chip(330, 118, 60, 'who', 'bx--warn') +
    '<text x="110" y="158" text-anchor="middle" class="tl tlive">head 1: who acts?</text><text x="300" y="158" text-anchor="middle" class="tl thot">head 2: the word before</text>' +
    '<text x="220" y="196" text-anchor="middle" class="tb">GPT-2 small: 12 layers × 12 heads = 144</text><text x="220" y="222" text-anchor="middle" class="tl">each with its own query, learned, not programmed</text>',
    'The word who sends out two arcs from two heads: one to Anna, one to Boris');

  const PAGES = [
    { kicker: 'The idea', title: 'Words look at other words',
      body: '<p>What does “it” mean? Alone, nothing. You look back at the words that matter and borrow their meaning. <b>Attention</b> is the step that lets a language model do that.</p><p>Every word plays two parts. It holds up a <b>key</b> that says what it is, and it sends out a <b>query</b> that says what it is looking for.</p>',
      figure: h => { h.innerHTML = figLook(); } },
    { kicker: 'Scores and shares', title: 'Compare, then share out',
      body: '<p>Query and key are lists of numbers. Multiply them pair by pair and add up: the <b>dot product</b> is large when the two point the same way.</p><p><b>Softmax</b> then turns the scores into shares that add up to 100%. Turn the arrow and see who wins.</p><p>Each word also carries a third list, its <b>value</b>. The word that looks collects the values, each in proportion to its share.</p>',
      formulas: [{ label: 'Score', tex: T`q \cdot k = q_1 k_1 + q_2 k_2` }, { label: 'Share of word i', tex: T`\text{share}_i = \dfrac{e^{\,\text{score}_i}}{\sum_j e^{\,\text{score}_j}}` }],
      figure: h => figTurn(h) },
    { kicker: 'Order', title: 'A bag of words has no order',
      body: '<p>A dot product compares two words and nothing else. It does not know which came first, so shuffling the sentence changes nothing.</p><p>That is why every word also gets a <b>position signal</b>, mixed into its numbers.</p>',
      figure: h => { h.innerHTML = figBag(); } },
    { kicker: 'Training', title: 'What may a word see?',
      body: '<p>A chatbot writes one word at a time, so while it practises, no word should learn from words that come later. A <b>mask</b> decides who may look at whom.</p><p>Read the grid row by row: the row is the word that is <b>looking</b>.</p>',
      figure: h => { h.innerHTML = figPast(); } },
    { kicker: 'Many heads', title: 'One question is not enough',
      body: '<p>One query can only ask one thing. So models run many <b>heads</b> side by side and in layers, each with its own way of asking.</p><p>In the last level you read real heads from GPT-2. Remember what an arc is: a sign of <b>where</b> the model looked, not proof of <b>why</b> it answered.</p>',
      figure: h => { h.innerHTML = figHeads(); } },
  ];
  root.AT_BRIEF = { pages: PAGES };
})(window);
