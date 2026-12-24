/* The list of games: the one place that knows what exists. The home page, the instructor page and progress codes all read it.
   (The table in README.md repeats it for people; tests/unit/catalog.test.js checks that the folders and level counts agree.) */
(function (root) {
  'use strict';
  const GAMES = [
    { key: 'backprop', n: '01', title: 'Trace the Net', verb: 'Trace a backprop.', concept: 'backpropagation', real: 'every neural network learns this way', min: 20, levels: 6, accent: 'live', slug: 'trace-the-net' },
    { key: 'confusion', n: '02', title: 'Call It', verb: 'Call a confusion matrix.', concept: 'confusion matrix', real: 'how a cancer screen is judged', min: 8, levels: 0, accent: 'ok', slug: 'call-it' },
    { key: 'knn', n: '03', title: 'Ask Around', verb: 'Ask the neighbours.', concept: 'k-nearest neighbours', real: 'how an app finds “similar”', min: 15, levels: 7, accent: 'hot', slug: 'ask-around' },
    { key: 'branch', n: '04', title: 'Branch Out', verb: 'Grow a decision tree.', concept: 'decision trees', real: 'how a bank decides yes or no', min: 12, levels: 7, accent: 'warn', slug: 'branch-out' },
    { key: 'descent', n: '05', title: 'Roll Downhill', verb: 'Roll down a loss.', concept: 'gradient descent', real: 'how a model finds its settings', min: 15, levels: 7, accent: 'live', slug: 'roll-downhill' },
    { key: 'flock', n: '06', title: 'Find the Flock', verb: 'Find the groups.', concept: 'k-means clustering', real: 'groups nobody has named yet', min: 15, levels: 7, accent: 'ok', slug: 'find-the-flock' },
    { key: 'window', n: '07', title: 'Slide the Window', verb: 'Slide a filter.', concept: 'convolution', real: 'how a camera reads handwriting', min: 18, levels: 7, accent: 'live', slug: 'slide-the-window' },
    { key: 'attend', n: '08', title: 'Pay Attention', verb: 'Aim the attention.', concept: 'attention', real: 'the step inside today’s chatbots', min: 18, levels: 7, accent: 'hot', slug: 'pay-attention' },
    { key: 'reward', n: '09', title: 'Learn by Doing', verb: 'Train a robot.', concept: 'reinforcement learning', real: 'you get what you reward', min: 18, levels: 7, accent: 'ok', slug: 'learn-by-doing' },
    { key: 'line', n: '10', title: 'Draw the Line', verb: 'Draw the line.', concept: 'thresholds and fairness', real: 'who pays for a model’s mistakes', min: 15, levels: 7, accent: 'warn', slug: 'draw-the-line' },
  ];
  const API = { GAMES, get: key => GAMES.find(g => g.key === key), href: key => `games/${key}/index.html` };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PAI_CATALOG = API;
})(typeof window !== 'undefined' ? window : globalThis);
