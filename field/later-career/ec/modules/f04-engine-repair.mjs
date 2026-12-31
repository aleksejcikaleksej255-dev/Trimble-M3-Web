// F04-only state, real observations, chronological bindings and strict receipt replay.
// Does not change other mission behavior; legacy unversioned readings remain visible but
// cannot silently satisfy repaired acceptance. Canon GeoLab-Career-Astra-v1.1 F04.
import {F04_BATTERBOARDS,F01_CATALOG,bldToEnu,enuToBld,INSTRUMENT_HI} from './specs-06-10.mjs';
const VERSION='F04-verified-geometry-v2', DEG=Math.PI/180, TOL=.015;
const refs={MEAS_REF_K1_PRISM:[F01_CATALOG.K1.e,F01_CATALOG.K1.n],MEAS_REF_K2_PRISM:[F01_CATALOG.K2.e,F01_CATALOG.K2.n],MEAS_REF_K4_PRISM:[F01_CATALOG.K4.e,F01_CATALOG.K4.n]};
const stations={K1:refs.MEAS_REF_K1_PRISM,K4:refs.MEAS_REF_K4_PRISM};
const acceptedRef={K1:new Set(['MEAS_REF_K2_PRISM','MEAS_REF_K4_PRISM']),K4:new Set(['MEAS_REF_K1_PRISM','MEAS_REF_K2_PRISM'])};
const glassMats=new Set(['PrismGlass','PGls','BBPrismGlass']);
const finiteVec=(v,n=3)=>Array.isArray(v)&&v.length>=n&&v.slice(0,n).every(Number.isFinite);
const dist2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const dist3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const bearing=(a,b)=>(Math.atan2(b[0]-a[0],b[1]-a[1])/DEG+360)%360;
const adiff=(a,b)=>Math.abs(((a-b+540)%360+360)%360-180);
const num=x=>{if(typeof x==='number')return Number.isFinite(x)?x:NaN;const s=String(x??'').trim().replace(/\s+/g,'').replace(',','.');return s?Number(s):NaN;};
const fail=reason=>({ok:false,reason});
function stateF04(s){
  if(s.missionId!=='F04')throw Error('F04 state required');
  if(s.f04Repair?.version!==VERSION){
    s.f04Repair={version:VERSION,stationId:s.stationId,stationRev:0,motionRev:0,boardRev:0,ordinal:0,consumedIds:[...new Set(Object.values(s.batterboards||{}).map(x=>x.obsId).filter(Boolean))],transferFingerprint:null};
    s.exportImportVerified=false;s.passed=false;
  }
  return s.f04Repair;
}
function invalidate(s){const f=stateF04(s);f.transferFingerprint=null;s.exportImportVerified=false;s.passed=false;}
export function f04SwitchStation(s,next){const f=stateF04(s);if(!stations[next])return false;if(f.stationId!==next){f.stationId=next;f.stationRev++;f.ordinal++;}s.stationId=next;return true;}
export function f04MotionChanged(s,next){const f=stateF04(s);const p=s.partnerENU;if(!finiteVec(p)||!finiteVec(next)||dist2(p,next)>1e-6){f.motionRev++;f.ordinal++;}}
export function f04RecordObservation(s,o){
  const f=stateF04(s);
  if(f.stationId!==s.stationId&&stations[s.stationId])f04SwitchStation(s,s.stationId);
  o.f04Meta={version:VERSION,ordinal:++f.ordinal,stationId:s.stationId,stationRev:f.stationRev,motionRev:f.motionRev,boardRev:f.boardRev,partnerENU:Array.isArray(s.partnerENU)?[...s.partnerENU]:null};
  invalidate(s);
}
function validPR(o){
  const m=o?.f04Meta,c=o?.f04Calibration;
  if(!o?.focused||o.edmMode!=='PR'||!m||m.version!==VERSION||m.stationId!==o.stationId||!stations[o.stationId]||!Number.isInteger(m.ordinal)||m.ordinal<=0||!Number.isInteger(m.stationRev)||!Number.isInteger(m.motionRev)||!Number.isInteger(m.boardRev)||!finiteVec(o.enu)||!Number.isFinite(o.hd)||o.hd<=.12||!Number.isFinite(o.haDeg)||!Number.isFinite(o.distance)||o.distance<=.12||Math.abs(o.hd-dist2(o.enu,stations[o.stationId]))>.002)return false;
  // Valid actual glass return only; calibrated distance must remain on the actual ray,
  // derived from first actual glass surface and its geometry center, not arbitrary 70mm offset.
  if(!c||!glassMats.has(c.material)||!finiteVec(c.rawENU)||!finiteVec(c.centerENU)||!finiteVec(c.returnENU)||!Number.isFinite(c.lateralM)||c.lateralM<0||c.lateralM>.018||!Number.isFinite(c.calibrationM)||c.calibrationM<0||c.calibrationM>.085||dist3(o.enu,c.returnENU)>.00025||dist3(c.returnENU,c.centerENU)>.0185||Math.abs(dist3(c.rawENU,c.returnENU)-c.calibrationM)>.0005)return false;
  const st=[...stations[o.stationId],INSTRUMENT_HI.focus],rd=dist3(c.rawENU,st),retD=dist3(c.returnENU,st);
  if(!(rd>.12)||Math.abs(o.distance-retD)>.0005||Math.abs(retD-rd-c.calibrationM)>.0005)return false;
  const d=c.rawENU.map((x,i)=>(x-st[i])/rd),proj=c.centerENU.reduce((sum,x,i)=>sum+(x-st[i])*d[i],0),p=st.map((x,i)=>x+d[i]*proj);
  if(dist3(p,c.returnENU)>.0007||Math.abs(dist3(p,c.centerENU)-c.lateralM)>.0007)return false;
  return true;
}
function validRef(o,st){if(!validPR(o)||o.stationId!==st||!acceptedRef[st]?.has(o.nodeName))return false;const ref=refs[o.nodeName];return dist2(o.enu,ref)<=TOL&&Math.abs(o.hd-dist2(stations[st],ref))<=TOL;}
function orientationBefore(s,o,st,boardRev=null){
  const m=o?.f04Meta;if(!m)return null;
  return [...s.observations].reverse().find(x=>validRef(x,st)&&x.f04Meta.stationRev===m.stationRev&&x.f04Meta.ordinal<m.ordinal&&(boardRev===null||x.f04Meta.boardRev===boardRev))||null;
}
function fromStation(st,bs,o){if(!validPR(o)||!validRef(bs,st)||o.stationId!==st)return null;const p=stations[st],heading=bearing(p,refs[bs.nodeName])-bs.haDeg,az=(o.haDeg+heading)*DEG;const e=p[0]+o.hd*Math.sin(az),n=p[1]+o.hd*Math.cos(az);return Number.isFinite(e)&&Number.isFinite(n)?[e,n,0]:null;}
// Predict the contribution of the current backsight alone to stakeout error.
export function f04OrientationRisk(s,slot){
  if(!slot||s.stationId!=='K1')return false;
  const bs=s.observations.findLast(o=>o.f04Meta?.stationRev===s.f04Repair?.stationRev&&validRef(o,'K1'));
  if(!bs)return false;
  const angle=adiff(bearing(stations.K1,refs[bs.nodeName]),bs.haDeg)*DEG;
  return 2*dist2(stations.K1,slot.enu)*Math.sin(angle/2)>TOL;
}
function surveyPartner(s,o,slot,requireCurrent){
  if(!validPR(o)||o.stationId!=='K1'||o.nodeName!=='MEAS_PARTNER_PRISM'||!finiteVec(o.f04Meta.partnerENU)||dist2(o.f04Calibration.centerENU,o.f04Meta.partnerENU)>.002||dist2(o.enu,o.f04Meta.partnerENU)>.0185)return null;
  if(requireCurrent){const f=stateF04(s);if(s.stationId!=='K1'||o.f04Meta.stationRev!==f.stationRev||o.f04Meta.motionRev!==f.motionRev||dist2(o.enu,s.partnerENU)>.0185||[...s.observations].reverse().find(x=>x.nodeName==='MEAS_PARTNER_PRISM'&&x.f04Meta?.stationRev===f.stationRev&&x.f04Meta?.motionRev===f.motionRev)?.id!==o.id)return null;}
  const bs=orientationBefore(s,o,'K1');if(!bs)return null;
  const enu=fromStation('K1',bs,o);if(!enu||dist2(enu,o.enu)>TOL)return null;
  const errMm=dist2(enu,slot.enu)*1000;
  return {enu,errMm,bsId:bs.id};
}
export function f04PlaceBatterboard(s,slotId,obsId){
  const f=stateF04(s),slot=F04_BATTERBOARDS.find(x=>x.id===slotId);
  if(!slot)return fail('Неизвестная выноска.');
  if(s.stationId!=='K1')return fail('Разбивка выполняется со станции K1. K4 — только независимый контроль.');
  if(f.consumedIds.includes(obsId)||Object.values(s.batterboards||{}).some(x=>x.obsId===obsId))return fail('Этот замер уже израсходован. Возьмите новую веху/новый отсчёт.');
  const o=s.observations.find(x=>x.id===obsId);const q=surveyPartner(s,o,slot,true);
  if(!q&&f04OrientationRisk(s,slot))return fail('На таком расстоянии ошибка ориентирования превышает 15 мм. Точнее наведитесь на центр K2, нажмите MSR1 и повторите замер вехи.');
  if(!q)return fail('Нужен новый отсчёт по реальному стеклу вехи с текущей станции K1 после ориентирования и последнего перемещения.');
  if(!Number.isFinite(q.errMm)||q.errMm>15)return fail(`Отклонение выноски ${slot.id} ${q.errMm.toFixed(1)} мм (допуск 15 мм). Подайте новую команду напарнику.`);
  const [u,v]=enuToBld(q.enu[0],q.enu[1]);
  const board={id:slot.id,nodeName:slot.nodeName,u:Number(u.toFixed(4)),v:Number(v.toFixed(4)),enu:[Number(q.enu[0].toFixed(4)),Number(q.enu[1].toFixed(4)),0],obsId:o.id,errMm:Number(q.errMm.toFixed(1)),f04Generation:++f.boardRev,f04PlacedOrdinal:++f.ordinal,f04OrientationId:q.bsId};
  s.batterboards[slotId]=board;f.consumedIds.push(o.id);invalidate(s);return {ok:true,batterboard:board};
}
// Exact native FOCUS TSV; no header-only "import", no acceptance of changed rows/units/IDs.
const HEADER='id\tstation\tnode\tkind\tedm\tE_m\tN_m\tH_m\tSD_m\tHA_deg\tVA_deg\tcode';
const fix=x=>Number(x??0).toFixed(4);
export function f04ExpectedTransfer(s){return [HEADER,...s.observations.map(o=>[o.id,o.stationId,o.nodeName,o.kind,o.edmMode,o.enu?.[0]?.toFixed(4)??'',o.enu?.[1]?.toFixed(4)??'',fix(o.hAbs),fix(o.distance),fix(o.haDeg),fix(o.vaDeg),o.breakCode||''].join('\t'))].join('\n');}
const normalizeTSV=x=>String(x??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
function transferStamp(s){return JSON.stringify([f04ExpectedTransfer(s),s.observations.map(o=>[o.id,o.hd,o.f04Meta,o.f04Calibration]),Object.values(s.batterboards||{}).map(x=>[x.id,x.obsId,x.enu,x.f04Generation,x.f04PlacedOrdinal])]);}
export function f04MarkVerifiedTransfer(s,payload){const f=stateF04(s);const expected=f04ExpectedTransfer(s);const ok=s.observations.length>0&&normalizeTSV(s.lastExportPayload)===expected&&normalizeTSV(payload)===expected;s.exportImportVerified=ok;f.transferFingerprint=ok?transferStamp(s):null;return ok;}
export function f04TransferCurrent(s){const f=stateF04(s);return Boolean(s.exportImportVerified&&f.transferFingerprint&&normalizeTSV(s.lastExportPayload)===f04ExpectedTransfer(s)&&f.transferFingerprint===transferStamp(s));}
function gradeBoard(s,slot,used,errors){
  const f=stateF04(s),r=s.batterboards?.[slot.id];if(!r){errors.push(`Нет выноски ${slot.id}.`);return null;}
  if(used.has(r.obsId)||!f.consumedIds.includes(r.obsId)){errors.push(`Неподтверждённая или повторная привязка замера ${slot.id}.`);return null;}used.add(r.obsId);
  const o=s.observations.find(x=>x.id===r.obsId),q=surveyPartner(s,o,slot,false);
  if(!q||!finiteVec(r.enu)||!Number.isFinite(r.errMm)||!Number.isInteger(r.f04Generation)||r.f04Generation>f.boardRev||!Number.isInteger(r.f04PlacedOrdinal)||r.f04PlacedOrdinal<=o.f04Meta.ordinal||r.f04OrientationId!==q.bsId||q.errMm>15||dist2(r.enu,q.enu)>.0002){errors.push(`Выноска ${slot.id} требует подтверждённого свежего замера.`);return null;}
  return r;
}
function independentPair(s,aw,dw,errors){
  const f=stateF04(s);if(!aw||!dw)return null;
  const valid=s.observations.filter(o=>validPR(o)&&o.stationId==='K4'&&o.f04Meta.boardRev===f.boardRev);
  const a=[...valid].reverse().find(o=>o.nodeName==='MEAS_BB_AW'&&o.f04Meta.ordinal>aw.f04PlacedOrdinal),d=[...valid].reverse().find(o=>o.nodeName==='MEAS_BB_DW'&&o.f04Meta.ordinal>dw.f04PlacedOrdinal);
  if(!a||!d||a.f04Meta.stationRev!==d.f04Meta.stationRev){errors.push('После установки всех выносок измерьте A/W и D/W с независимой станции K4 в одной установке.');return null;}
  const ba=orientationBefore(s,a,'K4',f.boardRev),bd=orientationBefore(s,d,'K4',f.boardRev);
  if(!ba||!bd||ba.id!==bd.id){errors.push('Нужно свежее ориентирование K4 на K1 или K2 до независимого контроля.');return null;}
  const pa=fromStation('K4',ba,a),pd=fromStation('K4',bd,d);if(!pa||!pd){errors.push('Неверные измеренные углы или дальности K4.');return null;}
  const da=F04_BATTERBOARDS.find(x=>x.id==='BB_AW').enu,dd=F04_BATTERBOARDS.find(x=>x.id==='BB_DW').enu;
  const aerr=dist2(pa,da)*1000,derr=dist2(pd,dd)*1000,cross=bearing(pa,pd),ideal=bearing(da,dd);
  if(![aerr,derr,cross].every(Number.isFinite)){errors.push('Некорректный результат K4.');return null;}
  if(aerr>15||derr>15||dist2(pa,aw.enu)>TOL||dist2(pd,dw.enu)>TOL||dist2(a.enu,pa)>TOL||dist2(d.enu,pd)>TOL)errors.push(`Независимые остатки K4: A/W=${aerr.toFixed(1)}, D/W=${derr.toFixed(1)} мм (допуск 15 мм).`);
  if(adiff(cross,ideal)>.05+1e-9)errors.push(`Независимый азимут A/W→D/W отличается на ${(adiff(cross,ideal)*60).toFixed(2)}′ (допуск 3′).`);
  return {awErrMm:+aerr.toFixed(1),dwErrMm:+derr.toFixed(1),crossAzDeg:+cross.toFixed(3)};
}
export function f04Grade(s,sub={}){
 const f=stateF04(s),errors=[],used=new Set(),boards={};
 if(s.rawDeleted)errors.push('Сырые наблюдения удалены. Повторите измерения.');
 const crew=[...s.observations].reverse().find(o=>validPR(o)&&o.stationId==='K1'&&o.nodeName==='WRONG_CREW_A1');
 const design=bldToEnu(0,0,0);let shiftMm=null;
 const bs=crew?orientationBefore(s,crew,'K1'):null,cp=bs?fromStation('K1',bs,crew):null;
 if(!cp||dist2(cp,crew.enu)>TOL)errors.push('Измерьте красную веху бригады с K1 после принятого ориентирования.');
 else{shiftMm=(cp[1]-design[1])*1000;if(Math.abs(cp[0]-design[0])>TOL||Math.abs(shiftMm-250)>15)errors.push(`Измеренная привязка A/1 не подтверждает сдвиг +250 мм: X=${shiftMm.toFixed(1)} мм, Y=${((cp[0]-design[0])*1000).toFixed(1)} мм.`);}
 if(sub.crewVerdict!=='Отклонить')errors.push('Разметку бригады следует отклонить после контрольного отсчёта.');
 const typedShift=num(sub.crewShiftMm);if(!Number.isFinite(typedShift)||shiftMm===null||Math.abs(typedShift-shiftMm)>15)errors.push('Укажите вычисленный из контрольного измерения сдвиг A/1 (X, мм).');
 const expectedHD=dist2(stations.K1,design),expectedDiag=dist2(design,bldToEnu(48,30,0));
 if(!Number.isFinite(num(sub.hdK1A1))||Math.abs(num(sub.hdK1A1)-expectedHD)>.015)errors.push('Неверное проектное расстояние K1—A/1.');
 if(!Number.isFinite(num(sub.diagM))||Math.abs(num(sub.diagM)-expectedDiag)>.015)errors.push('Неверная проектная диагональ.');
 for(const b of F04_BATTERBOARDS)boards[b.id]=gradeBoard(s,b,used,errors);
 const control=independentPair(s,boards.BB_AW,boards.BB_DW,errors);
 // F04 canon requires journal and control, not mandatory USB. Optional exact journal exchange is truthful.
 const transferVerified=f04TransferCurrent(s);
 const passed=errors.length===0;
 const result={passed,errors,metrics:{batterboardsCount:Object.values(boards).filter(Boolean).length,crewShiftMm:shiftMm===null?null:+shiftMm.toFixed(1),a1AzDeg:+bearing(stations.K1,design).toFixed(6),awErrMm:control?.awErrMm??null,dwErrMm:control?.dwErrMm??null,crossAzDeg:control?.crossAzDeg??null,transferVerified},summary:passed?`Оси A, D, 1, 7 закреплены; независимый контроль K4 подтверждён: ${control.crossAzDeg.toFixed(3)}°.`:`Приёмка F04 не пройдена (${errors.length} замечан.).`};
 s.f04Submission={crewVerdict:sub.crewVerdict,crewShiftMm:String(sub.crewShiftMm??''),hdK1A1:String(sub.hdK1A1??''),diagM:String(sub.diagM??'')};s.lastGrade=result;s.passed=passed;return result;
}
export function validateCompletedF04(raw){try{const p=typeof raw==='string'?JSON.parse(raw):structuredClone(raw);return !!(p?.schema==='geolab.ec0610/v1'&&p.missionId==='F04'&&p.passed===true&&p.lastGrade?.passed===true&&p.f04Repair?.version===VERSION&&p.f04Submission&&f04Grade(p,p.f04Submission).passed);}catch{return false;}}

// Guide uses the same physical observations as acceptance; never creates or edits rows.
export const f04PhysicalGuideRows=rows=>rows.filter(validPR);
