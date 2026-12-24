/* PRACTICAL AI core: the small runtime every game shares. Classic script, no modules, works from file://. */
(function (global) {
  'use strict';

  const PAI = {};
  const doc = global.document;

  /* ------------------------------------------------------------------ dom */

  PAI.$ = (sel, root) => (root || doc).querySelector(sel);
  PAI.$$ = (sel, root) => Array.from((root || doc).querySelectorAll(sel));
  PAI.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  PAI.icon = (name, cls) => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  PAI.sleep = ms => new Promise(r => setTimeout(r, ms));
  PAI.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  PAI.lerp = (a, b, t) => a + (b - a) * t;
  PAI.reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  PAI.params = new URLSearchParams(global.location ? global.location.search : '');
  /* the hosted copy sets window.PAI_HOSTED before this file loads; there a query string may not survive, so settings travel as codes and flags */
  PAI.hosted = !!global.PAI_HOSTED;

  PAI.el = function (tag, attrs, children) {
    const n = doc.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    if (children) for (const c of [].concat(children)) if (c != null) n.append(c.nodeType ? c : doc.createTextNode(c));
    return n;
  };

  PAI.logo = '<svg class="logo" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 4.5C8.5 4.5 8.5 19 21 19.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="21" cy="19.5" r="2.4" fill="#6cc24a"/><path d="M3 20.5h18M3 4v16" stroke="currentColor" stroke-opacity=".35" stroke-width="1"/></svg>';

  /* ------------------------------------------------------------------ rng */

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return function () { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
  }
  function mulberry32(a) {
    return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  PAI.rng = function (seed) {
    const s = seed == null || seed === '' ? String(Math.floor(Math.random() * 1e9)) : String(seed);
    const next = mulberry32(xmur3(s)());
    const r = () => next();
    r.seed = s;
    r.int = n => Math.floor(next() * n);
    r.range = (a, b) => a + next() * (b - a);
    r.chance = p => next() < p;
    r.pick = arr => arr[Math.floor(next() * arr.length)];
    r.shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    r.normal = () => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return r;
  };
  PAI.newSeed = () => Math.random().toString(36).slice(2, 7);

  /* class code: seed/cards/opponents/level in one string an instructor can put on a slide, e.g. week1/17/3/medium */
  PAI.classCode = {
    make(o) { return [o.seed, o.cards, o.bots, o.level].join('/'); },
    parse(s) {
      const m = /^\s*([^/\s][^/]{0,23}?)\s*\/\s*(\d{1,3})\s*\/\s*([1-4])\s*\/\s*(easy|medium|hard)\s*$/i.exec(String(s || ''));
      return m ? { seed: m[1], cards: PAI.clamp(+m[2], 8, 104), bots: +m[3], level: m[4].toLowerCase() } : null;
    },
  };

  /* ------------------------------------------------------------------ storage + progress */

  const mem = {};
  const ls = () => { try { return global.localStorage; } catch (e) { return null; } };
  PAI.store = {
    get(key, def) {
      try { const v = ls().getItem('pai.' + key); return v == null ? (key in mem ? mem[key] : def) : JSON.parse(v); } catch (e) { return key in mem ? mem[key] : def; }
    },
    set(key, val) { mem[key] = val; try { ls().setItem('pai.' + key, JSON.stringify(val)); } catch (e) { /* private mode: keep in memory */ } },
  };
  /* instructor mode: every level open. ?unlock=all does it for one page load; the flag does it where a query string cannot reach the page */
  PAI.unlockAll = () => PAI.params.get('unlock') === 'all' || !!PAI.store.get('unlockAll', false);
  /* game shortcuts must not steal keys from a focused control: Enter or Space on a button is that button's click,
     and letters typed into a field are text. Returns true when the shortcut handler should leave the key alone. */
  PAI.keyOwnedByControl = e => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return false;
    if (t.closest('input:not([type=range]), select, textarea, [contenteditable=""], [contenteditable="true"]')) return true;
    return (e.key === 'Enter' || e.key === ' ') && !!t.closest('button, a[href], summary, input, [role=button]');
  };
  PAI.progress = {
    all() { return PAI.store.get('progress', {}); },
    get(game) { return this.all()[game] || {}; },
    merge(game, patch) { const all = this.all(); all[game] = Object.assign({}, all[game], patch); PAI.store.set('progress', all); return all[game]; },
    best(game, key, value, higherIsBetter) {
      const cur = this.get(game)[key];
      if (cur == null || (higherIsBetter ? value > cur : value < cur)) { this.merge(game, { [key]: value }); return true; }
      return false;
    },
  };

  /* ------------------------------------------------------------------ sound (all synthesized) */

  const AC = global.AudioContext || global.webkitAudioContext;
  let ctx = null, master = null, noiseBuf = null;
  function audio() {
    if (!AC || sfx.muted) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(o) {
    const c = audio(); if (!c) return;
    const t0 = c.currentTime + (o.t || 0), d = o.d || 0.15, v = o.v == null ? 0.18 : o.v;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (o.a || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    let out = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); out = f; }
    out.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + d + 0.05);
  }
  function noise(o) {
    const c = audio(); if (!c) return;
    const t0 = c.currentTime + (o.t || 0), d = o.d || 0.1, v = o.v == null ? 0.15 : o.v;
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f || 2000, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (o.a || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + d + 0.05);
  }
  // pitches live in A minor pentatonic so overlapping sounds never clash
  const N = { A3: 220, C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, C6: 1046.5, E6: 1318.5 };
  const sfx = PAI.sfx = {
    muted: !!PAI.store.get('mute', false),
    toggle() { sfx.muted = !sfx.muted; PAI.store.set('mute', sfx.muted); if (!sfx.muted) sfx.tick(); return sfx.muted; },
    tick() { tone({ f: N.A5, d: 0.05, v: 0.07, type: 'triangle' }); },
    type() { tone({ f: 1500 + Math.random() * 300, d: 0.018, v: 0.025, type: 'square', lp: 4000 }); },
    ok() { tone({ f: N.E5, d: 0.16, v: 0.16, type: 'triangle' }); tone({ f: N.A5, d: 0.3, v: 0.16, type: 'triangle', t: 0.07 }); noise({ f: 7000, type: 'highpass', d: 0.12, v: 0.03, t: 0.07 }); },
    bad() { tone({ f: 150, f2: 70, d: 0.26, v: 0.2, type: 'sawtooth', lp: 700 }); noise({ f: 300, d: 0.12, v: 0.06, type: 'lowpass' }); },
    soft() { tone({ f: N.D5, d: 0.1, v: 0.1, type: 'sine' }); },
    pulse(i) { tone({ f: [N.A4, N.C5, N.D5, N.E5, N.G5][(i || 0) % 5], d: 0.14, v: 0.07, type: 'sine' }); },
    whoosh(up) { noise({ f: up ? 500 : 3200, f2: up ? 3600 : 500, q: 0.8, d: 0.34, v: 0.09 }); },
    flip() { noise({ f: 5200, type: 'highpass', d: 0.05, v: 0.12 }); tone({ f: 380, f2: 240, d: 0.06, v: 0.07, type: 'triangle' }); },
    slap() { tone({ f: 190, f2: 80, d: 0.12, v: 0.22, type: 'sine' }); noise({ f: 1800, q: 0.6, d: 0.09, v: 0.16 }); },
    stamp() { tone({ f: 120, f2: 55, d: 0.22, v: 0.3, type: 'sine' }); noise({ f: 900, q: 0.5, d: 0.14, v: 0.2 }); tone({ f: 1180, d: 0.4, v: 0.03, type: 'triangle', t: 0.02 }); },
    swing() { noise({ f: 700, f2: 2800, q: 1.2, d: 0.2, v: 0.1 }); tone({ f: 130, f2: 90, d: 0.1, v: 0.16, t: 0.17, type: 'sine' }); },
    hole() { tone({ f: 330, f2: 200, d: 0.16, v: 0.2, type: 'sine' }); [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone({ f, d: 0.28, v: 0.13, type: 'triangle', t: 0.14 + i * 0.08 })); },
    split() { noise({ f: 6500, f2: 900, q: 1, d: 0.16, v: 0.1 }); tone({ f: 520, f2: 300, d: 0.12, v: 0.08, type: 'triangle' }); },
    win() { [N.A4, N.C5, N.E5, N.A5, N.E5, N.A5, N.C6, N.E6].forEach((f, i) => tone({ f, d: 0.34, v: 0.12, type: 'triangle', t: i * 0.085 })); },
    lose() { [N.E4, N.D4, N.C4, N.A3].forEach((f, i) => tone({ f, d: 0.3, v: 0.13, type: 'triangle', t: i * 0.14 })); },
    unlock() { [N.G4, N.C5, N.G5].forEach((f, i) => tone({ f, d: 0.22, v: 0.1, type: 'sine', t: i * 0.07 })); },
  };
  // browsers only start audio after a gesture
  ['pointerdown', 'keydown'].forEach(ev => doc.addEventListener(ev, () => { if (ctx && ctx.state === 'suspended') ctx.resume(); }, { passive: true }));

  /* ------------------------------------------------------------------ ui */

  const ui = PAI.ui = {};

  let toastBox = null;
  ui.toast = function (msg, kind, ms) {
    if (!toastBox) { toastBox = PAI.el('div', { class: 'toasts', 'aria-live': 'polite' }); doc.body.append(toastBox); }
    const t = PAI.el('div', { class: 'toast' + (kind ? ' toast--' + kind : '') }, msg);
    toastBox.append(t);
    setTimeout(() => { t.classList.add('is-out'); setTimeout(() => t.remove(), 400); }, ms || 2600);
  };

  /* opts: { title, html, actions:[{label, kind, icon, onClick, close=true}], onClose, wide } */
  ui.modal = function (opts) {
    const prev = doc.activeElement;
    const titleId = 'm' + Math.random().toString(36).slice(2, 8);
    const card = PAI.el('div', { class: 'modal__card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId });
    card.innerHTML =
      `<div class="modal__head"><h2 id="${titleId}">${opts.title || ''}</h2><button class="btn btn--icon btn--sm" aria-label="Close" data-x>${PAI.icon('x')}</button></div>` +
      `<div class="modal__body">${opts.html || ''}</div>`;
    const foot = PAI.el('div', { class: 'modal__foot' });
    const root = PAI.el('div', { class: 'modal' }, card);
    const api = {
      el: root,
      close(result) {
        if (!root.isConnected) return;
        root.remove(); doc.removeEventListener('keydown', onKey, true);
        if (prev && prev.focus) prev.focus();
        if (opts.onClose) opts.onClose(result);
      },
    };
    (opts.actions || []).forEach(a => {
      const b = PAI.el('button', { class: 'btn' + (a.kind ? ' btn--' + a.kind : ''), html: (a.icon ? PAI.icon(a.icon) : '') + PAI.esc(a.label) });
      b.addEventListener('click', () => { if (a.onClick) a.onClick(api); if (a.close !== false) api.close(a.label); });
      foot.append(b);
    });
    if (foot.children.length) card.append(foot);
    card.querySelector('[data-x]').addEventListener('click', () => api.close('x'));
    const opened = performance.now();      // the second half of a double click on the button that opened it must not close it
    root.addEventListener('pointerdown', e => { if (e.target === root && performance.now() - opened > 400) api.close('backdrop'); });
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); api.close('esc'); }
      else if (e.key === 'Tab') {
        const f = PAI.$$('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', card).filter(n => !n.disabled);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    doc.addEventListener('keydown', onKey, true);
    doc.body.append(root);
    const primary = card.querySelector('.btn--go') || card.querySelector('.modal__foot .btn') || card.querySelector('[data-x]');
    if (primary) primary.focus({ preventScroll: true });      // a long dialog opens at its top
    return api;
  };

  /* particle burst on a shared canvas; cheap, self-cleaning */
  let burstCv = null, burstCtx = null, parts = [], burstRaf = 0;
  function burstLoop() {
    const w = burstCv.width, h = burstCv.height;
    burstCtx.clearRect(0, 0, w, h);
    const dpr = burstCv._dpr || 1;
    parts = parts.filter(p => p.life > 0);
    for (const p of parts) {
      p.vy += p.g * dpr; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.life -= 1; p.rot += p.vr;
      burstCtx.save(); burstCtx.translate(p.x, p.y); burstCtx.rotate(p.rot);
      burstCtx.globalAlpha = Math.min(1, p.life / 18);
      burstCtx.fillStyle = p.c;
      if (p.shape === 0) burstCtx.fillRect(-p.s, -p.s * 0.4, p.s * 2, p.s * 0.8); else { burstCtx.beginPath(); burstCtx.arc(0, 0, p.s * 0.7, 0, 7); burstCtx.fill(); }
      burstCtx.restore();
    }
    if (parts.length) burstRaf = requestAnimationFrame(burstLoop);
    else { burstRaf = 0; burstCv.remove(); burstCv = null; }
  }
  ui.burst = function (x, y, o) {
    if (PAI.reduced) return;
    o = o || {};
    if (!burstCv) {
      burstCv = PAI.el('canvas', { 'aria-hidden': 'true' });
      Object.assign(burstCv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 90 });
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      burstCv._dpr = dpr; burstCv.width = innerWidth * dpr; burstCv.height = innerHeight * dpr;
      burstCtx = burstCv.getContext('2d'); doc.body.append(burstCv);
    }
    const dpr = burstCv._dpr, colors = o.colors || ['#6cc24a', '#00a6d6', '#ffb81c', '#eef3f7'];
    const n = o.count || 28, sp = (o.speed || 7) * dpr;
    for (let i = 0; i < n; i++) {
      const a = (o.angle != null ? o.angle : Math.random() * Math.PI * 2) + (Math.random() - 0.5) * (o.spread || Math.PI * 2);
      const s = sp * (0.35 + Math.random() * 0.8);
      parts.push({ x: x * dpr, y: y * dpr, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.lift || 0) * dpr, g: o.gravity == null ? 0.16 : o.gravity, life: 40 + Math.random() * 34, s: (2.5 + Math.random() * 3.5) * dpr, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: colors[i % colors.length], shape: Math.random() < 0.55 ? 0 : 1 });
    }
    if (!burstRaf) burstRaf = requestAnimationFrame(burstLoop);
  };

  /* number tween */
  ui.tween = function (from, to, ms, onUpdate, done) {
    if (PAI.reduced) { onUpdate(to); if (done) done(); return; }
    const t0 = performance.now();
    (function step(now) {
      const k = PAI.clamp((now - t0) / ms, 0, 1), e = 1 - Math.pow(1 - k, 4);
      onUpdate(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step); else if (done) done();
    })(t0);
  };

  ui.starsHtml = function (n, max) {
    max = max || 3; let s = '<span class="stars" role="img" aria-label="' + n + ' of ' + max + ' stars">';
    for (let i = 0; i < max; i++) s += PAI.icon('star', i < n ? 'on' : '');
    return s + '</span>';
  };

  /* copy text; if the browser refuses, show it in a dialog with the text selected (prompt() is blocked in some frames) */
  ui.copy = async function (text, doneMsg) {
    try { await navigator.clipboard.writeText(text); ui.toast(doneMsg || 'Copied.', 'ok'); return true; }
    catch (e) {
      const m = ui.modal({ title: /^https?:/i.test(text) ? 'Copy this link' : 'Copy this code', html: `<input type="text" readonly value="${PAI.esc(text)}" style="width:100%;height:44px;padding:0 12px;border:1px solid var(--line-3);border-radius:4px;background:var(--bp-800);color:var(--fg);font:500 13px var(--font-mono)" aria-label="Text to copy">`, actions: [{ label: 'Done', kind: 'go' }] });
      const inp = m.el.querySelector('input'); if (inp) { inp.focus(); inp.select(); }
      return false;
    }
  };

  /* TeX to markup. The hosted copy cannot load KaTeX's font files, so there it asks for MathML. */
  PAI.tex = function (src, display) {
    try { return global.katex.renderToString(src, { displayMode: !!display, throwOnError: false, strict: 'ignore', output: global.PAI_HOSTED ? 'mathml' : 'htmlAndMathml' }); }
    catch (e) { return '<span class="tex-fallback">' + PAI.esc(src) + '</span>'; }
  };

  /* A paged briefing: a concept, the formulas, a figure.
     opts: { label, doneLabel, pages: [{ kicker, title, body (html), formulas: [tex | { label, tex, note }], figure(host, ctx) -> cleanup? }], onDone(reason) } */
  PAI.briefing = function (opts) {
    const pages = opts.pages || [], prev = doc.activeElement;
    const titleId = 'b' + Math.random().toString(36).slice(2, 8);
    let i = 0, cleanup = null, closed = false;
    const root = PAI.el('div', { class: 'brief', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId });
    root.innerHTML =
      `<div class="brief__card">` +
      `<header class="brief__top"><span class="label">${PAI.esc(opts.label || 'Briefing')}</span><span class="brief__count num" data-count></span><button class="btn btn--icon btn--sm" data-x type="button" aria-label="Skip the briefing">${PAI.icon('x')}</button></header>` +
      `<div class="brief__page" data-page></div>` +
      `<footer class="brief__foot"><ol class="brief__dots" data-dots aria-hidden="true"></ol><span class="brief__nav"><button class="btn" data-back type="button">Back</button><button class="btn btn--go" data-next type="button"></button></span></footer>` +
      `</div>`;
    const q = s => root.querySelector(s);
    /* a formula that is wider than its card shrinks until it fits, so a phone or a zoomed page never makes it scroll sideways */
    const fit = () => PAI.$$('.fcard__tex', root).forEach(n => {
      n.style.fontSize = '';
      for (const s of [0.98, 0.86, 0.76, 0.66]) { if (n.scrollWidth <= n.clientWidth + 1) break; n.style.fontSize = s + 'rem'; }
    });
    function paint() {
      const p = pages[i], host = q('[data-page]');
      if (cleanup) { try { cleanup(); } catch (e) { /* the figure is gone */ } cleanup = null; }
      const fs = (p.formulas || []).map(f => {
        const o = typeof f === 'string' ? { tex: f } : f;
        return `<div class="fcard">${o.label ? `<span class="label">${PAI.esc(o.label)}</span>` : ''}<div class="fcard__tex">${PAI.tex(o.tex, true)}</div>${o.note ? `<p class="fcard__note">${o.note}</p>` : ''}</div>`;
      }).join('');
      host.innerHTML =
        `<div class="brief__text">${p.kicker ? `<p class="chip chip--live">${p.kicker}</p>` : ''}<h2 id="${titleId}">${p.title}</h2>` +
        `<div class="brief__body">${p.body || ''}</div>${fs ? `<div class="brief__formulas">${fs}</div>` : ''}</div>` +
        (p.figure ? '<figure class="brief__fig"></figure>' : '');
      host.classList.remove('is-in'); void host.offsetWidth; host.classList.add('is-in'); host.scrollTop = 0;
      if (p.figure) { const r = p.figure(q('.brief__fig'), { reduced: PAI.reduced }); if (typeof r === 'function') cleanup = r; }
      q('[data-count]').textContent = `${i + 1} / ${pages.length}`;
      q('[data-dots]').innerHTML = pages.map((_, k) => `<li class="${k < i ? 'is-done' : k === i ? 'is-now' : ''}"></li>`).join('');
      q('[data-back]').disabled = i === 0;
      q('[data-next]').innerHTML = i === pages.length - 1 ? PAI.esc(opts.doneLabel || 'Got it') : 'Next ' + PAI.icon('chevron-right');
      fit(); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
    }
    function finish(reason) {
      if (closed) return; closed = true;
      if (cleanup) { try { cleanup(); } catch (e) { /* gone */ } }
      root.remove(); doc.removeEventListener('keydown', onKey, true); global.removeEventListener('resize', fit);
      if (prev && prev.focus) prev.focus();
      if (opts.onDone) opts.onDone(reason);
    }
    const next = () => { if (i < pages.length - 1) { i++; paint(); } else finish('done'); };
    const back = () => { if (i > 0) { i--; paint(); } };
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); finish('skip'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.key === 'Tab') {
        const f = PAI.$$('button,[href],input,[tabindex]:not([tabindex="-1"])', root).filter(n => !n.disabled);
        if (!f.length) return;
        if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    }
    q('[data-next]').addEventListener('click', next);
    q('[data-back]').addEventListener('click', back);
    q('[data-x]').addEventListener('click', () => finish('skip'));
    doc.addEventListener('keydown', onKey, true); global.addEventListener('resize', fit);
    doc.body.append(root); paint(); q('[data-next]').focus();
    return { close: finish };
  };

  /* the arrow keys choose inside a group of radio buttons, as they do in any other program (a group with its own handler keeps it) */
  doc.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const r = d && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.closest && e.target.closest('[role=radio]'), g = r && r.closest('[role=radiogroup]');
    if (!g || g.onkeydown) return;
    e.preventDefault(); e.stopPropagation();
    const radios = () => PAI.$$('[role=radio]', g).filter(b => !b.disabled && b.offsetParent), all = radios(), to = all.indexOf(r) + d, k = (to + all.length) % all.length;
    if (all.length < 2) return;
    all[k].focus(); all[k].click();
    if (!all[k].isConnected && radios()[k]) radios()[k].focus();      // some games redraw the group on every choice
  }, true);

  /* generic wiring of the shared top bar controls */
  PAI.init = function (opts) {
    opts = opts || {};
    const snd = PAI.$('[data-sound]');
    if (snd) {
      const paint = () => { snd.setAttribute('aria-pressed', String(!sfx.muted)); snd.setAttribute('aria-label', sfx.muted ? 'Sound off' : 'Sound on'); snd.innerHTML = PAI.icon(sfx.muted ? 'volume-x' : 'volume-2'); };
      paint(); snd.addEventListener('click', () => { sfx.toggle(); paint(); });
    }
    const help = PAI.$('[data-help]');
    if (help && opts.help) help.addEventListener('click', opts.help);
    /* text that differs between the folder and the hosted copy */
    PAI.$$('[data-only]').forEach(n => { n.hidden = n.dataset.only !== (PAI.hosted ? 'hosted' : 'local'); });
  };

  /* shader grounds from the effects bundle; fails soft to the CSS ground */
  PAI.mountFx = function (el, id, params, seed, palette) {
    try {
      if (!global.PAIFX || !el) return null;
      const e = global.PAIFX.effects[id];
      if (!e) return null;
      const p = global.PAIFX.fx.mount(el, e, { params: params || {}, seed: seed == null ? 7 : seed, palette });
      p.catch && p.catch(() => {});
      return p;
    } catch (err) { return null; }
  };

  /* ------------------------------------------------------------------ safe math expressions */
  /* Accepts things like  0.5*2 + 0.1,  1/(1+exp(-0.2)),  max(0, -0.3),  (−0.4)(2),  0,5*2  */

  const FN1 = {
    exp: Math.exp, ln: Math.log, log: Math.log, log10: Math.log10, log2: Math.log2, sqrt: Math.sqrt, tanh: Math.tanh, abs: Math.abs,
    sigmoid: x => 1 / (1 + Math.exp(-x)), sigma: x => 1 / (1 + Math.exp(-x)), 'σ': x => 1 / (1 + Math.exp(-x)),
    relu: x => Math.max(0, x), sign: Math.sign, sin: Math.sin, cos: Math.cos,
  };
  const FN2 = { max: Math.max, min: Math.min, pow: Math.pow };
  const CONST = { pi: Math.PI, 'π': Math.PI, e: Math.E };

  function tokenize(src) {
    const out = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if ((m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i)))) { out.push({ t: 'n', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if ((m = /^[a-zA-Zπσ][a-zA-Z0-9_π]*/.exec(src.slice(i)))) { out.push({ t: 'id', v: m[0].toLowerCase() === 'σ' ? 'σ' : m[0].toLowerCase() }); i += m[0].length; continue; }
      if (src.startsWith('**', i)) { out.push({ t: 'op', v: '^' }); i += 2; continue; }
      if ('+-*/^(),'.includes(c)) { out.push({ t: c === '(' || c === ')' || c === ',' ? c : 'op', v: c }); i++; continue; }
      throw new Error('Unexpected "' + c + '"');
    }
    return out;
  }
  PAI.expr = {
    evaluate(raw) {
      try {
        let s = String(raw).trim();
        if (!s) return { ok: false, error: 'empty' };
        s = s.replace(/[−–—]/g, '-').replace(/[×·⋅∙]/g, '*').replace(/÷/g, '/').replace(/ /g, ' ');
        if (!/\b(max|min|pow)\s*\(/i.test(s)) s = s.replace(/(\d),(\d)/g, '$1.$2');   // decimal comma
        s = s.replace(/(\d+\.?\d*|\.\d+)\s*%/g, '($1/100)');
        const toks = tokenize(s); let p = 0;
        const peek = () => toks[p], eat = () => toks[p++];
        function expr() { let v = term(); while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) { const o = eat().v; const r = term(); v = o === '+' ? v + r : v - r; } return v; }
        function startsAtom(t) { return t && (t.t === 'n' || t.t === 'id' || t.t === '('); }
        function term() {
          let v = unary();
          for (;;) {
            const t = peek();
            if (t && t.t === 'op' && (t.v === '*' || t.v === '/')) { eat(); const r = unary(); v = t.v === '*' ? v * r : v / r; }
            else if (startsAtom(t)) { v = v * unary(); }       // implicit multiplication: 2(3), (1)(2), 2pi
            else return v;
          }
        }
        function unary() { const t = peek(); if (t && t.t === 'op' && (t.v === '-' || t.v === '+')) { eat(); const v = unary(); return t.v === '-' ? -v : v; } return power(); }
        function power() { const b = atom(); const t = peek(); if (t && t.t === 'op' && t.v === '^') { eat(); return Math.pow(b, unary()); } return b; }
        function atom() {
          const t = eat();
          if (!t) throw new Error('Unfinished expression');
          if (t.t === 'n') return t.v;
          if (t.t === '(') { const v = expr(); if (!peek() || peek().t !== ')') throw new Error('Missing )'); eat(); return v; }
          if (t.t === 'id') {
            if (peek() && peek().t === '(') {
              eat(); const args = [expr()]; while (peek() && peek().t === ',') { eat(); args.push(expr()); }
              if (!peek() || peek().t !== ')') throw new Error('Missing )'); eat();
              if (FN1[t.v] && args.length === 1) return FN1[t.v](args[0]);
              if (FN2[t.v] && args.length === 2) return FN2[t.v](args[0], args[1]);
              throw new Error('Unknown function ' + t.v);
            }
            if (t.v in CONST) return CONST[t.v];
            if (FN1[t.v]) { const a = unary(); return FN1[t.v](a); }   // "exp 2"
            throw new Error('Unknown name ' + t.v);
          }
          throw new Error('Unexpected "' + t.v + '"');
        }
        const v = expr();
        if (p < toks.length) throw new Error('Unexpected "' + toks[p].v + '"');
        if (!isFinite(v)) return { ok: false, error: 'not finite' };
        return { ok: true, value: v };
      } catch (e) { return { ok: false, error: e.message || 'bad expression' }; }
    },
  };

  /* number formatting */
  PAI.fmt = {
    n(x, dp) { if (x == null || isNaN(x)) return '—'; const d = dp == null ? 3 : dp; const s = (+x).toFixed(d); return (s === '-0' || /^-0\.?0*$/.test(s)) ? s.replace('-', '') : s; },
    signed(x, dp) { const s = PAI.fmt.n(x, dp); return x > 0 ? '+' + s : s; },
    time(ms) { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); },
  };

  global.PAI = PAI;
})(window);
