/* Find the Flock: the game. One canvas for the map, the plot or the picture; the side panel shows the arithmetic. */
(function () {
  'use strict';
  const { $, $$, esc, clamp } = PAI, F = window.FL, { LEVELS, dataFor, PAL } = window.FL_LEVELS, ui = PAI.ui, sfx = PAI.sfx;

  /* a colour and a marker shape for every group. The order keeps neighbours apart for red-green colour blindness too */
  const COL = ['#00a6d6', '#ec6842', '#ffd15c', '#eef3f7', '#5b7cfa', '#ef60a3', '#c04a92', '#b8652c'];
  const NAVY = '#081a31', OK = '#6cc24a', WARN = '#ffb81c';
  const SHAPES = (() => {
    const poly = (n, a0, r0) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * Math.PI / n, r = Array.isArray(r0) ? r0[i % r0.length] : r0; return [r * Math.cos(a), r * Math.sin(a)]; });
    const P = Math.PI / 2, w = 0.36, plus = [[-w, -1], [w, -1], [w, -w], [1, -w], [1, w], [w, w], [w, 1], [-w, 1], [-w, w], [-1, w], [-1, -w], [-w, -w]].map(p => p.map(v => v * 1.05));
    const rot = (ps, a) => ps.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
    return [null, [[-0.88, -0.88], [0.88, -0.88], [0.88, 0.88], [-0.88, 0.88]], poly(3, -P, 1.25), poly(4, -P, 1.22), plus, poly(3, P, 1.25), poly(10, -P, [1.3, 0.62]), rot(plus, Math.PI / 4)];
  })();
  const shapeName = ['circle', 'square', 'triangle', 'diamond', 'plus', 'upside-down triangle', 'star', 'cross'];
  function trace(c, j, x, y, r) { c.beginPath(); const s = SHAPES[j % 8]; if (!s) { c.arc(x, y, r, 0, 7); return; } s.forEach((p, i) => (i ? c.lineTo(x + p[0] * r, y + p[1] * r) : c.moveTo(x + p[0] * r, y + p[1] * r))); c.closePath(); }
  const shapeSvg = (j, x, y, r, extra) => { const s = SHAPES[j % 8]; return s ? `<polygon points="${s.map(p => `${(x + p[0] * r).toFixed(1)},${(y + p[1] * r).toFixed(1)}`).join(' ')}" fill="${COL[j % 8]}" ${extra || ''}/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${COL[j % 8]}" ${extra || ''}/>`; };
  const mk = j => `<svg class="mk" viewBox="0 0 20 20" role="img" aria-label="${shapeName[j % 8]}">${shapeSvg(j, 10, 10, 7)}</svg>`;

  const cv = $('#plane'), ctx = cv.getContext('2d');
  const D = { inspect: $('#inspect'), fig: $('#sidefig'), legend: $('#legend'), kRange: $('#kRange'), kOut: $('#kOut'), wRange: $('#wRange'), wOut: $('#wOut'), chips: $('#chips'), submit: $('#btnSubmit'), submitLbl: $('#submitLbl'), assign: $('#btnAssign'), move: $('#btnMove'), random: $('#btnRandom'), spread: $('#btnSpread'), orig: $('#btnOrig'), reset: $('#btnReset') };
  const S = { lv: null, tok: 0, busy: false };
  const f2 = v => PAI.fmt.n(v, 2), f3 = v => PAI.fmt.n(v, 3), pct = v => Math.round(v * 100) + '%', plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const num = v => (v < 0 ? `(${PAI.fmt.n(v, 2)})` : PAI.fmt.n(v, 2));

  /* ------------------------------------------------------------ what the points look like to k-means */

  const SHAPE_F = [
    { key: 'x', name: 'east', get: p => p.x }, { key: 'y', name: 'north', get: p => p.y },
    { key: 'd', name: 'distance from the pin', get: p => Math.hypot(p.x - S.pin[0], p.y - S.pin[1]) },
    { key: 'a', name: 'direction from the pin', get: p => Math.atan2(p.y - S.pin[1], p.x - S.pin[0]) },
  ];

  /* the axes of the plot: for the penguins they follow the chosen measurements */
  function axes() {
    const lv = S.lv; if (lv.mode !== 'real') return null;
    const on = S.on.slice().sort((a, b) => a - b), a = on[0], b = on.length > 1 ? on[1] : [0, 1, 2, 3].find(i => i !== a); return [a, b];
  }
  const wx = p => (S.lv.mode === 'real' ? p.f[S.ax[0]] : p.x), wy = p => (S.lv.mode === 'real' ? p.f[S.ax[1]] : p.y);

  /* build S.X (the points in the space the distances use) and S.toModel (the same for any spot on the plot, or null) */
  function buildModel() {
    const lv = S.lv, P = S.pts, m = lv.mode; S.toModel = (x, y) => [x, y]; S.names = ['east', 'north'];
    if (m === 'scale') { S.X = P.map(p => [p.x * S.w, p.y]); S.toModel = (x, y) => [x * S.w, y]; S.names = ['distance', 'trips']; }
    else if (m === 'shape') {
      const fs = S.on.map(i => SHAPE_F[i]), raw = P.map(p => fs.map(f => f.get(p))), st = F.stats(raw); S.stats = st;
      S.X = raw.map(r => r.map((v, d) => (v - st.m[d]) / st.sd[d])); S.toModel = (x, y) => fs.map((f, d) => (f.get({ x, y }) - st.m[d]) / st.sd[d]); S.names = fs.map(f => f.name);
    } else if (m === 'real') {
      S.ax = axes(); const on = S.on, raw = P.map(p => on.map(i => p.f[i])), st = S.std ? F.stats(raw) : { m: on.map(() => 0), sd: on.map(() => 1) };
      S.X = raw.map(r => r.map((v, d) => (v - st.m[d]) / st.sd[d])); S.names = on.map(i => lv.features[i].short);
      const at = on.map(i => S.ax.indexOf(i)); S.toModel = on.length > 2 ? null : (x, y) => on.map((_, d) => ((at[d] === 0 ? x : y) - st.m[d]) / st.sd[d]);
      S.view = { x0: lv.features[S.ax[0]].lo, x1: lv.features[S.ax[0]].hi, y0: lv.features[S.ax[1]].lo, y1: lv.features[S.ax[1]].hi };
    } else S.X = P.map(p => [p.x, p.y]);
  }

  /* the average position of every group on the plot */
  const groupMeans = k => { const s = Array.from({ length: k }, () => [0, 0, 0]); S.pts.forEach((p, i) => { const g = s[S.L[i]]; g[0] += wx(p); g[1] += wy(p); g[2]++; }); return s.map(g => (g[2] ? [g[0] / g[2], g[1] / g[2]] : [NaN, NaN])); };

  const solveK = k => F.best(S.X, k, F.rngFor(`flock-${S.lv.id}-${k}`), 12);

  /* levels where the computer runs k-means for you: run it, keep the numbers of the groups steady, glide the centres over */
  function recompute(quiet) {
    const old = S.CW, oldAx = String(S.ax || ''); buildModel();
    const b = solveK(S.k), L0 = b.L; S.L = L0; let CW = groupMeans(S.k);
    const norm = c => [(c[0] - S.view.x0) / (S.view.x1 - S.view.x0), (c[1] - S.view.y0) / (S.view.y1 - S.view.y0)];
    const ord = old && old.length && oldAx === String(S.ax || '') && !old.some(c => isNaN(c[0])) ? F.relabel(old.map(norm), CW.map(norm)) : CW.map((_, i) => i).sort((a, c) => CW[a][0] - CW[c][0]);
    const inv = []; ord.forEach((o, n) => (inv[o] = n));
    S.L = L0.map(g => inv[g]); S.C = ord.map(o => b.C[o]); CW = ord.map(o => CW[o]); S.spread = b.spread; S.sil = S.k > 1 ? F.silhouette(S.X, S.L, S.k) : null;
    S.region = null; S.reveal = null; S.CW = CW; if (S.tried) S.tried.set(S.k, { spread: S.spread, sil: S.sil });
    if (S.lv.mode === 'scale') S.shares = ['x', 'y'].map(a => F.explained(S.pts.map(p => p[a]), S.L, S.k));
    const from = CW.map((c, i) => (old && old[i] && oldAx === String(S.ax || '') ? old[i] : c));
    if (quiet) { S.CD = CW; draw(); } else glide(from, CW, 380);
    paintSide();
  }

  /* ------------------------------------------------------------ the canvas */

  const G = { w: 0, h: 0, s: 1, ox: 0, oy: 0, dpr: 1 };
  const vw = () => (S.lv && S.lv.mode === 'palette' ? 800 : 640), vh = () => (S.lv && S.lv.mode === 'palette' ? 604 : 640);
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    G.dpr = Math.min(2, window.devicePixelRatio || 1); G.w = w; G.h = h; cv.width = Math.round(w * G.dpr); cv.height = Math.round(h * G.dpr); draw();
  }
  function fit() { G.s = Math.min(G.w / vw(), G.h / vh()); G.ox = (G.w - vw() * G.s) / 2; G.oy = (G.h - vh() * G.s) / 2; FULL.l = Math.max(54, px(11) * 2.5 + px(14) + 10); FULL.w = FULL.h = 626 - FULL.l; }
  const px = v => Math.max(v, 9.5 / G.s), rad = v => Math.max(v, 3.7 / G.s);                 // small text and dots stay readable on a phone
  const mono = (size, wt) => { ctx.font = `${wt || 500} ${px(size)}px "JetBrains Mono", ui-monospace, monospace`; }, sans = (size, wt) => { ctx.font = `${wt || 600} ${px(size)}px "Bricolage Grotesque", system-ui, sans-serif`; };
  const FULL = { l: 54, t: 14, w: 572, h: 572 };                                                // the frame; fit() widens the margin when small screens need larger text
  const PIC = { l: 40, t: 12, w: 720, h: 480 }, STRIP = { t: 510, h: 52 };

  /* the frame of the plot. In the units level it takes the true proportions of the space the computer sees */
  function box() {
    if (S.lv.mode !== 'scale') return FULL;
    const v = S.view, mw = (v.x1 - v.x0) * S.wShow, mh = v.y1 - v.y0, s = FULL.w / Math.max(mw, mh), w = Math.max(2, mw * s), h = Math.max(2, mh * s);
    return { l: FULL.l + (FULL.w - w) / 2, t: FULL.t + (FULL.h - h) / 2, w, h };
  }
  const X = (x, b) => b.l + (x - S.view.x0) / (S.view.x1 - S.view.x0) * b.w, Y = (y, b) => b.t + b.h - (y - S.view.y0) / (S.view.y1 - S.view.y0) * b.h;
  const toWorld = (vx, vy) => { const b = box(); return [S.view.x0 + (vx - b.l) / b.w * (S.view.x1 - S.view.x0), S.view.y0 + (b.t + b.h - vy) / b.h * (S.view.y1 - S.view.y0)]; };

  const regCv = document.createElement('canvas');
  /* who owns every spot of the plot: the nearest centre, in the space the distances use */
  function drawRegions(b) {
    const show = S.toModel && S.C.length && S.L && !(S.lv.mode === 'hand' && !S.everAssigned); if (!show) return;
    const C = S.regionC || S.C;
    if (!S.region) {
      const n = S.regionC || S.drag != null ? 144 : 384; regCv.width = regCv.height = n; const c = regCv.getContext('2d'), im = c.createImageData(n, n), d = im.data, lab = new Int8Array(n * n), v = S.view;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) lab[j * n + i] = F.nearest(S.toModel(v.x0 + (i + 0.5) / n * (v.x1 - v.x0), v.y1 - (j + 0.5) / n * (v.y1 - v.y0)), C);
      for (let q = 0; q < n * n; q++) {
        const h = COL[lab[q] % 8], edge = (q % n < n - 1 && lab[q] !== lab[q + 1]) || (q < n * (n - 1) && lab[q] !== lab[q + n]);
        d[q * 4] = parseInt(h.slice(1, 3), 16); d[q * 4 + 1] = parseInt(h.slice(3, 5), 16); d[q * 4 + 2] = parseInt(h.slice(5, 7), 16); d[q * 4 + 3] = edge ? 125 : 40;
      }
      c.putImageData(im, 0, 0); S.region = true;
    }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(regCv, b.l, b.t, b.w, b.h);
  }

  function drawAxes(b) {
    const lv = S.lv, real = lv.mode === 'real', tx = real ? lv.features[S.ax[0]].ticks : lv.ticks.x, ty = real ? lv.features[S.ax[1]].ticks : lv.ticks.y;
    const name = i => { const f = lv.features[S.ax[i]]; return `${f.name} (${f.unit})${S.on.includes(S.ax[i]) ? '' : ' · not used'}`; };
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(170,195,225,.10)'; ctx.beginPath();
    tx.forEach(v => { ctx.moveTo(X(v, b), b.t); ctx.lineTo(X(v, b), b.t + b.h); }); ty.forEach(v => { ctx.moveTo(b.l, Y(v, b)); ctx.lineTo(b.l + b.w, Y(v, b)); }); ctx.stroke();
    ctx.strokeStyle = 'rgba(170,195,225,.36)'; ctx.lineWidth = 1.5; ctx.strokeRect(b.l, b.t, b.w, b.h);
    mono(11); ctx.fillStyle = '#9aa9bb'; const step = (n, len) => (len < 20 * n ? n - 1 : 1);
    ctx.textAlign = 'center'; if (b.w > 30) tx.forEach((v, i) => { if (i % step(tx.length, b.w) === 0) ctx.fillText(String(v), X(v, b), b.t + b.h + px(11) + (b.h < 70 ? 22 : 5)); });
    ctx.textAlign = 'right'; if (b.h > 30) ty.forEach((v, i) => { if (i % step(ty.length, b.h) === 0) ctx.fillText(String(v), b.l - (b.w < 70 ? 24 : 7), Y(v, b) + 4); });
    sans(14); ctx.fillStyle = '#c9d1da'; ctx.textAlign = 'center';
    const lx = real ? name(0) : lv.labels.x + (lv.mode === 'scale' ? ' (km)' : ''), ly = real ? name(1) : lv.labels.y;
    ctx.fillText(lx, FULL.l + FULL.w / 2, b.t + b.h + (b.h < 70 ? 20 : 0) + px(11) + px(14) + (lv.mode === 'scale' ? 12 : 17));
    ctx.save(); ctx.translate(Math.max(px(14) * 0.6, b.l - Math.max(44, 9 + px(11) * 0.62 * Math.max(...ty.map(v => String(v).length)) + px(14) * 0.7) - (b.w < 70 ? 18 : 0)), b.t + b.h / 2); if (lv.mode === 'scale' && b.h < 130) { ctx.restore(); ctx.fillText(ly, FULL.l + FULL.w / 2, b.t - (b.h < 70 ? 30 : 14)); } else { ctx.rotate(-Math.PI / 2); ctx.fillText(ly, 0, 4); ctx.restore(); }
  }

  function drawPlane() {
    const b = box(), m = S.lv.mode, C = S.CD || [], P = S.pts, r = rad(6);
    ctx.save(); ctx.beginPath(); ctx.rect(b.l, b.t, b.w, b.h); ctx.clip(); drawRegions(b); ctx.restore();
    drawAxes(b);
    const xy = P.map(p => [X(wx(p), b), Y(wy(p), b)]), ringMode = m === 'shape' && S.on.includes(2), centresShown = !(m === 'shape' && S.on.some(i => i > 1));
    if (S.L && centresShown) {
      ctx.lineWidth = 1.2;
      C.forEach((c, j) => { ctx.strokeStyle = COL[j % 8]; ctx.globalAlpha = 0.34; ctx.beginPath(); P.forEach((p, i) => { if (S.L[i] === j) { ctx.moveTo(xy[i][0], xy[i][1]); ctx.lineTo(X(c[0], b), Y(c[1], b)); } }); ctx.stroke(); });
      ctx.globalAlpha = 1;
    }
    P.forEach((p, i) => {
      const g = S.L ? S.L[i] : -1, [x, y] = xy[i];
      if (g < 0) { ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, 7); ctx.fillStyle = 'rgba(8,26,49,.6)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#9aa9bb'; ctx.stroke(); return; }
      trace(ctx, g, x, y, r); ctx.fillStyle = COL[g % 8]; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = NAVY; ctx.stroke();
      if (S.reveal && S.reveal.pair[g] !== p.t) { ctx.beginPath(); ctx.arc(x, y, r * 1.75, 0, 7); ctx.lineWidth = 2.2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    });
    if (S.hot != null && P[S.hot]) {
      const [x, y] = xy[S.hot];
      if (centresShown) C.forEach((c, j) => { ctx.setLineDash([4, 5]); ctx.lineWidth = S.near === j ? 2.6 : 1.2; ctx.strokeStyle = S.near === j ? OK : 'rgba(238,243,247,.5)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X(c[0], b), Y(c[1], b)); ctx.stroke(); }); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, 7); ctx.lineWidth = 2.4; ctx.strokeStyle = OK; ctx.stroke();
    }
    if (ringMode && S.L) {
      /* the "centre" of a group measured by distance is a circle around the pin */
      const s = Array.from({ length: S.k }, () => [0, 0]); P.forEach((p, i) => { s[S.L[i]][0] += SHAPE_F[2].get(p); s[S.L[i]][1]++; });
      ctx.save(); ctx.beginPath(); ctx.rect(b.l, b.t, b.w, b.h); ctx.clip(); ctx.setLineDash([7, 6]); ctx.lineWidth = 2.4;
      s.forEach((q, j) => { ctx.strokeStyle = COL[j]; ctx.beginPath(); ctx.arc(X(S.pin[0], b), Y(S.pin[1], b), q[0] / q[1] / 600 * b.w, 0, 7); ctx.stroke(); }); ctx.restore();
    }
    if (m === 'shape') drawPin(b);
    (S.trails || []).forEach(t => { ctx.globalAlpha = t.a * 0.8; ctx.strokeStyle = COL[t.j % 8]; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X(t.from[0], b), Y(t.from[1], b)); ctx.lineTo(X(t.to[0], b), Y(t.to[1], b)); ctx.stroke(); ctx.lineCap = 'butt'; ctx.globalAlpha = 1; });
    if (centresShown) C.forEach((c, j) => { if (!isNaN(c[0])) centre(X(c[0], b), Y(c[1], b), j, S.drag === j || S.grab === j || S.hotC === j); });
    if (S.mark) mark(X(S.mark.x, b), Y(S.mark.y, b), S.mark.r || 22, S.mark.text, b);
    if (S.cur && (m === 'hand' || m === 'start')) { const x = X(S.cur[0], b), y = Y(S.cur[1], b); ctx.strokeStyle = OK; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x - 9, y); ctx.moveTo(x + 9, y); ctx.lineTo(x + 24, y); ctx.moveTo(x, y - 24); ctx.lineTo(x, y - 9); ctx.moveTo(x, y + 9); ctx.lineTo(x, y + 24); ctx.stroke(); }
  }
  function centre(x, y, j, hot) {
    const r = rad(13); if (hot) { ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, 7); ctx.fillStyle = 'rgba(238,243,247,.16)'; ctx.fill(); }
    trace(ctx, j, x, y, r + 3); ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 10 * G.dpr; ctx.fill(); ctx.shadowBlur = 0;
    trace(ctx, j, x, y, r); ctx.fillStyle = COL[j % 8]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = NAVY; ctx.stroke();
    const dy = j % 8 === 2 ? r * 0.12 : j % 8 === 5 ? -r * 0.12 : 0; ctx.beginPath(); ctx.arc(x, y + dy, r * 0.62, 0, 7); ctx.fillStyle = NAVY; ctx.fill();
    ctx.font = `800 ${r * 0.98}px "JetBrains Mono", monospace`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(String(j + 1), x, y + dy + r * 0.34);
  }
  function drawPin(b) {
    const x = X(S.pin[0], b), y = Y(S.pin[1], b), r = rad(11), on = S.on.some(i => i > 1); ctx.globalAlpha = on ? 1 : 0.55;
    if (S.drag === 'pin') { ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 7); ctx.fillStyle = 'rgba(108,194,74,.2)'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(x, y - r * 2, r, Math.PI * 0.8, Math.PI * 2.2); ctx.lineTo(x, y); ctx.closePath(); ctx.fillStyle = OK; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - r * 2, r * 0.36, 0, 7); ctx.fillStyle = NAVY; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.globalAlpha = 1;
  }
  function mark(x, y, r, text, b) {
    ctx.strokeStyle = WARN; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    if (!text) return; mono(12, 700); const w = ctx.measureText(text).width, tx = clamp(x, b.l + w / 2 + 4, b.l + b.w - w / 2 - 4), ty = y - r - 9 < b.t + 14 ? y + r + 18 : y - r - 9;
    ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = NAVY; ctx.strokeText(text, tx, ty); ctx.fillStyle = WARN; ctx.fillText(text, tx, ty);
  }

  /* ---- the picture */
  const picCv = document.createElement('canvas'), origCv = document.createElement('canvas'), maskCv = document.createElement('canvas');
  function paintPic(c, colorOf) { const P = S.pic, x = c.getContext('2d'); c.width = P.w; c.height = P.h; const im = x.createImageData(P.w, P.h); for (let i = 0; i < P.w * P.h; i++) { const q = colorOf(i); im.data[i * 4] = q[0]; im.data[i * 4 + 1] = q[1]; im.data[i * 4 + 2] = q[2]; im.data[i * 4 + 3] = q.length > 3 ? q[3] : 255; } x.putImageData(im, 0, 0); }
  const rgb = c => `rgb(${c.map(Math.round).join(',')})`;
  function drawPicture() {
    const P = S.pic, r = S.res, u = PIC.w / P.w; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(S.orig ? origCv : picCv, PIC.l, PIC.t, PIC.w, PIC.h);
    if (S.hotSw != null) { paintPic(maskCv, i => (r.L[i] === S.hotSw ? [0, 0, 0, 0] : [8, 26, 49, 210])); ctx.drawImage(maskCv, PIC.l, PIC.t, PIC.w, PIC.h); }
    ctx.strokeStyle = 'rgba(170,195,225,.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(PIC.l, PIC.t, PIC.w, PIC.h);
    mono(12, 700); ctx.textAlign = 'left'; const tag = S.orig ? 'ORIGINAL' : `YOUR ${S.k} COLOURS`, tw = ctx.measureText(tag).width; ctx.fillStyle = 'rgba(8,26,49,.85)'; ctx.fillRect(PIC.l + 8, PIC.t + 8, tw + 16, px(12) + 12); ctx.fillStyle = '#eef3f7'; ctx.fillText(tag, PIC.l + 16, PIC.t + 13 + px(12));
    S.picks.forEach((i, n) => { const x = PIC.l + (i % P.w + 0.5) * u, y = PIC.t + (Math.floor(i / P.w) + 0.5) * u, q = rad(11); ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fillStyle = rgb(P.px[i]); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.font = `800 ${q * 1.1}px "JetBrains Mono", monospace`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = NAVY; ctx.strokeText(String(n + 1), x, y + q * 0.4); ctx.fillStyle = '#fff'; ctx.fillText(String(n + 1), x, y + q * 0.4); });
    if (S.at != null) { const x = PIC.l + (S.at % P.w) * u, y = PIC.t + Math.floor(S.at / P.w) * u; ctx.strokeStyle = NAVY; ctx.lineWidth = 5; ctx.strokeRect(x - 4, y - 4, u + 8, u + 8); ctx.strokeStyle = OK; ctx.lineWidth = 2.6; ctx.strokeRect(x - 4, y - 4, u + 8, u + 8); }
    if (S.mark) mark(PIC.l + S.mark.x * u, PIC.t + S.mark.y * u, 62, S.mark.text, PIC);
    /* the palette */
    const n = F.sizes(r.L, S.k), sw = PIC.w / S.k, cur = S.at != null ? r.L[S.at] : -1;
    r.C.forEach((c, j) => {
      const x = PIC.l + j * sw, g = S.k > 16 ? 1 : 3; ctx.fillStyle = rgb(c); ctx.fillRect(x + g, STRIP.t, sw - 2 * g, STRIP.h);
      ctx.strokeStyle = j === cur || j === S.hotSw ? OK : 'rgba(170,195,225,.35)'; ctx.lineWidth = j === cur || j === S.hotSw ? 4 : 1; ctx.strokeRect(x + g, STRIP.t, sw - 2 * g, STRIP.h);
      if (j < S.picks.length) { ctx.beginPath(); ctx.arc(x + sw / 2, STRIP.t, 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = NAVY; ctx.stroke(); }
      if (S.k <= 12) { mono(12); ctx.textAlign = 'center'; ctx.fillStyle = '#9aa9bb'; const v = n[j] / r.L.length * 100; ctx.fillText(v < 1 ? v.toFixed(1) + '%' : Math.round(v) + '%', x + sw / 2, STRIP.t + STRIP.h + px(12) + 6); }
    });
  }

  function draw() {
    if (!G.w || !S.lv) return; fit();
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); ctx.clearRect(0, 0, G.w, G.h); ctx.translate(G.ox, G.oy); ctx.scale(G.s, G.s);
    if (S.lv.mode === 'palette') drawPicture(); else drawPlane();
  }

  /* glide the displayed centres from one set of places to another, leaving a trail. Resolves false when the level changed meanwhile */
  function glide(from, to, ms, live) {
    const tok = S.tok, id = (S.gl = (S.gl || 0) + 1), set = k => { S.CD = to.map((c, j) => { const f = from[j] || c; return [f[0] + (c[0] - f[0]) * k, f[1] + (c[1] - f[1]) * k]; }); S.trails = to.map((c, j) => ({ j, from: from[j] || c, to: S.CD[j], a: 1 - k })); if (live) { S.regionC = S.CD; S.region = null; } };
    return new Promise(res => {
      const end = () => { S.CD = to; S.trails = []; S.regionC = null; S.region = null; draw(); res(true); };
      if (PAI.reduced) { end(); return; }
      const t0 = performance.now();
      (function step(now) { if (tok !== S.tok) { res(false); return; } if (id !== S.gl) { res(true); return; } const k = clamp((now - t0) / ms, 0, 1); if (k >= 1) { end(); return; } set(1 - Math.pow(1 - k, 3)); draw(); requestAnimationFrame(step); })(t0);
    });
  }
  const wait = ms => { const t = S.tok; return PAI.sleep(PAI.reduced ? 0 : ms).then(() => t === S.tok); };

  /* ------------------------------------------------------------ the side panel */

  const goal = () => S.lv.goal || {};
  const sayUnit = v => f2(v) + (S.lv.unit === 'km' ? ' km²' : '');

  function paintSide() {
    const m = S.lv.mode, sh = shell; paintInspect(); paintFig();
    if (m === 'hand') {
      const has = S.L && S.C.length, sp = has ? F.spread(S.X, S.L, S.C) : null, ok = sp != null && sp <= goal().spread;
      sh.stat('#stat1', { label: 'Spread', sub: 'average squared distance', value: sp == null ? '—' : f2(sp), frac: sp == null ? 0 : sp / 1.4, goal: goal().spread / 1.4, state: ok ? 'ok' : '' });
      sh.stat('#stat2', { label: 'Rounds', sub: `3 stars: ${S.lv.par} or fewer`, value: S.round });
      sh.todo([[`Click the map to drop <b>4 centres</b> (${Math.min(S.C.length, 4)} of 4)`, S.C.length >= 4], ['Press <b>Assign</b>: every order joins its nearest centre', S.everAssigned], ['Press <b>Move</b>: every centre goes to the average of its orders', S.round > 0], ['Repeat until <b>Assign</b> changes nothing', S.phase === 'settled' || sh.done]]);
      const full = S.C.length >= 4, next = S.phase === 'move' ? 'move' : 'assign';
      D.assign.disabled = !full || next !== 'assign' || sh.done || S.busy; D.move.disabled = !full || next !== 'move' || sh.done || S.busy;
      D.assign.classList.toggle('btn--go', next === 'assign'); D.move.classList.toggle('btn--go', next === 'move'); D.reset.disabled = !S.C.length || sh.done || S.busy;
    } else if (m === 'k') {
      sh.stat('#stat1', { label: 'Spread', sub: 'always falls with k', value: f2(S.spread), frac: S.spread / S.tried.get(1).spread });
      sh.stat('#stat2', { label: 'Silhouette', sub: '1 = tight and apart', value: S.sil == null ? '—' : f2(S.sil), frac: S.sil || 0 });
      const n = [...S.tried.keys()].filter(k => k > 1).length;
      sh.todo([['Slide <b>k</b> and watch the plot and the two curves', n >= 1], [`Compare at least <b>5</b> values of k (${Math.min(n, 5)} of 5)`, n >= 5], ['Settle on the k you believe and press <b>Answer</b>', sh.done]]);
      D.submitLbl.textContent = `Answer: ${plural(S.k, 'kind')} (${plural(S.left, 'try').replace('trys', 'tries')} left)`;
    } else if (m === 'start') {
      const sp = F.spread(S.X, S.L, S.C), ok = !S.dirty && sp <= goal().spread;
      sh.stat('#stat1', { label: 'Spread', sub: S.dirty ? 'before the run' : 'average squared distance', value: f3(sp), frac: sp / 0.4, goal: goal().spread / 0.4, state: ok ? 'ok' : '' });
      sh.stat('#stat2', { label: 'Runs left', sub: '3 stars: use at most 2', value: S.left });
      sh.todo([['Look for two posts <b>sharing</b> a neighbourhood and one covering <b>two</b>', S.dirty || S.runs.length > 0], ['Drag the spare post over, then <b>Run from here</b>. Or try a new start', S.runs.length > 0], ['Bring the spread down to <b>0.13</b>', sh.done]]);
      const off = sh.done || S.busy; D.random.disabled = D.spread.disabled = off; D.submit.disabled = off || !S.dirty; D.reset.disabled = off || !S.dirty; D.submitLbl.textContent = S.dirty ? 'Run from here' : 'Drag a post first';
    } else if (m === 'scale') {
      const [a, b] = S.shares, g = goal().share, st = v => (v >= g ? 'ok' : 'bad');
      sh.stat('#stat1', { label: 'Distance', sub: 'explained by the groups', value: pct(a), frac: a, goal: g, state: st(a) }); sh.stat('#stat2', { label: 'Trips', sub: 'explained by the groups', value: pct(b), frac: b, goal: g, state: st(b) });
      sh.todo([['See what <b>kilometres</b> and <b>metres</b> each do to the groups', S.did.km && S.did.m], ['Find a scale where <b>both</b> measurements count', a >= g && b >= g], ['Press <b>Use these groups</b>', sh.done]]);
      D.submitLbl.textContent = 'Use these groups';
    } else if (m === 'shape') {
      sh.stat('#stat1', { label: 'Silhouette', sub: 'how separate the groups look', value: f2(S.sil), frac: S.sil }); sh.stat('#stat2', { label: 'Looks left', sub: 'at the real groups', value: S.left });
      sh.todo([['Look how k-means cuts the rings with <b>east</b> and <b>north</b>', S.did.chip], ['Swap in a feature that turns the rings into <b>clumps</b>', S.on.length === 1 && S.on[0] === 2], ['<b>Drag the pin</b> until the strip shows three clear clumps', S.on.length === 1 && S.on[0] === 2 && S.sil >= 0.7], ['Press <b>Check</b>', sh.done]]);
      D.submitLbl.textContent = `Check my groups (${plural(S.left, 'look')})`;
    } else if (m === 'palette') {
      const g = goal(), by = F.paletteBytes(S.pic.px.length, S.k), e = PAL.err(S.res), ke = PAL.kite(S.pic, S.res);
      sh.stat('#stat1', { label: 'Colour error', sub: `goal: ${g.err} or less`, value: e.toFixed(1), frac: e / 65, goal: g.err / 65, state: e <= g.err ? 'ok' : '' });
      sh.stat('#stat2', { label: 'File size', sub: 'bytes, 2,400 at most', value: by.toLocaleString('en-GB'), frac: by / 4000, goal: g.bytes / 4000, state: by <= g.bytes ? 'ok' : 'bad' });
      sh.todo([['Slide <b>k</b> and watch the picture return', S.did.k], [`Colour error at most <b>${g.err}</b>, within <b>2,400 bytes</b>`, e <= g.err && by <= g.bytes], ['Is the <b>kite</b> still red? If not, click it to give it a colour of its own', ke <= g.kite], [`Press <b>Save the picture</b>`, sh.done]]);
      D.submitLbl.textContent = `Save the picture (${plural(S.left, 'try').replace('trys', 'tries')})`; D.orig.setAttribute('aria-pressed', String(S.orig)); D.reset.disabled = !S.picks.length || sh.done;
    } else {
      sh.stat('#stat1', { label: 'Silhouette', sub: 'how separate the groups look', value: f2(S.sil), frac: S.sil }); sh.stat('#stat2', { label: 'Looks left', sub: 'at the species', value: S.left });
      sh.todo([['Try other <b>measurements</b> and both <b>scales</b>', S.did.chip && S.did.std], ['Choose <b>k</b>. What do you know that k-means does not?', S.k === 3], ['Press <b>Compare</b>', sh.done]]);
      D.submitLbl.textContent = `Compare (${plural(S.left, 'look')})`;
    }
    if (m !== 'start') D.submit.disabled = shell.done; $('#btnHint').disabled = shell.done || S.busy;
  }

  const DEFAULT = {
    hand: () => (S.C.length < 4 ? `<p class="lead">Click anywhere on the map to drop centre <b>${S.C.length + 1}</b>. No mouse? Tab to the map, move with the arrow keys, press Enter to drop or pick up a centre.</p>` : '<p class="lead">Point at an <b>order</b> to see its distance to every centre, or at a <b>centre</b> to see the average it moves to.</p>'),
    k: () => `<p class="lead">k-means has split the members into <b>${S.k}</b> ${S.k === 1 ? 'group' : 'groups'}. Point at one to see why it belongs where it does.</p>`,
    start: () => '<p class="lead">Drag a post to move it, or point at a call to see its distances. From the keyboard: arrows, then Enter to pick up and put down. C jumps to the next post.</p>',
    scale: () => '<p class="lead">Point at a station to see how much each measurement adds to its distance.</p>',
    shape: () => '<p class="lead">k-means only sees the <b>features you tick</b>, each one standardised. Drag the green pin, or move it with the arrow keys.</p>',
    palette: () => '<p class="lead">Point at the picture to compare a pixel with its palette colour. <b>Click</b> to make its colour a starting centre; click again to undo. Point at a palette colour to see where it is used.</p>',
    real: () => '<p class="lead">Point at a penguin to see its distances. The groups are the computer’s, not the species.</p>',
  };

  function distHtml(i) {
    const p = S.pts[i], v = S.X[i], ds = S.C.map((c, j) => ({ j, d: F.d2(v, c) })).sort((a, b) => a.d - b.d), top = ds.slice(0, 4), mx = top[top.length - 1].d || 1, n = ds[0], dp = S.lv.mode === 'scale' ? 0 : 2;
    const fmt = x => (dp ? num(x) : PAI.fmt.n(x, S.w < 20 ? 1 : 0)), who = S.lv.noun.replace(/ies$/, 'y').replace(/s$/, '');
    const pos = S.lv.mode === 'real' ? S.on.map(d => `${S.lv.features[d].short} ${p.f[d]} ${S.lv.features[d].unit}`).join(' · ') : S.lv.mode === 'scale' ? `${p.x} km · ${p.y} trips` : S.lv.mode === 'shape' ? S.on.map(d => (d === 3 ? `direction ${Math.round(SHAPE_F[3].get(p) * 180 / Math.PI)}°` : `${SHAPE_F[d].name} ${Math.round(SHAPE_F[d].get(p))} m`)).join(' · ') : S.lv.mode === 'k' ? `${p.x.toFixed(1)} visits · ${p.y.toFixed(1)} books` : `${p.x.toFixed(2)} east · ${p.y.toFixed(2)} north`;
    const val = x => (x >= 1000 ? Math.round(x).toLocaleString('en-GB') : x >= 100 ? x.toFixed(0) : x.toFixed(2));
    return `<h3>This ${who}: <span class="mono" style="font-weight:500;color:var(--fg-2)">${pos}</span></h3><div class="drows">` + top.map(o => `<div class="drow${o.j === n.j ? ' is-near' : ''}">${mk(o.j)}<span>centre ${o.j + 1}</span><i style="width:${Math.max(3, o.d / mx * 100).toFixed(0)}%"></i><b>${val(o.d)}</b></div>`).join('') + '</div>' +
      `<p class="sum">d² = ${v.map((x, d) => `(${fmt(x)} − ${fmt(S.C[n.j][d])})²`).join(' + ')} = <b>${val(n.d)}</b></p><p class="empty">Squared distance to ${ds.length > 4 ? 'the 4 closest centres' : 'every centre'}. The smallest one wins.${S.lv.mode === 'scale' ? ' Distance is counted in trips.' : (S.lv.mode === 'shape' || (S.lv.mode === 'real' && S.std)) ? ' Features are standardised first.' : ''}</p>`;
  }
  function centreHtml(j) {
    const own = S.L ? S.pts.filter((_, i) => S.L[i] === j) : [], c = S.C[j];
    if (!own.length) return `<h3>${mk(j)} Centre ${j + 1}</h3><p class="lead">At ${f2(c[0])} east, ${f2(c[1])} north. ${S.L ? 'No point is closest to it, so Move leaves it where it is.' : 'It has no points yet.'}</p>`;
    const line = (k, name) => { const m = own.reduce((s, p) => s + p[k], 0) / own.length; return `${name}: (${own.slice(0, 3).map(p => p[k].toFixed(1)).join(' + ')}${own.length > 3 ? ' + …' : ''}) / ${own.length} = <b>${f2(m)}</b>`; };
    return `<h3>${mk(j)} Centre ${j + 1}, ${plural(own.length, 'point')}</h3><p class="sum">${line('x', 'east')}<br>${line('y', 'north')}</p><p class="empty">Now at (${f2(c[0])}, ${f2(c[1])}). Move puts it on the average.</p>`;
  }
  function pixelHtml(i) {
    const p = S.pic.px[i], c = S.res.C[S.res.L[i]], d = Math.sqrt(F.d2(p, c)), t = a => a.map(v => String(Math.round(v)).padStart(3, ' ')).join(', ');
    return `<div class="swrow"><span class="sw" style="background:${rgb(p)}"></span><span>pixel <b>(${t(p)})</b></span></div><div class="swrow"><span class="sw" style="background:${rgb(c)}"></span><span>colour ${S.res.L[i] + 1} <b>(${t(c)})</b></span></div><p class="sum">√(${p.map((v, k) => `(${v}−${Math.round(c[k])})²`).join(' + ')}) = <b>${d.toFixed(0)}</b> apart</p>`;
  }
  function paintInspect() {
    /* the curve or the strip comes first, unless there is something to say or a point to explain */
    $('.side__scroll').classList.toggle('fig-first', ['k', 'shape', 'real', 'start'].includes(S.lv.mode) && !S.note && S.hot == null && S.hotC == null);
    if (S.note) { D.inspect.innerHTML = S.note; return; }
    const m = S.lv.mode;
    if (m === 'palette') D.inspect.innerHTML = S.at != null ? pixelHtml(S.at) : DEFAULT.palette();
    else if (S.hotC != null && (m === 'hand' || m === 'start')) D.inspect.innerHTML = centreHtml(S.hotC);
    else if (S.hot != null && S.C.length) D.inspect.innerHTML = distHtml(S.hot);
    else D.inspect.innerHTML = DEFAULT[m]();
  }
  /* show a message, and on a small screen, where it lands below the fold, scroll to it */
  const say = html => { S.note = html; paintInspect(); const sc = $('.side__scroll'); sc.scrollTop = 0; const a = sc.getBoundingClientRect(), b = D.inspect.getBoundingClientRect(); if (b.top > a.bottom - 120) sc.scrollTop = b.top - a.top - 8; };

  /* ---- the small figure under the arithmetic */
  function elbow(list, w) {
    const ks = [...list.keys()].sort((a, b) => a - b), T = Array.from({ length: S.lv.kMax }, (_, i) => i + 1), o = { x: [1, S.lv.kMax], xTicks: T, xLabel: 'k, the number of groups', vline: w ? null : { x: S.k }, h: 150 };
    return `<p class="label">Spread by k: look for the elbow</p>${ui.chart(Object.assign({ series: [{ name: 'spread', color: '#00a6d6', pts: ks.map(k => [k, list.get(k).spread]), dots: true }], y: [0, list.get(1).spread], yTicks: [0, 10, 20], label: 'Spread for every k tried so far' }, o, { h: 128 }))}` +
      `<p class="label">Silhouette by k: look for the peak</p>${ui.chart(Object.assign({ series: [{ name: 'silhouette', color: '#ffb81c', pts: ks.filter(k => k > 1).map(k => [k, list.get(k).sil]), dots: true }], y: [0, 0.8], yTicks: [0, 0.4, 0.8], label: 'Silhouette for every k tried so far' }, o, { h: 128 }))}`;
  }
  function runsSvg() {
    const W = 420, H = 150, rows = [{ v: S.v0, n: 'start' }, ...S.runs], mx = Math.max(0.4, ...rows.map(r => r.v)), bw = 62, X0 = 46, Y0 = v => 116 - v / mx * 92, g = goal().spread;
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spread after every run: ${rows.map(r => `${r.n} ${f3(r.v)}`).join(', ')}">${rows.map((r, i) => { const x = X0 + i * (bw + 12), ok = r.v <= g; return `<rect x="${x}" y="${Y0(r.v)}" width="${bw}" height="${116 - Y0(r.v)}" rx="3" fill="${ok ? OK : i ? '#00a6d6' : 'rgba(170,195,225,.35)'}"/><text x="${x + bw / 2}" y="${Y0(r.v) - 5}" text-anchor="middle" style="fill:#eef3f7">${f3(r.v)}</text><text x="${x + bw / 2}" y="134" text-anchor="middle">${r.n}</text>`; }).join('')}<line x1="40" x2="${W - 10}" y1="${Y0(g)}" y2="${Y0(g)}" stroke="${WARN}" stroke-dasharray="4 4"/><text x="36" y="${Y0(g) + 3}" text-anchor="end" style="fill:${WARN}">goal</text></svg>`;
  }
  function stripSvg() {
    const W = 420, H = S.on.length > 1 ? 210 : 120, x = S.X.map(v => v[0]), y = S.X.map((v, i) => (S.on.length > 1 ? v[1] : ((i * 37) % 19) / 18)), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y) || 1;
    const px0 = v => 18 + (v - a) / (b - a || 1) * (W - 36), py = v => H - 34 - (v - c) / (d - c || 1) * (H - 52);
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="The points as k-means sees them">${S.X.map((_, i) => shapeSvg(S.L[i], px0(x[i]), py(y[i]), 4, `stroke="${NAVY}" stroke-width="1"`)).join('')}<text x="${W / 2}" y="${H - 9}" text-anchor="middle">${esc(S.names[0])} →${S.on.length > 1 ? `  (up: ${esc(S.names[1])})` : ''}</text></svg>`;
  }
  function matchTable(r, kinds, noun) {
    return `<table class="mtable"><thead><tr><th scope="col">your group</th>${kinds.map(k => `<th scope="col">${k}</th>`).join('')}</tr></thead><tbody>${r.table.map((row, g) => `<tr><th scope="row">${mk(g)}${g + 1}</th>${row.map((v, c) => `<td class="${r.pair[g] === c ? 'is-hit' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table><p>Green: the ${noun} each group stands for. White rings on the plot: points in the wrong group.</p>`;
  }
  function paintFig() {
    const m = S.lv.mode; let h = '';
    if (m === 'hand' && S.hist.length > 1) h = `<p class="label">Spread after every step</p>${ui.chart({ series: [{ name: 'spread', color: '#00a6d6', pts: S.hist.map((v, i) => [i + 1, v]), dots: true }], y: [0, Math.max(...S.hist, goal().spread * 1.15)], xTicks: [], hline: { y: goal().spread }, h: 120, label: 'Spread after every step, with the goal as a dashed line' })}`;
    else if (m === 'k') h = elbow(S.tried);
    else if (m === 'start') h = `<p class="label">Spread after every run</p>${runsSvg()}`;
    else if (m === 'scale') { const st = F.stats(S.pts.map(p => [p.x, p.y])).sd, a = st[0] * S.w, b = st[1], mx = Math.max(a, b), t = v => Math.round(v).toLocaleString('en-GB'); h = `<p class="label">A typical difference, as counted</p><div class="tug"><span>distance</span><i style="width:${(a / mx * 100).toFixed(1)}%"></i><b>${t(a)}</b><span>trips</span><i class="is-b" style="width:${(b / mx * 100).toFixed(1)}%"></i><b>${t(b)}</b></div><p>${st[0].toFixed(1)} km × ${t(S.w)} = ${t(a)}, against ${t(b)} trips. ${Math.min(...S.shares) < goal().share ? 'The longer bar decides nearly everything.' : 'Both have a say.'}</p>`; }
    else if (m === 'shape') h = `<p class="label">What k-means sees</p>${stripSvg()}` + (S.reveal ? matchTable(S.reveal, S.lv.kinds, 'real group') : '');
    else if (m === 'palette') { const b = F.bitsFor(S.k), n = S.pic.px.length, by = F.paletteBytes(n, S.k), top = Math.min(32, 2 ** b); h = `<p class="label">The size of the file</p><p class="sum">${n.toLocaleString('en-GB')} pixels × ${b} ${b === 1 ? 'bit' : 'bits'} ÷ 8 = ${(n * b / 8).toLocaleString('en-GB')}<br>${S.k} colours × 3 bytes = ${3 * S.k}<br>together <b>${by.toLocaleString('en-GB')} bytes</b></p><p>${b} ${b === 1 ? 'bit counts' : 'bits count'} up to ${2 ** b} colours${S.k < top ? `, so you could have <b>${top - S.k} more</b> for 3 bytes each` : ''}.</p>`; }
    else if (m === 'real') {
      if (S.reveal) h = `<p class="label">Your groups against the species</p>${matchTable(S.reveal, S.lv.kinds, 'species')}`;
      const key = S.on.join() + S.std; if (S.silKey !== key) { S.silKey = key; S.sils = [2, 3, 4, 5, 6].map(k => [k, k === S.k ? S.sil : F.silhouette(S.X, solveK(k).L, k)]); }
      h += `<p class="label">Silhouette by k, for these measurements</p>${ui.chart({ series: [{ name: 'silhouette', color: '#ffb81c', pts: S.sils, dots: true }], x: [2, 6], xTicks: [2, 3, 4, 5, 6], y: [0, 0.8], yTicks: [0, 0.4, 0.8], vline: { x: S.k }, xLabel: 'k, the number of groups', h: 150, label: 'Silhouette for k from 2 to 6' })}`;
    }
    D.fig.innerHTML = h;
  }

  function paintLegend() {
    const m = S.lv.mode; D.legend.hidden = m === 'palette'; const ring = '<svg class="mk" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" fill="none" stroke="#fff" stroke-width="2.4"/></svg>';
    D.legend.innerHTML = m === 'hand' ? '<span><svg class="mk" viewBox="0 0 20 20"><circle cx="10" cy="10" r="6" fill="none" stroke="#9aa9bb" stroke-width="2.4"/></svg><em>no centre yet</em></span><span><em>each group has its own shape</em></span>' : (m === 'shape' || m === 'real') ? `<span><em>shape = group</em></span>${S.reveal ? `<span>${ring}<em>wrong group</em></span>` : ''}` : '<span><em>shape = group, numbered = its centre</em></span>';
  }

  /* ------------------------------------------------------------ level 1: by hand */

  function dropCentre(w) { if (S.C.length >= S.lv.k || shell.done || S.busy) return; S.C.push(w); S.CD = S.C; S.region = null; S.note = null; S.mark = null; sfx.slap(); if (S.phase === 'move') S.phase = 'assign'; draw(); paintSide(); if (S.C.length === 4) shell.banner('Ready', 'now assign', 'chalk'); }
  function doAssign() {
    if (S.lv.mode !== 'hand' || S.busy || shell.done || S.C.length < S.lv.k || S.phase === 'move') return;
    const L = F.assign(S.X, S.C), still = F.same(L, S.L) && S.atMean; S.L = L; S.everAssigned = true; S.note = null; S.mark = null; S.region = null; S.hist.push(F.spread(S.X, S.L, S.C)); sfx.split();
    if (still) { settled(); return; } S.phase = 'move'; draw(); paintSide();
  }
  async function doMove() {
    if (S.lv.mode !== 'hand' || S.busy || shell.done || S.phase !== 'move') return;
    const from = S.C, to = F.move(S.X, S.L, S.C), tok = S.tok; S.busy = true; S.note = null; S.C = to; S.round++; S.atMean = true; sfx.whoosh(true); paintSide();
    const okay = await glide(from, to, 620, true); if (!okay || tok !== S.tok) return;
    S.busy = false; S.phase = 'assign'; S.hist.push(F.spread(S.X, S.L, S.C)); paintSide(); draw();
  }
  function settled() {
    const sp = F.spread(S.X, S.L, S.C); S.phase = 'settled'; draw();
    if (sp <= goal().spread) {
      const st = S.hints || S.lifted ? 2 : S.round <= S.lv.par ? 3 : 2; paintSide();
      win({ stars: S.round > 8 ? 1 : st, sub: `${plural(S.round, 'round')} · spread ${f2(sp)}`, nums: [{ label: 'Rounds', value: S.round }, { label: 'Spread', value: f2(sp) }, { label: 'Labels used', value: 0 }], chart: `<p class="label" style="margin-bottom:8px">Spread after every step</p>${ui.chart({ series: [{ name: 'spread', color: '#00a6d6', pts: S.hist.map((v, i) => [i + 1, v]), dots: true }], y: [0, Math.max(...S.hist, goal().spread * 1.15)], xTicks: [], hline: { y: goal().spread }, label: 'Spread after every step' })}`,
        learn: S.lifted ? '<b>Every step went downhill,</b> except when you picked a centre up. That was you, not k-means: on its own it would have stayed stuck.' : '<b>Every step goes downhill.</b> Assign can never raise the spread, and neither can Move, so the centres must settle.' });
      return;
    }
    sfx.bad(); shell.banner('Settled', 'but in a poor spot', 'warn'); say(`<p class="lead"><b>Settled, with a spread of ${f2(sp)}.</b> Another round changes nothing, yet the goal is ${goal().spread}. k-means is stuck. Look for two centres sharing one clump while another covers two, <b>drag</b> one across and go on.</p>`); S.note = D.inspect.innerHTML; paintSide();
  }

  /* ------------------------------------------------------------ level 3: runs */

  async function playRun(C0, name) {
    if (S.busy || shell.done || S.left <= 0) return;
    const tok = S.tok, r = F.run(S.X, C0); S.busy = true; S.note = null; S.mark = null; S.dirty = false; S.left--; S.grab = null; S.cur = null;
    const from = S.C; S.C = C0; S.L = r.history[0].L; paintSide();
    if (from !== C0 && !(await glide(from, C0, 260))) return; if (tok !== S.tok) return;
    for (let i = 1; i < r.history.length; i++) { const h = r.history[i], a = S.C; S.C = h.C; sfx.pulse(i); if (!(await glide(a, h.C, 240, true)) || tok !== S.tok) return; S.L = h.L; draw(); if (!(await wait(60))) return; }
    S.C = r.C; S.CD = r.C; S.L = r.L; S.region = null; S.busy = false; S.runs.push({ v: r.spread, n: name }); S.settledC = r.C; draw();
    const best = r.spread <= goal().spread;
    if (best) {
      const used = S.runs.length, repaired = name === 'repair'; paintSide();
      win({ stars: S.hints ? 2 - (used > 3) : used <= 2 ? 3 : used === 3 ? 2 : 1, sub: `spread ${f3(r.spread)}`, nums: [{ label: 'Runs used', value: used }, { label: 'Spread', value: f3(r.spread) }, { label: 'At the start', value: f3(S.v0) }], chart: `<p class="label" style="margin-bottom:8px">Spread after every run</p>${runsSvg()}`,
        learn: repaired ? '<b>You saw what the algorithm could not.</b> Moving one post across the map makes things worse before they get better, and k-means never takes a step that makes things worse.' : name === 'spread out' ? '<b>A careful start is worth it.</b> Picking far-apart starting points does not guarantee the best answer, but on this map it finds it in a little under half of the tries. Blind random starts manage about one in eight.' : '<b>Lucky start.</b> On this map a random start finds the best answer about once in eight tries. Spreading the starts out raises that to a little under half.' });
    } else if (S.left <= 0) { paintSide(); lose(`The goal was a spread of ${goal().spread} km² within ${S.lv.runs} runs.`, { nums: [{ label: 'Best run', value: f3(Math.min(...S.runs.map(q => q.v))) }, { label: 'Goal', value: '0.130' }], chart: runsSvg(), learn: '<b>Repair beats retry.</b> Find two centres that share one clump, and drag one of them to the clump that has to share.' }); }
    else { sfx.bad(); say(`<p class="lead"><b>Settled at ${f3(r.spread)}.</b> ${S.v0 - r.spread > 0.005 ? 'Better than the start, but still' : 'Still'} not the best this map allows. Which post is spare, and where is one missing?</p>`); paintSide(); }
  }
  const NAMES = { random: 'random', spread: 'spread out' };
  function newStart(kind) { S.count[kind]++; const rng = F.rngFor(`start-${kind}-${S.count[kind]}-${S.lv.seeds[kind]}`); playRun((kind === 'random' ? F.randomStart : F.spreadStart)(S.X, S.lv.k, rng), NAMES[kind]); }

  /* ------------------------------------------------------------ level 6: the palette */

  function repalette() { S.res = PAL.solve(S.pic, S.k, S.picks); paintPic(picCv, i => S.res.C[S.res.L[i]]); S.mark = null; draw(); paintSide(); }
  function togglePick(i) {
    if (shell.done) return; const P = S.pic, near = S.picks.findIndex(q => Math.hypot(q % P.w - i % P.w, Math.floor(q / P.w) - Math.floor(i / P.w)) < 3); S.note = null;
    if (near >= 0) S.picks.splice(near, 1); else if (S.picks.length >= S.k) { ui.toast(`You have ${S.k} colours, and all of them already have a start.`); return; } else S.picks.push(i);
    S.orig = false; sfx.flip(); repalette();
  }

  /* ------------------------------------------------------------ setting the controls */

  function setK(k) {
    if (shell.done || !S.lv.kMax) return; k = clamp(Math.round(k), S.lv.mode === 'k' ? 1 : 2, S.lv.kMax); D.kRange.value = k; D.kOut.textContent = k; if (k === S.k) return; S.k = k; S.did.k = true; S.note = null; S.hot = null; sfx.tick();
    if (S.lv.mode === 'palette') { S.orig = false; if (S.picks.length > k) S.picks.length = k; repalette(); return; }
    recompute(); paintLegend();
  }
  const wOf = v => Math.pow(10, v / 100 * Math.log10(2000)), vOf = w => Math.log10(w) / Math.log10(2000) * 100;
  function setW(w, slide) {
    if (shell.done) return; const from = S.wShow, tok = S.tok; S.w = w; if (w <= 1.5) S.did.km = true; if (w >= 700) S.did.m = true; S.note = null; S.mark = null; S.hot = null;
    if (!slide) D.wRange.value = vOf(w); const r = w < 10 ? +w.toFixed(1) : Math.round(w); D.wOut.textContent = `${r.toLocaleString('en-GB')} ${r === 1 ? 'trip' : 'trips'}`; D.wRange.setAttribute('aria-valuetext', `1 km counts as ${r} trips`);
    if (slide || PAI.reduced) S.wShow = w; else { const id = (S.wid = (S.wid || 0) + 1); ui.tween(Math.log(from), Math.log(w), 600, v => { if (tok === S.tok && id === S.wid) { S.wShow = Math.exp(v); draw(); } }); }
    recompute(true);
  }
  const wStd = () => { const s = F.stats(S.pts.map(p => [p.x, p.y])).sd; return s[1] / s[0]; };
  function paintChips() {
    const list = S.lv.mode === 'shape' ? SHAPE_F.map(f => f.name) : S.lv.mode === 'real' ? S.lv.features.map(f => f.name) : [];
    D.chips.innerHTML = list.map((n, i) => `<button type="button" class="fchip" data-i="${i}" aria-pressed="${S.on.includes(i)}">${n}</button>`).join('');
  }
  function toggleFeature(i) {
    if (shell.done) return; const on = S.on.includes(i) ? S.on.filter(j => j !== i) : [...S.on, i].sort((a, b) => a - b);
    if (!on.length) { ui.toast('k-means needs at least one feature.'); return; }
    S.on = on; S.did.chip = true; S.note = null; S.hot = null; S.mark = null; sfx.tick(); $$('.fchip', D.chips).forEach(b => b.setAttribute('aria-pressed', String(on.includes(+b.dataset.i)))); recompute(S.lv.mode === 'shape'); paintLegend();
  }
  function setStd(v) { if (shell.done || S.std === v) return; S.std = v; S.did.std = true; S.note = null; S.hot = null; sfx.tick(); paintStd(); recompute(); paintLegend(); }
  const paintStd = () => { [[$('#sRaw'), !S.std], [$('#sStd'), !!S.std]].forEach(([b, on]) => { b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); };
  function setPin(x, y) { S.pin = [clamp(x, 0, 600), clamp(y, 0, 600)]; S.note = null; S.hot = null; S.mark = null; if (S.on.some(i => i > 1)) recompute(true); else { draw(); paintInspect(); } }

  /* ------------------------------------------------------------ answers */

  const win = r => shell.finish(Object.assign({ success: true, burstAt: cv }, r)), lose = (lost, r) => shell.finish(Object.assign({ success: false, lost }, r));
  const starsBy = (first, extra) => (S.hints ? (first ? 2 : 1) : first ? (extra === false ? 2 : 3) : 2);

  function submit() {
    if (shell.done || S.busy) return; const m = S.lv.mode, tries = () => plural(S.left, 'try').replace('trys', 'tries');
    if (m === 'hand') { if (S.phase === 'move') doMove(); else doAssign(); return; }
    if (m === 'start') { if (S.dirty) playRun(S.C.map(c => c.slice()), 'repair'); return; }
    /* the same answer twice costs nothing */
    const key = JSON.stringify([S.k, S.on, S.std, S.pin, S.picks]); if (m !== 'scale') { if (key === S.lastKey) { ui.toast('Nothing has changed since your last answer.'); return; } S.lastKey = key; }
    if (m === 'k') {
      S.left--; const ok = S.k === S.lv.truth;
      for (let k = 1; k <= S.lv.kMax; k++) if ((ok || !S.left) && !S.tried.has(k)) { const b = solveK(k); S.tried.set(k, { spread: b.spread, sil: k > 1 ? F.silhouette(S.X, b.L, k) : null }); }
      if (ok) { paintSide(); win({ stars: starsBy(S.left === 1), sub: '5 kinds of reader', nums: [{ label: 'k', value: 5 }, { label: 'Silhouette', value: f2(S.sil) }, { label: 'Answers used', value: 2 - S.left }], chart: elbow(S.tried), learn: '<b>The curves agree on 5.</b> After it, another centre only cuts a real group in two. This data was built from 5 groups, so there was a right answer. Real customers rarely come with one.' }); return; }
      if (!S.left) { paintSide(); lose('The members were built from <b>5</b> kinds of reader.', { nums: [{ label: 'Your k', value: S.k }, { label: 'Silhouette at 5', value: f2(S.tried.get(5).sil) }], chart: elbow(S.tried), learn: '<b>Read both curves.</b> The spread stops falling fast after k = 5, and the silhouette peaks there.' }); return; }
      sfx.bad(); shell.banner(`Not ${S.k}`, 'one answer left', 'hot'); say(`<p class="lead"><b>${S.k} is not it.</b> ${S.k > S.lv.truth ? 'At least one real group has been cut in two: look for two centres sharing a clump.' : 'At least one centre has to cover two clumps.'} Try more values of k and read both curves.</p>`); paintSide(); return;
    }
    if (m === 'scale') {
      const [a, b] = S.shares, g = goal().share; S.tries++;
      if (a >= g && b >= g) { win({ stars: starsBy(S.tries === 1), sub: 'both measurements count', nums: [{ label: 'Distance explained', value: pct(a) }, { label: 'Trips explained', value: pct(b) }, { label: '1 km counts as', value: Math.round(S.w) }], learn: `<b>Nothing about the stations changed,</b> only what the computer was told 1 km is worth. Standardising puts it at ${Math.round(wStd())} trips here, so that a typical difference in one measurement weighs as much as a typical difference in the other.` }); return; }
      sfx.bad(); say(`<p class="lead"><b>Not yet.</b> The groups explain ${pct(a)} of the differences in distance and ${pct(b)} in trips. ${a < b ? 'Distance hardly counts: make 1 km worth more.' : 'Trips hardly count: make 1 km worth less.'}</p>`); return;
    }
    if (m === 'palette') {
      const g = goal(), by = F.paletteBytes(S.pic.px.length, S.k), e = PAL.err(S.res), ke = PAL.kite(S.pic, S.res), okB = by <= g.bytes, okE = e <= g.err, okK = ke <= g.kite; S.left--; S.orig = false; draw();
      const pics = () => `<div class="pics"><figure><img src="${origCv.toDataURL()}" alt="The original picture"><figcaption class="label">Original, 18,432 bytes</figcaption></figure><figure><img src="${picCv.toDataURL()}" alt="Your version with ${S.k} colours"><figcaption class="label">${S.k} colours, ${by.toLocaleString('en-GB')} bytes</figcaption></figure></div>`;
      if (okB && okE && okK) { win({ stars: starsBy(S.left === S.lv.submits - 1), sub: `${by.toLocaleString('en-GB')} bytes`, nums: [{ label: 'Smaller by', value: Math.round(18432 / by) + '×' }, { label: 'Colour error', value: e.toFixed(1) }, { label: 'Kite pixels', value: S.pic.kite.reduce((a, b) => a + b) }], chart: pics(), learn: '<b>An average hides the rare.</b> The kite is 41 of 6,144 pixels, so losing it barely changes the average error. You kept it because you knew it mattered. k-means cannot know that.' }); return; }
      if (!S.left) { paintSide(); lose('The picture had to fit in 2,400 bytes, with an error of 24.5 or less and a red kite.', { chart: pics(), nums: [{ label: 'Bytes', value: by.toLocaleString('en-GB') }, { label: 'Colour error', value: e.toFixed(1) }], learn: '<b>Three bits count to eight.</b> Eight colours are the most you can afford here. Then click the kite, so that one of the eight starts out red.' }); return; }
      sfx.bad(); say(`<p class="lead"><b>${!okB ? 'Too big.' : !okE ? 'Too coarse.' : 'Where did the kite go?'}</b> ${!okB ? `${by.toLocaleString('en-GB')} bytes will not fit. How many bits does each pixel need?` : !okE ? `The colours are typically ${e.toFixed(1)} off, and the goal is ${g.err}. Are you using every colour you have paid for?` : 'The average is fine and the picture is small enough, but the kite took the colour of something else.'} ${tries()} left.</p>`); paintSide(); return;
    }
    /* rings and penguins: compare with the hidden answer */
    const r = S.reveal = F.match(S.L, S.pts.map(p => p.t), S.k, S.lv.kinds.length), ok = r.share >= goal().share, shp = m === 'shape'; S.left--; draw(); paintLegend();
    const nums = [{ label: shp ? 'Right group' : 'Right species', value: pct(r.share) }, { label: 'Silhouette', value: f2(S.sil) }, { label: 'Looks used', value: S.lv.submits - S.left }], chart = `<div class="sidefig" style="border:0;padding:0">${matchTable(r, S.lv.kinds, shp ? 'real group' : 'species')}</div>`;
    if (ok) {
      paintSide(); win({ stars: starsBy(S.left === S.lv.submits - 1, shp || r.share >= 0.95), sub: `${pct(r.share)} match`, nums, chart, learn: shp ? '<b>The method did not change, the feature did.</b> Measured from the middle, three rings are just three distances, and three distances are easy. Choosing what to measure is often the larger part of the work.' : S.on.length === 4 ? '<b>More is not always better.</b> All four measurements reach about 92%. Try leaving out body mass, which largely repeats what the flipper says.' : `<b>k-means found the species, almost.</b> It put ${r.hit} of ${S.pts.length} birds in the right group. The silhouette is highest for 2 groups with most choices, because Adelie and Chinstrap penguins look so alike by these measures. The number 3 came from you.` }); return;
    }
    if (!S.left) { paintSide(); lose(`The goal was ${pct(goal().share)}.`, { nums, chart, learn: shp ? '<b>Distance from the pin, and nothing else,</b> with the pin in the middle of the rings. Every extra feature blurs the clumps again.' : '<b>Three things to get right:</b> three groups, standardised measurements, and bill length among them, because it is what separates Adelie from Chinstrap penguins.' }); return; }
    sfx.bad(); shell.banner(pct(r.share), shp ? 'in the right group' : 'match the species', 'hot');
    say(`<p class="lead"><b>${pct(r.share)}</b> ${shp ? 'of the phones are in the right group' : 'of the birds match'}; the goal is ${pct(goal().share)}. ${shp ? (S.on.length === 1 && S.on[0] === 2 ? 'The feature is right. Is the pin in the middle?' : 'Which single number tells pitch, crowd and gates apart?') : S.k !== 3 ? 'How many species did the researchers mention?' : !S.std ? 'One measurement has much bigger numbers than the others.' : 'The table below shows which two species are still mixed up. Another measurement may separate them.'} One look left.</p>`); paintSide();
  }

  function hint() {
    if (shell.done || S.busy) return; const m = S.lv.mode; S.hints++; sfx.unlock(); S.hot = S.hotC = null; let t = '';
    if (m === 'hand' || m === 'start') {
      if (m === 'hand' && S.C.length < 4) { let far = [0, -1]; if (S.C.length) S.X.forEach((p, i) => { const d = Math.min(...S.C.map(c => F.d2(p, c))); if (d > far[1]) far = [i, d]; }); const p = S.pts[far[0]]; S.mark = { x: p.x, y: p.y, text: 'a good spot' }; t = 'The yellow ring marks an order far from every centre you have. Starting far apart avoids two centres in one clump.'; }
      else {
        /* the group with the largest spread, and the closest pair among the other centres */
        const L = F.assign(S.X, S.C), w = S.C.map((c, j) => S.X.reduce((s, p, i) => s + (L[i] === j ? F.d2(p, c) : 0), 0)), big = w.indexOf(Math.max(...w));
        let pr = [0, 1, Infinity]; S.C.forEach((a, i) => S.C.forEach((b, j) => { if (j > i && i !== big && j !== big) { const d = F.d2(a, b); if (d < pr[2]) pr = [i, j, d]; } }));
        if (F.run(S.X, S.C).spread <= goal().spread) { S.mark = null; t = m === 'hand' ? 'These places are good enough. Take turns with <b>Assign</b> and <b>Move</b> until nothing changes.' : 'That repair will do. Press <b>Run from here</b>.'; }
        else { S.mark = { x: S.C[big][0], y: S.C[big][1], r: 60, text: 'one too few here' }; t = `Centres <b>${pr[0] + 1}</b> and <b>${pr[1] + 1}</b> sit close together, while centre <b>${big + 1}</b> has the most spread to cover. Drag one of the pair over.`; }
      }
    } else if (m === 'k') { for (let k = 1; k <= S.lv.kMax; k++) if (!S.tried.has(k)) { const b = solveK(k); S.tried.set(k, { spread: b.spread, sil: k > 1 ? F.silhouette(S.X, b.L, k) : null }); } t = 'Both curves are now drawn for every k. The elbow is where the first one stops falling fast; the second one peaks at the same place.'; }
    else if (m === 'scale') t = 'Look at the two bars below. The groups use both measurements when a typical difference counts about the same in each. <b>Standardise</b> does exactly that.';
    else if (m === 'shape') { if (S.on.length === 1 && S.on[0] === 2) { S.mark = { x: S.lv.centre[0], y: S.lv.centre[1], r: 26, text: 'the middle' }; t = 'The yellow ring marks the middle of the stadium. Put the pin there.'; } else t = 'What do all phones in one ring have in common? Not where they are east or north, but <b>how far they are from the middle</b>. Use that feature alone.'; }
    else if (m === 'palette') { if (S.k < 8) t = 'Three bits can count to eight, so 8 colours cost hardly more than 5. Use them all.'; else if (S.k > 8) t = 'Nine colours or more need a fourth bit for every pixel. That is what breaks the budget.'; else { S.mark = { x: 66, y: 19, text: 'click the kite' }; t = 'Click the kite. Its red then starts as one of the 8 centres, and k-means keeps it because nothing else is near it.'; } }
    else t = S.k !== 3 ? 'Three species: start with <b>k = 3</b>, whatever the silhouette prefers.' : !S.std ? 'Grams run in thousands and millimetres in tens. <b>Standardise</b>, or body mass and flippers decide everything.' : !S.on.includes(0) ? 'Gentoo penguins stand out by size. To separate Adelie from Chinstrap you need <b>bill length</b>.' : 'Combine <b>bill length</b> with bill depth and flipper length. Body mass adds little that the flipper does not already say.';
    draw(); paintSide(); say(`<p class="note" style="font-size:var(--t-sm);line-height:1.5">${t}</p>`);
  }

  /* ------------------------------------------------------------ loading a level */

  const LABEL = {
    hand: 'Map of orders. Click to drop a centre, drag to move one. From the keyboard: arrow keys move the cursor, Enter drops a centre or picks one up and puts it down, C jumps to the next centre.',
    k: 'Plot of the members, coloured by group. Arrow keys move from member to member and show the distances.', start: 'Map of calls with eight posts. Drag a post, or use the arrow keys, Enter to pick up or put down, C for the next post.',
    scale: 'Plot of the stations as the computer sees them. Arrow keys move from station to station.', shape: 'Map of the phones. Arrow keys move the pin, Shift for bigger steps.',
    palette: 'The picture rebuilt from your palette. Arrow keys move over the pixels, Shift for bigger steps, Enter makes the colour of a pixel a starting centre.', real: 'Plot of the penguins, coloured by group. Arrow keys move from bird to bird and show the distances.',
  };
  function onLoad(lv) {
    S.tok++; Object.assign(S, { lv, busy: false, note: null, hot: null, hotC: null, hotSw: null, at: null, near: null, drag: null, grab: null, cur: null, mark: null, reveal: null, region: null, regionC: null, trails: [], CD: null, CW: null, C: [], L: null, ax: null, hints: 0, did: {}, left: lv.submits || lv.runs || 0, view: lv.view, k: lv.kStart || lv.k, silKey: null, spread: 0, sil: null, tried: null, lastKey: null, on: null, std: false, pin: null, picks: null });
    const m = lv.mode; $$('[data-for]', $('#toolbar')).forEach(n => { n.hidden = !n.dataset.for.split(' ').includes(m); }); cv.setAttribute('aria-label', LABEL[m]); $('#toolbar').dataset.mode = m; cv.classList.remove('is-grab', 'is-grabbing');
    if (lv.kMax) { D.kRange.min = m === 'k' ? 1 : 2; D.kRange.max = lv.kMax; D.kRange.value = S.k; D.kOut.textContent = S.k; $('#kSmall').textContent = m === 'palette' ? 'colours' : 'groups'; }
    if (m === 'palette') { S.pic = dataFor(lv); S.pts = []; S.picks = []; S.orig = true; paintPic(origCv, i => S.pic.px[i]); $('#resetLbl').textContent = 'Clear picks'; repalette(); paintLegend(); return; }
    S.pts = dataFor(lv);
    if (m === 'hand') { Object.assign(S, { phase: 'assign', round: 0, hist: [], everAssigned: false, atMean: false, lifted: false }); buildModel(); $('#resetLbl').textContent = 'Lift all'; }
    if (m === 'start') { buildModel(); const r = F.run(S.X, lv.start); S.C = S.CD = S.settledC = r.C; S.L = r.L; S.v0 = r.spread; S.runs = []; S.count = { random: 0, spread: 0 }; S.dirty = false; $('#resetLbl').textContent = 'Put back'; }
    if (m === 'k') { S.tried = new Map(); recompute(true); }
    if (m === 'scale') { S.tries = 0; S.w = S.wShow = lv.wStart; setW(lv.wStart, false); S.did = { km: true }; }
    if (m === 'shape') { S.on = [0, 1]; S.pin = lv.pin.slice(); paintChips(); recompute(true); }
    if (m === 'real') { S.on = lv.on.slice(); S.std = false; paintChips(); paintStd(); recompute(true); }
    paintLegend(); paintSide(); draw();
  }

  function reset() {
    if (shell.done || S.busy) return; const m = S.lv.mode;
    if (m === 'hand') { Object.assign(S, { C: [], CD: [], L: null, phase: 'assign', round: 0, hist: [], everAssigned: false, atMean: false, lifted: false, region: null, note: null, mark: null, grab: null, hotC: null }); sfx.flip(); draw(); paintSide(); }
    else if (m === 'start' && S.dirty) { S.C = S.CD = S.settledC; S.L = F.assign(S.X, S.C); S.dirty = false; S.region = null; S.note = null; S.mark = null; S.grab = null; sfx.flip(); draw(); paintSide(); }
    else if (m === 'palette' && S.picks.length) { S.picks = []; S.note = null; sfx.flip(); repalette(); }
  }
  function toggleOrig() { if (S.lv.mode !== 'palette') return; S.orig = !S.orig; sfx.tick(); draw(); paintSide(); }

  /* a centre is picked up and carried: by the mouse, a finger or the keyboard */
  function carry(j, x, y) {
    const c = [clamp(x, S.view.x0, S.view.x1), clamp(y, S.view.y0, S.view.y1)]; S.C = S.C.map((o, i) => (i === j ? c : o)); S.CD = S.C; S.region = null; S.mark = null; S.note = null;
    if (S.lv.mode === 'hand') { S.atMean = false; if (S.everAssigned) { S.lifted = S.lifted || S.phase === 'settled'; } S.phase = 'assign'; } else { S.dirty = true; S.L = F.assign(S.X, S.C); }
  }
  const movable = () => (S.lv.mode === 'hand' || S.lv.mode === 'start') && !shell.done && !S.busy;

  /* ------------------------------------------------------------ pointer */

  const virt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - G.ox) / G.s, (e.clientY - r.top - G.oy) / G.s]; };
  function centreAt(vx, vy, reach) { const b = box(); let j = null, d = reach / G.s; (S.C || []).forEach((c, i) => { const q = Math.hypot(X(c[0], b) - vx, Y(c[1], b) - vy); if (q < d) { d = q; j = i; } }); return j; }
  function pointAt(vx, vy, reach) { const b = box(); let j = null, d = reach / G.s; S.pts.forEach((p, i) => { const q = Math.hypot(X(wx(p), b) - vx, Y(wy(p), b) - vy); if (q < d) { d = q; j = i; } }); return j; }
  const pixelAt = (vx, vy) => { const x = Math.floor((vx - PIC.l) / PIC.w * S.pic.w), y = Math.floor((vy - PIC.t) / PIC.h * S.pic.h); return x >= 0 && x < S.pic.w && y >= 0 && y < S.pic.h ? y * S.pic.w + x : null; };
  function setHot(i) { S.hot = i; S.near = i != null && S.C.length ? F.nearest(S.X[i], S.C) : null; }

  function hover(vx, vy, reach) {
    const m = S.lv.mode, was = `${S.hot}|${S.hotC}|${S.at}|${S.hotSw}`;
    if (m === 'palette') { S.at = pixelAt(vx, vy); const j = Math.floor((vx - PIC.l) / PIC.w * S.k); S.hotSw = vy >= STRIP.t && vy <= STRIP.t + STRIP.h && j >= 0 && j < S.k ? j : null; if (S.at != null || S.hotSw != null) S.note = null; }
    else { S.hotC = m === 'hand' || m === 'start' ? centreAt(vx, vy, reach) : null; setHot(S.hotC == null ? pointAt(vx, vy, reach) : null); if (S.hot != null || S.hotC != null) S.note = null; cv.classList.toggle('is-grab', (S.hotC != null && movable()) || (m === 'shape' && nearPin(vx, vy))); }
    if (was !== `${S.hot}|${S.hotC}|${S.at}|${S.hotSw}`) { draw(); paintInspect(); }
  }
  const nearPin = (vx, vy) => { const b = box(), r = rad(11); return Math.hypot(X(S.pin[0], b) - vx, Y(S.pin[1], b) - r - vy) < Math.max(34, 24 / G.s); };

  cv.addEventListener('pointermove', e => {
    const [vx, vy] = virt(e);
    if (S.drag != null) { const [x, y] = toWorld(vx, vy); if (S.drag === 'pin') setPin(x, y); else { S.dragged = true; carry(S.drag, x, y); draw(); if (S.lv.mode === 'start') paintSide(); } return; }
    if (S.busy) return; hover(vx, vy, e.pointerType === 'touch' ? 26 : 16);
  });
  cv.addEventListener('pointerdown', e => {
    if (e.button || S.busy) return; const [vx, vy] = virt(e), m = S.lv.mode, touch = e.pointerType === 'touch', w = m === 'palette' ? null : toWorld(vx, vy), inside = !!w && w[0] >= S.view.x0 && w[0] <= S.view.x1 && w[1] >= S.view.y0 && w[1] <= S.view.y1; S.cur = null; S.grab = null;
    if (m === 'palette') { const i = pixelAt(vx, vy); hover(vx, vy, 16); if (i != null) togglePick(i); return; }
    if (movable()) {
      const j = centreAt(vx, vy, touch ? 28 : 20);
      if (j != null) { S.drag = j; S.dragged = false; cv.setPointerCapture(e.pointerId); cv.classList.add('is-grabbing'); sfx.tick(); draw(); return; }
      if (m === 'hand' && S.C.length < S.lv.k && inside) { dropCentre(w); return; }
    }
    if (m === 'shape' && !shell.done && (nearPin(vx, vy) || inside && S.on.some(i => i > 1) && pointAt(vx, vy, 10) == null)) { S.drag = 'pin'; cv.setPointerCapture(e.pointerId); cv.classList.add('is-grabbing'); sfx.tick(); if (!nearPin(vx, vy)) setPin(w[0], w[1]); return; }
    hover(vx, vy, touch ? 30 : 16);
  });
  const release = () => { if (S.drag == null) return; const j = S.drag; S.drag = null; S.region = null; cv.classList.remove('is-grabbing'); if (j !== 'pin' && S.dragged) sfx.slap(); draw(); paintSide(); };
  cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'touch' || S.drag != null) return; S.hot = S.hotC = S.at = S.hotSw = null; draw(); paintInspect(); });

  /* ------------------------------------------------------------ keyboard, on the plot */

  function jump(dx, dy) {
    const b = box(), P = S.pts.map(p => [X(wx(p), b), Y(wy(p), b)]); if (S.hot == null) { let best = 0, d = Infinity; P.forEach((q, i) => { const v = Math.hypot(q[0] - b.l - b.w / 2, q[1] - b.t - b.h / 2); if (v < d) { d = v; best = i; } }); setHot(best); return; }
    const o = P[S.hot]; let best = null, d = Infinity; P.forEach((q, i) => { if (i === S.hot) return; const u = (q[0] - o[0]) * dx + (q[1] - o[1]) * dy, v = Math.abs((q[0] - o[0]) * dy) + Math.abs((q[1] - o[1]) * dx); if (u > 0.5 && u + 2.2 * v < d) { d = u + 2.2 * v; best = i; } }); if (best != null) setHot(best);
  }
  const ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  cv.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.busy()) return; const m = S.lv.mode, a = ARROW[e.key], enter = e.key === 'Enter' || e.key === ' ';
    if (a) {
      S.note = null;
      if (m === 'palette') { const P = S.pic, st = e.shiftKey ? 8 : 1, i = S.at == null ? 32 * P.w + 48 : S.at; S.at = clamp(Math.floor(i / P.w) + a[1] * st, 0, P.h - 1) * P.w + clamp(i % P.w + a[0] * st, 0, P.w - 1); }
      else if (m === 'shape') { const st = e.shiftKey ? 50 : 10; if (!shell.done) setPin(S.pin[0] + a[0] * st, S.pin[1] - a[1] * st); }
      else if (movable()) { const st = e.shiftKey ? 0.6 : 0.2; S.cur = S.cur || [3, 3]; S.cur = [clamp(S.cur[0] + a[0] * st, 0, 6), clamp(S.cur[1] - a[1] * st, 0, 6)]; if (S.grab != null) { carry(S.grab, S.cur[0], S.cur[1]); if (m === 'start') paintSide(); } else { const b = box(), x = X(S.cur[0], b), y = Y(S.cur[1], b); S.hotC = centreAt(x, y, 18); setHot(S.hotC == null ? pointAt(x, y, 18) : null); } }
      else jump(a[0], a[1]);
      draw(); paintInspect();
    } else if (enter && m === 'palette') { if (S.at == null) return; togglePick(S.at); }
    else if (enter && movable() && S.cur) {
      if (S.grab != null) { S.grab = null; sfx.slap(); } else { const b = box(), j = centreAt(X(S.cur[0], b), Y(S.cur[1], b), 22); if (j != null) { S.grab = j; S.cur = S.C[j].slice(); sfx.tick(); } else if (m === 'hand' && S.C.length < S.lv.k) dropCentre(S.cur.slice()); else return; }
      draw(); paintSide();
    } else if ((e.key === 'c' || e.key === 'C') && movable() && S.C.length) { S.cc = ((S.cc == null ? -1 : S.cc) + 1) % S.C.length; S.grab = null; S.cur = S.C[S.cc].slice(); S.hotC = S.cc; S.hot = null; S.note = null; draw(); paintInspect(); }
    else if (e.key === 'Escape') { S.cur = null; S.grab = null; S.hot = S.hotC = S.at = null; draw(); paintInspect(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  cv.addEventListener('focus', () => { if (cv.matches(':focus-visible') && movable() && !S.cur) { S.cur = [3, 3]; draw(); } });
  cv.addEventListener('blur', () => { S.cur = null; S.grab = null; draw(); });

  /* ------------------------------------------------------------ buttons */

  D.assign.addEventListener('click', doAssign); D.move.addEventListener('click', doMove); D.random.addEventListener('click', () => newStart('random')); D.spread.addEventListener('click', () => newStart('spread'));
  $('#btnHint').addEventListener('click', hint); D.reset.addEventListener('click', reset); D.orig.addEventListener('click', toggleOrig); D.submit.addEventListener('click', submit);
  D.kRange.addEventListener('input', () => setK(+D.kRange.value)); $('#kDown').addEventListener('click', () => setK(S.k - 1)); $('#kUp').addEventListener('click', () => setK(S.k + 1));
  D.wRange.addEventListener('input', () => setW(wOf(+D.wRange.value), true)); $('#wKm').addEventListener('click', () => { sfx.whoosh(false); setW(1); }); $('#wM').addEventListener('click', () => { sfx.whoosh(true); setW(1000); }); $('#wStd').addEventListener('click', () => { sfx.whoosh(true); setW(wStd()); });
  D.chips.addEventListener('click', e => { const b = e.target.closest('.fchip'); if (b) toggleFeature(+b.dataset.i); });
  $('#sRaw').addEventListener('click', () => setStd(false)); $('#sStd').addEventListener('click', () => setStd(true)); $('#sRaw').parentNode.addEventListener('keydown', e => { if (!/^Arrow/.test(e.key)) return; e.preventDefault(); setStd(!S.std); $(S.std ? '#sStd' : '#sRaw').focus(); });
  new ResizeObserver(resize).observe(cv); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  const shell = PAI.shell({
    key: 'flock', title: 'Find the Flock', levels: LEVELS, brief: { pages: window.FL_BRIEF.pages, doneLabel: 'Start looking' }, onLoad,
    keys: { a: doAssign, m: doMove, h: hint, u: reset, o: toggleOrig, r: () => { if (S.lv.mode === 'start') newStart('random'); }, p: () => { if (S.lv.mode === 'start') newStart('spread'); }, Enter: submit, '+': () => setK(S.k + 1), '=': () => setK(S.k + 1), '-': () => setK(S.k - 1), s: () => { if (S.lv.mode === 'real') setStd(!S.std); else if (S.lv.mode === 'scale') setW(wStd()); } },
  });

  /* play the current level to a win through the same functions the buttons call (for the browser tests) */
  async function solve() {
    const m = S.lv.mode;
    if (m === 'hand') { reset(); [[1.2, 4.8], [2.6, 4.6], [1.8, 1.2], [4.8, 2]].forEach(dropCentre); for (let i = 0; i < 12 && !shell.done; i++) { doAssign(); await doMove(); } }
    else if (m === 'k') { setK(5); submit(); }
    else if (m === 'start') { carry(1, 5.3, 4.0); draw(); paintSide(); submit(); while (S.busy) await PAI.sleep(30); }
    else if (m === 'scale') { setW(wStd()); submit(); }
    else if (m === 'shape') { toggleFeature(2); toggleFeature(0); toggleFeature(1); setPin(S.lv.centre[0], S.lv.centre[1]); submit(); }
    else if (m === 'palette') { setK(8); togglePick(15 * S.pic.w + 66); submit(); }
    else { setK(3); setStd(true); S.lv.on.forEach(i => { if (i === 3) toggleFeature(3); }); toggleFeature(0); toggleFeature(1); submit(); }
    return shell.done;
  }
  window.PAI_GAME = { shell, S, solve };
  shell.start();
})();
