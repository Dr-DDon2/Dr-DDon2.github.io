# Toolbench

Free browser calculators for building, selling, driving, camping and making, published as a static
site on GitHub Pages: **https://dr-ddon2.github.io/**

Twenty-six tools, no accounts, no server-side processing, no third-party scripts. Each tool is a
plain HTML page and one small UMD calculation module that is shared with the test suite.

## Tools

| Path | What it does |
| --- | --- |
| `/` | Hub with every tool card, grouped by category |
| `/concrete/` | Slab volume in ft³ / yd³ / m³, 40/60/80 lb bag counts and cost |
| `/seller-fee/` | Etsy and TikTok Shop fees, net profit, margin, break-even, Offsite Ads $100 cap |
| `/edpi/` | eDPI, cm/360 and in/360, cross-game sensitivity for seven FPS titles |
| `/trucking-profit/` | Cost per mile, deadhead, broker and factoring fees, break-even rate |
| `/gravel-mulch/` | Gravel, mulch and topsoil in yd³ / tons / bags, plus a deck board and screw takeoff |
| `/cobra-vs-aca/` | COBRA versus marketplace plan, with deductible already met and OOP cap |
| `/ev-vs-gas/` | EV versus petrol fuel cost per mile, per year and over five years |
| `/stair-roof/` | Risers, treads, stringer and IRC limits; roof pitch to degrees and rafter lengths |
| `/battery-runtime/` | Runtime by chemistry, DoD, inverter efficiency and Peukert effect; target-Ah inverse |
| `/streamer-payout/` | Twitch, YouTube and Kick payouts after platform share, app-store fee and tax |
| `/3d-print-cost/` | Filament, purge, support, power, depreciation, failure rate, fees and price |
| `/exif-stripper/` | Reads EXIF / GPS / XMP in the browser, then re-encodes a clean copy locally |
| `/generator-watts/` | Running and surge watts, sequential and simultaneous start, inlet sizing |
| `/towing-payload/` | Payload, tow rating and tongue weight in lb or kg, with a largest-trailer ceiling |
| `/aquarium-stocking/` | Surface-area stocking, bioload, filter turnover, temperature and pH conflicts |
| `/pool-chemical/` | Pool volume, chlorine and alkalinity-increase estimates, pH demand-test guidance |
| `/dc-wire-gauge/` | 12/24/48 V cable size by voltage drop and 125% ampacity, fuse and full AWG table |
| `/tile-grout/` | Tiles, boxes, thinset bags and grout from joint volume |
| `/epoxy-resin/` | Pour volume and A/B mix by volume or weight, density conversion, kits and cost |
| `/sprayer-mix/` | Label rate in five formats to product per tank, water, coverage and tank count |
| `/fused-glass-kiln-firing-schedule-planner/` | Oceanside Basic COE 96 glass firing schedules and a copyable kiln log |
| `/procion-dye/` | Procion MX immersion dyeing: dye or stock, water, salt and soda ash, multi-colour split |
| `/guitar-chord-chart/` | Chord diagrams from a fret model, six tunings, notes, SVG and PNG export |
| `/seating-chart/` | Guest list, draggable tables, rule-based auto-arrange, CSV, JSON and print |
| `/printable-grid/` | Real-size graph, dot and Aida grids for A4/Letter/A3/A5/Legal |
| `/morse-braille/` | Morse, Braille and NATO conversion, WPM timing, Web Audio playback and WAV |
| `/about/`, `/contact/`, `/privacy-policy/` | Site information, contact and privacy policy |
| `/sitemap.xml`, `/robots.txt`, `/ads.txt` | Search-engine and advertising files |

## Structure

```
index.html                  hub
<tool>/index.html           one page per tool
404.html                    not-found page with the full tool menu
about/ contact/ privacy-policy/
assets/css/style.css        one stylesheet, light + dark, mobile first
assets/js/calc-*.js         calculation engines (pure UMD functions)
assets/js/exif-scan.js      EXIF / PNG / WebP metadata parser
assets/js/guitar-chord.js   chord model and SVG builder
assets/js/seating-plan.js   roster, geometry, auto-arrange, CSV / JSON
assets/js/grid-paper.js     paper, cell and SVG grid maths
assets/js/signal-codec.js   Morse / Braille / NATO and WAV builder
assets/js/site.js           theme toggle, footer year, menu behaviour
tests/                      calculation, DOM, static and mobile checks
```

No build step, no frameworks, no external requests. Each page loads only the script it needs.

## Tests

The engines are plain UMD modules, so the same code runs in the page and in the test runner.

```bash
node tests/calc.test.js        # if Node.js is available
python3 tests/run_quickjs.py   # otherwise (needs: pip3 install quickjs)
python3 tests/independent_checks.py   # independent hand calculations, inverses and boundaries
python3 tests/site_check.py    # HTML balance, ids, internal links, sitemap and metadata
python3 tests/dom_smoke.py     # stub-DOM smoke checks for the eight listed tool pages
python3 tests/browser_mobile.py       # 320/360/375/390/430/768 px: overflow, menu, console
python3 tests/browser_mobile.py --browser webkit  # Safari-engine check after Playwright WebKit installation
python3 tests/browser_inputs.py       # check existing calculator controls
```

`tests/cases.js` holds the shared cases. The independent checks recompute the same quantities from
first principles rather than from the module's own intermediate values, so a formula that is wrong
in the module and in its expected value cannot pass both.
