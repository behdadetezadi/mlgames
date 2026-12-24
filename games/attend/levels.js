/* Pay Attention: seven levels. The numbers behind levels 1 to 6 are made up for the game; level 7 is real attention from GPT-2 small.
   Every level has start(), solution() and check(state), so the tests can play it without a page. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const AT = node ? require('./engine.js') : root.AT, GPT = node ? require('./gpt2-heads.js') : root.AT_GPT2;
  const RAD = Math.PI / 180, TOY = 'The words are real; the numbers behind them are made up for this game. A real model learns them.';

  const LEVELS = [
    {
      id: 1, name: 'Who Is It?', concept: 'query, key, dot product', mode: 'score', submits: 0, slips: 3,
      goalHtml: 'Work out the <b>three scores</b>, then say who <b>“it”</b> is. Two rounds, at most <b>3 slips</b>.',
      case: { title: 'A cup and a bag', simulated: true, note: TOY,
        story: '“The cup will not fit in the bag: it is too big.” You know at once that <b>it</b> is the cup. Change “big” to “small” and it is the bag. How can a machine tell?',
        real: 'In 2017 Google researchers showed this effect in the first Transformer. In “The animal didn’t cross the street because it was too tired”, one attention head tied <b>it</b> to the animal. With “wide” in place of “tired”, it moved to the street.' },
      lesson: ['Every word holds up a <b>key</b>: a few numbers that say what it is.', 'The word that is looking sends out a <b>query</b>: a few numbers that say what it wants.', 'Multiply them pair by pair and add up. That is the <b>dot product</b>, and the highest score wins.'],
      cand: [{ word: 'cup', key: [1, 3] }, { word: 'bag', key: [3, 1] }, { word: 'fit', key: [-2, -1] }],
      axes: ['holds things', 'gets packed'],
      rounds: [
        { words: ['The', 'cup', 'will', 'not', 'fit', 'in', 'the', 'bag:', 'it', 'is', 'too', 'big.'], from: 8, at: [1, 7, 4], q: [-1, 3], ans: 0, say: 'too <b>big</b>' },
        { words: ['The', 'cup', 'will', 'not', 'fit', 'in', 'the', 'bag:', 'it', 'is', 'too', 'small.'], from: 8, at: [1, 7, 4], q: [3, -1], ans: 1, say: 'too <b>small</b>' },
      ],
      start: () => ({ typed: [[null, null, null], [null, null, null]], pick: [null, null] }),
      solution() { return { typed: this.rounds.map(r => this.cand.map(c => AT.dot(r.q, c.key))), pick: this.rounds.map(r => r.ans) }; },
      check(s) { return { ok: this.rounds.every((r, i) => s.pick[i] === r.ans && this.cand.every((c, j) => s.typed[i][j] === AT.dot(r.q, c.key))) }; },
    },
    {
      id: 2, name: 'Soft Choice', concept: 'softmax and scaling', mode: 'soft', submits: 2,
      goalHtml: '<b>not</b> and <b>film</b> each need at least <b>22%</b>, all other words together at most <b>25%</b>. The last size is <b>blind</b>.',
      case: { title: 'Was it any good?', simulated: true, note: TOY,
        story: 'A review says “The film was not good at all”. To read <b>good</b> correctly you need two other words: <b>not</b>, which flips it, and <b>film</b>, which says what it is about. One winner is not enough.',
        real: 'The formula in the 2017 Transformer paper divides every score by √d. Each head there uses d = 64 numbers per key, so it divides by 8. GPT-2 does the same.' },
      lesson: ['<b>Softmax</b> turns scores into shares that add up to 100%. Large gaps between scores become very large gaps between shares.', 'The more numbers in a key (<b>d</b>), the further apart the scores drift, just because there are more products to add. Then one word takes everything.', 'Divide the scores first. Find the right divisor for two sizes, spot the rule, and use it on a third <b>without seeing the result</b>.'],
      words: ['The', 'film', 'was', 'not', 'good', 'at', 'all'], from: 4, want: [1, 3], z: [-0.6, 1.7, 0.1, 2.6, 0.2, -0.9, 0.3],
      rounds: [{ d: 4 }, { d: 16 }, { d: 100, blind: true }], slider: { min: 1, max: 30, step: 0.5 }, need: 0.22, rest: 0.25,
      scores(d) { return this.z.map(v => v * Math.sqrt(d)); },
      judge(d, div) { const p = AT.softmax(this.scores(d), div), a = p[this.want[0]], b = p[this.want[1]]; return { p, rest: 1 - a - b, ok: a >= this.need && b >= this.need && 1 - a - b <= this.rest }; },
      start: () => ({ div: [1, 1, 1] }),
      solution: () => ({ div: [2, 4, 10] }),
      check(s) { return { ok: this.rounds.every((r, i) => this.judge(r.d, s.div[i]).ok) }; },
    },
    {
      id: 3, name: 'One Arrow', concept: 'aiming a query', mode: 'aim', submits: 2,
      goalHtml: 'With <b>one</b> query, give the right word at least <b>65%</b> in all three sentences, and in <b>two hidden ones</b>.',
      case: { title: 'Is or are?', simulated: true, note: TOY,
        story: '“The keys to the old cabinet <b>are</b> …” Are, not is, because the <b>keys</b> decide, although <b>cabinet</b> stands closer. The word that picks the verb must find the real subject every time.',
        real: '“The keys to the cabinet” is a classic test sentence. Researchers use sentences like it to check whether a language model tracks the real subject or just the nearest noun.' },
      lesson: ['The query is an arrow. Words whose keys lie <b>in the same direction</b> score high.', 'The <b>length</b> of the arrow matters too: longer means bigger scores, and a sharper choice.', 'A head has one way of asking, for every sentence it will ever read. Aim it at “plural noun”, not at one word.'],
      axes: ['is a noun', 'is plural'], reach: 3, need: 0.65, div: Math.SQRT2,
      sentences: [
        { words: ['The', 'keys', 'to', 'the', 'old', 'cabinet', 'are'], t: 1, keys: [[-1.4, -0.2], [1.3, 1.2], [-1.6, -0.5], [-1.4, -0.2], [-0.5, -0.3], [1.7, -0.9]] },
        { words: ['These', 'pictures', 'by', 'my', 'sister', 'are'], t: 1, keys: [[-1.0, 1.7], [1.5, 1.0], [-1.6, -0.5], [-1.2, -0.7], [1.8, -1.0]] },
        { words: ['Both', 'students', 'near', 'the', 'tree', 'are'], t: 1, keys: [[-0.8, 1.8], [1.1, 1.4], [-1.5, -0.4], [-1.4, -0.2], [1.9, -0.6]] },
        { words: ['The', 'cats', 'behind', 'the', 'door', 'are'], t: 1, hidden: true, keys: [[-1.4, -0.2], [1.4, 1.3], [-1.5, -0.6], [-1.4, -0.2], [1.8, -0.8]] },
        { words: ['Many', 'books', 'about', 'this', 'war', 'are'], t: 1, hidden: true, keys: [[-0.9, 1.8], [1.2, 1.1], [-1.6, -0.4], [-1.3, -0.9], [1.9, -0.7]] },
      ],
      share(k, q) { const s = this.sentences[k]; return AT.attend(q, s.keys, this.div).shares; },
      start: () => ({ q: [-0.8, -0.6] }),
      solution: () => ({ q: [2.0, 2.2] }),
      check(s) { const p = this.sentences.map((x, k) => this.share(k, s.q)[x.t]); return { ok: p.every(v => v >= this.need), shown: p.filter((v, k) => !this.sentences[k].hidden).every(v => v >= this.need), p }; },
    },
    {
      id: 4, name: 'Who Bites Whom?', concept: 'word order needs a signal', mode: 'clock', submits: 2,
      goalHtml: '<b>bites</b> must give the one who bites at least <b>75%</b> in all three sentences, and in a <b>hidden</b> one.',
      case: { title: 'Dog bites man', simulated: true, note: TOY,
        story: '“Dog bites man” is not news. “Man bites dog” is. The same three words, in another order. Dot products alone never look at the order, so to them the two headlines are <b>one and the same</b>.',
        real: 'The 2017 Transformer added sine and cosine waves to every word, much like clock hands turning at different speeds. Many newer models, Llama among them, instead <b>rotate</b> queries and keys by their position.' },
      lesson: ['Attention sees a bag of words. Shuffle the sentence and every score stays the same.', 'So each place in the sentence gets an <b>hour on a clock</b>. The verb points a hand at an hour, measured from its own, and words near that hour score extra.', 'Choose how <b>strong</b> the clock is and where the hand points. It adds to the meaning, it does not replace it: “often” is close by, but it never bit anyone.'],
      step: 45 * RAD, need: 0.75, slider: { s: { min: 0, max: 6, step: 0.25 }, d: { min: -180, max: 175, step: 5 } },
      sentences: [
        { words: ['dog', 'bites', 'man'], c: [2, -1.5, 2], from: 1, t: 0 },
        { words: ['man', 'bites', 'dog'], c: [2, -1.5, 2], from: 1, t: 0 },
        { words: ['man', 'often', 'bites', 'dog'], c: [2, 0, -1.5, 2], from: 2, t: 0 },
        { words: ['suddenly', 'the', 'dog', 'playfully', 'bites', 'man'], c: [0, 0, 2, 0, -1.5, 2], from: 4, t: 2, hidden: true },
      ],
      scores(k, st) { const s = this.sentences[k]; return AT.clockScores(s.c, s.from, this.step, st.s, st.d * RAD); },
      start: () => ({ s: 0, d: 45 }),
      solution: () => ({ s: 4, d: -65 }),
      check(st) { const p = this.sentences.map((x, k) => AT.softmax(this.scores(k, st))[x.t]); return { ok: p.every(v => v >= this.need), shown: p.filter((v, k) => !this.sentences[k].hidden).every(v => v >= this.need), p }; },
    },
    {
      id: 5, name: 'No Peeking', concept: 'the causal mask', mode: 'mask', submits: 2,
      goalHtml: 'Block <b>every</b> look at a later word and <b>nothing else</b>. Each row must still add up to <b>100%</b>.',
      case: { title: 'Answers in view', simulated: true, note: TOY,
        story: 'A model practises by guessing the next word at every place in a text at once. But the whole text lies on the table, so “the cat …” can simply read <b>sat</b> one place further on. It will score full marks and learn nothing.',
        real: 'GPT-style models are trained with exactly this triangle. BERT-style models, which fill in blanks instead of writing, look both ways and do without it. Level 1 needed both ways: “big” stands after “it”. Forgetting the mask is a classic bug: a superb training score and a useless model.' },
      lesson: ['Each <b>row</b> is a word that is looking; each <b>column</b> is a word it could look at. The number is the share it gives.', 'In the row of “cat” the model must guess <b>sat</b>. It may use “the” and “cat”: it has read those. Itself is allowed.', 'There are two ways to block: erase the share <b>after</b> softmax, or set the score to −∞ <b>before</b> it. Only one leaves shares that add up.'],
      words: ['the', 'cat', 'sat', 'on', 'the', 'mat'],
      scores: [
        [0.2, 3.6, 0.4, -0.2, 0.3, 0.9],
        [0.9, 0.8, 3.8, 0.1, 0.0, 0.5],
        [0.1, 1.9, 0.7, 3.5, 0.2, 0.6],
        [-0.1, 0.6, 1.8, 0.6, 3.7, 0.8],
        [0.3, 0.9, 1.1, 1.7, 0.5, 3.9],
        [0.2, 1.4, 1.6, 0.6, 0.9, 1.0],
      ],
      start() { return { blocked: AT.emptyMask(6), how: 'after' }; },
      solution() { return { blocked: AT.causalMask(6), how: 'before' }; },
      check(s) { const r = AT.maskReport(s.blocked); return { ok: r.leaks === 0 && r.lost === 0 && s.how === 'before', leaks: r.leaks, lost: r.lost, rows: r.rows }; },
    },
    {
      id: 6, name: 'Two Heads', concept: 'heads that work together', mode: 'heads', submits: 2,
      goalHtml: 'Wire the two heads so the last word is followed by <b>what followed it last time</b>: here, and in a <b>hidden</b> text of invented words.',
      case: { title: 'Mia who?', simulated: true, note: 'The wiring is simplified for this game: each head gets one clean rule. Real heads learn theirs, and are messier.',
        story: '“Mia Quill saw Tom Reed. Mia …” You say <b>Quill</b>, although you never met her before this line. You looked back for the last <b>Mia</b> and read on. Can attention do that?',
        real: 'This two-step circuit is called an <b>induction head</b>. Researchers at Anthropic described it in 2021 and 2022 and found it in models of many sizes. It is one way a chatbot picks up a name or a pattern from your message without being retrained.' },
      lesson: ['One head can find the earlier <b>Mia</b>, but then it is looking at Mia, not at the word after her.', 'Heads can work in a row. <b>Head 1</b> writes a note at every word. <b>Head 2</b> can search the words, or the notes.', 'So ask: what should be on the note, so that <b>Quill</b> can be found by someone looking for Mia?'],
      texts: [
        { words: ['start', 'Mia', 'Quill', 'saw', 'Tom', 'Reed', '.', 'Mia'], next: 'Quill' },
        { words: ['start', 'red', 'fox', ',', 'blue', 'owl', ',', 'red'], next: 'fox' },
        { words: ['start', 'zib', 'mok', 'tarn', 'olu', 'zib', 'mok', 'tarn'], next: 'olu', hidden: true },
      ],
      need: 0.6,
      wires: [
        { k: 'look', head: 1, label: 'Each word looks at', opts: [['self', 'itself'], ['first', 'the first word'], ['same', 'its own copy'], ['prev', 'the word before']] },
        { k: 'query', head: 2, label: 'Last word seeks', opts: [['word', 'its own word'], ['note', 'its own note']] },
        { k: 'key', head: 2, label: 'among', opts: [['word', 'the words'], ['note', 'the notes']] },
        { k: 'value', head: 2, label: 'and copies', opts: [['word', 'the word there'], ['note', 'the note there']] },
      ],
      run(k, s) { return AT.twoHeads(this.texts[k].words, s); },
      start: () => ({ look: 'self', query: 'word', key: 'word', value: 'word' }),
      solution: () => ({ look: 'prev', query: 'word', key: 'note', value: 'word' }),
      check(s) { const p = this.texts.map((t, k) => this.run(k, s).p(t.next)); return { ok: p.every(v => v >= this.need), shown: p.filter((v, k) => !this.texts[k].hidden).every(v => v >= this.need), p }; },
    },
    {
      id: 7, name: 'Real Heads', concept: 'reading a real model', mode: 'real', submits: 2,
      goalHtml: 'Five heads from <b>GPT-2</b>. Give each one its <b>job</b>. All five must be right.',
      case: { title: 'Inside GPT-2', simulated: false, note: 'Real attention from GPT-2 small (OpenAI, 2019), computed for this game from the published weights.',
        story: 'GPT-2 small has 12 layers with 12 heads each: 144 heads that nobody programmed. Here are five of them, reading three texts. Nobody told these heads what to do. <b>What does each one do?</b>',
        real: 'You read real heads the way researchers do. But a pattern is a <b>clue, not an explanation</b>. We switched off the head that finds “what came next last time” and GPT-2 still continued repeated lists correctly 95% of the time, against 97% before. With five such heads off it fell to 23%: several heads share the job (measured for this game, 190 guesses).' },
      lesson: ['Pick a <b>head</b> and a <b>text</b>, then point at a word to see where that word looks. Rows look, columns are looked at.', 'Two heads can look <b>alike</b> on one text and do different jobs. Find the text that tells them apart.', 'When a head finds nothing to do, it often parks its attention on the <b>first word</b>. Do not mistake that for its job.'],
      data: GPT,
      jobs: [
        { k: 'next', label: 'what came after it last time', short: 'after last time' },
        { k: 'same', label: 'the same word, here and earlier', short: 'same word' },
        { k: 'prev', label: 'the word just before', short: 'word before' },
        { k: 'self', label: 'only itself', short: 'only itself' },
        { k: 'first', label: 'always the first word', short: 'first word' },
      ],
      truth: ['next', 'same', 'prev', 'self', 'first'],
      start: () => ({ job: [null, null, null, null, null] }),
      solution() { return { job: this.truth.slice() }; },
      check(s) { const right = s.job.filter((j, i) => j === this.truth[i]).length; return { ok: right === 5, right }; },
    },
  ];

  if (root.PAI && root.PAI.cases) root.PAI.cases.attend = {
    kicker: 'What you just did',
    title: 'You ran the step inside nearly every large language model.',
    lead: 'Compare a query with every key, turn the scores into shares, add a signal for word order, hide the future, and let several heads work together. That is attention, and it is what lets a model use the words that matter, however far back they stand.',
    scale: { label: 'Attention heads', rows: [['The ones you wired', '2'], ['GPT-2 small (2019)', '144, in 12 layers'], ['GPT-3 (2020)', '9,216, in 96 layers']] },
    real: { title: 'The real case: the Transformer', body: 'In 2017 eight researchers, most of them at Google, published “Attention Is All You Need”, about machine translation. The design they called the Transformer is the T in ChatGPT. It now also drives models for images, speech and protein structures.' },
    bridge: 'The formula is <code>softmax(QKᵀ / √d) V</code>. Q is every query you aimed, K every key you compared it with, √d the divisor you found, and V what gets copied. Attention shows where a model looks. It does not, on its own, tell you why it answered.',
  };

  const API = { LEVELS };
  if (node) module.exports = API; else root.AT_LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
