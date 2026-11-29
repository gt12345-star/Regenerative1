// node smoke_sheet.js <file.html or http url> [tag] : a short check that works on ANY review sheet, whatever is in it.
// It makes one of each kind of edit on whatever the sheet's first page holds, sends them, reloads, opens what was sent, and compares.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const target = process.argv[2], tag = process.argv[3] || 's'; const url = /^https?:/.test(target) ? target : 'file://' + path.resolve(target);
  const shots = path.resolve(__dirname, '../shots'); fs.mkdirSync(shots, { recursive: true });
  const b = await chromium.launch(); let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL', m); } else console.log('  ok  ', m); };
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  await p.goto(url); await p.waitForSelector('.sec'); await p.waitForTimeout(300);
  const D = await p.evaluate(() => JSON.parse(document.getElementById('sheet-data').textContent)); const g = D.groups[0], s = g.sections[0];
  const can = g.sections.flatMap(x => x.lines).filter(l => !l.fixed); const L = id => '#L-' + id.replace(/\./g, '\\.');
  console.log(D.sheet.title + ': ' + D.groups.length + ' pages, ' + D.groups.reduce((a, x) => a + x.sections.length, 0) + ' ' + (D.sheet.pieces || 'sections') + ', ' + D.groups.reduce((a, x) => a + x.sections.reduce((c, y) => c + y.lines.length, 0), 0) + ' lines');
  const words = can.length >= 3;          // a sheet of pictures only (logos, say) has no lines to rewrite: then only whole-piece edits are tried
  console.log(words ? '  ok   the first page has lines that can be rewritten' : '  (the lines on this sheet are fixed: only whole-piece edits are tried)');
  if (words) {
  await p.click(L(can[0].id) + ' .txt'); await p.fill(L(can[0].id) + ' textarea.ed', 'New wording for the test.'); await p.click('.ph h1'); ok(await p.$(L(can[0].id) + ' .txt.now'), can[0].id + ' rewritten');
  await p.click(L(can[1].id) + ' .lt button:has-text("Remove")'); ok(await p.$(L(can[1].id) + '.is-removed'), can[1].id + ' removed');
  await p.click(L(can[2].id) + ' .lt button:has-text("Note")'); await p.keyboard.type('A note.'); await p.click('.ph h1');
  await p.click(L(can[2].id) + ' .lt button:has-text("Add line")'); await p.keyboard.type('A new line.'); await p.click('.ph h1');
  }
  await p.click('#S-' + s.id + ' .chip >> nth=1'); ok(await p.$('#S-' + s.id + ' .chip[aria-pressed="true"]'), 'a verdict on ' + s.id);
  let want = words ? 4 : 1;
  if (s.img) {
    await p.click('#S-' + s.id + ' .pic'); await p.waitForSelector('.lb-stage img'); await p.waitForTimeout(500); const im = await p.$('.lb-stage img'); const box = await im.boundingBox();
    ok(await im.evaluate(e => e.naturalWidth > 0), 'the large picture loads'); await p.mouse.click(box.x + box.width * 0.5, box.y + Math.min(box.height * 0.3, 300)); await p.keyboard.type('Pin note.');
    await p.screenshot({ path: shots + '/' + tag + '-pin.png' }); await p.click('.lb-side button:has-text("Done")'); ok(await p.$('#S-' + s.id + ' .pinc'), 'a pin on the picture');
    ok(await p.evaluate(() => [...document.querySelectorAll('.pic img')].slice(0, 1).every(i => i.complete && i.naturalWidth > 0)), 'the small picture loads');          // the ones further down load when they are scrolled to
  }
  ok(await p.evaluate(() => document.getElementById('n-all').textContent) === String(want), 'the count says ' + want);
  await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: shots + '/' + tag + '-top.png' });
  const data = await p.evaluate(() => window.reviewSheet.data()), text = await p.evaluate(() => window.reviewSheet.text());
  ok(data.items.length === want && text.includes('[' + s.id + ']') && (!words || (text.includes('[' + can[0].id + ']') && text.includes('NOW:  New wording for the test.'))), 'what will be sent names every change');
  await p.click('#b-send'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.dlg button:has-text("Download as a file")')]); const saved = path.join(shots, tag + '-' + dl.suggestedFilename()); await dl.saveAs(saved);
  ok(fs.readFileSync(saved, 'utf8').includes('"format":"review-edits/1"'), 'downloads as ' + dl.suggestedFilename());
  await p.click('.dlg button:has-text("Copy my edits")'); await p.waitForTimeout(300); console.log('  copy says: ' + (await p.$eval('.dlg .status', e => e.textContent)).slice(0, 70)); await p.keyboard.press('Escape');
  await p.reload(); await p.waitForSelector('.sec'); ok(await p.evaluate(() => document.getElementById('n-all').textContent) === String(want), 'the edits are still there after a reload');
  await ctx.close();
  const c2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const r = await c2.newPage(); r.on('pageerror', e => errs.push('second browser: ' + String(e).slice(0, 160)));          // somebody else's browser: nothing is there
  await r.goto(url); await r.waitForSelector('.sec'); ok(await r.evaluate(() => document.getElementById('n-all').textContent) === '', 'another browser starts empty');
  await r.evaluate(t => window.reviewSheet.open(t), fs.readFileSync(saved, 'utf8')); await r.waitForTimeout(300);
  const back = await r.evaluate(() => window.reviewSheet.data()); ok(JSON.stringify(back.items) === JSON.stringify(data.items), 'what was sent opens there exactly as it was');
  await c2.close();
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const q = await m.newPage(); q.on('pageerror', e => errs.push('phone: ' + String(e).slice(0, 160)));
  await q.goto(url); await q.waitForSelector('.sec'); await q.waitForTimeout(300); ok(await q.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'no sideways scroll on a phone'); await q.screenshot({ path: shots + '/' + tag + '-phone.png' });
  await m.close(); await b.close(); console.log(fails || errs.length ? 'FAILED: ' + fails + ' | errors ' + JSON.stringify(errs.slice(0, 3)) : 'ALL PASSED, 0 page errors'); process.exit(fails || errs.length ? 1 : 0);
})();
