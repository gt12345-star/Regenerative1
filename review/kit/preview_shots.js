// pictures of the sheet in use, for showing someone what it is (2x, so they stay sharp)
const { chromium } = require('playwright'); const fs = require('fs');
const WEB = process.argv[2], ADS = process.argv[3], OUT = process.argv[4];
const sheetRef = { id: 'x', title: 'Website Copy' };
const edits = JSON.stringify({ format: 'review-edits/1', sheet: sheetRef, from: '', overall: '', count: 6, items: [
  { id: 'HOME-1', kind: 'section', pins: [{ n: 1, x: 73, y: 44, note: 'Make the photo bigger.' }, { n: 2, x: 21, y: 78, note: 'Move this button up.' }] },
  { id: 'HOME-3', kind: 'section', flags: ['stronger'] },
  { id: 'HOME-3.2', kind: 'line', now: 'You run the business. We handle the medicine.' },
  { id: 'HOME-4.2', kind: 'line', note: 'Say this bigger.' },
  { id: 'HOME-4.4', kind: 'line', remove: true },
  { id: 'HOME-4.3', kind: 'line', add_after: ['We set it up with you.'] }] });
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }); const p = await c.newPage();
  await p.goto(WEB); await p.waitForSelector('.sec'); await p.evaluate(() => document.fonts.ready); await p.click('.how button:has-text("Got it")');
  await p.evaluate(t => window.reviewSheet.open(t), edits); await p.waitForTimeout(3200); await p.click('#rb-HOME'); await p.waitForTimeout(200);
  await p.evaluate(() => { const y = document.getElementById('S-HOME-3').getBoundingClientRect().top + scrollY - 78; scrollTo(0, y); }); await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/1-every-line-has-a-reference.png' });
  await p.click('#S-HOME-1 .pic', { force: true }); await p.waitForSelector('.lb-stage img'); await p.waitForTimeout(900); await p.screenshot({ path: OUT + '/2-pin-a-note-on-any-picture.png' }); await p.keyboard.press('Escape');
  await p.click('#b-send'); await p.fill('#sd-name', 'George'); await p.click('.dlg summary'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/3-send-my-edits.png' }); await p.keyboard.press('Escape');
  const a = await c.newPage(); await a.goto(ADS); await a.waitForSelector('.sec'); await a.evaluate(() => document.fonts.ready); await a.click('.how button:has-text("Got it")'); await a.waitForTimeout(900); await a.screenshot({ path: OUT + '/4-the-ad-pictures-sheet.png' });
  await c.close();
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const q = await m.newPage();
  await q.goto(WEB); await q.waitForSelector('.sec'); await q.evaluate(() => document.fonts.ready); await q.tap('.how button'); await q.evaluate(t => window.reviewSheet.open(t), edits); await q.waitForTimeout(3200); await q.selectOption('#pagesel', 'HOME');
  await q.evaluate(() => { const y = document.getElementById('S-HOME-3').getBoundingClientRect().top + scrollY - 156; scrollTo(0, y); }); await q.waitForTimeout(600); await q.screenshot({ path: OUT + '/_phone-a.png' });
  await q.evaluate(() => { const y = document.getElementById('L-HOME-3.2').getBoundingClientRect().top + scrollY - 160; scrollTo(0, y); }); await q.waitForTimeout(500); await q.screenshot({ path: OUT + '/_phone-b.png' });
  await m.close(); await b.close(); console.log('pictures in', OUT);
})();
