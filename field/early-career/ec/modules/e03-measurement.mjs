export const E03_SCHEMA=1;
export const E03_ORIGIN=[-54,-2,0];
export const E03_STATIONS=Object.freeze({ST1:[-58,2,1.50683],ST2:[-53,15.5,1.50683]});
export const E03_TARGETS=Object.freeze({MEAS_BASE_A_PRISM:{center:[-54,-2,1.67],asset:'e03-playable',material:'PrismGlass'},
 MEAS_BASE_B_PRISM:{center:[-42,14,1.67],asset:'e03-playable',material:'PrismGlass'},
 MEAS_PARTNER_PRISM:{asset:'e03-prism',material:'PGls'},
 MEAS_STAKE_W1:{asset:'e03-stake-w1',material:'StakeGlass'},
 MEAS_STAKE_W2:{asset:'e03-stake-w2',material:'StakeGlass'}});
export const E03_SLOTS=Object.freeze({W1:{local:[3.6,9.8],pk:10},W2:{local:[6.6,13.8],pk:15}});
export const E03_CROSS_TRACK_TOL=.012,E03_STAKE_TOL=.060;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const near=(a,b,t=.0004)=>finite(a)&&Math.abs(a-b)<=t;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const clone=o=>JSON.parse(JSON.stringify(o));
const add=(a,b)=>a.map((x,j)=>x+b[j]);
const sub=(a,b)=>a.map((x,j)=>x-b[j]);
const dot=(a,b)=>a.reduce((s,x,j)=>s+x*b[j],0);
const norm=a=>Math.hypot(...a);
const round=x=>Math.round(x*1e6)/1e6;
const num=x=>{if(x==null)return NaN;let s=String(x).trim().replace(',','.').replace(/\s+/g,'');return /^-?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN};
const angleErr=(a,b)=>Math.abs(((a-b+540)%360)-180);
const azOf=d=>(Math.atan2(d[0],d[1])*180/Math.PI+360)%360,vaOf=d=>Math.acos(d[2]/norm(d))*180/Math.PI;
const close=(a,b,t=.003)=>vec(a)&&vec(b)&&norm(sub(a,b))<=t;
const safeLocal=v=>Array.isArray(v)&&v.length===2&&v.every(finite)&&v[0]>=-1&&v[0]<=14&&v[1]>=-1&&v[1]<=17;
export function createE03State(){return {version:E03_SCHEMA,phase:'st1-setup',stationRevision:0,partnerRevision:0,worldRevision:0,
 baseIds:[],st2BaseId:null,checkIds:[],lastPartnerObsId:null,events:[],report:null,trace:null}}
function fresh(){return {missionId:'E03',stationId:'ST1',partnerLocal:[2,3],stakes:{W1:null,W2:null},e03:createE03State(),observations:[],rejected:[],passed:false,progressAwarded:0}}
const byId=(s,id)=>s.observations.find(o=>o.id===id);
export function e03ExpectedCenter(s,node){
 const t=E03_TARGETS[node];if(!t)return null;
 if(t.center)return [...t.center];
 if(node==='MEAS_PARTNER_PRISM')return add(E03_ORIGIN,[...s.partnerLocal,1.5]);
 const slot=node==='MEAS_STAKE_W1'?'W1':node==='MEAS_STAKE_W2'?'W2':null;
 const p=slot?s.stakes[slot]:null;return p?add(E03_ORIGIN,[p.u,p.v,.94]):null;
}
function coordinates(s){
 const a=byId(s,s.e03.baseIds[0]),b=byId(s,s.e03.baseIds[1]);
 if(!a||!b)return null;
 const dx=b.local[0]-a.local[0],dy=b.local[1]-a.local[1],length=Math.hypot(dx,dy);
 if(!near(length,20,.02))return null;
 const along=[dx/length,dy/length],left=[-along[1],along[0]];
 return {a:a.local.slice(0,2),b:b.local.slice(0,2),length,along,left};
}
function lineAt(base,local){
 const d=[local[0]-base.a[0],local[1]-base.a[1]];
 return {station:dot(d,base.along),offsetLeft:dot(d,base.left)};
}
function needNode(s,node){
 const e=s.e03;
 if(e.phase==='st1-setup')return node===(e.baseIds.length===0?'MEAS_BASE_A_PRISM':'MEAS_BASE_B_PRISM');
 if(e.phase==='place-w1-w2')return node==='MEAS_PARTNER_PRISM';
 if(e.phase==='st2-setup'&&s.stationId==='ST2')return ['MEAS_BASE_A_PRISM','MEAS_BASE_B_PRISM'].includes(node);
 if(e.phase==='st2-check')return node===(e.checkIds.length===0?'MEAS_STAKE_W1':'MEAS_STAKE_W2');
 return false;
}
export function validateE03Observation(s,o){
 const e=s.e03,t=E03_TARGETS[o?.nodeName],center=e03ExpectedCenter(s,o?.nodeName),st=E03_STATIONS[s.stationId];
 if(!t||!center||!st||!needNode(s,o.nodeName))return 'Снимите действительную призму текущего этапа, а не стойку или напарника.';
 if(o.stationId!==s.stationId||o.stationRevision!==e.stationRevision||o.partnerRevision!==e.partnerRevision||
  o.worldRevision!==e.worldRevision||o.edmMode!=='PR'||o.kind!=='meas'||o.focused!==true||o.assetId!==t.asset||
  typeof o.shotId!=='string'||!/^[a-zA-Z0-9._-]{6,160}$/.test(o.shotId)||s.observations.some(x=>x.shotId===o.shotId)||
  !finite(o.blurPx)||o.blurPx<0||o.blurPx>.65)return 'Требуется новый физический отсчёт MSR1 в фокусе с текущей станции и положения вехи.';
 const c=o.calibration;
 if(c?.kind!=='physical-glass-centroid'||c.material!==t.material||c.nodeName!==o.nodeName||c.assetId!==o.assetId||
  !close(c.centerENU,center)||!close(o.enu,c.centerENU,.0004)||!close(o.local,sub(o.enu,E03_ORIGIN),.0004)||!vec(c.rawHitENU)||
  !close(c.targetFootENU,[center[0],center[1],center[2]-(o.nodeName==='MEAS_STAKE_W1'||o.nodeName==='MEAS_STAKE_W2' ? .94 : 1.5)],.003))
  return 'Не подтверждён оптический центр и высота настоящего стеклянного отражателя.';
 const raw=sub(c.rawHitENU,st),d=sub(c.centerENU,st),rd=norm(raw),sd=norm(d),dir=raw.map(x=>x/rd);
 const cross=norm(sub(d,dir.map(x=>x*dot(d,dir)))),corr=sd-rd;
 if(!near(c.rawDistance,rd,.001)||!near(c.correctionM,corr,.001)||corr<.030||corr>.065||
   !near(c.crossTrackM,cross,.001)||cross>E03_CROSS_TRACK_TOL||
   !near(o.distance,sd,.008)||!near(o.hd,Math.hypot(d[0],d[1]),.008)||!near(o.vd,d[2],.008)||
   !finite(o.haDeg)||angleErr(o.haDeg,azOf(d))>.04||!near(o.vaDeg,vaOf(d),.04))
  return 'Физический луч, поправка призмы и оптический центр не согласуются. Наведитесь точнее.';
 // Confirm the calibrated raw first hit lies on the actual glass surface close to center.
 const radial=norm(sub(c.centerENU,c.rawHitENU));
 if(radial<.033||radial>.061)return 'Физическое попадание не соответствует стеклянному отражателю.';
 if(o.nodeName.startsWith('MEAS_STAKE_')){
  const slot=o.nodeName.endsWith('W1')?'W1':'W2';
  if(o.stakeRevision!==s.stakes[slot]?.revision)return 'Проверяемая риска уже смещена или не закреплена.';
 }
 return null;
}
function reject(s,reason,raw=null){s.rejected.push({reason,stationId:s.stationId,rawObservation:raw?clone(raw):null,ts:Date.now()});return null}
function event(s,entry){s.e03.events.push(clone(entry))}
function recordInternal(s,o,ts){
 const reason=validateE03Observation(s,o);
 if(reason||!finite(ts))return {ok:false,reason:reason||'Неверное время наблюдения.'};
 const row={...clone(o),id:'obs_'+(s.observations.length+1),ts};
 s.observations.push(row);const e=s.e03;
 if(e.phase==='st1-setup'){
  e.baseIds.push(row.id);
  if(e.baseIds.length===2){if(!coordinates(s)){s.observations.pop();e.baseIds.pop();return {ok:false,reason:'База A–B не подтверждена.'}}e.phase='place-w1-w2'}
 }else if(e.phase==='place-w1-w2')e.lastPartnerObsId=row.id;
 else if(e.phase==='st2-setup'){e.st2BaseId=row.id;e.phase='st2-check'}
 else if(e.phase==='st2-check'){e.checkIds.push(row.id);if(e.checkIds.length===2)e.phase='report-ready'}
 event(s,{type:'observation',obs:clone(o),ts});
 return {ok:true,row};
}
export function recordE03(s,o){const r=recordInternal(s,o,Date.now());return r.ok?r.row:reject(s,r.reason,o)}
function moveInternal(s,uv,ts){
 const e=s.e03;if(e.phase!=='place-w1-w2'||s.stationId!=='ST1'||!safeLocal(uv)||!finite(ts))return {ok:false,reason:'Сначала снимите A и B. Перемещайте веху только в пределах участка ST1.'};
 const p=uv.map(v=>Math.round(v*1000)/1000);
 if(same(p,s.partnerLocal))return {ok:true,unchanged:true};
 s.partnerLocal=p;e.partnerRevision++;e.worldRevision++;e.lastPartnerObsId=null;event(s,{type:'partner',uv:p,ts});return {ok:true,partnerLocal:[...p]};
}
export function moveE03Partner(s,uv){return moveInternal(s,uv,Date.now())}
export function validateE03Mark(text){
 const t=String(text??'').trim().toLowerCase();
 const right=/(вправ|справ|право|right)/i.test(t),left=/(влев|слева|лево|left)/i.test(t);
 const length=/(?:^|[^\d.,+\-])1(?:[.,]0{1,3})?\s*(?:метр|м|m)(?:$|[^а-яёa-z])/i.test(t);
 if(!length||!right||left)return {ok:false,reason:'Укажите расстояние и сторону обратного переноса по заданию; знак без стороны не принимается.'};
 return {ok:true,marking:String(text).trim()};
}
function placeInternal(s,slot,obsId,marking,ts){
 const e=s.e03,k=E03_SLOTS[slot],o=byId(s,obsId),base=coordinates(s);
 if(!k||!base||e.phase!=='place-w1-w2'||s.stationId!=='ST1'||slot!==(s.stakes.W1?'W2':'W1')||s.stakes[slot]||!finite(ts))
  return {ok:false,reason:'Риски закрепляются по очереди W1 и W2 после базовых наблюдений ST1.'};
 if(!o||e.lastPartnerObsId!==obsId||o.nodeName!=='MEAS_PARTNER_PRISM'||o.stationId!=='ST1'||
 o.stationRevision!==e.stationRevision||o.partnerRevision!==e.partnerRevision||o.worldRevision!==e.worldRevision||
 !near(o.local[0],s.partnerLocal[0],.003)||!near(o.local[1],s.partnerLocal[1],.003))
  return {ok:false,reason:'Нужен новый отсчёт настоящей призмы в текущем положении вехи; старый отсчёт не действует.'};
 const m=validateE03Mark(marking);if(!m.ok)return m;
 const xy=[o.local[0],o.local[1]],l=lineAt(base,xy);
 if(l.offsetLeft<=0)return {ok:false,reason:'Выноска оказалась справа от A→B. Зеркальная сторона запрещена.'};
 if(Math.abs(l.station-k.pk)>E03_STAKE_TOL||Math.abs(l.offsetLeft-3)>E03_STAKE_TOL||Math.hypot(xy[0]-k.local[0],xy[1]-k.local[1])>E03_STAKE_TOL)
  return {ok:false,reason:'Смещение или пикет выноски не соответствует заданной линии; уточните положение вехи.'};
 e.worldRevision++;
 const p={u:round(xy[0]),v:round(xy[1]),station:round(l.station),offsetLeft:round(l.offsetLeft),marking:m.marking,placedFromStation:'ST1',sourceObsId:obsId,partnerRevision:e.partnerRevision,revision:e.worldRevision,placedAt:ts};
 s.stakes[slot]=p;e.lastPartnerObsId=null;
 if(s.stakes.W1&&s.stakes.W2)e.phase='st2-setup';
 event(s,{type:'stake',slot,obsId,marking:m.marking,ts});return {ok:true,stake:clone(p)};
}
export function placeE03Stake(s,slot,obsId,marking){
 const r=placeInternal(s,slot,obsId,marking,Date.now());
 if(!r.ok)reject(s,r.reason,{slot,obsId,marking});
 return r;
}
function stationInternal(s,st,ts){
 const e=s.e03;
 if(st===s.stationId)return {ok:true,unchanged:true};
 if(st!=='ST2'||s.stationId!=='ST1'||e.phase!=='st2-setup'||!s.stakes.W1||!s.stakes.W2||!finite(ts))
  return {ok:false,reason:'Независимая ST2 доступна только после обеих реальных рисок ST1.'};
 s.stationId='ST2';e.stationRevision++;e.worldRevision++;e.partnerRevision++;
 s.partnerLocal=[2,3];e.lastPartnerObsId=null;event(s,{type:'station',stationId:st,ts});return {ok:true};
}
export function enterE03Station(s,st){const r=stationInternal(s,st,Date.now());if(!r.ok)reject(s,r.reason);return r}
function evaluate(s,subm){
 const e=s.e03,base=coordinates(s),w1=byId(s,e.checkIds[0]),w2=byId(s,e.checkIds[1]),bs=byId(s,e.st2BaseId);
 if(e.phase!=='report-ready'||!base||!w1||!w2||!bs||s.stationId!=='ST2'||!s.stakes.W1||!s.stakes.W2)
  return {errors:['Нужны обе базовые призмы ST1, две закреплённые риски, новая привязка и независимые W1/W2 с ST2.']};
 const errors=[],l1=lineAt(base,w1.local),l2=lineAt(base,w2.local),span=Math.hypot(w2.local[0]-w1.local[0],w2.local[1]-w1.local[1]),offset=(l1.offsetLeft+l2.offsetLeft)/2;
 for(const [w,p,l,slot] of [[w1,s.stakes.W1,l1,'W1'],[w2,s.stakes.W2,l2,'W2']]){
  if(w.stationId!=='ST2'||w.stakeRevision!==p.revision||Math.hypot(w.local[0]-p.u,w.local[1]-p.v)>.012||
   Math.abs(l.station-E03_SLOTS[slot].pk)>E03_STAKE_TOL||Math.abs(l.offsetLeft-3)>E03_STAKE_TOL||!validateE03Mark(p.marking).ok)errors.push('Независимый контроль '+slot+' не подтверждён.');
 }
 if(bs.stationId!=='ST2'||!near(span,5,E03_STAKE_TOL))errors.push('Между выносками не подтверждена длина 5 м с ST2.');
 const v={spanM:num(subm?.spanM),offsetFromAB:num(subm?.offsetFromAB),side:String(subm?.side??'').trim().toLowerCase()};
 if(!near(v.spanM,span,.030))errors.push('Длина W1–W2 не совпадает с независимыми отсчётами.');
 if(!near(v.offsetFromAB,offset,.030))errors.push('Отстояние не совпадает с независимыми отсчётами.');
 if(!/^(влево|слева|left)$/.test(v.side)||offset<=0)errors.push('Подтвердите левую сторону A→B.');
 if(errors.length)return {errors};
 return {errors:[],report:{baseline:round(base.length),span:round(span),offsetW1:round(l1.offsetLeft),offsetW2:round(l2.offsetLeft),offset:round(offset),
   side:'left',baseIds:[...e.baseIds],st2BaseId:e.st2BaseId,checkIds:[...e.checkIds],submission:v}};
}
function act(s,report){
 const base=coordinates(s),witnesses=['W1','W2'].map((slot,i)=>{const p=s.stakes[slot],o=byId(s,report.checkIds[i]);
   const actual=o.local.slice(0,2).map(round);return {slot,placementObsId:p.sourceObsId,checkObsId:o.id,coords:actual,marking:p.marking,
    restoredFencePoint:[round(actual[0]-base.left[0]),round(actual[1]-base.left[1])],stakeRevision:p.revision}});
 return {type:'fence-reconstruction-witnesses',baseIds:[...report.baseIds],witnesses,restoredLine:witnesses.map(w=>w.restoredFencePoint),
   missingPanelAfterShifts:2,recoveryByAnotherCrew:true,studentVehicleAuthorization:false};
}
function gradeInternal(s,subm,ts){
 if(s.e03.phase==='accepted')return {passed:true,progressAwarded:1,errors:[],summary:'Акт и независимый контроль сохранены.',newlyAccepted:false};
 const result=evaluate(s,subm);if(result.errors.length||!finite(ts))return {passed:false,progressAwarded:0,errors:result.errors,summary:'Независимый контроль ещё не подтверждён.'};
 const e=s.e03;e.report={...result.report,acceptedAt:ts};e.trace=act(s,e.report);e.phase='accepted';s.passed=true;s.progressAwarded=1;
 event(s,{type:'grade',sub:result.report.submission,ts});
 return {passed:true,progressAwarded:1,errors:[],summary:'Выноски проверены с ST2. Длина '+e.report.span.toFixed(3)+' м, отстояние '+e.report.offset.toFixed(3)+' м слева. Акт восстановления ограждения сохранён.',newlyAccepted:true};
}
export function gradeE03Measured(s,subm){return gradeInternal(s,subm,Date.now())}
export function serializeE03(s){return {schema:E03_SCHEMA,missionId:'E03',stationId:s.stationId,e03:clone(s.e03),partnerLocal:clone(s.partnerLocal),stakes:clone(s.stakes),observations:clone(s.observations),rejected:clone(s.rejected),passed:Boolean(s.passed),progressAwarded:s.progressAwarded}}
export function validateSavedE03(raw){
 if(raw?.schema!==E03_SCHEMA||raw.missionId!=='E03'||raw.e03?.version!==E03_SCHEMA||!Array.isArray(raw.e03.events)||raw.e03.events.length>10000||!Array.isArray(raw.rejected)||!Array.isArray(raw.observations))return false;
 const s=fresh();
 try{
  for(const x of raw.e03.events){
   let r;if(x.type==='observation')r=recordInternal(s,x.obs,x.ts);
   else if(x.type==='partner')r=moveInternal(s,x.uv,x.ts);
   else if(x.type==='stake')r=placeInternal(s,x.slot,x.obsId,x.marking,x.ts);
   else if(x.type==='station')r=stationInternal(s,x.stationId,x.ts);
   else if(x.type==='grade'){const g=gradeInternal(s,x.sub,x.ts);r={ok:g.passed&&g.newlyAccepted}}
   else return false;
   if(!r?.ok)return false;
  }
  s.rejected=clone(raw.rejected);
  return same(serializeE03(s),raw);
 }catch{return false}
}
export function validateCompletedE03(raw){return validateSavedE03(raw)&&raw.e03.phase==='accepted'&&raw.passed===true&&raw.progressAwarded===1}
export function e03WorldSnapshot(s){
 return {stationId:s.stationId,stationRevision:s.e03.stationRevision,worldRevision:s.e03.worldRevision,partnerRevision:s.e03.partnerRevision,
  partnerENU:add(E03_ORIGIN,[...s.partnerLocal,0]),stakes:Object.fromEntries(['W1','W2'].map(k=>[k,s.stakes[k]?{positionENU:add(E03_ORIGIN,[s.stakes[k].u,s.stakes[k].v,0]),revision:s.stakes[k].revision}:null]))};
}

