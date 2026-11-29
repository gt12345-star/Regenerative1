// node extract_site.js <config.json>
// Reads a built website page by page in a real browser and writes a review sheet: every section with a picture of it, and every line of
// copy in reading order with its role (headline, text, button...). Output: <out>/sheet.json and <out>/raw/<ID>.jpg (1440 wide).
// The config names the pages: { sheet:{id,title,project,what,made}, dist, live, out, pages:[[CODE,file,name,note?],...], shared:{...} }.
// It reads any page made of blocks, not only a website: a page may also be given as {code,file,name,note,sel,url,seo,count}, where sel is the CSS
// selector of its pieces (default 'main > *'; '.page' for a magazine, '.slide' for a deck), file may be a full path, url is the link shown as
// "Open the real page", seo:false leaves out the browser title, count:'Page' names the pieces "Page 1: ...", skip is a selector of parts not to read,
// and roles = [[selector, kind],...] names kinds of line. cfg.dedupe:false keeps a section even when an earlier page had the same words (design variants). cfg.css adds styles before the
// pictures are taken (to hide a floating bar, say). cfg.shared.parts = [[name, selector, read hidden?, picture?],...] reads the parts outside the flow.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');

const rx = require('./rx');

(async () => {
  const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const out = cfg.out; const raw = path.join(out, 'raw');
  fs.mkdirSync(raw, { recursive: true });
  const W = cfg.width || 1440, MAXH = cfg.maxShot || 2600;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });          // motion off: a number that counts up is read at its final value, not part-way
  const groups = []; const seen = new Map(); let shots = 0;
  const still = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important} header.top{position:static!important} .dock{display:none!important}';
  async function open(file) {
    const p = await ctx.newPage(); await p.goto('file://' + (path.isAbsolute(file) ? file : path.join(cfg.dist, file))); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(350);
    await p.addScriptTag({ content: 'window.__rx = ' + rx.toString() });
    return p;
  }
  async function settle(p) {
    await p.addStyleTag({ content: still + (cfg.css || '') });
    await p.evaluate(() => { document.querySelectorAll('[data-see]').forEach(e => e.classList.add('in')); });
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += 700) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(60); }
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(250);
  }
  async function shoot(p, handle, id) {
    const r = await handle.evaluate(e => { const q = e.getBoundingClientRect(); return { x: Math.max(0, q.left + scrollX), y: q.top + scrollY, w: q.width, h: q.height }; });
    if (r.w < 8 || r.h < 8) return null;
    const h = Math.min(r.h, MAXH); const file = id + '.jpg';
    await p.screenshot({ path: path.join(raw, file), type: 'jpeg', quality: 86, fullPage: true, clip: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(Math.min(r.w, W - r.x)), height: Math.round(h) } });
    shots++; return { img: file, cut: r.h > MAXH || undefined };
  }
  const squeeze = lines => { const out = []; let run = []; const end = () => { if (run.length > 12) out.push({ role: 'Links', text: run.length + ' links: ' + run[0].text + ' … ' + run[run.length - 1].text, fixed: true }); else out.push(...run); run = []; };
    for (const l of lines) { if (l.role === 'Link') run.push(l); else { end(); out.push(l); } } end(); return out; };
  const number = (sid, lines) => squeeze(lines).map((l, i) => Object.assign({ id: sid + '.' + (i + 1) }, l));

  /* ---- the pages ---- */
  let banner = null, site = null;
  for (const pg of cfg.pages) {
    const P = Array.isArray(pg) ? { code: pg[0], file: pg[1], name: pg[2], note: pg[3] } : pg; const { code, file, name, note } = P;
    const p = await open(file);
    if (!banner) {                                   // the privacy banner shows on a first visit: read it, picture it, then answer it
      const el = await p.$('#rsp-cs');
      if (el) { const got = await el.evaluate(e => window.__rx(e, {})); const pic = await shoot(p, el, 'SITE-BANNER'); banner = { got, pic }; }
    }
    const btn = await p.$('#rsp-cs [data-cs="none"]'); if (btn) { await btn.click().catch(() => {}); await p.waitForTimeout(250); }
    await settle(p);
    const group = { code, name, file, url: P.url != null ? P.url : (cfg.live ? cfg.live + (file === 'index.html' ? '' : file) : ''), note: note || undefined, sections: [] };
    const kids = await p.$$(P.sel || cfg.sel || 'main > *'); const pend = []; let n = 0;
    for (const k of kids) {
      const ok = await k.evaluate(e => { const cs = getComputedStyle(e); return cs.display !== 'none' && (e.textContent.trim().length > 0 || !!e.querySelector('img,svg')) && e.getBoundingClientRect().height > 6; });
      if (!ok) continue;
      n++; const id = code + '-' + n; pend.push({ k, id, pic: await shoot(p, k, id), anchor: await k.evaluate(e => e.id || '') });
    }
    await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));      // answers are part of the copy
    for (const s of pend) {
      const got = await s.k.evaluate((e, o) => window.__rx(e, o), { skipForms: true, skip: P.skip || cfg.skip || '', roles: P.roles || cfg.roles || [] });
      if (!got.lines.length) { if (s.pic) fs.rmSync(path.join(raw, s.pic.img), { force: true }); continue; }
      const key = JSON.stringify(got.lines.map(l => l.role + '|' + l.text));
      if (cfg.dedupe !== false && seen.has(key)) { const first = seen.get(key); (first.also = first.also || []).push(name); if (s.pic) fs.rmSync(path.join(raw, s.pic.img), { force: true }); continue; }
      const sec = Object.assign({ id: s.id, name: got.name || s.anchor || 'Section', anchor: s.anchor || undefined }, s.pic || {}, { lines: number(s.id, got.lines) });
      seen.set(key, sec); group.sections.push(sec);
    }
    // the browser title and the search description are copy too
    const meta = await p.evaluate(() => ({ title: document.title, desc: (document.querySelector('meta[name="description"]') || {}).content || '' }));
    const mid = code + '-SEO'; const ml = [{ role: 'Browser title', text: meta.title }]; if (meta.desc) ml.push({ role: 'Search description', text: meta.desc });
    if (cfg.seo !== false && P.seo !== false) group.sections.push({ id: mid, name: 'Browser title and search description', lines: number(mid, ml) });
    // renumber so the sections that stayed are 1, 2, 3 with no gaps
    let i = 0; for (const s of group.sections) { if (/-SEO$/.test(s.id)) continue; i++; if (P.count) s.name = P.count + ' ' + i + (s.name ? ': ' + s.name : ''); const nid = code + '-' + i; if (nid !== s.id) { if (s.img) { fs.renameSync(path.join(raw, s.img), path.join(raw, nid + '.jpg')); s.img = nid + '.jpg'; } s.id = nid; s.lines.forEach((l, j) => { l.id = nid + '.' + (j + 1); }); } }
    groups.push(group);

    if (!site && cfg.shared) {                       // the parts every page shares, read once from the first page
      site = { code: cfg.shared.code || 'SITE', name: cfg.shared.name || 'On every page', note: cfg.shared.note, sections: [] };
      const add = async (id, nm, sel, o, shot) => {
        const el = await p.$(sel); if (!el) return;
        const pic = shot ? await shoot(p, el, id) : null; const got = await el.evaluate((e, oo) => window.__rx(e, oo), o || {});
        if (got.lines.length) site.sections.push(Object.assign({ id, name: nm || got.name || 'Part' }, pic || {}, { lines: number(id, got.lines) }));
      };
      await p.evaluate(() => window.scrollTo(0, 0));
      const SC = site.code, parts = cfg.shared.parts || [['Top of the page: logo, menu and button', 'header.top', true, true], ['The menu on a phone', '#menu', true, false], ['The form', 'form#form', true, true], ['Foot of the page', 'footer', false, true], ['The bar at the foot of a phone', '#dock', true, false]];
      let k = 0; for (const [nm, sel, force, shot] of parts) { k++; await add(SC + '-' + k, nm, sel, force ? { force: true } : {}, shot); }
      if (banner && banner.got.lines.length) { const id = SC + '-' + (parts.length + 1); if (banner.pic) { fs.renameSync(path.join(raw, banner.pic.img), path.join(raw, id + '.jpg')); banner.pic.img = id + '.jpg'; } site.sections.push(Object.assign({ id, name: 'Privacy and cookie notice' }, banner.pic || {}, { lines: number(id, banner.got.lines) })); }
    }
    await p.close();
    console.log(code.padEnd(9), String(group.sections.length).padStart(2), 'sections', String(group.sections.reduce((a, s) => a + s.lines.length, 0)).padStart(4), 'lines  ', file);
  }
  if (site) groups.push(site);
  const sheet = { format: 'review-sheet/1', sheet: cfg.sheet, groups };
  fs.writeFileSync(path.join(out, 'sheet.json'), JSON.stringify(sheet, null, 1));
  console.log('groups', groups.length, 'sections', groups.reduce((a, g) => a + g.sections.length, 0), 'lines', groups.reduce((a, g) => a + g.sections.reduce((x, s) => x + s.lines.length, 0), 0), 'pictures', shots);
  await b.close();
})();
