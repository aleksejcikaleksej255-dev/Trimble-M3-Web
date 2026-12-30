"""Verify corrupt F07/F08 journal recovery on a COPY of an authentic authorized QA checkpoint.
Usage: CHROMIUM=/path/to/chrome python3 tests/career-levels-recovery-ui.py F07 after-F06.json
For F08 supply after-F07 (including the completed real M3 service). No GPU or new observations.
"""
import json,sys,threading,os
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit,unquote,quote
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];mission=sys.argv[1]
assert mission in ('F07','F08')
src=json.loads(Path(sys.argv[2]).read_text());o=src['origins'][0]
proj=next(json.loads(i['value']) for i in o['localStorage'] if i['name'].startswith('geo.career.v1.project.'))
pid=proj['projectId'];k='geolab.ec1114.career.'+quote(pid)+'.'+mission
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  suffix=unquote(urlsplit(path).path).removeprefix('/Trimble-M3-Web/').lstrip('/')
  source=repo
  path=(source/suffix).resolve();return str(path) if path.is_relative_to(source.resolve()) else str(source/'404')
serv=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=serv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{serv.server_port}'
for s in src['origins']:s['origin']=origin
o['localStorage']=[i for i in o['localStorage'] if i['name']!=k]+[{'name':k,'value':'CORRUPT TEST ONLY'}]
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote'])
 ctx=br.new_context(storage_state=src);p=ctx.new_page();errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto(origin+'/Trimble-M3-Web/field/later-career/'+mission.lower()+'/index.html?careerProject='+pid+'&level=training',wait_until='domcontentloaded')
 assert p.evaluate('async ([p,m])=>await GeoCareer.canEnterLate(p,m)',[pid,mission]),'Prerequisite gate not authentic'
 p.get_by_role('link',name='Вернуться в карьеру').wait_for(timeout=20000);assert not errors,errors
 assert 'Данные не изменены' in p.locator('#msg').inner_text();print(mission,'corrupt journal: visible explanation and return')
 assert p.evaluate('k=>localStorage.getItem(k)',k)=='CORRUPT TEST ONLY'
 assert p.evaluate('([p,m])=>!GeoCareer.snapshot(p).lateReceipts[m]',[pid,mission]);ctx.close()
 br.close()
serv.shutdown()
