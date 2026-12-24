/* Layout audit: a development aid, not part of the games.
   Load it into any page (for example from the console:
       document.head.append(Object.assign(document.createElement('script'), { src: '/tools/layout_audit.js' }))
   ), resize the window, and call __audit(). It reports, for what is on screen right now:
     - the page scrolling sideways
     - text or controls pushed past the left or right edge
     - text clipped by its own box
     - content overlapping other content (text is measured by its real line boxes, and anything hidden by a
       scrolling or clipping ancestor is measured only where it is actually visible)
     - in Trace the Net, weight tags, callouts and nodes that collide or get cut by the frame
     - the main action sitting off screen
   Open dialogs are compared only with themselves. The level name that fades over the plot (.banner) is meant to cover it, so it is left out. */
window.__audit = function () {
  const vw = innerWidth, vh = innerHeight, issues = [];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'HTML', 'BODY', 'HEAD']);
  const visible = el => {
    if (el.checkVisibility && !el.checkVisibility()) return false;          // for one, the inside of a closed <details>
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    }
    const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1;
  };
  const name = el => {
    const id = el.id ? '#' + el.id : '', c = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '';
    const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    return `${el.tagName.toLowerCase()}${id}${c}${t ? ' "' + t + '"' : ''}`;
  };
  const inSvg = el => !!el.closest('svg') || el.tagName === 'CANVAS';
  const clippers = el => {
    const out = [];
    for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const o = getComputedStyle(n);
      if (o.overflowX !== 'visible' || o.overflowY !== 'visible') out.push(n);
    }
    return out;
  };
  const clip = (el, r) => {            // the part of r that survives every clipping ancestor
    let a = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (const n of clippers(el)) {
      const q = n.getBoundingClientRect();
      a = { left: Math.max(a.left, q.left), top: Math.max(a.top, q.top), right: Math.min(a.right, q.right), bottom: Math.min(a.bottom, q.bottom) };
    }
    return { left: a.left, top: a.top, right: a.right, bottom: a.bottom, width: a.right - a.left, height: a.bottom - a.top };
  };
  const scrollable = el => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n);
      if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (n.scrollHeight > n.clientHeight + 2 || n.scrollWidth > n.clientWidth + 2)) return n;
    }
    return null;
  };

  if (document.documentElement.scrollWidth > vw + 1) issues.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${vw}`);

  const boxes = [];
  document.querySelectorAll('body *').forEach(el => {
    if (SKIP.has(el.tagName) || inSvg(el) || el.closest('.katex, .katex-mathml, math, .sr-only, .banner, [hidden]')) return;
    const isCtl = ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(el.tagName);
    const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!isCtl && !hasText) return;
    if (!isCtl && getComputedStyle(el).display === 'inline') return;     // part of a paragraph's flow
    if (!visible(el)) return;
    const cs = getComputedStyle(el), clippedText = /(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    let r;
    if (hasText && !isCtl && !clippedText) { const rg = document.createRange(); rg.selectNodeContents(el); r = rg.getBoundingClientRect(); } else r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const v = clip(el, r);
    if (v.width < 2 || v.height < 2) return;                              // scrolled or clipped out of sight
    boxes.push({ el, r: v, ctl: isCtl, sc: scrollable(el) });
  });

  boxes.forEach(b => { if (!b.sc && (b.r.right > vw + 2 || b.r.left < -2)) issues.push(`off-screen x: ${name(b.el)} [${Math.round(b.r.left)}..${Math.round(b.r.right)}]`); });
  boxes.forEach(b => {
    const el = b.el, cs = getComputedStyle(el);
    if (b.ctl && el.tagName !== 'INPUT' && el.scrollWidth > el.clientWidth + 2 && /(hidden|clip)/.test(cs.overflowX)) issues.push(`clipped: ${name(el)} (${el.scrollWidth}>${el.clientWidth})`);
    else if (!b.ctl && /(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2) issues.push(`clipped: ${name(el)} (${el.scrollWidth}>${el.clientWidth})`);
  });
  const rel = (a, b) => a.contains(b) || b.contains(a);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (rel(a.el, b.el)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 2 && h > 2 && w * h > 0.12 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) {
      if (a.el.closest('.modal, .brief') !== b.el.closest('.modal, .brief')) continue;
      issues.push(`overlap: ${name(a.el)} x ${name(b.el)} (${Math.round(w)}x${Math.round(h)})`);
    }
  }

  const net = document.querySelector('#net');
  if (net && document.querySelector('#netwrap')) {
    const parts = [...net.querySelectorAll('.wpill.is-shown, .call.is-shown, .node:not(.is-far) .node__body')].filter(visible).map(e => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i], b = parts[j], w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 3 && h > 3) issues.push(`diagram overlap: ${a.e.getAttribute('class')} x ${b.e.getAttribute('class')}`);
    }
    const wrap = document.querySelector('#netwrap').getBoundingClientRect();
    parts.forEach(p => { if (p.r.left < wrap.left - 4 || p.r.right > wrap.right + 4 || p.r.top < wrap.top - 4 || p.r.bottom > wrap.bottom + 4) issues.push(`diagram part cut by the frame: ${p.e.getAttribute('class')}`); });
  }

  const prim = document.querySelector('#btnSwing, #btnSubmit, #entry button[type=submit], #btnDeal');
  if (prim && visible(prim)) { const r = prim.getBoundingClientRect(); if (r.bottom > vh + 2 || r.top < 0) issues.push(`main action off screen: ${name(prim)} top=${Math.round(r.top)} bottom=${Math.round(r.bottom)} vh=${vh}`); }

  const sizes = ['#netwrap', '#course', '#plane', '.console', '.caddie', '.side'].map(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return `${s}:${Math.round(r.width)}x${Math.round(r.height)}`; }).filter(Boolean).join(' ');
  return { vw, vh, sizes, issues: [...new Set(issues)].slice(0, 8) };
};
