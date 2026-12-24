/* Draw the Line: the briefing. Five pages: a score is not a decision, the two rates, what mistakes cost (interactive), the crowd, fairness. */
(function (root) {
  'use strict';
  const T = String.raw;
  const fig = (w, h, body, label) => `<svg class="fg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
  const A = '#00a6d6', B = '#ec6842';
  const sq = (x, y, e) => `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2.5" fill="${B}"${e ? ' stroke="#fff" stroke-width="2.2"' : ''}/>`;
  const ci = (x, y, e) => `<circle cx="${x}" cy="${y}" r="6.2" fill="${A}"${e ? ' stroke="#fff" stroke-width="2.2"' : ''}/>`;

  /* 1: people stacked by score, and a line */
  const figLine = () => {
    const up = [0, 1, 0, 1, 1, 2, 3, 4, 5, 4], dn = [5, 6, 4, 3, 2, 1, 1, 1, 0, 0], X = i => 40 + i * 40 + 0, line = 260; let g = '';
    up.forEach((n, i) => { for (let j = 0; j < n; j++) g += sq(X(i), 112 - j * 16, X(i) < line); }); dn.forEach((n, i) => { for (let j = 0; j < n; j++) g += ci(X(i), 152 + j * 16, X(i) > line); });
    return fig(440, 280, `<rect x="${line}" y="22" width="166" height="232" fill="rgba(255,184,28,.09)"/><path d="M20 122H420M20 142H420" class="ln ln--dim"/><text x="24" y="136" class="tl">score 0</text><text x="416" y="136" class="tl" text-anchor="end">100</text>${g}<path d="M${line} 22V254" class="ln ln--warn"/><rect x="${line - 24}" y="121" width="48" height="22" rx="5" fill="#ffb81c"/><text x="${line}" y="136.5" text-anchor="middle" style="fill:#081a31;font-weight:700">line</text>` +
      `<text x="24" y="38" class="tw">missed</text><text x="416" y="38" class="tok" text-anchor="end">found</text><text x="24" y="270" class="tok">left alone</text><text x="416" y="270" class="tw" text-anchor="end">false alarm</text>`,
    'People stacked by score, squares above the axis and circles below. A vertical line splits them into missed, found, left alone and false alarm. The mistakes have a white ring.');
  };
  /* 2: the two rates pull together */
  const figRates = () => {
    const X = t => 46 + t * 3.6, Y = v => 214 - v * 176, S = (x, m) => 1 / (1 + Math.exp((x - m) / 9)); let a = '', b = '';
    for (let t = 0; t <= 100; t += 2) { a += `${t ? 'L' : 'M'}${X(t)} ${Y(S(t, 66)).toFixed(1)} `; b += `${t ? 'L' : 'M'}${X(t)} ${Y(S(t, 30)).toFixed(1)} `; }
    return fig(440, 262, `<path d="M46 214H410M46 214V34" class="ln ln--dim"/><text x="38" y="42" class="tl" text-anchor="end">all</text><text x="38" y="218" class="tl" text-anchor="end">0</text><path d="${a}" fill="none" stroke="${B}" stroke-width="3.4"/><path d="${b}" fill="none" stroke="${A}" stroke-width="3" stroke-dasharray="7 5"/>` +
      `<text x="${X(66) + 10}" y="${Y(0.62)}" class="thot">hit rate</text><text x="${X(3)}" y="${Y(0.2)}" class="tlive">false alarms</text><path d="M${X(47)} 34V214" class="ln ln--warn" stroke-dasharray="4 5"/><text x="228" y="246" text-anchor="middle" class="tl">move the line to the right → fewer flags of both kinds</text>`,
    'Hit rate and false-alarm rate both fall as the line moves right; the false-alarm rate falls first.');
  };
  /* 3: a small bill to play with: the two prices move the bottom of the valley */
  function figCost(host) {
    host.innerHTML = '<div class="demo"><canvas width="880" height="500" role="img" aria-label="The bill for every line, with its lowest point marked"></canvas><div class="demo__ctl"><label for="lnRatio">A miss costs</label><input type="range" id="lnRatio" min="-10" max="10" value="0"><output id="lnOut" for="lnRatio"></output></div><p class="demo__msg" id="lnMsg"></p></div>';
    const cv = host.querySelector('canvas'), c = cv.getContext('2d'), inp = host.querySelector('input'), out = host.querySelector('output'), msg = host.querySelector('#lnMsg'), E = root.LN;
    /* an honest score for two bell curves, 100 people of each kind: miss(t) and fa(t) follow from the curves */
    const cdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
    const D = 1.8, lat = t => Math.log(t / (100 - t)) / D;
    const paint = () => {
      const k = Math.pow(10, inp.value / 10), price = { miss: k >= 1 ? k : 1, fa: k >= 1 ? 1 : 1 / k }, v = []; let best = 1;
      for (let t = 1; t <= 99; t++) { const x = lat(t); v[t] = price.miss * cdf(x - D / 2) + price.fa * (1 - cdf(x + D / 2)); if (v[t] < v[best]) best = t; }
      const be = Math.round(E.breakEven(price)), X = t => 70 + t * 7.5, top = Math.min(...v.slice(1)) * 4, Y = u => 420 - Math.min(1.02, u / top) * 360;
      c.clearRect(0, 0, 880, 500); c.lineWidth = 2; c.strokeStyle = 'rgba(170,195,225,.34)'; c.beginPath(); c.moveTo(70, 40); c.lineTo(70, 420); c.lineTo(830, 420); c.stroke();
      c.strokeStyle = '#ffb81c'; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); for (let t = 1; t <= 99; t++) t === 1 ? c.moveTo(X(t), Y(v[t])) : c.lineTo(X(t), Y(v[t])); c.stroke();
      c.strokeStyle = '#6cc24a'; c.lineWidth = 4; c.setLineDash([8, 9]); c.beginPath(); c.moveTo(X(best), Y(v[best])); c.lineTo(X(best), 420); c.stroke(); c.setLineDash([]); c.fillStyle = '#6cc24a'; c.beginPath(); c.arc(X(best), Y(v[best]), 13, 0, 7); c.fill();
      c.font = '500 25px "JetBrains Mono", monospace'; c.fillStyle = '#9aa9bb'; c.textAlign = 'left'; c.fillText('bill', 82, 60); c.fillText('0', 64, 456); c.textAlign = 'right'; c.fillText('line at 100', 830, 456); c.textAlign = 'center'; c.fillStyle = '#6cc24a'; c.fillText(String(best), PAI.clamp(X(best), 110, 660), 456);
      const f = k >= 1 ? `${k.toFixed(k < 3 ? 1 : 0)}× a false alarm` : `1/${(1 / k).toFixed(1 / k < 3 ? 1 : 0)} of a false alarm`; out.textContent = Math.abs(k - 1) < 0.01 ? 'the same' : f;
      msg.innerHTML = `Lowest bill with the line at <b>${best}</b>. The formula says ${be}. ${best < 45 ? 'Misses are expensive, so flag early.' : best > 55 ? 'False alarms are expensive, so flag only when nearly sure.' : 'Only with equal prices is 50 the right line.'}`;
    };
    inp.addEventListener('input', paint); paint();
  }
  /* 4: the same line in two crowds of 100 flags */
  const figCrowd = () => {
    const E = root.LN, hit = 0.86, fa = 0.08, bar = (y, base, name) => { const p = E.precisionAt(hit, fa, base), w = 300 * p; return `<text x="40" y="${y - 12}" class="tw">${name}</text><rect x="40" y="${y}" width="${w}" height="26" rx="4" fill="${B}"/><rect x="${40 + w}" y="${y}" width="${300 - w}" height="26" rx="4" fill="${A}"/><text x="352" y="${y + 19}" class="tb">${Math.round(p * 100)}%</text>`; };
    return fig(440, 240, `<text x="40" y="26" class="tl">who is behind 100 flags?</text>${bar(66, 0.4, '40 in 100 have it')}${bar(136, 0.04, '4 in 100 have it')}<rect x="40" y="196" width="12" height="12" rx="2.5" fill="${B}"/><text x="58" y="206" class="tl">really has it</text><circle cx="196" cy="202" r="6" fill="${A}"/><text x="208" y="206" class="tl">false alarm</text><text x="352" y="206" class="tl">precision</text>`,
      'With the same hit rate of 86% and false-alarm rate of 8%, 88% of the flags are right when 40 in 100 have the disease, and 31% when 4 in 100 do.');
  };
  /* 5: two groups, two promises */
  const figFair = () => fig(440, 250, `<rect x="24" y="30" width="184" height="96" rx="8" class="bx bx--live"/><text x="116" y="58" text-anchor="middle" class="tb">Promise 1</text><text x="116" y="82" text-anchor="middle">a flag is right</text><text x="116" y="100" text-anchor="middle">equally often</text><rect x="232" y="30" width="184" height="96" rx="8" class="bx bx--hot"/><text x="324" y="58" text-anchor="middle" class="tb">Promise 2</text><text x="324" y="82" text-anchor="middle">equal misses and</text><text x="324" y="100" text-anchor="middle">equal false alarms</text>` +
    '<path d="M116 126C116 160 200 156 220 178M324 126C324 160 240 156 220 178" class="ln"/><rect x="60" y="178" width="320" height="50" rx="8" class="bx bx--warn"/><text x="220" y="199" text-anchor="middle" class="tw">different base rates + imperfect model</text><text x="220" y="218" text-anchor="middle" class="twarn">you can keep one, not both</text>',
  'Two promises, equal precision and equal error rates, lead to one box: with different base rates and an imperfect model you can keep one, not both');

  const PAGES = [
    { kicker: 'The idea', title: 'A score is not a decision',
      body: '<p>Most classifiers do not say yes or no. They give a <b>score</b>. Someone then draws a line, and everyone at or above it is <b>flagged</b>.</p><p>Wherever the line goes, some people end up on the wrong side. Two kinds of mistake, two kinds of people who pay for them.</p>',
      formulas: [{ label: 'The decision', tex: T`\text{flag if } \; \text{score} \ge t` }], figure: h => { h.innerHTML = figLine(); } },
    { kicker: 'Two rates', title: 'You cannot lower both by moving the line',
      body: '<p>The <b>hit rate</b> (or recall) is the share of real cases you flag. The <b>false-alarm rate</b> is the share of the others you flag by mistake. Move the line, and both go the same way.</p><p>Plot one against the other for every line and you get the <b>ROC curve</b>.</p>',
      formulas: [{ label: 'Hit rate', tex: T`\dfrac{TP}{TP + FN}` }, { label: 'False-alarm rate', tex: T`\dfrac{FP}{FP + TN}` }], figure: h => { h.innerHTML = figRates(); } },
    { kicker: 'Try it', title: 'Prices decide where the line goes',
      body: '<p>Put a price on each mistake and add up the <b>bill</b> for every line. The lowest point is your line. Move the slider: the model stays the same, the best line does not.</p>',
      formulas: [{ label: 'The bill', tex: T`FN \cdot c_{\text{miss}} + FP \cdot c_{\text{alarm}}` }, { label: 'Best line for an honest score', tex: T`t^{*} = \dfrac{c_{\text{alarm}}}{c_{\text{alarm}} + c_{\text{miss}}}` }], figure: figCost },
    { kicker: 'The crowd', title: 'The same flag can mean something else',
      body: '<p><b>Precision</b> is the share of flags that are right. It depends on the model, on the line, and on how common the thing is in the crowd: the <b>base rate</b>.</p><p>Look for something rare, and even a good model can raise mostly false alarms.</p>',
      formulas: [{ label: 'Precision', tex: T`\dfrac{TP}{TP + FP}` }], figure: h => { h.innerHTML = figCrowd(); } },
    { kicker: 'Fairness', title: 'Fair in which sense?',
      body: '<p>With two groups, “fair” can mean several reasonable things, and each is a formula you can check. When the base rates differ, some of them exclude each other.</p><p>No model can choose between them. In the later levels, <b>you</b> will.</p>', figure: h => { h.innerHTML = figFair(); } },
  ];
  root.LN_BRIEF = { pages: PAGES };
})(window);
