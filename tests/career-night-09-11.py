"""Scoped Chromium regression: production entry/real storage gates and active E04/E06 report components.
Does not impersonate a device or generate observations; not a 1–20 playthrough.
CHROMIUM=/path/to/chrome python tests/career-night-09-11.py
"""
from functools import partial
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json, mimetypes, os
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
class Files(BaseHTTPRequestHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/blank':
            data, kind = b'<!doctype html><body></body>', 'text/html'
        elif path.startswith('/Trimble-M3-Web/'):
            f = (root / path.removeprefix('/Trimble-M3-Web/')).resolve()
            if root not in f.parents or not f.is_file(): self.send_error(404); return
            data, kind = f.read_bytes(), mimetypes.guess_type(str(f))[0] or 'application/octet-stream'
        else:
            self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',kind);self.end_headers();self.wfile.write(data)
    def log_message(self, *args): pass

def run():
    server = ThreadingHTTPServer(('127.0.0.1', 0),Files)
    Thread(target=server.serve_forever,daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    field = origin + '/Trimble-M3-Web/field'
    with sync_playwright() as driver:
        launch = dict(headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote'])
        if os.environ.get('CHROMIUM'): launch['executable_path']=os.environ['CHROMIUM']
        browser=driver.chromium.launch(**launch)
        result = []
        for mode in ('training','practice','pro'):
            ctx=browser.new_context()
            p=ctx.new_page()
            errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
            for mission in ('E04','E06','F06'):
                path=f'{field}/later-career/production/{mission.lower()}.html'
                p.goto(f'{path}?careerProject=missing-checkpoint&level={mode}')
                a=p.get_by_role('link',name='Вернуться в карьеру'); a.wait_for(timeout=5000)
                assert a.get_attribute('href') == field+'/career/'
                assert 'не найден' in p.locator('#msg').inner_text()
                assert p.evaluate('Object.keys(localStorage).filter(k=>k.startsWith("geo.career.v1.project.")).length') == (0 if mission=='E04' else result[-1]['projectCount'])
                pid=p.evaluate('(mode)=>window.GeoCareer.create({name:"Regression gate",mode}).projectId',mode)
                p.goto(f'{path}?careerProject={pid}&level={mode}')
                a=p.get_by_role('link',name='Вернуться в карьеру');a.wait_for(timeout=5000)
                assert 'Сначала завершите' in p.locator('#msg').inner_text() and pid in a.get_attribute('href')
                assert p.evaluate('(id)=>window.GeoCareer.snapshot(id).missionId',pid)=='F01'
                result.append({'mission':mission,'mode':mode,'staleAndLockedReturn':True,'projectCount':p.evaluate('Object.keys(localStorage).filter(k=>k.startsWith("geo.career.v1.project.")).length')})
            assert not errors, errors
            ctx.close()
        p=browser.new_page();p.goto(origin+'/blank')
        for mission in ('E04','E06'):
            # Unit scope: real runtime rejects an empty journal. No native observation callbacks are invoked.
            props=p.evaluate("""async ([base,id])=>{
                const url=base+'/later-career/'+id.toLowerCase()+'/';
                const {createRuntime,mountTaskSheet}=await import(url+'runtime-adapter.mjs');
                const [catalog,manifest]=await Promise.all(['catalog','manifest'].map(k=>fetch(url+k+'.json').then(r=>r.json())));
                const unavailable=()=>{throw Error('No native observations in report-form test')}, nothing=()=>{};
                const renderer={setScene:nothing,setStation:nothing,setPhysicalMarks:nothing,setPartnerPose:nothing,animatePartner:unavailable,setTrafficStopped:nothing,currentOpticalRay:unavailable,showReceipt:unavailable};
                const native={openInstrument:nothing,setStation:nothing,clearPendingMeasurement:nothing,onManualObservation:()=>nothing};
                const runtime=createRuntime({missionId:id,projectId:'draft-check-'+id,storage:localStorage,renderer,native,manifest,catalog,onAccepted:unavailable});
                runtime.selectStation(id==='E06'?'LS1':'S1');mountTaskSheet(document.body,runtime);
                const form=document.querySelector('form'),status=document.querySelector('.g1114-status');
                for(const input of form.querySelectorAll('input'))input.value=(input.type==='number'?'99.5':'NOT_A_SURVEY');
                const before=JSON.stringify(Object.fromEntries(new FormData(form)));
                form.requestSubmit();
                return {preserved:before===JSON.stringify(Object.fromEntries(new FormData(form))),status:status.textContent,observations:runtime.getState().observations.length,accepted:runtime.getState().accepted};
            }""",[field,mission])
            assert props['preserved'] and not props['accepted'] and props['observations']==0 and props['status'],props
            result.append({'mission':mission,'rejection':props})
        browser.close()
    server.shutdown();print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=='__main__':run()
