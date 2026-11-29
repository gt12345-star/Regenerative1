// node look2.js <url or file> <w> <h> <out.png> [full]
const { chromium } = require('playwright'); const path = require('path');
(async () => { const [t, w, h, out, full] = process.argv.slice(2); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(/^https?:/.test(t) ? t : 'file://' + path.resolve(t)); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400); await p.screenshot({ path: out, fullPage: !!full });
  console.log(out, 'errors', errs.length, 'sideways', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); await b.close(); })();
