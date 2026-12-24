/* Browser-test helpers: a static server on a free port, one Chromium, and pages that fail the test on any script error.
     const B = await launch();  const p = await B.open('games/descent/index.html?level=1');  await B.audit(p);  await B.close(); */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { ROOT } = require('./load.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };

const SIZES = [[1920, 1080], [1366, 768], [1024, 768], [768, 1024], [375, 812], [812, 375]];

function serve() {
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = path.normalize(path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, buf) => { if (err) { res.writeHead(404).end('not found'); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(buf); });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

async function launch() {
  const srv = await serve(), browser = await chromium.launch(), base = `http://127.0.0.1:${srv.address().port}/`, contexts = [];
  return {
    base, SIZES,
    /* opts: { size: [w, h], storage: { 'pai.progress': {...} }, fresh: true keeps the first-visit briefings, motion: true keeps animations }.
       By default the briefings are marked as read and motion is reduced, so a test lands straight on the level. */
    async open(url, opts = {}) {
      const [width, height] = opts.size || [1366, 768];
      const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: opts.motion ? 'no-preference' : 'reduce', hasTouch: !!opts.touch, isMobile: !!opts.touch });
      contexts.push(ctx);
      const seen = { seenBrief: true, briefed: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, true])) };
      const keys = ['backprop', 'confusion', 'knn', 'branch', 'descent', 'flock', 'window', 'attend', 'reward', 'line'];
      const progress = opts.fresh ? {} : Object.fromEntries(keys.map(k => [k, seen]));
      if (!opts.fresh) { progress.backprop = Object.assign({}, seen, { flags: { seenBrief: true } }); progress.confusion = { seenRules: true }; }
      const store = Object.assign({ 'pai.progress': progress, 'pai.mute': true }, opts.storage);
      await ctx.addInitScript(s => { if (sessionStorage.getItem('t')) return; sessionStorage.setItem('t', '1'); for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }, store);
      const page = await ctx.newPage(); page.problems = [];
      page.on('pageerror', e => page.problems.push('pageerror: ' + e.message));
      page.on('console', m => { if (m.type() === 'error') page.problems.push('console: ' + m.text()); });
      page.on('response', r => { if (r.status() >= 400) page.problems.push(`${r.status()} ${r.url()}`); });
      await page.goto(base + url); await page.waitForLoadState('networkidle');
      return page;
    },
    /* layout audit of what is on screen now; returns the list of issues (empty is good) */
    async audit(page) {
      if (!(await page.evaluate(() => !!window.__audit))) await page.addScriptTag({ path: path.join(ROOT, 'tools/layout_audit.js') });
      return page.evaluate(() => window.__audit().issues);
    },
    async auditSizes(page, sizes = SIZES) {
      const out = [];
      for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); await page.waitForTimeout(120); for (const i of await this.audit(page)) out.push(`${width}x${height}: ${i}`); }
      return out;
    },
    async close() { for (const c of contexts) await c.close().catch(() => {}); await browser.close(); srv.closeAllConnections(); srv.close(); },
  };
}
module.exports = { launch, SIZES };
