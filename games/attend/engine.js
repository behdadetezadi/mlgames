/* Pay Attention: the maths. Dot products, softmax, the causal mask, position on a clock face, and two heads in a row.
   Pure functions, no page and no randomness, so everything here also runs in Node. */
(function (root) {
  'use strict';

  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

  /* shares that add up to 1. A score of -Infinity gets a share of exactly 0; if every score is -Infinity, so does everything */
  function softmax(scores, div) {
    const s = scores.map(v => v / (div || 1)), top = Math.max(...s);
    if (top === -Infinity) return s.map(() => 0);
    const e = s.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0);
    return e.map(v => v / sum);
  }

  /* one query against a list of keys */
  function attend(q, keys, div) { const scores = keys.map(k => dot(q, k)); return { scores, shares: softmax(scores, div) }; }

  /* ---------------------------------------------------------------- position as a clock face
     Word number i sits at hour i * step (radians). The looking word points a hand at its own hour plus delta.
     A word scores its meaning plus strength * cos(hand - its hour), which is the dot product of two unit clock hands. */
  function clockScores(content, from, step, strength, delta) {
    const hand = from * step + delta;
    return content.map((m, i) => m + strength * Math.cos(hand - i * step));
  }

  /* ---------------------------------------------------------------- the causal mask
     blocked[i][j] true: word i may not look at word j. mode 'before' sets the score to -Infinity before softmax,
     'after' only erases the share afterwards, which leaves rows that no longer add up to 1. */
  const causalMask = n => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j > i));
  const emptyMask = n => Array.from({ length: n }, () => Array(n).fill(false));
  function maskedShares(scores, blocked, mode) {
    return scores.map((row, i) => (mode === 'before'
      ? softmax(row.map((s, j) => (blocked[i][j] ? -Infinity : s)))
      : softmax(row).map((p, j) => (blocked[i][j] ? 0 : p))));
  }
  /* leaks: open cells that show a later word. lost: blocked cells a word was allowed to see. */
  function maskReport(blocked) {
    let leaks = 0, lost = 0; const rows = [];
    blocked.forEach((r, i) => { let a = 0, b = 0; r.forEach((x, j) => { if (j > i && !x) a++; if (j <= i && x) b++; }); leaks += a; lost += b; rows.push({ leaks: a, lost: b }); });
    return { leaks, lost, rows };
  }

  /* ---------------------------------------------------------------- two heads in a row
     words[0] is a start marker. Every word may look only at itself and at earlier words.
     Head 1 (cfg.look): 'self' | 'first' | 'same' | 'prev'. It writes the word it found on a note at each place.
     Head 2: every place holds up a label (cfg.key: its own 'word' or its 'note'), the last word asks for its own 'word' or 'note'
     (cfg.query), and what comes back is the found places' 'word' or 'note' (cfg.value). */
  const MATCH = 7;
  function headOne(words, look) {
    const pay = words.map((w, i) => {
      const sc = [];
      for (let j = 0; j <= i; j++) sc.push((look === 'self' ? j === i : look === 'first' ? j === 1 || (i === 0 && j === 0) : look === 'same' ? j < i && words[j] === w : j === i - 1) ? MATCH : 0);
      const p = softmax(sc); while (p.length < words.length) p.push(0); return p;
    });
    const notes = pay.map(p => { const top = Math.max(...p), k = p.indexOf(top); return top > 0.5 ? words[k] : null; });     // null: smeared over many words
    return { pay, notes };
  }
  function twoHeads(words, cfg) {
    const one = headOne(words, cfg.look), n = words.length, last = n - 1;
    const read = (kind, i) => (kind === 'word' ? words[i] : one.notes[i]);
    const ask = read(cfg.query, last), scores = words.map((_, j) => (ask != null && read(cfg.key, j) === ask ? MATCH : 0)), shares = softmax(scores);
    const votes = new Map();
    shares.forEach((p, j) => { const v = read(cfg.value, j); if (v != null) votes.set(v, (votes.get(v) || 0) + p); });
    const ranked = [...votes.entries()].map(([word, p]) => ({ word, p })).sort((a, b) => b.p - a.p);
    return { one, ask, scores, shares, ranked, p: w => votes.get(w) || 0 };
  }

  /* ---------------------------------------------------------------- one-line summaries of a real head's pattern (rows of percentages) */
  function describe(rows, words) {
    const share = f => { let s = 0, n = 0; rows.forEach((r, i) => { if (i === 0) return; n++; r.forEach((p, j) => { if (f(i, j)) s += p; }); }); return s / n / 100; };
    const lower = words.map(w => w.toLowerCase()), again = i => lower.slice(0, i).lastIndexOf(lower[i]);
    const reps = rows.map((_, i) => i).filter(i => again(i) >= 0), over = f => (reps.length ? reps.reduce((s, i) => s + f(i), 0) / reps.length / 100 : null);
    return { prev: share((i, j) => j === i - 1), self: share((i, j) => j === i), first: share((i, j) => j === 0),
      after: over(i => rows[i][again(i) + 1] || 0), copy: over(i => rows[i][again(i)] || 0), reps };
  }

  const API = { dot, softmax, attend, clockScores, causalMask, emptyMask, maskedShares, maskReport, headOne, twoHeads, describe, MATCH };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.AT = API;
})(typeof window !== 'undefined' ? window : globalThis);
