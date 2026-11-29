"""python3 -I from_text.py <copy.md or copy.txt> --title "Email Sequence" --out <sheet folder> [--project "..."] [--code EMAIL] [--id my-sheet-id] [--made YYYY-MM-DD] [--piece email --pieces emails]
Turns plain copy (an email, a script, a sales letter, any document) into <sheet folder>/sheet.json, ready for build_sheet.py.
How the text is read:
  # Name            starts a new page of the sheet (a group). "# Name [CODE]" sets its reference code; otherwise the code comes from the name.
  ## Name           starts a new section (HOME-1, HOME-2, ...). The heading is its first line.
  ---               on a line by itself also starts a new section (named after its first line).
  ### Name          a subhead line
  - item / * item   a list item
  Subject: ...      a line that starts with a known label (Subject, Preheader, Headline, Subhead, Button, CTA, Caption, Fine print, PS, Voiceover,
                    On screen, Scene, Primary text, Description, Tagline, ...) gets that label as its kind, and the label is left out of the copy
  anything else     one line of the sheet per paragraph (a blank line ends a paragraph)
The file is only read as text."""
import datetime, json, os, re, sys

LABELS = ['Subject line', 'Subject', 'Preheader', 'Preview text', 'Headline', 'Main headline', 'Subheadline', 'Subhead', 'Button', 'CTA', 'Link', 'Caption', 'Label', 'Fine print', 'Disclaimer',
          'P.S.', 'PS', 'Lead line', 'Lead', 'Hook', 'Voiceover', 'VO', 'On screen', 'Scene', 'Shot', 'Title', 'Description', 'Primary text', 'Tagline', 'Body', 'Text', 'Sign-off', 'From', 'To']
LABEL = re.compile(r'^(%s)\s*:\s*(.+)$' % '|'.join(re.escape(x) for x in LABELS), re.I | re.S)
ROLE = {'cta': 'Button', 'vo': 'Voiceover', 'p.s.': 'PS', 'body': 'Text', 'lead': 'Lead line', 'subheadline': 'Subhead'}

a = sys.argv[1:]; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
src = [x for i, x in enumerate(a) if not x.startswith('--') and (i == 0 or not a[i - 1].startswith('--'))][0]
title = opt('--title') or os.path.splitext(os.path.basename(src))[0].replace('-', ' ').replace('_', ' ').title()
made = opt('--made') or datetime.date.today().isoformat(); out = os.path.abspath(opt('--out', '.'))
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
sheet = {'id': opt('--id') or slug(title) + '-' + made.replace('-', ''), 'title': title, 'made': made}
if opt('--project'): sheet['project'] = opt('--project')
if opt('--piece'): sheet['piece'] = opt('--piece'); sheet['pieces'] = opt('--pieces') or opt('--piece') + 's'

groups, used = [], set()
def code_for(name, given=None):
    w = name.split() or ['COPY']; num = re.sub(r'\D', '', w[1]) if len(w) > 1 and re.match(r'^\d+\W*$', w[1]) else ''          # "Email 2: ..." -> EMAIL2
    c = (given or (re.sub(r'[^A-Z0-9]', '', w[0].upper())[:8] + num) or 'COPY')
    c = re.sub(r'[^A-Z0-9]', '', c.upper())[:12] or 'COPY'
    if not c[0].isalpha(): c = 'P' + c
    base, n = c, 2
    while c in used: c = base + str(n); n += 1
    used.add(c); return c
def group(name, given=None): groups.append({'code': code_for(name, given), 'name': name, 'sections': []}); return groups[-1]
def section(g, name=None): g['sections'].append({'name': name, 'lines': []}); return g['sections'][-1]
def add(role, text):
    global g, s
    if g is None: g = group(title, opt('--code'))
    if s is None: s = section(g)
    s['lines'].append({'role': role, 'text': text})

g = s = None; para = []
def flush():
    global para
    if not para: return
    t = '\n'.join(para).strip(); para = []
    m = LABEL.match(t)
    if m: k = m.group(1); add(ROLE.get(k.lower(), next(x for x in LABELS if x.lower() == k.lower())), m.group(2).strip())
    else: add('Text', t)
for raw in open(src, encoding='utf-8', errors='replace').read().replace('\r\n', '\n').split('\n'):
    line = raw.rstrip()
    m = re.match(r'^(#{1,6})\s+(.*?)\s*#*$', line)
    if m:
        flush(); n, name = len(m.group(1)), m.group(2).strip()
        if n == 1:
            c = re.search(r'\s*\[([A-Za-z][A-Za-z0-9]{1,11})\]\s*$', name)
            g = group(name[:c.start()].strip() if c else name, c.group(1) if c else None); s = None
        elif n == 2:
            if g is None: g = group(title, opt('--code'))
            s = section(g, name); s['lines'].append({'role': 'Headline', 'text': name})
        else: add('Subhead', name)
    elif re.match(r'^\s*(-{3,}|\*{3,}|_{3,})\s*$', line): flush(); s = None
    elif re.match(r'^\s*[-*•]\s+\S', line): flush(); add('List item', re.sub(r'^\s*[-*•]\s+', '', line))
    elif not line.strip(): flush()
    else:
        if LABEL.match(line.strip()): flush()          # a labelled line is always a line of its own
        para.append(line.strip())
flush()

lines = 0
for g in groups:
    g['sections'] = [s for s in g['sections'] if s['lines']]
    for i, s in enumerate(g['sections'], 1):
        s['id'] = '%s-%d' % (g['code'], i)
        if not s['name']: s['name'] = re.sub(r'\s+', ' ', s['lines'][0]['text'])[:64]
        for j, l in enumerate(s['lines'], 1): l['id'] = '%s.%d' % (s['id'], j); lines += 1
        s['lines'] = [{'id': l['id'], 'role': l['role'], 'text': l['text']} for l in s['lines']]
        g['sections'][i - 1] = {'id': s['id'], 'name': s['name'], 'lines': s['lines']}
groups = [g for g in groups if g['sections']]
os.makedirs(out, exist_ok=True)
json.dump({'format': 'review-sheet/1', 'sheet': sheet, 'groups': groups}, open(os.path.join(out, 'sheet.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('sheet.json: %d pages, %d sections, %d lines -> %s' % (len(groups), sum(len(g['sections']) for g in groups), lines, out))
