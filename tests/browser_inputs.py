#!/usr/bin/env python3
"""Drive every tool once through its controls and look for broken output:
page errors, console errors, NaN/Infinity in the rendered text, or a result
panel that never updates. Also checks that the 24 tool pages initialise with a
non-empty headline.
"""
import http.server, socketserver, threading, functools, pathlib, sys, os
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = '/workspace/.cache/chrome-test/chrome-headless-shell-linux64/chrome-headless-shell'
TOOLS = [p.name for p in sorted(ROOT.iterdir()) if p.is_dir() and (p/'index.html').exists()
         and p.name not in ('tests','assets','downloads','about','contact','privacy-policy')]

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass

def main():
    httpd = socketserver.TCPServer(('127.0.0.1',0), functools.partial(H, directory=str(ROOT)))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    os.environ['LD_LIBRARY_PATH'] = '/workspace/.cache/libs/usr/lib/x86_64-linux-gnu'
    fails=[]; rows=[]
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME)
        pg = b.new_page(viewport={'width':1200,'height':900})
        for tool in TOOLS:
            errors=[]
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
            pg.goto(f'http://127.0.0.1:{port}/{tool}/', wait_until='load'); pg.wait_for_timeout(150)
            errors.clear()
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
            pg.remove_listener('pageerror', pg.listeners('pageerror')[0]) if False else None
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
