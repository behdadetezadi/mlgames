/* Trace the Net: levels.
   `scaffold` is how much help the console gives:
     guided   (the tutorial) the general formula, the amounts, the formula with the amounts plugged in, and why
     amounts  the general formula and the amounts; plugging them in is the student's job
     formula  the general formula; the amounts cost a hint
     minimal  only the name of the quantity; formula and amounts cost hints
   `keys` are the function keys offered on the entry keypad.
   `formulas` are the general formulas this level introduces; they open the level and live on the formula sheet. */
(function (root) {
  'use strict';
  const T = String.raw;

  const TUTORIAL = {
    id: 0, name: 'Tutorial', star: 'Guided', scaffold: 'guided', keys: [],
    concept: 'the four moves, once',
    blurb: 'A guided walk through one neuron. Every step shows the formula, the numbers and the reason.',
    lesson: [
      'The network is one neuron: the input <b>x</b> is scaled by the weight <b>w</b>, then the bias <b>b</b> is added.',
      'You will do the four moves once: <b>forward</b>, <b>loss</b>, <b>backward</b>, <b>update</b>.',
      'This level holds your hand. From level 1 on, the numbers to plug in are yours to find.',
    ],
    formulas: [
      { label: 'Prediction', tex: T`\hat y = w\,x + b` },
      { label: 'Loss', tex: T`L = \tfrac12\,(\hat y - y)^2` },
      { label: 'Gradient of the weight', tex: T`\dfrac{\partial L}{\partial w} = (\hat y - y)\,x` },
      { label: 'Update', tex: T`w \leftarrow w - \eta\,\dfrac{\partial L}{\partial w}` },
    ],
    inputs: [2], layers: [{ name: 'o', n: 1, act: 'linear', W: [[0.5]], b: [0.1] }], y: 1.5, lr: 0.1, dp: 2,
  };

  const LEVELS = [
    {
      id: 1, name: 'One Neuron', star: 'Polaris', scaffold: 'amounts', keys: [],
      concept: 'forward pass · loss · gradient step',
      blurb: 'The same neuron with new numbers. The formulas and the amounts are on screen; the arithmetic is yours.',
      lesson: [
        'Each step shows the <b>general formula</b> and the <b>amounts</b> it needs. Put the amounts into the formula yourself.',
        'A hint plugs the numbers in for you, at a small cost in stars.',
        'This weight is negative, so the first prediction lands far below the target. Watch which way each parameter moves.',
      ],
      formulas: [
        { label: 'Weighted sum', tex: T`z = \sum_i w_i\,a_i + b` },
        { label: 'Gradient of a weight', tex: T`\dfrac{\partial L}{\partial w} = \dfrac{\partial L}{\partial z}\,a_{\text{in}}` },
      ],
      inputs: [3], layers: [{ name: 'o', n: 1, act: 'linear', W: [[-0.4]], b: [0.5] }], y: 1, lr: 0.05, dp: 3,
    },
    {
      id: 2, name: 'Squash', star: 'Gemini', scaffold: 'amounts', keys: ['σ', 'exp'],
      concept: 'sigmoid · chain rule',
      blurb: 'Two inputs and a sigmoid. Going backward you meet the slope of the squash for the first time.',
      lesson: [
        'The <b>sigmoid</b> squashes the weighted sum into the range 0 to 1.',
        'Going backward, the gradient must pass through it. The chain rule says: multiply by the sigmoid\'s slope, <b>a(1 − a)</b>.',
        'You can type expressions into the answer box, for example <b>1/(1+exp(-0.2))</b> or <b>σ(0.2)</b>.',
      ],
      formulas: [
        { label: 'Sigmoid', tex: T`a = \sigma(z) = \dfrac{1}{1+e^{-z}}` },
        { label: 'Its slope', tex: T`\sigma'(z) = a\,(1-a)` },
        { label: 'Through the activation', tex: T`\dfrac{\partial L}{\partial z} = \dfrac{\partial L}{\partial a}\cdot a\,(1-a)` },
      ],
      inputs: [1, 2], layers: [{ name: 'o', n: 1, act: 'sigmoid', W: [[0.5, -0.2]], b: [0.1] }], y: 1, lr: 1.0, dp: 3,
    },
    {
      id: 3, name: 'Chain Rule', star: 'Lyra', scaffold: 'amounts', keys: ['max'],
      concept: 'chain rule through two layers',
      blurb: 'Two neurons in a row. The first weight\'s gradient is a product of everything between it and the loss.',
      lesson: [
        'A <b>ReLU</b> neuron outputs max(0, z): positive values pass, negative ones become 0.',
        'To train the first weight, the loss gradient has to travel back through the second neuron, then through the ReLU.',
        'Follow the camera: it shows the part of the network each step is about.',
      ],
      formulas: [
        { label: 'ReLU', tex: T`a = \max(0,\,z)` },
        { label: 'Its slope', tex: T`\text{ReLU}'(z) = \begin{cases}1 & z>0\\ 0 & z\le 0\end{cases}` },
        { label: 'Back along a weight', tex: T`\dfrac{\partial L}{\partial a_{\text{prev}}} = w\,\dfrac{\partial L}{\partial z}` },
      ],
      inputs: [1.5], layers: [{ name: 'h', n: 1, act: 'relu', W: [[0.6]], b: [-0.2] }, { name: 'o', n: 1, act: 'linear', W: [[1.2]], b: [0.1] }], y: 2, lr: 0.1, dp: 3,
    },
    {
      id: 4, name: 'Two Paths', star: 'Cygnus', scaffold: 'formula', keys: ['σ', 'max'], autofill: true,
      concept: 'full backprop through a small network',
      blurb: 'The real thing: two hidden neurons feeding one output. The amounts are now yours to find.',
      lesson: [
        'Every weight and bias gets its own gradient, from the output back to the input side.',
        'The gradient at a hidden neuron is its outgoing weight times the gradient it feeds.',
        'The amounts are a hint away now. Read them off the network first: each neuron shows its numbers when the camera is on it.',
        'Once you have two answers in a row right, an <b>autofill</b> button appears for the rest of that group.',
      ],
      formulas: [
        { label: 'Gradient reaching a hidden neuron', tex: T`\dfrac{\partial L}{\partial a_h} = \sum_k w_{hk}\,\dfrac{\partial L}{\partial z_k}`, note: 'Sum over every neuron k that the hidden neuron feeds.' },
      ],
      inputs: [1, 2], layers: [{ name: 'h', n: 2, act: 'relu', W: [[0.4, 0.3], [-0.5, 0.2]], b: [0.1, 0.2] }, { name: 'o', n: 1, act: 'sigmoid', W: [[0.6, -0.8]], b: [0.1] }], y: 0, lr: 1.0, dp: 3,
    },
    {
      id: 5, name: 'Fan-Out', star: 'Orion', scaffold: 'formula', keys: ['tanh'], autofill: true,
      concept: 'gradients add up over paths',
      blurb: 'One input, two hidden neurons, two outputs. Each hidden neuron hears back from both outputs.',
      lesson: [
        'With two outputs the loss is the sum of both errors.',
        'A hidden neuron that feeds two outputs collects <b>two</b> gradient contributions. They <b>add</b>.',
        'tanh squashes into −1 to 1; its slope is <b>1 − a²</b>.',
      ],
      formulas: [
        { label: 'Loss with two outputs', tex: T`L = \tfrac12\left[(\hat y_1 - y_1)^2 + (\hat y_2 - y_2)^2\right]` },
        { label: 'tanh and its slope', tex: T`a = \tanh(z),\qquad \tanh'(z) = 1 - a^2` },
      ],
      inputs: [1.5], layers: [{ name: 'h', n: 2, act: 'tanh', W: [[0.5], [-0.4]], b: [0.1, 0.3] }, { name: 'o', n: 2, act: 'linear', W: [[0.7, -0.5], [0.3, 0.9]], b: [0, 0.1] }], y: [1, 0], lr: 0.5, dp: 3,
    },
    {
      id: 6, name: 'Blind Run', star: 'Draco', scaffold: 'minimal', keys: ['max'], autofill: true,
      concept: 'recall the rules, spot a dead neuron',
      blurb: 'No formulas on screen. One hidden neuron is switched off. What does that do to its weights?',
      lesson: [
        'Only the name of each quantity is shown. Hints reveal the formula, then the amounts, then the numbers plugged in.',
        'If a ReLU neuron\'s z is not positive, its output is 0 and <b>no gradient flows through it</b>.',
        'That neuron\'s weights will not change at all this step.',
      ],
      formulas: [],
      inputs: [2, 1], layers: [{ name: 'h', n: 2, act: 'relu', W: [[0.3, -0.2], [-0.6, 0.1]], b: [0.1, 0.2] }, { name: 'o', n: 1, act: 'linear', W: [[0.8, 0.5]], b: [-0.1] }], y: 1, lr: 0.1, dp: 3,
    },
  ];
  LEVELS.tutorial = TUTORIAL;
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS; else root.BP_LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
