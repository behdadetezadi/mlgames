/* PRACTICAL AI hub: the live viewer, progress and the class-link builder. */
(function () {
  'use strict';
  const { $, $$, clamp } = PAI;
  const cv = $('#scene'), frame = $('#viewerFrame'), ctx = cv.getContext('2d');

  /* ------------------------------------------------------------ drawing helpers */

  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const COL = { live: [0, 166, 214], hot: [236, 104, 66], ok: [108, 194, 74], warn: [255, 184, 28], chalk: [238, 243, 247], dim: [154, 169, 187] };
  const ease = k => 1 - Math.pow(1 - k, 3);
  const easeIO = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const glow = (c, x, y, r, col, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r * 3.4); g.addColorStop(0, rgba(col, 0.55 * (a == null ? 1 : a))); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.4, 0, 7); c.fill();
    c.fillStyle = rgba(col, a == null ? 1 : a); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  };
  const mono = (c, size, weight) => { c.font = `${weight || 500} ${size}px "JetBrains Mono", ui-monospace, monospace`; };
  const ui = (c, size, weight) => { c.font = `${weight || 700} ${size}px "Bricolage Grotesque", system-ui, sans-serif`; };
  function gridBg(c, w, h) { c.strokeStyle = 'rgba(170,195,225,.07)'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x < w; x += 36) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); } for (let y = 0; y < h; y += 36) { c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); } c.stroke(); }

  /* ------------------------------------------------------------ scene 1: a backprop, pulsing */

  function sceneBackprop(c, t, w, h) {
    const P = 10, tt = t % P, r = h * 0.052;
    const layers = [[[0.1, 0.3], [0.1, 0.7]], [[0.38, 0.17], [0.38, 0.5], [0.38, 0.83]], [[0.64, 0.5]]], lossP = [0.88, 0.5];
    const P2 = p => [p[0] * w, p[1] * h];
    const upd = tt > 7;
    const W0 = [['0.4', '-0.3', '0.7'], ['0.2', '-0.5', '0.6']], W1 = ['0.6', '-0.8', '0.3'];
    const W0n = [['0.31', '-0.28', '0.72'], ['0.12', '-0.52', '0.57']], W1n = ['0.44', '-0.82', '0.31'];
    const seg = (a, b) => clamp((tt - a) / (b - a), 0, 1);
    const edges = [];
    layers[0].forEach((a, i) => layers[1].forEach((b, j) => edges.push({ a, b, l: 0, i, j, label: (upd ? W0n : W0)[i][j] })));
    layers[1].forEach((a, i) => edges.push({ a, b: layers[2][0], l: 1, i, j: 0, label: (upd ? W1n : W1)[i] }));
    layers[2].forEach(a => edges.push({ a, b: lossP, l: 2, i: 0, j: 0, label: '' }));
    const fwdWin = [[0.3, 1.3], [1.3, 2.3], [2.3, 3.0]], bwdWin = [[5.1, 6.1], [4.2, 5.1], [3.5, 4.2]];
    /* edges */
    edges.forEach(e => {
      const [x0, y0] = P2(e.a), [x1, y1] = P2(e.b);
      const fb = seg(...bwdWin[e.l]) > 0 && seg(...bwdWin[e.l]) < 1, ff = seg(...fwdWin[e.l]) > 0 && seg(...fwdWin[e.l]) < 1;
      c.strokeStyle = ff ? rgba(COL.live, 0.8) : fb ? rgba(COL.hot, 0.85) : 'rgba(176,214,255,.32)'; c.lineWidth = ff || fb ? 2.2 : 1.4;
      c.setLineDash(e.l === 2 ? [3, 6] : []); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.setLineDash([]);
    });
    /* pulses */
    edges.forEach(e => {
      const [x0, y0] = P2(e.a), [x1, y1] = P2(e.b);
      const stag = (e.i * 0.06 + e.j * 0.04);
      const kf = seg(fwdWin[e.l][0] + stag, fwdWin[e.l][1] + stag), kb = seg(bwdWin[e.l][0] + stag, bwdWin[e.l][1] + stag);
      if (kf > 0 && kf < 1) { const k = easeIO(kf); glow(c, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 4.5, COL.live); }
      if (kb > 0 && kb < 1) { const k = 1 - easeIO(kb); glow(c, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 4.5, COL.hot); }
    });
    /* weight pills */
    /* on a phone-sized frame the six input-side pills crowd together, so they shrink a step */
    const small = h < 260, ph = small ? 14 : 18;
    mono(c, small ? 9 : 10.5, 600); c.textAlign = 'center';
    edges.filter(e => e.label).forEach(e => {
      const [x0, y0] = P2(e.a), [x1, y1] = P2(e.b), x = x0 + (x1 - x0) * 0.66, y = y0 + (y1 - y0) * 0.66, wd = c.measureText(e.label).width + (small ? 8 : 12);
      c.fillStyle = '#0c2340'; rr(c, x - wd / 2, y - ph / 2, wd, ph, 4); c.fill(); c.strokeStyle = upd ? rgba(COL.ok, 0.8) : 'rgba(176,214,255,.4)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = upd ? rgba(COL.ok, 1) : '#eef3f7'; c.fillText(e.label, x, y + (small ? 3.2 : 3.6));
    });
    /* nodes */
    const lit = [true, tt > 1.3, tt > 2.3, tt > 3.0];
    const names = [['x₁', 'x₂'], ['h₁', 'h₂', 'h₃'], ['ŷ']];
    layers.forEach((L, li) => L.forEach((p, ni) => {
      const [x, y] = P2(p), on = lit[li];
      if (on && li > 0) glow(c, x, y, r * 0.5, COL.live, 0.35);
      c.fillStyle = '#0c2340'; c.strokeStyle = on ? rgba(COL.live, 0.95) : 'rgba(176,214,255,.5)'; c.lineWidth = 2;
      if (li === 0) { rr(c, x - r, y - r * 0.8, r * 2, r * 1.6, 7); } else { c.beginPath(); c.arc(x, y, r, 0, 7); }
      c.fill(); c.stroke();
      ui(c, 13, 700); c.fillStyle = '#c9d1da'; c.textAlign = 'center'; c.fillText(names[li][ni], x, y + 4.5);
    }));
    /* loss */
    {
      /* the box never gets smaller than its two lines of fixed-size text, or the value spills out on a phone */
      const [x, y] = P2(lossP); const on = tt > 3.0, hotOn = tt > 3.5 && tt < 6.3;
      const bw = Math.max(r * 2.7, 60), bh = Math.max(r * 2.1, 44);
      c.fillStyle = '#0c2340'; c.strokeStyle = hotOn ? rgba(COL.hot, 1) : on ? rgba(COL.live, 0.95) : 'rgba(176,214,255,.5)'; c.lineWidth = 2; rr(c, x - bw / 2, y - bh / 2, bw, bh, 8); c.fill(); c.stroke();
      ui(c, 12, 700); c.fillStyle = '#9aa9bb'; c.fillText('Loss', x, y - bh / 2 + 15);
      mono(c, 14, 600); c.fillStyle = upd ? rgba(COL.ok, 1) : '#eef3f7'; c.fillText(on ? (upd ? '0.075' : '0.220') : '', x, y + bh / 2 - 9);
      if (upd) { mono(c, 10, 600); c.fillStyle = rgba(COL.ok, 1); c.fillText('−66%', x, y + bh / 2 + 16); }
    }
    /* caption */
    /* bottom left on a full frame; on a phone that corner holds x₂ and h₃, so the caption moves to the empty bottom right */
    const cap = tt < 3.1 ? ['FORWARD', COL.live, 'z = Σ w·a + b'] : tt < 6.3 ? ['BACKWARD', COL.hot, '∂L/∂w = δ · a'] : tt < 8 ? ['UPDATE', COL.ok, 'w ← w − η ∂L/∂w'] : ['CHECK', COL.live, 'same inputs, new weights'];
    const cx = small ? w - 14 : 22, cy = small ? h - 12 : h - 22;
    mono(c, small ? 10.5 : 12, 600); c.textAlign = small ? 'right' : 'left';
    c.fillStyle = rgba(cap[1], 1); c.fillText(cap[0], cx, cy - (small ? 15 : 18)); c.fillStyle = '#c9d1da'; c.fillText(cap[2], cx, cy);
  }

  /* ------------------------------------------------------------ scene 2: cards being called */

  const CALLS = [
    { id: 'c001', theme: 'Banana', neg: false, label: 'TP', color: '#fed700' },
    { id: 'c003', theme: 'Banana', neg: false, label: 'FP', color: '#fed700' },
    { id: 'c002', theme: 'Banana', neg: true, label: 'TN', color: '#fed700' },
    { id: 'c007', theme: 'Chihuahua dog', neg: false, label: 'FP', color: '#99b3ca' },
    { id: 'c004', theme: 'Banana', neg: true, label: 'FN', color: '#fed700' },
  ];
  const LAB = { TP: { n: 'True Positive', f: '#80c783', e: '#2c7030' }, TN: { n: 'True Negative', f: '#e7f5e8', e: '#4d9251' }, FP: { n: 'False Positive', f: '#feebed', e: '#cf494a' }, FN: { n: 'False Negative', f: '#e47272', e: '#be2a2a' } };
  const imgs = {};
  const getImg = id => { if (!imgs[id]) { const i = new Image(); i.src = `assets/cards/${id}.webp`; imgs[id] = i; } return imgs[id]; };

  function sceneCall(c, t, w, h) {
    gridBg(c, w, h);
    const per = 3.1, idx = Math.floor(t / per) % CALLS.length, tt = t % per, k = CALLS[idx];
    const ch = h * 0.8, cw = ch * 0.72, cx = w * 0.36, cy = h * 0.5;
    const sx = ease(clamp(tt / 0.55));
    c.save(); c.translate(cx, cy); c.scale(Math.max(0.02, sx), 1);
    c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 28; c.shadowOffsetY = 16;
    c.fillStyle = '#fbfaf6'; rr(c, -cw / 2, -ch / 2, cw, ch, cw * 0.064); c.fill(); c.shadowColor = 'transparent';
    c.save(); rr(c, -cw / 2, -ch / 2, cw, ch, cw * 0.064); c.clip();
    c.fillStyle = k.color; c.fillRect(-cw / 2, -ch / 2, cw, ch * 0.16);
    ui(c, cw * 0.1, 750); c.fillStyle = '#14181f'; c.textAlign = 'center'; c.fillText(k.theme, 0, -ch / 2 + ch * 0.105);
    /* the prediction pill */
    const pt = k.neg ? 'not ' + k.theme : k.theme; ui(c, cw * 0.058, 750);
    const pw = c.measureText(pt).width + cw * 0.09, py = -ch / 2 + ch * 0.2;
    if (k.neg) { c.strokeStyle = '#14181f'; c.lineWidth = 2; rr(c, -pw / 2, py - ch * 0.025, pw, ch * 0.062, ch * 0.03); c.stroke(); c.fillStyle = '#14181f'; } else { c.fillStyle = '#14181f'; rr(c, -pw / 2, py - ch * 0.025, pw, ch * 0.062, ch * 0.03); c.fill(); c.fillStyle = '#fbfaf6'; }
    c.fillText(pt, 0, py + ch * 0.019);
    mono(c, cw * 0.045, 500); c.fillStyle = '#5a6272'; c.textAlign = 'center'; c.fillText('prediction =', 0, py - ch * 0.04);
    /* the photo */
    const im = getImg(k.id), ax = -cw / 2 + cw * 0.04, ay = -ch / 2 + ch * 0.26, aw = cw * 0.92, ah = ch * 0.7;
    c.fillStyle = '#fff'; c.fillRect(ax, ay, aw, ah);
    if (im.complete && im.naturalWidth) { const s = Math.min(aw / im.naturalWidth, ah / im.naturalHeight); c.drawImage(im, ax + (aw - im.naturalWidth * s) / 2, ay + (ah - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); }
    c.restore();
    /* the stamp */
    if (tt > 1.55) {
      const s = ease(clamp((tt - 1.55) / 0.28)), L = LAB[k.label], a = clamp((tt - 1.55) / 0.12, 0, 1);
      c.save(); c.translate(0, ch * 0.02); c.rotate(-0.16); c.scale(2.2 - 1.2 * s, 2.2 - 1.2 * s); c.globalAlpha = a * (tt > 2.85 ? clamp((3.1 - tt) / 0.25, 0, 1) : 1);
      ui(c, cw * 0.115, 800); const sw = c.measureText(L.n.toUpperCase()).width + cw * 0.12, sh = cw * 0.2;
      c.fillStyle = L.f; c.strokeStyle = L.e; c.lineWidth = cw * 0.016; rr(c, -sw / 2, -sh / 2, sw, sh, cw * 0.03); c.fill(); c.stroke();
      c.fillStyle = '#14181f'; c.textAlign = 'center'; c.fillText(L.n.toUpperCase(), 0, sh * 0.17); c.restore();
    }
    c.restore();
    /* the four response cards, the called one lifts */
    const cards = ['TP', 'FP', 'TN', 'FN'], bx = w * 0.64, bw = w * 0.15, bh = h * 0.18;
    cards.forEach((lb, i) => {
      const L = LAB[lb], col = i % 2, row = Math.floor(i / 2), x = bx + col * (bw + 10), y = h * 0.3 + row * (bh + 12);
      const called = tt > 1.55 && lb === k.label, lift = called ? -8 * ease(clamp((tt - 1.55) / 0.3)) : 0;
      c.save(); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = called ? 20 : 8; c.shadowOffsetY = 6;
      c.fillStyle = L.f; c.strokeStyle = L.e; c.lineWidth = 3; rr(c, x, y + lift, bw, bh, 8); c.fill(); c.stroke(); c.restore();
      ui(c, bh * 0.4, 800); c.fillStyle = '#14181f'; c.textAlign = 'center'; c.fillText(lb, x + bw / 2, y + lift + bh * 0.62);
    });
    mono(c, 12, 600); c.textAlign = 'left'; c.fillStyle = '#c9d1da'; c.fillText(tt < 1.55 ? 'Was the model right? What did it say?' : (LAB[k.label].n).replace(/^\w+ /, m => m) + ' · first correct call wins', bx, h * 0.3 - 14);
  }

  /* ------------------------------------------------------------ scene 3: asking the neighbours */

  const NS = {};
  const KNN_PATH = [[-1.7, 1.0], [-0.4, 0.15], [0.7, -0.2], [1.9, -0.9], [0.5, 0.55], [-1.2, -0.7]];

  function buildKnnMap(px) {
    const K = window.KN, n = 110, g = K.grid(NS.train, NS.model, { x0: -3, x1: 3, y0: -3, y1: 3 }, n), cvs = document.createElement('canvas');
    cvs.width = n; cvs.height = n;
    const o = cvs.getContext('2d'), img = o.createImageData(n, n), d = img.data;
    for (let i = 0; i < n * n; i++) {
      const m = Math.abs(g.margin[i]), a = Math.round(255 * (0.08 + 0.12 * m)), p = i * 4;
      if (g.label[i]) { d[p] = 236; d[p + 1] = 104; d[p + 2] = 66; } else { d[p] = 0; d[p + 1] = 166; d[p + 2] = 214; }
      d[p + 3] = a;
    }
    o.putImageData(img, 0, 0);
    NS.map = { cvs, px };
  }

  function sceneKnn(c, t, w, h) {
    const K = window.KN;
    if (!NS.train) { NS.train = window.KLV.dataFor(window.KLV.LEVELS[5]).train; NS.model = { k: 5, p: 2, vote: 'equal', s: [1, 1] }; }
    gridBg(c, w, h);
    const m = Math.min(w, h) * 0.88, ox = (w - m) / 2 - w * 0.12, oy = (h - m) / 2, S = m / 6, X = x => ox + (x + 3) * S, Y = y => oy + (3 - y) * S;
    if (!NS.map || NS.map.px !== Math.round(m)) buildKnnMap(Math.round(m));
    c.imageSmoothingEnabled = true; c.drawImage(NS.map.cvs, ox, oy, m, m);
    c.strokeStyle = 'rgba(176,214,255,.35)'; c.lineWidth = 1.5; c.strokeRect(ox, oy, m, m);
    /* the question wanders across the boundary */
    const per = 2.3, total = KNN_PATH.length * per, tt = t % total, i = Math.floor(tt / per), f = easeIO(clamp((tt - i * per) / (per * 0.85), 0, 1));
    const a = KNN_PATH[i], b = KNN_PATH[(i + 1) % KNN_PATH.length], q = { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f };
    const r = K.predict(NS.train, q, NS.model), qx = X(q.x), qy = Y(q.y);
    c.save(); c.beginPath(); c.rect(ox, oy, m, m); c.clip();
    c.strokeStyle = rgba(COL.ok, 0.9); c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.arc(qx, qy, r.radius * S, 0, 7); c.stroke(); c.setLineDash([]);
    c.fillStyle = rgba(COL.ok, 0.06); c.beginPath(); c.arc(qx, qy, r.radius * S, 0, 7); c.fill();
    c.strokeStyle = 'rgba(234,243,255,.65)'; c.lineWidth = 1.5;
    r.neigh.forEach(n => { c.beginPath(); c.moveTo(qx, qy); c.lineTo(X(n.p.x), Y(n.p.y)); c.stroke(); });
    c.restore();
    NS.train.forEach(p => { const x = X(p.x), y = Y(p.y); c.lineWidth = 1.4; c.strokeStyle = '#081a31'; if (p.c) { c.fillStyle = '#ec6842'; rr(c, x - 4.5, y - 4.5, 9, 9, 2); c.fill(); c.stroke(); } else { c.fillStyle = '#00a6d6'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.stroke(); } });
    c.strokeStyle = '#fff'; c.lineWidth = 2; r.neigh.forEach(n => { c.beginPath(); c.arc(X(n.p.x), Y(n.p.y), 8.5, 0, 7); c.stroke(); });
    c.fillStyle = r.label ? rgba(COL.hot, 0.85) : rgba(COL.live, 0.85); c.strokeStyle = '#fff'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(qx, qy - 9); c.lineTo(qx + 9, qy); c.lineTo(qx, qy + 9); c.lineTo(qx - 9, qy); c.closePath(); c.fill(); c.stroke();
    /* a small readout of the vote on the right */
    const rx = ox + m + w * 0.04;
    mono(c, 12, 600); c.textAlign = 'left'; c.fillStyle = '#9aa9bb'; c.fillText('NEIGHBOURS', rx, oy + 16); c.fillText('VOTE', rx, oy + 86);
    mono(c, 30, 600); c.fillStyle = '#eef3f7'; c.fillText('k = 5', rx, oy + 52); c.fillStyle = rgba(COL.live, 1); c.fillText(String(r.n[0]), rx, oy + 122); c.fillStyle = '#9aa9bb'; c.fillText(':', rx + 26, oy + 122); c.fillStyle = rgba(COL.hot, 1); c.fillText(String(r.n[1]), rx + 44, oy + 122);
    mono(c, 11, 500); c.fillStyle = '#c9d1da'; c.fillText(`nearest  ${r.neigh[0].d.toFixed(2)}`, rx, oy + 156); c.fillText(`ring  ${r.radius.toFixed(2)}`, rx, oy + 174);
    mono(c, 13, 700); c.fillStyle = r.label ? rgba(COL.hot, 1) : rgba(COL.live, 1); c.fillText(`→ class ${r.label ? 'B' : 'A'}`, rx, oy + 200);
  }

  /* ------------------------------------------------------------ scene 4: a tree being grown */

  const BS = {};
  function sceneBranch(c, t, w, h) {
    if (!BS.hist) { const d = window.BR.dataFor(window.BR.LEVELS[5]); BS.train = d.train; BS.hist = window.TR.greedy(d.train, 6).history; }
    gridBg(c, w, h);
    const m = Math.min(w, h) * 0.88, ox = (w - m) / 2 - w * 0.12, oy = (h - m) / 2, S = m / 6, X = x => ox + (x + 3) * S, Y = y => oy + (3 - y) * S;
    const H = BS.hist, per = 1.5, total = H.length * per + 1.8, tt = t % total, step = Math.min(H.length - 1, Math.floor(tt / per)), within = tt - step * per;
    const tree = H[step], TR = window.TR;
    c.strokeStyle = 'rgba(176,214,255,.35)'; c.lineWidth = 1.5; c.strokeRect(ox, oy, m, m);
    TR.leaves(tree).forEach(l => { c.fillStyle = l.label ? rgba(COL.hot, 0.17) : rgba(COL.live, 0.14); c.fillRect(X(l.b.x0), Y(l.b.y1), (l.b.x1 - l.b.x0) * S, (l.b.y1 - l.b.y0) * S); });
    const splits = TR.nodes(tree).filter(n => n.split), newest = splits.reduce((b, n) => (n.right.id > (b ? b.right.id : -1) ? n : b), null);
    splits.forEach(n => {
      const s = n.split, k = n === newest && step > 0 ? ease(clamp(within / 0.5)) : 1;
      c.strokeStyle = '#eef3f7'; c.lineWidth = 2; c.beginPath();
      if (s.axis === 'x') { const y0 = Y(n.b.y1), y1 = Y(n.b.y0); c.moveTo(X(s.t), y0); c.lineTo(X(s.t), y0 + (y1 - y0) * k); } else { const x0 = X(n.b.x0), x1 = X(n.b.x1); c.moveTo(x0, Y(s.t)); c.lineTo(x0 + (x1 - x0) * k, Y(s.t)); }
      c.stroke();
    });
    BS.train.forEach(p => { const x = X(p.x), y = Y(p.y); c.lineWidth = 1.4; c.strokeStyle = '#081a31'; if (p.c) { c.fillStyle = '#ec6842'; rr(c, x - 4.5, y - 4.5, 9, 9, 2); c.fill(); c.stroke(); } else { c.fillStyle = '#00a6d6'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.stroke(); } });
    /* a small readout of the tree on the right */
    const leaves = TR.leaves(tree), acc = TR.accuracy(tree, BS.train);
    const rx = ox + m + w * 0.04, rw = w - rx - w * 0.04;
    mono(c, 12, 600); c.textAlign = 'left'; c.fillStyle = '#9aa9bb'; c.fillText('LEAVES', rx, oy + 16); c.fillText('TRAIN ACC', rx, oy + 86);
    mono(c, 30, 600); c.fillStyle = '#eef3f7'; c.fillText(String(leaves.length), rx, oy + 52); c.fillStyle = acc > 0.9 ? '#6cc24a' : '#eef3f7'; c.fillText(Math.round(acc * 100) + '%', rx, oy + 122);
    mono(c, 11, 500); c.fillStyle = '#c9d1da';
    const last = splits.length ? newest : null; if (last) { c.fillText(`${last.split.axis === 'x' ? 'x₁' : 'x₂'} ≤ ${last.split.t.toFixed(2)}`, rx, oy + 156); c.fillText('best Gini gain', rx, oy + 174); }
  }

  /* ------------------------------------------------------------ the viewer */

  const CAT = window.PAI_CATALOG, SCENES = window.PAI_SCENES || {}, total = String(CAT.GAMES.length).padStart(2, '0');
  const K = { COL, rgba, glow, rr, mono, ui, gridBg, ease, easeIO, clamp };       // what a game's scene.js draws with
  const OWN = { backprop: sceneBackprop, confusion: sceneCall, knn: sceneKnn, branch: sceneBranch };
  const draw = (g, c, t, w, h) => (OWN[g] ? OWN[g](c, t, w, h) : SCENES[g] && SCENES[g].draw(c, t, w, h, K));

  $('#index').innerHTML = CAT.GAMES.map(g => `<li><a class="row" href="${CAT.href(g.key)}" data-game="${g.key}" style="--ac: var(--${g.accent})">
    <span class="row__n num">${g.n}</span>
    <span class="row__main"><span class="row__t">${g.verb}</span><span class="row__m"><b>${g.title}</b> · ${g.real} · ${g.min} min</span></span>
    <span class="row__p" data-progress="${g.key}"></span>
    ${PAI.icon('arrow-right', 'row__go')}</a></li>`).join('');

  let active = 'backprop', t0 = performance.now(), raf = 0, visible = true, size = { w: 0, h: 0, dpr: 1 };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = frame.clientWidth, h = frame.clientHeight;
    if (!w || !h) return;
    size = { w, h, dpr }; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    NS.map = null; drawNow();
  }
  function drawNow() {
    if (!size.w) return;
    const t = (performance.now() - t0) / 1000;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0); ctx.clearRect(0, 0, size.w, size.h);
    ctx.fillStyle = '#0c2340'; ctx.fillRect(0, 0, size.w, size.h);
    ctx.save(); try { draw(active, ctx, PAI.reduced ? 5.6 : t, size.w, size.h); } catch (e) { /* a scene must never break the page */ } ctx.restore();
  }
  function loop() { raf = 0; if (!visible || PAI.reduced) return; drawNow(); raf = requestAnimationFrame(loop); }
  function start() { if (!raf && visible && !PAI.reduced) raf = requestAnimationFrame(loop); }

  function setActive(g) {
    if (g === active) return;
    active = g; t0 = performance.now();
    $$('.row').forEach(r => r.classList.toggle('is-active', r.dataset.game === g));
    const G = CAT.get(g); $('#tbSheet').textContent = `${G.n} / ${total}`; $('#tbTitle').textContent = G.title; $('#tbConcept').textContent = G.concept;
    frame.classList.remove('is-swap'); void frame.offsetWidth; frame.classList.add('is-swap');
    if (PAI.reduced) drawNow(); else start();
  }

  $$('.row').forEach(r => {
    r.addEventListener('pointerenter', () => setActive(r.dataset.game));
    r.addEventListener('focus', () => setActive(r.dataset.game));
  });
  $('.row[data-game="backprop"]').classList.add('is-active');
  new ResizeObserver(resize).observe(frame);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }, { threshold: 0.05 }).observe(frame);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) start(); });
  ['c001', 'c002', 'c003', 'c004', 'c007'].forEach(getImg);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawNow);
  resize(); start();

  /* ------------------------------------------------------------ progress */

  function progressText() {
    const p = PAI.progress.all();
    CAT.GAMES.forEach(g => {
      const node = $(`[data-progress="${g.key}"]`), q = p[g.key] || {}, n = Object.keys(q.levels || {}).length;
      node.innerHTML = g.levels ? (n ? `<b>${n}</b> of ${g.levels} solved` : 'new') : (q.played ? `<b>${q.played}</b> played${q.bestAccuracy != null ? ` · best ${q.bestAccuracy}%` : ''}` : 'new');
    });
    const solved = CAT.GAMES.reduce((s, g) => s + Object.keys((p[g.key] || {}).levels || {}).length, 0), all = CAT.GAMES.reduce((s, g) => s + g.levels, 0);
    if (solved) $('#heroFoot').innerHTML = `You have solved <b>${solved}</b> of ${all} levels. Progress is saved in this browser.`;
    else $('#heroFoot').textContent = 'Start anywhere: each game stands on its own. Progress is saved in this browser.';
  }
  progressText();

  /* ------------------------------------------------------------ the class link and reset */

  const lk = { cards: $('#lkCards'), bots: $('#lkBots'), level: $('#lkLevel'), seed: $('#lkSeed'), out: $('#lkOut') };
  function linkUrl() {
    if (PAI.hosted) return PAI.classCode.make({ cards: clamp(+lk.cards.value || 17, 8, 104), bots: clamp(+lk.bots.value || 3, 1, 4), level: lk.level.value, seed: (lk.seed.value || 'class').trim().slice(0, 24).replace(/\//g, '-') });
    const q = new URLSearchParams({ cards: clamp(+lk.cards.value || 17, 8, 104), bots: clamp(+lk.bots.value || 3, 1, 4), level: lk.level.value, seed: (lk.seed.value || 'class').trim().slice(0, 24) });
    let base; try { base = new URL('games/confusion/index.html', document.baseURI || location.href).href; } catch (e) { base = 'games/confusion/index.html'; }
    return base + '?' + q;
  }
  const paintLink = () => { lk.out.textContent = linkUrl(); };
  Object.values(lk).forEach(n => n && n.addEventListener && n.addEventListener('input', paintLink)); paintLink();
  $('#lkCopy').addEventListener('click', () => PAI.ui.copy(linkUrl(), PAI.hosted ? 'Class code copied.' : 'Link copied.'));
  const un = $('#unlockAll');
  const paintUnlock = () => { const on = !!PAI.store.get('unlockAll', false); un.setAttribute('aria-pressed', String(on)); un.querySelector('span').textContent = on ? 'Every level is open. Lock again' : 'Open every level'; };
  un.addEventListener('click', () => { PAI.store.set('unlockAll', !PAI.store.get('unlockAll', false)); paintUnlock(); PAI.ui.toast(PAI.store.get('unlockAll', false) ? 'Every level is open in this browser.' : 'Levels unlock in order again.'); });
  paintUnlock();
  $('#makeCode').addEventListener('click', () => {
    const name = PAI.store.get('codeName', '');
    const m = PAI.ui.modal({
      title: 'Your progress code',
      html: `<p>Type your name or student number, then copy the code and paste it wherever your teacher asks for it. The code holds that name, today's date and your stars. It is made here and sent nowhere.</p>
        <label class="codebox"><span class="label">Name or student number</span><input type="text" id="pcName" maxlength="40" value="${PAI.esc(name)}" autocomplete="off"></label><output class="codebox__out num" id="pcOut" for="pcName"></output>`,
      actions: [{ label: 'Close' }, { label: 'Copy code', kind: 'go', icon: 'copy', close: false, onClick: () => { if (code()) PAI.ui.copy(code(), 'Progress code copied.'); else inp.focus(); } }],
    });
    const inp = $('#pcName', m.el), out = $('#pcOut', m.el);
    const code = () => (inp.value.trim() ? window.PAI_CODE.encode({ name: inp.value.trim(), date: new Date(), progress: PAI.progress.all() }) : '');
    const paint = () => { PAI.store.set('codeName', inp.value.trim()); out.textContent = code() || 'Type a name to see your code.'; };
    inp.addEventListener('input', paint); paint(); inp.focus();
  });
  $('#resetProg').addEventListener('click', () => {
    PAI.ui.modal({ title: 'Reset progress?', html: '<p>This clears stars, solved levels and best scores saved in this browser. It cannot be undone.</p>', actions: [{ label: 'Cancel' }, { label: 'Reset', kind: 'hot', onClick: () => { PAI.store.set('progress', {}); progressText(); PAI.ui.toast('Progress reset.'); } }] });
  });

  PAI.init();
  /* the topographic ground */
  PAI.mountFx($('#hero'), 'contour-lines', { opacity: 0.16, levels: 14, scale: 1.0, speed: 0.008, calm: 0.6, calmX: 0.25, calmY: 0.55, edge: 0.1, tint: 0.4, shade: 0.5, indexEvery: 5 }, 3);
})();
