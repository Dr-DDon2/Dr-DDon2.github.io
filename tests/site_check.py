#!/usr/bin/env python3
"""Static checks for the site: word counts of the tool prose, internal links,
asset references, duplicate ids and basic HTML balance."""
import re
import pathlib
import sys
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
pages = ["index.html", "concrete/index.html", "seller-fee/index.html", "edpi/index.html",
         "trucking-profit/index.html", "gravel-mulch/index.html", "cobra-vs-aca/index.html",
         "ev-vs-gas/index.html", "stair-roof/index.html", "battery-runtime/index.html",
         "streamer-payout/index.html", "3d-print-cost/index.html", "exif-stripper/index.html",
         "generator-watts/index.html", "towing-payload/index.html", "aquarium-stocking/index.html",
         "pool-chemical/index.html", "dc-wire-gauge/index.html", "tile-grout/index.html",
         "epoxy-resin/index.html", "sprayer-mix/index.html", "guitar-chord-chart/index.html",
         "seating-chart/index.html", "printable-grid/index.html", "morse-braille/index.html",
         "procion-dye/index.html", "fused-glass-kiln-firing-schedule-planner/index.html",
         "guides/index.html", "guides/concrete-bags-for-a-slab/index.html",
         "guides/deck-screws-and-board-spacing/index.html", "guides/etsy-fees-what-you-keep/index.html",
         "about/index.html", "contact/index.html",
         "privacy-policy/index.html", "404.html"]
TOOL_PAGES = ("concrete/", "seller-fee/", "edpi/", "trucking-profit/", "gravel-mulch/",
              "cobra-vs-aca/", "ev-vs-gas/", "stair-roof/", "battery-runtime/",
              "streamer-payout/", "3d-print-cost/", "exif-stripper/", "generator-watts/",
              "towing-payload/", "aquarium-stocking/", "pool-chemical/", "dc-wire-gauge/",
              "tile-grout/", "epoxy-resin/", "sprayer-mix/", "guitar-chord-chart/",
              "seating-chart/", "printable-grid/", "morse-braille/", "procion-dye/", "fused-glass-kiln-firing-schedule-planner/")
# Editorial guides: the questions a visitor asks before they need a calculator. Longer
# than a tool page's prose, and held to the same rule that every figure is checkable.
GUIDE_PAGES = ("guides/concrete-bags-for-a-slab/", "guides/deck-screws-and-board-spacing/",
               "guides/etsy-fees-what-you-keep/")
GUIDE_HUB = "guides/"
CONTENT_PAGES = TOOL_PAGES + GUIDE_PAGES

fail = []


class Checker(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
            "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.ids = []
        self.errors = []
        self.in_prose = False
        self.prose_depth = 0
        self.prose_text = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag not in self.VOID:
            self.stack.append(tag)
        if "id" in a:
            self.ids.append(a["id"])
        if tag == "section" and "prose" in (a.get("class") or ""):
            self.in_prose = True
            self.prose_depth = len(self.stack)
        if self.in_prose and tag in ("script", "style"):
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1
        if tag in self.VOID:
            return
        if tag in self.stack:
            while self.stack and self.stack[-1] != tag:
                self.errors.append(f"unclosed <{self.stack.pop()}> before </{tag}>")
            if self.stack:
                self.stack.pop()
        else:
            self.errors.append(f"stray </{tag}>")
        if self.in_prose and len(self.stack) < self.prose_depth:
            self.in_prose = False

    def handle_data(self, data):
        if self.in_prose and not self.skip:
            self.prose_text.append(data)


for rel in pages:
    path = ROOT / rel
    if not path.exists():
        fail.append(f"missing page {rel}")
        continue
    html = path.read_text(encoding="utf-8")
    c = Checker()
    c.feed(html)
    for e in c.errors:
        fail.append(f"{rel}: {e}")
    if c.stack:
        fail.append(f"{rel}: unclosed tags at end {c.stack}")
    dupes = {i for i in c.ids if c.ids.count(i) > 1}
    if dupes:
        fail.append(f"{rel}: duplicate ids {sorted(dupes)}")

    # internal links and asset references
    for m in re.finditer(r'(?:href|src)="(/[^"#?]*)"', html):
        target = m.group(1)
        if target.startswith("/assets/") or target.endswith((".xml", ".txt", ".svg")):
            f = ROOT / target.lstrip("/")
            if not f.exists():
                fail.append(f"{rel}: missing file for {target}")
        elif target == "/":
            continue
        else:
            d = ROOT / target.strip("/")
            if not (d / "index.html").exists() and not d.exists():
                fail.append(f"{rel}: broken link {target}")

    words = len(re.findall(r"[A-Za-z0-9’'$%.,-]+", " ".join(c.prose_text)))
    if any(k in rel for k in TOOL_PAGES):
        status = "OK " if words >= 1000 else "LOW"
        print(f"{status} prose words {rel:<24} {words:>5}")
        if words < 1000:
            fail.append(f"{rel}: only {words} words of prose (needs 1000+)")
    elif any(k in rel for k in GUIDE_PAGES):
        status = "OK " if 1100 <= words <= 1500 else "BAD"
        print(f"{status} guide words {rel:<24} {words:>5}")
        if not 1100 <= words <= 1500:
            fail.append(f"{rel}: {words} words of prose; a guide must stay between 1100 and 1500")
    else:
        print(f"    prose words {rel:<24} {words:>5}")

# required files
for f in ["sitemap.xml", "robots.txt", "favicon.svg", ".nojekyll",
          "assets/css/style.css", "assets/js/site.js",
          "assets/js/calc-concrete.js", "assets/js/calc-seller.js", "assets/js/calc-sens.js",
          "assets/js/calc-trucking.js", "assets/js/calc-gravel.js", "assets/js/calc-cobra.js",
          "assets/js/calc-ev.js", "assets/js/calc-stair.js", "assets/js/calc-battery.js",
          "assets/js/calc-streamer.js", "assets/js/calc-print3d.js", "assets/js/exif-scan.js",
          "assets/js/calc-generator.js", "assets/js/calc-towing.js", "assets/js/calc-aquarium.js",
          "assets/js/calc-pool.js", "assets/js/calc-dcwire.js", "assets/js/calc-epoxy.js",
          "assets/js/calc-tile.js", "assets/js/calc-sprayer.js", "assets/js/calc-procion.js",
          "assets/js/guitar-chord.js", "assets/js/seating-plan.js",
          "assets/js/grid-paper.js", "assets/js/signal-codec.js"]:
    if not (ROOT / f).exists():
        fail.append(f"missing required file {f}")

TOOLS = [t.rstrip('/') for t in TOOL_PAGES]

# sitemap: 26 tool URLs, the guides hub and three guides, and the three site pages, all absolute
sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
locs = re.findall(r"<loc>([^<]+)</loc>", sitemap)
if len(locs) != 34:
    fail.append(f"sitemap has {len(locs)} URLs, expected 34")
for t in TOOLS:
    if f"https://dr-ddon2.github.io/{t}/" not in locs:
        fail.append(f"sitemap missing /{t}/")
for g in (GUIDE_HUB,) + GUIDE_PAGES:
    if f"https://dr-ddon2.github.io/{g}" not in locs:
        fail.append(f"sitemap missing /{g}")
for extra in ("https://dr-ddon2.github.io/", "https://dr-ddon2.github.io/about/",
              "https://dr-ddon2.github.io/contact/", "https://dr-ddon2.github.io/privacy-policy/"):
    if extra not in locs:
        fail.append(f"sitemap missing {extra}")
# every URL in the sitemap resolves to a page that exists in the repository
for loc in locs:
    rel = loc.replace("https://dr-ddon2.github.io/", "").strip("/")
    target = ROOT / (rel + "/index.html" if rel else "index.html")
    if not target.exists():
        fail.append(f"sitemap URL has no page: {loc}")

# per-page head and body consistency for every content page (tools and guides)
for t in CONTENT_PAGES:
    rel = f"{t}/index.html" if not t.endswith("/") else f"{t}index.html"
    html = (ROOT / rel).read_text(encoding="utf-8")
    if 'name="google-adsense-account"' not in html:
        fail.append(f"{rel}: missing AdSense verification meta")
    if f'rel="canonical" href="https://dr-ddon2.github.io/{t}"' not in html:
        fail.append(f"{rel}: missing or wrong canonical URL")
    if '<meta name="description"' not in html:
        fail.append(f"{rel}: missing meta description")
    if '<h1>' not in html:
        fail.append(f"{rel}: missing h1")
    missing = [x for x in TOOLS if f'href="/{x}/"' not in html]
    if missing:
        fail.append(f"{rel}: footer/menu lacks {missing}")
    if f'href="/guides/"' not in html:
        fail.append(f"{rel}: no link to the guides hub")
    if 'http://' in html and 'https://dr-ddon2.github.io/' not in html:
        pass

# structured data: every tool page parses and describes itself in JSON-LD
from html import unescape  # noqa: E402  (kept next to the block that uses it)
import json  # noqa: E402

# every page's meta description fits the ~160 characters a Google result shows
for page in sorted({p for p in ROOT.glob("**/index.html") if ".git" not in p.parts}):
    rel = page.relative_to(ROOT).as_posix()
    m = re.search(r'<meta name="description" content="([^"]*)"', page.read_text(encoding="utf-8"))
    if not m:
        continue
    n = len(unescape(m.group(1)))
    if n > 160:
        fail.append(f"{rel}: meta description is {n} characters; Google cuts it near 160")
    elif n < 70:
        fail.append(f"{rel}: meta description is only {n} characters")
    elif "guides" in page.relative_to(ROOT).parts:
        # editorial guides keep the description in the 140-160 band a search result shows
        if n < 140:
            fail.append(f"{rel}: meta description is {n} characters; guides target 140-160")


def visible_faq(page_html):
    """The FAQ a visitor can actually open: <details class="faq"> question and answer text."""
    def plain(fragment):
        fragment = re.sub(r"<br\s*/?>", " ", fragment, flags=re.I)
        fragment = re.sub(r"</?(p|div|li|ul|ol|h[1-6]|tr|td|th|summary|blockquote)\b[^>]*>", " ",
                          fragment, flags=re.I)
        fragment = re.sub(r"<[^>]+>", "", fragment)
        return re.sub(r"\s+", " ", unescape(fragment)).strip()

    faq = []
    for m in re.finditer(r'<details class="faq"[^>]*>(.*?)</details>', page_html, re.S):
        block = m.group(1)
        summary = re.search(r"<summary[^>]*>(.*?)</summary>", block, re.S)
        if summary:
            faq.append((plain(summary.group(1)), plain(block[summary.end():])))
    return faq

for t in CONTENT_PAGES + (GUIDE_HUB,):
    rel = f"{t}index.html" if t.endswith("/") else f"{t}/index.html"
    html = (ROOT / rel).read_text(encoding="utf-8")
    blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
    if not blocks:
        fail.append(f"{rel}: no JSON-LD block")
        continue
    seen = {}
    for raw in blocks:
        try:
            data = json.loads(raw)
        except ValueError as e:
            fail.append(f"{rel}: JSON-LD does not parse ({e})")
            continue
        kind = data.get("@type")
        seen[kind] = data
        if kind == "WebApplication":
            if data.get("url") != f"https://dr-ddon2.github.io/{t}":
                fail.append(f"{rel}: WebApplication url {data.get('url')!r} is not the canonical URL")
            if not str(data.get("applicationCategory") or "").endswith("Application"):
                fail.append(f"{rel}: WebApplication has no applicationCategory")
        elif kind == "Article":
            if data.get("url") != f"https://dr-ddon2.github.io/{t}":
                fail.append(f"{rel}: Article url {data.get('url')!r} is not the canonical URL")
            for field in ("headline", "description", "datePublished"):
                if not (data.get(field) or "").strip():
                    fail.append(f"{rel}: Article has no {field}")
            author = data.get("author") or {}
            if author.get("@type") != "Organization":
                fail.append(f"{rel}: Article is not attributed to the site rather than a person")
        elif kind == "CollectionPage":
            if data.get("url") != f"https://dr-ddon2.github.io/{t}":
                fail.append(f"{rel}: CollectionPage url {data.get('url')!r} is not the canonical URL")
            items = ((data.get("mainEntity") or {}).get("itemListElement")) or []
            listed = {i.get("url") for i in items}
            for g in GUIDE_PAGES:
                if f"https://dr-ddon2.github.io/{g}" not in listed:
                    fail.append(f"{rel}: CollectionPage does not list /{g}")
        elif kind == "FAQPage":
            entities = data.get("mainEntity") or []
            if len(entities) < 3:
                fail.append(f"{rel}: FAQPage has {len(entities)} questions, expected 3+")
            for q in entities:
                if q.get("@type") != "Question" or not (q.get("name") or "").strip():
                    fail.append(f"{rel}: FAQPage entry without a question name")
                    continue
                ans = (q.get("acceptedAnswer") or {}).get("text") or ""
                if len(ans.strip()) < 40:
                    fail.append(f"{rel}: FAQ answer too short for {q.get('name')!r}")
            # Google shows FAQ rich results only for content the page itself shows, so the
            # JSON-LD must be the same questions and answers as the openable FAQ above.
            shown = visible_faq(html)
            marked = [(q.get("name") or "", (q.get("acceptedAnswer") or {}).get("text") or "")
                      for q in entities]
            if not shown:
                fail.append(f"{rel}: FAQPage JSON-LD present but no <details class=\"faq\"> FAQ on the page")
            elif shown != marked:
                diff = []
                for i in range(max(len(shown), len(marked))):
                    s = shown[i] if i < len(shown) else ("<missing>", "<missing>")
                    j = marked[i] if i < len(marked) else ("<missing>", "<missing>")
                    if s != j:
                        if s[0] != j[0]:
                            diff.append(f"#{i + 1} question: page {s[0]!r} vs JSON-LD {j[0]!r}")
                        else:
                            diff.append(f"#{i + 1} answer differs for {s[0]!r}")
                fail.append(f"{rel}: FAQ JSON-LD does not match the visible FAQ "
                            f"(page {len(shown)}, JSON-LD {len(marked)}): " + "; ".join(diff[:3]))
    expected = (("CollectionPage",) if t == GUIDE_HUB else
                (("FAQPage", "WebApplication") if t.rstrip("/") in TOOLS else ("FAQPage", "Article")))
    for kind in expected:
        if kind not in seen:
            fail.append(f"{rel}: missing {kind} JSON-LD")

# content and maintenance consistency
about = (ROOT / "about/index.html").read_text(encoding="utf-8")
if "twenty-six calculators" not in about:
    fail.append("about page does not state twenty-six calculators")
readme = (ROOT / "README.md").read_text(encoding="utf-8")
if "Twenty-six tools" not in readme:
    fail.append("README does not state twenty-six tools")
notfound = (ROOT / "404.html").read_text(encoding="utf-8")
for t in TOOLS:
    if f'href="/{t}/"' not in notfound:
        fail.append(f"404.html missing /{t}/")
privacy = (ROOT / "privacy-policy/index.html").read_text(encoding="utf-8")
for needed in ("tb-seating-plan-v1", "tb-theme", "Delete saved chart", "local storage"):
    if needed not in privacy:
        fail.append(f"privacy policy missing {needed!r}")

# one asset version across the site, so a deploy cannot mix cached files
versions = set(re.findall(r"(?:style\.css|site\.js)\?v=([0-9a-z]+)",
                          "".join(p.read_text(encoding="utf-8") for p in ROOT.glob("**/*.html") if ".git" not in p.parts)))
if len(versions) != 1:
    fail.append(f"asset versions differ: {sorted(versions)}")

# the header and footer are one block copied to every page: same links, same order, same
# markup. The only page-level difference allowed is aria-current on the tool in the menu.
def nav_block(html, tag):
    m = re.search(rf'<{tag} class="site-(?:header|footer)">.*?</{tag}>', html, re.S)
    return re.sub(r'\s+aria-current="page"', '', m.group(0)) if m else None

headers, footers = {}, {}
for rel in pages:
    html = (ROOT / rel).read_text(encoding="utf-8")
    h = nav_block(html, "header")
    if h is None:
        fail.append(f"{rel}: no site header")
    else:
        headers[rel] = h
    if rel != "404.html":
        f = nav_block(html, "footer")
        if f is None:
            fail.append(f"{rel}: no site footer")
        else:
            # the tagline differs on the four interactive-tool pages, so compare the links
            footers[rel] = tuple(re.findall(r'<a href="([^"]+)"[^>]*>(.*?)</a>', f, re.S))

if len(set(headers.values())) != 1:
    groups = {}
    for rel, block in headers.items():
        groups.setdefault(block, []).append(rel)
    majority = max(groups.values(), key=len)
    odd = [r for r in headers if r not in majority]
    fail.append(f"header navigation differs on {odd}")
if '<a href="/guides/">Guides</a>' not in next(iter(headers.values()), ""):
    fail.append("header navigation has no Guides link")
if len(set(footers.values())) != 1:
    groups = {}
    for rel, links in footers.items():
        groups.setdefault(links, []).append(rel)
    majority = max(groups.values(), key=len)
    odd = [r for r in footers if r not in majority]
    fail.append(f"footer links differ on {odd}")
if ('/guides/', 'Guides') not in next(iter(footers.values()), ()):
    fail.append("footer Site column has no Guides link")

# the homepage carries a guides strip below the tool grid
home = (ROOT / "index.html").read_text(encoding="utf-8")
for g in (GUIDE_HUB,) + GUIDE_PAGES:
    if home.count(f'href="/{g}"') < 1:
        fail.append(f"home page does not link /{g}")

# the tool pages and their guides link to each other
for tool, guide in (("concrete", "concrete-bags-for-a-slab"),
                    ("gravel-mulch", "deck-screws-and-board-spacing"),
                    ("seller-fee", "etsy-fees-what-you-keep")):
    if f'href="/guides/{guide}/"' not in (ROOT / tool / "index.html").read_text(encoding="utf-8"):
        fail.append(f"{tool}/: no contextual link to /guides/{guide}/")
    if f'href="/{tool}/"' not in (ROOT / "guides" / guide / "index.html").read_text(encoding="utf-8"):
        fail.append(f"guides/{guide}/: no link back to /{tool}/")

print()
if fail:
    print(f"FAIL {len(fail)}")
    for f in fail:
        print("  x " + f)
    sys.exit(1)
print("All static checks passed.")
