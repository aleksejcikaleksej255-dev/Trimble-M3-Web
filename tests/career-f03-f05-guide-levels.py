"""Three-level overview guidance, using the original mission UI and a no-WebGL display stub.
No fake sessions, readings or receipts. Run: python tests/career-f03-f05-guide-levels.py
Set CHROMIUM_PATH to an installed Chromium binary, or install Playwright Chromium.
"""
import os, functools, http.server, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
r=Path(__file__).resolve().parents[1]
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
GHOST="""export async function createPreviewViewer(){const f=()=>{};let c={position:[0,0,0],target:[1,1,1],fov:48};return {initEnvironment:f,addInstance:async()=>{},setCamera:(position,target,fov)=>c={position,target,fov},getCamera:()=>c,attachOrbitControls:f,updateTransform:f,setVisible:f,renderNow:f,getStats:()=>({triangles:0,drawCalls:0,p50Ms:0}),renderer:{setNodeVisible:f}}}"""
class Server(H):
 def do_GET(self):
  if self.path.startswith('/mode.html'):
   self.send_response(200);self.send_header('Content-type','text/html');self.end_headers();self.wfile.write(b'''<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/field/later-career/ec/modules/shell-06-10.css"><div id="app"></div><script type=module>
import {mountMission0610} from '/field/later-career/ec/modules/shell-06-10.mjs';
let q=new URLSearchParams(location.search);window.shell=await mountMission0610(document.querySelector('#app'),q.get('id'),{root:new URL('/field/later-career/',location.href),careerProject:'component-mode-only-'+q.get('m'),careerMode:q.get('m'),onAccepted:()=>{throw Error('No acceptance in this UI component test')}});
</script>''');return
  super().do_GET()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Server,directory=str(r)));threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-zygote']);pg=b.new_page();pg.set_default_timeout(12000)
 pg.route('**/early-career/modules/viewer-core.mjs',lambda rt:rt.fulfill(content_type='application/javascript',body=GHOST))
 for code in ['F03','F04','F05','U01','U02']:
  for mode in ['training','practice','pro']:
   pg.goto(f'http://127.0.0.1:{srv.server_port}/mode.html?id={code}&m={mode}')
   pg.wait_for_function('!!window.shell')
   if code=='U02':
    # Clear component data between modes by choosing distinct production fixture ids above.
    step=pg.locator('[data-u02="stairs"]');step.evaluate('e=>e.click()')
    pg.locator('[data-u02="setup"]').evaluate('e=>e.click()')
   chip=pg.locator('#ecmGuideChip');arrow=pg.locator('#ecmArrowOverlay');button=pg.locator('#ecmBtnFocusTarget');help=chip.locator('details')
   ink=arrow.evaluate('e=>e.childElementCount>0')
   if mode=='training':
    assert ink and chip.is_visible() and ' · ' in chip.inner_text() and not help.count(),(code,mode)
   elif mode=='practice':
    assert not ink and chip.is_visible() and button.is_visible(),(code,mode)
    assert 'Цель (' in chip.inner_text() and not help.locator('span').is_visible(),(code,mode)
    actions=pg.evaluate('window.shell.state.observations.length')
    help.locator('summary').click();assert help.locator('span').is_visible() and help.locator('span').inner_text().strip()
    pg.evaluate("window.dispatchEvent(new Event('resize'))");assert help.get_attribute('open') is not None
    help.locator('summary').click();assert not help.locator('span').is_visible()
    assert pg.evaluate('window.shell.state.observations.length')==actions
   else:assert not ink and not chip.is_visible() and button.is_visible(),(code,mode)
 b.close()
srv.shutdown()
print('PASS: five original mission shells × three guidance levels, no native readings or candidate receipts.')
