/* Draw the Line: levels. Every crowd is built from a seed, so all students see the same people.
   judge(ctx) says whether a line meets the goal. ctx: { t: [line, line], people, model, round, promise }. It has no DOM, so the
   tests in tests/unit/line.test.js can try every possible line. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const E = isNode ? require('./engine.js') : root.LN, LOANS = isNode ? require('./real-loans.js') : root.LN_LOANS;

  function rngFor(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = (() => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; })();
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /* n people spread evenly over a normal curve around mu, with a little jitter: random-looking, but never an unlucky draw */
  const draw = (rng, n, mu) => Array.from({ length: n }, (_, i) => mu + E.probit((i + 0.15 + 0.7 * rng()) / n));
  const squash = x => Math.min(99.7, Math.max(0.3, Math.round(1000 / (1 + Math.exp(-x))) / 10));
  /* a crowd whose scores are honest probabilities at the base rate `base` (shift: the model reads this group too low) */
  function crowd(rng, np, nn, d, o) {
    o = o || {}; const pi = o.base || np / (np + nn), b = Math.log(pi / (1 - pi)), g = o.g || 0;
    const one = y => x => ({ s: squash(d * (x - (o.shift || 0)) + b), y, g });
    return [...draw(rng, np, d / 2).map(one(1)), ...draw(rng, nn, -d / 2).map(one(0))];
  }
  const pct = v => Math.round(v * 100) + '%';
  const pts = v => Math.round(v * 100);
  const NEUTRAL = 'Everyone here is simulated. Group 1 and Group 2 were made up for this level and stand for no real group of people.';

  const LEVELS = [
    {
      id: 1, name: 'One Line', concept: 'threshold, hit rate, false alarms', kind: 'one', accent: 'hit',
      case: { title: 'Who gets a call back?', simulated: true, note: 'The people are simulated.',
        story: 'A model reads 100 scans and gives each one a score from 0 to 100: how much it looks like the illness. The model does not decide anything. <b>You</b> do: everyone at or above your line is called back for a second look.',
        real: 'Breast-screening programmes draw a line like this one. A 2003 comparison in JAMA found that women in the United States were called back about twice as often as women in the United Kingdom, while cancers were found at a similar rate.' },
      lesson: ['Every dot is a person, placed by their score. Orange squares <b>above</b> the axis are really ill, cyan circles <b>below</b> it are healthy.', 'Drag the line. Everyone to its right is <b>flagged</b>. The four corners are the four outcomes of a confusion matrix.', 'Move left and you miss fewer ill people, but you alarm more healthy ones. There is no line without mistakes here.'],
      goalHtml: 'Find at least <b>36 of the 40</b> ill people and call back at most <b>16</b> healthy ones.',
      words: { pos: 'ill', neg: 'healthy', fn: 'missed', tp: 'found', tn: 'left alone', fp: 'false alarm' },
      start: [80, 80], tries: 3, goal: { tp: 36, fp: 16 }, star: 'the fewest false alarms that still find 36',
      people() { return crowd(rngFor('line-1'), 40, 60, 2.2); },
      judge(c) { const k = E.counts(c.people, c.t[0]), g = this.goal; return { ok: k.tp >= g.tp && k.fp <= g.fp, why: k.tp < g.tp ? `That line finds ${k.tp} of the 40 ill people. The goal is ${g.tp}.` : `That line calls back ${k.fp} healthy people. The limit is ${g.fp}.` }; },
      best(c) { const g = this.goal; let m = Infinity; for (let t = 0; t <= 100; t++) { const k = E.counts(c.people, t); if (k.tp >= g.tp) m = Math.min(m, k.fp); } return E.counts(c.people, c.t[0]).fp <= m; },
    },
    {
      id: 2, name: 'What a Mistake Costs', concept: 'costs decide the line', kind: 'cost',
      case: { title: 'One camera, two customers', simulated: true, note: 'The parts and the prices are made up.',
        story: 'A camera scores 120 metal parts for hidden cracks. The same parts go to two customers. For <b>garden chairs</b>, a cracked part means a small refund. For <b>lifts</b>, it means an emergency repair. Scrapping a good part costs money too.',
        real: 'Decision theory gives the rule you just found by hand: if the score is an honest probability, flag as soon as it passes (cost of a false alarm) ÷ (cost of a false alarm + cost of a miss). The usual cut at 50% is only right when both mistakes cost the same.' },
      lesson: ['A <b>miss</b> and a <b>false alarm</b> rarely cost the same. The bill adds them up: misses × their price + false alarms × their price.', 'Drag the line and the bill draws itself in the side panel. Look for the bottom of the valley.', 'Then the customer changes. The model stays exactly the same. Does the line?'],
      goalHtml: '', words: { pos: 'cracked', neg: 'good', fn: 'shipped cracked', tp: 'caught', tn: 'shipped', fp: 'scrapped for nothing' },
      start: [50, 50], tries: 4, star: 'both bills within 5% of the cheapest possible',
      rounds: [
        { name: 'Garden chairs', price: { miss: 10, fa: 30 }, max: 230, html: 'Job 1 of 2, <b>garden chairs</b>: a cracked part shipped costs <b>€10</b>, a good part scrapped costs <b>€30</b>. Keep the bill at or under <b>€230</b>.' },
        { name: 'Lifts', price: { miss: 400, fa: 20 }, max: 1400, html: 'Job 2 of 2, <b>lifts</b>: a cracked part shipped costs <b>€400</b>, a good part scrapped costs <b>€20</b>. Keep the bill at or under <b>€1,400</b>.' },
      ],
      people() { return crowd(rngFor('line-2'), 30, 90, 2.0); },
      judge(c) { const r = this.rounds[c.round || 0], v = E.cost(E.counts(c.people, c.t[0]), r.price); return { ok: v <= r.max, value: v, why: `The bill is €${v.toLocaleString('en-GB')}. The limit is €${r.max.toLocaleString('en-GB')}.` }; },
    },
    {
      id: 3, name: 'Two Models', concept: 'ROC curve and AUC', kind: 'roc',
      case: { title: 'Fake reviews', simulated: true, note: 'The reviews and both models are simulated.',
        story: 'Two models score the same 180 shop reviews: which are fake? A supplier proudly says Model A has the higher AUC. But your shop has a promise to keep: at most 5% of <b>honest</b> reviews may be removed by mistake.',
        real: 'ROC stands for receiver operating characteristic: the name goes back to judging radar signals in the 1940s. Today it is a standard way to compare models, and AUC squeezes it into one number. That number averages over every possible line, and you only ever use one.' },
      lesson: ['Drag the line from one end to the other. Each position gives one point: honest reviews removed (across) and fakes caught (up). Together they draw the <b>ROC curve</b>.', '<b>AUC</b>, the area under it, has a plain meaning: pick one fake and one honest review at random. How often does the fake score higher? Press <b>Draw pairs</b> and count.', 'Then choose a model <b>and</b> a line for this shop. Look at the part of the curve you would really use.'],
      goalHtml: 'Pick a model and a line that catch at least <b>58% of the fakes</b> while removing at most <b>5% of the honest</b> reviews.',
      words: { pos: 'fake', neg: 'honest', fn: 'slipped through', tp: 'caught', tn: 'kept', fp: 'removed by mistake' },
      start: [50, 50], tries: 3, goal: { hit: 0.58, fa: 0.05 }, star: 'both curves traced, and right the first time',
      people() {
        const r = rngFor('line-3'), mk = (xs, y) => xs.map(x => ({ s: squash(1.3 * x), y, g: 0 }));
        return { A: [...mk(draw(r, 60, 0.775), 1), ...mk(draw(r, 120, -0.775), 0)], B: [...mk(draw(r, 40, 2.3), 1), ...mk(draw(r, 20, -0.6), 1), ...mk(draw(r, 120, -0.6), 0)] };
      },
      judge(c) { const r = E.rates(E.counts(c.people[c.model], c.t[0])), g = this.goal; return { ok: r.hit >= g.hit && r.fa <= g.fa + 1e-9, why: r.fa > g.fa ? `Model ${c.model} at that line removes ${pct(r.fa)} of the honest reviews. The promise was 5%.` : `Model ${c.model} at that line catches ${pct(r.hit)} of the fakes. The goal is ${pct(g.hit)}.` }; },
    },
    {
      id: 4, name: 'A Different Crowd', concept: 'base rates, precision, calibration', kind: 'shift',
      case: { title: 'From the clinic to the town', simulated: true, note: 'The people are simulated.',
        story: 'In a specialist clinic, 40% of the visitors have the disease, and the model works well there. The mayor wants to use it on the whole town, where only 4% have it. Same model, same line. What happens to its flags?',
        real: 'In November 2020 the US Food and Drug Administration warned laboratories and health-care staff about false positives from rapid COVID antigen tests: the rarer the infection is among the people tested, the larger the share of positive results that are wrong. The test does not get worse. The crowd changes.' },
      lesson: ['The hit rate and the false-alarm rate belong to the model and its line, as long as the ill people in both places are alike. <b>Precision</b>, the share of flags that are right, also depends on how common the disease is.', 'You will first <b>guess</b> what happens in town, then see it. Being surprised here is the point.', 'A score of 70 meant “70 in 100 have it” in the clinic. In town that is no longer true: the score has lost its <b>calibration</b>. You can adjust it.'],
      goalHtml: 'In the <b>town</b>, make at least <b>half of the flags right</b>, and still find at least <b>60%</b> of those who have the disease.',
      words: { pos: 'has it', neg: 'does not', fn: 'missed', tp: 'found', tn: 'left alone', fp: 'false alarm' },
      start: [50, 50], tries: 3, goal: { prec: 0.5, hit: 0.6 }, star: 'a first guess within 15 points of the truth', base: { clinic: 0.4, town: 0.04 },
      people() { const r = rngFor('line-4'); return { clinic: crowd(r, 80, 120, 2.5), town: crowd(r, 24, 576, 2.5, { base: 0.4 }) }; },
      judge(c) { const r = E.rates(E.counts(c.people.town, c.t[0])), g = this.goal; return { ok: r.prec >= g.prec && r.hit >= g.hit, why: r.hit < g.hit ? `In town that line finds ${pct(r.hit)} of those who have it. The goal is ${pct(g.hit)}.` : `In town only ${pct(r.prec)} of the flags are right. The goal is half.` }; },
    },
    {
      id: 5, name: 'Two Groups', concept: 'equal opportunity', kind: 'groups', groups: ['Group 1', 'Group 2'],
      case: { title: 'Who is offered a mentor?', simulated: true, note: NEUTRAL,
        story: 'A university offers mentors to first-year students who may fail a course. A model scores who needs one. It learned mostly from Group 1, and it reads Group 2 <b>too low</b>: the same need gets a lower score. Here being flagged is <b>help</b>.',
        real: 'In 2019 researchers reported in Science that a widely used US health-care algorithm gave Black patients lower need scores than equally sick White patients, because it predicted money spent on care instead of illness. Correcting it would have raised the share of Black patients picked for extra help from 17.7% to 46.5%.' },
      lesson: ['Both groups have the same share of students who need a mentor. Try one line for everybody and compare the two <b>hit rates</b>.', '<b>Equal opportunity</b> asks for this: a student who needs help should have the same chance of getting it in either group. To reach it here, the groups need <b>different lines</b>.', 'It is not free. Watch what it does to the false alarms, and to the number of mentors.'],
      goalHtml: 'Find at least <b>80%</b> of the students who need a mentor, with hit rates <b>within 5 points</b> of each other and at most <b>84 mentors</b>.',
      words: { pos: 'needs help', neg: 'would pass', fn: 'overlooked', tp: 'gets a mentor', tn: 'fine without', fp: 'mentor not needed' },
      start: [50, 50], tries: 3, goal: { hit: 0.8, gap: 0.05, places: 84 }, star: 'the same with 78 mentors or fewer', par: 78,
      people() { const r = rngFor('line-5'); return [...crowd(r, 36, 84, 2.1, { g: 0 }), ...crowd(r, 36, 84, 2.1, { g: 1, shift: 0.65 })]; },
      judge(c) {
        const g = E.gaps(c.people, c.t), k = E.counts(c.people, c.t), G = this.goal, used = k.tp + k.fp, hit = E.rates(k).hit;
        return { ok: g.hit <= G.gap + 1e-9 && hit >= G.hit && used <= G.places, used, why: g.hit > G.gap ? `The hit rates are ${pct(g.r[0].hit)} and ${pct(g.r[1].hit)}: ${pts(g.hit)} points apart. The limit is 5.` : hit < G.hit ? `You find ${pct(hit)} of the students who need help. The goal is ${pct(G.hit)}.` : `That takes ${used} mentors. There are ${G.places}.` };
      },
      best(c) { const k = E.counts(c.people, c.t); return k.tp + k.fp <= this.par; },
    },
    {
      id: 6, name: 'You Cannot Have It All', concept: 'fairness definitions that clash', kind: 'clash', groups: ['Group 1', 'Group 2'],
      case: { title: 'Which promise do you keep?', simulated: true, note: NEUTRAL,
        story: 'An office checks forms for mistakes. A flagged form is held back for a manual check, so its owner waits. In this made-up crowd 45% of the Group 1 forms contain a mistake and 20% of the Group 2 forms. The score is honest for both. Two reasonable people each ask you for a promise.',
        real: 'In 2016 ProPublica showed that a US court risk score, COMPAS, wrongly flagged Black defendants as high risk more often than White defendants. The makers answered that a high score was right about equally often for both. Both statements could be true at once, and that year and the next, researchers proved why: when base rates differ and some flags are wrong, no score can give both.' },
      lesson: ['<b>Promise 1, a flag means the same:</b> the share of flags that are right (precision) is equal in both groups.', '<b>Promise 2, equal mistakes:</b> the hit rates are equal, and so are the false-alarm rates.', 'Try to keep both. When you are convinced you cannot, choose <b>one</b> and be ready to defend it. Either choice can win.'],
      goalHtml: 'Keep <b>one of the two promises</b>, find at least <b>55%</b> of the mistakes in each group, and hold at most <b>35%</b> of the correct forms in each.',
      words: { pos: 'has a mistake', neg: 'correct', fn: 'missed', tp: 'caught', tn: 'let through', fp: 'held for nothing' },
      start: [50, 50], tries: 5, goal: { hit: 0.55, fa: 0.35, prec: 0.04, err: 0.05 }, star: 'each promise kept once before you chose',
      people() { const r = rngFor('line-6'); return [...crowd(r, 72, 88, 1.8, { g: 0 }), ...crowd(r, 32, 128, 1.8, { g: 1 })]; },
      judge(c) {
        const g = E.gaps(c.people, c.t), G = this.goal, floor = g.r.every(r => r.hit >= G.hit && r.fa <= G.fa), flag = g.prec <= G.prec + 1e-9, err = g.hit <= G.err + 1e-9 && g.fa <= G.err + 1e-9;
        return { ok: floor && (flag || err), flag: floor && flag, err: floor && err, floor,
          why: !floor ? 'Each group needs at least 55% of its mistakes found, and at most 35% of its correct forms held.' : `Neither promise is kept yet: precision is ${pts(g.prec)} points apart (limit 4), hit rates ${pts(g.hit)} and false alarms ${pts(g.fa)} (limit 5 each).` };
      },
    },
    {
      id: 7, name: 'Real Loans', concept: 'real data, real trade-offs', kind: 'loans', groups: ['25 or under', 'Over 25'],
      case: { title: 'Who gets a loan?', simulated: false, note: 'Real loans, not simulated: 1,000 from a German bank, 1973 to 1975 (UCI Statlog German Credit, CC BY 4.0). Bad loans were over-sampled on purpose: 30% here, about 5% at the bank. The scores come from a model trained for this game.',
        story: 'A model scores 1,000 real loans for the risk of not being repaid as agreed. It was never told anyone’s age. You set the line on 500 of them; the other 500 are hidden. Above the line, the loan is turned down. By the data set’s own price list, a bad loan costs <b>5</b> and turning down a good payer costs <b>1</b>.',
        real: 'Hiding age from the model did not make it blind to age: other columns, such as time in the job or housing, carry some of the same information. Three more warnings come with these data. Bad loans are far more common here than at the bank, so, as in level 4, these scores would be much too high for its everyday customers. The data only contain people who were <b>given</b> a loan, so nobody knows what the others would have done. And if the recorded outcomes were unfair, no line can repair that: a threshold cannot fix a biased label.' },
      lesson: ['Being flagged now <b>hurts</b> people: a good payer who is turned down pays for the model’s mistake. So compare that share between the two age groups.', 'Start from the prices: a miss costs 5, a false alarm 1. Where does that put the line? Remember level 2.', 'You get <b>two looks</b> at the hidden loans. Whether a bank <i>may</i> set a different line by age is a question for law and policy, not for the model. Here you see what it would do.'],
      goalHtml: 'On the <b>hidden loans</b>, keep the cost at or under <b>290</b>, and the shares of good payers turned down <b>within 7 points</b> of each other. 2 looks allowed.',
      words: { pos: 'bad loan', neg: 'good payer', fn: 'lent and lost', tp: 'turned down', tn: 'lent and repaid', fp: 'good, turned down' },
      start: [50, 50], tries: 2, hidden: true, goal: { cost: 290, gap: 0.07 }, price: { miss: 5, fa: 1 }, star: 'right on the first look',
      people() { return LOANS.train(); }, test() { return LOANS.test(); },
      judge(c) {
        const g = E.gaps(c.people, c.t), v = E.cost(E.counts(c.people, c.t), this.price), G = this.goal;
        return { ok: v <= G.cost && g.fa <= G.gap + 1e-9, value: v, gap: g.fa, why: v > G.cost ? `The cost is ${v}. The limit is ${G.cost}.` : `${pct(g.r[0].fa)} of the good payers aged 25 or under are turned down, against ${pct(g.r[1].fa)} of the others: ${pts(g.fa)} points apart. The limit is 7.` };
      },
    },
  ];

  if (!isNode && root.PAI && root.PAI.cases) root.PAI.cases.line = {
    kicker: 'What you just did',
    title: 'You decided who pays for the mistakes.',
    lead: 'A model gives a score. A person draws the line. You set it by a goal, by a price, for a new crowd and for two groups, and saw that the model cannot answer the last question for you: which mistakes are acceptable, and who carries them.',
    scale: { label: 'Your last level, on real data', rows: [['Loans in the data set', '1,000 (500 hidden from you)'], ['Price of a bad loan against a good payer turned down', '5 to 1'], ['Cheapest line if the scores are honest', '1 ÷ (1 + 5) = 17, not 50']] },
    real: { title: 'The real case: choosing a fairness definition', body: 'Two proofs, by Kleinberg, Mullainathan and Raghavan (2016) and by Chouldechova (2017), show that when two groups have different base rates, a score that is sometimes wrong cannot, in general, give equal error rates and equally trustworthy flags at the same time. So “make the algorithm fair” is not an instruction. Someone has to say fair in which sense, and why.' },
    bridge: 'In scikit-learn, <code>predict()</code> on a yes/no model such as logistic regression cuts at 50% without asking you. <code>predict_proba()</code> gives you the score, and the line back.',
  };

  const API = { LEVELS, rngFor, crowd };
  if (isNode) module.exports = API; else root.LN_LEVELS = API;
})(typeof window !== 'undefined' ? window : globalThis);
