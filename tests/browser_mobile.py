#!/usr/bin/env python3
"""Responsive checks for every page at phone and tablet widths.

Checks horizontal overflow (document and body), console/page errors, NaN or
Infinity text in the rendered results, that the Tools disclosure opens with its
links actually on top of the page (not clipped inside the scrolling nav), that
a menu link can be clicked through to its page, and that the theme toggle works.
"""
import argparse
import http.server
import os
import pathlib
import socketserver
import sys
import threading
import functools

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = [''] + [p.name for p in sorted(ROOT.iterdir())
                if p.is_dir() and (p / 'index.html').exists()
                and p.name not in ('tests', 'assets', 'downloads')]
WIDTHS = (320, 360, 375, 390, 430, 768)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(width, browser_name, executable_path):
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(ROOT)))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    extra_libs = os.environ.get('TOOLBENCH_LIBRARY_PATH')
    if extra_libs:
        os.environ['LD_LIBRARY_PATH'] = extra_libs + os.pathsep + os.environ.get('LD_LIBRARY_PATH', '')
    fails, rows = [], []
    with sync_playwright() as pw:
        options = {'executable_path': executable_path} if executable_path else {}
        browser = getattr(pw, browser_name).launch(**options)
        page = browser.new_page(viewport={'width': width, 'height': 1024 if width >= 768 else 844}, device_scale_factor=1)
        errors = []
        page.on('console', lambda m: errors.append(('console', m.type, m.text)) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        for name in PAGES:
            path = '/' + (name + '/' if name else '')
            errors.clear()
            page.goto(f'http://127.0.0.1:{port}{path}', wait_until='load')
            page.wait_for_timeout(120)
            dims = page.evaluate('''() => ({
                inner: window.innerWidth,
                doc: document.documentElement.scrollWidth,
                body: document.body ? document.body.scrollWidth : 0,
                bad: (document.body ? document.body.innerText : '').match(/\\b(?:NaN|Infinity)\\b/g) || []
            })''')
            over = max(dims['doc'], dims['body']) - dims['inner']
            menu_open = menu_hit = None
            try:
                page.locator('details.nav-tools summary').first.click(timeout=1500)
                page.wait_for_timeout(80)
                state = page.evaluate('''() => {
                    const d = document.querySelector('details.nav-tools');
                    const p = d && d.querySelector('.nav-tools-panel');
                    if (!d || !p) return {open: null};
                    const a = p.querySelector('a');
                    const r = a.getBoundingClientRect();
                    const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                    return {open: d.open, hit: !!el && (el === a || a.contains(el) || el.contains(a)),
                            top: r.y, bottom: r.bottom, vh: window.innerHeight};
                }''')
                menu_open = state.get('open')
                menu_hit = state.get('hit')
                if state.get('open'):
                    over = max(over, page.evaluate('document.documentElement.scrollWidth') - dims['inner'])
                    page.keyboard.press('Escape')
            except Exception as e:
                menu_hit = 'click failed: ' + str(e)[:80]
            rows.append((name or 'home', dims['inner'], max(dims['doc'], dims['body']), over,
                         len(dims['bad']), len(errors), menu_open, menu_hit))
            if over > 0:
                fails.append(f'{name or "home"}: horizontal overflow {over}px')
            if dims['bad']:
                fails.append(f'{name or "home"}: text has {set(dims["bad"])}')
            if errors:
                fails.append(f'{name or "home"}: console/page errors {errors[:3]}')
            if menu_open is not True:
                fails.append(f'{name or "home"}: Tools menu did not open')
            if menu_hit is not True:
                fails.append(f'{name or "home"}: Tools menu link is clipped/covered ({menu_hit})')
        # menu click-through and theme toggle on the hub
        page.goto(f'http://127.0.0.1:{port}/', wait_until='load')
        page.locator('details.nav-tools summary').click()
        page.locator('.nav-tools-panel a', has_text='Concrete').click()
        page.wait_for_timeout(350)
        if '/concrete/' not in page.url:
            fails.append('menu click did not navigate to /concrete/')
        page.goto(f'http://127.0.0.1:{port}/', wait_until='load')
        before = page.evaluate("document.documentElement.getAttribute('data-theme')")
        page.locator('.theme-toggle').click()
        page.wait_for_timeout(100)
        after = page.evaluate("document.documentElement.getAttribute('data-theme')")
        if before == after:
            fails.append('theme toggle did not change the theme')
        browser.close()
    httpd.shutdown()
    print('page                     inner  doc over bad err menu hit')
    for r in rows:
        print(f'{r[0]:24} {r[1]:5} {r[2]:4} {r[3]:4} {r[4]:4} {r[5]:3} {str(r[6]):5} {r[7]}')
    print()
    if fails:
        print(f'FAIL {browser_name} at {width}px')
        for f in fails:
            print(' -', f)
        return False
    print(f'PASS {len(rows)} pages ({browser_name}, {width}px): no overflow, no NaN/Infinity, no console errors, '
          f'Tools menu opens and is clickable on every page')
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', choices=('chromium', 'webkit', 'firefox'), default='chromium')
    parser.add_argument('--width', action='append', type=int, help='Repeat to select widths; default: phone and tablet widths')
    parser.add_argument('--executable-path', help='Optional installed browser binary')
    args = parser.parse_args()
    executable = args.executable_path or (os.environ.get('TOOLBENCH_CHROMIUM_PATH') if args.browser == 'chromium' else None)
    results = [check(width, args.browser, executable) for width in (args.width or WIDTHS)]
    if not all(results):
        sys.exit(1)


if __name__ == '__main__':
    main()
