/* The layout audit at every window size, made steady enough for a test.
     await sweep(B, page)  returns ["375x812: issue", ...]; an empty list is good. */
const { SIZES } = require('./browser.js');

async function auditNow(B, page) {
  /* False positive: Chromium keeps the contents of a closed <details> laid out (content-visibility), so the audit would measure
     text nobody can see. They are marked hidden for the moment of the audit, which changes nothing on screen. */
  await page.evaluate(() => document.querySelectorAll('details:not([open]) > :not(summary)').forEach(n => { if (!n.hidden) { n.hidden = true; n.dataset.auditHid = ''; } }));
  const issues = await B.audit(page);
  await page.evaluate(() => document.querySelectorAll('[data-audit-hid]').forEach(n => { n.hidden = false; delete n.dataset.auditHid; }));
  return issues;
}
async function sweep(B, page, sizes = SIZES) {
  const out = [];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    let issues = await auditNow(B, page);
    for (let i = 0; issues.length && i < 3; i++) { await page.waitForTimeout(250); issues = await auditNow(B, page); }   // a page caught halfway through its resize settles; a real fault stays
    issues.forEach(i => out.push(`${width}x${height}: ${i}`));
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  return out;
}
module.exports = { sweep };
