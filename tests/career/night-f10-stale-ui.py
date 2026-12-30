"""Check a real pre-acceptance F10 mark binding: stale instrument cannot receive input.
Usage: CHROMIUM=/path/to/browser python3 tests/career/night-f10-stale-ui.py private-report-checkpoint.json
Optionally pass --baseline /path/to/old/f10-career.mjs for the original A/B.
Read-only original checkpoint; browser gets an isolated copy. No new receipts.
"""
import argparse,json,os,threading,re
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,unquote,quote
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('checkpoint',type=Path);parser.add_argument('--baseline',type=Path);a=parser.parse_args()
repo=Path(__file__).resolve().parents[2]
class Handler(SimpleHTTPRequestHandler):
 def translate_path(self,u):
  p=unquote(urlsplit(u).path).removeprefix('/Trimble-M3-Web/').lstrip('/')
  if self.server.before and p=='field/native1821/f10-career.mjs':return str(a.baseline.resolve())
  dest=(repo/p).resolve()
  return str(dest if dest.is_relative_to(repo) else repo/'404')
 def log_message(self,*a):pass
s=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=s.serve_forever,daemon=True).start()
state=json.loads(a.checkpoint.read_text());origin='http://127.0.0.1:'+str(s.server_port)
for item in state['origins']:item['origin']=origin
project=next(json.loads(i['value']) for item in state['origins'] for i in item['localStorage'] if i['name'].startswith('geo.career.v1.project.'))
pid=project['projectId'];assert not project.get('lateReceipts',{}).get('F10'),'Use actual F10 pre-acceptance mark binding, not a passed mission'
with sync_playwright() as pw:
 opts=dict(headless=True,args=['--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-zygote'])
 if os.environ.get('CHROMIUM'):opts['executable_path']=os.environ['CHROMIUM']
 br=pw.chromium.launch(**opts)
 for original in ([True,False] if a.baseline else [False]):
  s.before=original
  ctx=br.new_context(storage_state=state);pg=ctx.new_page()
  pg.goto(origin+'/Trimble-M3-Web/field/native1821/f10.html?careerProject='+quote(pid)+'&level=training',wait_until='domcontentloaded')
  b=pg.get_by_role('button',name=re.compile('^Закрепить P'));b.wait_for(timeout=60000)
  fr=pg.locator('#n18Frame');observed=fr.evaluate("f=>{const r=f.getBoundingClientRect();return {inert:f.inert,receivesInput:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===f}}")
  assert observed==dict(inert=not original,receivesInput=original),observed
  assert b.is_enabled() and pg.get_by_role('button',name='Переместить веху',exact=True).is_enabled()
  pg.locator('details summary').click();assert 'проект E, N' in pg.locator('details').inner_text()
  assert not pg.evaluate('(p)=>Boolean(GeoCareer.snapshot(p).lateReceipts?.F10)',pid)
  print('baseline' if original else 'fixed',observed,'real measured mark and placement controls usable; no receipt mutation',flush=True)
  ctx.close()
 br.close()
s.shutdown()
