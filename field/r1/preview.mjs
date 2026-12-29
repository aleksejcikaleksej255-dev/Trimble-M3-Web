import {renderObservedReviewTin} from './review-tin-overlay.mjs';
const tinPolicy=await fetch('./r1-plan-only.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('R1 plan unavailable');return r.json();});
import {createReviewProjectStore,createLockedReviewResolver,reviewDeviceInit,createReviewReceiver,REVIEW_HOST_AXIS_Y_OFFSET_M} from './review-bridge.mjs';
const $=id=>document.getElementById(id);
const geometry=await fetch('./r1-review-geometry.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('R1 unavailable');return r.json();});
const store=createReviewProjectStore(localStorage);
const core=createF03(store.snapshot,store.save,createLockedReviewResolver(geometry,{axisYOffsetM:REVIEW_HOST_AXIS_Y_OFFSET_M}));
const campaign=new URLSearchParams(location.search).get('project')
const lastKey='geo.career.f03.review.r1.last'+(campaign?'.'+campaign:'');
let p;try{p=store.snapshot(localStorage.getItem(lastKey));}catch{p=store.create();localStorage.setItem(lastKey,p.projectId);}
let projectId=p.projectId,token=crypto.randomUUID(),receiver=null,ready=false,pending=null;
const device=$('axis-host');
function configureReceiver(){
 token=crypto.randomUUID();
 receiver=createReviewReceiver({origin:location.origin,source:device.contentWindow,token,projectId,core,store,send:a=>{
   device.contentWindow.postMessage(a,location.origin);
   if(pending!==a.requestId)return;
   pending=null;$('ack').textContent=a.ok?'Сохранено в черновике, запись '+a.sequence+'.':'Запись не подтверждена. Проверьте наведение, установку и журнал.';
   render();syncDevice();
 }});
}
for(const s of geometry.stations){const o=document.createElement('option');o.value=s.id;o.textContent=s.id;$('station').append(o);}
function initStation(){const p=store.snapshot(projectId);if(!p.f03)core.stationF03(projectId,geometry.stations[0].id);}
initStation();configureReceiver();
function syncDevice(){if(ready)device.contentWindow.postMessage({type:'career:f03-review-init',token,projectId,init:reviewDeviceInit(geometry,store.snapshot(projectId))},location.origin);}
function plan(station){
 const canvas=$('plan'),ctx=canvas.getContext('2d'),verts=geometry.triangles.flatMap(t=>t.vertices);
 const minX=Math.min(...verts.map(v=>v[0])),maxX=Math.max(...verts.map(v=>v[0])),minZ=Math.min(...verts.map(v=>v[2])),maxZ=Math.max(...verts.map(v=>v[2]));
 const f=Math.min((canvas.width-40)/(maxX-minX),(canvas.height-40)/(maxZ-minZ));
 const to=p=>[20+(p[0]-minX)*f,20+(p[2]-minZ)*f];
 ctx.clearRect(0,0,canvas.width,canvas.height);
 for(const t of geometry.triangles.filter(t=>t.kind==='terrain')){
  const v=t.vertices.map(to);ctx.beginPath();ctx.moveTo(...v[0]);ctx.lineTo(...v[1]);ctx.lineTo(...v[2]);ctx.closePath();
  const h=t.vertices.reduce((s,p)=>s+p[1],0)/3;ctx.fillStyle=t.returnDomain==='blocked'?'#9ca3a5':`hsl(35 28% ${Math.max(31,Math.min(83,60+h*20))}%)`;ctx.fill();
  ctx.strokeStyle='#4c543f40';ctx.stroke();
 }
 for(const t of geometry.triangles.filter(t=>t.kind==='obstacle')){
  const v=t.vertices.map(to);ctx.beginPath();ctx.moveTo(...v[0]);ctx.lineTo(...v[1]);ctx.lineTo(...v[2]);ctx.closePath();ctx.fillStyle='#374850';ctx.fill();
 }
 for(const s of geometry.stations){
  let q=to([s.e-2000,0,-(s.n-1000)]);ctx.fillStyle=s.id===station?'#14798a':'#47616a';ctx.beginPath();ctx.arc(...q,6,0,Math.PI*2);ctx.fill();
  ctx.font='bold 14px sans-serif';ctx.fillText(s.id,q[0]+8,q[1]+4);
  q=to([s.backE-2000,0,-(s.backN-1000)]);ctx.fillStyle='#983e17';ctx.fillRect(q[0]-4,q[1]-4,8,8);
 }
}
function render(){
 const p=store.snapshot(projectId),d=p.f03;
 $('station').value=d.stationId;
 $('orientation').textContent=d.orientationObservationId?'Ориентирование записано.':'Нет сохранённого ориентирования.';
 $('journalCount').textContent=String(d.journalLength);
 const surface=core.coordinatesF03(projectId),checks=core.checksF03(projectId);
 $('journal').textContent=JSON.stringify({reviewOnly:true,epochStatus:d.epochStatus,observations:d.rawObservationJournal.map(({targetPhysicalId,...r})=>r),
    surface,check:checks},null,2);
 $('meas').disabled=!ready||!!pending;$('station').disabled=!!pending;$('new').disabled=!!pending;
 plan(d.stationId);
 renderObservedReviewTin({projectId,draft:d,surface,independentCount:checks.length,policy:tinPolicy});
}
$('station').addEventListener('change',()=>{core.stationF03(projectId,$('station').value);configureReceiver();$('ack').textContent='Новая установка. Нужно ориентирование.';render();syncDevice();});
$('new').addEventListener('click',()=>{const p=store.create();projectId=p.projectId;localStorage.setItem(lastKey,projectId);initStation();configureReceiver();$('ack').textContent='Новый черновой проект.';render();syncDevice();});
$('meas').addEventListener('click',()=>{
 if(!ready||pending)return;
 const requestId=crypto.randomUUID();pending=requestId;$('ack').textContent='MEAS: ждём подтверждения сохранения…';render();
 const controls={az:$('az').valueAsNumber,el:$('el').valueAsNumber,hi:$('hi').valueAsNumber,ht:$('ht').valueAsNumber,focus:$('focus').valueAsNumber,flip:$('face').value==='КП'};
 const purpose=$('purpose').value,fields={pointId:$('point').value,code:$('code').value,purpose,edmMode:purpose==='orientation'?'PR':'DR'};
 device.contentWindow.postMessage({type:'career:f03-review-command',token,projectId,requestId,controls,fields},location.origin);
 setTimeout(()=>{if(pending!==requestId)return;pending=null;$('ack').textContent='Нет подтверждения записи. Журнал перечитан.';render();syncDevice();},8000);
});
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==device.contentWindow)return;
 if(e.data?.type==='career:f03-review-device-ready'){ready=true;$('deviceState').textContent='Ось M3 готова · только developer review';render();syncDevice();return;}
 if(e.data?.type==='career:f03-review-device-unavailable'){$('deviceState').textContent='Ось M3 недоступна. MEAS закрыт.';return;}
 if(e.data?.type==='career:f03-review-meter-error'&&e.data.token===token&&e.data.projectId===projectId&&e.data.requestId===pending){
  pending=null;$('ack').textContent='Нет действительного сигнала. Наблюдение не записано.';render();return;
 }
 receiver?.(e);
});
render();
// No grader, no normal GeoCareer object, no production localStorage namespace.

import {attachOptics} from './optics-preview.mjs';attachOptics({device,geometry,core,current:()=>store.snapshot(projectId),policy:tinPolicy});
device.src=device.dataset.src;
