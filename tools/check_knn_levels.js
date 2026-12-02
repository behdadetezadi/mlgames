/* Development aid, not part of the games: does every Ask Around level start out failing and become solvable?

       node tools/check_knn_levels.js

   For each level it checks that the ids are unique and the points sit inside the view, that the starting settings do not meet the goal,
   that the settings the in-game hint finds (the best by leave-one-out) do meet it, and that a sensible share of settings pass.
   Level 6 is checked against the greedy bot and against random memories of the same size. Run it after changing any level. */
const path = require('path');
const KN = require(path.join(__dirname, '../games/knn/engine.js'));
const { LEVELS, dataFor, rngFor } = require(path.join(__dirname, '../games/knn/levels.js'));
const pc = v => Math.round(v * 100) + '%';
let bad = 0;
const t = (name, ok, extra) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, extra === undefined ? '' : extra); };

for (const lv of LEVELS) {
  const d = dataFor(lv), g = lv.goal, all = [...d.train, ...d.test, ...(d.mystery || [])];
  console.log(`\n${lv.id}. ${lv.name}  (train ${d.train.length}, test ${d.test.length}${d.mystery ? ', mystery ' + d.mystery.length : ''})`);
  t('ids are unique', new Set(all.map(p => p.id)).size === all.length);
  t('points are inside the view', all.every(p => p.x >= lv.view.x0 && p.x <= lv.view.x1 && p.y >= lv.view.y0 && p.y <= lv.view.y1));
  if (lv.mode === 'calls') {
    const votes = d.mystery.map(q => KN.predict(d.train, q, KN.modelFrom(d.train, { k: 3 })).n.join('-'));
    t('six mystery points with mixed votes', d.mystery.length === g.total && votes.some(v => v === '3-0' || v === '0-3') && votes.filter(v => v === '2-1' || v === '1-2').length >= 3, votes.join(' '));
    continue;
  }
  const evalP = params => { const m = KN.modelFrom(d.train, params); return { loo: KN.evaluate(d.train, d.train, m, true), test: KN.evaluate(d.train, d.test, m, false) }; };
  const meets = (e, key) => (g.acc == null || e[key].acc >= g.acc) && (g.recall == null || e[key].recall[1] >= g.recall);
  if (lv.mode === 'tune') {
    const s = lv.start, key = g.on === 'loo' ? 'loo' : 'test', e0 = evalP({ k: s.k, vote: s.vote, std: s.std, w: [1, s.w2] });
    t('the starting settings do not meet the goal', !meets(e0, key), `${key} accuracy ${pc(e0[key].acc)}, recall of B ${pc(e0[key].recall[1])} (goal ${pc(g.acc)}${g.recall ? ', recall ' + pc(g.recall) : ''})`);
    const score = g.recall ? (st => Math.min(st.acc - g.acc, st.recall[1] - g.recall)) : null, r = KN.search(d.train, lv.space, score), p = r.best.params, e1 = evalP(p);
    t('the hint settings meet the goal', meets(e1, key), `k=${p.k} vote=${p.vote} std=${p.std} w2=${p.w[1]}: leave-one-out ${pc(e1.loo.acc)}, test ${pc(e1.test.acc)}`);
    const passing = r.all.filter(a => meets(evalP(a.params), key)).length;
    t('a sensible share of settings pass', passing >= 3 && passing < r.all.length, `${passing} of ${r.all.length}`);
  }
  if (lv.mode === 'keep') {
    const mm = KN.modelFrom(d.train, { k: 1 }), bot = KN.greedyKeep(d.train, g.maxKeep), e = KN.evaluate(d.train.filter(p => bot.includes(p.id)), d.test, mm, false);
    t('the greedy bot meets the goal on the budget', e.acc >= g.acc, `test ${pc(e.acc)} (goal ${pc(g.acc)})`);
    console.log('     everything remembered: test', pc(KN.evaluate(d.train, d.test, mm, false).acc));
    const rng = rngFor('check-keep'); let pass = 0; const N = 400;
    for (let i = 0; i < N; i++) { const pick = [...d.train].sort(() => rng() - 0.5).slice(0, g.maxKeep); if (KN.evaluate(pick, d.test, mm, false).acc >= g.acc) pass++; }
    t('random memories rarely pass', pass / N < 0.35, `${Math.round(100 * pass / N)}% of random ${g.maxKeep}-point memories pass`);
    const small = KN.greedyKeep(d.train, lv.par.keep);
    t(`the bot with only ${lv.par.keep} points (par) still meets the goal`, KN.evaluate(d.train.filter(p => small.includes(p.id)), d.test, mm, false).acc >= g.acc);
  }
}
console.log(bad ? `\n${bad} FAILED` : '\nall levels check out');
process.exit(bad ? 1 : 0);
