// The reader. It runs INSIDE a web page: given one part of the page it returns the lines of copy in it, in reading order,
// each with the kind of line it is (headline, text, button, picture...). extract_site.js and extract_cards.js both use it.
// opt: { force (read hidden things too), skipForms, skip (a selector to leave out), roles: [[selector, role], ...] }
module.exports = function rx(root, opt) {
  opt = opt || {};
  const BLOCK = 'h1,h2,h3,h4,h5,h6,p,li,summary,figcaption,dt,dd,blockquote,label,legend,caption,button,a.btn,tr';
  const SKIP = 'script,style,noscript,template,canvas,.crumbs,.skip';
  const out = [];
  const vis = el => { if (opt.force) return true; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const tiny = el => { if (opt.force) return false; const r = el.getBoundingClientRect(); return r.width <= 2 || r.height <= 2; };
  const tagOf = el => el.tagName.toUpperCase();
  const cls = el => ' ' + (typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '')) + ' ';
  const hasCand = el => { for (const c of el.querySelectorAll(BLOCK)) if (vis(c) && c.textContent.trim()) return true; return false; };
  const bigSvg = el => / art /.test(cls(el));                 // a drawing, as against an icon or a decoration
  const hasSpecial = el => { if (el.querySelector('img,select')) return true; for (const s of el.querySelectorAll('svg')) if (bigSvg(s)) return true; return false; };
  function isCaps(el) { let e = el; for (let i = 0; i < 4 && e; i++) { if (getComputedStyle(e).textTransform === 'uppercase') return true; e = [...e.children].find(c => c.textContent.trim() && vis(c)); } return false; }
  function roleOf(el) {
    const tag = el.tagName.toLowerCase(), c = cls(el);
    for (const [sel, role] of (opt.roles || [])) { if (el.matches(sel)) return role; }
    if (tag === 'h1') return 'Main headline';
    if (tag === 'h2') return 'Headline';
    if (/^h[3-6]$/.test(tag)) return 'Subhead';
    if (tag === 'summary') return 'Question';
    if (tag === 'button' || (tag === 'a' && / btn /.test(c))) return 'Button';
    if (tag === 'label' || tag === 'legend') return 'Form label';
    if (tag === 'figcaption' || tag === 'caption') return 'Caption';
    if (tag === 'tr') return 'Table row';
    if (tag === 'li') {
      if (el.closest('.ans')) return 'Answer';
      const k = el.children; if (k.length === 1 && k[0].tagName === 'A' && k[0].textContent.trim() === el.textContent.trim()) return 'Link';
      return 'List item';
    }
    const only = el.querySelector('a'); const same = only && only.textContent.replace(/\s+/g, ' ').trim() === el.textContent.replace(/\s+/g, ' ').trim();
    if (same && tag !== 'li') return / btn /.test(cls(only)) ? 'Button' : 'Link';
    const st = getComputedStyle(el), fs = parseFloat(st.fontSize) || 16;
    if (tag === 'p' || tag === 'dd' || tag === 'blockquote') {
      if (el.closest('.ans')) return 'Answer';
      if (fs >= 34 || / fr-stmt-n /.test(c)) return 'Display line';
      if (fs <= 15 && st.textTransform === 'uppercase' && parseFloat(st.letterSpacing) > 0.4) return 'Label';
      if (/ (lede|deck|p-sub|fr-deck|p-kick|p-mi-l|fr-stmt-l) /.test(c)) return 'Lead line';
      if (/ (fr-src|fine|cham-fine|form-note|signoff|legal|fr-cap) /.test(c) || el.closest('.foot-legal,.legal,small')) return 'Fine print';
      if (/ (p-eye|kick|mtag|fr-eye|eyebrow|prog) /.test(c)) return 'Label';
      return 'Text';
    }
    if (tag === 'dt') return 'Label';
    if (tag === 'small') return 'Fine print';
    if (tag === 'a' || el.closest('a')) return 'Link';
    return 'Text';
  }
  function push(el, text, extra) {
    text = String(text).replace(/\s+/g, ' ').trim();
    if (!text || !/[A-Za-z0-9]/.test(text)) return;
    const o = { role: roleOf(el), text }; if (isCaps(el)) o.caps = true; out.push(Object.assign(o, extra || {}));
  }
  function inlineText(el) {            // everything visible inside an element, as one run of text
    let s = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { s += n.data; continue; }
      if (n.nodeType !== 1 || n.matches(SKIP) || !vis(n)) continue;
      const t = tagOf(n);
      if (t === 'BR') { s += ' '; continue; }
      if (t === 'SVG' || t === 'IMG' || t === 'SELECT' || t === 'INPUT' || t === 'TEXTAREA') continue;
      if (tiny(n)) continue;
      const inner = inlineText(n), cs = getComputedStyle(n);          // a piece set apart on the page is set apart in the text
      const apart = !/^inline$/.test(cs.display) || t === 'SMALL' || parseFloat(cs.marginLeft) > 2 || parseFloat(cs.marginRight) > 2;
      s += apart ? ' ' + inner + ' ' : inner;
    }
    return s;
  }
  function picture(n) {
    const t = tagOf(n);
    if (t === 'IMG') {
      const src = n.getAttribute('src') || ''; const file = /^data:/i.test(src) ? '' : src.split('/').pop().split('?')[0]; const alt = (n.getAttribute('alt') || '').trim();          // a picture stored inside the page has no file name
      const logo = /logo/i.test(file); out.push({ role: 'Picture', text: (logo ? 'Logo' : 'Photograph') + (alt ? ': ' + alt : '') + (file ? ' (' + file + ')' : ''), fixed: true });
    } else if (bigSvg(n)) {
      const name = cls(n).replace(/ art /, ' ').trim().split(/\s+/)[0] || 'drawing'; out.push({ role: 'Picture', text: 'Drawing: ' + name, fixed: true });
    }
  }
  function choices(n) {
    const o = [...n.options].map(x => x.textContent.trim()).filter(Boolean);
    out.push({ role: 'Choices', text: o.length > 12 ? o[0] + ' | ' + o[1] + ' … ' + o[o.length - 1] + ' (' + (o.length - 1) + ' choices)' : o.join(' | '), fixed: o.length > 12 || undefined });
  }
  function walk(el) {
    let buf = ''; const flush = () => { if (buf.trim()) push(el, buf); buf = ''; };
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { buf += n.data; continue; }
      if (n.nodeType !== 1 || n.matches(SKIP) || !vis(n)) continue;
      const t = tagOf(n);
      if (t === 'BR') { buf += ' '; continue; }
      if (t === 'SVG' || t === 'IMG') { flush(); picture(n); continue; }
      if (t === 'SELECT') { flush(); choices(n); continue; }
      if (t === 'INPUT' || t === 'TEXTAREA') { const ph = n.getAttribute('placeholder'); if (ph) { flush(); out.push({ role: 'Field hint', text: ph }); } continue; }
      if (t === 'FORM' && opt.skipForms) { flush(); continue; }
      if (opt.skip && n.matches(opt.skip)) { flush(); continue; }
      if (tiny(n)) continue;
      const cand = n.matches(BLOCK);
      if (t === 'TR') { flush(); const cells = [...n.children].map(c => inlineText(c).replace(/\s+/g, ' ').trim()).filter(Boolean); if (cells.length) push(n, cells.join(' | ')); continue; }
      if (cand && !hasCand(n) && !hasSpecial(n)) { flush(); push(n, inlineText(n)); continue; }
      const named = (opt.roles || []).some(r => n.matches(r[0]));
      if (named && !hasCand(n)) { flush(); push(n, inlineText(n)); continue; }
      const blocky = cand || hasCand(n) || hasSpecial(n) || !/^inline/.test(getComputedStyle(n).display);
      if (blocky) { flush(); walk(n); } else buf += inlineText(n);
    }
    flush();
  }
  walk(root);
  let name = '';
  for (const h of root.querySelectorAll('h1,h2,h3')) { if (vis(h)) { name = inlineText(h).replace(/\s+/g, ' ').trim(); if (name) break; } }
  if (!name) name = root.getAttribute('aria-label') || '';
  if (!name) { const first = out.find(l => l.role !== 'Picture'); if (first) name = first.text.length > 64 ? first.text.slice(0, 60).replace(/\s+\S*$/, '') + '…' : first.text; }
  return { name, lines: out };
};
