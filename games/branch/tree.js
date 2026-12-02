/* Branch Out: the tree engine. Pure logic, no DOM.
   Points are {x, y, c} with c = 0 (class A) or 1 (class B). A node is
   { id, b: {x0, x1, y0, y1}, split: null | {axis, t}, left, right, n: [nA, nB], label }.
   Splits send x <= t (or y <= t) to the left child. */
(function (root) {
  'use strict';

  const gini = (a, b) => { const n = a + b; return n ? 1 - (a / n) * (a / n) - (b / n) * (b / n) : 0; };
  const counts = pts => { let a = 0, b = 0; for (const p of pts) (p.c ? b++ : a++); return [a, b]; };
  const majority = n => (n[1] > n[0] ? 1 : 0);

  let uid = 1;
  const makeNode = (b, pts) => { const n = counts(pts); return { id: uid++, b, split: null, left: null, right: null, n, label: majority(n) }; };
  const newTree = (pts, b) => makeNode(b || { x0: -3, x1: 3, y0: -3, y1: 3 }, pts);

  const inside = (node, p) => p.x >= node.b.x0 && p.x <= node.b.x1 && p.y >= node.b.y0 && p.y <= node.b.y1;

  /* points that reach `node`, given the tree above it */
  function route(tree, pts) {
    const out = new Map();
    (function go(node, ps) {
      out.set(node.id, ps);
      if (!node.split) return;
      const k = node.split.axis, t = node.split.t;
      go(node.left, ps.filter(p => p[k] <= t));
      go(node.right, ps.filter(p => p[k] > t));
    })(tree, pts);
    return out;
  }

  function findLeafAt(tree, x, y) {
    let node = tree;
    while (node.split) node = (node.split.axis === 'x' ? x : y) <= node.split.t ? node.left : node.right;
    return node;
  }

  /* candidate thresholds: midpoints between neighbouring distinct values of the points in the node */
  function candidates(pts, axis) {
    const v = [...new Set(pts.map(p => p[axis]))].sort((a, b) => a - b), out = [];
    for (let i = 1; i < v.length; i++) out.push((v[i - 1] + v[i]) / 2);
    return out;
  }

  function evalSplit(pts, axis, t) {
    let la = 0, lb = 0, ra = 0, rb = 0;
    for (const p of pts) { if (p[axis] <= t) (p.c ? lb++ : la++); else (p.c ? rb++ : ra++); }
    const n = pts.length, parent = gini(la + ra, lb + rb), gl = gini(la, lb), gr = gini(ra, rb);
    const weighted = n ? ((la + lb) / n) * gl + ((ra + rb) / n) * gr : 0;
    return { axis, t, left: [la, lb], right: [ra, rb], parent, gl, gr, weighted, gain: parent - weighted };
  }

  function bestSplit(pts) {
    let best = null;
    for (const axis of ['x', 'y']) for (const t of candidates(pts, axis)) {
      const s = evalSplit(pts, axis, t);
      if (!best || s.gain > best.gain + 1e-12) best = s;
    }
    return best;
  }

  function applySplit(tree, node, pts, axis, t) {
    const b = node.b, lb = Object.assign({}, b), rb = Object.assign({}, b);
    if (axis === 'x') { lb.x1 = t; rb.x0 = t; } else { lb.y1 = t; rb.y0 = t; }
    const l = pts.filter(p => p[axis] <= t), r = pts.filter(p => p[axis] > t);
    node.split = { axis, t };
    node.left = makeNode(lb, l); node.right = makeNode(rb, r);
    return node;
  }

  const leaves = tree => (tree.split ? leaves(tree.left).concat(leaves(tree.right)) : [tree]);
  const nodes = tree => (tree.split ? [tree].concat(nodes(tree.left), nodes(tree.right)) : [tree]);
  const prune = node => { node.split = null; node.left = node.right = null; };

  function predict(tree, p) { return findLeafAt(tree, p.x, p.y).label; }
  function accuracy(tree, pts) { if (!pts.length) return 0; let ok = 0; for (const p of pts) if (predict(tree, p) === p.c) ok++; return ok / pts.length; }
  function weightedGini(tree, pts) {
    const r = route(tree, pts); let g = 0;
    for (const l of leaves(tree)) { const ps = r.get(l.id) || [], n = counts(ps); g += (ps.length / pts.length) * gini(n[0], n[1]); }
    return g;
  }

  const clone = t => JSON.parse(JSON.stringify(t));

  /* refresh counts/labels of every node from the training points (after splits or prunes) */
  function refresh(tree, pts) {
    const r = route(tree, pts);
    for (const nd of nodes(tree)) { nd.n = counts(r.get(nd.id) || []); nd.label = majority(nd.n); }
    return tree;
  }

  /* the greedy best-first tree with a leaf budget (what a CART implementation would do) */
  function greedy(pts, maxLeaves, b) {
    const tree = newTree(pts, b); const history = [clone(tree)];
    while (leaves(tree).length < maxLeaves) {
      const r = route(tree, pts); let pick = null;
      for (const l of leaves(tree)) { const ps = r.get(l.id) || []; if (counts(ps)[0] && counts(ps)[1]) { const s = bestSplit(ps); if (s && s.gain > 1e-9 && (!pick || s.gain * ps.length > pick.s.gain * pick.n)) pick = { l, s, ps, n: ps.length }; } }
      if (!pick) break;
      applySplit(tree, pick.l, pick.ps, pick.s.axis, pick.s.t);
      history.push(clone(tree));
    }
    return { tree, history };
  }

  const API = { gini, counts, majority, newTree, route, findLeafAt, candidates, evalSplit, bestSplit, applySplit, leaves, nodes, prune, predict, accuracy, weightedGini, clone, refresh, greedy, inside };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TR = API;
})(typeof window !== 'undefined' ? window : globalThis);
