/* Slide the Window: the briefing. Five pages: the sliding sum, what weights do, sizes, pooling and stacks, and who picks the weights. */
(function (root) {
  'use strict';
  const T = String.raw, W = root.WI;
  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const ink = v => { const t = Math.min(1, v / 9) * 0.92; return `rgb(${[10, 29, 54].map((a, i) => Math.round(a + ([238, 243, 247][i] - a) * t)).join(',')})`; };
  const sgn = (v, m) => { const t = Math.min(1, Math.abs(v) / m); return t < 1e-6 ? '#0a1d36' : `rgb(${[10, 29, 54].map((a, i) => Math.round(a + ((v < 0 ? [236, 104, 66] : [0, 166, 214])[i] - a) * (0.2 + 0.8 * t))).join(',')})`; };
  const txt = v => String(v).replace('-', '−');
  const cells = (g, x, y, cs, fill, num, dark) => g.map((r, i) => r.map((v, j) => `<rect x="${x + j * cs}" y="${y + i * cs}" width="${cs}" height="${cs}" fill="${fill(v)}" stroke="#081a31"/>` + (num ? `<text x="${x + (j + 0.5) * cs}" y="${y + (i + 0.5) * cs + cs * 0.15}" text-anchor="middle" style="font-size:${cs * 0.42}px;fill:${dark && dark(v) ? '#081a31' : '#eef3f7'}">${txt(v)}</text>` : '')).join('')).join('');

  /* 1: an interactive sum: move the window with a slider */
  const IMG = [[1, 1, 8, 8, 8, 1, 1], [1, 1, 8, 8, 8, 1, 1], [1, 1, 8, 8, 8, 1, 1]], KER = W.EDGE_X, OUT = W.conv(IMG, KER)[0];
  function demo(host) {
    host.innerHTML = '<div class="demo"><div data-s></div><div class="demo__ctl"><label for="wdPos">Window</label><input type="range" id="wdPos" min="0" max="4" step="1" value="1"><output data-o></output></div><p class="demo__msg" data-m aria-live="polite"></p></div>';
    const q = s => host.querySelector(s), r = q('#wdPos');
    function draw() {
      const p = +r.value, cs = 50, x0 = 45, w = W.windowAt(IMG, KER, 0, p), l = IMG.reduce((s, row) => s + row[p], 0), h = IMG.reduce((s, row) => s + row[p + 2], 0);
      q('[data-s]').innerHTML = fig(440, 262, `<text x="${x0}" y="18" class="tl">picture, with the filter on top</text>` + cells(IMG, x0, 26, cs, ink, true, v => v > 4) +
        KER.map((row, i) => row.map((k, j) => `<text x="${x0 + (p + j + 1) * cs - 5}" y="${26 + i * cs + 13}" text-anchor="end" style="font-size:11px;font-weight:700;paint-order:stroke;stroke:#081a31;stroke-width:3px;fill:${k < 0 ? '#f58b69' : k > 0 ? '#35c3ef' : '#c9d1da'}">×${txt(k)}</text>`).join('')).join('') +
        `<rect x="${x0 + p * cs}" y="26" width="${3 * cs}" height="${3 * cs}" rx="3" fill="none" stroke="#ffb81c" stroke-width="3"/>` + `<path d="M${x0 + (p + 1.5) * cs} ${30 + 3 * cs}V${200}" class="ln ln--warn"/>` + `<text x="${x0}" y="196" class="tl">output</text>` + cells([OUT], x0 + cs, 204, cs, v => sgn(v, 21), true, v => Math.abs(v) > 14) + `<rect x="${x0 + (p + 1) * cs}" y="204" width="${cs}" height="${cs}" rx="3" fill="none" stroke="#ffb81c" stroke-width="3"/>`, 'A picture with a bright bar, a three by three filter on top, and the row of outputs');
      q('[data-o]').textContent = p + 1; q('[data-m]').innerHTML = `Right column ${h}, minus left column ${l}, gives <b>${txt(w.sum)}</b>. ${w.sum > 0 ? 'Dark turns to bright: positive.' : w.sum < 0 ? 'Bright turns to dark: negative.' : 'The same on both sides: nothing to report.'}`;
    }
    r.addEventListener('input', draw); draw();
  }

  /* 2: three filters on one small picture */
  const PIC = ['00000000', '00999900', '00999900', '00999900', '00999900', '00999900', '00999900', '00000000'].map(r => r.split('').map(Number));
  const figKinds = () => {
    const list = [['left ↔ right', W.EDGE_X, 27], ['top ↕ bottom', W.EDGE_Y, 27], ['average', [[1, 1, 1], [1, 1, 1], [1, 1, 1]], 81]];
    return fig(440, 290, list.map(([n, k, m], i) => { const y = 24 + i * 90; return `<text x="150" y="${y + 38}" class="tl">${n}</text>` + cells(PIC, 24, y, 9, ink) + `<text x="114" y="${y + 42}" class="tb">∗</text>` + cells(k, 246, y, 24, v => sgn(v, 1.3), true, () => false) + `<path d="M328 ${y + 36}h20m-6 -5l6 5l-6 5" class="ln"/>` + cells(W.conv(PIC, k), 360, y, 12, v => sgn(v, m)); }).join(''), 'One picture and three filters: the first lights the vertical edges, the second the horizontal edges, the third blurs');
  };

  /* 3: padding and stride */
  const figSize = () => {
    const cs = 26, x = 24, y = 40; let g = ''; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const p = !i || !j || i === 8 || j === 8; g += `<rect x="${x + j * cs}" y="${y + i * cs}" width="${cs}" height="${cs}" fill="${p ? 'rgba(255,184,28,.1)' : '#163860'}" stroke="#081a31"/>` + (p ? `<text x="${x + (j + 0.5) * cs}" y="${y + (i + 0.5) * cs + 4}" text-anchor="middle" class="twarn" style="font-size:11px">0</text>` : ''); }
    for (let i = 0; i < 4; i++) g += `<rect x="${x + i * 2 * cs + 1.5}" y="${y + 1.5}" width="${3 * cs - 3}" height="${3 * cs - 3}" rx="3" fill="none" stroke="#00a6d6" stroke-width="${i ? 1.6 : 3}" ${i ? 'stroke-dasharray="4 4"' : ''}/>`;
    for (let i = 0; i < 16; i++) g += `<rect x="${306 + (i % 4) * cs}" y="${105 + Math.floor(i / 4) * cs}" width="${cs}" height="${cs}" fill="#00a6d6" fill-opacity=".5" stroke="#081a31"/>`;
    return fig(440, 300, `<text x="${x}" y="28" class="tl">7 × 7, padded with a ring of 0</text>${g}<text x="306" y="94" class="tl">4 × 4 out</text><text x="306" y="236" class="tl">stride 2: four</text><text x="306" y="252" class="tl">stops per row</text>`, 'A seven by seven picture with one ring of padding; a three by three window with stride two stops four times per row');
  };

  /* 4: max pooling */
  const figPool = () => {
    const a = [[0, 9, 1, 0], [2, 1, 0, 0], [0, 0, 3, 7], [0, 1, 0, 2]], b = W.pool(a, 2, 'max'), tint = ['rgba(0,166,214,.28)', 'rgba(108,194,74,.26)', 'rgba(255,184,28,.24)', 'rgba(236,104,66,.28)'], cs = 50; let g = '';
    a.forEach((r, i) => r.forEach((v, j) => { const t = Math.floor(i / 2) * 2 + Math.floor(j / 2), top = v === b[Math.floor(i / 2)][Math.floor(j / 2)]; g += `<rect x="${24 + j * cs}" y="${34 + i * cs}" width="${cs}" height="${cs}" fill="${tint[t]}" stroke="#081a31"/><text x="${24 + (j + 0.5) * cs}" y="${34 + (i + 0.5) * cs + 6}" text-anchor="middle" class="${top ? 'tb' : ''}">${v}</text>`; }));
    b.forEach((r, i) => r.forEach((v, j) => { g += `<rect x="${306 + j * cs}" y="${84 + i * cs}" width="${cs}" height="${cs}" fill="${tint[i * 2 + j]}" stroke="#081a31"/><text x="${306 + (j + 0.5) * cs}" y="${84 + (i + 0.5) * cs + 6}" text-anchor="middle" class="tb">${v}</text>`; }));
    return fig(440, 270, `<text x="24" y="24" class="tl">4 × 4 map</text><text x="306" y="74" class="tl">keep the largest</text>${g}<path d="M240 134h46m-8 -7l8 7l-8 7" class="ln"/><text x="220" y="258" text-anchor="middle" class="tl">move the 9 one cell down: the answer stays the same</text>`, 'Max pooling: a four by four map cut into two by two tiles, keeping the largest number of each tile');
  };

  /* 5: a small network */
  const figNet = () => {
    const slab = (x, n, s, c) => Array.from({ length: n }, (_, i) => `<rect x="${x + i * 7}" y="${128 - s / 2 + i * 7 - n * 3.5}" width="${s}" height="${s}" rx="3" class="bx bx--${c}"/>`).join('');
    return fig(440, 250, slab(18, 1, 92, 'warn') + slab(136, 4, 62, 'live') + slab(236, 4, 34, 'ok') + slab(306, 6, 18, 'live') + `<circle cx="408" cy="98" r="13" class="bx bx--hot"/><circle cx="408" cy="150" r="13" class="bx bx--hot"/><text x="408" y="103" text-anchor="middle" class="tw">5</text><text x="408" y="155" text-anchor="middle" class="tw">8</text><path d="M370 122L394 101M370 130L394 148" class="ln"/><path d="M114 128h14M222 128h9M290 128h10" class="ln"/>` +
      `<text x="64" y="205" text-anchor="middle" class="tl">picture</text><text x="176" y="205" text-anchor="middle" class="tl">filters</text><text x="262" y="205" text-anchor="middle" class="tl">pool</text><text x="332" y="205" text-anchor="middle" class="tl">filters</text><text x="408" y="205" text-anchor="middle" class="tl">answer</text><text x="220" y="236" text-anchor="middle" class="tl">edges → corners and curves → parts → things</text>`, 'A small convolutional network: picture, filters, pooling, more filters, and an answer');
  };

  root.WI_BRIEF = { pages: [
    { kicker: 'The idea', title: 'A small window reads a big picture', body: '<p>To a computer a picture is a grid of numbers. A <b>filter</b> is a tiny grid of weights that slides over it. At each stop, multiply pixel by weight and add up the nine products.</p><p>Every stop gives one number. Together they make a new picture, the <b>feature map</b>. Move the slider and follow the sum.</p>', formulas: [{ label: 'One output cell', tex: T`y_{r,c} = \sum_{i}\sum_{j} w_{i,j}\; x_{r+i,\,c+j}`, note: 'Libraries call this a convolution. Strictly it is a cross-correlation, because the filter is not flipped first.' }], figure: demo },
    { kicker: 'What weights do', title: 'The weights decide what lights up', body: '<p>Minus on one side and plus on the other gives a filter that compares: it answers strongly on an <b>edge</b> and with 0 where nothing changes. Turn it a quarter and it finds the other kind of edge.</p><p>All weights equal gives an average, which <b>blurs</b>. If the weights add up to 0, plain areas vanish.</p>', figure: h => { h.innerHTML = figKinds(); } },
    { kicker: 'Sizes', title: 'Stride and padding set the output size', body: '<p>A window of 3 cannot be centred on the outermost pixels, so the output shrinks. <b>Padding</b> adds a border of zeros to make up for it. <b>Stride</b> lets the window jump, which shrinks the output on purpose.</p>', formulas: [{ label: 'Output size along one side', tex: T`\text{out} = \dfrac{n + 2p - k}{s} + 1`, note: 'n picture, k window, p padding on each side, s stride. Here (7 + 2 − 3) / 2 + 1 = 4.' }], figure: h => { h.innerHTML = figSize(); } },
    { kicker: 'Stacking', title: 'Pool, stack, and see further', body: '<p><b>Max pooling</b> keeps the largest number in each tile. The map shrinks, and a feature that moves a little inside its tile gives the same answer.</p><p>A second filter on top of the first reads nine numbers that each saw nine pixels. The <b>receptive field</b> grows with every layer, and faster after pooling.</p>', formulas: [{ label: 'Receptive field', tex: T`r_{\text{new}} = r + (k - 1)\cdot j`, note: 'j is how many picture pixels one step is worth. Pooling by 2 doubles it.' }], figure: h => { h.innerHTML = figPool(); } },
    { kicker: 'Learning', title: 'Who picks the weights?', body: '<p>In this game, you do. In a <b>convolutional neural network</b> training does it: the weights start random, and backpropagation nudges them until the answers are right.</p><p>The same nine weights are used at every stop. That is why a filter that has learned an edge in one corner knows it everywhere, and why it needs so few weights.</p>', figure: h => { h.innerHTML = figNet(); } },
  ] };
})(window);
