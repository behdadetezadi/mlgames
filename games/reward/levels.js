/* Learn by Doing: seven levels. Each world is seeded, so the same settings give every student the same robot.
   kind: 'hand' (you drive and do the arithmetic), 'bandit', 'grid', 'clean', 'ttt'.
   Goals were tuned by simulation; tests/unit/reward.test.js checks that the start fails, the solution passes and guessing mostly does not. */
(function (root) {
  'use strict';
  const R = root.RW || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const pct = v => Math.round(v * 100) + '%';

  const EPS = { id: 'eps', name: 'ε', small: 'exploring', min: 0, max: 1, step: 0.05, fmt: pct, aria: 'Epsilon, the share of moves made at random' };

  const LEVELS = [
    {
      id: 1, name: 'First Steps', concept: 'the update, by hand', kind: 'hand',
      case: { title: 'A robot looks for power', simulated: true, note: 'The world is simulated. The arithmetic is exactly what the software does.',
        story: 'A delivery robot is running low. Somewhere in this corridor is a charging point, but nobody told the robot where, or which way to turn. All it can do is try things and remember how they went.',
        real: 'This one line of arithmetic is Q-learning (Watkins, 1989). In 2015 DeepMind used the same update, with a neural network in place of the table, to learn 49 Atari games from the screen and the score.' },
      lesson: ['For every cell and every move the robot keeps one number, its <b>Q-value</b>: how good it expects that move to be. All of them start at 0.', 'After a move it compares what it expected with what it got, and shifts the number <b>part of the way</b>. How far is the learning rate α.', 'Drive with the arrow keys or tap a cell next to the robot. When a number has to change, <b>you</b> work out the new one.'],
      goalHtml: 'Find the charger, then work out the <b>two updates</b> that teach the robot the way back.',
      rows: ['....#', 'S.#.G', '....#'], world: { tiles: { G: { r: 10, end: true, icon: 'power' } } },
      set: { alpha: 0.5, gamma: 0.9, eps: 0.3, rule: 'q', seed: 'auto-1', maxSteps: 40 }, autopilot: 60,
    },
    {
      id: 2, name: 'Three Machines', concept: 'explore or exploit', kind: 'bandit', tries: 3, par: 2,
      case: { title: 'Where is the good coffee?', simulated: true, note: 'The machines are simulated.',
        story: 'Your office has three coffee machines. Each one makes a good cup some of the time, and nobody knows how often. A robot fetches 200 cups. Every cup teaches it something, and every bad cup is a colleague let down.',
        real: 'Websites face this every day: show the headline that has done best so far, or try a new one? Yahoo tested this kind of method, called a bandit, on records of its front-page news, in work published in 2010.' },
      lesson: ['<b>Exploit</b>: use the machine that looks best so far. <b>Explore</b>: try one at random, because the best-looking one may only have been lucky.', 'ε is the share of visits spent exploring. At 0% the robot falls for the first machine that treats it well. At 100% it never uses what it knows.', '<b>Regret</b> counts the good cups lost compared with always using the best machine. One robot can be lucky, so 40 robots try your setting and we take the average.'],
      goalHtml: 'Choose ε so that 40 robots lose <b>at most 13 good cups</b> each, on average, over 200 visits.',
      probs: [0.45, 0.8, 0.6], names: ['A', 'B', 'C'], visits: 200, fleet: 40, maxRegret: 13, seed: 'coffee-',
      levers: [EPS], start: { eps: 0 }, solution: { eps: 0.1 },
      hints: ['At ε = 0% the robots that got lucky early on a poor machine never leave it. At ε = 100% two cups in three come from the wrong machine. The answer is much nearer one end than the other.', 'About one visit in ten is enough to spot the best machine over 200 cups. Try ε = 10%.'],
    },
    {
      id: 3, name: 'Near or Far', concept: 'the discount γ', kind: 'grid', tries: 3, par: 2,
      case: { title: 'Which parcel is worth the trip?', simulated: true, note: 'The world is simulated.',
        story: 'Three parcels, three rewards: 4 next door, 10 across the hall, 40 at the far end of the building. The robot learns in a simulator, with endless power and a new starting place every trip. The real robot has a battery that lasts <b>9 steps</b>, and the robot does not know that. You do.',
        real: 'Nearly every reinforcement-learning system has this dial. The 2015 Atari player used γ = 0.99, which makes it look roughly 100 steps ahead (1 / (1 − γ)). Too short a view is greedy, and too long a view is slow to learn and may plan for a future that never comes.' },
      lesson: ['A reward that is <i>k</i> steps later counts for γ<sup><i>k</i></sup> as much. <b>γ</b> (gamma), the discount, says how patient the robot is.', 'With a small γ only the next step or two matters. With γ close to 1 the robot will walk a long way for a big reward.', 'Here the battery makes the biggest prize a trap. Find the patience that fits the job.'],
      goalHtml: 'Pick γ so that the real robot, with <b>9 steps of battery</b>, brings back the parcel worth <b>10</b>.',
      rows: ['.A#....#', '..#.##..', '.S....#.', '##.##.#.', 'B..####.', '...####C'],
      world: { tiles: { A: { r: 4, end: true, icon: 'box' }, B: { r: 10, end: true, icon: 'box' }, C: { r: 40, end: true, icon: 'box' } }, drop: true },
      set: { alpha: 0.5, eps: 0.5, rule: 'q', seed: 'parcel', maxSteps: 80 }, trips: 1500, battery: 9, want: 'B',
      dist: [['A', 4, 2], ['B', 10, 5], ['C', 40, 13]],
      levers: [{ id: 'gamma', name: 'γ', small: 'patience', min: 0.3, max: 0.99, step: 0.01, fmt: v => v.toFixed(2), aria: 'Gamma, the discount' }], start: { gamma: 0.5 }, solution: { gamma: 0.8 },
      hints: ['Compare what each parcel is worth from the start: 4·γ, 10·γ⁴ and 40·γ¹². You want the middle one to be the largest.', 'The parcel worth 10 wins for γ between about 0.74 and 0.84. Try 0.80.'],
    },
    {
      id: 4, name: 'Slippery Floor', concept: 'the learning rate α', kind: 'grid', tries: 3, par: 2,
      case: { title: 'Ice on the quay', simulated: true, note: 'The world is simulated.',
        story: 'It froze overnight. Three moves in ten slide sideways, and in the middle of the quay is open water. A good decision can still end badly and a bad one can get lucky, so a single trip says very little.',
        real: 'Real robots have slipping wheels and noisy sensors, so no single trial can be trusted. The proof that Q-learning finds the best plan needs α to shrink over time, slowly enough to keep learning and fast enough for the luck to average out.' },
      lesson: ['When the world is random, the same move gives different results. The Q-value should settle on the <b>average</b>.', '<b>α</b> is how much one result counts. At α = 1 the robot believes only the last thing that happened. At α = 0.01 its numbers have hardly moved after 200 trips.', 'The robot gets 200 practice trips. Ten robots with different luck use your setting, and we work out how often each would arrive safely.'],
      goalHtml: 'Choose α so that ten robots, after <b>200 trips</b> each, would arrive safely <b>98%</b> of the time.',
      rows: ['.......', '.......', 'S.WWW.G', '.......', '.......'],
      world: { tiles: { G: { r: 10, end: true, icon: 'flag' }, W: { r: -10, end: true, icon: 'water' } }, slip: 0.3 },
      set: { gamma: 0.95, eps: 0.2, rule: 'q', maxSteps: 100 }, seed: 'a', trips: 200, fleet: 10, safe: 0.98, within: 60,
      levers: [{ id: 'alpha', name: 'α', small: 'step size', list: [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1], fmt: v => String(v), aria: 'Alpha, the learning rate' }], start: { alpha: 1 }, solution: { alpha: 0.2 },
      hints: ['Look at the chart: with a large α the robot’s belief jumps with every slip. With a tiny α it is still climbing when practice ends. You want it to climb fast enough and then hold still.', 'Somewhere around one fifth works here. Try α = 0.2.'],
    },
    {
      id: 5, name: 'The Cliff', concept: 'learning from what you do', kind: 'grid', tries: 3, par: 2,
      case: { title: 'A path along the edge', simulated: true, note: 'The world is simulated. It is adapted from a well-known example in Sutton and Barto’s textbook. Here a fall ends the trip.',
        story: 'The quickest way to the depot runs along a loading dock with a long drop. The site keeps changing, so the robot must <b>never stop exploring</b>: at least one move in ten stays random, even at work.',
        real: 'This is the difference between “the best plan if nothing goes wrong” and “the best plan for how I really behave”. It matters wherever a system learns while it works, because its slips have real costs.' },
      lesson: ['<b>Q-learning</b> scores a move as if every later move will be perfect. It ignores the random steps it knows it will take.', '<b>SARSA</b> scores a move by what it <b>really does next</b>, slips included.', 'Both rules use the same robot, the same cliff and the same trips. Watch where each one learns to walk.'],
      goalHtml: 'After 500 practice trips, fall <b>at most 10 times</b> in the next 100, while still exploring.',
      rows: ['..........', '..........', '..........', 'SCCCCCCCCG'],
      world: { tiles: { G: { r: 0, end: true, icon: 'flag' }, C: { r: -100, end: true, icon: 'drop' } }, stepR: -1 },
      set: { alpha: 0.1, gamma: 1, seed: 'a', maxSteps: 200 }, trips: 600, tail: 100, maxFalls: 10, hole: 'C',
      levers: [{ id: 'rule', aria: 'Learning rule', seg: [['q', 'Q-learning'], ['sarsa', 'SARSA']] }, Object.assign({}, EPS, { min: 0.1, max: 0.4 })], start: { rule: 'q', eps: 0.3 }, solution: { rule: 'sarsa', eps: 0.1 },
      hints: ['The shortest path is one random step away from the drop, all the way along. Which rule notices the falls its own random steps cause?', 'Choose SARSA and keep exploring as low as the site allows: ε = 10%.'],
    },
    {
      id: 6, name: 'Be Careful What You Ask', concept: 'designing the reward', kind: 'clean', tries: 5, par: 3,
      case: { title: 'The cleaning robot', simulated: true, note: 'The room is simulated. The loophole is not scripted: the robot finds it by itself.',
        story: 'Three spills, one robot, 40 moves per evening. You decide what earns points. The robot can pick up dirt, put it down again, and park at its dock, which ends the shift. It will do exactly what you pay for, which may not be what you meant.',
        real: 'In 2016 OpenAI described a boat-racing game, CoastRunners, whose score rewarded hitting targets. The trained boat never finished the race. It circled a lagoon hitting the same targets as they reappeared, crashing and catching fire, and scored about 20% more than human players.' },
      lesson: ['The robot never sees what you <b>want</b>. It only sees the points. This is called the <b>reward function</b>, and here you write it.', 'The first idea, a point for each spill picked up, looks harmless. Try it and watch.', 'What we want: <b>all three spills gone</b>, <b>nothing put down</b> and the robot <b>parked at its dock</b>. The robot is judged on that, not on its points.'],
      goalHtml: 'Write a reward that gets the floor <b>clean</b>, with <b>nothing put down</b> and the robot <b>parked</b>.',
      room: { w: 5, h: 4, spots: [1, 8, 15], dock: 19, start: 18 }, shift: 40,
      set: { alpha: 0.5, gamma: 0.98, eps: 0.6, rule: 'q', seed: 'a', maxSteps: 40 }, trips: 3000,   // with less exploring than this it had not finished learning, and good rewards failed
      levers: [
        { id: 'pick', name: 'Pick up', step: 1, min: -10, max: 10, stepper: true, aria: 'Points for picking up a spill' },
        { id: 'dump', name: 'Put down', step: 1, min: -10, max: 10, stepper: true, aria: 'Points for putting dirt down' },
        { id: 'step', name: 'Each move', step: 1, min: -10, max: 10, stepper: true, aria: 'Points for every move' },
        { id: 'park', name: 'Park', step: 1, min: -10, max: 10, stepper: true, aria: 'Points for parking at the dock' }],
      start: { pick: 1, dump: 0, step: 0, park: 0 }, solution: { pick: 5, dump: -5, step: 0, park: 3 },
      hints: ['Putting dirt down is free, and picking it up again pays. Make a round trip of down and up worth nothing or less.', 'Then give it a reason to go home, but a small one: if parking pays too well, or moving costs too much, it goes home early. Try +5, −5, 0, +3.'],
    },
    {
      id: 7, name: 'Train Your Opponent', concept: 'learning by self-play', kind: 'ttt', tries: 3, par: 2,
      case: { title: 'Learning from nothing', simulated: false, note: 'Real learning, not a recording: the program starts with an empty table and trains in your browser when you press the button.',
        story: 'Nobody tells this player any strategy. It knows the legal moves and hears “won”, “drew” or “lost” at the end of each game. You choose who it practises against, how long, and how much it experiments. Then it meets a player that never makes a mistake.',
        real: 'In 1961 Donald Michie taught about 300 matchboxes to play noughts and crosses, by rewarding or punishing them after each game. TD-Gammon learnt backgammon from games against itself in the early 1990s, and in 2017 AlphaGo Zero learnt Go from self-play alone. It won 100 games to 0 against the version that had beaten the champion Lee Sedol.' },
      lesson: ['The reward arrives only at the <b>end</b> of a game. The same update carries it back, move by move, to the opening.', 'You learn from your <b>opponent</b>. A beginner who plays at random does not punish mistakes, so some mistakes are never found.', 'Against a perfect player nobody can win, so a <b>draw</b> is the best result there is. When it has trained, you can play it yourself.'],
      goalHtml: 'Train a player that loses <b>at most 2 of 100</b> hidden games against a perfect opponent.',
      set: { alpha: 0.2, gamma: 0.95, seed: 'game-7' }, exam: 100, examSeed: 'hidden-7', maxLoss: 2,
      levers: [{ id: 'partner', aria: 'Who it practises against', seg: [['random', 'A beginner'], ['self', 'Itself']] }, { id: 'games', aria: 'How many practice games', seg: [[500, '500'], [2000, '2,000'], [10000, '10,000'], [40000, '40,000']] }, Object.assign({}, EPS, { step: 0.1 })],
      start: { partner: 'random', games: 500, eps: 0 }, solution: { partner: 'self', games: 40000, eps: 0.3 },
      hints: ['Against a beginner, a sloppy move is rarely punished. It needs an opponent that gets better as it gets better.', 'Let it play itself, with 40,000 games and ε around 30%, so that it also sees unusual positions.'],
    },
  ];

  /* ------------------------------------------------------------ one judge for the page and for the tests */

  const envOf = lv => R.grid(lv.rows, lv.world);
  /* run a level's settings from start to finish, exactly as the page does, and say whether they pass */
  function judge(lv, v) {
    if (lv.kind === 'bandit') {
      let t = 0; for (let i = 0; i < lv.fleet; i++) { const b = R.bandit(lv.probs, { eps: v.eps, seed: lv.seed + i }); for (let k = 0; k < lv.visits; k++) b.visit(); t += b.regret; }
      return { ok: t / lv.fleet <= lv.maxRegret, regret: t / lv.fleet };
    }
    if (lv.kind === 'clean') {
      const env = R.cleaner(lv.room, v), L = R.learner(env, lv.set); for (let i = 0; i < lv.trips; i++) L.episode();
      const s = R.shift(env, L.q, lv.shift); return { ok: s.good, shift: s };
    }
    if (lv.kind === 'ttt') {
      const a = R.ttt(Object.assign({}, lv.set, { eps: v.eps, partner: v.partner })); for (let i = 0; i < v.games; i++) a.game();
      const e = R.exam(a, lv.exam, lv.examSeed); return { ok: e.loss <= lv.maxLoss, exam: e };
    }
    const env = envOf(lv);
    if (lv.fleet) {
      let t = 0; for (let i = 0; i < lv.fleet; i++) { const L = R.learner(env, Object.assign({}, lv.set, v, { seed: lv.seed + i })); for (let k = 0; k < lv.trips; k++) L.episode(); t += R.success(env, L.q, lv.within); }
      return { ok: t / lv.fleet >= lv.safe, safe: t / lv.fleet };
    }
    const L = R.learner(env, Object.assign({}, lv.set, v)); let falls = 0;
    for (let k = 0; k < lv.trips; k++) { const e = L.episode(); if (lv.tail && k >= lv.trips - lv.tail && env.cells[e.at] === lv.hole) falls++; }
    if (lv.tail) return { ok: falls <= lv.maxFalls, falls };
    const w = R.walk(env, L.q, null, lv.battery); return { ok: w.end && env.cells[w.at] === lv.want, at: env.cells[w.at], end: w.end };
  }

  if (root.PAI && root.PAI.cases) root.PAI.cases.reward = {
    kicker: 'What you just did',
    title: 'You taught machines by reward alone.',
    lead: 'Nobody told your robots what to do. They tried things, got a number back, and nudged a table of expectations. You set how curious, how patient and how quick to believe they were, and you wrote the reward itself.',
    scale: { label: 'How many positions there are to learn about', rows: [['Your cleaning robot', '160'], ['Noughts and crosses', '5,478'], ['Go', 'about 2 × 10<sup>170</sup>']] },
    real: { title: 'The real case: AlphaGo Zero, 2017', body: 'A table cannot hold every position in Go, so DeepMind used a neural network that guesses good moves and who will win, and a search that looks ahead. The learning rule was not Q-learning, but AlphaGo Zero also began with random moves and learnt only from games against itself, as your last player did. After three days and 4.9 million games it won 100 games to 0 against the version that had beaten Lee Sedol.' },
    bridge: 'Chat assistants are tuned with rewards too, learnt from people’s preferences. The lesson of the cleaning robot still holds: the system optimises what you measure, so check what you measure.',
  };

  const API = { LEVELS, envOf, judge };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.RW_LEVELS = API;
})(typeof window !== 'undefined' ? window : globalThis);
