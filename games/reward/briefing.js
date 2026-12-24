/* Learn by Doing: the briefing. Five short pages: the loop, the Q-value and its update, exploring, patience (a small demo), the reward. */
(function (root) {
  'use strict';
  const T = String.raw, PAI = root.PAI;
  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const bot = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k || 1})"><path d="M0 -14 V-20" stroke="#eef3f7" stroke-width="2.4"/><circle cx="0" cy="-21" r="3.4" fill="#ffb81c"/><rect x="-15" y="-14" width="30" height="26" rx="7" fill="#eef3f7"/><circle cx="-6" cy="-2" r="3.4" fill="#00a6d6"/><circle cx="6" cy="-2" r="3.4" fill="#00a6d6"/></g>`;

  const figLoop = () => fig(440, 270,
    `<rect x="40" y="84" width="130" height="92" rx="8" class="bx bx--live"/>${bot(105, 130, 1.35)}<text x="105" y="200" text-anchor="middle" class="tb">robot</text>` +
    `<rect x="270" y="84" width="130" height="92" rx="8" class="bx"/><g fill="none" stroke="rgba(170,195,225,.4)">${[0, 1, 2].map(i => `<path d="M${302 + i * 32} 92 V168"/>`).join('')}<path d="M276 114 H394 M276 142 H394"/></g><path d="M383 96 l-7 11 h6 l-3 10 l9 -13 h-6 Z" fill="#ffb81c"/><text x="335" y="200" text-anchor="middle" class="tb">world</text>` +
    `<path d="M112 78 C140 30 300 30 328 76" class="ln ln--live flow"/><path d="M328 76 l-11 -5 M328 76 l2 -12" class="ln ln--live"/><text x="220" y="30" text-anchor="middle" class="tlive">a move</text>` +
    `<path d="M328 212 C300 252 140 252 112 212" class="ln ln--ok flow"/><path d="M112 212 l1 12 M112 212 l11 5" class="ln ln--ok"/><text x="220" y="262" text-anchor="middle" class="tok">a reward and a new place</text>`,
    'The robot makes a move, the world answers with a reward and a new place, and the loop repeats');

  const figUpdate = () => fig(440, 270,
    `<rect x="24" y="70" width="120" height="120" class="bx"/><rect x="144" y="70" width="120" height="120" class="bx"/><path d="M144 70 L144 190 L84 130 Z" fill="rgba(108,194,74,.45)"/>${bot(74, 128, 1.05)}<text x="123" y="134" text-anchor="middle" class="tw">Q</text>` +
    `<path d="M264 70 L264 190 L204 130 Z" fill="rgba(108,194,74,.8)"/><text x="240" y="134" text-anchor="middle" class="tb">5</text><path d="M206 92 l-9 14 h7 l-3 12 l11 -16 h-7 Z" fill="none"/>` +
    `<path d="M92 100 C110 52 170 52 190 96" class="ln ln--live"/><path d="M190 96 l-11 -4 M190 96 l3 -12" class="ln ln--live"/><text x="142" y="44" text-anchor="middle" class="tlive">moves right, reward 0</text>` +
    `<text x="284" y="92" class="tl">best next: 5</text><text x="284" y="116" class="tw">target</text><text x="284" y="136" class="tw">= 0 + 0.9 · 5</text><text x="284" y="156" class="tb">= 4.5</text>` +
    `<text x="24" y="226" class="tw">new Q = 0 + 0.5 · (4.5 − 0) =</text><text x="276" y="227" class="tb tok">2.25</text><text x="24" y="252" class="tl">half the way from 0 to 4.5, because α = 0.5</text>`,
    'A worked update: the reward is 0 and the best next value is 5, so the target is 4.5 and the value moves from 0 to 2.25');

  const figExplore = () => {
    const bar = (x, h, n, t, c) => `<rect x="${x}" y="${190 - h}" width="60" height="${h}" rx="4" fill="${c}"/><text x="${x + 30}" y="${182 - h}" text-anchor="middle" class="tb">${t}</text><text x="${x + 30}" y="212" text-anchor="middle" class="tl">${n}</text>`;
    return fig(440, 270, `<text x="24" y="28" class="tl">good cups so far</text><path d="M24 190 H416" class="ln ln--dim"/>` + bar(50, 90, 'A · 2 cups', '1 of 2', 'rgba(0,166,214,.75)') + bar(190, 0, 'B · 1 cup', '0 of 1', '#00a6d6') + bar(330, 60, 'C · 3 cups', '1 of 3', 'rgba(0,166,214,.75)') + `<text x="220" y="240" text-anchor="middle" class="tw">A looks best. But one bad cup says</text><text x="220" y="260" text-anchor="middle" class="tw">almost nothing about B.</text>`,
      'Three machines after six cups. A looks best, but B has only been tried once');
  };

  /* the interactive page: how much a reward counts when it is far away */
  function figPatience(host) {
    host.innerHTML = `<div class="demo"><svg class="fg" viewBox="0 0 440 236" role="img" aria-label="A reward of 10 seen from 1 to 20 steps away"></svg><div class="demo__ctl"><label for="gRange">γ<output class="num" id="gOut"></output></label><input type="range" id="gRange" min="0.5" max="0.99" step="0.01" value="0.9"></div><p class="demo__msg" aria-live="polite"></p></div>`;
    const svg = host.querySelector('svg'), inp = host.querySelector('input'), out = host.querySelector('output'), msg = host.querySelector('.demo__msg');
    const paint = () => {
      const g = +inp.value; out.textContent = g.toFixed(2); let b = '<text x="20" y="20" class="tl">what a reward of 10 is worth, seen from further away</text><path d="M20 200 H424" class="ln ln--dim"/>';
      for (let d = 1; d <= 20; d++) { const v = 10 * Math.pow(g, d - 1), h = v * 15.5, x = 22 + (d - 1) * 20; b += `<rect x="${x}" y="${(200 - h).toFixed(1)}" width="15" height="${h.toFixed(1)}" rx="2" fill="${v >= 1 ? '#6cc24a' : '#9aa9bb'}" fill-opacity="${v >= 1 ? 0.85 : 0.5}"/>`; if (d === 1 || d % 5 === 0) b += `<text x="${x + 7.5}" y="216" text-anchor="middle" class="tl">${d}</text>`; }
      svg.innerHTML = b + '<text x="222" y="233" text-anchor="middle" class="tl">steps to the reward</text>';
      const n = Math.floor(Math.log(0.1) / Math.log(g)) + 1; msg.textContent = `At γ = ${g.toFixed(2)}, ten steps away it counts for ${(10 * Math.pow(g, 9)).toFixed(2)}. Beyond ${n} steps (grey bars) less than a tenth is left.`;
    };
    inp.addEventListener('input', paint); paint();
  }

  const figLoophole = () => fig(440, 270,
    `<rect x="24" y="24" width="186" height="156" rx="8" class="bx bx--ok"/><text x="117" y="50" text-anchor="middle" class="tb">what you want</text>${bot(117, 104, 1.1)}<text x="117" y="146" text-anchor="middle" class="tw">a clean floor,</text><text x="117" y="164" text-anchor="middle" class="tw">then home</text>` +
    `<rect x="230" y="24" width="186" height="156" rx="8" class="bx bx--hot"/><text x="323" y="50" text-anchor="middle" class="tb">what you wrote</text><text x="323" y="92" text-anchor="middle" class="tb twarn" style="font-size:30px">+1</text><text x="323" y="120" text-anchor="middle" class="tw">for each spill</text><text x="323" y="138" text-anchor="middle" class="tw">picked up</text>` +
    `<text x="220" y="216" text-anchor="middle" class="tw">These are not the same thing.</text><text x="220" y="242" text-anchor="middle" class="tb thot">The robot will find the difference.</text>`,
    'What you want is a clean floor. What you wrote is one point for each spill picked up. They are not the same');

  const svgPage = f => host => { host.innerHTML = f(); };
  const pages = [
    { kicker: 'The idea', title: 'Nobody gives it the answers', body: '<p>So far your models learnt from examples with the right answer attached. A robot in a new building has no such list. It can only <b>try something</b> and see what happens.</p><p>Each move brings a <b>reward</b>, a single number, and leads to a new place. The aim is to collect as much reward as possible over the whole trip. This is <b>reinforcement learning</b>.</p>', figure: svgPage(figLoop) },
    { kicker: 'Learning', title: 'Keep a number for every move', body: '<p>For each place <i>s</i> and each move <i>a</i> the robot stores <b>Q(s, a)</b>: how much reward it expects from there on. After every move it corrects that number a little.</p>', formulas: [{ label: 'What the move was worth', tex: T`\text{target} = r + \gamma \,\max_{a'} Q(s', a')`, note: 'the reward now, plus the best the next place promises' }, { label: 'The update', tex: T`Q(s,a) \leftarrow Q(s,a) + \alpha\,\big(\text{target} - Q(s,a)\big)`, note: 'α says how far to move towards the target' }], figure: svgPage(figUpdate) },
    { kicker: 'Curiosity', title: 'Explore or exploit?', body: '<p>Always doing what has worked best so far is called <b>exploiting</b>. It is safe, and it means you may never find something better.</p><p>So the robot sometimes <b>explores</b>: with a small chance <b>ε</b> (epsilon) it makes a random move, and otherwise the best one it knows.</p>', formulas: [{ label: 'ε-greedy', tex: T`a = \begin{cases} \text{random} & \text{with chance } \varepsilon \\ \arg\max_a Q(s,a) & \text{otherwise} \end{cases}` }], figure: svgPage(figExplore) },
    { kicker: 'Patience', title: 'How far ahead does it look?', body: '<p>A reward later counts for less than the same reward now. Each step of waiting multiplies it by <b>γ</b> (gamma), a number just below 1.</p><p>Move the slider and watch how far the robot can “see”.</p>', formulas: [{ label: 'A reward R that is d steps away', tex: T`R \cdot \gamma^{\,d-1}` }], figure: figPatience },
    { kicker: 'The catch', title: 'It does what you reward', body: '<p>The robot never learns what you <b>meant</b>. It learns what <b>pays</b>. If there is a gap between the two, enough practice will find it.</p><p>That is why the last question is always yours: does the reward say what we really want?</p>', figure: svgPage(figLoophole) },
  ];
  root.RW_BRIEF = { pages }; void PAI;
})(typeof window !== 'undefined' ? window : globalThis);
