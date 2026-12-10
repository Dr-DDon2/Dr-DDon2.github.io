#!/usr/bin/env python3
"""Renders each tool page's inline script against a stub DOM in quickjs and
checks that the default inputs produce a real result instead of an empty one.

This does not test layout or CSS — it catches the failure that matters most on
a calculator page: an id typo or a thrown exception that leaves every result at
"—". Usage: python3 tests/dom_smoke.py
"""
import json
import pathlib
import re
import sys

try:
    import quickjs
except ImportError:
    sys.exit("quickjs is not installed. Run: pip3 install quickjs")

ROOT = pathlib.Path(__file__).resolve().parent.parent

# page -> element whose text must change from the placeholder once rendered
PAGES = {
    "dc-wire-gauge/index.html": ["dcHero", "kvVolts", "dcSub"],
    "tile-grout/index.html": ["tileHero", "kvTiles", "kvThinset", "kvGrout"],
    "epoxy-resin/index.html": ["epoxyHero", "kvA", "kvB", "kvGrams"],
    "sprayer-mix/index.html": ["sprayHero", "kvPerGal", "kvWater", "kvCoverage"],
    "procion-dye/index.html": ["pmxHero", "kvWater", "kvSalt", "kvSoda"],
    "guitar-chord-chart/index.html": ["chordTitle", "kNotes", "noteList"],
    "seating-chart/index.html": ["scHero", "kGuests", "kSeats"],
    "printable-grid/index.html": ["gridHero", "kCols", "gridNote"],
    "morse-braille/index.html": ["morseOut", "brailleOut", "natoOut"],
}

INPUT_RE = re.compile(r'<input\b[^>]*>', re.I)
SELECT_RE = re.compile(r'<select\b[^>]*id="([^"]+)"[^>]*>(.*?)</select>', re.I | re.S)
OPTION_RE = re.compile(r'<option\b([^>]*)>(.*?)</option>', re.I | re.S)
ATTR_RE = re.compile(r'([a-zA-Z_:][-a-zA-Z0-9_:.]*)="([^"]*)"')


def attrs(tag):
    return {k.lower(): v for k, v in ATTR_RE.findall(tag)}


def collect(html):
    ids = {}
    radios = {}
    for tag in INPUT_RE.findall(html):
        a = attrs(tag)
        bare_checked = bool(re.search(r"\schecked\b", tag))
        if "id" in a:
            ids[a["id"]] = {"value": a.get("value", ""), "checked": "checked" in a or bare_checked,
                            "type": a.get("type", "text")}
        if "name" in a:
            entry = {
                "value": a.get("value", ""),
                "checked": "checked" in a or bare_checked,
                "id": a.get("id", ""),
            }
            radios.setdefault(a["name"], []).append(entry)
            if a.get("type") == "radio" and a.get("id"):
                ids[a["id"]] = entry
    for m in re.finditer(r'<textarea\b([^>]*)>(.*?)</textarea>', html, re.I | re.S):
        a = attrs("<textarea " + m.group(1) + ">")
        if "id" in a:
            ids[a["id"]] = {"value": m.group(2).strip(), "checked": False, "type": "textarea"}
    for m in SELECT_RE.finditer(html):
        sel_id, body = m.group(1), m.group(2)
        chosen = ""
        for om in OPTION_RE.finditer(body):
            oa = attrs("<option " + om.group(1) + ">")
            if "selected" in oa or re.search(r"\sselected\b", om.group(1)):
                chosen = oa.get("value", om.group(2).strip())
                break
        if not chosen:
            first = OPTION_RE.search(body)
            if first:
                oa = attrs("<option " + first.group(1) + ">")
                chosen = oa.get("value", first.group(2).strip())
        ids[sel_id] = {"value": chosen, "checked": False, "type": "select"}
    return ids, radios


PRELUDE = r"""
var __ids = %s;
var __radios = %s;
function __El(spec) {
  var st = {
    value: spec && spec.value !== undefined ? spec.value : '',
    checked: !!(spec && spec.checked),
    hidden: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    style: {},
    addEventListener: function () {},
    removeEventListener: function () {},
    querySelector: function () { return __El({}); },
    querySelectorAll: function () { return []; },
    setAttribute: function () {},
    getAttribute: function () { return null; },
    removeAttribute: function () {},
    appendChild: function (c) { st.children.push(c); return c; },
    removeChild: function () {},
    remove: function () {},
    focus: function () {},
    closest: function () { return null; },
    contains: function () { return false; },
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 1000, height: 620 }; },
    setPointerCapture: function () {},
    children: [],
    classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } }
  };
  return st;
}
var __cache = {};
function __byId(id) {
  if (!__cache[id]) __cache[id] = __El(__ids[id]);
  return __cache[id];
}
function __radio(name, i) {
  var list = __radios[name] || [];
  if (!list[i]) return null;
  if (list[i].id && __ids[list[i].id]) return __byId(list[i].id);
  var key = '__radio_' + name + '_' + i;
  if (!__cache[key]) __cache[key] = __El(list[i]);
  return __cache[key];
}
function __radioChecked(name) {
  var list = __radios[name] || [];
  for (var i = 0; i < list.length; i++) if (list[i].checked) return __radio(name, i);
  return list.length ? __radio(name, 0) : null;
}
var document = {
  getElementById: function (id) { return __byId(id); },
  querySelector: function (sel) {
    var m = /input\[name=([A-Za-z0-9_-]+)\](:checked)?/.exec(sel);
    if (m) return m[2] ? __radioChecked(m[1]) : __radio(m[1], 0);
    return null;
  },
  querySelectorAll: function (sel) {
    var out = [];
    var parts = sel.split(',');
    for (var p = 0; p < parts.length; p++) {
      var m = /input\[name=([A-Za-z0-9_-]+)\]/.exec(parts[p].trim());
      if (m) {
        var list = __radios[m[1]] || [];
        for (var i = 0; i < list.length; i++) out.push(__radio(m[1], i));
      }
    }
    return out;
  },
  addEventListener: function () {},
  documentElement: { setAttribute: function () {} },
  body: { appendChild: function () {}, classList: { add: function () {} } },
  createElement: function () { return __El({}); },
  createTextNode: function (t) { return __El({ value: t }); },
  createDocumentFragment: function () { return __El({}); }
};
var getComputedStyle = function () { return { getPropertyValue: function () { return ''; } }; };
var performance = { now: function () { return 0; } };
var navigator = { clipboard: null };
var window = { matchMedia: function () { return { matches: false, addEventListener: function () {} }; } };
var localStorage = { getItem: function () { return null; }, setItem: function () {} };
var __out = {};
"""


SCRIPT_RE = re.compile(r"<script([^>]*)>(.*?)</script>", re.I | re.S)


def page_scripts(html):
    """Local calc-*.js sources first (they define window.XCalc), then inline code.
    Remote or site-wide scripts are skipped: they are not needed for a result."""
    libs, out = [], []
    for attrs_s, body in SCRIPT_RE.findall(html):
        a = attrs("<script " + attrs_s + ">")
        src = a.get("src", "").split("?")[0]
        if (src.startswith("/assets/js/calc-") or src.startswith("/assets/js/exif-")
                or src in ("/assets/js/guitar-chord.js", "/assets/js/seating-plan.js",
                           "/assets/js/grid-paper.js", "/assets/js/signal-codec.js")):
            f = ROOT / src.lstrip("/")
            libs.append(f.read_text(encoding="utf-8"))
            continue
        if src:
            continue
        if a.get("type") and "javascript" not in a["type"].lower():
            continue
        out.append(body)
    return libs + out


def run_page(rel, targets):
    html = (ROOT / rel).read_text(encoding="utf-8")
    ids, radios = collect(html)
    body = "\n".join(page_scripts(html))
    code = PRELUDE % (json.dumps(ids), json.dumps(radios)) + body
    ctx = quickjs.Context()
    ctx.eval(code)
    results = {}
    for t in targets:
        results[t] = ctx.eval(
            "var __e = __cache[" + json.dumps(t) + "];"
            "String(__e === undefined ? '' : (__e.textContent || __e.innerHTML))"
        )
    return results


fail = 0
for rel, targets in PAGES.items():
    try:
        res = run_page(rel, targets)
    except Exception as e:  # noqa: BLE001 - surface the page's own error
        print(f"FAIL {rel}: {type(e).__name__}: {e}")
        fail += 1
        continue
    bad = [k for k, v in res.items() if not v or v.strip() in ("", "—")]
    if bad:
        print(f"FAIL {rel}: no result rendered for {bad} (got {res})")
        fail += 1
    else:
        shown = ", ".join(f"{k}={res[k]}" for k in targets)
        print(f"OK   {rel:<32} {shown}")

print()
if fail:
    print(f"FAIL {fail}")
    sys.exit(1)
print("All pages rendered a result from their default inputs.")
