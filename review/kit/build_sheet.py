"""python3 build_sheet.py <sheet folder> [--name "File Name"] [--hub <address of the page that lists every sheet>] [--hub-hosted ../] [--fonts <folder>]
Turns <sheet folder>/sheet.json (+ raw/<ID>.jpg pictures) into the review sheet:
  <sheet folder>/site/index.html + site/img/*.jpg   the version to host (pictures load as they are needed)
  <sheet folder>/<File Name>.html                   the same sheet as ONE file, pictures inside it, to attach to an email
The page itself is kit/template.html; this script only puts the data, the pictures and the fonts into it."""
import base64, io, json, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
folder = os.path.abspath(sys.argv[1]); args = sys.argv[2:]
name = args[args.index('--name') + 1] if '--name' in args else None
fonts_dir = args[args.index('--fonts') + 1] if '--fonts' in args else os.path.join(HERE, 'fonts')
hub = args[args.index('--hub') + 1] if '--hub' in args else None          # shows an "All sheets" link in the sheet's top bar
hub_hosted = args[args.index('--hub-hosted') + 1] if '--hub-hosted' in args else hub
sheet = json.load(open(os.path.join(folder, 'sheet.json'), encoding='utf-8'))
raw = os.path.join(folder, 'raw'); site = os.path.join(folder, 'site'); os.makedirs(os.path.join(site, 'img'), exist_ok=True)
name = name or ('Review-Sheet_' + ''.join(c if c.isalnum() else '-' for c in sheet['sheet']['title']).strip('-') + '_' + sheet['sheet'].get('made', ''))


def font_css():
    out = []
    for fam, file, weight in (('RS Tag', 'gothic-400.woff2', 400), ('RS Copy', 'gelasio-400.woff2', 400), ('RS Copy', 'gelasio-700.woff2', 700)):
        p = os.path.join(fonts_dir, file)
        if not os.path.exists(p): continue
        b = base64.b64encode(open(p, 'rb').read()).decode()
        out.append('@font-face{font-family:"%s";font-style:normal;font-weight:%d;font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}' % (fam, weight, b))
    return '\n'.join(out)


def jpeg(im, width, q):
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.convert('RGB').save(buf, 'JPEG', quality=q, optimize=True, progressive=True); return buf.getvalue(), im.size


def build(inline):
    data = json.loads(json.dumps(sheet)); pics = 0; weight = 0
    if hub if inline else hub_hosted: data['sheet']['hub'] = hub if inline else hub_hosted
    for g in data['groups']:
        for s in g['sections']:
            f = s.pop('img', None)
            if not f: continue
            p = os.path.join(raw, f)
            if not os.path.exists(p): continue
            im = Image.open(p)
            if inline:
                b, (w, h) = jpeg(im, 620, 56); s['img'] = 'data:image/jpeg;base64,' + base64.b64encode(b).decode()
            else:
                b, (w, h) = jpeg(im, 640, 66); open(os.path.join(site, 'img', s['id'] + '.jpg'), 'wb').write(b); s['img'] = 'img/' + s['id'] + '.jpg'
                big, _ = jpeg(im, 1280, 76); open(os.path.join(site, 'img', s['id'] + '_L.jpg'), 'wb').write(big); s['big'] = 'img/' + s['id'] + '_L.jpg'; weight += len(big)
            s['iw'], s['ih'] = w, h; pics += 1; weight += len(b)
    t = open(os.path.join(HERE, 'template.html'), encoding='utf-8').read()
    js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    title = data['sheet']['title'].replace('&', '&amp;').replace('<', '&lt;')
    assert t.count('__DATA__') == 1 and t.count('/*FONTS*/') == 1 and t.count('__TITLE__') == 1
    return t.replace('/*FONTS*/', font_css()).replace('__TITLE__', title).replace('__DATA__', js), pics, weight


html, pics, weight = build(False)
open(os.path.join(site, 'index.html'), 'w', encoding='utf-8').write(html)
print('hosted : site/index.html %d KB + %d pictures, %.1f MB' % (len(html.encode()) // 1024, pics, weight / 1e6))
html, pics, weight = build(True)
one = os.path.join(folder, name + '.html'); open(one, 'w', encoding='utf-8').write(html)
print('one file: %s %.1f MB' % (os.path.basename(one), len(html.encode()) / 1e6))
