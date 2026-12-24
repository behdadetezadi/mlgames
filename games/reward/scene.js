/* Learn by Doing: the looping picture on the home page. Self-contained: a tiny Q-learner trained once, then replayed. */
(function () {
  'use strict';
  const W = 7, H = 5, MAP = ['.......', '.###...', 'S..#.#.', '.#...#G', '.......'].join(''), START = MAP.indexOf('S'), GOAL = MAP.indexOf('G'), DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1], N = 26;
  let snaps = null;
  function train() {
    let a = 7; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }, q = new Float32Array(W * H * 4); snaps = [];
    const go = (s, k) => { const r = Math.floor(s / W) + DR[k], c = s % W + DC[k]; return r < 0 || c < 0 || r >= H || c >= W || MAP[r * W + c] === '#' ? s : r * W + c; };
    const top = s => Math.max(q[s * 4], q[s * 4 + 1], q[s * 4 + 2], q[s * 4 + 3]), arg = s => { const m = top(s); const o = [0, 1, 2, 3].filter(k => q[s * 4 + k] === m); return o[Math.floor(rnd() * o.length)]; };
    for (let e = 0; e < N; e++) { let s = START; const path = [s]; for (let k = 0; k < 160 && s !== GOAL; k++) { const m = rnd() < 0.12 ? Math.floor(rnd() * 4) : arg(s), t = go(s, m); q[s * 4 + m] += 0.6 * ((t === GOAL ? 1 : 0.93 * top(t)) - q[s * 4 + m]); s = t; path.push(s); } snaps.push({ q: q.slice(), path }); }
  }
  (window.PAI_SCENES = window.PAI_SCENES || {}).reward = {
    title: 'Learn by Doing', concept: 'reinforcement learning',
    draw(c, t, w, h, K) {
      if (!snaps) train(); K.gridBg(c, w, h);
      const per = 0.42, tt = t % (N * per + 2.2), i = Math.min(N - 1, Math.floor(tt / per)), f = i === N - 1 ? K.clamp((tt - (N - 1) * per) / 2, 0, 1) : K.clamp((tt - i * per) / per, 0, 1), sn = snaps[i], q = (i ? snaps[i - 1] : { q: new Float32Array(W * H * 4) }).q;
      const cs = Math.min(w * 0.68 / W, h * 0.86 / H), ox = w * 0.045, oy = (h - cs * H) / 2, X = s => ox + (s % W + 0.5) * cs, Y = s => oy + (Math.floor(s / W) + 0.5) * cs, R = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let s = 0; s < W * H; s++) {
        const x = X(s), y = Y(s), u = cs / 2 - 1.5; c.fillStyle = MAP[s] === '#' ? '#07152a' : '#10294a'; c.fillRect(x - cs / 2 + 0.5, y - cs / 2 + 0.5, cs - 1, cs - 1); if (MAP[s] === '#' || s === GOAL) continue;
        let m = 0, b = -1; for (let k = 0; k < 4; k++) { const v = q[s * 4 + k]; if (v > m) { m = v; b = k; } if (v < 0.01) continue; const [dx, dy] = R[k]; c.fillStyle = K.rgba(K.COL.ok, 0.1 + 0.7 * v); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (dx - dy) * u, y + (dy - dx) * u); c.lineTo(x + (dx + dy) * u, y + (dy + dx) * u); c.closePath(); c.fill(); }
        if (b >= 0) { const [dx, dy] = R[b], l = cs * 0.15; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.6, cs * 0.05); c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - dx * l, y - dy * l); c.lineTo(x + dx * l, y + dy * l); c.moveTo(x - dy * l, y - dx * l); c.lineTo(x + dx * l, y + dy * l); c.lineTo(x + dy * l, y + dx * l); c.stroke(); }
      }
      const gx = X(GOAL), gy = Y(GOAL), z = cs / 52; K.glow(c, gx, gy, cs * 0.16, K.COL.warn, 0.5); c.fillStyle = '#ffb81c'; c.beginPath(); [[4, -18], [-10, 3], [-1, 3], [-4, 18], [10, -4], [1, -4]].forEach(([a, b], k) => (k ? c.lineTo(gx + a * z, gy + b * z) : c.moveTo(gx + a * z, gy + b * z))); c.closePath(); c.fill();
      const p = sn.path, u = f * (p.length - 1), j = Math.min(p.length - 2, Math.floor(u)), v = u - j, bx = X(p[j]) + (X(p[j + 1]) - X(p[j])) * v, by = Y(p[j]) + (Y(p[j + 1]) - Y(p[j])) * v;
      c.strokeStyle = K.rgba(K.COL.warn, 0.7); c.lineWidth = Math.max(2, cs * 0.06); c.beginPath(); for (let k = Math.max(0, j - 14); k <= j; k++) (k === Math.max(0, j - 14) ? c.moveTo(X(p[k]), Y(p[k])) : c.lineTo(X(p[k]), Y(p[k]))); c.lineTo(bx, by); c.stroke();
      const r = cs * 0.25; c.strokeStyle = '#eef3f7'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, by - r); c.lineTo(bx, by - r * 1.5); c.stroke(); c.fillStyle = '#ffb81c'; c.beginPath(); c.arc(bx, by - r * 1.6, r * 0.26, 0, 7); c.fill(); c.fillStyle = '#eef3f7'; K.rr(c, bx - r * 1.1, by - r, r * 2.2, r * 1.9, r * 0.5); c.fill(); c.fillStyle = '#00a6d6'; [-1, 1].forEach(d => { c.beginPath(); c.arc(bx + d * r * 0.45, by - r * 0.1, r * 0.26, 0, 7); c.fill(); });
      const rx = ox + cs * W + w * 0.035, sm = h < 260; c.textAlign = 'left'; K.mono(c, sm ? 9.5 : 12, 600); c.fillStyle = '#9aa9bb'; c.fillText('TRIP', rx, oy + 14); c.fillText('STEPS', rx, oy + (sm ? 62 : 88)); K.mono(c, sm ? 20 : 30, 600); c.fillStyle = '#eef3f7'; c.fillText(String(i + 1), rx, oy + (sm ? 38 : 50)); c.fillStyle = p.length <= 14 ? '#6cc24a' : '#eef3f7'; c.fillText(String(p.length - 1), rx, oy + (sm ? 86 : 124));
      const hh = cs * H - (sm ? 104 : 150), hy = oy + cs * H, ww = w - rx - w * 0.04; if (hh > 20) for (let k = 0; k <= i; k++) { const a = Math.min(1, (snaps[k].path.length - 1) / 110) * hh; c.fillStyle = k === i ? '#ffb81c' : K.rgba(K.COL.live, 0.75); c.fillRect(rx + k * ww / N, hy - a, Math.max(1.5, ww / N - 1.5), a); }
    },
  };
})();
