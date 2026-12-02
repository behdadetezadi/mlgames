/* Trace the Net: engine.
   Turns a small network spec into the ordered list of numbers a student must compute by hand:
   forward pass, loss, backward pass, parameter update. Every quantity is rounded to `dp` decimals
   as it is produced (how you would do it on paper), so later steps use the rounded numbers.
   `dp: null` switches rounding off (used by the gradient check). Pure logic, no DOM. */
(function (root) {
  'use strict';

  const ACT = {
    linear:  { name: 'linear',  f: z => z,                        d: () => 1 },
    sigmoid: { name: 'sigmoid', f: z => 1 / (1 + Math.exp(-z)),   d: (z, a) => a * (1 - a) },
    tanh:    { name: 'tanh',    f: z => Math.tanh(z),             d: (z, a) => 1 - a * a },
    relu:    { name: 'ReLU',    f: z => Math.max(0, z),           d: z => (z > 0 ? 1 : 0) },
  };

  const rounder = dp => {
    if (dp == null) return x => x;
    const f = Math.pow(10, dp);
    return x => { const v = Math.round(x * f) / f; return v === 0 ? 0 : v; };
  };

  /* ------------------------------------------------------------ graph */

  function buildGraph(spec) {
    const nodes = [], edges = [], neurons = [];
    const nIn = spec.inputs.length;
    spec.inputs.forEach((x, i) => nodes.push({ id: 'x' + (i + 1), kind: 'input', layer: 0, idx: i, label: 'x' + sub(i + 1), tex: `x_{${i + 1}}`, sym: { a: `x_{${i + 1}}` } }));
    let prev = nodes.slice(), wk = 0, bm = 0;
    spec.layers.forEach((L, li) => {
      const last = li === spec.layers.length - 1;
      const cur = [];
      for (let j = 0; j < L.n; j++) {
        const single = L.n === 1 && last;
        const id = single ? 'o' : L.name + (j + 1);
        const base = single ? 'o' : `${L.name}_{${j + 1}}`;
        const label = single ? 'ŷ' : L.name + sub(j + 1);
        const sym = last
          ? { z: single ? 'z_o' : `z_{o_{${j + 1}}}`, a: single ? '\\hat{y}' : `\\hat{y}_{${j + 1}}` }
          : { z: `z_{${base}}`, a: `a_{${base}}` };
        const node = { id, kind: last ? 'output' : 'hidden', layer: li + 1, idx: j, label, tex: sym.a, sym, act: L.act, neuron: true };
        node.bias = 'b' + (++bm);
        node.in = [];
        prev.forEach((p, i) => { const e = { id: 'w' + (++wk), k: wk, from: p.id, to: id }; edges.push(e); node.in.push(e); });
        nodes.push(node); neurons.push(node); cur.push(node);
      }
      prev = cur;
    });
    const byId = {}; nodes.forEach(n => (byId[n.id] = n));
    const outs = nodes.filter(n => n.kind === 'output');
    nodes.forEach(n => { n.out = edges.filter(e => e.from === n.id); });
    return { nodes, edges, neurons, byId, outs, nIn, layers: spec.layers.length };
  }

  function sub(n) { return String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]); }

  /* ------------------------------------------------------------ parameters */

  function initialParams(spec, g) {
    const P = {};
    let wk = 0, bm = 0;
    spec.layers.forEach((L, li) => {
      for (let j = 0; j < L.n; j++) {
        const nIn = li === 0 ? spec.inputs.length : spec.layers[li - 1].n;
        for (let i = 0; i < nIn; i++) P['w' + (++wk)] = L.W[j][i];
        P['b' + (++bm)] = L.b[j];
      }
    });
    return P;
  }

  const targets = spec => (Array.isArray(spec.y) ? spec.y : [spec.y]);

  /* Forward pass only (used for the "after" run). */
  function evaluate(spec, P, dp) {
    const g = buildGraph(spec), R = rounder(dp), V = { z: {}, a: {} };
    spec.inputs.forEach((x, i) => (V.a['x' + (i + 1)] = x));
    g.neurons.forEach(n => {
      let z = P[n.bias];
      n.in.forEach(e => { z += P[e.id] * V.a[e.from]; });
      z = R(z);
      const a = n.act === 'linear' ? z : R(ACT[n.act].f(z));
      V.z[n.id] = z; V.a[n.id] = a;
    });
    const ys = targets(spec);
    let L = 0; g.outs.forEach((o, i) => { L += 0.5 * Math.pow(V.a[o.id] - ys[i], 2); });
    V.L = R(L);
    return V;
  }

  /* ------------------------------------------------------------ formatting helpers (TeX) */

  const trim = x => { const s = String(Number((+x).toFixed(6))); return s === '-0' ? '0' : s; };
  const tn = x => (x < 0 ? `(${trim(x)})` : trim(x));                 // number, parenthesised when negative
  const dfrac = v => `\\dfrac{\\partial L}{\\partial ${v}}`;
  const dslash = v => `\\partial L/\\partial ${v}`;          // the compact form, used in chips

  /* ------------------------------------------------------------ the generator */

  function generate(spec) {
    const dp = spec.dp === undefined ? 3 : spec.dp;
    const R = rounder(dp);
    const g = buildGraph(spec);
    const P0 = initialParams(spec, g);
    const ys = targets(spec);
    const V = {};
    const steps = [];
    spec.inputs.forEach((x, i) => (V['x' + (i + 1)] = x));
    ys.forEach((y, i) => (V[ys.length === 1 ? 'y' : 'y' + (i + 1)] = y));
    Object.assign(V, P0);
    V.lr = spec.lr;

    const yKey = i => (ys.length === 1 ? 'y' : 'y' + (i + 1));
    const aKey = id => (id.startsWith('x') ? id : 'a:' + id);
    const isLinear = n => n.act === 'linear';
    const deltaKey = n => (isLinear(n) ? 'da:' + n.id : 'dz:' + n.id);       // the "∂L/∂z" of a neuron
    const symOf = (key, inline) => {
      const D = inline ? dslash : dfrac;
      let m;
      if ((m = /^x(\d+)$/.exec(key))) return `x_{${m[1]}}`;
      if (key === 'y') return 'y';
      if ((m = /^y(\d+)$/.exec(key))) return `y_{${m[1]}}`;
      if ((m = /^([wb])(\d+)$/.exec(key))) return `${m[1]}_{${m[2]}}`;
      if ((m = /^n([wb])(\d+)$/.exec(key))) return `${m[1]}_{${m[2]}}^{\\text{new}}`;
      if ((m = /^g([wb])(\d+)$/.exec(key))) return D(`${m[1]}_{${m[2]}}`);
      if (key === 'lr') return '\\eta';
      if (key === 'L') return 'L';
      const [k, id] = key.split(':'); const n = g.byId[id];
      if (k === 'z') return n.sym.z;
      if (k === 'a') return n.sym.a;
      if (k === 'da') return D(n.sym.a);
      if (k === 'dz') return D(n.sym.z);
      return key;
    };
    const deltaSym = n => symOf(deltaKey(n));
    const needs = keys => keys.filter(k => k in V);

    const push = s => {
      s.n = steps.length + 1;
      s.symbol = s.symbol || symOf(s.key);
      s.needs = needs(s.needs || []);
      V[s.key] = s.answer;
      steps.push(s);
      return s;
    };

    /* ---------------- forward */
    g.neurons.forEach(n => {
      const srcs = n.in.map(e => e);
      const sumTex = srcs.map(e => `${symOf(e.id)}\\,${symOf(aKey(e.from))}`).join(' + ') + ` + ${symOf(n.bias)}`;
      const numTex = srcs.map(e => `${tn(V[e.id])}\\cdot ${tn(V[aKey(e.from)] === undefined ? 0 : V[aKey(e.from)])}`).join(' + ') + ` + ${tn(V[n.bias])}`;
      let z = V[n.bias]; srcs.forEach(e => { z += V[e.id] * V[aKey(e.from)]; });
      const zr = R(z);
      const needsZ = [...srcs.map(e => e.id), ...srcs.map(e => aKey(e.from)), n.bias];
      if (isLinear(n)) {
        push({
          phase: 'forward', kind: 'out', key: 'a:' + n.id, node: n.id, group: 'fwd',
          title: n.kind === 'output' ? `Prediction ${n.label}` : `Weighted sum into ${n.label}`,
          tex: `${n.sym.a} = ${sumTex}`, subst: `${n.sym.a} = ${numTex}`, answer: zr, needs: needsZ,
          why: 'Scale every input by its weight, add them up, then add the bias. A linear neuron passes that straight out.',
          traps: [
            { v: R(zr - V[n.bias]), msg: 'Looks like the bias is missing. It is added once, at the end.' },
            { v: -zr, msg: 'The sign is flipped. Re-check each product before adding.' },
          ],
        });
        return;
      }
      push({
        phase: 'forward', kind: 'z', key: 'z:' + n.id, node: n.id, group: 'fwd',
        title: `Weighted sum into ${n.label}`,
        tex: `${n.sym.z} = ${sumTex}`, subst: `${n.sym.z} = ${numTex}`, answer: zr, needs: needsZ,
        why: 'Scale every input by its weight, add them up, then add the bias.',
        traps: [
          { v: R(zr - V[n.bias]), msg: 'Looks like the bias is missing. It is added once, at the end.' },
          { v: -zr, msg: 'The sign is flipped. Re-check each product before adding.' },
        ],
      });
      const fz = V['z:' + n.id], af = ACT[n.act].f(fz), ar = R(af);
      const texA = n.act === 'sigmoid' ? `${n.sym.a} = \\sigma(${n.sym.z}) = \\dfrac{1}{1+e^{-${n.sym.z}}}`
        : n.act === 'tanh' ? `${n.sym.a} = \\tanh(${n.sym.z})` : `${n.sym.a} = \\max(0,\\,${n.sym.z})`;
      const texAn = n.act === 'sigmoid' ? `${n.sym.a} = \\dfrac{1}{1+e^{-${tn(fz)}}}`
        : n.act === 'tanh' ? `${n.sym.a} = \\tanh(${trim(fz)})` : `${n.sym.a} = \\max(0,\\,${trim(fz)})`;
      const aTraps = [{ v: fz, msg: 'That is z itself. Apply the activation to it.' }];
      if (n.act === 'sigmoid') aTraps.push({ v: R(1 - ar), msg: 'That is 1 − σ(z). The activation is σ(z) itself.' }, { v: R(1 / (1 + Math.exp(fz))), msg: 'The exponent has the wrong sign: it is e^(−z).' });
      if (n.act === 'relu' && fz < 0) aTraps.push({ v: fz, msg: 'ReLU clamps negative numbers to 0.' });
      push({
        phase: 'forward', kind: 'a', key: 'a:' + n.id, node: n.id, group: 'fwd',
        title: n.act === 'sigmoid' ? `Squash ${n.label} with σ` : n.act === 'tanh' ? `Squash ${n.label} with tanh` : `Fire ${n.label} (ReLU)`,
        tex: texA, subst: texAn, answer: ar, needs: ['z:' + n.id],
        why: n.act === 'sigmoid' ? 'σ squashes any number into the range 0 to 1.' : n.act === 'tanh' ? 'tanh squashes any number into the range −1 to 1.' : 'ReLU keeps positive numbers and turns negative ones into 0.',
        traps: aTraps,
      });
    });

    /* ---------------- loss */
    {
      let L = 0; g.outs.forEach((o, i) => { L += 0.5 * Math.pow(V['a:' + o.id] - ys[i], 2); });
      const terms = g.outs.map((o, i) => `(${o.sym.a} - ${ys.length === 1 ? 'y' : 'y_{' + (i + 1) + '}'})^2`);
      const nums = g.outs.map((o, i) => `(${trim(V['a:' + o.id])} - ${tn(ys[i])})^2`);
      const texL = ys.length === 1 ? `L = \\tfrac12\\,${terms[0]}` : `L = \\tfrac12\\left[${terms.join(' + ')}\\right]`;
      const numL = ys.length === 1 ? `L = \\tfrac12\\,${nums[0]}` : `L = \\tfrac12\\left[${nums.join(' + ')}\\right]`;
      const Lr = R(L);
      push({
        phase: 'loss', kind: 'loss', key: 'L', node: 'L', group: 'loss',
        title: 'Loss: how wrong is the prediction?', tex: texL, subst: numL, answer: Lr,
        needs: [...g.outs.map(o => 'a:' + o.id), ...ys.map((_, i) => yKey(i))],
        why: 'Half the squared error. The ½ cancels the 2 when we differentiate.',
        traps: [
          { v: R(2 * Lr), msg: 'Forgot the ½ in front.' },
          { v: R(Math.sqrt(2 * Lr)), msg: 'Remember to square the error, and keep the ½.' },
        ],
      });
    }

    /* ---------------- backward, output layer first */
    const layersRev = [];
    for (let l = g.layers; l >= 1; l--) layersRev.push(g.neurons.filter(n => n.layer === l));
    layersRev.forEach(layer => {
      layer.forEach(n => {
        const last = n.kind === 'output';
        const oi = last ? g.outs.indexOf(n) : -1;
        /* gradient arriving at the neuron's output a */
        if (last) {
          const da = R(V['a:' + n.id] - ys[oi]);
          const yk = yKey(oi), ysym = symOf(yk);
          push({
            phase: 'backward', kind: 'da', key: 'da:' + n.id, node: n.id, group: 'bw-out',
            title: ys.length === 1 ? 'Start at the end: how the loss reacts to ŷ' : `Start at the end: how the loss reacts to ${n.label}`,
            tex: `${dfrac(n.sym.a)} = ${n.sym.a} - ${ysym}`, subst: `${dfrac(n.sym.a)} = ${trim(V['a:' + n.id])} - ${tn(ys[oi])}`, answer: da,
            needs: ['a:' + n.id, yk],
            why: 'The derivative of ½(ŷ − y)² with respect to ŷ is ŷ − y.',
            traps: [{ v: -da, msg: 'Sign flipped. It is prediction minus target, not target minus prediction.' }],
          });
        } else {
          const cons = g.neurons.filter(c => c.in.some(e => e.from === n.id));
          const parts = cons.map(c => ({ e: c.in.find(e => e.from === n.id), c }));
          const da = R(parts.reduce((s, p) => s + V[p.e.id] * V[deltaKey(p.c)], 0));
          push({
            phase: 'backward', kind: 'da', key: 'da:' + n.id, node: n.id, group: 'bw-' + n.layer,
            title: parts.length > 1 ? `Gradient reaching ${n.label}: add up every path` : `Gradient reaching ${n.label}`,
            tex: `${dfrac(n.sym.a)} = ${parts.map(p => `${symOf(p.e.id)}\\,${deltaSym(p.c)}`).join(' + ')}`,
            subst: `${dfrac(n.sym.a)} = ${parts.map(p => `${tn(V[p.e.id])}\\cdot ${tn(V[deltaKey(p.c)])}`).join(' + ')}`,
            answer: da,
            needs: [...parts.map(p => p.e.id), ...parts.map(p => deltaKey(p.c))],
            why: parts.length > 1 ? 'Every path out of this neuron contributes: weight × the gradient at the neuron it feeds. Add the contributions.' : 'Pass the downstream gradient back along the weight that carried the signal forward.',
            traps: [
              parts.length > 1 ? { v: R(V[parts[0].e.id] * V[deltaKey(parts[0].c)]), msg: 'Only one path counted. Each outgoing weight adds its own contribution.' } : null,
              { v: R(parts.reduce((s, p) => s + V[deltaKey(p.c)], 0)), msg: 'The weights are missing. Multiply each downstream gradient by the weight that carried it.' },
            ].filter(Boolean),
          });
        }
        /* through the activation */
        if (!isLinear(n)) {
          const da = V['da:' + n.id], z = V['z:' + n.id], a = V['a:' + n.id];
          const dz = R(da * ACT[n.act].d(z, a));
          const slopeTex = n.act === 'sigmoid' ? `${n.sym.a}(1-${n.sym.a})` : n.act === 'tanh' ? `1-${n.sym.a}^2` : `\\mathbf{1}[${n.sym.z}>0]`;
          const slopeNum = n.act === 'sigmoid' ? `${trim(a)}\\,(1-${trim(a)})` : n.act === 'tanh' ? `(1-${tn(a)}^2)` : `\\mathbf{1}[${trim(z)}>0]`;
          const tr = [{ v: da, msg: 'Forgot the activation\'s slope. Multiply by it.' }];
          if (n.act === 'sigmoid') tr.push({ v: R(da * a), msg: 'The slope of σ is a(1 − a), not just a.' });
          if (n.act === 'relu') tr.push({ v: z > 0 ? 0 : da, msg: z > 0 ? 'z is positive, so ReLU passes the gradient through unchanged.' : 'z is not positive: ReLU is flat there, so no gradient gets through.' });
          push({
            phase: 'backward', kind: 'dz', key: 'dz:' + n.id, node: n.id, group: 'bw-' + n.layer,
            title: `Back through ${n.label}'s activation`,
            tex: `${dfrac(n.sym.z)} = ${dfrac(n.sym.a)}\\cdot ${slopeTex}`,
            subst: `${dfrac(n.sym.z)} = ${tn(da)}\\cdot ${slopeNum}`, answer: dz,
            needs: ['da:' + n.id, n.act === 'relu' ? 'z:' + n.id : 'a:' + n.id],
            why: n.act === 'relu' ? 'ReLU has slope 1 where z > 0 and slope 0 elsewhere. A neuron with z ≤ 0 is "dead": no gradient flows through it.' : 'Chain rule: multiply by the slope of the activation at this point.',
            traps: tr,
          });
        }
        /* edges into the neuron, then the bias */
        const delta = V[deltaKey(n)];
        const dSym = deltaSym(n);
        n.in.forEach(e => {
          const aSrc = V[aKey(e.from)];
          const dw = R(delta * aSrc);
          const tr = [{ v: delta, msg: 'Forgot to multiply by the value that flowed along this edge.' }];
          if (V[e.id] !== aSrc) tr.push({ v: R(delta * V[e.id]), msg: 'That used the weight. A weight\'s gradient uses the input value that went through it.' });
          const other = n.in.find(o => o !== e && V[aKey(o.from)] !== aSrc);
          if (other) tr.push({ v: R(delta * V[aKey(other.from)]), msg: `That used the other input (${symOf(aKey(other.from)).replace(/\\,/g, '')}). Use the one this weight multiplies.` });
          push({
            phase: 'backward', kind: 'dw', key: 'gw' + e.k, edge: e.id, node: n.id, group: 'dw-' + n.id,
            title: `Gradient of weight ${'w' + sub(e.k)}`,
            tex: `${dfrac(`w_{${e.k}}`)} = ${dSym}\\cdot ${symOf(aKey(e.from))}`,
            subst: `${dfrac(`w_{${e.k}}`)} = ${tn(delta)}\\cdot ${tn(aSrc)}`, answer: dw,
            needs: [deltaKey(n), aKey(e.from)],
            why: 'A weight\'s gradient is the gradient at the neuron it feeds, times the value that came in along it.',
            traps: tr,
          });
        });
        const bi = n.bias.slice(1);
        push({
          phase: 'backward', kind: 'db', key: 'gb' + bi, edge: n.bias, node: n.id, group: 'dw-' + n.id,
          title: `Gradient of bias ${'b' + sub(bi)}`,
          tex: `${dfrac(`b_{${bi}}`)} = ${dSym}`, subst: `${dfrac(`b_{${bi}}`)} = ${tn(delta)}`, answer: R(delta),
          needs: [deltaKey(n)],
          why: 'A bias is a weight on a constant input of 1, so its gradient is just the neuron\'s gradient.',
          traps: [{ v: -R(delta), msg: 'Sign flipped. Copy the neuron\'s gradient as it is.' }],
        });
      });
    });

    /* ---------------- update */
    const lr = spec.lr;
    /* all the weights first, then all the biases: runs of the same kind of update (and what autofill covers) */
    const params = Object.keys(P0).sort((a, b) => (a[0] === b[0] ? +a.slice(1) - +b.slice(1) : a[0] === 'w' ? -1 : 1));
    params.forEach(p => {
      const isW = p[0] === 'w';
      const idx = p.slice(1), gk = (isW ? 'gw' : 'gb') + idx;
      const nv = R(V[p] - lr * V[gk]);
      const gradAscent = R(V[p] + lr * V[gk]);
      push({
        phase: 'update', kind: 'upd', key: 'n' + p, edge: p, group: isW ? 'upd-w' : 'upd-b',
        title: `New value of ${p[0] + sub(idx)}`,
        tex: `${p[0]}_{${idx}}^{\\text{new}} = ${p[0]}_{${idx}} - \\eta\\,${dfrac(`${p[0]}_{${idx}}`)}`,
        subst: `${p[0]}_{${idx}}^{\\text{new}} = ${trim(V[p])} - ${trim(lr)}\\cdot ${tn(V[gk])}`, answer: nv,
        needs: [p, 'lr', gk],
        why: 'Step against the gradient: new = old − learning rate × gradient.',
        traps: [
          { v: gradAscent, msg: 'That steps uphill (gradient ascent). The update subtracts η × gradient.' },
          { v: R(V[p] - V[gk]), msg: 'The learning rate η is missing. Scale the gradient by it first.' },
        ],
      });
    });

    /* clean traps: drop ones equal to the answer, duplicates and non-finite */
    steps.forEach(s => {
      const tol = tolerance(s.answer, dp), seen = [];
      s.traps = (s.traps || []).filter(t => {
        if (!isFinite(t.v)) return false;
        if (Math.abs(t.v - s.answer) <= tol) return false;
        if (seen.some(x => Math.abs(x - t.v) <= tol)) return false;
        seen.push(t.v); return true;
      });
    });

    /* after: new parameters, forward again */
    const Pn = {}; params.forEach(p => (Pn[p] = V['n' + p]));
    const before = evaluate(spec, P0, dp), after = evaluate(spec, Pn, dp);

    return { spec, dp, graph: g, steps, values: V, symOf, deltaKey, before, after, params: P0, paramsAfter: Pn, ACT };
  }

  /* how close a typed answer has to be */
  function tolerance(answer, dp) {
    const base = dp == null ? 1e-6 : 2 * Math.pow(10, -dp);
    return Math.max(base, 0.004 * Math.abs(answer));
  }

  const BP = { ACT, generate, evaluate, buildGraph, tolerance, rounder, initialParams, sub };
  if (typeof module !== 'undefined' && module.exports) module.exports = BP; else root.BP = BP;
})(typeof window !== 'undefined' ? window : globalThis);
