"""Regression for cold F06 entry, using a real unmodified after-E06 storage_state.
Usage: CHROMIUM=/path/to/browser python tests/career-f06-ready-ui.py checkpoint.json
This is deliberately a DOM-only test; it does not play or accept the mission.
"""
import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class HTTP(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def translate_path(self,path):
        return str(ROOT/unquote(urlsplit(path).path).removeprefix('/Trimble-M3-Web/'))
    def end_headers(self):
        self.send_header('Cache-Control','no-store');super().end_headers()

def run(checkpoint):
    storage=json.loads(Path(checkpoint).read_text())
    project=next(json.loads(i['value']) for o in storage['origins'] for i in o['localStorage'] if i['name'].startswith('geo.career.v1.project.'))
    pid=project['projectId']
    assert 'E06' in project['lateReceipts'] and 'F06' not in project['lateReceipts'],'Use a genuine after-E06 checkpoint'
    server=ThreadingHTTPServer(('127.0.0.1',0),HTTP)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    for item in storage['origins']: item['origin']=origin
    key='geolab.ec1114.career.'+pid+'.F06'
    with sync_playwright() as pw:
        launch={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']}
        if os.environ.get('CHROMIUM'): launch['executable_path']=os.environ['CHROMIUM']
        browser=pw.chromium.launch(**launch)
        for broken in (False,True):
            copied=json.loads(json.dumps(storage));items=copied['origins'][0]['localStorage']
            items[:]=[i for i in items if i['name']!=key]
            if broken: items.append({'name':key,'value':'CORRUPT TEST ONLY'})
            page=browser.new_context(storage_state=copied).new_page()
            errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
            def volume(route):
                # Before the module is evaluated, only the disabled boot state is visible.
                assert page.locator('#go').is_disabled()
                assert page.locator('#msg').get_attribute('aria-busy')=='true'
                assert not page.evaluate("Boolean(document.getElementById('go').onclick)")
                assert page.locator('#msg').inner_text()=='Проверяем исходную поверхность F03'
                route.continue_()
            page.route('**/later-career/f06/volume.mjs',volume)
            page.goto(origin+'/Trimble-M3-Web/field/later-career/f06/index.html?careerProject='+pid+'&level=training',wait_until='domcontentloaded',timeout=90000)
            page.wait_for_function("document.getElementById('msg')?.getAttribute('aria-busy')==='false'",timeout=90000)
            if broken:
                assert page.locator('#go').is_disabled()
                assert page.get_by_role('link',name='Вернуться в карьеру').count()==1
                assert 'Сохранение не изменено' in page.locator('#msg').inner_text()
                assert page.evaluate("k=>localStorage.getItem(k)",key)=='CORRUPT TEST ONLY'
                print('Corrupt isolated journal rejected with return link; no data overwritten.')
            else:
                assert page.locator('#go').is_enabled()
                assert page.evaluate("Boolean(document.getElementById('go').onclick)")
                assert page.locator('#msg').inner_text()=='Проезд занят · выберите безопасную установку'
                assert page.evaluate("p=>GeoCareer.snapshot(p).lateReceipts.F06??null",pid) is None
                print('Early disabled / after handler active, no false F06 acceptance.')
            assert not errors,errors
            page.context.close()
        browser.close()
    server.shutdown()
if __name__=='__main__': run(sys.argv[1])
