"""Run from the web repository with Playwright and Chromium installed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
handler = partial(SimpleHTTPRequestHandler, directory=str(root.parent))
with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(f'http://127.0.0.1:{server.server_port}/{root.name}/field/career/index.html')
    assert page.input_value('#cuFlight') == 'off'
    page.select_option('#cuQuality', 'high')
    page.reload()
    assert page.input_value('#cuQuality') == 'high'
    page.locator('[data-mode=training]').tap()
    page.wait_for_selector('#cuBtnEnterInstrument:visible')
    assert page.evaluate('window.__GeoLabUnified.getState().dispatchCount') == 1
    assert page.locator('#cuWorldFrame').get_attribute('src') is None
    assert page.locator('#cuBtnWorld').is_visible()
    assert not errors, errors
    print('PASS first assignment without loading the world')
    browser.close()
    server.shutdown()
