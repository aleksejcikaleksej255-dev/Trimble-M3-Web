// U01-specific physical evidence, orientation, two independent sets and replayable receipt.
// Source scenario geometry: a7530a4; G06-R2 issued date is explicit authored exercise metadata.
export const U01_SCHEMA='geolab.u01.measurement/v1';
export const U01_REV='Г06-R2', U01_ISSUED='2026-12-28', U01_SOURCE='Г05 → Г06 / ORI';
export const U01_ST={D1:[46.5,45,21.50683],D2:[74.5,62.5,21.50683]};
export const U01_ORI='MEAS_U01_ORI', U01_EXT='MEAS_U01_EXT_CTRL';
export const U01_TARGETS={
 normal:{MEAS_U01_P1:[50,48,21.5],MEAS_U01_P2:[68.002,48,21.5],MEAS_U01_P3:[68.002,59.998,21.5],MEAS_U01_P4:[50,59.998,21.5]},
 swap:{WRONG_U01_SWAP_P1:[65,45.248,21.5],WRONG_U01_SWAP_P2:[65,63.25,21.5],WRONG_U01_SWAP_P3:[53.002,63.25,21.5],WRONG_U01_SWAP_P4:[53.002,45.248,21.5]},
 fixed:{[U01_ORI]:[62,46.2,21.5],[U01_EXT]:[80.002,53.999,21.5]},
};
const FINGERPRINT={
 'u01-playable':'6be4e51ce56b7d788c02553c14c92fbd604dca8f7444842331881fbd08db2fb5',
 'u01-reference':'dbfe0351c852d0bc9704de3444da0328953bca5d53c6453d1cc7aa5699b8a96e',
 'u01-swap':'691081125cba832ecb592bea8579b4ecb954f4baeb446b788e2eda963312ffba',
};
const R=Math.PI/180,norm=x=>((x%360)+360)%360, ad=(x,y)=>Math.abs(norm(x-y+180)-180);
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])), plan=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const az=(a,b)=>norm(Math.atan2(b[0]-a[0],b[1]-a[1])/R);
const near=(a,b,t)=>Number.isFinite(a)&&Math.abs(a-b)<=t;
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const clone=o=>JSON.parse(JSON.stringify(o)); const json=o=>JSON.stringify(o);
const targetNames=mode=>[U01_ORI,...Object.keys(U01_TARGETS[mode]),U01_EXT];
// Relative instrument circle: arbitrary conventional zero at each actual station, initialized in the scenario.
const zero={D1:17.321,D2:336.334};
export const u01Circle=(s,global)=>(norm(global-zero[s]));
const freshEpoch=(id,mode)=>({id,mode,records:[],refusal:null});
export const newU01=()=>({schema:U01_SCHEMA,epochs:[freshEpoch(1,'normal')],receipt:null});
export const activeU01=s=>s.u01?.epochs?.at(-1);
const expectedAsset=(mode,name)=>name===U01_EXT||name===U01_ORI?'u01-reference':mode==='swap'?'u01-swap':'u01-playable';
const supportedName=(mode,name)=>Object.hasOwn(U01_TARGETS[mode],name)||Object.hasOwn(U01_TARGETS.fixed,name);
const complete=(epoch,st)=>targetNames(epoch.mode).every(n=>epoch.records.some(o=>o.stationId===st&&o.nodeName===n));
export function u01Next(state,station=state.stationId){
 const e=activeU01(state); if(!e)return null;
 return targetNames(e.mode).find(n=>!e.records.some(o=>o.stationId===station&&o.nodeName===n))||null;
}
export function u01CanStation(state,st){
 const e=activeU01(state);return Boolean(e&&U01_ST[st]&&(st==='D1'||complete(e,'D1')));
}
export function switchU01Epoch(state,wantSwap){
 const e=activeU01(state),mode=wantSwap?'swap':'normal';
 if(!e||state.passed)return {ok:false,reason:'Серия уже закрыта.'};
 if(e.mode===mode)return {ok:true,unchanged:true};
 if(e.mode==='swap'&&!e.refusal)return {ok:false,reason:'Сначала выполните контроль спорной схемы и оформите отказ.'};
 state.u01.epochs.push(freshEpoch(e.id+1,mode));state.u01SwapTrap=Boolean(wantSwap);
 state.stationId='D1';state.lastGrade=null;state.passed=false;
 return {ok:true};
}
export function u01RecordValid(o,epoch){
 if(!o||!epoch||!Number.isFinite(o.haDeg)||o.haDeg<0||o.haDeg>=360||!Number.isFinite(o.vaDeg)||o.vaDeg<0||o.vaDeg>180||o.u01Epoch!==epoch.id||o.u01Mode!==epoch.mode||!U01_ST[o.stationId]||!supportedName(epoch.mode,o.nodeName)) return false;
 const st=U01_ST[o.stationId],name=o.nodeName,center=U01_TARGETS[epoch.mode][name]||U01_TARGETS.fixed[name],asset=expectedAsset(epoch.mode,name);
 if(o.u01Asset!==asset||o.u01AssetPin!==FINGERPRINT[asset]||o.u01Material!==(epoch.mode==='swap'&&asset==='u01-swap'?'SwapGls':'PrismGlass')||
    o.edmMode!=='PR'||o.focused!==true||o.kind!==(asset==='u01-swap'?'wrong':'meas')||
    typeof o.u01Token!=='string'||o.u01Token.length<8||
    !vec(o.enu)||!vec(o.u01RawHit)||!vec(o.u01Center)||dist(center,o.u01Center)>.0005||dist(o.enu,o.u01Center)>.00025||
    !Number.isFinite(o.focusDist)||o.focusDist<=0||!Number.isFinite(o.blurPx)||o.blurPx<0||o.blurPx>.65||
    !near(o.hAbs,124+o.enu[2]-20,.0002)||!vec(o.local)||dist(o.local,[o.enu[0]-50,o.enu[1]-48,o.enu[2]-20])>.0003) return false;
 const sd=dist(st,o.enu),hd=plan(st,o.enu),vd=o.enu[2]-st[2],rawsd=dist(st,o.u01RawHit);
 if(!near(o.distance,sd,.00025)||!near(o.hd,hd,.00025)||!near(o.vd,vd,.00025)||!near(o.u01RawSD,rawsd,.00025)||
   sd-rawsd<.001||sd-rawsd>.062||dist(o.u01RawHit,o.u01Center)>.057||
   ad(o.haDeg,az(st,o.enu))>.001||ad(o.u01CircleDeg,u01Circle(o.stationId,o.haDeg))>.001||
   !near(o.vaDeg,Math.acos(vd/sd)/R,.001))return false;
 // Original actual telescope ray—not a synthetic center-only observation. First hit is physically on glass;
 // its ray confirms direction, separate from the calibrated retroreflector's optical center.
 const rawAz=az(st,o.u01RawHit),rawEl=Math.atan2(o.u01RawHit[2]-st[2],plan(st,o.u01RawHit))/R;
 return ad(o.u01RayAz,rawAz)<.01&&near(o.u01RayEl,rawEl,.01);
}
export function recordU01(state,obs){
 const e=activeU01(state);
 if(state.passed||!e||e.refusal||obs.stationId!==state.stationId||!u01RecordValid(obs,e)) return null;
 if(obs.stationId==='D2'&&!complete(e,'D1'))return null;
 const rows=e.records.filter(o=>o.stationId===obs.stationId);
 if((!rows.length&&obs.nodeName!==U01_ORI)||(rows.some(o=>o.nodeName===obs.nodeName)))return null;
 // Whitelist canonical physical fields and allocate our own immutable sequence/time (never trust injected ids).
 const keys=['stationId','nodeName','kind','edmMode','focused','enu','local','hAbs','distance','hd','vd','haDeg','vaDeg','focusDist','blurPx','u01Epoch','u01Mode','u01Token','u01Asset','u01AssetPin','u01Material','u01RawHit','u01RawSD','u01Center','u01RayAz','u01RayEl','u01CircleDeg'];
 const row={id:'O'+String(state.nextObsSeq++).padStart(2,'0'),ts:Date.now()};
 for(const k of keys)row[k]=clone(obs[k]);
 e.records.push(row);state.observations.push(clone(row));state.lastGrade=null;
 return row;
}
const finiteNum=x=>{if(typeof x==='number')return Number.isFinite(x)?x:NaN;return typeof x==='string'&&x.trim()?Number(x.trim().replace(',','.')):NaN;};
const round=(v,n=4)=>Number(v.toFixed(n));
function orientation(rows,st){
 const o=rows.find(x=>x.nodeName===U01_ORI);if(!o)return null;
 const s=U01_ST[st],known=U01_TARGETS.fixed[U01_ORI],bearing=az(s,known);
 const correction=norm(bearing-o.u01CircleDeg);
 return {station:st,observationId:o.id,source:U01_SOURCE,position:s.slice(),used:[U01_ORI],heldOut:[U01_EXT],bearingDeg:bearing,rawCircleDeg:o.u01CircleDeg,correctionDeg:correction,
  baselineM:plan(s,known),measuredBaselineM:o.hd,baselineResidualMm:(o.hd-plan(s,known))*1000};
}
function reduce(row,setup){
 const h=norm(row.u01CircleDeg+setup.correctionDeg)*R,st=setup.position;
 return [st[0]+row.hd*Math.sin(h),st[1]+row.hd*Math.cos(h),st[2]+row.vd];
}
// Assess the independent check both directly in the approved frame and after the plate frame derived from P1/P2 only.
// P3/P4 are held-back shape checks; EXT is never used for setup or transform.
export function computeU01Series(epoch,st){
 const rows=epoch.records.filter(o=>o.stationId===st);const setup=orientation(rows,st);
 const ns=targetNames(epoch.mode).slice(1),selected=ns.map(n=>rows.find(o=>o.nodeName===n));
 if(!setup||selected.some(x=>!x))return null;
 const all=selected.map(o=>reduce(o,setup));const [p1,p2,p3,p4,ex]=all,pts=[p1,p2,p3,p4];
 const links=[plan(p1,p2),plan(p2,p3),plan(p3,p4),plan(p4,p1),plan(p1,p3),plan(p2,p4)],design=[18,12,18,12,Math.hypot(18,12),Math.hypot(18,12)];
 const linkErrors=links.map((x,i)=>(x-design[i])*1000);
 const b=az(p1,p2),dE=ex[0]-80,dN=ex[1]-54;
 const east=[Math.sin(b*R),Math.cos(b*R)],north=[-east[1],east[0]],estimate=[p1[0]+30*east[0]+6*north[0],p1[1]+30*east[1]+6*north[1]];
 const extTieMm=plan(ex,estimate)*1000;
 const closureCorners=[p3,p4].map((p,i)=>plan(p,[p1[0]+(i===0?18*east[0]:0)+12*north[0],p1[1]+(i===0?18*east[1]:0)+12*north[1]])*1000);
 return {station:st,setup,obsIds:selected.map(x=>x.id),points:pts,ext:ex,links,linkErrorsMm:linkErrors,bearingDeg:b,orientationDifferenceDeg:ad(b,90),
   extResidualMm:[dE*1000,dN*1000],extModMm:Math.hypot(dE,dN)*1000,independentTransformResidualMm:extTieMm,closureCornersMm:closureCorners};
}
function checks(epoch){
 const d1=computeU01Series(epoch,'D1'),d2=computeU01Series(epoch,'D2'),errors=[];
 if(!d1||!d2)return {errors:['Требуются две независимые серии: ориентирование ORI, четыре пластины и внешний контроль.'],d1,d2};
 const repeat=d1.points.map((p,i)=>plan(p,d2.points[i])*1000);
 const repeatLink=d1.links.map((v,i)=>Math.abs(v-d2.links[i])*1000);
 const repeatExt=plan(d1.ext,d2.ext)*1000;
 const geometry=[d1,d2].every(s=>s.linkErrorsMm.every(x=>Math.abs(x)<=5.00001)&&
   s.closureCornersMm.every(x=>x<=5.00001)&&Math.abs(s.setup.baselineResidualMm)<=5.00001)&&repeat.every(x=>x<=5.00001)&&repeatLink.every(x=>x<=5.00001)&&repeatExt<=6.00001;
 const independent=[d1,d2].every(s=>s.extModMm<=6.00001&&s.independentTransformResidualMm<=6.00001);
 const aligned=[d1,d2].every(s=>s.orientationDifferenceDeg<.016); // 5 mm over 18 m
 const measuredSwap=geometry&&[d1,d2].every(s=>Math.abs(s.orientationDifferenceDeg-90)<.016&&s.independentTransformResidualMm>6);
 if(!geometry)errors.push('Геометрия или повтор превышают допуск связей 5 мм.');
 if(!independent)errors.push('Независимый контроль не подтверждает перенесённую систему.');
 if(!aligned)errors.push('Направление перенесённой системы не согласовано с исходной системой.');
 return {errors,d1,d2,repeatMm:repeat,repeatLinkMm:repeatLink,repeatExtMm:repeatExt,geometry,independent,aligned,measuredSwap};
}
function correctFields(sub,c,mode){
 const errors=[];
 if(sub.controlPointId!==U01_EXT)errors.push('Контрольный пункт не должен участвовать в установке или определении переноса.');
 if(sub.revision?.trim()!==U01_REV||sub.revisionDate!==U01_ISSUED)errors.push('Сверьте ревизию и дату утверждённой опоры.');
 if(sub.verdict!==(mode==='normal'?'Принять':'Отказ (разворот 90°)'))errors.push('Решение должно соответствовать измеренному контролю.');
 if(c.d1&&mode==='normal'){
  const values=[['side1',c.d1.links[0],.001],['side2',c.d1.links[1],.001],['diag',c.d1.links[4],.001],['extModMm',c.d1.extModMm,.15]];
  if(values.some(([key,v,t])=>!near(finiteNum(sub[key]),v,t)))errors.push('Проверьте значения: стороны, диагональ и модуль внешней невязки.');
 }
 return errors;
}
function receipt(epoch,sub,c,history){
 return {schema:U01_SCHEMA,missionId:'U01',epoch:epoch.id,source:U01_SOURCE,revision:U01_REV,issued:U01_ISSUED,
  submission:{...sub},setupUsed:[U01_ORI],transformUsed:['P1','P2'],heldOut:['P3','P4',U01_EXT],series:[clone(c.d1),clone(c.d2)],
  repeatMm:clone(c.repeatMm),repeatLinkMm:clone(c.repeatLinkMm),repeatExtMm:c.repeatExtMm,obsIds:epoch.records.map(x=>x.id),
  refusedEpochs:history.filter(x=>x.refusal).map(x=>({id:x.id,obsIds:x.records.map(r=>r.id),refusal:clone(x.refusal)})),
  trace:{kind:'layout-zones-next-shift',handoff:'foreman',allowed:'guarded-layout-zones',noNewFloor:true}};
}
export function gradeU01Strict(state,sub={}){
 const e=activeU01(state);if(!e||!validateResumedU01(state))return {passed:false,errors:['Журнал не прошёл проверку целостности. Начните новый контроль.'],summary:'Журнал не подтверждён.'};
 // Already accepted receipt may only be recovered, never changed.
 if(state.passed&&validateCompletedU01(state))return state.lastGrade;
 const clean={controlPointId:String(sub.controlPointId??''),side1:String(sub.side1??''),side2:String(sub.side2??''),diag:String(sub.diag??''),extModMm:String(sub.extModMm??''),revision:String(sub.revision??''),revisionDate:String(sub.revisionDate??''),verdict:String(sub.verdict??'')};
 const c=checks(e),field=correctFields(clean,c,e.mode);let passed=false,swapDetected=false,errors=[...c.errors,...field];
 if(e.mode==='swap'&&c.measuredSwap&&field.length===0){
  e.refusal={submission:clean,orientationDifferenceDeg:[c.d1.orientationDifferenceDeg,c.d2.orientationDifferenceDeg],independentResidualMm:[c.d1.independentTransformResidualMm,c.d2.independentTransformResidualMm],obsIds:e.records.map(x=>x.id)};
  swapDetected=true;errors=['Разворот подтверждён независимыми измерениями. Отказ записан. Вернитесь к исходной схеме и выполните обе серии заново.'];
 } else if(e.mode==='normal'&&errors.length===0&&c.d1&&c.d2){
  state.u01.receipt=receipt(e,clean,c,state.u01.epochs);passed=true;
 }
 // Store only the player's last rejected report in this specific epoch. Never grade from it.
 if (!passed && !swapDetected && !e.refusal) e.reportDraft=clean;
 else delete e.reportDraft;
 state.passed=passed;
 const result={passed,swapDetected,errors,metrics:c.d1?{side1M:round(c.d1.links[0]),side2M:round(c.d1.links[1]),diagM:round(c.d1.links[4]),extModMm:round(c.d1.extModMm,2),series:[c.d1,c.d2],repeatMm:c.repeatMm}:null,
   summary:passed?'Система Г06 подтверждена двумя независимыми сериями. Схема передана прорабу; следующая смена — ограждённые участки разбивки.':swapDetected?'Измеренный отказ сохранён. Требуется свежая серия.':'Контроль не завершён.'};
 state.lastGrade=result;return result;
}
function replay(raw,requireReceipt){
 try{
  if(raw?.missionId!=='U01'||raw.schema!=='geolab.ec0610/v1'||raw.u01?.schema!==U01_SCHEMA||!Array.isArray(raw.u01.epochs)||!raw.u01.epochs.length||!Array.isArray(raw.observations))return false;
  const es=raw.u01.epochs,flat=[];let seq=1,prevTs=0;
  for(let i=0;i<es.length;i++){
   const e=es[i];if(e.id!==i+1||e.mode!==(i%2?'swap':'normal')||!Array.isArray(e.records)||e.records.length>12)return false;
   const partial=freshEpoch(e.id,e.mode);
   for(const o of e.records){
    if(!u01RecordValid(o,e)||o.id!=='O'+String(seq++).padStart(2,'0')||!Number.isFinite(o.ts)||o.ts<prevTs)return false;
    prevTs=o.ts;const rs=partial.records.filter(x=>x.stationId===o.stationId);
    if((!rs.length&&o.nodeName!==U01_ORI)||rs.some(x=>x.nodeName===o.nodeName)||(o.stationId==='D2'&&!complete(partial,'D1')))return false;
    partial.records.push(o);flat.push(o);
   }
   if(e.refusal){
    const c=checks(e);if(e.mode!=='swap'||!c.measuredSwap||correctFields(e.refusal.submission,c,'swap').length||
      json(e.refusal.obsIds)!==json(e.records.map(x=>x.id))||json(e.refusal.orientationDifferenceDeg)!==json([c.d1.orientationDifferenceDeg,c.d2.orientationDifferenceDeg])||
      json(e.refusal.independentResidualMm)!==json([c.d1.independentTransformResidualMm,c.d2.independentTransformResidualMm]))return false;
   } else if(i<es.length-1&&e.mode==='swap')return false;
  }
  const last=es.at(-1);if(json(flat)!==json(raw.observations)||raw.nextObsSeq!==seq||raw.u01SwapTrap!==(last.mode==='swap')||!u01CanStation(raw,raw.stationId))return false;
  if(!requireReceipt&&!raw.passed)return raw.u01.receipt===null;
  if(raw.passed!==true||raw.lastGrade?.passed!==true||last.mode!=='normal'||!raw.u01.receipt)return false;
  const c=checks(last),sub=raw.u01.receipt.submission;
  return c.errors.length===0&&correctFields(sub,c,'normal').length===0&&json(raw.u01.receipt)===json(receipt(last,sub,c,es));
 }catch{return false;}
}
export const validateCompletedU01=raw=>replay(raw,true);
export const validateResumedU01=raw=>replay(raw,false);
export function u01PhysicalMeta(hit,cfg,v,center){
 // center is computed from ACTUAL loaded glass geometry; original physical first-hit coordinates are retained.
 return {u01Epoch:cfg.u01Epoch,u01Mode:cfg.u01Swap?'swap':'normal',u01Token:cfg.u01Token,u01Asset:hit.assetId,
  u01AssetPin:FINGERPRINT[hit.assetId],u01Material:hit.u01Material,u01RawHit:hit.enu.slice(),u01RawSD:hit.distance,
  u01Center:center.slice(),u01RayAz:v.h,u01RayEl:v.e,u01CircleDeg:u01Circle(cfg.stationId,az(cfg.stationENU,center))};
}
export function u01Guidance(state,station=state.stationId){
 const e=activeU01(state),n=u01Next(state,station);
 if(!n)return null;
 const enu=U01_TARGETS[e.mode][n]||U01_TARGETS.fixed[n];
 return {node:n,station,label:n===U01_ORI?'ORI':n===U01_EXT?'EXT_CTRL':n.slice(-2),enu:enu.slice(),hint:n===U01_ORI?'Ориентирование по утверждённой опоре':n===U01_EXT?'Независимый контроль':'Съёмка отражателя, MSR1'};
}
export function u01Protocol(state){
 return JSON.stringify({format:'GeoLab U01 educational survey journal, metres/degrees',projectSource:U01_SOURCE,revision:U01_REV,issued:U01_ISSUED,epochs:state.u01.epochs.map(({reportDraft,...epoch})=>epoch),receipt:state.u01.receipt},null,2);
}
// Fail closed on actually loaded variant bytes, not just filenames.
// Other missions' GLBs never enter the digest path.
export async function verifyU01OpticalAsset(path,raw){
 const name=String(path).split('/').at(-1);
 const id=({'kit-u01-playable-optical.glb':'u01-playable','kit-u01-swap-optical.glb':'u01-swap','kit-u01-reference-optical.glb':'u01-reference'})[name];
 if(!id)return;
 if(!globalThis.crypto?.subtle)throw new Error('U01 optical asset digest unavailable');
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
 const pin=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(pin!==FINGERPRINT[id])throw new Error('U01 optical asset differs from verified geometry: '+name);
}
