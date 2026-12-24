/* PRACTICAL AI shell: the parts every level-based game repeats, in one place. Needs core.js and cases.js first.
   Used by games 05 to 10 (the first four games carry their own copies).

   const shell = PAI.shell({ key, title, levels, brief: { pages, doneLabel }, onLoad(lv, idx), keys: { h: fn }, onResult() });
   shell.start();

   The page supplies the standard ids: #btnLevels #levelLabel #lvName #lvConcept #goalText #todo #banner. All but the first
   two are optional. See docs/GAME_CONTRACT.md. */
(function (global) {
  'use strict';
  const PAI = global.PAI, { $, $$, el, esc, sleep } = PAI, ui = PAI.ui;

  PAI.shell = function (o) {
    const LV = o.levels, api = { idx: 0, lv: null, done: false };
    let gen = 0;                                   // bumped on every load, so a late timer never opens a dialog over the wrong level

    /* ---------------------------------------------------------------- progress */

    const prog = api.prog = {
      get: () => PAI.progress.get(o.key),
      level(id) { return (prog.get().levels || {})[id]; },
      set(id, d) { PAI.progress.merge(o.key, { levels: Object.assign({}, prog.get().levels, { [id]: d }) }); },
      unlocked() { if (PAI.unlockAll()) return LV.length; let n = 1; while (n < LV.length && prog.level(LV[n - 1].id)) n++; return n; },
    };
    const wasBriefed = id => !!(prog.get().briefed || {})[id];
    const markBriefed = id => PAI.progress.merge(o.key, { briefed: Object.assign({}, prog.get().briefed, { [id]: true }) });

    /* ---------------------------------------------------------------- small pieces of the page */

    api.banner = function (label, sub, color) {
      const host = $('#banner'); if (!host) return;
      host.innerHTML = ''; if (PAI.reduced) return;
      const w = el('div', null, [el('span', { text: label }), el('small', { text: sub || '' })]);
      w.firstChild.style.setProperty('--bn', `var(--${color || 'chalk'})`); host.append(w);
      setTimeout(() => { if (host.firstChild === w) host.innerHTML = ''; }, 2000);
    };

    /* the "what to do" list. steps: [[html, done:boolean], ...]; the first one not done is the current one */
    api.todo = function (steps) {
      const host = $('#todo'); if (!host) return;
      const cur = steps.findIndex(s => !s[1]);
      host.innerHTML = steps.map(([t, ok], i) => `<li class="${ok ? 'is-done' : i === cur ? 'is-now' : ''}"><i aria-hidden="true">${ok ? '✓' : i + 1}</i><span>${t}${ok ? '<span class="sr-only"> (done)</span>' : ''}</span></li>`).join('');
    };

    /* fill a .stat block. s: { label, sub, value, frac (0..1), goal (0..1), state: 'ok' | 'bad' | '' } */
    api.stat = function (node, s) {
      const n = typeof node === 'string' ? $(node) : node; if (!n) return;
      const pc = v => (PAI.clamp(v, 0, 1) * 100).toFixed(1) + '%';
      n.innerHTML = `<span class="label">${s.label}</span>${s.sub ? `<small class="stat__sub">${s.sub}</small>` : ''}<b class="num${s.state ? ' is-' + s.state : ''}">${s.value}</b>` +
        (s.frac == null ? '' : `<div class="bar" aria-hidden="true"><i class="${s.state ? 'is-' + s.state : ''}" style="width:${pc(s.frac)}"></i>${s.goal == null ? '' : `<u style="left:${pc(s.goal)}"></u>`}</div>`);
    };

    /* ---------------------------------------------------------------- levels */

    api.load = function (idx, quiet) {
      const lv = LV[idx]; gen++; api.idx = idx; api.lv = lv; api.done = false;
      $('#levelLabel').textContent = `Level ${lv.id}`;
      if ($('#lvName')) $('#lvName').textContent = lv.name;
      if ($('#lvConcept')) $('#lvConcept').textContent = `Case ${lv.id} · ${lv.case.title}`;
      if ($('#goalText') && lv.goalHtml) $('#goalText').innerHTML = lv.goalHtml;
      document.title = `${lv.id}. ${lv.name} · ${o.title} · Practical AI`;
      const scroller = $('.side__scroll'); if (scroller) scroller.scrollTop = 0;
      o.onLoad(lv, idx);
      api.banner(`Level ${lv.id}`, lv.name, 'chalk');
      try { history.replaceState(null, '', `?level=${lv.id}${PAI.params.get('unlock') ? '&unlock=' + encodeURIComponent(PAI.params.get('unlock')) : ''}`); } catch (e) { /* file:// */ }
      if (!quiet && !wasBriefed(lv.id)) { const g = gen; markBriefed(lv.id); setTimeout(() => { if (g === gen) api.story(lv); }, 250); }
    };

    api.story = lv => ui.modal({
      title: `${lv.id}. ${lv.name}`,
      html: `${ui.caseStory(lv.case, lv.id)}<p class="chip chip--live" style="justify-self:start">${lv.concept}</p><ul class="lesson">${lv.lesson.map(l => `<li>${l}</li>`).join('')}</ul>`,
      actions: [{ label: 'Start', kind: 'go', icon: 'play' }],
    });

    api.openLevels = function () {
      const open = prog.unlocked();
      const rows = LV.map((lv, i) => { const p = prog.level(lv.id), locked = i >= open; return `<button class="lv${i === api.idx ? ' is-current' : ''}" data-i="${i}" ${locked ? 'disabled' : ''} type="button"><span class="lv__n">${lv.id}</span><span class="lv__t"><b>${lv.name}</b><span>${lv.concept}</span></span>${locked ? PAI.icon('lock') : p ? ui.starsHtml(p.stars) : ''}</button>`; }).join('');
      const m = ui.modal({ title: 'Choose a level', html: `<div class="lv-grid">${rows}</div><p class="label">Each level unlocks when you solve the one before.</p>` });
      $$('.lv', m.el).forEach(b => b.addEventListener('click', () => { m.close(); api.load(+b.dataset.i); }));
    };

    api.openBriefing = then => PAI.briefing({ label: `Briefing · ${o.title}`, pages: o.brief.pages, doneLabel: o.brief.doneLabel || 'Start', onDone: r => { if (then) then(r); } });

    /* ---------------------------------------------------------------- the end of a level
       r: { success, stars (1..3), nums: [{ label, value, cls }], chart (html), learn (html), extra (html), lost (html: what the goal was),
            title, record (extra fields to save), burstAt (element) } */
    api.finish = function (r) {
      if (api.done) return; api.done = true;
      const lv = api.lv, g = gen, next = api.idx + 1 < LV.length, stars = r.success ? PAI.clamp(r.stars || 1, 1, 3) : 0;
      if (r.success) {
        const prev = prog.level(lv.id); prog.set(lv.id, Object.assign({}, prev, r.record, { stars: Math.max(stars, prev ? prev.stars : 0) }));
        PAI.sfx.win(); api.banner('Solved', r.sub || '', 'ok');
        const b = r.burstAt && r.burstAt.getBoundingClientRect(); if (b) ui.burst(b.left + b.width / 2, b.top + b.height / 2, { count: 50, speed: 9 });
      } else PAI.sfx.lose();
      sleep(PAI.reduced ? 50 : r.success ? 1300 : 300).then(async () => {
        while (g === gen && api.busy()) await sleep(200);      // the level list or the briefing is open: wait until it closes
        if (g !== gen) return;
        if (o.onResult) o.onResult();
        ui.modal({
          title: r.title || (r.success ? (stars === 3 ? 'Three stars.' : 'Solved.') : 'Not this time.'),
          html: `<div class="result">${r.success ? `<div>${ui.starsHtml(stars)}</div>` : `<p>${r.lost || ''}</p>`}` +
            (r.nums && r.nums.length ? `<div class="result__nums">${r.nums.map(n => `<div><span class="label">${n.label}</span><b class="${n.cls || ''}">${n.value}</b></div>`).join('')}</div>` : '') +
            (r.chart ? `<div>${r.chart}</div>` : '') + (r.extra || '') + (r.learn ? `<p class="learn">${r.learn}</p>` : '') +
            (r.success ? ui.realLine(lv.case.real) : '') + '</div>',
          actions: [
            { label: 'Try again', onClick: () => api.load(api.idx, true) },
            r.success && next ? { label: 'Next level', kind: 'go', icon: 'chevron-right', onClick: () => api.load(api.idx + 1) }
              : r.success ? { label: 'What you just did', kind: 'go', icon: 'chevron-right', onClick: () => setTimeout(() => ui.finale(o.key), 60) }
                : { label: 'All levels', kind: 'go', onClick: () => api.openLevels() },
          ],
        });
      });
    };

    /* ---------------------------------------------------------------- wiring */

    api.busy = () => !!document.querySelector('.modal, .brief');

    api.start = function () {
      $('#btnLevels').addEventListener('click', api.openLevels);
      PAI.init({ help: () => api.openBriefing() });
      document.addEventListener('keydown', e => {
        if (api.busy() || e.ctrlKey || e.metaKey || e.altKey || PAI.keyOwnedByControl(e)) return;
        const fn = (o.keys || {})[e.key.length === 1 ? e.key.toLowerCase() : e.key];
        if (fn) { e.preventDefault(); fn(e); }
      });
      const q = +PAI.params.get('level'), un = prog.unlocked(), firstOpen = LV.findIndex(l => !prog.level(l.id));
      api.load(q >= 1 && q <= LV.length && q <= un ? q - 1 : (firstOpen < 0 ? LV.length - 1 : Math.min(firstOpen, un - 1)), true);
      const intro = () => { if (!wasBriefed(api.lv.id)) { markBriefed(api.lv.id); api.story(api.lv); } };
      if (!prog.get().seenBrief) { PAI.progress.merge(o.key, { seenBrief: true }); setTimeout(() => api.openBriefing(intro), 300); }
      else setTimeout(intro, 400);
    };
    return api;
  };

  /* ---------------------------------------------------------------- a small line chart, as an SVG string
     o: { series: [{ name, color, pts: [[x, y], ...], dash, width, dots }], x: [lo, hi], y: [lo, hi], xTicks, yTicks, fx, fy, xLabel, yLabel,
          vline: { x, color }, hline: { y, color }, label (aria), w, h, legend }
     Points outside the y range are clamped, and non-finite points break the line. */
  ui.chart = function (o) {
    const W = o.w || 420, H = o.h || 180, pl = o.pl || 42, pr = 12, pt = 12, pb = o.xLabel ? 38 : 26, S = o.series.filter(s => s.pts.length);
    const all = S.flatMap(s => s.pts).filter(p => isFinite(p[0]) && isFinite(p[1]));
    const ext = (k, r) => r || (all.length ? [Math.min(...all.map(p => p[k])), Math.max(...all.map(p => p[k]))] : [0, 1]);
    let [x0, x1] = ext(0, o.x), [y0, y1] = ext(1, o.y); if (x1 === x0) x1 = x0 + 1; if (y1 === y0) y1 = y0 + 1;
    const X = v => pl + (v - x0) / (x1 - x0) * (W - pl - pr), Y = v => pt + (1 - (PAI.clamp(v, Math.min(y0, y1), Math.max(y0, y1)) - y0) / (y1 - y0)) * (H - pt - pb);
    const fx = o.fx || (v => String(+(+v).toFixed(2))), fy = o.fy || (v => String(+(+v).toFixed(2)));
    const yT = o.yTicks || [y0, (y0 + y1) / 2, y1], xT = o.xTicks || [x0, (x0 + x1) / 2, x1];
    let g = yT.map(v => `<line x1="${pl}" y1="${Y(v).toFixed(1)}" x2="${W - pr}" y2="${Y(v).toFixed(1)}" stroke="rgba(170,195,225,.15)"/><text x="${pl - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end">${esc(fy(v))}</text>`).join('') +
      xT.map(v => `<text x="${X(v).toFixed(1)}" y="${H - pb + 16}" text-anchor="middle">${esc(fx(v))}</text>`).join('');
    if (o.xLabel) g += `<text x="${(pl + W - pr) / 2}" y="${H - 5}" text-anchor="middle">${esc(o.xLabel)}</text>`;
    if (o.vline) g += `<line x1="${X(o.vline.x)}" y1="${pt}" x2="${X(o.vline.x)}" y2="${H - pb}" stroke="${o.vline.color || '#6cc24a'}" stroke-dasharray="3 4"/>`;
    if (o.hline) g += `<line x1="${pl}" y1="${Y(o.hline.y)}" x2="${W - pr}" y2="${Y(o.hline.y)}" stroke="${o.hline.color || '#ffb81c'}" stroke-dasharray="3 4"/>`;
    S.forEach(s => {
      let d = '', pen = false; s.pts.forEach(p => { if (!isFinite(p[0]) || !isFinite(p[1])) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)} `; pen = true; });
      g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.4}" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`;
      if (s.dots) s.pts.forEach(p => { if (isFinite(p[1])) g += `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.2" fill="${s.color}"/>`; });
    });
    const legend = o.legend === false || S.length < 2 ? '' : `<p class="chart__legend">${S.map(s => `<span><i style="--c:${s.color}"${s.dash ? ' class="is-dash"' : ''}></i>${esc(s.name)}</span>`).join('')}</p>`;
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Line chart')}">${g}</svg>${legend}`;
  };
})(window);
