// Install inside the trusted instrument frame. Bind these callbacks only at the
// existing end of the firmware measurement pipeline, never to the menu or a target click.
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function instrumentPort(host,origin){
 if(!host||origin!==location.origin||origin==='null')throw Error('Недопустимый источник прибора');
 let armed;
 function arm(context){
  if(!context?.ticket||!context.jobId||!context.projectId)throw Error('Нет текущего проекта');
  armed=Object.freeze({...context});
 }
 function send(type,payload){
  if(!armed)return false;
  const msg={...armed,type,...payload};armed=null;
  host.postMessage(msg,origin);return true;
 }
 function ack(setup){return !!armed&&setup?.ticket===armed.ticket&&setup.ack===true&&send('native-setup',{ack:setup})}
 function scope(binding){
  if(!armed||binding?.ticket!==armed.ticket||binding.jobId!==armed.jobId||
    !Number.isInteger(binding.revision)||!vec(binding.axisWorld))return null;
  return {id:crypto.randomUUID(),station:binding.stationId,epoch:binding.epoch,
    setupRevision:binding.revision,rayOriginWorld:binding.axisWorld};
 }
 function focus(binding,look,hit,edmMode,guard){
  const base=scope(binding);
  const blocked=armed?.missionId==='F09'&&binding?.stationId==='S0'&&binding.target==='W4'&&
   hit?.nodeName==='OCCL_F09_STRUT'&&guard?.blocked===true;
  if(!base||(!blocked&&!hit?.hit)||!Number.isFinite(hit.distance)||![look?.h,look?.e].every(Number.isFinite)||
    guard?.focused!==true||(!blocked&&guard?.accepted!==true)||!['PR','NP','DR'].includes(edmMode))return false;
  const az=look.h*Math.PI/180,el=look.e*Math.PI/180;
  const rayDirectionWorld=[Math.sin(az)*Math.cos(el),Math.cos(az)*Math.cos(el),Math.sin(el)];
  const orientation=binding.orientationDeg;
  if(armed.missionId==='F09'&&!Number.isFinite(orientation))return false;
  const sample={...base,action:'native-MEAS',target:binding.target,rawDistance:hit.distance,
   edmMode:edmMode==='NP'?'DR':edmMode,focused:guard.focused,rayDirectionWorld,
   haDeg:(look.h-(orientation??0)+720)%360,zenithDeg:90-look.e,
   partnerRevision:binding.partnerRevision,verticalPole:guard.verticalPole,prismHeight:guard.prismHeight};
  return send('native-reading',{sample});
 }
 function south(binding,r,footWorld){
  const base=scope(binding);
  if(!base||!r||!vec(footWorld)||r.token!==binding.ticket||r.levelled!==true||r.focused!==true||
   ![r.az,r.r,r.d,r.cross,r.focusError].every(Number.isFinite)||!['A','B'].includes(r.target))return false;
  const sample={...base,action:'native-POW-MEAS',decoderSource:'SOUTH-DL202:pixel-decoder:v2',
   staffRevision:binding.staffRevision,target:armed.missionId==='F09'?r.target:binding.target,
   geometrySHA256:binding.geometrySHA256,footWorld,rayDirectionWorld:[Math.sin(r.az),Math.cos(r.az),0],
   rod:r.r,dist:r.d,r:r.r,d:r.d,cross:r.cross,focusError:r.focusError,levelled:r.levelled,focused:r.focused};
  return send('native-reading',{sample});
 }
 return {arm,ack,focus,south,cancel(){armed=null}};
}
