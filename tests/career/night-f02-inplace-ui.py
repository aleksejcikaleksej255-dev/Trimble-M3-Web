"""Read-only original checkpoint: verify the real F01-to-F02 in-place handoff.
Usage: CHROMIUM=/path/to/browser python3 tests/career/night-f02-inplace-ui.py private-f01-before-acceptance.json
Requires five genuine F01 observations and no F01 acceptance; browser gets a copy.
No FPS claim or fabricated readings. Does not publish any private checkpoint.
"""
import json,sys,threading,functools,http.server,pathlib,time,os
from urllib.parse import quote,urlsplit
from playwright.sync_api import sync_playwright
repo=pathlib.Path(__file__).resolve().parents[2];storage=json.loads(pathlib.Path(sys.argv[1]).read_text());o=storage['origins'][0];p=json.loads(next(i['value'] for i in o['localStorage'] if i['name'].startswith('geo.career.v1.project.')));pid=p['projectId'];origin=o['origin']
# Serve the exact same-origin saved career, through the actual play.html entry.
class Handler(http.server.SimpleHTTPRequestHandler):
 def translate_path(self,path):
  from urllib.parse import unquote
  target=(repo/unquote(urlsplit(path).path).removeprefix('/Trimble-M3-Web/').lstrip('/')).resolve()
  return str(target if target.is_relative_to(repo) else repo/'404')
 def do_GET(self):
  if urlsplit(self.path).path=='/test.html':
   b=('<html><body style="margin:0"><iframe style="width:100%;height:100vh;border:0" src="/Trimble-M3-Web/field/play.html?rev=station3&amp;mission=F01&amp;project='+quote(pid)+'&amp;careerProject='+quote(pid)+'&amp;level=training"></iframe></body></html>').encode();self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b);return
  super().do_GET()
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',urlsplit(origin).port),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote'])
 ctx=br.new_context(storage_state=storage,viewport={'width':840,'height':650},device_scale_factor=.45,reduced_motion='reduce')
 pg=ctx.new_page();pg.set_default_timeout(120000);pg.on('crash',lambda *e:print('CRASH',flush=True));pg.on('pageerror',lambda e:print('PAGE ERROR',str(e)[:160],flush=True));pg.goto(origin+'/test.html',wait_until='domcontentloaded');
 for _ in range(300):
  pf=next((f for f in pg.frames if 'play.html' in f.url),None)
  if pf:break
  pg.wait_for_timeout(500)
 assert pf;pf.wait_for_function('()=>!!window.GeoCareerSite3D?.ready && !!window.GeoCareer',timeout=180000)
 def site():return pf.evaluate('()=>GeoCareerSite3D.getF02Info()')
 def state():return pf.evaluate('p=>GeoCareer.snapshot(p)',pid)
 def poll(fn,desc,t=180):
  end=time.monotonic()+t
  while time.monotonic()<end:
   x=fn()
   if x:return x
   pg.wait_for_timeout(500)
  raise TimeoutError(desc)
 old=pf.evaluate('performance.timeOrigin'); print('initial',site(),state()['missionId'],state()['attempt']['accepted'],len(state()['attempt']['observations']),flush=True);assert not site()['loaded'] and not state()['attempt']['accepted'] and len(state()['attempt']['observations'])==5
 print('Pre-acceptance verified, five previously measured rows; F02 not loaded',flush=True)
 def form():
  if pf.locator('dialog.cs-guided-decision[open]').count():return True
  g=pf.locator('.cs-guided-action:visible');
  if g.count() and g.first.is_enabled() and 'результат' in g.first.inner_text().lower():g.first.evaluate('b=>b.click()')
  return False
 poll(form,'F01 review')
 pf.select_option('#decision','hold');pf.select_option('#sheet','B');pf.select_option('#support','K1,K2,K4');pf.fill('#reason','K3 отклоняется более чем на 15 мм с обеих станций; в качестве опоры исключить.');pf.locator('#submit').evaluate('b=>b.click()');poll(lambda:state()['attempt']['accepted'],'F01 acceptance'); print('F01 accepted in place',flush=True)
 def nextbtn():
  for css in ['#goF02FromResult:visible','#openF02:visible']:
   loc=pf.locator(css)
   if loc.count() and loc.first.is_enabled():loc.first.evaluate('b=>b.click()')
  return site()['loaded']
 poll(nextbtn,'F02 lazy model mount',210);print('F02 models loaded',site(),flush=True);assert pf.evaluate('performance.timeOrigin')==old
 def snap():
  g=pf.locator('.cs-guided-action:visible'); bb=pf.locator('dialog[data-qa-instrument-dialog="F02"][open]')
  if not bb.count() and g.count() and g.first.is_enabled() and 'прибор' in g.first.inner_text().lower():g.first.evaluate('b=>b.click()')
  return pf.evaluate("""()=>{const s=GeoCareerSite3D?.getFrozenF02Optics?.();return s?{id:s.stationId,targets:s.targetPlacements.map(p=>p.targetId),draws:s.draws.length}:null}""")
 z=poll(snap,'F02 frozen optics S1',210);assert z['id']=='S1' and set(z['targets'])=={'A','B'} and z['draws']>0;assert pf.evaluate('performance.timeOrigin')==old
 print('LIVE F01→F02 HANDOFF WITHOUT RELOAD',z,flush=True)
 br.close()
server.shutdown()
