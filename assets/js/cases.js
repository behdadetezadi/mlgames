/* Practical AI: the real case behind each game, shown when you finish ("you just did this").
   Per-level cases live in each game's levels.js; this file holds the end-of-game cards of games 01 to 04 and the helpers that draw them.
   Games 05 to 10 register their own card in their folder: PAI.cases.<key> = { ... } (same shape as below). */
(function (global) {
  'use strict';
  const PAI = global.PAI, esc = PAI.esc;

  const CASES = {
    backprop: {
      kicker: 'What you just did',
      title: 'You trained a neural network.',
      lead: 'One full step, by hand: forward pass, loss, backward pass, update. Every neural network learns by repeating that loop, from the keyboard that predicts your next word to models that read medical scans.',
      scale: { label: 'Parameters (the numbers that get updated)', rows: [['Your network', '9 or so'], ['ResNet-50, an image classifier', 'about 25 million'], ['GPT-3, a language model', '175 billion']] },
      real: { title: 'The real case: ImageNet 2012', body: 'AlexNet, a neural network trained with backpropagation on two graphics cards, cut the top-5 error on the ImageNet photo-recognition contest from about 26% to about 15%. Almost every image model since has used the same loop you just ran.' },
      bridge: 'The gradient you worked out is exactly the number that <code>loss.backward()</code> in PyTorch stores in <code>.grad</code>. The framework only does your arithmetic faster, a few billion times.',
    },
    confusion: {
      kicker: 'What you just did',
      title: 'You judged a model the way clinicians do.',
      lead: 'Sorting calls into true and false positives and negatives is the bookkeeping behind every screening test and every alert system, from cancer screening to spam filters and fraud alerts.',
      scale: { label: 'Worked example: a test that is “99% accurate” for a disease 1 in 1,000 people have', rows: [['Sick people found (true positives)', '1 of 1'], ['Healthy people flagged (false positives)', 'about 10 of 999'], ['Positive results that are real', 'about 1 in 11']] },
      real: { title: 'Why it matters', body: 'A test can be right 99% of the time and still be wrong on most of its positive results, if the thing it looks for is rare. That is why doctors and engineers ask for precision and recall, not accuracy alone.' },
      bridge: 'Which cell would you want empty for a cancer screen? For a spam filter? The answer decides what the model should be tuned for.',
    },
    knn: {
      kicker: 'What you just did',
      title: 'You built a screening classifier.',
      lead: 'k-nearest neighbours has no training step: the data is the model. You chose how many neighbours vote, put the features on one scale, weighted the votes and decided what to remember, and then checked it on patients it had never seen.',
      scale: { label: 'Your last level, on real data', rows: [['Patients in the data set', '569 biopsies (200 used here)'], ['Measurements you used', '2 of 30'], ['Same method, all 30 measurements', 'about 97% right, 93% of cancers found']] },
      real: { title: 'The real case: finding “similar”', body: 'Recommendation features in shopping and streaming apps often start from nearest neighbours: find the items closest to what you already like. Amazon described its item-to-item version in 2003. The same four choices you made, which distance, which features, how many neighbours and what to remember, decide whether “similar” means anything.' },
      bridge: 'The traps you met are the real ones: a feature in pounds drowning one in years, columns that mean nothing, a rare class that never wins a vote, and a memory too big for the device.',
    },
    branch: {
      kicker: 'What you just did',
      title: 'You grew a decision tree.',
      lead: 'You chose each question by how much it cleaned up the groups (Gini gain), added cuts one at a time, saw greedy splitting stumble on XOR, and pruned a tree that had memorised its training data.',
      scale: { label: 'Your last level, on real data', rows: [['Patients in the data set', '569 biopsies (190 used here)'], ['Questions your tree asked', 'one measurement at a time'], ['Checked on', 'patients the tree had never seen']] },
      real: { title: 'The real case: explainable decisions', body: 'A tree is a list of yes/no questions anyone can read, which is why trees are popular where a decision must be explained, such as credit decisions and medical triage. Random forests and gradient-boosted trees combine hundreds of them and are often the first choice for tables of data.' },
      bridge: 'Every tree-based model, however large, is made of the cuts you just drew. Their weakness is the one you saw too: the more questions, the more it memorises.',
    },
  };

  /* the story shown at the top of a level: a small kicker, the situation, and an honest note about the data */
  PAI.ui.caseStory = function (c, n) {
    return `<div class="casebox"><span class="label">Case ${n} · ${esc(c.title)}</span><p>${c.story}</p>` +
      (c.simulated ? `<p class="casebox__note">${c.note || 'The points are simulated, shaped like the real thing.'}</p>` : `<p class="casebox__note casebox__note--real">${c.note || 'Real measurements, not simulated.'}</p>`) + '</div>';
  };
  PAI.ui.realLine = function (text) { return text ? `<p class="realline"><b>In the real world.</b> ${text}</p>` : ''; };

  /* the partner strip: the two logos from the slide template */
  PAI.partnersHtml = function (base) {
    const b = base || '../../assets/brand/partners/';
    return `<div class="partners partners--small" aria-label="Project partners"><img src="${b}tudelft-white.svg" alt="TU Delft" height="26"><img src="${b}nko-white.png" alt="Nationaal Kennisinstituut Onderwijs" height="26"></div>`;
  };

  /* the end-of-game card. key: backprop | confusion | knn | branch */
  PAI.ui.finale = function (key, opts) {
    const c = CASES[key]; if (!c) return null;
    opts = opts || {};
    const rows = c.scale.rows.map(r => `<tr><th scope="row">${r[0]}</th><td class="num">${r[1]}</td></tr>`).join('');
    const html = `<div class="finale">
      <p class="finale__lead">${c.lead}</p>
      <div class="finale__scale"><p class="label">${c.scale.label}</p><table>${rows}</table></div>
      <div class="finale__real"><h3>${c.real.title}</h3><p>${c.real.body}</p></div>
      <p class="finale__bridge">${c.bridge}</p>
      ${PAI.partnersHtml(opts.base)}
    </div>`;
    return PAI.ui.modal({
      title: c.title, html,
      actions: (opts.actions || [{ label: 'Back to Practical AI', kind: 'go', onClick: () => (location.href = '../../index.html') }]),
      onClose: opts.onClose,
    });
  };

  PAI.cases = CASES;
})(window);
