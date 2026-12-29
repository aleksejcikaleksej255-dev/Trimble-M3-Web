"""Regression: terminal renderer failure cannot be hidden by late asset progress.
Run with CHROMIUM_PATH=/path/to/chrome python3 tests/career-world-error-ui.py.
The tiny test iframe is a deliberate failure fixture, not a real scene or an acceptance test.
"""
import os
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        return super().translate_path(path.removeprefix('/Trimble-M3-Web'))
    def log_message(self,*args):
        pass

server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
fixture="""<!doctype html><script>window.addEventListener('message',e=>{if(e.data?.type==='field:prime'){parent.postMessage({type:'field:failure',message:'WebGL2 unavailable'},location.origin);setTimeout(()=>parent.postMessage({type:'field:progress',completed:30,total:30},location.origin),200);}});parent.postMessage({type:'field:ready'},location.origin);</script>"""
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
        page=browser.new_page(viewport={'width':960,'height':640})
        page.route('**/world/preview/index.html*',lambda route:route.fulfill(status=200,content_type='text/html',body=fixture))
        page.goto(f'http://127.0.0.1:{server.server_port}/Trimble-M3-Web/field/career/index.html',wait_until='domcontentloaded')
        page.locator('[data-mode=training]').click()
        page.wait_for_timeout(1200)
        assert 'WebGL 2' in page.locator('#cuLoaderText').inner_text()
        assert page.locator('#retryScene').is_visible()
        browser.close()
        print('PASS: terminal error retained despite late progress.')
finally:
    server.shutdown()
