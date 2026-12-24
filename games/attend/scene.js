/* Pay Attention, for the home page: each word of a sentence looks back in turn, and the arcs show how much it takes from whom.
   Made-up shares, in the spirit of level 1. */
(window.PAI_SCENES = window.PAI_SCENES || {}).attend = {
  title: 'Pay Attention', concept: 'attention',
  draw(c, t, w, h, K) {
    const W = ['The', 'cup', 'will', 'not', 'fit:', 'it', 'is', 'big'];
    const R = [[1, [0.84, 0.16]], [4, [0.05, 0.5, 0.12, 0.25, 0.08]], [5, [0.03, 0.82, 0.02, 0.03, 0.07, 0.03]], [7, [0.02, 0.36, 0.02, 0.1, 0.06, 0.34, 0.05, 0.05]]];
    const per = 2.6, i = Math.floor(t / per) % R.length, tt = t % per, f = R[i][0], P = R[i][1], k = K.ease(K.clamp(tt / 0.8, 0, 1)), out = K.clamp((per - tt) / 0.3, 0, 1);
    K.gridBg(c, w, h);
    const small = w < 440, fs = small ? 15 : 22, y = h * 0.66; K.ui(c, fs, 700); c.textAlign = 'center';
    const wd = W.map(s => c.measureText(s).width + (small ? 11 : 17)), gap = small ? 4 : 7, sum = wd.reduce((a, b) => a + b, 0) + gap * (W.length - 1), X = []; let x = (w - sum) / 2; wd.forEach(d => { X.push(x + d / 2); x += d + gap; });
    const top = P.indexOf(Math.max(...P));
    P.forEach((p, j) => {
      const self = j === f, x0 = X[f], x1 = X[j], y0 = y - fs * 1.05, H = self ? h * 0.13 : Math.min(h * 0.62, h * 0.16 + Math.abs(x1 - x0) * 0.62), col = j === top ? K.COL.ok : K.COL.live;
      c.strokeStyle = K.rgba(col, (0.25 + 0.75 * p) * out); c.lineWidth = (1.2 + p * (small ? 10 : 15)) * k; c.lineCap = 'round'; c.beginPath();
      if (self) { c.moveTo(x0 - 7, y0); c.bezierCurveTo(x0 - 20, y0 - H, x0 + 20, y0 - H, x0 + 7, y0); } else { c.moveTo(x0, y0); c.bezierCurveTo(x0, y0 - H, x1, y0 - H, x1, y0); } c.stroke();
      if (j === top && !self) { const m = ((t * 0.7) % 1), u = 1 - m, bx = u * u * u * x1 + 3 * u * u * m * x1 + 3 * u * m * m * x0 + m * m * m * x0, by = u * u * u * y0 + 3 * u * u * m * (y0 - H) + 3 * u * m * m * (y0 - H) + m * m * m * y0; K.glow(c, bx, by, small ? 3 : 4.5, K.COL.chalk, out); }
      K.mono(c, small ? 10 : 13, 600); c.fillStyle = K.rgba(j === top ? K.COL.ok : K.COL.dim, out); c.fillText(Math.round(p * 100) + '%', x1, y + fs * 1.5);
    });
    c.lineCap = 'butt';
    W.forEach((s, j) => {
      const on = j === f, hit = j === top && k > 0.5; K.rr(c, X[j] - wd[j] / 2, y - fs * 0.95, wd[j], fs * 1.6, 6);
      c.fillStyle = on ? K.rgba(K.COL.hot, 0.18) : hit ? K.rgba(K.COL.ok, 0.16) : '#0c2340'; c.fill(); c.strokeStyle = on ? K.rgba(K.COL.hot, 1) : hit ? K.rgba(K.COL.ok, 0.9) : 'rgba(176,214,255,.3)'; c.lineWidth = 1.6; c.stroke();
      K.ui(c, fs, 700); c.fillStyle = on ? K.rgba(K.COL.hot, 1) : j > f ? K.rgba(K.COL.dim, 0.55) : '#eef3f7'; c.fillText(s, X[j], y + fs * 0.17);
    });
    K.mono(c, small ? 10.5 : 13, 600); c.textAlign = 'left'; const lx = small ? 14 : 22;
    c.fillStyle = K.rgba(K.COL.hot, 1); c.fillText(`“${W[f].replace(':', '')}” looks back`, lx, h - (small ? 26 : 40)); c.fillStyle = '#c9d1da'; c.fillText('softmax(q · k)', lx, h - (small ? 11 : 20));
  },
};
