// node wait_live.js <url> <text that must be in the page> : waits (up to 5 minutes) until the published page shows the new version
const { chromium } = require('playwright');
(async () => { const [url, must] = process.argv.slice(2); const b = await chromium.launch(); const p = await b.newPage();
  for (let i = 0; i < 30; i++) { try { const r = await p.goto(url + (url.includes('?') ? '&' : '?') + 'w=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 20000 }); const t = await p.content(); if (r && r.status() === 200 && t.includes(must)) { console.log('live after', i * 10, 's'); await b.close(); return; } } catch (e) {} await p.waitForTimeout(10000); }
  console.log('NOT LIVE after 5 minutes'); await b.close(); process.exit(1); })();
