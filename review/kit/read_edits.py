"""python3 -I read_edits.py <edits file or pasted text file> [--sheet <sheet.json>] [--src <folder of the work's own files>] [--json]
Reads what a reviewer sent back from a review sheet and prints a plain worklist: one entry per reference, what to do, the wording it was
written against, and (with --sheet) whether that wording is still what the sheet says and where the line lives.
It also reads edits written by hand ("HOME-3.2: change to ...", "remove MENU-4"): any reference it finds in loose text is listed with the
sheet's own words beside it, so the instruction can be carried out without guessing which line was meant.
With --src it also says where each edited line's wording sits in the work's own files (file:line), so the change can be made at the source.
The file is untrusted text from outside: it is only read, never run."""
import html as _html, json, os, re, sys

REF = re.compile(r'\b([A-Z][A-Z0-9]{1,11}-(?:\d{1,3}|SEO)(?:\.\d{1,3})?)\b')


def load_edits(text):
    text = text.strip()
    for cand in (text, text[text.find('{"format":"review-edits'):] if '{"format":"review-edits' in text else ''):
        if not cand: continue
        try:
            d = json.loads(cand)
            if isinstance(d, dict) and str(d.get('format', '')).startswith('review-edits/') and isinstance(d.get('items'), list): return d
        except Exception:
            pass
    m = re.search(r'\{\s*"format"\s*:\s*"review-edits/', text)
    if m:
        try: return json.loads(text[m.start():text.rfind('}') + 1])
        except Exception: pass
    return None


def index_sheet(path):
    sheet = json.load(open(path, encoding='utf-8')); lines, secs = {}, {}
    for g in sheet['groups']:
        for s in g['sections']:
            secs[s['id']] = {'page': g['name'], 'file': g.get('file', ''), 'name': s['name'], 'anchor': s.get('anchor', '')}
            for l in s['lines']: lines[l['id']] = {'page': g['name'], 'file': g.get('file', ''), 'section': s['name'], 'anchor': s.get('anchor', ''), 'role': l['role'], 'text': l['text']}
    return sheet, lines, secs


norm = lambda s: re.sub(r'\s+', ' ', str(s or '')).strip()
args = sys.argv[1:]; as_json = '--json' in args; sheet_path = args[args.index('--sheet') + 1] if '--sheet' in args else None
src_dir = args[args.index('--src') + 1] if '--src' in args else None
src = [a for a in args if not a.startswith('--') and a not in (sheet_path, src_dir)][0]


def flat(s):          # wording as it would compare across markup: no tags, no entities, plain quotes, one case
    s = _html.unescape(re.sub(r'<[^>]+>', ' ', str(s)))
    for a, b in (('\u2019', "'"), ('\u2018', "'"), ('\u201c', '"'), ('\u201d', '"'), ('\u2014', '-'), ('\u2013', '-'), ('\u2122', ''), ('\u00ae', ''), ('\u00a0', ' ')): s = s.replace(a, b)
    return re.sub(r'\s+', ' ', s).strip().lower()


SOURCES = []
if src_dir:
    for root, dirs, files in os.walk(src_dir):
        dirs[:] = [d for d in dirs if not d.startswith(('.', 'dist', 'node_modules', '__pycache__')) and d not in ('img', 'fonts', 'raw')]
        for f in sorted(files):
            if f.endswith(('.py', '.js', '.html', '.htm', '.md', '.txt', '.json', '.css', '.jsx', '.tsx', '.ts', '.vue', '.yml', '.yaml')) and os.path.getsize(os.path.join(root, f)) < 3_000_000:
                try: SOURCES.append((os.path.relpath(os.path.join(root, f), src_dir), [flat(x) for x in open(os.path.join(root, f), encoding='utf-8', errors='replace').read().split('\n')]))
                except OSError: pass


def find_src(text, limit=4):          # whole wording first, then its opening words, then its closing words
    w = flat(text).split()
    if not w or not SOURCES: return []
    for label, probe in (('', ' '.join(w)), ('opening words', ' '.join(w[:7])), ('opening words', ' '.join(w[:4])), ('closing words', ' '.join(w[-5:]))):
        if len(probe) < 8 and label: continue
        hits = ['%s:%d' % (f, i + 1) for f, ls in SOURCES for i, l in enumerate(ls) if probe in l]
        if hits: return [(label + ': ' if label else '') + x for x in hits[:limit]] + (['and %d more' % (len(hits) - limit)] if len(hits) > limit else [])
    return []
text = open(src, encoding='utf-8', errors='replace').read()
sheet, lines, secs = index_sheet(sheet_path) if sheet_path else (None, {}, {})
d = load_edits(text)
out = {'structured': bool(d), 'items': [], 'loose': []}


def where(i):
    x = lines.get(i) or secs.get(i)
    return (x['file'] + ('#' + x['anchor'] if x.get('anchor') else '')) if x else ''


if d:
    out.update({'from': d.get('from', ''), 'sent': d.get('sent', ''), 'overall': d.get('overall', ''), 'sheet': d.get('sheet', {})})
    for it in d['items']:
        e = dict(it); i = it.get('id', '')
        if sheet:
            if it.get('kind') == 'line':
                cur = lines.get(i)
                e['check'] = 'not in this sheet' if not cur else ('same' if norm(cur['text']) == norm(it.get('was')) else 'CHANGED since the reviewer saw it')
                if cur and e['check'] != 'same': e['sheet_now'] = cur['text']
            else:
                e['check'] = 'same' if i in secs else 'not in this sheet'
            e['where'] = where(i)
        if SOURCES and it.get('kind') == 'line': e['source'] = find_src(it.get('was', ''))
        out['items'].append(e)
else:
    seen = set()
    for raw in text.splitlines():
        for i in REF.findall(raw):
            if sheet and i not in lines and i not in secs: continue
            x = lines.get(i) or secs.get(i) or {}
            out['loose'].append({'id': i, 'said': raw.strip(), 'kind': 'line' if i in lines else 'section', 'page': x.get('page', ''), 'section': x.get('section', x.get('name', '')), 'role': x.get('role', ''), 'sheet_text': x.get('text', ''), 'where': where(i), 'source': find_src(x.get('text', '')) if i in lines else []})
            seen.add(i)

if as_json:
    print(json.dumps(out, indent=1, ensure_ascii=False)); sys.exit(0)

if d:
    s = out['sheet']
    print('REVIEW EDITS from %s, sent %s' % (out['from'] or '(no name)', (out['sent'] or '')[:10]))
    print('made on the sheet: %s (%s), made %s' % (s.get('title', ''), s.get('id', ''), s.get('made', '')))
    if sheet and sheet['sheet']['id'] != s.get('id'): print('NOTE: that is not the sheet given with --sheet (%s). References are matched by number and checked by wording.' % sheet['sheet']['id'])
    if out['overall']: print('\nOVERALL NOTES\n   ' + out['overall'].replace('\n', '\n   '))
    n = {'rewrite': 0, 'remove': 0, 'note': 0, 'add': 0, 'section': 0}
    for e in out['items']:
        print()
        if e.get('kind') == 'section':
            n['section'] += 1
            print('%s  SECTION  %s > %s  %s' % (e['id'], e.get('page', ''), e.get('name', ''), ('[' + e['where'] + ']') if e.get('where') else ''))
            if e.get('flags'): print('   verdict: ' + ', '.join(e['flags']))
            if e.get('note'): print('   note: ' + e['note'].replace('\n', '\n         '))
            if e.get('add_after'): print('   add after it: ' + e['add_after'].replace('\n', '\n         '))
            for p in e.get('pins', []): print('   pin %s at %s%% across, %s%% down: %s' % (p.get('n'), p.get('x'), p.get('y'), p.get('note', '')))
        else:
            acts = [a for a, on in (('REMOVE', e.get('remove')), ('REWRITE', e.get('now') is not None), ('NOTE', e.get('note')), ('ADD AFTER', e.get('add_after'))) if on]
            print('%s  %s  %s > %s > %s  %s' % (e['id'], ' + '.join(acts), e.get('page', ''), e.get('section', ''), e.get('role', ''), ('[' + e['where'] + ']') if e.get('where') else ''))
            print('   was: ' + str(e.get('was', '')))
            if e.get('now') is not None: print('   now: ' + e['now']); n['rewrite'] += 1
            if e.get('remove'): n['remove'] += 1
            if e.get('note'): print('   note: ' + e['note'].replace('\n', '\n         ')); n['note'] += 1
            for a in e.get('add_after', []) or []: print('   new line after it: ' + a); n['add'] += 1
        if e.get('source'): print('   in the files: ' + '; '.join(e['source']))
        elif SOURCES and e.get('kind') == 'line': print('   in the files: not found as written (it may be put together from parts)')
        if e.get('check') and e['check'] != 'same': print('   CHECK: ' + e['check'] + (': the sheet says "%s"' % e['sheet_now'] if e.get('sheet_now') else ''))
    print('\n%d entries: %d rewrites, %d removals, %d notes, %d new lines, %d section entries' % (len(out['items']), n['rewrite'], n['remove'], n['note'], n['add'], n['section']))
else:
    print('No edits block from a review sheet in this text. References found in it:' if out['loose'] else 'No edits block and no references found in this text.')
    for e in out['loose']:
        print('\n%s  (%s)  %s > %s %s' % (e['id'], e['kind'], e['page'], e['section'], ('> ' + e['role']) if e['role'] else ''))
        if e['sheet_text']: print('   the sheet says: ' + e['sheet_text'])
        print('   they wrote:     ' + e['said'])
        if e.get('source'): print('   in the files:   ' + '; '.join(e['source']))
