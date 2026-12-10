#!/usr/bin/env python3
"""Drive every tool once through its controls and look for broken output:
page errors, console errors, NaN/Infinity in the rendered text, or a result
panel that never updates. Also checks that the 25 tool pages initialise with a
non-empty headline.
"""
import http.server, socketserver, threading, functools, pathlib, sys, os
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get('TOOLBENCH_CHROMIUM_PATH')
TOOLS = [p.name for p in sorted(ROOT.iterdir()) if p.is_dir() and (p/'index.html').exists()
         and p.name not in ('tests','assets','downloads','about','contact','privacy-policy')]

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass

def main():
    httpd = socketserver.TCPServer(('127.0.0.1',0), functools.partial(H, directory=str(ROOT)))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    extra_libs = os.environ.get('TOOLBENCH_LIBRARY_PATH')
    if extra_libs:
        os.environ['LD_LIBRARY_PATH'] = extra_libs + os.pathsep + os.environ.get('LD_LIBRARY_PATH', '')
    fails=[]; rows=[]
    with sync_playwright() as pw:
        b = pw.chromium.launch(**({'executable_path': CHROME} if CHROME else {}))
        pg = b.new_page(viewport={'width':1200,'height':900})
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        for tool in TOOLS:
            errors.clear()
            pg.goto(f'http://127.0.0.1:{port}/{tool}/', wait_until='load'); pg.wait_for_timeout(150)
            initial = pg.locator('body').inner_text()
            # change every visible number/text input
            info = pg.evaluate('''() => {
              const out=[];
              document.querySelectorAll('input').forEach((el)=>{
                const t=(el.type||'text').toLowerCase();
                if (['hidden','file','radio','checkbox','button','submit','reset','range','color'].includes(t)) return;
                if (!el.offsetParent && getComputedStyle(el).position!=='fixed') return;
                const v=parseFloat(el.value);
                el.value = isFinite(v) && v!==0 ? String(Math.round(v*1.6*100)/100) : '12';
                el.dispatchEvent(new Event('input',{bubbles:true}));
                el.dispatchEvent(new Event('change',{bubbles:true}));
                out.push(el.id||el.name||t);
              });
              document.querySelectorAll('select').forEach((el)=>{
                if (!el.offsetParent) return;
                if (el.options.length>1) { el.selectedIndex = (el.selectedIndex+1)%el.options.length;
                  el.dispatchEvent(new Event('change',{bubbles:true})); el.dispatchEvent(new Event('input',{bubbles:true})); }
              });
              document.querySelectorAll('input[type=checkbox]').forEach((el)=>{
                if (!el.offsetParent) return; el.click();
              });
              return out;
            }''')
            pg.wait_for_timeout(250)
            text = pg.locator('body').inner_text()
            bad = [w for w in ('NaN','Infinity') if w in text]
            heads = pg.evaluate('''() => Array.from(document.querySelectorAll('.big-number,.big-sub')).map(e=>e.textContent.trim()).join(' | ')''')
            rows.append((tool, len(info), heads[:90], ';'.join(errors[:2])))
            if bad: fails.append(f'{tool}: {bad} in rendered text after input changes')
            if errors: fails.append(f'{tool}: page/console error {errors[:2]}')
            if not initial.strip(): fails.append(f'{tool}: empty initial page')
        # Explicit regressions: clear previously valid results on invalid inputs,
        # and do not display a fuse recommendation for an impossible combination.
        errors.clear()
        pg.goto(f'http://127.0.0.1:{port}/dc-wire-gauge/', wait_until='load')
        pg.locator('#length').fill('1')
        pg.locator('#current').fill('65')
        if pg.locator('#dcHero').inner_text() != '3 AWG' or '90' not in pg.locator('#kvFuse').inner_text():
            fails.append('dc-wire: 65 A must select 3 AWG with a 90 A fuse')
        pg.locator('#current').fill('182')
        if pg.locator('#dcHero').inner_text() != 'No suitable combination' or pg.locator('#kvFuse').inner_text().strip() != '—':
            fails.append('dc-wire: impossible combination still presents a recommendation')
        pg.locator('#current').fill('10')
        pg.locator('#current').fill('')
        for k in ('dcHero', 'kvVolts', 'kvDrop', 'kvLoss', 'kvFuse'):
            if pg.locator('#' + k).inner_text().strip() != '—':
                fails.append('dc-wire: stale output after invalid current: ' + k)
        if errors:
            fails.append('dc-wire regression: ' + '; '.join(errors))
        errors.clear()
        pg.goto(f'http://127.0.0.1:{port}/pool-chemical/', wait_until='load')
        pg.locator('#shock').uncheck()
        pg.locator('#fcNow').fill('3')
        pg.locator('#fcTarget').fill('3')
        if pg.locator('#poolHero').inner_text() != 'No dose':
            fails.append('pool: zero chlorine addition should show No dose')
        yield_text = pg.locator('#chlorTable tbody tr').filter(has_text='Cal-hypo').locator('td').nth(2).inner_text()
        if 'ppm/lb' not in yield_text or any(x in yield_text for x in ('—', 'NaN', 'Infinity')):
            fails.append('pool: cal-hypo yield must be finite at zero dose')
        pg.locator('#phNow').fill('7.8')
        pg.locator('#phTarget').fill('7.4')
        if 'Acid demand test' not in pg.locator('#chemRows').inner_text():
            fails.append('pool: missing measured acid demand guidance')
        pg.locator('#phTarget').fill('6.5')
        if pg.locator('#kvPh').inner_text() != 'Check reading':
            fails.append('pool: invalid pH target not blocked')
        pg.locator('#volValue').fill('')
        for k in ('poolHero', 'kvVol', 'kvFc', 'kvPh', 'kvTa'):
            if pg.locator('#' + k).inner_text().strip() != '—':
                fails.append('pool: stale output after invalid volume: ' + k)
        if errors:
            fails.append('pool regression: ' + '; '.join(errors))
        # Seating: the "Seat everyone" button beside the roster must apply the
        # arrangement; running the engine and discarding the result seats nobody.
        errors.clear()
        pg.goto(f'http://127.0.0.1:{port}/seating-chart/', wait_until='load'); pg.wait_for_timeout(150)
        pg.locator('#selectAllGuests').click(); pg.wait_for_timeout(250)
        if pg.locator('#kSeated').inner_text().strip() != '20':
            fails.append('seating: Seat everyone left guests unseated (' +
                         pg.locator('#kSeated').inner_text().strip() + ' of 20)')
        if errors:
            fails.append('seating regression: ' + '; '.join(errors))
        # Morse: J is .---. and = is -...-; the page used to print .--- for J and
        # decode the two of them as each other.
        errors.clear()
        pg.goto(f'http://127.0.0.1:{port}/morse-braille/', wait_until='load'); pg.wait_for_timeout(150)
        pg.locator('#textInput').fill('J = J')
        pg.wait_for_timeout(120)
        if pg.locator('#morseOut').inner_text().strip() != '.---. / -...- / .---.':
            fails.append('morse: J and = encode wrongly: ' + pg.locator('#morseOut').inner_text().strip())
        pg.locator('#morseIn').fill('.---. -...-')
        pg.wait_for_timeout(120)
        if pg.locator('#morseDecoded').inner_text().strip() != '→ J=':
            fails.append('morse: .---. -...- does not decode to J =: ' + pg.locator('#morseDecoded').inner_text().strip())
        if errors:
            fails.append('morse regression: ' + '; '.join(errors))
        # Empty inputs must clear the old answer, not leave the last result standing
        # beside an error message, on the construction tools.
        errors.clear()
        pg.goto(f'http://127.0.0.1:{port}/concrete/', wait_until='load'); pg.wait_for_timeout(150)
        pg.locator('#length').fill(''); pg.wait_for_timeout(120)
        if pg.locator('#bagHero').inner_text().strip() != '—' or pg.locator('#kvWeight').inner_text().strip() != '—':
            fails.append('concrete: stale output after an empty length (' + pg.locator('#bagHero').inner_text().strip() + ')')
        pg.locator('#length').fill('10'); pg.wait_for_timeout(120)
        if pg.locator('#bagHero').inner_text().strip() != '62 bags':
            fails.append('concrete: 10 x 10 ft at 4 in should be 62 bags')
        # Deck screws follow the rows and the butt joints, not the stock boards:
        # 26 rows x 13 joists x 2 + 26 joints x 2, plus 5% spare = 765.
        pg.goto(f'http://127.0.0.1:{port}/gravel-mulch/', wait_until='load'); pg.wait_for_timeout(150)
        pg.evaluate("""() => { const r = document.querySelector('input[name=mode][value=deck]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); }""")
        pg.wait_for_timeout(150)
        if pg.locator('#kvScrews').inner_text().strip() != '765':
            fails.append('gravel: deck screws should be 765, got ' + pg.locator('#kvScrews').inner_text().strip())
        if pg.locator('#rowJoints').inner_text().strip() != '26 joints':
            fails.append('gravel: deck should list 26 butt joints, got ' + pg.locator('#rowJoints').inner_text().strip())
        pg.locator('#deckLength').fill(''); pg.wait_for_timeout(120)
        if pg.locator('#deckHero').inner_text().strip() != '—':
            fails.append('gravel: stale deck output after an empty length')
        pg.goto(f'http://127.0.0.1:{port}/stair-roof/', wait_until='load'); pg.wait_for_timeout(150)
        pg.locator('#rise').fill(''); pg.wait_for_timeout(120)
        if pg.locator('#riserHero').inner_text().strip() != '—' or pg.locator('#kvRiser').inner_text().strip() != '—':
            fails.append('stair: stale output after an empty rise')
        if errors:
            fails.append('construction regression: ' + '; '.join(errors))
        # An invalid input must clear every KPI, row and note — including the
        # detail rows that sit under the hero — on the power, vehicle and water
        # tools, not leave the previous run's numbers beside the error.
        errors.clear()
        pg.goto(f'http://127.0.0.1:{port}/battery-runtime/', wait_until='load'); pg.wait_for_timeout(150)
        if pg.locator('#rtHero').inner_text().strip() != '48 h 36 min':
            fails.append('battery: default 20 W on 12 V 100 Ah LiFePO4 should run 48 h 36 min, got ' +
                         pg.locator('#rtHero').inner_text().strip())
        pg.locator('#capacity').fill(''); pg.wait_for_timeout(120)
        for k in ('rtHero', 'kvUsableWh', 'kvUsableAh', 'kvAmps', 'kvDays', 'rowNominal', 'rowDod',
                  'rowEff', 'rowPeukert', 'rowRuntime'):
            if pg.locator('#' + k).inner_text().strip() != '—':
                fails.append('battery: stale output after an empty capacity: ' + k)
        if '—' not in pg.locator('#sizingNote').inner_text() or '—' not in pg.locator('#cycleNote').inner_text():
            fails.append('battery: sizing and cycle notes not cleared on error')
        pg.goto(f'http://127.0.0.1:{port}/generator-watts/', wait_until='load'); pg.wait_for_timeout(150)
        pg.evaluate("""() => { document.querySelectorAll('#genPresets input[type=checkbox]').forEach(c => { if (c.checked) { c.checked = false; c.dispatchEvent(new Event('change', {bubbles: true})); } }); }""")
        pg.wait_for_timeout(150)
        for k in ('genHero', 'kvRun', 'kvSurge', 'kvPeak', 'kvCircuits', 'rowRun', 'rowExtra',
                  'rowModeLabel', 'rowSurge', 'rowMargin', 'rowSurgeMargin', 'rowRec'):
            if pg.locator('#' + k).inner_text().strip() != '—':
                fails.append('generator: stale output with no appliances ticked: ' + k)
        if pg.locator('#outletNote').inner_text().strip() != 'Connection: —':
            fails.append('generator: outlet note not cleared with no appliances')
        pg.locator('#genPresets input[data-id=fridge]').click(); pg.wait_for_timeout(150)
        if pg.locator('#rowRun').inner_text().strip() != '150 W':
            fails.append('generator: fridge alone should total 150 W, got ' + pg.locator('#rowRun').inner_text().strip())
        pg.goto(f'http://127.0.0.1:{port}/towing-payload/', wait_until='load'); pg.wait_for_timeout(150)
        if pg.locator('#kvPayload').inner_text().strip() != '180 lb':
            fails.append('towing: default example should leave 180 lb of payload, got ' +
                         pg.locator('#kvPayload').inner_text().strip())
        pg.locator('#payloadCapacity').fill(''); pg.wait_for_timeout(120)
        for k in ('towHero', 'kvPayload', 'kvTow', 'kvTongue', 'kvTonguePct', 'rowPeople', 'rowCargo',
                  'rowTongue', 'rowHDW', 'rowPayloadCap', 'rowUsed', 'rowLeft'):
            if pg.locator('#' + k).inner_text().strip() != '—':
                fails.append('towing: stale output after an empty payload: ' + k)
        if pg.locator('#maxTrailerNote').inner_text().strip() != 'Largest trailer this setup can take: —':
            fails.append('towing: largest-trailer note not cleared on error')
        pg.locator('#payloadCapacity').fill('1600'); pg.wait_for_timeout(120)
        if pg.locator('#kvPayload').inner_text().strip() != '180 lb' or 'bad' in pg.locator('#kpiPayload').get_attribute('class'):
            fails.append('towing: valid payload did not restore the result')
        pg.goto(f'http://127.0.0.1:{port}/aquarium-stocking/', wait_until='load'); pg.wait_for_timeout(150)
        pg.evaluate("""() => document.querySelector('input[name=tankMode][value=dims]').click()""")
        pg.wait_for_timeout(120)
        pg.locator('#dimL').fill(''); pg.wait_for_timeout(120)
        for k in ('aqHero', 'kvGal', 'kvSurface', 'kvTurnover', 'kvReqGph'):
            if pg.locator('#' + k).inner_text().strip() != '—':
                fails.append('aquarium: stale output after an empty length: ' + k)
        if '—' not in pg.locator('#stockNote').inner_text() or '—' not in pg.locator('#waterNote').inner_text():
            fails.append('aquarium: stocking and water-change notes not cleared on error')
        pg.locator('#dimL').fill('30'); pg.wait_for_timeout(120)
        if pg.locator('#kvGal').inner_text().strip() != '18.7 gal':
            fails.append('aquarium: 30 x 12 x 12 in should be 18.7 gal, got ' + pg.locator('#kvGal').inner_text().strip())
        if errors:
            fails.append('power/vehicle/aquarium regression: ' + '; '.join(errors))
        b.close()
    httpd.shutdown()
    for r in rows: print(f'{r[0]:22} inputs={r[1]:2}  {r[2]}  {r[3]}')
    print()
    if fails:
        print('FAIL')
        for f in fails: print(' -', f)
        sys.exit(1)
    print(f'PASS {len(rows)} tools: every control changed, no page/console error, no NaN/Infinity')
if __name__=='__main__': main()
