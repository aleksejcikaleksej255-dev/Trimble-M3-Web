"""Resume a *real*, same-origin after-F06 career checkpoint; verify 12–14 up to the U02 dispatch.
Usage: python3 night-real-chain-12-14.py INPUT.json --out /private/career-qa --chromium /tmp/chromium
Only input = Playwright storage_state. Will reuse out/progress.json on restart; never edit its contents.
Defaults to the full stock scene. Requires Playwright plus WebGL2-capable Chromium. Never publishes.
"""
import argparse, contextlib, functools, hashlib, http.server, json, math, os, re, tempfile, threading, time
from pathlib import Path
from urllib.parse import quote, urlsplit
from playwright.sync_api import sync_playwright

def opt():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('checkpoint',type=Path);p.add_argument('--out',type=Path,required=True)
 p.add_argument('--repo',type=Path,default=Path(__file__).resolve().parents[2]);p.add_argument('--project')
 p.add_argument('--chromium',default=os.getenv('CHROMIUM_PATH'));p.add_argument('--software-gl',action='store_true',help='Use SwiftShader; never report laptop FPS.')
 p.add_argument('--preflight-only',action='store_true',help='Verify trusted predecessor via genuine core checks; no player action.')
 return p.parse_args()
def checkpoint(path,requested=None,*,fresh=False):
 data=json.loads(path.read_text());candidates=[]
 for o in data.get('origins',[]):
  for it in o.get('localStorage',[]):
   if not it['name'].startswith('geo.career.v1.project.'):continue
   p=json.loads(it['value']);pid=p.get('projectId')
   if (not requested or pid==requested) and pid and 'F06' in (p.get('lateReceipts') or {}):
    if fresh and any(mid in p['lateReceipts'] for mid in ['F07','F08','U01','U02']):
     raise ValueError('Input already includes a later receipt; provide the genuine after-F06 original, not an already completed career.')
    if fresh and any(v['name']=='geolab.ec1114.career.'+quote(pid,safe='')+'.F07' and json.loads(v['value']) for v in o['localStorage']):
     raise ValueError('F07 already has observations in the input; the unchanged after-F06 starting checkpoint is required.')
    candidates.append((o['origin'],pid,p.get('mode')))
 if len(candidates)!=1:raise ValueError('Need exactly one authentic project with an F06 receipt. Use --project if necessary.')
 origin,pid,mode=candidates[0];u=urlsplit(origin)
 if u.scheme!='http' or u.hostname not in ['localhost','127.0.0.1'] or not u.port:raise ValueError('Need an original loopback HTTP checkpoint with a port; refusing to rewrite origin or attach another origin’s data.')
 return origin,pid,mode
@contextlib.contextmanager
def serve(repo,origin):
 # Preserve the exact checkpoint origin, route prefix and local browser storage scope.
 with tempfile.TemporaryDirectory() as d:
  (Path(d)/'Trimble-M3-Web').symlink_to(repo.resolve(),target_is_directory=True)
  class Quiet(http.server.SimpleHTTPRequestHandler):
   def log_message(self,*a):pass
  server=http.server.ThreadingHTTPServer(('127.0.0.1',urlsplit(origin).port),functools.partial(Quiet,directory=d))
  threading.Thread(target=server.serve_forever,daemon=True).start()
  try:yield
  finally:server.shutdown();server.server_close()
def log(*a):print(*a,flush=True)
def frame(p,fragment,timeout=140):
 deadline=time.monotonic()+timeout
 while time.monotonic()<deadline:
  for f in p.frames:
   if fragment in f.url:return f
  p.wait_for_timeout(200)
 raise TimeoutError('No live frame for '+fragment)
def press(loc):loc.first.evaluate('e=>e.click()')
def click(f,name,exact=True):press(f.get_by_role('button',name=name,exact=exact))
def wait(p,fn,what,timeout=140):
 deadline=time.monotonic()+timeout
 while time.monotonic()<deadline:
  if fn():return
  p.wait_for_timeout(250)
 raise TimeoutError(what)
def angular(o,v):
 east,north,z=[b-a for a,b in zip(o,v)];dist=math.hypot(east,north,z)
 return math.degrees(math.atan2(east,north))%360,math.degrees(math.acos(z/dist)),dist
def drag(p,x,y,dx,dy):
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+dx,y+dy,steps=1);p.mouse.up()
def south(p,sf,station,pt,count,want):
 sf.wait_for_selector('#dlFire',state='visible');sf.wait_for_function("()=>document.getElementById('dlLocation')?.textContent.includes('Котлован')",timeout=120000)
 lcd=sf.locator('#dlReading')
 if 'выключ' in lcd.inner_text().lower():press(sf.locator('#dlFire'))
 az,_,_=angular(station,pt);d=math.dist(station[:2],pt[:2])
 sf.locator('#dlFocus').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",str(round(d,1)))
 view=sf.locator('#dlOverview');b=view.bounding_box();w,h=view.evaluate('e=>[e.clientWidth,e.clientHeight]')
 x,y=b['x']+b['width']/2,b['y']+b['height']/2;factor=max(math.tan(math.radians(19.5)),min(.86,math.tan(.475)/(w/h)))
 for _ in range(14):
  old=float(re.search(r'-?\d+(?:\.\d+)?',sf.locator('#dlBearing').text_content())[0]);delta=(az-old+540)%360-180
  if abs(delta)<.08:break
  dx=-math.tan(math.radians(max(-45,min(delta,45))))*h*b['width']/(2*factor*w);drag(p,x,y,max(3-x,min(dx,p.viewport_size['width']-x-3)),0)
 for attempt in range(6):
  if re.search(r'No reading|^(Rod|PN):',lcd.inner_text(),re.I):press(sf.locator('#dlPanel [data-dlkey="ENT"]'))
  press(sf.locator('#dlFire'))
  for _ in range(10):
   if count()==want:return
   p.wait_for_timeout(250)
  if attempt>=2:press(sf.locator('#dlRight' if attempt==2 else '#dlLeft'))
 raise AssertionError('No native decoded observation; '+lcd.inner_text())
def focus(p,f,o,pt):
 ha,va,dist=angular(o,pt)
 def knob(css,dx,dy):
  b=f.locator(css).bounding_box();drag(p,b['x']+b['width']/2,b['y']+b['height']/2,dx,dy)
 for _ in range(5):
  cf=float(re.search(r'\d+[.,]\d+',f.locator('#nfFocusDial').text_content())[0].replace(',','.'))
  if abs(dist-cf)<.25:break
  knob('#nfFocusDial',(dist-cf)/(.08 if cf<6 else .25 if cf<20 else .60),0)
 for _ in range(12):
  screen=f.evaluate("""()=>[...document.querySelectorAll('canvas[aria-label]')].filter(e=>e.offsetWidth&&e.offsetHeight).map(e=>e.getAttribute('aria-label')).join(' ')""")
  def angle(key):
   m=re.search(key+r':\s*(\d+)°(\d+)′(\d+(?:\.\d+)?)″',screen)
   if not m:raise AssertionError('FOCUS is not in measurement mode')
   a,b,c=map(float,m.groups());return a+b/60+c/3600
  dh,dv=(ha-angle('ГК')+540)%360-180,va-angle('ВК')
  if max(abs(dh),abs(dv))<.035:return
  css='#nfEye' if max(abs(dh),abs(dv))>.4 else '#nfLens';w=f.locator(css).evaluate('n=>n.clientWidth');k=(46 if css=='#nfEye' else 1+20/60)/w
  knob(css,max(-.8*w,min(.8*w,-dh/k)),max(-.32*w,min(.32*w,-dv/k)))
 raise AssertionError('Manual FOCUS steering did not converge')

class Run:
 def __init__(self,p,ctx,folder,pid,mode,origin,repo,src):
  self.p,self.ctx,self.folder,self.pid,self.mode,self.base=p,ctx,folder,pid,mode,origin+'/Trimble-M3-Web/field'
  self.layout=json.loads((repo/'field/later-career/f07/layout-data.mjs').read_text().split('export const LAYOUT=')[1].strip().rstrip(';'))
  self.src=src;self.p.set_default_timeout(120000)
 def save(self):
  tmp=self.folder/'progress-tmp.json';self.ctx.storage_state(path=str(tmp));tmp.chmod(0o600);tmp.replace(self.folder/'progress.json')
 def current(self):return self.p.evaluate('()=>window.__GeoLabUnified?.getState().curMissionId')
 def start(self):
  self.p.goto(self.base+'/career/index.html?careerProject='+quote(self.pid)+'&level='+quote(self.mode),wait_until='domcontentloaded')
  self.p.wait_for_function('!!window.GeoCareer?.canEnterLate && !!window.__GeoLabUnified')
  assert self.p.evaluate("pid=>window.GeoCareer.canEnterLate(pid,'F07')",self.pid),'Genuine prerequisite chain did not pass production validation'
 def resume(self):
  self.p.locator('#cuBtnResume').wait_for();press(self.p.locator('#cuBtnResume'))
  self.p.wait_for_function("()=>['F07','F08','U01','U02'].includes(window.__GeoLabUnified?.getState().curMissionId)",timeout=120000)
 def enter(self,mid,frag):
  assert self.current()==mid
  button=self.p.locator('#cuBtnEnterInstrument')
  for _ in range(350):
   if button.is_visible():break
   skip=self.p.locator('#cuBtnSkipFly')
   if skip.is_visible():press(skip)
   self.p.wait_for_timeout(400)
  button.wait_for();press(button)
  return frame(self.p,frag)
 def advance(self,mid):
  self.p.wait_for_function("mid=>window.__GeoLabUnified?.getState().curMissionId===mid",arg=mid,timeout=180000)
  assert self.p.evaluate('(a)=>GeoCareer.canEnterLate(a.pid,a.mid)',{'pid':self.pid,'mid':mid})
  self.save();log('Genuine next mission',mid)
 def f07(self):
  ef=self.enter('F07','/f07/index.html');g=self.layout['F07']
  ef.wait_for_function("()=>document.querySelector('#work button, #work form')||document.querySelector('iframe')?.src.includes('trimble-service')")
  def lines():return [s for s in ef.locator('#log').text_content().splitlines() if re.match(r'^[AB][1-6]\s',s)]
  n=0
  for route,stations in [('A',g['routeA']),('B',g['routeB'])]:
   permit=ef.get_by_role('button',name='Принять допуск · ход '+route); 
   if permit.count():press(permit)
   for st in stations:
    su=g['setups'][st]
    for label,key in [('A','a'),('B','b')]:
     n+=1
     if len(lines())>=n:continue
     place=ef.get_by_role('button',name='Установить на '+st,exact=True)
     if place.count():press(place)
     choose=ef.get_by_role('button',name='Выбрать рейку '+label,exact=True)
     if choose.count():press(choose)
     south(self.p,frame(self.p,'/instruments/south-f07'),su['stationENU'],g['points'][su[key]]['enu'],lambda:len(lines()),n)
     self.save();log('F07 genuine reading',n,lines()[-1])
  form=ef.locator('#work form')
  if form.count():
   a,b=[[float(s.split()[2]) for s in lines() if s.startswith(route)] for route in ['A','B']]
   assert len(a)==len(b)==12
   sa,sf,db=sum(a[::2]),sum(a[1::2]),sum(b[::2])-sum(b[1::2]);ha,hb=101.250+sa-sf,100.526+db
   vals=dict(primarySumBS=sa,primarySumFS=sf,primaryDh=sa-sf,independentDh=db,primaryH=ha,independentH=hb,differenceMm=(hb-ha)*1000,acceptedH=round(ha,3)+.050)
   for k,v in vals.items():form.locator('[name="'+k+'"]').fill(f'{v:.4f}')
   press(form.locator('button'));assert form.locator('[name=primaryH]').input_value()==f'{ha:.4f}'
   form.locator('[name=acceptedH]').fill(f'{ha:.3f}');press(form.locator('button'));self.save()
  self.m3(ef);self.advance('F08')
 def m3(self,ef):
  p=self.p;mf=frame(p,'/trimble-service.html');bak=self.folder/'actual-m3-E04-service.json'
  async_ui=mf.locator('#e04SerialTransfer[open]');keys=lambda k:mf.locator('#replica [data-key="'+k+'"]')
  keys('MENU').first.wait_for()
  def key(k):press(keys(k));p.wait_for_timeout(260)
  def connect():async_ui.wait_for();press(async_ui.get_by_role('button',name='Подключить'));p.wait_for_timeout(250)
  # Reopen the real submenu from home on resume (fresh iframe). Phase text is read from the application.
  msg=lambda:ef.locator('#msg').text_content()
  exported=False
  if 'Выгрузить' in msg() or (not bak.exists() and ('файл' in msg() or 'Архив проверен' in msg())):
   for k in ['MENU','7','MEAS/ENT','F4']:key(k)
   connect()
   with p.expect_download(timeout=30000) as di:press(async_ui.get_by_role('button',name='Выгрузить'))
   di.value.save_as(str(bak));bak.chmod(0o600);assert bak.stat().st_size>0
   press(async_ui.get_by_role('button',name='Закрыть'));self.save();exported=True
  if ef.locator('#work input[type=file]').count():
   if not bak.is_file():raise RuntimeError('Original M3 export missing from private output folder; will not synthesize a backup.')
   ef.locator('#work input[type=file]').set_input_files(str(bak));click(ef,'Прочитать архив');self.save()
  confirm=ef.get_by_role('button',name='Очистить только учебную копию E04')
  if confirm.count():press(confirm);self.save()
  if 'Восстановить' in msg():
   if not bak.is_file():raise RuntimeError('Actual downloaded M3 archive required for native restore.')
   for k in (['ESC','▼','MEAS/ENT','F4'] if exported else ['MENU','7','▼','MEAS/ENT','F4']):key(k)
   connect();async_ui.locator('input[placeholder*="Новое имя"]').fill('E04_SVC_QA');async_ui.locator('input[type=file]').set_input_files(str(bak))
   press(async_ui.get_by_role('button',name='Импортировать'));p.wait_for_timeout(600);press(async_ui.get_by_role('button',name='Закрыть'));self.save()
  verify=ef.get_by_role('button',name='Проверить восстановленные точки');verify.wait_for();press(verify)
  log('Original backup checked and restored through M3; SHA256',hashlib.sha256(bak.read_bytes()).hexdigest())
 def f08(self):
  ef=self.enter('F08','/f08/index.html');g=self.layout['F08'];ef.locator('#datum').wait_for()
  datum=ef.locator('#datum').inner_text();m=re.search(r'RB-L\s*=\s*([\d.,]+)',datum);assert m,'Actual F07 datum is required';h0=float(m[1].replace(',','.'))
  def reads(epoch):
   parts=ef.locator('#log').text_content().partition('После исправления')
   return {id:float(v) for id,v in re.findall(r'^(RB-L|G[1-4])\s+([0-9.]+)',parts[0 if epoch=='BEFORE' else 2],re.M)}
  for ep,direction,dev in [('BEFORE','hold-marked-areas','/instruments/south-f08.html'),('AFTER','accept-reviewed-areas','/instruments/south-f08-after.html')]:
   # Resume from this player's BEFORE report and actual approved rework; no new epoch is synthesized.
   after_view=any('south-f08-after.html' in fr.url for fr in self.p.frames)
   if ep=='BEFORE' and after_view:continue
   rework=ef.get_by_role('button',name='Согласовать исправление и повторить')
   if ep=='AFTER' and rework.count():press(rework);self.save()
   if ep=='BEFORE' and rework.count():continue
   sf=frame(self.p,dev);place=ef.get_by_role('button',name='Установить нивелир',exact=True)
   if not reads(ep) and not ef.locator('#work form').count():
    wait(self.p,lambda:place.count() or ef.get_by_role('button',name='RB-L',exact=True).count(),'wait for native level setup')
    if place.count():press(place)
   for i,pt in enumerate(['RB-L','G1','G2','G3','G4'],1):
    if pt in reads(ep):continue
    click(ef,pt);enu=g['rbL']['enu'] if pt=='RB-L' else g['points'][pt][ep.lower()]
    south(self.p,sf,g['stationENU'],enu,lambda:len(reads(ep)),i);self.save();log('F08 genuine reading',ep,pt,reads(ep)[pt])
   rows=reads(ep);assert len(rows)==5;hi=h0+rows['RB-L'];form=ef.locator('#work form')
   form.locator('[name=HI]').fill(f'{hi:.4f}')
   for key in ['G1','G2','G3','G4']:
    h=hi-rows[key];mm=(h-g['floorH'])*1000
    form.locator('[name="'+key+'"]').fill(f'{h:.4f}');form.locator('[name="'+key+'mm"]').fill(f'{mm:.1f}')
    form.locator('[name="'+key+'act"]').select_option('ok' if abs(mm)<=20 else 'agree-remove-high' if mm>20 else 'agree-repair-low-not-dig')
   form.locator('[name=skip]').check()
   if ep=='BEFORE':
    form.locator('[name=decision]').select_option('accept-reviewed-areas');press(form.locator('button'))
    assert form.locator('[name=HI]').input_value()==f'{hi:.4f}' and form.locator('[name=skip]').is_checked()
   form.locator('[name=decision]').select_option(direction);press(form.locator('button'))
   if ep=='BEFORE':rework.wait_for();self.save()
  self.advance('U01')
 def u01(self):
  ef=self.enter('U01','/production/u01.html');ef.wait_for_function('!!window.__mission')
  def count():return int(ef.locator('#ecmObsCount').text_content())
  if not count():assert ef.locator('#ecmActiveStLabel').text_content()=='D1'
  # Only real MSR1 observations. Coordinates below are the exercise's playing-field target positions,
  # used for manual pointer steering, not injected into an instrument or submitted as measured results.
  stns={'D1':[46.5,45,21.50683],'D2':[74.5,62.5,21.50683]}
  pts={'ORI':[62,46.2,21.5],'P1':[50,48,21.5],'P2':[68.002,48,21.5],'P3':[68.002,59.998,21.5],'P4':[50,59.998,21.5],'EXT_CTRL':[80.002,53.999,21.5]}
  n=0
  if count()<12:
   if count()>=6 and ef.locator('#ecmActiveStLabel').text_content()!='D2':press(ef.locator('[data-station=D2]'))
   press(ef.locator('#ecmBtnInst'));f=frame(self.p,'/instruments/focus-6plus');f.locator('#nf[open]').wait_for()
   for station,pos in stns.items():
    if station=='D2' and ef.locator('#ecmActiveStLabel').text_content()!='D2':
     press(ef.locator('[data-station=D2]'));self.p.wait_for_timeout(1200)
    for point,xyz in pts.items():
     n+=1
     if count()>=n:continue
     focus(self.p,f,pos,xyz);press(f.locator('[data-key="MSR1"]'))
     wait(self.p,lambda:count()==n,'Genuine FOCUS shot not accepted for '+station+'/'+point,timeout=45)
     self.save();log('U01 genuine FOCUS',station,point,n)
  assert count()==12
  state=ef.evaluate("""pid=>JSON.parse(localStorage.getItem('geolab.ec0610.career.'+encodeURIComponent(pid)+'.U01'))""",self.pid)
  d1={r['nodeName']:r['enu'] for r in state['observations'] if r['stationId']=='D1'}
  q=[d1['MEAS_U01_'+x] for x in ['P1','P2','P3','EXT_CTRL']];d=lambda a,b:math.dist(a[:2],b[:2])
  press(ef.locator('.ecm-tabs [data-tab=submit]'))
  for id,v in dict(u01S1=d(q[0],q[1]),u01S2=d(q[1],q[2]),u01Diag=d(q[0],q[2]),u01ExtMm=1000*d(q[3],[80,54])).items():
   ef.locator('#'+id).fill(f'{v:.3f}'.replace('.',','))
  ef.locator('#u01Rev').fill('Г06-R2');ef.locator('#u01RevDate').fill('2026-12-28');ef.locator('#u01Verdict').select_option('Принять')
  ef.locator('#u01Ctrl').select_option('MEAS_U01_P1');press(ef.locator('#ecmBtnSubmit'))
  assert 'ОТКЛОНЕНО' in ef.locator('#ecmGradeOut').inner_text().upper() and count()==12
  ef.locator('#u01Ctrl').select_option('MEAS_U01_EXT_CTRL');press(ef.locator('#ecmBtnSubmit'));self.advance('U02')
 def finish(self):
  before=self.current();assert before=='U02'
  self.p.reload(wait_until='domcontentloaded');self.resume()
  assert self.current()=='U02' and self.p.evaluate("pid=>GeoCareer.canEnterLate(pid,'U02')",self.pid)
  self.save();(self.folder/'result.json').write_text(json.dumps({'status':'PASS','missionReceipts':['F07','F08','U01'],'verifiedAfterReload':'U02','scope':'full stock career, same-project progression from F06','laptopFps':None},indent=2)+'\n')
def main():
 a=opt();a.repo=a.repo.resolve();a.out=a.out.resolve();assert (a.repo/'field/career/index.html').is_file()
 if a.out==a.repo or a.repo in a.out.parents:raise ValueError('Keep checkpoints and the real archive in a private local directory OUTSIDE the repository.')
 a.out.mkdir(parents=True,exist_ok=True,mode=0o700);progress=a.out/'progress.json'
 orig,pid,mode=checkpoint(a.checkpoint,a.project,fresh=True);src=progress if progress.is_file() else a.checkpoint
 digest=hashlib.sha256(a.checkpoint.read_bytes()).hexdigest();stamp=a.out/'input.sha256'
 if progress.is_file() and (not stamp.is_file() or stamp.read_text().strip()!=digest):raise ValueError('Refusing to mix independent runs. Use a new --out directory.')
 if not a.preflight_only:stamp.write_text(digest+'\n');stamp.chmod(0o600)
 assert checkpoint(src,pid)==(orig,pid,mode),'Refusing a saved run for a different project, origin or mode'
 opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
 if a.chromium:opts['executable_path']=a.chromium
 if a.software_gl:opts['args']+=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--in-process-gpu','--no-zygote']
 # No request interception, alternate geometry, fake launch-query or debug progression.
 with serve(a.repo,orig),sync_playwright() as pw:
  br=pw.chromium.launch(**opts)
  try:
   ctx=br.new_context(storage_state=str(src),viewport={'width':1060,'height':650},device_scale_factor=.6,reduced_motion='reduce',accept_downloads=True)
   pg=ctx.new_page();run=Run(pg,ctx,a.out,pid,mode,orig,a.repo,src);run.start()
   if a.preflight_only:log('Genuine production F06 prerequisites accepted, no gameplay executed.');return
   run.resume()
   for mid,fn in [('F07',run.f07),('F08',run.f08),('U01',run.u01)]:
    if run.current()==mid:log('START',mid);fn()
   run.finish();log('PASS 12–14: same-project U02 dispatch after reload')
  finally:br.close()
if __name__=='__main__':main()
