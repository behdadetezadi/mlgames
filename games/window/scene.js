/* The home-page picture for Slide the Window: a filter slides over a small drawing and the edge map appears cell by cell. */
(function (root) {
  'use strict';
  const IMG = ['0000000000', '0088888800', '0088888800', '0088000000', '0088888800', '0000008800', '0000008800', '0088888800', '0088888000', '0000000000'].map(r => r.split('').map(Number));
  const KERS = [{ k: [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]], n: 'vertical edges' }, { k: [[1, 1, 1], [0, 0, 0], [-1, -1, -1]], n: 'ink above, paper below' }];
  const conv = k => Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => { let s = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s += IMG[r + i][c + j] * k[i][j]; return s; }));
  const OUT = KERS.map(x => conv(x.k));
  const tone = v => { const t = v / 8 * 0.9, a = [10, 29, 54], b = [238, 243, 247]; return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`; };
  (root.PAI_SCENES = root.PAI_SCENES || {}).window = {
    title: 'Slide the Window', concept: 'convolution',
    draw(c, t, w, h, K) {
      K.gridBg(c, w, h);
      const per = 7.6, which = Math.floor(t / per) % 2, tt = t % per, cs = Math.min(w * 0.039, h * 0.073), x0 = w * 0.055, y0 = (h - 10 * cs) / 2 + h * 0.02, x1 = w - 8 * cs - w * 0.055, y1 = y0 + cs, ker = KERS[which].k, out = OUT[which];
      const n = K.clamp(tt / 5.4, 0, 1) * 64, i = Math.min(63, Math.floor(n)), r = Math.floor(i / 8), q = i % 8, done = n >= 64, small = h < 260;
      const cell = (x, y, s, f) => { c.fillStyle = f; c.fillRect(x + 0.5, y + 0.5, s - 1, s - 1); };
      IMG.forEach((row, a) => row.forEach((v, b) => cell(x0 + b * cs, y0 + a * cs, cs, tone(v))));
      out.forEach((row, a) => row.forEach((v, b) => { const on = a * 8 + b < n; cell(x1 + b * cs, y1 + a * cs, cs, on && v ? K.rgba(v < 0 ? K.COL.hot : K.COL.live, 0.25 + 0.75 * Math.min(1, Math.abs(v) / 24)) : 'rgba(170,195,225,.06)'); }));
      c.lineWidth = 1.4; c.strokeStyle = 'rgba(176,214,255,.35)'; c.strokeRect(x0, y0, 10 * cs, 10 * cs); c.strokeRect(x1, y1, 8 * cs, 8 * cs);
      if (!done) {
        const wx = x0 + q * cs, wy = y0 + r * cs, ox = x1 + q * cs, oy = y1 + r * cs;
        c.fillStyle = K.rgba(K.COL.live, 0.08); c.strokeStyle = K.rgba(K.COL.live, 0.4); c.lineWidth = 1; c.beginPath(); c.moveTo(wx + 3 * cs, wy); c.lineTo(ox, oy); c.lineTo(ox, oy + cs); c.lineTo(wx + 3 * cs, wy + 3 * cs); c.closePath(); c.fill(); c.stroke();
        c.strokeStyle = K.rgba(K.COL.live, 1); c.lineWidth = 2.6; c.strokeRect(wx, wy, 3 * cs, 3 * cs); c.strokeRect(ox, oy, cs, cs);
      }
      /* the filter, in the gap between the two grids */
      const kc = Math.min(cs * 1.05, (x1 - x0 - 10 * cs) / 3 - 6), kx = (x0 + 10 * cs + x1) / 2 - 1.5 * kc, ky = y0 + 10 * cs - 3 * kc - (small ? 18 : 0);
      ker.forEach((row, a) => row.forEach((v, b) => { cell(kx + b * kc, ky + a * kc, kc, v < 0 ? K.rgba(K.COL.hot, 1) : v > 0 ? K.rgba(K.COL.live, 1) : '#163860'); K.mono(c, kc * 0.46, 700); c.fillStyle = v ? '#081a31' : '#c9d1da'; c.textAlign = 'center'; c.fillText(v < 0 ? '−1' : String(v), kx + (b + 0.5) * kc, ky + (a + 0.66) * kc); }));
      K.mono(c, small ? 9.5 : 12, 600); c.textAlign = 'left'; c.fillStyle = '#9aa9bb'; c.fillText('PICTURE', x0, y0 - 9); c.fillText('OUTPUT', x1, y1 - 9);
      c.textAlign = 'right'; c.fillStyle = done ? K.rgba(K.COL.ok, 1) : '#c9d1da'; c.fillText(KERS[which].n, x1 + 8 * cs, y1 + 8 * cs + (small ? 13 : 19));
    },
  };
})(window);
