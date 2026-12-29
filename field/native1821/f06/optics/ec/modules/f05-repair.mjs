/* F05 signed, independently checked two-face offset state. No synthetic observations. */
import {MISSIONS_06_10,F05_OFFSETS,F01_CATALOG,bldToEnu,enuToBld,INSTRUMENT_HI} from './specs-06-10.mjs';
const VERSION=1,DEG=Math.PI/180,POS_TOL=.025,PLACEMENT_TOL=.015;
const isNum=x=>typeof x==='number'&&Number.isFinite(x),vec3=x=>Array.isArray(x)&&x.length===3&&x.every(isNum),near=(a,b,t)=>isNum(a)&&isNum(b)&&Math.abs(a-b)<=t;
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),dist2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const az=(e,n)=>((Math.atan2(e,n)/DEG)%360+360)%360,angleDelta=(a,b)=>((a-b+540)%360+360)%360-180;
const normAz=x=>((x%360)+360)%360;
const specById=id=>F05_OFFSETS.find(x=>x.id===id),specByNode=node=>F05_OFFSETS.find(x=>x.nodeName===node);
const refs=Object.freeze({MEAS_REF_K1_PRISM:F01_CATALOG.K1,MEAS_REF_K2_PRISM:F01_CATALOG.K2,MEAS_REF_K4_PRISM:F01_CATALOG.K4});
const stationAxis=st=>{const p=MISSIONS_06_10.F05.stations[st]?.enu;return p?[p[0],p[1],INSTRUMENT_HI.focus]:null;};
function invalidate(s){s.exportImportVerified=false;s.f05.export=null;s.f05.receipt=null;s.f05.submission=null;s.passed=false;s.lastGrade=null;s.f05.dataRevision++;}
export function initF05State(s){if(s.missionId!=='F05')return s;if(s.f05?.version!==VERSION){s.f05={version:VERSION,partnerRevision:0,stationRevision:0,placementRevision:0,dataRevision:0,consumedObsIds:[],receipt:null,submission:null,export:null,legacyUnverified:Boolean(s.observations?.length||Object.keys(s.offsets||{}).length)};s.passed=false;s.lastGrade=null;s.exportImportVerified=false;}return s;}
export function f05PartnerMoved(s,before,after){if(s.missionId==='F05'){initF05State(s);if(!vec3(before)||!vec3(after)||dist(before,after)>1e-8)s.f05.partnerRevision++;}}
export function f05SetStation(s,id){initF05State(s);if(s.stationId!==id)s.f05.stationRevision++;s.stationId=id;}
function coordinateFor(node,s,recorded=null){if(Object.hasOwn(refs,node)){const r=refs[node];return [r.e,r.n,1.67];}if(node==='WRONG_REF_K3_HOLD')return [.031,59.978,1.67];if(node==='MEAS_PARTNER_PRISM'){const p=recorded||s.partnerENU;return vec3(p)?[p[0],p[1],1.5]:null;}const off=specByNode(node);if(off){const p=recorded||s.offsets?.[off.id]?.enu;return vec3(p)?[p[0],p[1],1.05]:null;}return null;}
function assetMaterial(node){if(Object.hasOwn(refs,node)||node==='WRONG_REF_K3_HOLD')return ['f05-playable','PrismGlass'];if(node==='MEAS_PARTNER_PRISM')return ['f05-prism','PGls'];const o=specByNode(node);return o?[o.assetId,'OffPrismGlass']:null;}
function physical(obs,expected){const a=stationAxis(obs?.stationId),c=obs?.f05Calibration,am=assetMaterial(obs?.nodeName);if(!a||!am||!vec3(expected)||obs?.focused!==true||obs.edmMode!=='PR'||!c||c.kind!=='physical-glass-centroid'||c.nodeName!==obs.nodeName||c.assetId!==am[0]||c.material!==am[1]||!vec3(obs.enu)||!vec3(c.centerENU)||!vec3(c.rawHitENU)||![obs.hAbs,obs.distance,obs.hd,obs.vd,obs.haDeg,obs.vaDeg,c.rawDistance,c.correctionM,c.crossTrackM].every(isNum))return false;
 const center=c.centerENU,raw=c.rawHitENU,de=center[0]-a[0],dn=center[1]-a[1],dz=center[2]-a[2],hd=Math.hypot(de,dn),sd=Math.hypot(hd,dz),rawD=dist(raw,a),rv=raw.map((x,i)=>x-a[i]),cv=center.map((x,i)=>x-a[i]),u=rv.map(x=>x/rawD),dot=cv.reduce((n,x,i)=>n+x*u[i],0),cross=Math.hypot(...cv.map((x,i)=>x-dot*u[i]));
 if(!Number.isFinite(cross)||c.correctionM<.025||c.correctionM>.075||cross>.0185||!near(c.rawDistance,rawD,.0003)||!near(c.correctionM,sd-rawD,.0003)||!near(c.crossTrackM,cross,.0003)||dist(center,expected)>.016||dist(center,obs.enu)>.00025||!near(obs.hd,hd,.00025)||!near(obs.vd,dz,.00025)||!near(obs.distance,sd,.00025)||!near(obs.hAbs,100+center[2],.00025)||Math.abs(angleDelta(obs.haDeg,az(de,dn)))>.001||!near(obs.vaDeg,Math.acos(dz/sd)/DEG,.001))return false;
 return true;
}
function refPhysical(o){return Object.hasOwn(refs,o?.nodeName)&&physical(o,coordinateFor(o.nodeName,{}));}
const bySeq=(a,b)=>a.f05Seq-b.f05Seq;
function priorBs(s,o){return [...s.observations].filter(b=>b.stationId===o.stationId&&b.f05StationRevision===o.f05StationRevision&&isNum(b.f05Seq)&&b.f05Seq<o.f05Seq&&b.f05Valid===true&&refPhysical(b)).sort(bySeq).at(-1);}
// Incoming revisions are echoed by native optical bridge only after the actual transform is applied.
export function stampF05Observation(s,o,seq){initF05State(s);const f=s.f05;const exp=coordinateFor(o.nodeName,s),off=specByNode(o.nodeName),stationOk=o.stationId===s.stationId&&o.f05StationRevision===f.stationRevision;
 o.f05Seq=seq;o.f05TargetAtShot=exp;if(off)o.f05StakeRevision=o.f05TargetRevision;
 const revisionOk=o.nodeName==='MEAS_PARTNER_PRISM'?o.f05TargetRevision===f.partnerRevision:(off?o.f05TargetRevision===s.offsets?.[off.id]?.revision:true);
 o.f05Valid=Boolean(stationOk&&revisionOk&&physical(o,exp));if(!o.f05Valid){o.focused=false;o.f05Reject='Нет подтверждения реального стекла/точной установки или замер устарел.';}
 invalidate(s);return o;
}
// Strict signed quantity and explicit face. Accept Unicode minus, decimal commas/points; no substring magnitude.
export function parseF05ArrowMark(raw,face='v=-3'){
 const s=String(raw??'').trim().toLowerCase().replace(/[−–—]/g,'-').replace(/\s+/g,' ');
 const m=s.match(/^\+\s*(\d+(?:[.,]\d{1,3})?)\s*м\s+(?:к\s+линии\s+([uv])\s*=\s*(-\s*\d+(?:[.,]\d{1,3})?)|(?:вдоль\s+)?\+\s*([uv]))\s*$/u);
 if(!m)return {ok:false,reason:`Нужны знак и конкретная грань: +2,000 м к линии ${face}.`};
 const magnitude=Number(m[1].replace(',','.')),axis=m[2]||m[4],dest=m[3]?Number(m[3].replace(/\s/g,'').replace(',','.')):null,expectedAxis=face[0],expectedDest=Number(face.split('=')[1]);
 if(!near(magnitude,2,.000001)||axis!==expectedAxis||(dest!==null&&dest!==expectedDest))return {ok:false,reason:`Неверное число, знак или грань. Требуется +2,000 м к линии ${face}.`};
 return {ok:true,sign:1,axis,magnitude,destination:expectedDest};
}
export function placeOffsetStake(s,slotId,obsId,markText){initF05State(s);const f=s.f05,o=specById(slotId),obs=s.observations.find(x=>x.id===obsId);if(!o)return {ok:false,reason:'Неизвестная выноска.'};
 if(f.consumedObsIds.includes(obsId)||Object.values(s.offsets).some(x=>x.obsId===obsId))return {ok:false,reason:'Замер уже использован для выноски. Нужен свежий MSR1.'};
 if(!obs||s.stationId!=='ST1'||obs.stationId!=='ST1'||obs.nodeName!=='MEAS_PARTNER_PRISM'||obs.f05Valid!==true||obs.f05StationRevision!==f.stationRevision||obs.f05TargetRevision!==f.partnerRevision||!physical(obs,coordinateFor(obs.nodeName,s))||!priorBs(s,obs))return {ok:false,reason:'Нужен свежий реальный замер стекла вехи с ST1 после ориентирования и текущего перемещения.'};
 const arrow=parseF05ArrowMark(markText,o.pair);if(!arrow.ok)return arrow;
 const [oe,on]=obs.enu,uv=enuToBld(oe,on),err=dist2(obs.enu,o.enu);
 if(!isNum(err)||err>PLACEMENT_TOL)return {ok:false,reason:`Выноска ${o.id} вне допуска по реальному замеру: ${Number.isFinite(err)?(err*1000).toFixed(1):'недопустимо'} мм.`};
 const revision=++f.placementRevision;
 const stake={id:o.id,pair:o.pair,nodeName:o.nodeName,u:Number(uv[0].toFixed(4)),v:Number(uv[1].toFixed(4)),enu:[oe,on,0],obsId:obs.id,errMm:Number((err*1000).toFixed(1)),mark:String(markText).trim(),signDir:arrow.sign,arrow,revision,boundSeq:s.nextObsSeq-1,sourceStationRevision:obs.f05StationRevision,sourcePartnerRevision:obs.f05TargetRevision};
 s.offsets[slotId]=stake;f.consumedObsIds.push(obsId);invalidate(s);return {ok:true,stake};
}
function boundValid(s,o,stake){if(!stake||stake.id!==o.id||stake.pair!==o.pair||stake.nodeName!==o.nodeName||!vec3(stake.enu)||!Number.isInteger(stake.revision)||stake.revision<=0||!Number.isInteger(stake.boundSeq)||!s.f05.consumedObsIds.includes(stake.obsId)||dist2(stake.enu,o.enu)>PLACEMENT_TOL||stake.enu[2]!==0)return false;
 const a=parseF05ArrowMark(stake.mark,o.pair),source=s.observations.find(x=>x.id===stake.obsId);if(!a.ok||!source||source.f05Valid!==true||source.nodeName!=='MEAS_PARTNER_PRISM'||source.stationId!=='ST1'||source.f05StationRevision!==stake.sourceStationRevision||source.f05TargetRevision!==stake.sourcePartnerRevision||source.f05Seq>stake.boundSeq||!physical(source,coordinateFor(source.nodeName,s,source.f05TargetAtShot))||!priorBs(s,source)||dist2(source.enu,stake.enu)>.0002)return false;
 const [u,v]=enuToBld(stake.enu[0],stake.enu[1]);return near(stake.u,u,.0001)&&near(stake.v,v,.0001)&&stake.signDir===1&&JSON.stringify(stake.arrow)===JSON.stringify(a);
}
const parseNum=v=>{if(typeof v==='number')return Number.isFinite(v)?v:NaN;const s=String(v??'').trim().replace(/\s/g,'').replace(',','.');return s&&/^[+-]?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;};
function reconstruct(obs,bs){const a=stationAxis('ST2'),r=refs[bs.nodeName];if(!r||!isNum(obs.hd)||!isNum(obs.haDeg)||!isNum(bs.haDeg))return null;const dir=(obs.haDeg+angleDelta(az(r.e-a[0],r.n-a[1]),bs.haDeg))*DEG;const p=[a[0]+obs.hd*Math.sin(dir),a[1]+obs.hd*Math.cos(dir)];return p.every(isNum)?p:null;}
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],subv=(a,b)=>a.map((v,i)=>v-b[i]);
function cornerOf(a,b,c,d,offset){const p=[a[0],a[1]+offset],q=[c[0]+offset,c[1]],v=subv(b,a),w=subv(d,c),den=cross(v,w);if(!isNum(den)||Math.abs(den)<1e-6)return null;const t=cross(subv(q,p),w)/den,out=p.map((x,i)=>x+t*v[i]);return out.every(isNum)?out:null;}
function gradeCore(s,sub={}){const errors=[],f=s.f05;
 const metrics={span1M:null,span2M:null,lineErrMm:null,cornerErrMm:null,cornerUV:null,maxPointErrMm:null};
 if(!f||f.version!==VERSION||!Array.isArray(s.observations)||!s.offsets||!Array.isArray(f.consumedObsIds))return {passed:false,errors:['Нет подтверждённой версии доказательств F05.'],metrics,summary:'Приёмка F05 не пройдена.'};
 const signVal=sub.direction==='к линии ограждения (+v / +u)'?1:0,offMag=parseNum(sub.offsetM),spanSub=parseNum(sub.spanM);
 if(signVal!==1)errors.push('Неверное направление восстановления: нужен +v / +u к проектной линии.');
 if(!near(offMag,2,.020))errors.push('Неверный отступ (2,000 ± 0,020 м).');
 if(!near(spanSub,12,.025))errors.push('Неверный шаг пары (12,000 ± 0,025 м).');
 const ids=new Set();for(const o of F05_OFFSETS){const x=s.offsets[o.id];if(!boundValid(s,o,x))errors.push(`Нет актуальной подтверждённой выноски ${o.id}.`);else if(ids.has(x.obsId))errors.push('Повторное использование замера.');else ids.add(x.obsId);}
 if(Object.keys(s.offsets).length!==4)errors.push('Нужны ровно четыре утверждённых выноски.');
 if(errors.length)return finish(false,errors,metrics);
 // One independent ST2 station occupation must have an accepted orientation followed by all four current stakes.
 const recent=[...s.observations].filter(o=>o.stationId==='ST2'&&o.f05Valid===true&&refPhysical(o)).sort(bySeq).reverse();let checked=null;
 for(const bs of recent){const rows=F05_OFFSETS.map(def=>{const stake=s.offsets[def.id];return [...s.observations].filter(o=>o.stationId==='ST2'&&o.nodeName===def.nodeName&&o.f05Valid===true&&o.f05StationRevision===bs.f05StationRevision&&o.f05StakeRevision===stake.revision&&o.f05TargetRevision===stake.revision&&o.f05Seq>Math.max(bs.f05Seq,stake.boundSeq)&&physical(o,coordinateFor(o.nodeName,s,stake.enu))).sort(bySeq).at(-1);});if(rows.every(Boolean)){checked={bs,rows};break;}}
 if(!checked){errors.push('Нужны четыре текущих независимых стеклянных замера с ST2 после ориентирования и закрепления.');return finish(false,errors,metrics);}
 const pts=checked.rows.map(o=>reconstruct(o,checked.bs));if(!pts.every(p=>Array.isArray(p)&&p.every(isNum))){errors.push('Невозможно независимо восстановить координаты.');return finish(false,errors,metrics);}
 const pointErr=Math.max(...pts.flatMap((p,i)=>[dist2(p,F05_OFFSETS[i].enu),dist2(p,s.offsets[F05_OFFSETS[i].id].enu)]));
 const spans=[dist2(pts[0],pts[1]),dist2(pts[2],pts[3])];const uv=pts.map(p=>enuToBld(p[0],p[1]));
 const lineErr=Math.max(Math.abs(uv[0][1]+offMag+3),Math.abs(uv[1][1]+offMag+3),Math.abs(uv[2][0]+offMag+4),Math.abs(uv[3][0]+offMag+4));
 const corner=cornerOf(...uv,offMag),cornerErr=corner?Math.hypot(corner[0]+4,corner[1]+3):Infinity;
 if(![pointErr,...spans,lineErr,cornerErr].every(Number.isFinite)){errors.push('Грани не восстанавливаются: проверьте реальные замеры.');return finish(false,errors,metrics);}
 Object.assign(metrics,{span1M:Number(spans[0].toFixed(4)),span2M:Number(spans[1].toFixed(4)),lineErrMm:Number((lineErr*1000).toFixed(1)),cornerErrMm:Number((cornerErr*1000).toFixed(1)),cornerUV:corner.map(v=>Number(v.toFixed(5))),maxPointErrMm:Number((pointErr*1000).toFixed(1))});
 if(pointErr>POS_TOL)errors.push(`Независимые координаты/идентичность выносок расходятся на ${(pointErr*1000).toFixed(1)} мм (≤25 мм).`);
 if(spans.some(x=>Math.abs(x-12)>POS_TOL))errors.push('Шаг одной из пар не соответствует 12,000 ± 0,025 м.');
 if(lineErr>POS_TOL)errors.push('Восстановленная грань не проходит по проектной линии.');
 if(cornerErr>POS_TOL)errors.push(`Фактическое пересечение отличается от угла (−4;−3) на ${(cornerErr*1000).toFixed(1)} мм (≤25 мм).`);
 return finish(!errors.length,errors,metrics,checked.rows.map(x=>x.id),checked.bs.id);
}
function finish(passed,errors,metrics,checkIds=[],bsId=null){return {passed,errors,metrics,checkIds,bsId,summary:passed?`Обе грани и фактический угол подтверждены с ST2: шаги ${metrics.span1M.toFixed(3)}/${metrics.span2M.toFixed(3)} м, отклонение угла ${metrics.cornerErrMm.toFixed(1)} мм.`:`Приёмка F05 не пройдена (${errors.length} замечан.).`};}
const fingerprint=(s,sub,r)=>JSON.stringify({version:VERSION,dataRevision:s.f05.dataRevision,placementRevision:s.f05.placementRevision,consumedObsIds:s.f05.consumedObsIds,offsets:F05_OFFSETS.map(o=>s.offsets[o.id]),observations:s.observations,sub,metrics:r.metrics,checkIds:r.checkIds,bsId:r.bsId});
export function gradeF05Strict(s,sub={}){initF05State(s);const r=gradeCore(s,sub);s.lastGrade=r;s.passed=r.passed;if(r.passed){s.f05.submission={spanM:sub.spanM,offsetM:sub.offsetM,direction:sub.direction};s.f05.receipt={version:VERSION,fingerprint:fingerprint(s,s.f05.submission,r)};}else{s.f05.receipt=null;s.f05.submission=null;}return r;}
export function validateCompletedF05(raw){try{const s=typeof raw==='string'?JSON.parse(raw):structuredClone(raw);if(!s||s.schema!=='geolab.ec0610/v1'||s.missionId!=='F05'||s.passed!==true||s.f05?.version!==VERSION||s.f05.receipt?.version!==VERSION||!s.f05.submission||s.f05.legacyUnverified&&s.f05.dataRevision===0)return false;const r=gradeCore(s,s.f05.submission);return r.passed&&s.f05.receipt.fingerprint===fingerprint(s,s.f05.submission,r)&&JSON.stringify(s.lastGrade?.metrics)===JSON.stringify(r.metrics);}catch{return false;}}
// Optional real instrument export/import only, not a mandatory canonical F05 gate.
const HEADER='id\tstation\tnode\tkind\tedm\tE_m\tN_m\tH_m\tSD_m\tHA_deg\tVA_deg\tcode';
const normalizeTSV=s=>String(s??'').replace(/\r\n/g,'\n').trimEnd();
export const makeF05TSV=rows=>[HEADER,...rows.map(o=>[o.id,o.stationId,o.nodeName,o.kind,o.edmMode,o.enu?.[0]?.toFixed(4)??'',o.enu?.[1]?.toFixed(4)??'',Number(o.hAbs??0).toFixed(4),Number(o.distance??0).toFixed(4),Number(o.haDeg??0).toFixed(4),Number(o.vaDeg??0).toFixed(4),o.breakCode||''].join('\t'))].join('\r\n');
export function startF05Export(s){initF05State(s);s.exportImportVerified=false;s.f05.export=null;return {type:'ec:export-job',observations:s.observations,f05Revision:s.f05.dataRevision};}
export function acceptF05Export(s,d){initF05State(s);if(d.f05Revision!==s.f05.dataRevision||!s.observations.length||normalizeTSV(d.payload)!==normalizeTSV(makeF05TSV(s.observations)))return false;s.f05.export={revision:s.f05.dataRevision,payload:normalizeTSV(d.payload),verified:false};s.lastExportPayload=d.payload;return true;}
export function startF05Import(s,text){initF05State(s);if(!s.f05.export||s.f05.export.revision!==s.f05.dataRevision||normalizeTSV(text)!==s.f05.export.payload)return null;return {type:'ec:import-job',payload:text,f05Revision:s.f05.dataRevision};}
export function acceptF05Import(s,d){initF05State(s);const ok=Boolean(d.ok&&s.f05.export&&s.f05.export.revision===s.f05.dataRevision&&d.f05Revision===s.f05.dataRevision&&normalizeTSV(d.payload)===s.f05.export.payload&&d.count===s.observations.length);s.exportImportVerified=ok;if(s.f05.export)s.f05.export.verified=ok;return ok;}