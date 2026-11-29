"""Browser QA for the six guide integrations; run locally, never against production."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
TOOLS = {
    'generator-watts': ('#genPresets input[data-id=central-ac]', '', 'W starting'),
    'battery-runtime': ('#volt', '24', '24 V'),
    'dc-wire-gauge': ('#current', '20', 'AWG'),
    'pool-chemical': ('#volValue', '20000', '20,000 US gal'),
    '3d-print-cost': ('#tbFilamentMaterial', 'petg', 'PETG'),
    'seller-fee': ('input[name=platform][value=tiktok]', 'tiktok', 'TikTok Shop'),
}
INVALID = {
    'generator-watts': None, 'battery-runtime': ('#capacity', '0'),
    'dc-wire-gauge': ('#current', '99999'), 'pool-chemical': ('#volValue', '0'),
    '3d-print-cost': ('#modelG', '0'),
}

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run():
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as pw:
            exe = os.environ.get('TOOLBENCH_CHROMIUM_PATH')
            browser = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
            tested = 0
            for width in (320, 390, 1280):
                page = browser.new_page(viewport={'width': width, 'height': 900})
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                for tool, (selector, value, expected) in TOOLS.items():
                    errors.clear()
                    page.goto(url + '/' + tool + '/')
                    guide = page.locator('#tb-gear-guide')
                    assert guide.is_visible(), (tool, width, 'default guide missing')
                    assert guide.locator('a,button,iframe').count() == 0, tool
                    assert guide.evaluate('(el) => el.parentElement.lastElementChild === el'), tool
                    before = guide.inner_text()
                    field = page.locator(selector)
                    if tool == '3d-print-cost':
                        price = page.locator('#priceHero').inner_text()
                        field.select_option(value)
                        assert page.locator('#priceHero').inner_text() == price
                    elif tool == 'seller-fee':
                        page.locator('label').filter(has=field).click(timeout=3500)
                    elif tool == 'generator-watts':
                        field.check(timeout=3500)
                    else:
                        field.fill(value)
                    after = guide.inner_text()
                    assert before != after and expected in after, (tool, before, after)
                    sizing = guide.evaluate('(el) => [document.documentElement.scrollWidth, innerWidth, el.scrollWidth, el.clientWidth]')
                    assert sizing[0] <= sizing[1] and sizing[2] <= sizing[3]+1, (tool,width,sizing)
                    if tool in INVALID:
                        if INVALID[tool]:
                            inp, v = INVALID[tool]
                            page.locator(inp).fill(v)
                        else:
                            page.locator('#genPresets input:checked').evaluate_all(
                                "(els) => els.forEach(e => {e.checked=false; e.dispatchEvent(new Event('change', {bubbles:true}));})")
                        assert guide.is_hidden(), (tool,width,'stale guide')
                        assert page.locator('#tb-gear-spec').text_content() == '', (tool,width,'stale specs')
                    assert not errors, (tool,width,errors)
                    tested += 1
                page.close()
            print(f'PASS {tested} guide page/viewport combinations at 320, 390 and 1280 px')
            browser.close()
        server.shutdown()

if __name__ == '__main__':
    run()
