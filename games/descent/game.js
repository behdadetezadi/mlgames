/* Roll Downhill: the interface. */
(function () {
  'use strict';
  const { $, $$, el, esc, clamp } = PAI, E = window.DE, A = window.DE_LEVELS, LEVELS = A.LEVELS;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.append(n); return n; };
  const txt = (s, attrs, parent) => { const n = sv('text', attrs, parent); n.textContent = s; return n; };

  const D = {}; ['plot', 'ground', 'plotBox', 'inspect', 'fit', 'fitCap', 'fitSvg', 'hist', 'histBox', 'say', 'lr', 'lrOut', 'lrUp', 'lrDown', 'tried', 'lvLr', 'lvBeta', 'beta', 'betaOut', 'segPick', 'segScale', 'segBatch', 'segDecay', 'btnHint', 'btnStep', 'btnReset', 'btnRoll', 'rollLbl', 'btnTest', 'testLbl'].forEach(k => (D[k] = $('#' + k)));

  const M = { l: 44, t: 16, size: 576 };
  const S = { lv: null, set: null, m: null, box: null, start: null, pos: null, moved: false, run: null, prev: null, runs: 0, tests: 0, hints: 0, did: {}, tried: {}, rolling: 0, verdict: null };
  const L = {}, SMALL = window.matchMedia('(max-width: 760px), (max-aspect-ratio: 1 / 1), (max-height: 480px)');
  let shell;

  const X = x => M.l + (x - S.box.x0) / (S.box.x1 - S.box.x0) * M.size, Y = y => M.t + (S.box.y1 - y) / (S.box.y1 - S.box.y0) * M.size;
  const world = (px, py) => [S.box.x0 + (px - M.l) / M.size * (S.box.x1 - S.box.x0), S.box.y1 - (py - M.t) / M.size * (S.box.y1 - S.box.y0)];
  const curve = () => S.lv.view === 'curve';
  const P = () => S.m.p;
  const place = (w, Lw) => (curve() ? [X(w[0]), Y(Lw == null ? P().f(w) : Lw)] : [X(w[0]), Y(w[1])]);

  /* ------------------------------------------------------------ numbers */

  /* enough digits to see the number move, whatever its size */
  const num = (v, d) => {
    if (!isFinite(v)) return '∞';
    const a = Math.abs(v); let s;
    if (a >= 1e7) { const e = Math.floor(Math.log10(a)); s = `${(v / 10 ** e).toFixed(1)}e${e}`; }
    else if (a >= 1e4) s = Math.round(v).toLocaleString('en-GB');
    else if (d != null && (a >= 0.5 * 10 ** -d || a === 0)) s = v.toFixed(d);
    else s = a === 0 ? '0' : a >= 1000 ? v.toFixed(0) : a >= 100 ? v.toFixed(1) : a >= 0.1 ? v.toFixed(2) : a >= 0.01 ? v.toFixed(3) : a >= 0.001 ? v.toFixed(4) : v.toExponential(1).replace('e-', 'e-');
    return (/^-0\.?0*$/.test(s) ? s.slice(1) : s).replace('-', '−');
  };
  const lrText = v => (v >= 0.001 ? String(v) : v.toExponential(0).replace('-', '−'));
  const lossT = v => (S.lv.linear ? num(v, 1) : num(v, S.lv.dp || 2));
  const neg = v => (v < 0 ? `(${num(v)})` : num(v));
  const WN = () => (curve() ? ['w'] : S.lv.id === 3 ? ['w', 'b'] : S.lv.id === 5 ? ['east', 'north'] : ['w₁', 'w₂']);

  /* ------------------------------------------------------------ the ground */

  const lerpC = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const LOW = [40, 178, 214], MID = [17, 84, 130], HIGH = [10, 30, 56];
  const shade = t => (t < 0.35 ? lerpC(LOW, MID, t / 0.35) : lerpC(MID, HIGH, (t - 0.35) / 0.65));

  function paintGround() {
    const n = D.ground.width, c = D.ground.getContext('2d'); c.clearRect(0, 0, n, n);
    if (curve()) return;
    const z = E.heights(P().f, { x0: S.box.x0, x1: S.box.x1, y0: S.box.y1, y1: S.box.y0 }, n), img = c.createImageData(n, n);
    let lo = Infinity, hi = -Infinity; for (const v of z) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (P().min) lo = P().min.L;
    for (let i = 0; i < z.length; i++) { const t = Math.pow(clamp((z[i] - lo) / (hi - lo), 0, 1), S.lv.linear ? 0.85 : 0.42), k = shade(t); img.data[i * 4] = k[0]; img.data[i * 4 + 1] = k[1]; img.data[i * 4 + 2] = k[2]; img.data[i * 4 + 3] = 255; }
    c.putImageData(img, 0, 0);
  }

  /* the ring where a bowl is e above its bottom: an ellipse, drawn exactly */
  function ellipse(e, attrs) {
    const H = P().H, m = P().min.w, ev = E.eig(H), th = Math.abs(H[0][1]) < 1e-12 ? (H[0][0] >= H[1][1] ? 0 : Math.PI / 2) : Math.atan2(ev[0] - H[0][0], H[0][1]);
    const a = Math.sqrt(2 * e / ev[0]), b = Math.sqrt(2 * e / ev[1]), kx = M.size / (S.box.x1 - S.box.x0);
    sv('ellipse', Object.assign({ cx: X(m[0]), cy: Y(m[1]), rx: a * kx, ry: b * kx, transform: `rotate(${-th * 180 / Math.PI} ${X(m[0])} ${Y(m[1])})` }, attrs), L.rings);
  }

  const goalLoss = () => (S.lv.goal.L != null ? S.lv.goal.L : null);

  function buildPlot() {
    const svg = D.plot; svg.textContent = '';
    const defs = sv('defs', null, svg);
    defs.innerHTML = `<clipPath id="cp"><rect x="${M.l}" y="${M.t}" width="${M.size}" height="${M.size}"/></clipPath><linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00a6d6" stop-opacity=".05"/><stop offset="1" stop-color="#00a6d6" stop-opacity=".3"/></linearGradient>`;
    ['rings', 'old', 'trail', 'marks', 'next', 'ball'].forEach(k => (L[k] = sv('g', { 'clip-path': 'url(#cp)' }, svg)));
    L.axes = sv('g', null, svg);
    const b = S.box, ax = S.axes, ticks = (lo, hi) => { const raw = (hi - lo) / 6, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw); const o = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-6; v += st) o.push(Math.abs(v) < st * 1e-6 ? 0 : v); return o; };
    const tt = v => (Math.abs(v) >= 1 || v === 0 ? String(+v.toFixed(1)) : String(+v.toPrecision(2))).replace('-', '−');
    ticks(b.x0, b.x1).forEach(v => { sv('line', { class: 'grid-line', x1: X(v), x2: X(v), y1: M.t, y2: M.t + M.size }, L.axes); txt(tt(v), { class: 'axis-t', x: X(v), y: M.t + M.size + 17, 'text-anchor': 'middle' }, L.axes); });
    ticks(Math.max(b.y0, curve() ? 0 : -1e9), b.y1).forEach(v => { sv('line', { class: 'grid-line', y1: Y(v), y2: Y(v), x1: M.l, x2: M.l + M.size }, L.axes); txt(SMALL.matches ? tt(v).replace(/0\.(?=\d)/, '.') : tt(v), { class: 'axis-t', x: M.l - 7, y: Y(v) + 4, 'text-anchor': 'end' }, L.axes); });
    sv('rect', { class: 'frame', x: M.l, y: M.t, width: M.size, height: M.size }, L.axes);
    txt(ax.x, { class: 'axis-n', x: M.l + M.size / 2, y: 632, 'text-anchor': 'middle' }, L.axes);
    /* on a phone the name of the upright axis moves inside the frame, so the numbers get the whole margin */
    if (SMALL.matches) txt(ax.y, { class: 'axis-n axis-n--in', x: M.l + 12, y: M.t + 28 }, L.axes);
    else txt(ax.y, { class: 'axis-n', x: 12, y: M.t + M.size / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${M.t + M.size / 2})` }, L.axes);

    if (curve()) {
      const pts = []; for (let i = 0; i <= 160; i++) { const x = b.x0 + (b.x1 - b.x0) * i / 160; pts.push(`${X(x).toFixed(1)} ${Y(P().f([x])).toFixed(1)}`); }
      sv('path', { d: `M${pts.join(' L')} L${M.l + M.size} ${M.t + M.size} L${M.l} ${M.t + M.size} Z`, fill: 'url(#under)' }, L.rings);
      sv('path', { class: 'hill-glow', d: 'M' + pts.join(' L') }, L.rings); sv('path', { class: 'hill', d: 'M' + pts.join(' L') }, L.rings);
      const [fx, fy] = place(P().min.w); sv('line', { class: 'goalpost', x1: fx, x2: fx, y1: fy, y2: fy - 74 }, L.rings); sv('path', { class: 'goalflag', d: `M${fx} ${fy - 74} l26 9 l-26 9 Z` }, L.rings);
      txt('the bottom', { class: 't-lab t-lab--ok', x: fx, y: fy + 24, 'text-anchor': 'middle' }, L.rings);
    } else if (P().H) {
      const cor = Math.max(...[[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(P().f)) - P().min.L;
      for (let i = 1; i <= 13; i++) ellipse(cor * Math.pow(i / 13, 2.6), { class: 'ring' });
      if (goalLoss() != null) ellipse(goalLoss() - P().min.L, { class: 'ring ring--goal' });
    } else {
      const n = 121, z = E.heights(P().f, b, n), seg = lev => E.isoline(z, n, lev).map(s => `M${X(b.x0 + s[0] * (b.x1 - b.x0) / (n - 1)).toFixed(1)} ${Y(b.y0 + s[1] * (b.y1 - b.y0) / (n - 1)).toFixed(1)}L${X(b.x0 + s[2] * (b.x1 - b.x0) / (n - 1)).toFixed(1)} ${Y(b.y0 + s[3] * (b.y1 - b.y0) / (n - 1)).toFixed(1)}`).join('');
      for (let v = -9; v <= 1; v += 0.75) sv('path', { class: 'ring', d: seg(v) }, L.rings);
      sv('path', { class: 'ring', style: 'stroke:#6cc24a;stroke-width:2.4', d: seg(goalLoss()) }, L.rings);
      const zn = S.lv.zone; sv('rect', { class: 'zone', x: X(zn.x0), y: Y(zn.y1), width: X(zn.x1) - X(zn.x0), height: Y(zn.y0) - Y(zn.y1) }, L.rings);
      txt('drag the start in here', { class: 't-lab t-lab--dim', x: X(zn.x0) + 12, y: M.t + M.size - 14 }, L.rings);
    }
    L.halo = null;
  }

  /* keep a point inside the frame; says whether it had to be moved */
  const hold = ([x, y]) => { const a = clamp(x, M.l + 9, M.l + M.size - 9), b = clamp(y, M.t + 9, M.t + M.size - 9); return [a, b, a !== x || b !== y]; };

  const pathPts = path => path.map(q => place(q.w, q.L)).map(p => [clamp(p[0], -4000, 5000), clamp(p[1], -4000, 5000)]);
  /* on a curve the ball hops: an arc between two spots. On a map it slides in a straight line. */
  function trailD(pts) { return pts.map((p, i) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; if (!curve()) return `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const q = pts[i - 1]; return `Q${((p[0] + q[0]) / 2).toFixed(1)} ${(Math.min(p[1], q[1]) - 22 - Math.abs(p[0] - q[0]) * 0.18).toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join(' '); }

  function drawTrail(upTo) {
    L.old.textContent = ''; L.trail.textContent = ''; L.marks.textContent = '';
    if (S.prev && S.prev.sameMap === S.m.key) sv('path', { class: 'old', d: trailD(pathPts(S.prev.path)) }, L.old);
    const [sx, sy] = place(S.start);
    if (S.run) {
      const pts = pathPts(S.run.path.slice(0, upTo == null ? undefined : upTo + 1)), d = trailD(pts);
      if (pts.length > 1) { sv('path', { class: 'trail-glow', d }, L.trail); sv('path', { class: 'trail', d }, L.trail); }
      const g = sv('g', { class: 'tdots' }, L.trail); if (pts.length <= 70) pts.forEach((p, i) => { if (i) sv('circle', { cx: p[0], cy: p[1], r: 3.4 }, g); });
    }
    sv('path', { class: 'startmk', d: `M${sx} ${sy - 7} l7 7 l-7 7 l-7 -7 Z` }, L.marks);
    const [bx, by] = place(S.pos), left = !curve() && bx > sx && sx > M.l + 60;
    if (Math.hypot(bx - sx, by - sy) > 34) txt('start', { class: 't-lab t-lab--dim', x: sx + (left ? -12 : 12), y: sy - 8, 'text-anchor': left ? 'end' : 'start' }, L.marks);
  }

  function drawBall(at) {
    if (!L.halo) { L.ball.textContent = ''; L.g = sv('g', { class: 'ballg' }, L.ball); L.halo = sv('circle', { class: 'ball-halo', r: 19 }, L.g); L.dot = sv('circle', { class: 'ball', r: 9 }, L.g); L.gone = txt('', { class: 't-lab t-lab--hot' }, L.ball); }
    const [x, y, out] = hold(at || place(S.pos)); L.g.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
    L.gone.textContent = out ? 'off the map' : ''; L.gone.setAttribute('x', x > 320 ? x - 24 : x + 24); L.gone.setAttribute('y', clamp(y + 4, M.t + 30, M.t + M.size - 14)); L.gone.setAttribute('text-anchor', x > 320 ? 'end' : 'start');
  }

  /* where the next step would land, drawn before you take it */
  const nextFrom = () => {
    const g = P().g(S.pos), r = S.run && !S.moved ? S.run : null, o = r ? r.o : null, eta = r ? (o.decay ? o.lr * (1 - r.k / o.steps) : o.lr) : S.set.lr, beta = S.set.beta || 0;
    const v = g.map((q, i) => (r ? beta * r.v[i] : 0) + q); return { g, v, eta, carry: r && beta ? r.v.map(q => q * beta) : null, w: S.pos.map((q, i) => q - eta * v[i]) };
  };
  function drawNext() {
    L.next.textContent = ''; if (S.rolling) return;
    const n = nextFrom(), a = place(S.pos), b = place(n.w), over = S.run && E.done(S.run) && !S.moved;
    if (curve()) {
      const m = n.g[0], dx = 0.9 * (S.box.x1 - S.box.x0) / 11, y0 = P().f(S.pos), p = [X(S.pos[0] - dx), Y(y0 - m * dx)], q = [X(S.pos[0] + dx), Y(y0 + m * dx)], len = Math.hypot(q[0] - p[0], q[1] - p[1]), k = 104 / len;
      sv('line', { class: 'tangent', x1: a[0] + (p[0] - a[0]) * k, y1: a[1] + (p[1] - a[1]) * k, x2: a[0] + (q[0] - a[0]) * k, y2: a[1] + (q[1] - a[1]) * k }, L.next);
      const left = a[0] < 480; txt(`slope ${num(m, 2)}`, { class: 't-lab t-lab--hot', x: a[0] + (left ? 22 : -22), y: a[1] - 12, 'text-anchor': left ? 'start' : 'end' }, L.next);
    } else {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), gl = Math.hypot(n.v[0], n.v[1]);
      if (d < 40 && gl > 1e-9 && !over) { const ux = -n.v[0] / gl, uy = n.v[1] / gl, ex = a[0] + ux * 48, ey = a[1] + uy * 48; sv('path', { class: 'down', d: `M${a[0] + ux * 14} ${a[1] + uy * 14}L${ex} ${ey}M${ex - ux * 9 - uy * 6} ${ey - uy * 9 + ux * 6}L${ex} ${ey}L${ex - ux * 9 + uy * 6} ${ey - uy * 9 - ux * 6}` }, L.next); }
    }
    if (over || (S.lv.hand && !S.did.hand)) return;
    const g = hold(b); sv('path', { class: 'nextline', d: trailD([a, [clamp(b[0], -3000, 4000), clamp(b[1], -3000, 4000)]]) }, L.next);
    if (!g[2]) sv('circle', { class: 'ghost', cx: b[0], cy: b[1], r: 9 }, L.next);
  }

  /* ------------------------------------------------------------ the picture of the data beside the map */

  const F = { W: 420, H: 176, l: 34, r: 10, t: 12, b: 28 };
  function buildFit() {
    const k = S.lv.chart; D.fit.hidden = !k; S.fit = null; if (!k) return;
    const svg = D.fitSvg; svg.textContent = ''; const rows = k === 'line' ? S.m.rows : S.m.y.map(v => [v, v]);
    const xs = rows.map(r => r[0]), ys = rows.map(r => r[1]); let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (k === 'line') { x0 = 0.5; x1 = 7.5; y0 = 0; y1 = 26; }
    const fx = v => F.l + (v - x0) / (x1 - x0) * (F.W - F.l - F.r), fy = v => F.t + (y1 - v) / (y1 - y0) * (F.H - F.t - F.b);
    const cp = sv('clipPath', { id: 'cf' }, sv('defs', null, svg)); sv('rect', { x: F.l, y: F.t, width: F.W - F.l - F.r, height: F.H - F.t - F.b }, cp);
    const rnd = v => String(Math.round(v)); [y0, (y0 + y1) / 2, y1].forEach(v => { sv('line', { x1: F.l, x2: F.W - F.r, y1: fy(v), y2: fy(v), stroke: 'rgba(170,195,225,.13)' }, svg); txt(rnd(v), { x: F.l - 6, y: fy(v) + 4, 'text-anchor': 'end' }, svg); });
    const g = sv('g', { 'clip-path': 'url(#cf)' }, svg); S.fit = { fx, fy, x0, x1, y0, y1, k };
    if (k === 'line') {
      D.fitCap.textContent = 'Your line through 24 rides';
      [2, 4, 6].forEach(v => txt(v + ' km', { x: fx(v), y: F.H - 10, 'text-anchor': 'middle' }, svg)); txt('€', { x: F.l + 6, y: F.t + 10 }, svg);
      S.fit.err = rows.map(r => sv('line', { class: 'fe', x1: fx(r[0]), x2: fx(r[0]), y1: fy(r[1]) }, g)); S.fit.line = sv('line', { class: 'fl', x1: fx(x0), x2: fx(x1) }, g);
      rows.forEach(r => sv('circle', { class: 'fd', cx: fx(r[0]), cy: fy(r[1]), r: 4 }, g));
      S.fit.h = [1.2, 6.8].map((x, i) => { const c = sv('circle', { class: 'fh', r: 8, cx: fx(x), 'data-h': i }, svg); c._x = x; return c; });
      svg.setAttribute('aria-label', 'The rides, with the line that the ball stands for. Drag its ends to move the ball.');
    } else {
      D.fitCap.textContent = S.lv.id === 7 ? 'Predicted (up) against real mpg (across)' : 'Predicted (up) against real price (across)';
      [x0, (x0 + x1) / 2, x1].forEach((v, i) => txt(rnd(v), { x: fx(v), y: F.H - 10, 'text-anchor': i === 2 ? 'end' : i ? 'middle' : 'start' }, svg));
      sv('line', { x1: fx(x0), y1: fy(y0), x2: fx(x1), y2: fy(y1), stroke: '#6cc24a', 'stroke-width': 2, 'stroke-dasharray': '6 5' }, g); txt('perfect', { x: fx(x1) - 8, y: fy(y1) + 30, 'text-anchor': 'end', style: 'fill:#6cc24a' }, svg);
      S.fit.dots = S.m.y.map(v => sv('circle', { class: 'fd', cx: fx(v), r: 3, opacity: 0.85 }, g));
      svg.setAttribute('aria-label', 'Predictions against real values. On the dashed line a prediction is exactly right.');
    }
  }
  function drawFit(w) {
    const f = S.fit; if (!f) return; const cl = v => clamp(v, -900, 1100);
    if (f.k === 'line') {
      const at = x => w[0] * (x - S.m.xm) + w[1];
      f.line.setAttribute('y1', cl(f.fy(at(f.x0)))); f.line.setAttribute('y2', cl(f.fy(at(f.x1))));
      S.m.rows.forEach((r, i) => f.err[i].setAttribute('y2', cl(f.fy(at(r[0]))))); f.h.forEach(h => h.setAttribute('cy', clamp(f.fy(at(h._x)), F.t, F.H - F.b)));
    } else S.m.X.forEach((r, i) => f.dots[i].setAttribute('cy', clamp(f.fy(P().predict(w, r)), F.t + 2, F.H - F.b - 2)));
  }

  /* ------------------------------------------------------------ numbers in the side panel */

  function renderStats(Lnow, k) {
    const lv = S.lv, L0 = P().f(S.start), g = goalLoss(), n = A.stepsFor(lv, S.set);
    if (lv.goal.rmse) {
      const e = E.rmse(P(), S.shown || S.pos, S.m.X, S.m.y), e0 = E.rmse(P(), [0, 0], S.m.X, S.m.y);
      shell.stat('#stat1', { label: 'Typical error', sub: 'on the 196 cars you can see', value: e > 999 ? '999+' : `${e.toFixed(1)} mpg`, frac: (e0 - e) / (e0 - lv.goal.rmse) * 0.85, goal: 0.85, state: e <= lv.goal.rmse ? 'ok' : '' });
    } else {
      const frac = !isFinite(Lnow) ? 0 : lv.linear ? (L0 - Lnow) / (L0 - g) : Math.log(L0 / Math.max(Lnow, 1e-12)) / Math.log(L0 / g);
      shell.stat('#stat1', { label: lv.linear ? 'Water depth' : 'Loss', sub: lv.linear ? 'goal: 8.8 m or more' : `goal: ${g} or less`, value: lv.linear ? num(-Lnow, 1) + ' m' : lossT(Lnow), frac: clamp(frac, 0, 1) * 0.85, goal: 0.85, state: Lnow <= g ? 'ok' : '' });
    }
    shell.stat('#stat2', { label: 'Steps', sub: lv.budget ? `${((k || 0) * S.set.batch).toLocaleString('en-GB')} of 1,200 readings` : lv.runs ? `run ${Math.min(lv.runs, S.runs + (S.run ? 0 : 1))} of ${lv.runs}` : `run ${S.runs + (S.run ? 0 : 1)}`, value: `${k || 0} / ${n}`, frac: (k || 0) / n });
  }

  const row = (h, cells, cls) => `<tr class="${cls || ''}"><th scope="row">${h}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  function calcHtml() {
    const n = nextFrom(), W = WN(), two = !curve(), eta = n.eta;
    const head = two ? row('', W.map(esc), 'is-head') : '';
    const used = S.run && !S.moved && S.lv.budget && S.set.batch < 240;
    let h = `<table class="calc">${head}${row('ball at', S.pos.map(v => num(v, 2)))}`;
    h += row(two ? (S.lv.id === 5 ? 'slope (gradient)' : used ? 'gradient, all readings' : 'gradient') : 'slope', n.g.map(v => `<b class="c-hot">${num(v)}</b>`));
    if (S.lv.momentum && S.set.beta) h += row(`+ β × last velocity`, (n.carry || [0, 0]).map(v => num(v)));
    if (two) h += row(`step = η × ${S.lv.momentum && S.set.beta ? 'velocity' : 'gradient'} <span class="c-warn">(η = ${lrText(eta < 0.001 || !S.set.decay ? eta : +eta.toFixed(3))})</span>`, n.v.map(v => num(eta * v)));
    else h += row('step = η × slope', [`<b class="c-warn">${lrText(eta)}</b> × ${neg(n.g[0])} = ${num(eta * n.g[0])}`]);
    h += two ? row('next = ball − step', n.w.map(v => `<b>${num(v, 2)}</b>`), 'is-new') : row('next w = w − step', [`${num(S.pos[0], 2)} − ${neg(eta * n.g[0])} = <b>${num(n.w[0], 2)}</b>`], 'is-new');
    return h + '</table>';
  }
  function gloss() {
    const lv = S.lv;
    if (lv.id === 1) return `Each step crosses <b>${Math.round(S.set.lr * 100)}%</b> of the distance to the bottom here${S.set.lr > 1 ? ', so it lands on the other side' : ''}.`;
    if (lv.id === 2) { const d = S.pos[0] - 6; return Math.abs(d) < 0.05 ? 'At the bottom the slope is zero, so the ball stays put.' : `Curvature = slope ÷ distance to the bottom = ${num(P().g(S.pos)[0], 1)} ÷ ${neg(+d.toFixed(2))} = <b>${num(P().g(S.pos)[0] / d, 1)}</b>. Too fast means η above 2 ÷ curvature.`; }
    if (lv.id === 3) return 'The gradient points straight uphill, at a right angle to the ring you stand on. The step goes the other way. The loss is half the average squared error.';
    if (lv.scaling) { const p = P(); return `This valley curves by <b>${num(p.sharp, 1)}</b> in its steepest direction and <b>${num(p.flat, 1)}</b> in its flattest: ${p.sharp / p.flat > 16 ? '<b>a canyon</b>' : p.sharp / p.flat > 5 ? '<b>a long valley</b>' : '<b>a round bowl</b>'}, ${Math.round(p.sharp / p.flat).toLocaleString('en-GB')} to 1. Above η = 2 ÷ ${num(p.sharp, 1)} = <b>${num(2 / p.sharp)}</b> it blows up.`; }
    if (lv.id === 5) return S.set.beta ? `With β = ${S.set.beta} the ball keeps ${Math.round(S.set.beta * 100)}% of its last move. On a steady slope that adds up to steps ${Math.round(1 / (1 - S.set.beta))} times longer.` : 'Without momentum the ball stops wherever the slope is zero, deepest or not.';
    if (lv.id === 6) return `One step reads <b>${S.set.batch}</b> of the 240 readings, so 1,200 readings buy <b>${A.stepsFor(lv, S.set)}</b> steps.`;
    return '';
  }
  function renderInspect() {
    const lv = S.lv;
    if (lv.hand && !S.did.hand) return;
    const v = S.verdict ? `<p class="verdict verdict--${S.verdict[0]}"><b>${S.verdict[1]}</b><span>${S.verdict[2]}</span></p>` : '';
    const over = S.run && E.done(S.run) && !S.moved;
    const moved = S.moved && !lv.zone ? `<p class="gloss">You are holding the ball. A roll always begins at the <b>start</b> mark.</p>` : '';
    D.inspect.innerHTML = v + (over && S.verdict ? '' : calcHtml()) + `<p class="gloss">${gloss()}</p>` + moved;
  }
  function renderHist() {
    const r = S.run || S.prev; D.hist.hidden = !r || r.path.length < 3; if (D.hist.hidden) return;
    D.histBox.innerHTML = lossChart([{ name: 'this run', color: '#ec6842', path: r.path }], 150);
  }
  function lossChart(list, h) {
    const lin = S.lv.linear, L0 = P().f(S.start), n = Math.max(...list.map(s => s.path.length - 1)), g = goalLoss(), fl = lin ? -10 : 0;
    const top = lin ? 0 : L0 * (S.lv.id === 2 && list.length > 1 ? 2 : 1.05);
    return PAI.ui.chart({ h, x: [0, n], y: [fl, top], xTicks: n <= 6 ? Array.from({ length: n + 1 }, (_, i) => i) : [0, Math.round(n / 2), n], yTicks: [fl, (fl + top) / 2, top], fx: v => String(Math.round(v)), fy: v => num(v, lin ? 0 : top < 2 ? 2 : 1), xLabel: 'steps', label: `${lin ? 'Height of the lake floor' : 'Loss'} after every step`, hline: g != null ? { y: g, color: '#6cc24a' } : null, series: list.map(s => ({ name: s.name, color: s.color, dash: s.dash, dots: s.path.length <= 26 && !s.dash, pts: s.path.map((q, i) => [i, q.L]) })) });
  }

  const TODO = {
    1: () => [['Work out the <b>first step</b> by hand', S.did.hand], ['Choose a learning rate <b>η</b> and let it roll', S.did.roll], ['Land at the flag in 6 steps', shell.done]],
    2: () => [['Raise <b>η</b> until the ball <b>blows up</b>', S.did.boom], ['Read the curvature below and work out a safe η', S.did.boom && S.set.lr < 0.4], ['Land at the flag in 3 steps', shell.done]],
    3: () => [['Drag the ball, or the ends of the line: loss <b>1.0 or less</b>', S.did.drag], ['Let gradient descent do it from the start mark', S.did.roll], ['Reach the green ring in 12 steps', shell.done]],
    4: () => [['Roll in <b>raw units</b> and watch the zigzag', S.did.raw], ['Switch to <b>Standardised</b>, then choose η again', S.did.raw && S.set.std], ['Reach the green ring in 20 steps', shell.done]],
    5: () => [['Roll <b>without</b> momentum and see where it stops', S.did.stuck], ['Add <b>momentum β</b>, or move the start', S.did.stuck && (S.set.beta > 0 || S.did.moved)], ['End inside the green line', shell.done]],
    6: () => [['Roll with <b>all 240</b> readings per step: only 5 steps', S.did.full], ['Use small batches: many cheap, noisy steps', S.did.mini], ['Calm the noise at the end and stop inside the green ring', shell.done]],
    7: () => [['Choose the <b>second feature</b> and the units', S.did.pick], ['Roll until the error on the visible cars is low', S.did.good], ['Press <b>Test</b>: 3.7 mpg or less on hidden cars', shell.done]],
  };

  function renderControls() {
    const lv = S.lv, list = lv.lrs, i = list.indexOf(S.set.lr), hand = lv.hand && !S.did.hand, drag = lv.dragGoal && !S.did.drag, lock = !!S.rolling || shell.done || hand;
    D.lr.max = list.length - 1; D.lr.value = i; D.lr.setAttribute('aria-valuetext', lrText(S.set.lr)); D.lrOut.textContent = lrText(S.set.lr);
    D.lr.disabled = lock; D.lrDown.disabled = lock || i <= 0; D.lrUp.disabled = lock || i >= list.length - 1;
    D.lvBeta.hidden = !lv.betas; if (lv.betas) { D.beta.max = lv.betas.length - 1; D.beta.value = lv.betas.indexOf(S.set.beta); D.beta.setAttribute('aria-valuetext', String(S.set.beta)); D.betaOut.textContent = S.set.beta; D.beta.disabled = lock; }
    const seg = (box, on, val) => { box.hidden = !on; if (on) $$('button', box).forEach(b => { const c = b.dataset.v === String(val); b.setAttribute('aria-checked', String(c)); b.tabIndex = c ? 0 : -1; b.disabled = lock; }); };
    seg(D.segPick, lv.picks, S.set.pick); seg(D.segScale, lv.scaling, S.set.std ? 1 : 0); seg(D.segBatch, lv.batches, S.set.batch); seg(D.segDecay, lv.decays, S.set.decay ? 1 : 0);
    const over = S.run && E.done(S.run), left = lv.runs ? lv.runs - S.runs : null;
    D.btnStep.disabled = lock || drag || (over && left === 0); D.btnReset.disabled = lock || (!S.run && !S.moved); D.btnHint.disabled = shell.done || !!S.rolling;
    D.btnRoll.disabled = lock || drag;
    const go = S.run && !over ? 'Roll on' : over ? 'Roll again' : 'Let it roll';
    D.rollLbl.textContent = hand || drag ? 'By hand first' : lv.picks ? 'Roll' : go + (left != null && !(S.run && !over) ? ` (${left} left)` : '');
    D.btnTest.hidden = !lv.tests; D.btnTest.parentNode.classList.toggle('has-test', !!lv.tests); D.btnTest.disabled = lock || !(over && !S.run.blown && !S.moved); D.testLbl.innerHTML = `Test (${(lv.tests || 0) - S.tests}<span class="wide"> left</span>)`;
    /* what the learning rates you tried did */
    const one = !lv.scaling && !lv.betas && !lv.batches;
    D.tried.innerHTML = one ? Object.keys(S.tried).map(k => `<i class="is-${S.tried[k]}" style="left:${(list.indexOf(+k) / (list.length - 1) * 100).toFixed(1)}%">${S.tried[k] === 'fast' ? '×' : S.tried[k] === 'ok' ? '✓' : '•'}</i>`).join('') : '';
    shell.todo(TODO[lv.id]());
  }

  function renderAll() {
    const k = S.run ? S.run.k : 0, Lw = S.run && !S.moved ? E.last(S.run).L : P().f(S.pos);
    S.shown = S.pos; drawTrail(); drawBall(); drawNext(); drawFit(S.pos); renderStats(Lw, S.moved ? 0 : k); renderInspect(); renderHist(); renderControls();
  }

  /* ------------------------------------------------------------ settings */

  /* the landscape depends on some settings (units, features): rebuild it when they change */
  function rebuild() {
    S.m = S.lv.build(S.set); S.m.key = `${S.set.std}|${S.set.pick}`; S.box = S.m.box || S.lv.box; S.axes = S.m.axes || S.lv.axes;
    buildPlot(); paintGround(); buildFit();
  }
  function stash() { if (S.run && S.run.path.length > 1) { S.prev = { path: S.run.path, sameMap: S.m.key }; } S.run = null; }
  function apply(patch) {
    if (S.rolling || shell.done || (S.lv.hand && !S.did.hand)) return;
    if (Object.keys(patch).every(k => S.set[k] === patch[k])) return;
    if (S.run && lostOut()) return;
    const re = 'std' in patch || 'pick' in patch; stash(); Object.assign(S.set, patch); S.verdict = null;
    if (re) { S.did.pick = true; rebuild(); S.start = S.lv.start.slice(); S.moved = false; }
    if (!S.moved || re) { S.pos = S.start.slice(); S.moved = false; }
    PAI.sfx.tick(); renderAll();
  }
  function reset() { if (S.rolling || shell.done) return; if (S.run && lostOut()) return; stash(); S.pos = S.start.slice(); S.moved = false; S.verdict = null; PAI.sfx.flip(); renderAll(); }
  /* the last run was spent and is being thrown away */
  function lostOut() { if (S.lv.runs && S.runs >= S.lv.runs) { conclude(false); return true; } return false; }

  function moveTo(w, viaKeys) {
    if (S.rolling || shell.done || (S.lv.hand && !S.did.hand)) return false;
    if (S.run) { if (lostOut()) return false; stash(); S.verdict = null; }
    if (S.lv.zone) { const z = S.lv.zone; w = [clamp(w[0], z.x0, z.x1), clamp(w[1], z.y0, z.y1)]; S.start = w.slice(); S.did.moved = true; S.verdict = null; S.moved = false; } else S.moved = true;
    S.pos = [clamp(w[0], S.box.x0, S.box.x1)].concat(curve() ? [] : [clamp(w[1], S.box.y0, S.box.y1)]);
    renderAll();
    const Lw = P().f(S.pos);
    if (S.lv.dragGoal && !S.did.drag && Lw <= S.lv.dragGoal) { S.did.drag = true; PAI.sfx.ok(); shell.banner('Good line', `loss ${lossT(Lw)} by hand`, 'ok'); S.verdict = ['ok', 'You found a good line by hand.', 'Now let gradient descent find one, from the start mark. Choose η and roll.']; renderAll(); }
    if (viaKeys) D.say.textContent = `${WN().map((n, i) => `${n} ${num(S.pos[i], 2)}`).join(', ')}, loss ${lossT(Lw)}`;
    return true;
  }

  /* ------------------------------------------------------------ rolling */

  const wait = ms => new Promise(r => setTimeout(r, ms));
  function newRun() {
    const lv = S.lv; if (lv.runs && S.runs >= lv.runs) return false;
    stash(); S.runs++; S.moved = false; S.pos = S.start.slice(); S.verdict = null;
    S.run = E.begin(P(), A.optsFor(lv, S.set, S.start)); if (S.lv.scaling) S.run.blowAt = Math.max(1, P().f(S.start)) * 200; return true;
  }
  async function hop(ms, tok) {
    const r = S.run, i = r.k; E.advance(r); const b = r.path[r.k];
    const pa = hold(place(r.path[i].w, r.path[i].L)), pb = hold(place(b.w, b.L));
    if (ms > 0 && !PAI.reduced) {
      const t0 = performance.now(), arc = curve() ? 22 + Math.abs(pb[0] - pa[0]) * 0.18 : 0;
      await new Promise(res => (function f(now) { if (tok !== S.rolling) return res(); const k = clamp((now - t0) / ms, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; drawBall([pa[0] + (pb[0] - pa[0]) * e, pa[1] + (pb[1] - pa[1]) * e - arc * 4 * e * (1 - e) * 0.6]); if (k < 1) requestAnimationFrame(f); else res(); })(t0));
    }
    if (tok === S.rolling) S.pos = b.w.slice();      // the level may have changed while the ball was in the air
  }

  async function step() {
    if (D.btnStep.disabled || S.rolling) return;
    if (!S.run || E.done(S.run) || S.moved) { if (!newRun()) return; }
    const tok = S.rolling = Date.now() + Math.random(); L.next.textContent = ''; renderControls();
    await hop(340, tok); if (tok !== S.rolling) return;
    S.rolling = 0; PAI.sfx.pulse(S.run.k); renderAll(); if (E.done(S.run)) judge();
  }

  async function roll() {
    if (D.btnRoll.disabled || S.rolling) return;
    if (!S.run || E.done(S.run) || S.moved) { if (!newRun()) return; }
    const tok = S.rolling = Date.now() + Math.random(), r = S.run, n = r.o.steps, ms = PAI.reduced ? 0 : clamp(2600 / n, 0, 420), many = n > 150;
    PAI.sfx.whoosh(false); L.next.textContent = ''; renderControls(); drawTrail(); let snd = 0, frame = performance.now();
    while (!E.done(r)) {
      if (many || ms < 16) { const chunk = Math.max(1, Math.round(n / 160)); for (let q = 0; q < chunk && !E.done(r); q++) E.advance(r); S.pos = E.last(r).w.slice(); if (!PAI.reduced) { drawBall(place(S.pos, E.last(r).L)); await new Promise(requestAnimationFrame); } }
      else await hop(ms, tok);
      if (tok !== S.rolling) return;
      if (!PAI.reduced) { const now = performance.now(); if (now - snd > 110) { PAI.sfx.pulse(r.k); snd = now; } if (now - frame > 30) { frame = now; S.shown = S.pos; drawTrail(); drawFit(S.pos); renderStats(E.last(r).L, r.k); } }
      if (r.blown) break;
    }
    if (!PAI.reduced) await wait(160); if (tok !== S.rolling) return;
    S.rolling = 0; S.did.roll = true; renderAll(); judge();
  }

  /* what happened, in words */
  function diagnose(r) {
    const lv = S.lv, p = P(), a = r.path[0], z = E.last(r), up = r.blown || z.L > a.L * (a.L > 0 ? 1.01 : 0.99);
    const zig = r.path.length > 3 && r.path.slice(2).filter((q, i) => r.path[i + 1].g.some((g, j) => g * q.g[j] < 0 && Math.abs(g) > 1e-3)).length > r.path.length * 0.6;
    if (lv.linear) {
      if (r.blown) return ['fast', 'hot', 'Thrown out of the lake.', 'Large steps and strong momentum feed each other. Lower one of them.'];
      return ['slow', 'warn', `Stopped at ${num(-z.L, 1)} m.`, z.L > -8.4 && Math.hypot(...z.g) < 0.05 ? 'The floor is flat here, so the slope is zero and the ball has no reason to move. A <b>local minimum</b>.' : 'It ran out of steps while still moving. Too little speed, or too much.'];
    }
    if (up) return ['fast', 'hot', 'It blew up.', lv.id === 2 ? `Every step landed further away than it started. The curvature here is 5, and η = ${lrText(S.set.lr)} is ${S.set.lr > 0.4 ? 'above 2 ÷ 5 = 0.4' : 'right at the limit'}.` : lv.budget ? 'Each batch pulls a different way, and a big η trusts every one of them. The smaller the batch, the smaller η must be.' : `η = ${lrText(S.set.lr)} is past the limit of 2 ÷ ${num(p.sharp, 1)} = ${num(2 / p.sharp)} for this valley.`];
    if (lv.id === 2 && Math.abs(S.set.lr - 0.4) < 1e-9) return ['fast', 'hot', 'It bounces for ever.', 'Exactly at 2 ÷ curvature, the ball jumps from one wall to the other and never gets lower.'];
    if (lv.budget) return S.set.batch < 240 && Math.hypot(...z.g) < 0.25 ? ['slow', 'warn', `Jittering at ${lossT(z.L)}.`, S.set.decay ? 'Very close to the bottom. Try a slightly different η.' : 'The ball is near the bottom, but every batch still kicks it with full force. What if η shrank along the way?'] : ['slow', 'warn', `Too slow: ${lossT(z.L)}.`, S.set.batch === 240 ? 'Five perfect steps are still only five steps. Smaller batches buy more of them.' : 'The budget ran out on the way down. Take bigger steps, or more of them.'];
    if (zig) return ['fast', 'warn', 'Zigzag.', `It jumps from wall to wall across the valley and gains little along it. ${lv.scaling && !S.set.std ? 'The two directions want very different learning rates.' : 'Slightly smaller steps would land better.'}`];
    if (lv.goal.rmse && z.L < p.min.L * 1.02) return ['ok', S.set.pick === 'year' ? 'ok' : 'warn', 'The ball is at the bottom.', S.set.pick === 'year' ? 'This is as good as these two features get on the visible cars. Time to test.' : 'This is as good as these two features get. If the error is still too high, the ball is not the problem: the features are.'];
    return ['slow', 'warn', `Too slow: ${lossT(z.L)}.`, lv.scaling && !S.set.std ? 'It slid down the steep wall and now crawls along the canyon floor. A bigger η would blow up on the wall.' : 'Every step went the right way, but too timidly. Take bigger steps.'];
  }

  function judge() {
    const lv = S.lv, r = S.run, z = E.last(r), ok = !r.blown && lv.goal.L != null && z.L <= lv.goal.L, d = diagnose(r);
    if (lv.id === 4 && !S.set.std) S.did.raw = true;
    if (lv.id === 5 && !S.set.beta) S.did.stuck = true;
    if (lv.id === 6) S.did[S.set.batch === 240 ? 'full' : 'mini'] = true;
    if (lv.goal.rmse) S.did.good = S.did.good || (!r.blown && E.rmse(P(), z.w, S.m.X, S.m.y) <= lv.goal.rmse);
    const boomed = lv.needBoom && !S.did.boom && z.L > r.path[0].L * 1.01;
    S.tried[S.set.lr] = ok ? 'ok' : d[0];
    if (ok && (!lv.needBoom || S.did.boom)) { S.verdict = ['ok', 'Landed.', lv.linear ? `${num(-z.L, 1)} m deep after ${r.k} steps.` : `Loss ${lossT(z.L)} after ${r.k} steps.`]; renderAll(); return conclude(true); }
    if (ok) { S.verdict = ['ok', 'Landed already!', 'Nice. Now find out how far you can push it: raise η until the ball blows up, then land once more.']; PAI.sfx.ok(); }
    else {
      S.verdict = [d[1], d[2], d[3]]; PAI.sfx[d[1] === 'ok' ? 'ok' : 'bad']();
      if (boomed) { S.did.boom = true; shell.banner('Boom', 'that was too fast', 'hot'); S.verdict[2] += ' Now find an η that lands.'; } else if (d[0] === 'fast' && d[1] === 'hot') shell.banner('Too fast', `η = ${lrText(S.set.lr)}`, 'hot'); else if (d[1] !== 'ok') shell.banner(lv.linear ? 'Stuck' : d[2] === 'Zigzag.' ? 'Zigzag' : 'Not yet', lv.goal.rmse ? '' : lv.linear ? `${num(-z.L, 1)} m deep` : `loss ${lossT(z.L)}`, 'warn');
    }
    D.say.textContent = `${S.verdict[1]} ${el('p', { html: S.verdict[2] }).textContent}`;
    renderAll();
    const sc = $('.side__scroll'), box = D.inspect.getBoundingClientRect(), v = sc.getBoundingClientRect(); if (box.top > v.bottom - 90 || box.top < v.top) sc.scrollTo({ top: sc.scrollTop + box.top - v.top - 12, behavior: PAI.reduced ? 'auto' : 'smooth' });
    if (lv.runs && S.runs >= lv.runs) conclude(false);
  }

  function test() {
    if (D.btnTest.disabled || D.btnTest.hidden) return;
    const w = E.last(S.run).w, e = E.rmse(P(), w, S.m.tX, S.m.ty); S.tests++; S.testErr = e;
    if (e <= S.lv.goal.rmse) return conclude(true);
    PAI.sfx.bad(); shell.banner(`${e.toFixed(1)} mpg`, 'typical error on hidden cars', 'hot');
    S.verdict = ['hot', `Off by ${e.toFixed(1)} mpg on the hidden cars.`, `The goal is 3.7. ${S.set.pick === 'year' ? 'The feature is a good one, so look at the units and η.' : `Does ${A.PICKS[S.set.pick].name} tell you something that weight does not?`}`]; renderAll();
    if (S.tests >= S.lv.tests) conclude(false);
  }

  /* ------------------------------------------------------------ the end of a level */

  function learn(ok) {
    const lv = S.lv, lr = lrText(S.set.lr);
    if (lv.id === 1) return S.set.lr === 1 ? '<b>One perfect step.</b> With curvature 1 and η = 1, the first step lands exactly at the bottom. Real landscapes never tell you their curvature this kindly.' : `<b>The knob matters.</b> With η = ${lr} each step crosses ${Math.round(S.set.lr * 100)}% of what is left. Too small and you creep, too large and you jump past.`;
    if (lv.id === 2) return '<b>There is a speed limit.</b> Above 2 ÷ curvature the ball climbs instead of falling. The best step here is 1 ÷ curvature = 0.2, half the limit.';
    if (lv.id === 3) return `<b>One spot, one line.</b> The best line has w = ${num(P().min.w[0], 2)} and b = ${num(P().min.w[1], 2)}. Its loss is ${num(P().min.L, 2)}, not zero: no straight line goes through every receipt.`;
    if (lv.id === 4) return ok ? '<b>Same data, rounder bowl.</b> Dividing each feature by its spread took the canyon from about 18 to 1 down to 2 to 1, so one learning rate suits both directions.' : '<b>The canyon wins in raw units.</b> No learning rate can be small enough for the wall and large enough for the floor. Change the landscape instead.';
    if (lv.id === 5) return !ok ? '<b>A local minimum is comfortable.</b> The slope is zero there, so plain descent never leaves. Give the ball more memory.' : S.did.moved && !S.set.beta ? '<b>A lucky start.</b> You began where the slope leads to the deepest valley. With millions of weights nobody can see such a spot in advance.' : '<b>Momentum carried it.</b> The ball rolled through the first hollow with enough speed to cross the ridge. It is a helper, not a guarantee: nothing told the ball that this was the deepest spot.';
    if (lv.id === 6) return ok ? '<b>Fast first, careful later.</b> Small batches buy many steps, and a shrinking η settles the noise. With a constant η a lucky draw may end this low now and then. With decay you do not need luck.' : `<b>The best possible loss is ${num(P().min.L, 3)}.</b> Constant steps keep kicking the ball around that point. Shrinking steps let it settle.`;
    const g = E.mean(S.m.y), base = Math.sqrt(E.mean(S.m.ty.map(v => (v - g) ** 2)));
    return ok ? `<b>It works on cars it never saw.</b> Guessing the average for every car would be off by ${base.toFixed(1)} mpg. Model year helps because it tells you something weight cannot: later cars went further at the same weight.` : '<b>A perfect roll cannot rescue a weak feature.</b> Horsepower and weight tell nearly the same story, and the 0 to 60 time adds little. Model year brings something new.';
  }
  function conclude(ok) {
    const lv = S.lv, r = S.run || (S.prev && { path: S.prev.path, k: S.prev.path.length - 1 }), z = r.path[r.path.length - 1];
    let stars = 1;
    if (lv.tests) stars = clamp(4 - S.tests - Math.min(1, S.hints), 1, 3);
    else stars = S.runs <= lv.par && !S.hints ? 3 : S.runs <= lv.par + 1 && S.hints <= 1 ? 2 : 1;
    const nums = lv.tests ? [{ label: 'Visible cars', value: E.rmse(P(), z.w, S.m.X, S.m.y).toFixed(1), cls: 'c-train' }, { label: 'Hidden cars', value: (S.testErr || 0).toFixed(1), cls: 'c-test' }, { label: 'Learning rate', value: lrText(S.set.lr) }]
      : [{ label: lv.linear ? 'Depth' : 'Loss', value: lv.linear ? num(-z.L, 1) + ' m' : lossT(z.L) }, { label: 'Steps', value: r.k }, { label: 'Learning rate', value: lrText(S.set.lr) }, { label: 'Runs', value: S.runs }];
    /* your run beside one that shows what your setting was worth */
    let alt = null, name = '';
    if (lv.id === 1 || lv.id === 3) { alt = { lr: S.set.lr / 10 }; name = 'η ten times smaller'; } else if (lv.id === 2) { alt = { lr: 0.42 }; name = 'η = 0.42, too fast'; }
    else if (lv.scaling && S.set.std) { alt = { std: false, lr: lv.id === 4 ? 0.05 : 1e-5 }; name = 'raw units'; } else if (lv.id === 5 && S.set.beta) { alt = { beta: 0 }; name = 'no momentum'; } else if (lv.id === 6 && S.set.decay) { alt = { decay: false }; name = 'constant η'; }
    const list = [{ name: 'your run', color: '#ec6842', path: r.path }];
    if (alt) { const s = A.settings(lv, Object.assign({}, S.set, alt)), m = lv.build(s); list.push({ name, color: '#00a6d6', dash: '6 5', path: E.run(m.p, A.optsFor(lv, s, 'std' in alt ? lv.start : S.start)).path }); }
    S.prev = null; renderControls();
    shell.finish({
      success: ok, stars, nums, burstAt: D.plotBox, sub: lv.tests ? `off by ${(S.testErr || 0).toFixed(1)} mpg` : lv.linear ? `${num(-z.L, 1)} m deep` : `loss ${lossT(z.L)}`,
      title: ok ? (stars === 3 ? 'Smooth landing.' : 'Solved.') : 'Not this time.',
      lost: lv.tests ? 'Both tests are used up. The goal was a typical error of 3.7 mpg or less on the hidden cars.' : `That was the last run. The goal: ${lv.goalHtml.charAt(0).toLowerCase() + lv.goalHtml.slice(1)}`,
      chart: `<p class="label" style="margin-bottom:8px">${lv.linear ? 'Height of the floor under the ball (m)' : 'Loss after every step'}</p>${lossChart(list, 180)}`,
      learn: learn(ok), record: ok ? { runs: Math.min(S.runs, (shell.prog.level(lv.id) || {}).runs || 99) } : null,
    });
    renderControls();
  }

  /* ------------------------------------------------------------ hints */

  const HINTS = {
    1: ['On this curve a step crosses η of the distance to the bottom. With η = 0.05 that is 5% a step. Six steps are not enough.', 'Try <b>η = 0.8</b> or <b>1</b>.'],
    2: ['Drag the ball anywhere. The slope is always 5 times the distance to the bottom, so the curvature is <b>5</b> and the limit is 2 ÷ 5 = 0.4.', 'The best step is 1 ÷ curvature: <b>η = 0.2</b>.'],
    3: ['By hand: tilt the line until the orange error sticks are short on both ends, then slide it up or down.', 'For the roll, go for big but safe steps: <b>η = 0.5</b>.'],
    4: ['In raw units the canyon is about 18 times steeper one way than the other. Press <b>Standardised</b>.', 'Standardised curvatures are close to 1, so <b>η = 0.5 to 1</b> works.'],
    5: ['From this start, plain descent stops in the first hollow. Set <b>momentum β to 0.9</b>.', 'Use <b>β = 0.9</b> with <b>η = 0.2</b>.'],
    6: ['Read <b>8</b> per step: that buys 150 steps. Then switch on <b>Decay to zero</b>.', 'With 8 per step and decay you can start boldly: <b>η = 0.8</b>.'],
    7: ['Standardise first. Then ask which feature tells you something that weight does not.', 'Weight and <b>model year</b>, standardised, <b>η = 0.5</b>.'],
  };
  function hint() {
    if (D.btnHint.disabled) return;
    const h = HINTS[S.lv.id], i = Math.min(S.hints, h.length - 1); if (S.hints < h.length) S.hints++;
    PAI.sfx.unlock();
    if (S.lv.hand && !S.did.hand) { S.hints = Math.max(0, S.hints - 1); const m = $('.byhand .msg'); if (m) m.innerHTML = 'Slope × η is −5 × 0.2 = −1. Taking away −1 is the same as adding 1.'; return; }
    S.verdict = ['live', `Hint ${i + 1} of ${h.length}`, h[i]]; renderInspect(); D.say.textContent = el('p', { html: h[i] }).textContent;
    const sc = $('.side__scroll'); const box = D.inspect.getBoundingClientRect(), v = sc.getBoundingClientRect(); if (box.top > v.bottom - 90) sc.scrollTop += box.top - v.top - 12;
  }

  /* ------------------------------------------------------------ level 1: the first step by hand */

  function handForm() {
    const eta = S.lv.hand.eta, g = P().g(S.pos)[0], w = S.pos[0];
    D.inspect.innerHTML = `<form class="byhand" id="hand" autocomplete="off"><p class="label">One step by hand</p>
      <table class="calc">${row('ball at', ['w = ' + num(w, 2)])}${row('slope here', [`<b class="c-hot">${num(g, 2)}</b>`])}${row('learning rate η', [`<b class="c-warn">${eta}</b>`])}</table>
      <div class="byhand__row"><span>w − η × slope =</span><input id="handIn" type="text" inputmode="text" aria-label="The new value of w" placeholder="new w"><button class="btn btn--go" type="submit">Check</button></div>
      <p class="msg" role="status"></p></form><p class="gloss">You may type a sum, such as 1 − 0.2 × (−5).</p>`;
    $('#hand').addEventListener('submit', e => { e.preventDefault(); checkHand($('#handIn').value); });
  }
  async function checkHand(raw) {
    const r = PAI.expr.evaluate(raw), m = $('.byhand .msg'); if (!m || S.rolling) return;
    if (!r.ok) { m.textContent = r.error === 'empty' ? 'Type the new value of w.' : 'I cannot read that. Try a number.'; return; }
    if (Math.abs(r.value - 2) > 0.011) {
      PAI.sfx.bad(); const f = $('#hand'); f.classList.remove('is-shaking'); void f.offsetWidth; f.classList.add('is-shaking');
      m.textContent = Math.abs(r.value) < 0.011 ? 'Mind the signs: the slope is −5, and you subtract η times it. Minus a minus is a plus.' : Math.abs(r.value - 6) < 0.011 ? 'You left out η. The learning rate shrinks the slope first: 0.2 × −5.' : 'Not quite. First multiply η by the slope, then subtract the result from w.'; return;
    }
    PAI.sfx.ok(); S.set.lr = 0.2; S.did.hand = true;
    const tok = S.rolling = 1; S.run = E.begin(P(), A.optsFor(S.lv, S.set, S.start)); L.next.textContent = ''; D.inspect.innerHTML = ''; renderControls(); await hop(600, tok); if (tok !== S.rolling) return;
    S.rolling = 0; S.prev = null; S.run = null; S.pos = [2]; S.moved = true; S.set.lr = S.lv.begin.lr; S.verdict = ['ok', 'Right: 1 − 0.2 × (−5) = 2.', 'One step closer to the bottom. Now you set η. The dashed ball shows where the next step would land.'];
    renderAll(); S.moved = true; D.lr.focus();
  }

  /* ------------------------------------------------------------ loading a level */

  function onLoad(lv) {
    S.rolling = 0;
    Object.assign(S, { lv, set: A.settings(lv), start: lv.start.slice(), pos: lv.start.slice(), moved: false, run: null, prev: null, runs: 0, tests: 0, hints: 0, did: {}, tried: {}, verdict: null, testErr: null });
    if (lv.picks) D.segPick.innerHTML = lv.picks.map(k => `<button type="button" role="radio" data-v="${k}" title="Second feature: ${A.PICKS[k].name}">${A.PICKS[k].short}</button>`).join('');
    if (lv.batches) D.segBatch.innerHTML = lv.batches.map(k => `<button type="button" role="radio" data-v="${k}" title="${k} readings per step">${k === 240 ? 'all 240' : k}${k === 1 ? ' a step' : ''}</button>`).join('');
    D.plot.setAttribute('aria-label', curve() || lv.view === 'curve' ? 'Loss curve with a ball on it. Arrow keys left and right move the ball so you can read the slope. Escape puts it back.' : lv.zone ? 'Map of a lake. Arrow keys move the starting point inside the western half. Escape puts it back.' : 'Map of the loss for two weights. Arrow keys move the ball, Shift for bigger steps, Escape puts it back.');
    rebuild(); renderAll(); if (lv.hand) handForm();
  }

  /* ------------------------------------------------------------ events */

  const fromEvent = (e, svg) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); };
  let held = false;
  D.plot.addEventListener('pointerdown', e => {
    if (e.button) return; const p = fromEvent(e, D.plot); if (!p || p.x < M.l || p.x > M.l + M.size || p.y < M.t || p.y > M.t + M.size) return;
    if (S.rolling || shell.done || (S.lv.hand && !S.did.hand)) return;
    /* anywhere on the plot moves the ball there, except while a finished trail is on show: then only the ball itself does */
    const b = hold(place(S.pos)); if (S.run && Math.hypot(b[0] - p.x, b[1] - p.y) > 40) return;
    held = true; try { D.plot.setPointerCapture(e.pointerId); } catch (x) { /* synthetic event */ } PAI.sfx.tick(); moveTo(world(p.x, p.y)); if (L.g) L.g.classList.add('is-held');
  });
  D.plot.addEventListener('pointermove', e => { if (!held) return; const p = fromEvent(e, D.plot); if (p) moveTo(world(p.x, p.y)); if (L.g) L.g.classList.add('is-held'); });
  ['pointerup', 'pointercancel'].forEach(k => D.plot.addEventListener(k, () => { held = false; if (L.g) L.g.classList.remove('is-held'); }));
  D.plot.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.busy()) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (d) { const k = (S.box.x1 - S.box.x0) / 80 * (e.shiftKey ? 5 : 1); moveTo(S.pos.map((v, i) => v + d[i] * k), true); }
    else if (e.key === 'Escape') { if (S.lv.zone && !S.run) S.start = S.lv.start.slice(); reset(); } else return;
    e.preventDefault(); e.stopPropagation();
  });

  let grip = -1;
  D.fitSvg.addEventListener('pointerdown', e => { if (!S.fit || S.fit.k !== 'line') return; const p = fromEvent(e, D.fitSvg); grip = p.x < (S.fit.fx(1.2) + S.fit.fx(6.8)) / 2 ? 0 : 1; try { D.fitSvg.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } });
  D.fitSvg.addEventListener('pointermove', e => {
    if (grip < 0) return; const p = fromEvent(e, D.fitSvg), f = S.fit, v = clamp(f.y0 + (F.H - F.b - p.y) / (F.H - F.t - F.b) * (f.y1 - f.y0), f.y0, f.y1), at = x => S.pos[0] * (x - S.m.xm) + S.pos[1];
    const ya = grip ? at(1.2) : v, yb = grip ? v : at(6.8), w = (yb - ya) / 5.6; moveTo([w, ya + w * (S.m.xm - 1.2)]);
  });
  ['pointerup', 'pointercancel'].forEach(k => D.fitSvg.addEventListener(k, () => { grip = -1; }));

  const lrAt = i => { const a = S.lv.lrs; apply({ lr: a[clamp(i, 0, a.length - 1)] }); };
  D.lr.addEventListener('input', () => lrAt(+D.lr.value)); D.lrUp.addEventListener('click', () => lrAt(S.lv.lrs.indexOf(S.set.lr) + 1)); D.lrDown.addEventListener('click', () => lrAt(S.lv.lrs.indexOf(S.set.lr) - 1));
  D.beta.addEventListener('input', () => apply({ beta: S.lv.betas[+D.beta.value] }));
  const segs = [[D.segPick, v => ({ pick: v })], [D.segScale, v => ({ std: v === '1' })], [D.segBatch, v => ({ batch: +v })], [D.segDecay, v => ({ decay: v === '1' })]];
  segs.forEach(([box, f]) => {
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (b) apply(f(b.dataset.v)); });
    box.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return; const bs = $$('button', box), i = bs.indexOf(document.activeElement), n = bs[(i + k + bs.length) % bs.length]; e.preventDefault(); apply(f(n.dataset.v)); n.focus(); });
  });
  SMALL.addEventListener('change', () => { if (S.m && !S.rolling) { buildPlot(); renderAll(); } });
  D.btnHint.addEventListener('click', hint); D.btnStep.addEventListener('click', step); D.btnReset.addEventListener('click', reset); D.btnRoll.addEventListener('click', roll); D.btnTest.addEventListener('click', test);

  shell = PAI.shell({
    key: 'descent', title: 'Roll Downhill', levels: LEVELS, brief: { pages: window.DE_BRIEF.pages, doneLabel: 'Start rolling' }, onLoad,
    keys: { h: hint, n: step, r: reset, t: test, s: () => { if (S.lv.scaling) apply({ std: !S.set.std }); }, Enter: roll, '+': () => lrAt(S.lv.lrs.indexOf(S.set.lr) + 1), '=': () => lrAt(S.lv.lrs.indexOf(S.set.lr) + 1), '-': () => lrAt(S.lv.lrs.indexOf(S.set.lr) - 1) },
  });
  shell.start();

  /* play the current level to a win through the same functions the controls call (used by the browser tests) */
  async function solve() {
    const lv = S.lv;
    if (lv.hand && !S.did.hand) await checkHand('1 - 0.2*(-5)');
    if (lv.dragGoal && !S.did.drag) moveTo(P().min.w.map(v => v + 0.1));
    if (lv.needBoom && !S.did.boom) { apply(lv.boom); await roll(); }
    apply(lv.best); await roll(); if (lv.tests) test();
  }
  window.PAI_GAME = { shell, S, solve };
})();
