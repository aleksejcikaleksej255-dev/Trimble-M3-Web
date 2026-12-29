import {instrumentPort} from './instrument.mjs';
import {MISSIONS,toWorld} from './19-22/survey-data.mjs';
import {LAYOUT} from './15-18/layout-data.mjs';
import {F08_GEOMETRY,INSTRUMENT_SHA,ROD_SHA} from './15-18/level-native-contract.mjs';
const port=instrumentPort(parent,location.origin);
const send=d=>parent.postMessage(d,location.origin);
const mode=new URLSearchParams(location.search).get('ecMission');
const south=location.pathname.includes('south-');
const dynamic=new URLSearchParams(location.search).get('dynamic')==='1';
let resolveFiles;
const files=dynamic?new Promise(r=>resolveFiles=r):fetch('/native1821/'+mode+'.json').then(r=>r.json());
const pins=new Map();
window.checkAsset=async(path,raw)=>{
 const item=(await files).find(a=>a.file===path);
 if(!item&&path==='/native1821/kits/u02-rod.glb'){
 const digest=await crypto.subtle.digest('SHA-256',raw);
 if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==ROD_SHA)throw Error('Рейка не проверена');
 return;
 }
 if(!item)return;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==item.sha256)throw Error('Неверный GLB '+path);
 for(const a of await files)if(a.file===path&&a.sha256===hash)pins.set(a.id,hash);
};
let api,context,binding,save,world,ack,latest,stored,init=false;
const offline=reason=>send({type:'rejected',reason});
function verifyScene(scene){
 for(const m of scene.getRayMeshes()){
  const x=m.userData;
  if(pins.has(x.assetId))x.field19={assetId:x.assetId,assetSHA256:pins.get(x.assetId),nodeName:x.nodeName,material:x.surveyMaterial};
 }
}
function ready(){
 if(!ack||!context||init)return;
 init=true;port.ack({...ack,ticket:context.ticket,ack:true});
}
window.frameFocusReady=async(scene,cfg,commit)=>{
 if(cfg.missionId!==mode||!(await files).every(a=>pins.has(a.id)))return offline('Не проверены объекты площадки');
 verifyScene(scene);
 world={T:window.THREE,scene:scene.scene,getRayMeshes:scene.getRayMeshes};
 save=commit;
 const m=MISSIONS[mode]?.stations[cfg.stationId];
 const footWorld=m?toWorld(mode,m.foot):LAYOUT.F09.stations[cfg.stationId].enu;
 ack={axisWorld:cfg.stationENU,footWorld,stationId:cfg.stationId,epoch:cfg.epoch,revision:cfg.setupRevision,orientationDeg:cfg.orientationDeg,geometrySHA256:cfg.geometrySHA256};
 ready();
};
window.frameFocus=(cfg,look,hit,edm,scene,blocked)=>{
 if(!binding||!world||cfg.setupRevision!==binding.revision||cfg.stationId!==binding.stationId)return {ok:false,error:'Проверьте установку'};
 const guard={focused:true,accepted:!blocked,blocked};
 if(binding.target==='PARTNER'){
  const mesh=scene.getRayMeshes().find(m=>m.userData.assetId==='f10-partner'&&m.userData.nodeName==='MEAS_PARTNER_PRISM'&&m.userData.surveyMaterial==='PGls');
  const pose=cfg.assets.find(x=>x.id==='f10-partner');
  if(!mesh||!pose||!binding.settled||hit.nodeName!==mesh.userData.nodeName)return {ok:false,error:'Наведите на остановленную веху'};
  mesh.geometry.computeBoundingBox();
  const c=mesh.geometry.boundingBox.getCenter(new window.THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  const [x,y,z]=pose.positionENU;
  guard.verticalPole=Math.hypot(c.x-x,-c.z-y)<.001;
  guard.prismHeight=c.y-z;
  if(!guard.verticalPole||Math.abs(guard.prismHeight-MISSIONS.F10.initialPoleH)>.001)return {ok:false,error:'Проверьте высоту и наклон вехи'};
 }
 if(!port.focus(binding,look,hit,edm,guard))return {ok:false,error:'Не удалось передать наблюдение'};
 const {assets,...stamp}=binding;latest={...stamp,haDeg:(look.h-binding.orientationDeg+720)%360,zenithDeg:90-look.e,rawDistance:hit.distance};
 return {ok:true,point:hit.enu};
};
function inspectSouth(){
 const v=api.getScene(),t=v.targets[v.u02Cfg.role==='BS'?0:1];
 const {T,u02Scene:scene}=v;
 scene.scene.updateMatrixWorld(true);
 const foot=t.group.getWorldPosition(new T.Vector3()),o=[v.station.x,-v.station.z,v.station.h-100];
 const ray=new T.Raycaster(foot.clone().add(new T.Vector3(0,.026,0)),new T.Vector3(0,-1,0),0,.06);
 const support=ray.intersectObjects(scene.getRayMeshes(),false)[0];
 const name=support?.object.userData.nodeName;
 const valid=support&&Math.abs(support.distance-.026)<.001&&pins.has(support.object.userData.assetId);
 return {T,t,scene,o,foot:[foot.x,-foot.z,foot.y],support:name,valid};
}
async function southReady(){
 if(!api||!context||ack)return;
 const v=api.getScene();
 if(!v.u02Ready||!v.u02Cfg)return;
 if(!(await files).every(a=>pins.has(a.id)))return offline('Проверьте модели');
 const x=inspectSouth();
 if(!x.valid)return offline('Нет контакта рейки с опорой '+x.support);
 world={T:x.T,scene:x.scene.scene,getRayMeshes:x.scene.getRayMeshes};
 if(context.physicalStaff){
  const group=await x.scene.instantiateGLB('/native1821/kits/u02-rod.glb',{id:'staff',positionENU:x.foot,raycastable:false});
  group.removeFromParent();group.updateMatrixWorld(true);
  const surfaces=[];
  group.traverse(mesh=>{
   if(!mesh.isMesh)return;
   mesh.userData.field19={assetSHA256:ROD_SHA,nodeName:mesh.userData.nodeName,material:mesh.userData.surveyMaterial};
   surfaces.push(mesh);
  });
  world.getRayMeshes=()=>[...x.scene.getRayMeshes(),...surfaces];
  world.confirmStaffContact=foot=>{
   const live=inspectSouth();
   return live.valid&&latest?.strip===true&&live.foot.every((v,i)=>Math.abs(v-foot[i])<.00025&&Math.abs(v-x.foot[i])<.00025);
  };
 }
 save=api.commit1821;
 ack={stationId:'L-F09',revision:v.u02Cfg.revision,epoch:'F09-height',axisWorld:x.o,
  footWorld:LAYOUT.F08.stationENU,geometrySHA256:v.u02Cfg.geometrySHA256,instrumentSHA256:INSTRUMENT_SHA};
 ready();
}
window.frameSouthReady=a=>{api=a;send({type:'dl:ready'})};
if(window.pendingSouth)window.frameSouthReady(window.pendingSouth);
addEventListener('south1821ready',southReady);
window.frameSouth=r=>{
 if(!binding||!world||r.token!==binding.ticket)return offline('Запоздалый отсчёт');
 const x=inspectSouth(),T=x.T;
 const ray=new T.Raycaster(new T.Vector3(x.o[0],x.o[2],-x.o[1]),new T.Vector3(Math.sin(r.az),0,-Math.cos(r.az)),.005);
 const first=ray.intersectObjects([...x.scene.getRayMeshes(),x.t.strip],false)[0];
 if(!x.valid||first?.object!==x.t.strip)return offline('Нет контакта рейки или перекрыт луч');
 latest={...binding,...r,footWorld:x.foot,support:x.support,strip:true};
 if(!port.south(binding,r,x.foot))offline('Отклонены данные декодера');
};
window.readWorld=()=>world;
window.readLatest=()=>latest;
addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin||e.data?.missionId!==mode)return;
 const d=e.data;
 if(d.type==='prepare'){
  if(dynamic){
   if(context||!Array.isArray(d.assets))return;
   fetch('/native1821/optics-pins.json').then(r=>r.json()).then(allow=>{
    if(!d.assets.every(x=>allow[x.file]&&allow[x.file]===x.sha256))return offline('Нет подтверждения состава сцены');
    resolveFiles(d.assets);
   });
  }
  context=d;port.arm(d);
  if(south){api.setSetup({...d.cfg,token:d.ticket});southReady()}else ready();
 }
 if(d.type==='arm'&&ack&&d.revision===ack.revision&&d.epoch===ack.epoch&&d.stationId===ack.stationId){
  port.arm(d);binding={...d,axisWorld:ack.axisWorld};
  if(south)api.getScene().u02Cfg.token=d.ticket;
  send({type:'armed',ticket:d.ticket});
 }
 if(d.type==='store'&&latest&&d.ticket===latest.ticket&&stored!==d.ticket){
  const row={...latest,pointId:binding.target,captureId:d.captureId};
  if(save(row)){stored=d.ticket;send({type:'stored',ticket:d.ticket,id:d.captureId})}
  else offline('Ошибка записи памяти');
 }
});
send({type:'frame-module'});
