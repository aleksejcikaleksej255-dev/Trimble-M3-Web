// SOUTH native receipt bridge; real rendered SOUTH barcode is the sensor source.
import {instrumentPort} from './instrument.mjs';
import {F11,toWorld,DIST} from './19-22/survey-data.mjs';
import {TARGETS} from './19-22/asset-pins.mjs';
const port=instrumentPort(parent,location.origin),post=d=>parent.postMessage(d,location.origin),reject=reason=>post({type:'rejected',reason});
let ctx,api,ack,binding,world,latest,stored,assets,okPaths=new Set();
const registry=fetch('/native1821/route11-pins.json').then(r=>r.json());
window.checkAsset=async(path,raw)=>{
 const expected=(await registry)[path];
 if(!expected||!assets?.some(x=>x.file===path&&x.sha256===expected))throw Error('Неизвестный объект на площадке');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==expected)throw Error('Повреждённая модель');okPaths.add(path);
};
window.route11Assets=()=>assets;
const footIn=(T,obj)=>{const a=obj.getWorldPosition(new T.Vector3());return [a.x,-a.z,a.y]};
function ready(){
 if(!api||!ctx||ack)return;
 const v=api.getScene();if(!v.u02Ready)return;
 try{
 if(!assets.every(a=>okPaths.has(a.file)))throw Error('Часть сцены не загружена');
 const {T,u02Scene:scene}=v,rows=new Map(assets.map(a=>[a.id,a]));
 for(const mesh of scene.getRayMeshes()){
  const x=mesh.userData,a=rows.get(x.assetId);if(!a)continue;
  const file=a.file.slice('/native1821'.length).replace(/^\/(19-22\/)?/,'');
  x.field19={file: a.file.startsWith('/native1821/15-18/')?'../'+file:file,assetId:x.assetId,assetSHA256:a.sha256,nodeName:x.nodeName,material:x.surveyMaterial};
  // The actual SOUTH renders its coded face at this same foot. Keep the separately
  // pinned geometric surface available to optical ray and support checks only.
  if(x.assetId==='native-south-staff'){mesh.material=mesh.material.clone();mesh.material.colorWrite=false;mesh.material.depthWrite=false}
 }
 scene.scene.updateMatrixWorld(true);
 const conf=F11.stations[ctx.stationId],axis=[v.station.x,-v.station.z,v.station.h-100];
 if(!conf||!ctx.stationId.startsWith('L')||DIST(axis,toWorld('F11',conf.axis))>.00025)throw Error('Оптическая ось не совпала с установкой');
 const rod=scene.scene.getObjectByName('native-south-staff'),expected=ctx.target==='RB-L'?F11.verticalRef[ctx.target]:F11.piles[ctx.target]?.actual;
 if(!expected||!rod||DIST(footIn(T,rod),toWorld('F11',expected))>.00025)throw Error('Проверьте положение рейки');
 world={T,scene:scene.scene,getRayMeshes:scene.getRayMeshes};
 ack={stationId:ctx.stationId,epoch:ctx.epoch,revision:ctx.revision,axisWorld:axis,footWorld:toWorld('F11',conf.foot)};
 port.ack({...ack,ticket:ctx.ticket,ack:true});
 }catch(e){reject(e.message)}
}
window.frameSouthReady=a=>{api=a;post({type:'dl:ready'});ready()};
if(window.pendingSouth)window.frameSouthReady(window.pendingSouth);
addEventListener('south1821ready',ready);
window.frameSouth=r=>{
 if(!binding||!world||r.token!==binding.ticket)return reject('Повторите отсчёт на текущей установке');
 const v=api.getScene(),idx=ctx.cfg.role==='BS'?0:1,t=v.targets[idx],T=world.T;
 if(r.target!==t.name||!t.group.visible)return reject('Рейка не та');
 const foot=footIn(T,t.group),rod=world.scene.getObjectByName('native-south-staff');
 if(DIST(foot,footIn(T,rod))>.00025)return reject('Пятка и шкала не совпадают');
 const [e,n,z]=ack.axisWorld,ray=new T.Raycaster(new T.Vector3(e,z,-n),new T.Vector3(Math.sin(r.az),0,-Math.cos(r.az)),.005,r.d+.30);
 const strip=ray.intersectObject(t.strip,false)[0];
 const hit=ray.intersectObjects(world.getRayMeshes().filter(m=>{for(let p=m;p;p=p.parent)if(!p.visible)return false;return true}),false)[0];
 const meta=hit?.object.userData.field19;
 if(!strip||meta?.assetId!==TARGETS.staff.assetId||meta.nodeName!==TARGETS.staff.nodeName||Math.abs(strip.distance-hit.distance)>.10)return reject('Штрихкод закрыт или прицел мимо рейки');
 latest={...binding,...r,footWorld:foot,strip:true};if(!port.south(binding,r,foot))reject('Отсчёт не прошёл контроль');
};
window.readWorld=()=>world;
addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.source!==parent||e.data?.missionId!=='F11')return;
 const d=e.data;
 if(d.type==='prepare'&&!ctx&&api){
  ctx=d;const pins=await registry;
  if(!Array.isArray(d.assets)||!d.assets.length||!d.assets.every(x=>x.sha256===pins[x.file]))return reject('Модели не прошли проверку');
  assets=d.assets;port.arm(d);api.setSetup({...d.cfg,token:d.ticket});ready();
 }
 if(d.type==='arm'&&ack&&d.revision===ack.revision&&d.epoch===ack.epoch&&d.stationId===ack.stationId){
  port.arm(d);binding={...d,axisWorld:ack.axisWorld};api.getScene().u02Cfg.token=d.ticket;post({type:'armed',ticket:d.ticket});
 }
 if(d.type==='store'&&latest?.ticket===d.ticket&&stored!==d.ticket){
  if(!api.commit1821({...latest,pointId:binding.target,captureId:d.captureId}))return reject('Ошибка записи в память SOUTH');
  stored=d.ticket;post({type:'stored',ticket:d.ticket,id:d.captureId});
 }
});
post({type:'frame-module'});
