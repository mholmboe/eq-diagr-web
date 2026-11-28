"""Write the verbatim appendix (section 10) of APP_OVERVIEW.md again from the
files it quotes, with their present line numbers.

Usage: python3 -I webpoc/make_overview_appendix.py [--check]

With --check nothing is written; the exit code is 1 when the appendix differs
from the files. The parts are found by the landmarks below, not by line
numbers, so the script stops with a message when a landmark has gone.
"""
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
web = os.path.join(here, "web")
doc = os.path.join(root, "APP_OVERVIEW.md")
HEAD = "## 10. Appendix (verbatim)"


def lines(name):
    with open(os.path.join(web, name), encoding="utf-8") as fh:
        return fh.read().split("\n")


def find(ls, text, start=0, exact=False):
    for i in range(start, len(ls)):
        if (ls[i] == text) if exact else (text in ls[i]):
            return i
    sys.exit("make_overview_appendix.py: landmark not found: " + text)


def part(name, first, last):
    """The lines first..last (0-based, inclusive) of a file and their range as text."""
    ls = lines(name)
    return "\n".join(ls[first:last + 1]), "lines %d–%d" % (first + 1, last + 1)


def whole(name):
    with open(os.path.join(web, name), encoding="utf-8") as fh:
        return fh.read().rstrip("\n")


app = lines("app.js")
a0 = find(app, "// an item: {label, cmd}")
a1 = find(app, "  ];", find(app, "  const MENUS = [", a0), exact=True)
menus, menus_at = part("app.js", a0, a1)

html = lines("database.html")
h0 = find(html, "    <section>", exact=True)
h1 = find(html, "    </section>", find(html, "    </section>", h0, exact=True) + 1, exact=True)
form, form_at = part("database.html", h0, h1)

js = lines("database.js")
j0 = find(js, "// the saturation pressure of water")
j1 = find(js, "  }", find(js, "  async function search(", j0), exact=True)
handler, handler_at = part("database.js", j0, j1)

text = "\n".join([
    HEAD,
    "",
    "Written by `webpoc/make_overview_appendix.py` from the files as they are; run it again after a change to them.",
    "",
    "### A. Menu configuration: `webpoc/web/app.js`, " + menus_at,
    "",
    "```js", menus, "```",
    "",
    "### B. Theme file: `webpoc/web/theme.css` (complete)",
    "",
    "```css", whole("theme.css"), "```",
    "",
    "### C. Main layout component: `webpoc/web/app.html` (complete)",
    "",
    "```html", whole("app.html"), "```",
    "",
    "### D. Representative form and its handler",
    "",
    "The two sections of the Chemical system tab (database and periodic table; components, options, search and result), "
    "`webpoc/web/database.html`, " + form_at + ":",
    "",
    "```html", form, "```",
    "",
    "Its handler, `webpoc/web/database.js`, " + handler_at + " (`checkTP`, `clearResult`, `setPrimary`, `search`); "
    "the click is wired by `$(\"search\").addEventListener(\"click\", () => search(false))` further down in the same file:",
    "",
    "```js", handler, "```",
    "",
])

with open(doc, encoding="utf-8") as fh:
    old = fh.read()
at = old.find("\n" + HEAD + "\n")
if at < 0:
    sys.exit("make_overview_appendix.py: no '" + HEAD + "' in APP_OVERVIEW.md")
new = old[:at + 1] + text
if "--check" in sys.argv:
    if new != old:
        sys.exit("APP_OVERVIEW.md: the appendix differs from the files; run webpoc/make_overview_appendix.py")
    print("APP_OVERVIEW.md: the appendix is as the files")
else:
    with open(doc, "w", encoding="utf-8") as fh:
        fh.write(new)
    print("APP_OVERVIEW.md: appendix written (%s; %s; %s)" % (menus_at, form_at, handler_at))
