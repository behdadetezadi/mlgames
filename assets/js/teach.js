/* PRACTICAL AI instructor page: paths, lesson cards, worksheets, and the reader for progress codes. */
(function () {
  'use strict';
  const { $, $$, el, esc, icon } = PAI, CAT = window.PAI_CATALOG, CODE = window.PAI_CODE, { LESSONS, PATHS } = window.PAI_LESSONS;
  const gameUrl = (g, q) => { const u = new URL(CAT.href(g.key), document.baseURI); if (q) u.search = new URLSearchParams(q); return u.href; };

  /* ------------------------------------------------------------ paths (a tab list: arrows move, Home and End jump) */

  const tabs = $('#pathTabs'), panel = $('#path');
  tabs.innerHTML = PATHS.map((p, i) => `<button type="button" role="tab" id="pt${i}" aria-controls="path">${esc(p.title)}</button>`).join('');
  function showPath(i, focus) {
    $$('button', tabs).forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; if (k === i && focus) b.focus(); });
    const p = PATHS[i]; panel.setAttribute('aria-labelledby', 'pt' + i);
    panel.innerHTML = `<p>${esc(p.note)}</p><ol>${p.weeks.map(([n, keys, what]) => `<li><span class="path__n num">${esc(n)}</span><span class="path__g">${keys.map(k => `<a href="${CAT.href(k)}">${esc(CAT.get(k).title)}</a>`).join('') || 'Talk'}</span><span class="path__w">${esc(what)}</span></li>`).join('')}</ol>`;
  }
  $$('button', tabs).forEach((b, i) => b.addEventListener('click', () => showPath(i)));
  tabs.addEventListener('keydown', e => {
    const n = PATHS.length, i = $$('button', tabs).findIndex(b => b === document.activeElement), to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (i >= 0 && to != null) { e.preventDefault(); showPath(to, true); }
  });
  showPath(0);

  /* ------------------------------------------------------------ lesson cards */

  $('#lessonList').innerHTML = CAT.GAMES.map(g => {
    const L = LESSONS[g.key];
    return `<details class="les" id="${g.key}" style="--ac: var(--${g.accent})"><summary><span class="les__n num">${g.n}</span><span class="les__t"><b>${esc(g.title)}</b><span>${esc(L.fits[0].toUpperCase() + L.fits.slice(1))}</span></span><span class="les__min num">${g.min} min</span>${icon('chevron-down')}</summary>
      <div class="les__body">
        <div class="les__col">
          <div><h4>Afterwards, students can</h4><ul>${L.goals.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div><h4>A plan for class</h4><ol>${L.plan.map(([m, x]) => `<li><span class="num">${m} min</span><span>${esc(x)}</span></li>`).join('')}</ol></div>
          <div><h4>They should know</h4><p class="les__slip">${esc(L.needs[0].toUpperCase() + L.needs.slice(1))}.</p></div>
        </div>
        <div class="les__col">
          <div><h4>Ask afterwards</h4>${L.ask.map(([q, a]) => `<details class="qa"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
          <div><h4>The usual mistake</h4><p class="les__slip">${esc(L.slip)}</p></div>
        </div>
        <div class="les__act">
          <a class="btn btn--sm" href="${CAT.href(g.key)}">${icon('play')}Play</a>
          <button class="btn btn--sm" type="button" data-print="${g.key}">${icon('file-text')}Print the worksheet</button>
          <button class="btn btn--sm" type="button" data-print="${g.key}" data-key="1">${icon('check')}With answers</button>
          ${g.levels ? `<label>Link to level <select data-lv="${g.key}" aria-label="Level of ${esc(g.title)}">${Array.from({ length: g.levels }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></label><button class="btn btn--sm" type="button" data-link="${g.key}">${icon('copy')}Copy link</button>` : ''}
        </div>
      </div></details>`;
  }).join('');
  $$('[data-link]').forEach(b => b.addEventListener('click', () => { const g = CAT.get(b.dataset.link); PAI.ui.copy(gameUrl(g, { level: $(`[data-lv="${g.key}"]`).value, unlock: 'all' }), 'Link copied. It opens that level for everyone.'); }));

  /* a worksheet: questions with lines to write on; the answers go on their own page */
  function sheetHtml(g, key) {
    const L = LESSONS[g.key], head = t => `<header class="print__head"><h1>${esc(g.title)}</h1><p>${t}<br>Practical AI, sheet ${g.n}: ${esc(g.concept)}</p></header>`;
    const foot = `<p class="print__foot">Play the game: ${esc(gameUrl(g))}</p>`;
    return `<section class="print__page">${head('Worksheet')}<div class="print__who"><span>Name</span><span>Date</span></div><ol>${L.sheet.map(([q, n]) => `<li>${esc(q)}${'<div class="print__line"></div>'.repeat(n)}</li>`).join('')}<li>What surprised you in the game?${'<div class="print__line"></div>'.repeat(3)}</li></ol>${foot}</section>` +
      (key ? `<section class="print__page">${head('Answers')}<ol>${L.sheet.map(([q, , a]) => `<li>${esc(q)}<div class="print__a">${esc(a)}</div></li>`).join('')}</ol></section>` : '');
  }
  $$('[data-print]').forEach(b => b.addEventListener('click', () => { $('#print').innerHTML = sheetHtml(CAT.get(b.dataset.print), !!b.dataset.key); window.print(); }));

  /* a link such as teach.html#knn opens that card */
  const openHash = () => { const n = LESSONS[location.hash.slice(1)] && document.getElementById(location.hash.slice(1)); if (n) { n.open = true; n.scrollIntoView(); } };
  addEventListener('hashchange', openHash); openHash();

  /* ------------------------------------------------------------ progress codes */

  let rows = [];
  /* the same name twice is one student who sent a second code: keep the best of both and the later date */
  function merge(list) {
    const by = new Map();
    list.filter(r => r.ok).forEach(r => {
      const id = r.name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase(), old = by.get(id);
      if (!old) { by.set(id, { name: r.name, date: r.date, games: JSON.parse(JSON.stringify(r.games)) }); return; }
      if (r.date > old.date) old.date = r.date;
      for (const k in r.games) {
        const a = old.games[k], b = r.games[k];
        if (!a) old.games[k] = b;
        else if (b.stars) a.stars = b.stars.map((s, i) => Math.max(s, a.stars[i] || 0));
        else { a.played = Math.max(a.played, b.played); a.best = a.best == null ? b.best : b.best == null ? a.best : Math.max(a.best, b.best); }
      }
    });
    return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  const solved = q => q.stars.filter(Boolean).length;
  const cell = (g, q) => (!q ? '' : g.levels ? `${solved(q)}/${g.levels}` : `${q.played}×${q.best == null ? '' : ' ' + q.best + '%'}`);
  const total = r => CAT.GAMES.reduce((s, g) => s + (g.levels && r.games[g.key] ? solved(r.games[g.key]) : 0), 0);

  function paint() {
    const text = $('#codeIn').value, all = CODE.decodeAll(text), bad = all.filter(r => !r.ok); rows = merge(all);
    const good = all.length - bad.length, at = all.map((r, i) => (r.ok ? 0 : i + 1)).filter(Boolean);
    $('#codeMsg').innerHTML = !text.trim() ? '' : !all.length ? '<span class="is-bad">There is no progress code in this text. A code starts with PAI1.</span>'
      : `${rows.length} ${rows.length === 1 ? 'student' : 'students'}${good > rows.length ? `, from ${good} codes` : ''}.` + (bad.length ? ` <span class="is-bad">${bad.length} ${bad.length === 1 ? 'code' : 'codes'} could not be read (number ${at.slice(0, 12).join(', ')}${at.length > 12 ? ' and more' : ''} in the list): ${bad.length === 1 ? 'it was' : 'they were'} cut short or changed.</span>` : '');
    $('#codeWrap').hidden = $('#codeAct').hidden = !rows.length;
    $('#codeTable').innerHTML = `<thead><tr><th scope="col">Student</th><th scope="col">Date</th>${CAT.GAMES.map(g => `<th scope="col" title="${esc(g.title)}"><abbr title="${esc(g.title)}" style="text-decoration:none">${g.n}</abbr><span class="sr-only"> ${esc(g.title)}</span></th>`).join('')}<th scope="col">Levels</th></tr></thead><tbody>` +
      rows.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${esc(r.date)}</td>${CAT.GAMES.map(g => { const q = r.games[g.key]; return `<td class="${!q ? 'is-none' : g.levels && solved(q) === g.levels ? 'is-all' : ''}">${cell(g, q) || '–'}</td>`; }).join('')}<td>${total(r)}</td></tr>`).join('') + '</tbody>';
  }
  $('#codeIn').addEventListener('input', paint);

  /* a name is text a student typed: quote it, and never let a spreadsheet read it as a formula */
  const csv = v => { const s = String(v == null ? '' : v); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`; };
  $('#codeCsv').addEventListener('click', () => {
    const head = ['Student', 'Date', ...CAT.GAMES.flatMap(g => (g.levels ? [`${g.title}: levels solved`, `${g.title}: stars`] : [`${g.title}: games played`, `${g.title}: best accuracy`])), 'Levels solved'];
    const body = rows.map(r => [r.name, r.date, ...CAT.GAMES.flatMap(g => { const q = r.games[g.key]; return !q ? ['', ''] : g.levels ? [solved(q), q.stars.reduce((a, b) => a + b, 0)] : [q.played, q.best]; }), total(r)]);
    const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...body].map(r => r.map(csv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = el('a', { href: url, download: 'practical-ai-progress.csv' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  PAI.init();
})();
