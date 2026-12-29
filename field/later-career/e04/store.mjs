import {SPECS,stationOrigin,castScene} from './missions.mjs';
import {createRuntime,mountTaskSheet} from './runtime-adapter.mjs';
import {createSharedOpticsWorld0610} from '../u03/ec/modules/shared-optics-world-06-10.mjs';
const $=q=>document.querySelector(q),frame=$('iframe'),spec=SPECS.E04;
const projectId=new URLSearchParams(location.search).get('careerProject'),token=crypto.randomUUID();
const api=window.GeoCareer;
if(window.__tenVisit!=='E04' && (!projectId||!await api.canEnterLate(projectId,'E04'))){
 $('#msg').textContent='Сначала завершите вынос ограждения';throw Error('Требуется приёмка F05');
}
const [catalog,manifest]=await Promise.all(['catalog','manifest'].map(k=>fetch(k+'.json').then(r=>r.json())));
const say=x=>$('#msg').textContent=x;
let world,origin,sight,az=30,el=-10,rev=0,ready=false,loaded=false;
const invalidate=()=>{rev++;sight=null};
function draw(){
 if(!ready)return;
 const focus=+$('#focus').value;
 $('output').textContent=focus.toFixed(2)+' м';
 const hit=world.castOpticalRay(origin,az,el);
 for(const canvas of [$('#visor'),$('#tube')]){
  const g=canvas.getContext('2d'),tube=canvas.id==='tube',w=canvas.width,h=canvas.height;
  g.save();
  if(tube)g.filter='blur('+Math.min(9,Math.abs(1/focus-1/(hit.distance||100))*145)+'px)';
  world.renderView(g,w,h,origin,az,el,tube?1.5:46,640);g.restore();
  g.strokeStyle=tube?'#152328':'#ffb851';g.lineWidth=1.6;
  g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.moveTo(w/2,0);g.lineTo(w/2,h);g.stroke();
 }
}
for(const c of document.querySelectorAll('canvas')){
 let last;
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);last=e};
 c.onlostpointercapture=()=>last=null;
 c.onpointermove=e=>{
  if(!last||!c.hasPointerCapture(e.pointerId))return;
  const step=(c.id==='tube'?1.5:46)/c.clientWidth;
  az=(az-(e.clientX-last.clientX)*step+360)%360;
  el=Math.min(89,Math.max(-89,el+(e.clientY-last.clientY)*step));
  last=e;invalidate();draw();
 };
}
$('#pt').oninput=$('#code').onchange=invalidate;
$('#focus').oninput=()=>{invalidate();draw()};
window.getSurveyRay=()=>{
 invalidate();
 if(!ready)return;
 const name=$('#pt').value.trim(),code=$('#code').value,st=runtime.getState();
 if(!name||st.accepted||st.rings)return say('Проверьте имя и этап съёмки');
 const h=az*Math.PI/180,e=el*Math.PI/180;
 const direction=[Math.sin(h)*Math.cos(e),Math.cos(h)*Math.cos(e),Math.sin(e)];
 const hit=world.castOpticalRay(origin,az,el),firstHit=castScene(st,direction);
 if(!hit.hit||!firstHit||hit.assetId!=='corners'||firstHit.node!==hit.nodeName||
  firstHit.material!==hit.surveyMaterial||Math.abs(hit.distance-firstHit.distance)>.0005)return say('Наведитесь на физическую марку');
 if(Math.abs(1/Number($('#focus').value)-1/hit.distance)*145>.7)return say('Настройте резкость');
 sight={origin,direction,firstHit,manual:true,rayToken:token+'-'+rev};
 say('Измерение…');
 return {name,code,sd:hit.distance,hz:az,va:90-el};
};
function setup(){
 invalidate();
 if(!loaded||!origin)return;
 frame.contentWindow.e04Mount(origin[1],origin[0],origin[2]);
 draw();
}
const renderer={
 setScene(plan){if(!plan.rows.some(r=>r.id==='e04-actual-corners')&&!plan.transition.startsWith('after'))throw Error('Нет марок')},
 setStation(id,foot,o){origin=o;setup()},
 setPartnerPose(){},animatePartner(){},setPhysicalMarks(){},setTrafficStopped(){},
 currentOpticalRay:()=>sight,showReceipt(){say('Передача журнала…')}
};
const native={openInstrument(){},setStation(){},clearPendingMeasurement:invalidate,onManualObservation(){return ()=>{}}};
async function onAccepted(journal){
 await api.acceptLate(projectId,'E04',{storageScope:'career',projectId,missionId:'E04',journal});
 say('Принято 9 из 10');
 const next=await api.nextLate(projectId,'E04');
 if(!window.__geolabNotifyAccepted?.('E04',next,projectId)&&next)location.replace('../production/'+next.toLowerCase()+'.html?careerProject='+encodeURIComponent(projectId));
}
const runtime=createRuntime({missionId:'E04',projectId,storage:localStorage,renderer,native,manifest,catalog,onAccepted});
window.__GeoLab1114E04=runtime.m3Host(token);
if(!runtime.getState().station)runtime.selectStation('S1');
mountTaskSheet($('#sheet'),runtime);
const steps=$('#sheet ol');
if(steps?.firstElementChild)steps.firstElementChild.textContent='Рабочий проект E04 открыт в режиме DR. Используйте разные имена и коды точек.';
runtime.subscribe((s,err)=>{
 if(err)say(err);
 else if(s.station&&!s.accepted)say(s.station+' · '+(!s.orientation?'Задняя '+spec.stations[s.station].back:!s.check?'Контроль '+spec.stations[s.station].check:s.observations.length+' записей'));
 const entries={...spec.controls,...Object.fromEntries(Object.entries(spec.points).map(([k,v])=>[k,v.point])),[s.station]:spec.stations[s.station].foot};
 $('#plan').innerHTML='<svg viewBox="0 0 310 300">'+Object.entries(entries).map(([k,[x,y]])=>'<text fill="'+(k===s.station?'#ffcd61':'white')+'" x="'+(10+(x-93)*12)+'" y="'+(20+(94-y)*12)+'">'+k+'</text>').join('')+'</svg>';
});
frame.onload=async()=>{
 if(!frame.contentWindow.e04Mount)return;
 const doc=frame.contentDocument;
 function unlock(){
  for(const d of doc.querySelectorAll('dialog[open]:not(#e04SerialTransfer)'))d.close();
  for(const el of doc.querySelectorAll('[inert]'))el.inert=false;
 }
 unlock();
 new MutationObserver(unlock).observe(doc.body,{subtree:true,attributes:true,attributeFilter:['inert','open']});
 loaded=true;setup();
 world=createSharedOpticsWorld0610(window.THREE,{rootUrl:new URL('../u03/',location.href)});
 await world.loadMission({origin:[0,0,0],assets:[{id:'stock',file:'../e04/stock.glb',positionENU:[99,83,.2]},{id:'corners',file:'../e04/corners.glb'}]});
 ready=true;draw();
};
frame.src='../../trimble-m3-e04.html?ecMission=E04&careerProject='+encodeURIComponent(projectId)+'&careerToken='+token;
