/* Draw the Line: the home-page scene. A line sweeps through people stacked by score; the ones it gets wrong light up. Self-contained. */
(function (root) {
  'use strict';
  const UP = [0, 0, 1, 0, 1, 1, 2, 1, 3, 3, 4, 5, 6, 6, 5, 4], DN = [6, 7, 8, 8, 7, 6, 5, 4, 4, 3, 2, 2, 1, 1, 0, 0], N = UP.length;
  const STOPS = [0.72, 0.28, 0.5, 0.86, 0.5], HOLD = 1.1, MOVE = 1.7;
  (root.PAI_SCENES = root.PAI_SCENES || {}).line = {
    title: 'Draw the Line', concept: 'thresholds and fairness',
    draw(c, t, w, h, K) {
      K.gridBg(c, w, h);
      const per = HOLD + MOVE, k = (t % (per * STOPS.length)) / per, i = Math.floor(k), f = K.easeIO(K.clamp(((k - i) * per - HOLD) / MOVE, 0, 1)), v = STOPS[i] + (STOPS[(i + 1) % STOPS.length] - STOPS[i]) * f;
      const x0 = w * 0.06, W = w * 0.64, cw = W / N, d = Math.min(cw * 0.92, h * 0.053), band = h * 0.075, ay = h * 0.46, lx = x0 + v * W; let tp = 0, fp = 0, P = 0, M = 0;
      c.fillStyle = K.rgba(K.COL.warn, 0.07); c.fillRect(lx, h * 0.08, x0 + W - lx, h * 0.84);
      c.strokeStyle = 'rgba(176,214,255,.35)'; c.lineWidth = 1; c.beginPath(); [ay - band / 2, ay + band / 2].forEach(y => { c.moveTo(x0, y); c.lineTo(x0 + W, y); }); c.stroke();
      const dot = (b, j, y) => {
        const cx = x0 + (b + 0.5) * cw, cy = y ? ay - band / 2 - (j + 0.5) * d : ay + band / 2 + (j + 0.5) * d, on = (b + 0.5) / N >= v, bad = on !== !!y, r = d * 0.43;
        if (y) { P++; if (on) tp++; } else { M++; if (on) fp++; }
        c.fillStyle = K.rgba(y ? K.COL.hot : K.COL.live, bad ? 1 : 0.55); if (y) K.rr(c, cx - r, cy - r, 2 * r, 2 * r, r * 0.35); else { c.beginPath(); c.arc(cx, cy, r, 0, 7); } c.fill(); if (bad) { c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.2, d * 0.1); c.stroke(); }
      };
      for (let b = 0; b < N; b++) { for (let j = 0; j < UP[b]; j++) dot(b, j, 1); for (let j = 0; j < DN[b]; j++) dot(b, j, 0); }
      c.strokeStyle = K.rgba(K.COL.warn, 1); c.lineWidth = 2.6; c.beginPath(); c.moveTo(lx, h * 0.08); c.lineTo(lx, h * 0.92); c.stroke();
      const gw = Math.max(36, w * 0.075), gh = Math.max(20, band * 0.95); c.fillStyle = K.rgba(K.COL.warn, 1); K.rr(c, lx - gw / 2, ay - gh / 2, gw, gh, 5); c.fill();
      const sm = h < 260; K.mono(c, sm ? 11 : 13, 700); c.fillStyle = '#081a31'; c.textAlign = 'center'; c.fillText(String(Math.round(v * 100)), lx, ay + (sm ? 4 : 4.6));
      const rx = x0 + W + w * 0.05, S = sm ? 0.72 : 1, put = (y, a, b, col) => { K.mono(c, 11 * (sm ? 0.86 : 1), 600); c.textAlign = 'left'; c.fillStyle = '#9aa9bb'; c.fillText(a, rx, y); K.mono(c, 30 * S, 600); c.fillStyle = col; c.fillText(b, rx, y + 36 * S); };
      put(h * 0.16, 'FOUND', Math.round(tp / P * 100) + '%', K.rgba(K.COL.hot, 1)); put(h * 0.42, 'FALSE ALARMS', Math.round(fp / M * 100) + '%', K.rgba(K.COL.live, 1)); put(h * 0.68, 'FLAGS RIGHT', Math.round(tp / Math.max(1, tp + fp) * 100) + '%', '#eef3f7');
    },
  };
})(window);
