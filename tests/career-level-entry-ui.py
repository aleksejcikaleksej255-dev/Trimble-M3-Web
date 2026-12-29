"""Small browser regression: public locked entry points, not a mission completion.
Run: CHROMIUM_PATH=/path/to/chrome python3 tests/career-level-entry-ui.py
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        return super().translate_path(path.removeprefix('/Trimble-M3-Web'))
    def log_message(self, fmt, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
site = f'http://127.0.0.1:{server.server_port}/Trimble-M3-Web/field'
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage'])
        page = browser.new_page()
        page.goto(site + '/later-career/production/f07.html')
        assert page.get_by_role('link', name='Вернуться в карьеру').is_visible()
        for mode in ('training', 'practice', 'pro'):
            project = page.evaluate('mode => GeoCareer.create({name:"QA",mode}).projectId', mode)
            for mission in ('f07', 'f08'):
                for pid,reason in [('unknown-project','сохранённый проект'),(project,'Сначала завершите')]:
                    page.goto(f'{site}/later-career/production/{mission}.html?careerProject={pid}&level={mode}')
                    link = page.get_by_role('link', name='Вернуться в карьеру')
                    link.wait_for()
                    assert reason in page.locator('#msg').inner_text()
                    assert urlsplit(link.evaluate('a=>a.href')).path=='/Trimble-M3-Web/field/career/index.html'
                    assert page.locator('iframe').get_attribute('src') in ('',None)
                assert not page.evaluate('pid=>Object.keys(GeoCareer.snapshot(pid).lateReceipts||{}).length',project)
        browser.close()
        print('PASS: missing, stale and legitimately locked links, 2 missions x 3 modes; no fake save or measurements.')
finally:
    server.shutdown()
