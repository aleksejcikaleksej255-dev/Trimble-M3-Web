import {enterMission} from '../e04/mission-entry.mjs';
import {SPECS,stationOrigin,castScene,movingTarget} from './missions.mjs';
import {createRuntime,mountTaskSheet} from './runtime-adapter.mjs';
const $=q=>document.querySelector(q),frame=$('iframe'),spec=SPECS.E06;
const projectId=new URLSearchParams(location.search).get('careerProject'),api=window.GeoCareer;
const say=x=>$('#msg').textContent=x;
if(await enterMission(api,projectId,'E06','Сначала завершите съёмку склада (задание 9).',window.__tenVisit==='E06')){
const [catalog,manifest]=await Promise.all(['catalog','manifest'].map(k=>fetch(k+'.json').then(r=>r.json())));
let dl,receive,sight,origin,station,token;
function place(foot,name){
 if(!dl)throw Error('Дождитесь включения SOUTH');
 token=crypto.randomUUID();
 const [x,n,h]=foot;
 return dl.setSetup({token,id:station,role:'BS',stX:origin[0],stZ:-origin[1],stH:origin[2]+83,
  aX:x,aZ:-n,aH:h+83,aName:name,aBias:0,bX:x,bZ:-n,bH:h+83,bName:name,bBias:0,boxes:[],datum:83});
}
const renderer={
 setScene(plan){if(!plan.rows.some(r=>r.id==='actual-e06-ramp')&&plan.transition==='before')throw Error('Нет пандуса')},
 setStation(id,foot,o){station=id;origin=o;token=null;dl?.setInactive(origin)},
 setPartnerPose(){},async animatePartner({foot,target}){return {actualFoot:place(foot,target)}},
 setPhysicalMarks(){},setTrafficStopped(stopped){if(!stopped){token=null;dl?.setInactive(origin)}},
 currentOpticalRay:()=>sight,showReceipt(){say('Передача журнала…')}
};
const native={openInstrument(){},setStation(){},clearPendingMeasurement(){sight=null},onManualObservation(f){receive=f;return ()=>{receive=null}}};
async function onAccepted(journal){
 await api.acceptLate(projectId,'E06',{storageScope:'career',projectId,missionId:'E06',journal});
 say('Профиль пандуса принят · решение передано прорабу');
 const next=await api.nextLate(projectId,'E06');
 if(!window.__geolabNotifyAccepted?.('E06',next,projectId)&&next)location.replace('../production/'+next.toLowerCase()+'.html?careerProject='+encodeURIComponent(projectId));
}
const runtime=createRuntime({missionId:'E06',projectId,storage:localStorage,renderer,native,manifest,catalog,onAccepted});
if(!runtime.getState().station)runtime.selectStation('LS1');
window.attachSouth=(w,next)=>{
 if(w!==frame.contentWindow)return;
 dl=next;
 const s=runtime.getState(),t=movingTarget(s);
 mountTaskSheet($('#sheet'),runtime);
 if(t&&s.trafficStopped)place(t.foot,t.id);
 else dl.setInactive(origin);
};
window.southError=(w,r)=>{if(w===frame.contentWindow)say(r)};
window.southReading=(w,r)=>{
 const s=runtime.getState(),t=movingTarget(s);
 if(w!==frame.contentWindow||!token||r.token!==token||!s.trafficStopped||!t||r.target!=='A'||!r.levelled||!r.focused||!Number.isFinite(r.az)||!Number.isFinite(r.r)||!Number.isFinite(r.d))return say('Установка изменилась. Повторите измерение');
 const direction=[Math.sin(r.az),Math.cos(r.az),0],firstHit=castScene(s,direction);
 if(firstHit?.node!=='E06_STAFF/CORE_STAFF_SCAN_FACE'||Math.abs(firstHit.distance-r.d)>.12)return say('Не подтверждено попадание в кодовую полосу');
 sight={origin,direction,firstHit,rayToken:crypto.randomUUID()};
 const ok=receive({source:'native-manual-confirm',mode:'LEVEL',stationId:s.station,setupRevision:s.setupRevision,
   nativeId:crypto.randomUUID(),focused:true,partnerRevision:t.revision,decoded:true,reading:r.r,rayToken:sight.rayToken});
 sight=null;
 if(ok)say(t.id+' · '+r.r.toFixed(4)+' м · '+r.d.toFixed(2)+' м');
};
runtime.subscribe((s,err)=>{
 if(err)say(err);
 else if(!s.accepted)say(!s.trafficStopped?'Сначала остановите движение':!s.partner?'Выберите точку для рейки':s.station+' · '+s.partner.id);
 const pts={...spec.points,[s.station]:spec.stations[s.station]};
 $('#map').innerHTML='<svg viewBox="0 0 310 200">'+Object.entries(pts).map(([k,v])=>'<text fill="'+(k===s.station?'#ffc472':'white')+'" x="'+(10+(v.foot[0]-116)*21)+'" y="'+(22+(83.5-v.foot[1])*19)+'">'+k+'</text>').join('')+'</svg>';
});
frame.src='../instruments/south-e06.html?ecMission=E06&rev=e06-native-cull1';
}
