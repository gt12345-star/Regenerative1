// node extract_cards.js <config.json>
// A review sheet for finished pieces that each have a picture: ads, slides, magazine pages, posters, video frames.
// config: { sheet:{id,title,project,what,made}, out, groups:[{code,name,note,items:[{name, image, html?, lines?, root?, roles?}]}] }
//   image  the finished picture of the piece (jpg or png)
//   html   the piece's own markup, if there is one: its copy is read from it, the same way a web page is read (or file: the path of its own page)
//   force  true reads words that are hidden at that moment too (a slide that is not showing, an animation that has not started)
//   lines  or the copy given directly: [{role, text}]
// Output: <out>/sheet.json and <out>/raw/<ID>.jpg, ready for build_sheet.py
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const rx = require('./rx');
(async () => {
  const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const raw = path.join(cfg.out, 'raw'); fs.mkdirSync(raw, { recursive: true });
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1200, height: 1500 } })).newPage(); const groups = []; let n = 0;
  for (const g of cfg.groups) {
    const group = { code: g.code, name: g.name, note: g.note, url: g.url, sections: [] };
    for (const [i, it] of g.items.entries()) {
      const id = g.code + '-' + (i + 1); let lines = it.lines || [];
      if (it.html || it.file) {
        if (it.file) await p.goto('file://' + it.file); else await p.setContent(it.html); await p.waitForTimeout(it.wait || 150); await p.addScriptTag({ content: 'window.__rx = ' + rx.toString() });
        lines = (await p.evaluate(o => window.__rx(document.querySelector(o.root) || document.body, { roles: o.roles, force: o.force }), { root: it.root || g.root || 'body', roles: it.roles || g.roles || [], force: !!(it.force || g.force) })).lines;
      }
      const sec = { id, name: it.name, lines: lines.map((l, j) => Object.assign({ id: id + '.' + (j + 1) }, l)) };
      if (it.image && fs.existsSync(it.image)) { const ext = path.extname(it.image).toLowerCase(); sec.img = id + (ext === '.png' ? '.png' : '.jpg'); fs.copyFileSync(it.image, path.join(raw, sec.img)); }
      group.sections.push(sec); n++;
    }
    groups.push(group); console.log(g.code.padEnd(8), group.sections.length, 'pieces', group.sections.reduce((a, s) => a + s.lines.length, 0), 'lines');
  }
  fs.writeFileSync(path.join(cfg.out, 'sheet.json'), JSON.stringify({ format: 'review-sheet/1', sheet: cfg.sheet, groups }, null, 1));
  console.log('pieces', n); await b.close();
})();
