/* What the instructor page knows about each game: goals, a timed plan, debrief questions with answers, the usual mistake and a worksheet.
   Plain data. teach.js draws it; tests/unit/lessons.test.js checks the sums on the worksheets. */
(function (root) {
  'use strict';
  const LESSONS = {
    backprop: {
      fits: 'after the lecture on backpropagation', needs: 'the chain rule, once',
      goals: ['Carry out a forward pass, a loss, a backward pass and one update by hand', 'Explain a gradient as “how much would the loss change if this weight moved?”', 'Say why a unit that outputs zero through ReLU learns nothing from that example'],
      plan: [[3, 'Briefing, together on the screen'], [12, 'Tutorial and levels 1 to 3, in pairs: one calculates, one types'], [5, 'Debrief on the board with level 4 open']],
      ask: [
        ['Why is the gradient of w₃ zero in level 6?', 'The hidden unit’s input is negative, so ReLU outputs 0 and its slope is 0 there. Nothing flows back through it, so its incoming weights get no update from this example.'],
        ['The update subtracts the gradient. What would adding it do?', 'It would move the weights uphill and make the loss larger.'],
        ['Which numbers from the forward pass are needed again on the way back?', 'The activations. Each weight’s gradient is the error arriving at its output times the activation at its input. That is why training needs more memory than using a trained network.'],
      ],
      slip: 'Students often update a weight straight away and use the new value for the next gradient. All gradients come from the old weights; the update happens once, at the end.',
      sheet: [
        ['A neuron has x = 2, w = 0.5, b = 0.1 and no activation. The target is 2. Work out the output and the loss L = ½(ŷ − y)².', 3, 'ŷ = 0.5 · 2 + 0.1 = 1.1. L = ½ (1.1 − 2)² = 0.405.'],
        ['Work out ∂L/∂w, then the new weight for a learning rate of 0.1.', 3, '∂L/∂w = (ŷ − y) · x = −0.9 · 2 = −1.8. New w = 0.5 + 0.18 = 0.68.'],
        ['In your own words: what does the sign of that gradient tell you?', 3, 'It is negative, so a larger w makes the loss smaller. The step therefore increases w.'],
      ],
    },
    confusion: {
      fits: 'right before accuracy, precision and recall', needs: 'nothing',
      goals: ['Name the four outcomes without hesitating', 'Read precision and recall off a confusion matrix', 'Say why accuracy misleads when the positive class is rare'],
      plan: [[2, 'Rules'], [6, 'One game, everyone on the same seed'], [7, 'Compare your matrices, then define precision and recall from them']],
      ask: [
        ['Which cell would you want empty for a cancer screening model? For a spam filter?', 'For screening, the false negatives: a missed cancer costs most. For spam, usually the false positives: a real message that vanishes costs more than a spam message that gets through.'],
        ['The word “positive” in “false positive”: is it about the truth or about the prediction?', 'The prediction. “False” says the prediction was wrong.'],
        ['A model for a disease that 1 in 100 people have always says “healthy”. What is its accuracy?', '99%, and it finds nobody. Its recall is 0.'],
      ],
      slip: 'Reading “false negative” as “the truth is negative”. The second word is always what the model said; the first word is whether it was right.',
      sheet: [
        ['A test on 200 people gives TP = 18, FP = 12, FN = 2 and TN = 168. Work out accuracy, precision and recall.', 4, 'Accuracy = 186 / 200 = 93%. Precision = 18 / 30 = 60%. Recall = 18 / 20 = 90%.'],
        ['How many of the people who got a positive result are healthy? What would you tell them?', 3, '12 of 30. A positive result here means “take a second, better test”, not “you are ill”.'],
        ['Name a system you use every day. What are its false positive and its false negative, and which is worse?', 4, 'Open question. Look for a clear statement of what “positive” means and who carries each mistake.'],
      ],
    },
    knn: {
      fits: 'with k-nearest neighbours and overfitting', needs: 'distance between two points',
      goals: ['Classify a point by its neighbours', 'Explain what a small and a large k each do', 'Say why features must be on one scale before measuring distance'],
      plan: [[2, 'Briefing'], [10, 'Levels 1 to 3 (4 to 7 at home)'], [5, 'Debrief on level 3: the same data, before and after scaling']],
      ask: [
        ['Why is training accuracy always 100% at k = 1?', 'Each training point is its own nearest neighbour. (Two identical points with different labels are the only exception.) It says nothing about new points.'],
        ['Why did the raw model miss most cancers in level 7?', 'Texture has far larger numbers than concave points, so it decided every distance. The useful feature was ignored until both were standardised.'],
        ['What does the model store?', 'The training data itself. There is no training step, and the price is paid in memory and time at every prediction.'],
      ],
      slip: 'Choosing k by the score on the training points. Leave-one-out or a separate validation set is needed, because a point must not vote for itself.',
      sheet: [
        ['The three nearest neighbours of a new point are A, B and B, at distances 1, 2 and 4. Who wins with equal votes? Who wins if each vote counts 1/distance?', 3, 'Equal votes: B, 2 to 1. Weighted: A has 1, B has 0.5 + 0.25 = 0.75, so A wins.'],
        ['Customers are described by age (18 to 80) and income (10,000 to 90,000). Which feature decides the nearest neighbour, and what do you do about it?', 3, 'Income, because its differences are about a thousand times larger. Standardise both features first.'],
        ['You double the training set by copying every row. What happens to k = 1 predictions? To k = 3?', 3, 'k = 1 does not change. With k = 3 the nearest point now fills two of the three places, so it always decides: the model behaves like k = 1.'],
      ],
    },
    branch: {
      fits: 'with decision trees and overfitting', needs: 'fractions',
      goals: ['Work out Gini impurity and the gain of a cut', 'Explain why greedy splitting fails on XOR', 'Recognise overfitting from two accuracy curves'],
      plan: [[2, 'Briefing'], [8, 'Levels 1 to 4'], [5, 'Debrief on level 4: whose tree was best on hidden points, and how many leaves did it have?']],
      ask: [
        ['What is the cost of looking at the test set twice?', 'You start choosing trees that suit those particular points, so the score stops being an honest estimate for new ones.'],
        ['In level 3 every first cut had almost no gain. Why cut anyway?', 'Because the second cut separates the classes. Greedy looks one step ahead and cannot see that.'],
        ['Would you trust a tree with 40 leaves on 60 points?', 'No. Most leaves hold one or two points, so the tree has mostly memorised them.'],
      ],
      slip: 'Averaging the two sides’ impurity without weighting by how many points each side holds. A tiny pure leaf then looks far better than it is.',
      sheet: [
        ['A region holds 6 A and 2 B. Work out its Gini impurity.', 2, 'G = 1 − (0.75² + 0.25²) = 1 − 0.625 = 0.375.'],
        ['A cut sends 6 A to the left, and 2 B to the right. What is the gain?', 3, 'Both sides are pure, so the impurity after is 0 and the gain is 0.375, the most this region can offer.'],
        ['Another cut gives 4 A on the left, and 2 A with 2 B on the right. What is its gain?', 4, 'Left 0, right 0.5. After: 4/8 · 0 + 4/8 · 0.5 = 0.25. Gain = 0.375 − 0.25 = 0.125.'],
      ],
    },
    descent: {
      fits: 'with linear regression, or just before backpropagation', needs: 'the slope of a curve',
      goals: ['Take a gradient step by hand', 'Choose a learning rate, and recognise one that is too large or too small from the loss curve', 'Explain why scaling the features speeds up training'],
      plan: [[3, 'Briefing'], [12, 'Levels 1 to 4'], [5, 'Debrief: put three loss curves on the board (crawling, healthy, exploding) and ask which is which']],
      ask: [
        ['Your loss goes up at every step. What do you change first?', 'Lower the learning rate. Each step is landing further up the other side of the valley.'],
        ['Does gradient descent find the lowest point?', 'It finds a place where the slope is about zero. In a bowl that is the lowest point. In a landscape with several valleys it depends on where you start.'],
        ['Why use a noisy gradient from a few examples when the exact one is available?', 'It is far cheaper, so you can take many more steps for the same work. Lowering the learning rate over time calms the noise at the end.'],
      ],
      slip: 'Thinking the learning rate is the size of the step. The step is learning rate times slope, so with a fixed rate the steps shrink by themselves as the ground flattens.',
      sheet: [
        ['The loss is L(w) = (w − 3)², so its slope is 2(w − 3). Start at w = 0 with learning rate 0.25. Work out the next two values of w.', 4, 'Slope −6, so w = 0 + 1.5 = 1.5. Slope −3, so w = 1.5 + 0.75 = 2.25.'],
        ['Now use learning rate 1 from the same start. What happens?', 3, 'w = 0 + 6 = 6, then 6 − 6 = 0, and so on: it jumps between 0 and 6 for ever.'],
        ['One feature is a car’s weight in kilograms, another its number of doors. What will the loss landscape look like, and what do you do about it?', 3, 'A long narrow valley: steep along one weight, almost flat along the other. Standardise the features so that one learning rate suits both.'],
      ],
    },
    flock: {
      fits: 'at the start of unsupervised learning', needs: 'averages, and distance between two points',
      goals: ['Run k-means by hand: assign, move, repeat', 'Justify a choice of k', 'Name three ways k-means goes wrong (a bad start, unequal units, groups that are not round)'],
      plan: [[2, 'Briefing'], [12, 'Levels 1 to 4'], [6, 'Debrief: who named the groups, the algorithm or you?']],
      ask: [
        ['The spread keeps falling as you add centres. So why not use as many as possible?', 'With one centre per point the spread is zero and nothing has been learnt. You look for the k after which an extra centre stops helping much.'],
        ['k-means gives you three groups of customers. Does that prove there are three kinds?', 'No. It returns k groups for whatever k you ask, even on data with no groups at all.'],
        ['Why run it several times?', 'It only improves from where it starts and can settle in a poor arrangement. Keep the run with the smallest spread.'],
      ],
      slip: 'Treating the clusters as classes. Nobody gave the algorithm labels, so the names come from people looking at the groups afterwards.',
      sheet: [
        ['The points are 1, 2, 9 and 10 on a line, and the centres start at 1 and 2. Do one round: assign each point, then move each centre.', 4, 'Centre 1 gets {1}; centre 2 gets {2, 9, 10}. The centres move to 1 and 7.'],
        ['Do a second round. Has it settled?', 4, '2 is now nearer to 1 than to 7, so the groups are {1, 2} and {9, 10}, with centres 1.5 and 9.5. A third round changes nothing: settled.'],
        ['Sketch a set of points in which you see two obvious groups but k-means with k = 2 finds the wrong ones.', 5, 'For example a ring around a blob, or two long parallel stripes: k-means cuts across them, because it wants round groups of similar size.'],
      ],
    },
    window: {
      fits: 'at the start of convolutional networks', needs: 'adding up products',
      goals: ['Work out one cell of a feature map', 'Predict the output size from kernel, stride and padding', 'Explain why sharing weights matters for images'],
      plan: [[3, 'Briefing'], [12, 'Levels 1 to 4'], [5, 'Debrief: show a kernel, and ask the room what it will light up on']],
      ask: [
        ['Why should the nine weights of an edge detector add up to zero?', 'So that a flat area gives zero, however bright it is. Only a change in brightness gets a response.'],
        ['Who chooses the kernels in a real network?', 'Nobody. They start random, and gradient descent finds them. Edge detectors tend to appear in the first layer by themselves.'],
        ['What does pooling throw away?', 'Exactly where in the small window the strongest response was. That is what makes the answer survive a small shift, and it is a loss when position matters.'],
      ],
      slip: 'Forgetting that the feature map shrinks. Without padding, a 3 × 3 kernel takes one pixel off every side.',
      sheet: [
        ['A 3 × 3 patch has rows 0 0 9, 0 0 9, 0 0 9. The kernel has rows −1 0 1, −1 0 1, −1 0 1. What is the output?', 3, 'Each row gives 0 · (−1) + 0 · 0 + 9 · 1 = 9, so 27: a strong vertical edge.'],
        ['An image is 28 pixels wide. The kernel is 5 wide, the stride 1 and the padding 2. How wide is the output? And with stride 2?', 3, '(28 + 4 − 5) / 1 + 1 = 28. With stride 2: 27 / 2 rounded down is 13, plus 1 = 14.'],
        ['How many weights does one 3 × 3 kernel have on a 28 × 28 image? How many does one fully connected neuron have?', 3, '9 (plus a bias), whatever the image size, against 784 (plus a bias).'],
      ],
    },
    attend: {
      fits: 'when you reach transformers and language models', needs: 'the dot product',
      goals: ['Turn scores into attention weights with softmax', 'Say what a query, a key and a value each do', 'Explain why a language model must not see the next word while it learns'],
      plan: [[4, 'Briefing, pausing on the page about queries and keys'], [12, 'Levels 1 to 4'], [6, 'Debrief on a sentence from the class: which word should “it” look at?']],
      ask: [
        ['What would happen without position information?', 'The model would see a bag of words. “Dog bites man” and “man bites dog” would give the same result for each word. (A mask that hides later words gives a little of the order away.)'],
        ['Why divide the scores by √d?', 'The more numbers in a vector, the larger the dot products tend to be. Large scores make softmax pick one word almost completely, and then very little gradient reaches the others.'],
        ['A head puts 80% of its weight on one word. Is that why the model gave its answer?', 'Not necessarily. It shows what that head read from. What the head passed on, and what every other head and layer did with it, matters too.'],
      ],
      slip: 'Reading the attention weights as the output. They are only shares: the output is the average of the values, weighted by those shares.',
      sheet: [
        ['The query is (1, 2). The keys are cat (2, 1), sat (0, 1) and mat (1, 0). Work out the three scores. Which word wins?', 3, 'cat 1 · 2 + 2 · 1 = 4, sat 2, mat 1. Cat wins.'],
        ['Turn the scores 2, 0 and 0 into weights with softmax. (e² ≈ 7.39)', 3, 'The total is 7.39 + 1 + 1 = 9.39. The weights are 0.79, 0.11 and 0.11 (they add up to 1 before rounding).'],
        ['Draw the mask for a sentence of four words: put a cross where a word may not look.', 5, 'Rows are the words that look. Row 1 may see word 1, row 2 may see 1 and 2, and so on: crosses fill everything above the diagonal.'],
      ],
    },
    reward: {
      fits: 'as a first meeting with reinforcement learning', needs: 'averages',
      goals: ['Do one Q-learning update by hand', 'Explain the trade between exploring and exploiting', 'Spot a reward that will be gamed'],
      plan: [[3, 'Briefing'], [12, 'Levels 1 to 3, then jump to level 6 (send them its link, which opens it)'], [6, 'Debrief on level 6: read the best exploits aloud']],
      ask: [
        ['An agent never explores. What goes wrong?', 'It sticks with the first thing that worked, even when something better was one step away.'],
        ['What does a discount of 0 mean? Close to 1?', 'With 0 only the next reward counts. Close to 1, a reward far in the future counts almost as much as one now.'],
        ['A video site rewards its recommender for minutes watched. What might it learn?', 'Whatever keeps people watching, which need not be what they value. The measure stood in for the goal, and the two came apart.'],
      ],
      slip: 'Blaming the agent for “cheating”. It did what the reward asked. The gap is between what was written down and what was meant.',
      sheet: [
        ['Q(s, a) = 2, the reward is 1, the best next value is 5, α = 0.5 and γ = 0.8. Work out the new Q(s, a).', 3, 'The target is 1 + 0.8 · 5 = 5. New Q = 2 + 0.5 · (5 − 2) = 3.5.'],
        ['A prize of 10 is four steps away, so it is discounted three times. A prize of 4 is one step away. Which is worth more now with γ = 0.9? With γ = 0.5?', 4, 'γ = 0.9: 10 · 0.729 = 7.29 against 4, so the far one. γ = 0.5: 10 · 0.125 = 1.25 against 4, so the near one.'],
        ['Write a reward for a robot that tidies a room. Swap with a neighbour and find a way to earn it without tidying.', 5, 'Open question. Typical exploits: making a mess to clean it up, hiding things, switching off the sensor.'],
      ],
    },
    line: {
      fits: 'after precision and recall, and whenever ethics is on the agenda', needs: 'the confusion matrix (play Call It first)',
      goals: ['Choose a threshold from the cost of each mistake', 'Read an ROC curve', 'Explain why two fairness goals can be impossible to meet together'],
      plan: [[2, 'Briefing'], [10, 'Levels 1 to 5'], [10, 'Level 6 together on the screen (its link opens it): take sides and defend your line']],
      ask: [
        ['Who should decide where the line goes: the data scientist?', 'The model only ranks. The line sets who carries which mistake, so the people responsible for the decision, and those affected by it, belong in the room.'],
        ['Same model, same line, a population where the condition is rarer. What happens to precision?', 'It falls. There are fewer real cases, while false alarms among the healthy go on at the same rate.'],
        ['Can a different line repair a model that was trained on biased decisions?', 'No. If the recorded outcomes are themselves skewed, every score and every error rate measured against them inherits that.'],
      ],
      slip: 'Looking for “the fair threshold”. When the groups have different base rates and the model is not perfect, equal precision and equal error rates cannot all hold, so somebody has to choose and say why.',
      sheet: [
        ['A missed case costs 5 and a false alarm costs 1. Line A gives 4 misses and 10 false alarms, line B gives 1 miss and 30. Which is cheaper?', 3, 'A: 4 · 5 + 10 = 30. B: 5 + 30 = 35. Line A. (At a cost of 10 per miss it would be B: 40 against 50.)'],
        ['Scores of the sick: 0.9, 0.6. Scores of the healthy: 0.7, 0.4, 0.2. Out of all sick–healthy pairs, how often does the sick person score higher? (This is the AUC.)', 4, '6 pairs. 0.9 beats all 3, and 0.6 beats 0.4 and 0.2: 5 of 6, about 0.83.'],
        ['Two groups get the same line but different hit rates. Give one argument for a separate line per group and one against.', 6, 'Open question. For: people who qualify get the same chance in each group. Against: two people with the same score are treated differently, and in some settings the law forbids it.'],
      ],
    },
  };

  /* ready-made routes. game keys, or [key, 'levels'] */
  const PATHS = [
    { title: 'An eight-week intro course', note: 'One game a week, in class or as homework. The last two weeks have two.', weeks: [['1', ['confusion'], 'What a model’s mistakes look like'], ['2', ['knn'], 'Learning by example, scaling'], ['3', ['branch'], 'Trees and overfitting'], ['4', ['descent'], 'Fitting by gradient descent'], ['5', ['backprop'], 'How a network learns'], ['6', ['flock'], 'Learning without labels'], ['7', ['window', 'attend'], 'Images and language'], ['8', ['reward', 'line'], 'Rewards, thresholds and fairness']] },
    { title: 'One 90-minute workshop', note: 'For a mixed group. No formulas are needed.', weeks: [['10 min', ['confusion'], 'Four kinds of outcome'], ['20 min', ['branch'], 'Levels 1 to 4: grow a model you can read'], ['25 min', ['line'], 'Levels 1 to 5: decide who pays for its mistakes'], ['15 min', ['reward'], 'Level 6 only: write a reward and watch it get gamed'], ['20 min', [], 'Debrief']] },
    { title: 'Neural networks in four sessions', note: 'For a course that starts at deep learning.', weeks: [['1', ['descent'], 'One knob, then two'], ['2', ['backprop'], 'The same step through layers'], ['3', ['window'], 'Sharing weights over an image'], ['4', ['attend'], 'Letting words look at each other']] },
    { title: 'AI and society', note: 'For law, policy, health and design students.', weeks: [['1', ['confusion'], 'What counts as a mistake'], ['2', ['flock'], 'Levels 1 to 3: groups that somebody has to name'], ['3', ['reward'], 'Levels 1 and 6: measures and goals'], ['4', ['line'], 'All levels: fairness as a choice']] },
  ];
  const API = { LESSONS, PATHS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PAI_LESSONS = API;
})(typeof window !== 'undefined' ? window : globalThis);
