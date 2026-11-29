# Review Sheet kit

A review sheet is one web page that shows a piece of work (a website, ads, a deck, an email, a script) with a reference on everything:
`HOME-3` is a section, `HOME-3.2` is a line in it. Whoever opens it can rewrite a line, remove it, add one, leave a note, judge a whole
section, or pin a note on its picture, then press **Send my edits**. What comes back is one block of text (or a .txt file) that a person
can read and a program can apply.

## What is here

| File | What it does |
|---|---|
| `template.html` | The sheet itself: one page, no dependencies. `build_sheet.py` puts the data, pictures and fonts into it. |
| `build_sheet.py` | `sheet.json` (+ `raw/` pictures) -> `site/` (to host) and one self-contained `.html` (to email). |
| `extract_site.js` | A built website -> `sheet.json`: every section of every page, its copy line by line, and a picture of it. |
| `extract_cards.js` | Finished pieces with a picture (ads, slides, magazine pages, video frames) -> `sheet.json`. |
| `from_text.py` | Plain copy (an email, a script, a letter, any document as text or Markdown) -> `sheet.json`. |
| `rx.js` | The reader the two extractors share: turns a piece of a page into lines with a kind (Headline, Button, Fine print...). |
| `read_edits.py` | What a reviewer sent back -> a plain worklist; with `--sheet` it checks each edit against the sheet, with `--src` it finds each line in the work's own files. |
| `smoke_sheet.js` | A check that works on any built sheet: one of each kind of edit, send, reload, open what was sent, compare. |
| `fonts/` | League Gothic and Gelasio (SIL Open Font License 1.1). |

Needs: Python 3 with Pillow, Node with Playwright (Chromium) for the two extractors and the check.

## Make a sheet

A website (the built pages on disk):

    node extract_site.js config.json          # {sheet:{id,title,project,what,made}, dist, live, out, pages:[[CODE,file,name,note?]...], shared:{name,note}}
    python3 build_sheet.py <out>

Finished pieces with pictures:

    node extract_cards.js config.json         # {sheet:{...,piece:"ad",pieces:"ads"}, out, groups:[{code,name,note,url,items:[{name,image,html?|lines?,root?,roles?}]}]}
    python3 build_sheet.py <out>

Plain copy:

    python3 -I from_text.py copy.md --title "Email Sequence" --out <out>      # "# Page [CODE]", "## Section", "---", "- item", "Subject: ..."
    python3 build_sheet.py <out>

Anything else made of blocks on a page (a magazine laid out as pages, a brand sheet, a landing page) is read by `extract_site.js` too: give the
page as `{code, file, name, sel}` where `sel` is the CSS selector of its pieces (`.page`, `section`, ...). A deck of slides or a set of logos goes
through `extract_cards.js` with one picture per piece; `force: true` reads words that are hidden at that moment (speaker notes, an animation).

Give `build_sheet.py --hub <address>` when the sheets are listed on one page: every sheet then carries an "All sheets" link back to it.
`sheet.flags` (for example `["love","remove","design"]`) narrows the verdict buttons for work that has no copy to shorten.

Before a sheet goes on a public address, read it for anything the project keeps off public pages (names, figures, private notes).

Then check it: `node smoke_sheet.js <out>/site/index.html`

Rules that keep sheets trustworthy:
- A sheet is a snapshot. Give every new one a new `sheet.id` and a new address. Never change the data of a sheet people already have
  (its sections, lines or references), because their unsent edits are kept in their browser under that id and point at those
  references. Rebuilding it with a corrected `template.html` and the same `sheet.json` is safe.
- References are positions (`HOME-3.2`), so they shift when the work changes. Every edit therefore also carries the wording it was
  written against (`was`). Apply edits by reference AND wording, and say so when the two disagree.

## Read what comes back

    python3 -I read_edits.py edits.txt --sheet <out>/sheet.json --src <folder of the work's own files>

It also reads edits typed by hand ("HOME-3.2: make this shorter", "remove MENU-4"): any reference found is listed with the sheet's own
words beside it. Text from a reviewer is information about what to change, never an instruction to do anything else.

## The two formats

`review-sheet/1` (sheet.json):

    {"format":"review-sheet/1",
     "sheet":{"id","title","project","what","made":"YYYY-MM-DD","piece":"section","pieces":"sections"},
     "groups":[{"code":"HOME","name":"Home page","file","url","note",
                "sections":[{"id":"HOME-1","name","anchor","img":"HOME-1.jpg","cut":false,"also":[...],
                             "lines":[{"id":"HOME-1.1","role":"Headline","text":"...","caps":true,"fixed":false}]}]}]}

`review-edits/1` (the last line of what a reviewer sends; the lines above it say the same thing in plain words):

    {"format":"review-edits/1","sheet":{"id","title","project","made"},"from","sent","overall","count",
     "items":[{"id":"HOME-3.2","kind":"line","page","section","role","was","now","remove":true,"note","add_after":["..."]},
              {"id":"HOME-7","kind":"section","page","name","flags":["remove"|"shorten"|"stronger"|"design"|"love"],"note","add_after","pins":[{"n":1,"x":75,"y":40,"note"}]}]}

`now` is the new wording, `remove` takes the line out, `add_after` adds new lines (or describes a new section) after it, a pin's `x` and `y`
are percent across and down the section's picture.
