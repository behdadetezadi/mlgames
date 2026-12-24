/* Roll Downhill on the home page: a ball coasts across a contour map, through a hollow and into the deepest valley. Self-contained. */
(function (root) {
  'use strict';
  const HOLES = [[-2.6, 1.6, 3, 0.95], [2.2, -1.5, 7, 1.35], [1.6, 2.9, 2.4, 0.8], [-2.2, -2.8, 2.2, 0.8]];
  const f = (x, y) => HOLES.reduce((v, h) => v - h[2] * Math.exp(-((x - h[0]) ** 2 + (y - h[1]) ** 2) / (2 * h[3] * h[3])), -3 + 0.08 * (x * x + y * y));
  const g = (x, y) => HOLES.reduce((v, h) => { const k = h[2] * Math.exp(-((x - h[0]) ** 2 + (y - h[1]) ** 2) / (2 * h[3] * h[3])) / (h[3] * h[3]); return [v[0] + k * (x - h[0]), v[1] + k * (y - h[1])]; }, [0.16 * x, 0.16 * y]);
  function roll(beta) { let p = [-4.1, 3.4], v = [0, 0]; const out = [p]; for (let i = 0; i < 60; i++) { const s = g(p[0], p[1]); v = [beta * v[0] + s[0], beta * v[1] + s[1]]; p = [p[0] - 0.2 * v[0], p[1] - 0.2 * v[1]]; out.push(p); } return out; }
  let map = null, runs = null;
  const HW = 6.2, HH = 5;                          // half width and height of the piece of map on show

  function build(w, h) {
    const n = 150, m = Math.round(n * h / w), cv = document.createElement('canvas'); cv.width = n; cv.height = m;
    const c = cv.getContext('2d'), img = c.createImageData(n, m), z = new Float64Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) z[j * n + i] = f((i / (n - 1) * 2 - 1) * HW, (1 - j / (m - 1) * 2) * HH);
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    for (let i = 0; i < z.length; i++) { const t = Math.pow(Math.min(1, Math.max(0, (z[i] + 9.5) / 10.5)), 0.85), k = t < 0.35 ? mix([40, 178, 214], [17, 84, 130], t / 0.35) : mix([17, 84, 130], [10, 30, 56], (t - 0.35) / 0.65); img.data.set([k[0], k[1], k[2], 255], i * 4); }
    c.putImageData(img, 0, 0);
    /* rings, as line pieces in screen units */
    const seg = [], sx = w / (n - 1), sy = h / (m - 1);
    for (let lev = -9; lev < 2; lev += 0.75) for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = z[j * n + i], b = z[j * n + i + 1], d = z[(j + 1) * n + i], e = z[(j + 1) * n + i + 1], p = [];
      if ((a < lev) !== (b < lev)) p.push([i + (lev - a) / (b - a), j]); if ((b < lev) !== (e < lev)) p.push([i + 1, j + (lev - b) / (e - b)]);
      if ((d < lev) !== (e < lev)) p.push([i + (lev - d) / (e - d), j + 1]); if ((a < lev) !== (d < lev)) p.push([i, j + (lev - a) / (d - a)]);
      if (p.length >= 2) seg.push([p[0][0] * sx, p[0][1] * sy, p[1][0] * sx, p[1][1] * sy]);
    }
    /* paint the rings once at screen size, so a frame is a single image */
    const big = document.createElement('canvas'), q = 2; big.width = Math.round(w * q); big.height = Math.round(h * q); const o = big.getContext('2d'); o.scale(q, q);
    o.imageSmoothingEnabled = true; o.drawImage(cv, 0, 0, w, h); o.strokeStyle = 'rgba(200,230,245,.26)'; o.lineWidth = 1; o.beginPath(); seg.forEach(s => { o.moveTo(s[0], s[1]); o.lineTo(s[2], s[3]); }); o.stroke();
    map = { w, h, cv: big };
  }

  function draw(c, t, w, h, K) {
    if (!map || map.w !== w || map.h !== h) build(w, h);
    if (!runs) runs = [roll(0), roll(0.9)];
    c.drawImage(map.cv, 0, 0, w, h);
    const X = x => (x / HW + 1) / 2 * w, Y = y => (1 - y / HH) / 2 * h, small = h < 260, per = 10, tt = t % per;
    /* first without momentum (it stops in the hollow), then with */
    const part = (path, k) => { const n = K.clamp(k, 0, 1) * (path.length - 1), i = Math.floor(n), q = n - i, a = path[i], b = path[Math.min(path.length - 1, i + 1)]; return { i, p: [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q] }; };
    const trail = (path, s, col, a) => { c.strokeStyle = K.rgba(col, a); c.lineWidth = small ? 2 : 2.8; c.lineJoin = c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= s.i; i++) c.lineTo(X(path[i][0]), Y(path[i][1])); c.lineTo(X(s.p[0]), Y(s.p[1])); c.stroke(); };
    const A = part(runs[0], K.ease(K.clamp((tt - 0.3) / 1.6, 0, 1))), B = part(runs[1], (tt - 2.4) / 4.6), second = tt > 2.4;
    trail(runs[0], A, K.COL.chalk, second ? 0.35 : 0.8); if (second) trail(runs[1], B, K.COL.hot, 0.95);
    if (second) { c.fillStyle = K.rgba(K.COL.chalk, 0.6); c.beginPath(); c.arc(X(A.p[0]), Y(A.p[1]), small ? 3.5 : 5, 0, 7); c.fill(); }
    const s = second ? B : A, bx = X(s.p[0]), by = Y(s.p[1]);
    K.glow(c, bx, by, small ? 6 : 8, K.COL.chalk); c.strokeStyle = '#081a31'; c.lineWidth = 2; c.beginPath(); c.arc(bx, by, small ? 6 : 8, 0, 7); c.stroke();
    const depth = -f(s.p[0], s.p[1]), cap = second ? (tt > 7 ? ['LANDED', K.COL.ok] : ['MOMENTUM 0.9', K.COL.hot]) : ['NO MOMENTUM', K.COL.chalk];
    c.fillStyle = 'rgba(8,26,49,.72)'; const bw = small ? 128 : 172, bh = small ? 42 : 54; K.rr(c, small ? 10 : 16, h - bh - (small ? 10 : 16), bw, bh, 4); c.fill();
    c.textAlign = 'left'; K.mono(c, small ? 10.5 : 12, 600); c.fillStyle = K.rgba(cap[1], 1); c.fillText(cap[0], small ? 20 : 30, h - (small ? 35 : 47));
    c.fillStyle = '#eef3f7'; K.mono(c, small ? 11 : 13, 500); c.fillText(`depth ${depth.toFixed(1)} m`, small ? 20 : 30, h - (small ? 19 : 27));
  }
  (root.PAI_SCENES = root.PAI_SCENES || {}).descent = { title: 'Roll Downhill', concept: 'gradient descent', draw };
})(window);
