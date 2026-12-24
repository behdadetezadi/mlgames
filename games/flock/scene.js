/* Find the Flock on the home page: grey points, three centres, assign and move until they settle. Self-contained. */
(function (root) {
  'use strict';
  const COL = [[0, 166, 214], [236, 104, 66], [255, 209, 92]]; let H = null;
  function build() {
    let a = 20261; const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }, nrm = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.75;
    const P = []; [[0.23, 0.3, 17], [0.73, 0.27, 15], [0.52, 0.74, 18]].forEach(([x, y, n]) => { for (let i = 0; i < n; i++) P.push([x + 0.085 * nrm(), y + 0.095 * nrm()]); });
    let C = [[0.12, 0.72], [0.3, 0.86], [0.5, 0.12]]; const near = p => { let b = 0, d = 9; C.forEach((c, j) => { const q = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2; if (q < d) { d = q; b = j; } }); return b; };
    const R = []; let L = null; for (let r = 0; r < 12; r++) { const L2 = P.map(near); if (L && L2.every((v, i) => v === L[i])) break; L = L2; const C2 = C.map((c, j) => { const m = P.filter((_, i) => L[i] === j); return m.length ? [m.reduce((s, p) => s + p[0], 0) / m.length, m.reduce((s, p) => s + p[1], 0) / m.length] : c; }); const s = P.reduce((v, p, i) => v + (p[0] - C2[L[i]][0]) ** 2 + (p[1] - C2[L[i]][1]) ** 2, 0) / P.length; R.push({ from: C, to: C2, L, s }); C = C2; }
    H = { P, R, C, L };
  }
  function draw(c, t, w, h, K) {
    if (!H) build(); const intro = 0.9, per = Math.min(1.5, 4.3 / H.R.length), total = intro + H.R.length * per + 2.6, tt = t % total, m = Math.min(w, h * 1.34), r = Math.max(4, h * 0.0145);
    K.gridBg(c, w, h); const bw = w * 0.7, X = x => w * 0.04 + x * bw, Y = y => h * 0.05 + y * h * 0.84;
    const i = Math.min(H.R.length - 1, Math.floor((tt - intro) / per)), k = tt < intro ? 0 : K.clamp((tt - intro - i * per) / per, 0, 1), R = i < 0 || tt < intro ? null : H.R[i], mv = R ? K.easeIO(K.clamp((k - 0.4) / 0.5, 0, 1)) : 0;
    const C = R ? R.from.map((f, j) => [f[0] + (R.to[j][0] - f[0]) * mv, f[1] + (R.to[j][1] - f[1]) * mv]) : H.R[0].from, done = tt > intro + H.R.length * per;
    const shape = (x, y, j, q) => { c.beginPath(); if (j === 1) c.rect(x - q * 0.9, y - q * 0.9, q * 1.8, q * 1.8); else if (j === 2) { c.moveTo(x, y - q * 1.25); c.lineTo(x + q * 1.1, y + q * 0.65); c.lineTo(x - q * 1.1, y + q * 0.65); c.closePath(); } else c.arc(x, y, q, 0, 7); };
    if (R) H.P.forEach((p, n) => { const j = R.L[n]; c.strokeStyle = K.rgba(COL[j], 0.36 * K.clamp(k / 0.25, 0, 1)); c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(p[0]), Y(p[1])); c.lineTo(X(C[j][0]), Y(C[j][1])); c.stroke(); });
    H.P.forEach((p, n) => { const j = R ? R.L[n] : -1; shape(X(p[0]), Y(p[1]), Math.max(0, j), r); if (j < 0) { c.strokeStyle = '#9aa9bb'; c.lineWidth = 1.8; } else { c.fillStyle = K.rgba(COL[j], 1); c.fill(); c.strokeStyle = '#081a31'; c.lineWidth = 1.2; } c.stroke(); });
    C.forEach((q, j) => { const a = tt < intro ? K.ease(K.clamp((tt - j * 0.2) / 0.35, 0, 1)) : 1; if (a <= 0) return; if (R && mv > 0 && mv < 1) { c.strokeStyle = K.rgba(COL[j], 0.5); c.lineWidth = 4; c.beginPath(); c.moveTo(X(R.from[j][0]), Y(R.from[j][1])); c.lineTo(X(q[0]), Y(q[1])); c.stroke(); } shape(X(q[0]), Y(q[1]), j, r * 2.1 * a); c.fillStyle = K.rgba(COL[j], 1); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.stroke(); });
    const small = h < 260, rx = w * 0.79, y0 = h * 0.16, word = tt < intro ? 'DROP' : done ? 'SETTLED' : k < 0.4 ? 'ASSIGN' : 'MOVE', col = done ? K.COL.ok : k < 0.4 ? K.COL.live : K.COL.warn;
    c.textAlign = 'left'; K.mono(c, small ? 9.5 : 12, 600); c.fillStyle = '#9aa9bb'; c.fillText('STEP', rx, y0); c.fillText('ROUND', rx, y0 + h * 0.21); c.fillText('SPREAD', rx, y0 + h * 0.42);
    K.mono(c, small ? 12 : 17, 700); c.fillStyle = K.rgba(col, 1); c.fillText(word, rx, y0 + h * 0.075); K.mono(c, small ? 17 : 27, 600); c.fillStyle = '#eef3f7'; c.fillText(String(R ? i + 1 : 0), rx, y0 + h * 0.3); c.fillStyle = done ? K.rgba(K.COL.ok, 1) : '#eef3f7'; c.fillText(R ? (R.s * 100).toFixed(2) : '–', rx, y0 + h * 0.51);
  }
  (root.PAI_SCENES = root.PAI_SCENES || {}).flock = { title: 'Find the Flock', concept: 'k-means clustering', draw };
})(window);
