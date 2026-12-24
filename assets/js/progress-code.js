/* Progress codes: a student's solved levels in one line of text, made and read entirely in the browser.
     encode({ name, date, progress }) -> "PAI1.xxxxx.yyyy"        decode(text) -> { ok, name, date, games: { key: { stars: [..], played, best } } }
   The last part is a checksum. It catches a code that was cut short or mistyped. It is not a signature: a determined student can
   write a code by hand, so use it for participation, not for a grade that matters. */
(function (root) {
  'use strict';
  const CAT = root.PAI_CATALOG || (typeof require === 'function' ? require('./catalog.js') : null);

  const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  function sum(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ (h >>> 15)) >>> 0).toString(36).padStart(7, '0').slice(-5); }
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /* body: name \n date \n one field per game that was played, "05:3320000" (stars per level, 0 = not solved) or "02:p4,b88" */
  function encode(o) {
    const fields = [];
    CAT.GAMES.forEach(g => {
      const p = (o.progress || {})[g.key]; if (!p) return;
      if (!g.levels) { if (p.played) fields.push(`${g.n}:p${p.played},b${p.bestAccuracy == null ? '' : Math.round(p.bestAccuracy)}`); return; }
      const ids = levelIds(g), st = ids.map(id => { const l = (p.levels || {})[id]; return l ? Math.max(1, Math.min(3, Math.round(l.stars) || 1)) : 0; });
      if (st.some(Boolean)) fields.push(`${g.n}:${st.join('')}`);
    });
    const name = String(o.name || '').replace(/[\n\r]+/g, ' ').trim().slice(0, 40);
    const body = b64(new TextEncoder().encode([name, day(o.date || new Date()), ...fields].join('\n')));
    return `PAI1.${body}.${sum(body)}`;
  }
  /* level ids run 1..n (the tutorial of Trace the Net is level 0 and is not recorded) */
  const levelIds = g => Array.from({ length: g.levels }, (_, i) => i + 1);

  function decode(text) {
    const m = /PAI1\.([A-Za-z0-9_-]+)\.([a-z0-9]{5})/.exec(String(text).replace(/[\s>\u200b-\u200d\u2060\ufeff\u00ad]+/g, ''));      // also the marks a quoted email or a chat app adds
    if (!m) return { ok: false, error: 'No progress code found' };
    if (sum(m[1]) !== m[2]) return { ok: false, error: 'The code is incomplete or was changed' };
    try {
      const [name, date, ...fields] = new TextDecoder('utf-8', { fatal: true }).decode(unb64(m[1])).split('\n'), games = {};
      if (!name.trim() || !/^\d{4}-\d\d-\d\d$/.test(date || '')) return { ok: false, error: 'The code has no name or no date' };
      for (const f of fields) {
        const [n, v] = f.split(':'), g = CAT.GAMES.find(x => x.n === n); if (!g || !v) continue;
        if (!g.levels) { const q = /^p(\d{1,6}),b(100|\d{0,2})$/.exec(v); if (q) games[g.key] = { played: +q[1], best: q[2] === '' ? null : +q[2] }; }
        else if (/^[0-3]+$/.test(v)) games[g.key] = { stars: levelIds(g).map(i => +v[i - 1] || 0) };
      }
      return { ok: true, name, date, games };
    } catch (e) { return { ok: false, error: 'The code cannot be read' }; }
  }
  /* every code in a pasted block, one per line (a line may hold other text around it, or a code broken over lines by an email) */
  function decodeAll(text) {
    return String(text).split(/(?=PAI1\.)/).filter(s => s.includes('PAI1.')).map(decode);
  }
  const API = { encode, decode, decodeAll, levelIds };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PAI_CODE = API;
})(typeof window !== 'undefined' ? window : globalThis);
