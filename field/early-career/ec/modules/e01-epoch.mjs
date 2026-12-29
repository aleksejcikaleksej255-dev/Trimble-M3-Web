/* E01 two physical epochs. Pure engine and replay validation; no UI/core/storage. */
// E01_TRANSFER_GATE_V1
import {createE01Transfer,verifyE01Transfer,verifyE01Export,verifyE01Import} from './e01-transfer.mjs';
import {validateSavedE01 as validV2} from './e01-epoch-v2.mjs';
export const E01_SCHEMA=3;
export const E01_BEFORE_ASSET='e01-playable';
export const E01_AFTER_ASSET='e01-after-playable';
export const E01_BEFORE_PIN='cea1b171a170d2df316008f9b0e6dcca12d676205fa1fecb748ad09443075745';
export const E01_AFTER_PIN='12e670be2d12182f30b5d1c96cb791f089f86ed5eee3ae9ca7a954b873c44649';
export const E01_NODES=Object.freeze(['MEAS_U0_LEFT','MEAS_U0_RIGHT','MEAS_U2_LEFT','MEAS_U2_RIGHT']);
const phases=new Set(['before','await-logistics','after','await-transfer','accepted']);
const clone=v=>JSON.parse(JSON.stringify(v));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const approx=(a,b,tol)=>finite(a)&&Math.abs(a-b)<=tol;
const close=(a,b,tol)=>vec(a)&&vec(b)&&a.every((x,i)=>approx(x,b[i],tol));
const num=v=>{if(v===null||v===undefined)return NaN;let s=String(v).trim().replace(',','.').replace(/\s+/g,'');return s&&/^-?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN};
const round=x=>Math.round(x*1e6)/1e6;
const requiredWidth=7;
const origin=[-66,-26,0],station=[-73.5,-27.2,1.50683];
const byEpoch=Object.freeze({before:{asset:E01_BEFORE_ASSET,vs:[-3.650,3.420,-3.500,3.420]},
                            after:{asset:E01_AFTER_ASSET,vs:[-3.650,3.420,-3.650,3.420]}});
export function createE01Epoch(){return {version:E01_SCHEMA,phase:'before',epoch:'before',before:null,after:null,relocation:null,transfer:createE01Transfer()};}
export function activeE01Asset(state){return byEpoch[state.e01.epoch]?.asset;}
export function E01PhysicalAssets(state,assets){
  const before=state.e01.epoch==='before';
  return assets.map(a=>a.id===E01_BEFORE_ASSET?{...a,visible:before}:a.id===E01_AFTER_ASSET?{...a,visible:!before}:{...a});
}
export function validateE01Observation(obs,epoch){
  const p=byEpoch[epoch],idx=E01_NODES.indexOf(obs?.nodeName);
  if(!p||obs?.epoch!==epoch||obs.assetId!==p.asset)return 'Отсчёт относится к старой или неподтверждённой эпохе ворот.';
  if(obs.stationId!=='ST1'||obs.edmMode!=='NP'||obs.focused!==true||obs.kind!=='meas'||idx<0)return 'Снимите действительную внутреннюю ограничивающую кромку MSR2 в фокусе.';
  if(!vec(obs.enu)||!vec(obs.local)||!close(obs.local,obs.enu.map((v,i)=>v-origin[i]),.00025))return 'Несогласованные координаты физического отражения.';
  const [u,v,z]=obs.local;
  // A named large rail can be hit away from the studied section; require the
  // actual inward face and correct authored post section (not an oblique ray).
  const center=idx<2?.12:2.15;
  if(Math.abs(u-center)>.24||Math.abs(v-p.vs[idx])>.025||z<.35||z>2.25)
    return 'Измерена не внутренняя плоскость ограничителя в требуемом поперечнике.';
  const diff=obs.enu.map((x,i)=>x-station[i]),d=Math.hypot(...diff);
  if(!approx(obs.distance,d,.008))return 'Дальномер не согласуется с координатой реального попадания.';
  const az=(Math.atan2(diff[0],diff[1])*180/Math.PI+360)%360,va=Math.acos(diff[2]/d)*180/Math.PI;
  if(!finite(obs.haDeg)||Math.abs(((obs.haDeg-az+540)%360)-180)>.04||!approx(obs.vaDeg,va,.04))
    return 'Углы не согласуются с геометрией реального отражения.';
  return null;
}
export function recordE01(state,obs){
  if(!state.e01)state.e01=createE01Epoch();
  const e=state.e01;
  let reason=e.phase!=='before'&&e.phase!=='after'?'Серия закрыта; сначала перенесите планку или закончите работу.':validateE01Observation(obs,e.epoch);
  if(reason){
    state.rejected.push({reason,stationId:state.stationId,epoch:e.epoch,rawObservation:obs?clone(obs):null,ts:Date.now()});
    return null;
  }
  // Native bridge metadata is retained verbatim; never synthesize SD/widths
  // from constants or rewrite a committed original observation.
  const rec={...clone(obs),id:'obs_'+(state.observations.length+1),epoch:e.epoch,ts:Date.now()};
  state.observations.push(rec);
  return rec;
}
function evaluatedReport(state,epoch,sub){
  const errors=[],p=byEpoch[epoch];
  if(!p)return {errors:['Неизвестная эпоха.']};
  const found={};
  for(const node of E01_NODES){
    const row=[...state.observations].reverse().find(o=>o.epoch===epoch&&o.nodeName===node&&!validateE01Observation(o,epoch));
    if(!row)errors.push('Нужен новый отсчёт текущего поперечника: '+node);
    else found[node]=row;
  }
  const normalized={widthU0:num(sub?.widthU0),widthU2:num(sub?.widthU2),minWidth:num(sub?.minWidth),deficitMm:num(sub?.deficitMm),
                    verdict:String(sub?.verdict??'').trim().toLowerCase()};
  const verdictPass=/^(проходит|pass|yes|да)$/.test(normalized.verdict),verdictFail=/^(не проходит|fail|no|нет)$/.test(normalized.verdict);
  if(!verdictPass&&!verdictFail)errors.push('Явно выберите заключение по временному требованию 7,000 м.');
  if(!finite(normalized.widthU0)||!finite(normalized.widthU2)||!finite(normalized.minWidth)||!finite(normalized.deficitMm)||normalized.deficitMm<0)
    errors.push('Внесите оба поперечника, минимум и неотрицательный дефицит.');
  if(Object.keys(found).length!==4)return {errors};
  const w0=found.MEAS_U0_RIGHT.local[1]-found.MEAS_U0_LEFT.local[1];
  const w2=found.MEAS_U2_RIGHT.local[1]-found.MEAS_U2_LEFT.local[1];
  const min=Math.min(w0,w2),def=Math.max(0,(requiredWidth-min)*1000),pass=min>=requiredWidth;
  // Grade against actual recorded transverse width. Constants below validate
  // the measured faces/epoch, never produce or replace measured values.
  if(!approx(w0,p.vs[1]-p.vs[0],.025)||!approx(w2,p.vs[3]-p.vs[2],.025)||(epoch==='before'&&pass)||(epoch==='after'&&!pass))
    errors.push('Физические кромки этой эпохи не подтверждены новыми замерами.');
  const diagonal=Math.hypot(found.MEAS_U2_RIGHT.local[0]-found.MEAS_U0_LEFT.local[0],found.MEAS_U2_RIGHT.local[1]-found.MEAS_U0_LEFT.local[1]);
  if(approx(normalized.widthU0,diagonal,.08))errors.push('Расстояние по диагонали — не поперечная ширина.');
  if(!approx(normalized.widthU0,w0,.015))errors.push('Ширина u=0 не согласуется с журналом.');
  if(!approx(normalized.widthU2,w2,.015))errors.push('Ширина u=2 не согласуется с журналом.');
  if(!approx(normalized.minWidth,min,.015))errors.push('Неверный минимум двух поперечников.');
  if(!approx(normalized.deficitMm,def,10))errors.push('Дефицит (мм) не согласуется с измеренным минимумом.');
  if(pass?!verdictPass:!verdictFail)errors.push('Заключение не согласуется с измеренной чистой шириной.');
  if(errors.length)return {errors};
  return {errors:[],report:{epoch,assetId:p.asset,widthU0:round(w0),widthU2:round(w2),minWidth:round(min),
    deficitMm:round(def),verdict:pass?'pass':'fail',observationIds:E01_NODES.map(n=>found[n].id),submission:normalized}};
}
function result(state,extra={}){return {passed:Boolean(state.passed),progressAwarded:state.progressAwarded,errors:[],epoch:state.e01.epoch,
  phase:state.e01.phase,summary:'',...extra};}
function textReport(r){
  const f=n=>n.toFixed(3).replace('.',',');
  return 'u=0: '+f(r.widthU0)+' м; u=2: '+f(r.widthU2)+' м; минимум '+f(r.minWidth)+' м; дефицит '+r.deficitMm.toFixed(0)+' мм.';
}
export function gradeE01Epoch(state,sub){
  const e=state.e01;
  if(e.phase==='accepted')return result(state,{newlyAccepted:false,summary:'E01 принята. '+textReport(e.after)});
  if(e.phase==='await-transfer')return result(state,{measurementsAccepted:true,summary:'Обе серии приняты. Выгрузите связанный рабочий проект FOCUS и проверьте его обратным импортом.'});
  if(e.phase==='await-logistics')return result(state,{needsRelocation:true,initialAccepted:true,summary:'Несоответствие установлено. '+textReport(e.before)+' Начните следующую смену после переноса ограждения.'});
  const check=evaluatedReport(state,e.epoch,sub);
  if(check.errors.length)return result(state,{errors:check.errors,summary:'Замеры или вывод не подтверждены. Прогресс не начислен.'});
  if(e.phase==='before'){
    e.before={...check.report,acceptedAt:Date.now()};
    e.phase='await-logistics';
    // Before is evidence of a failed clearance, not completion of E01.
    return result(state,{needsRelocation:true,initialAccepted:true,summary:'Несоответствие подтверждено и сохранено. '+textReport(e.before)+' Логисту передана задача переставить планку. Контроль после перестановки обязателен.'});
  }
  if(e.phase==='after'&&e.before&&e.relocation){
    e.after={...check.report,acceptedAt:Date.now()};e.phase='await-transfer';
    return result(state,{measurementsAccepted:true,summary:'Повторный контроль принят. '+textReport(e.after)+' Обе серии сохранены. Осталась выгрузка и проверочный импорт рабочего проекта.'});
  }
  return result(state,{errors:['Нужна фактическая перестановка ограждения и исходное подтверждение несоответствия.'],summary:'Нет завершённого хода.'});
}
export function beginE01Repeat(state,proof){
  const e=state.e01;
  if(e?.phase!=='await-logistics'||e.epoch!=='before'||!e.before||state.passed||state.progressAwarded!==0)
    return {ok:false,reason:'Сначала подтвердите несоответствие четырьмя реальными исходными измерениями.'};
  if(proof?.actualAssetId!==E01_AFTER_ASSET||proof.actualAssetSHA256!==E01_AFTER_PIN||proof.beforeHidden!==true||proof.afterVisible!==true)
    return {ok:false,reason:'Не подтверждена реальная смена геометрии ограждения.'};
  e.relocation={beforeAsset:E01_BEFORE_ASSET,afterAsset:E01_AFTER_ASSET,afterAssetSHA256:E01_AFTER_PIN,ts:Date.now()};
  e.epoch='after';e.phase='after';
  return {ok:true,epoch:e.epoch};
}
export function serializeE01(s){return {schema:E01_SCHEMA,missionId:'E01',stationId:s.stationId,e01:clone(s.e01),
  observations:clone(s.observations),rejected:clone(s.rejected),passed:Boolean(s.passed),progressAwarded:s.progressAwarded};}
function sameReport(a,b){
  if(!a||!b)return false;
  return ['epoch','assetId','widthU0','widthU2','minWidth','deficitMm','verdict'].every(k=>a[k]===b[k])&&
    JSON.stringify(a.observationIds)===JSON.stringify(b.observationIds)&&JSON.stringify(a.submission)===JSON.stringify(b.submission)&&finite(a.acceptedAt);
}
export function recordE01Transfer(state,kind,evidence){
  if(state.e01.phase!=='await-transfer'||!state.e01.after||state.passed||state.progressAwarded!==0)return {ok:false,reason:'Сначала примите обе измерительные серии.'};
  const e=state.e01.transfer;
  if(kind==='export'){
    const next={...evidence,ts:Date.now()};
    if(!verifyE01Export(next,state.observations))return {ok:false,reason:'В выгрузке FOCUS не подтверждены реальные отсчёты, идентификаторы, координаты, единицы и станция.'};
    e.export=clone(next);e.import=null;return {ok:true,complete:false};
  }
  if(kind==='import'){
    const next={...evidence,ts:Date.now()};
    if(!e.export||!verifyE01Import(next,e.export,state.observations))return {ok:false,reason:'Обратный импорт должен совпасть с проверенной выгрузкой и сохраниться отдельным тестовым проектом.'};
    e.import=clone(next);state.e01.phase='accepted';state.passed=true;state.progressAwarded=1;return {ok:true,complete:true};
  }
  return {ok:false,reason:'Неизвестная операция обмена.'};
}
export function migrateE01V2(raw){
  if(!validV2(raw))return null;
  raw=clone(raw);raw.schema=E01_SCHEMA;raw.e01.version=E01_SCHEMA;raw.e01.transfer=createE01Transfer();
  if(raw.e01.phase==='accepted'){raw.e01.phase='await-transfer';raw.passed=false;raw.progressAwarded=0;}
  return raw;
}
export function validateSavedE01(raw){
  if(raw?.schema!==E01_SCHEMA||raw.missionId!=='E01'||raw.stationId!=='ST1'||!Array.isArray(raw.observations)||!Array.isArray(raw.rejected)||!raw.e01||
      raw.e01.version!==E01_SCHEMA||!phases.has(raw.e01.phase))return false;
  const e=raw.e01,p=e.phase,epoch=p==='before'||p==='await-logistics'?'before':'after';
  if(e.epoch!==epoch||raw.passed!==(p==='accepted')||raw.progressAwarded!==(p==='accepted'?1:0))return false;
  let seenAfter=false;
  for(let i=0;i<raw.observations.length;i++){
    const o=raw.observations[i];
    if(o.id!=='obs_'+(i+1)||!finite(o.ts)||validateE01Observation(o,o.epoch)||(seenAfter&&o.epoch!=='after'))return false;
    if(o.epoch==='after'){if(epoch==='before')return false;seenAfter=true;}
  }
  if(!verifyE01Transfer(e.transfer,raw.observations,p==='accepted'))return false;
  if(!['await-transfer','accepted'].includes(p)&&(e.transfer.export!==null||e.transfer.import!==null))return false;
  if(p==='before')return e.before===null&&e.after===null&&e.relocation===null;
  if(!e.before||!sameReport(e.before,evaluatedReport(raw,'before',e.before.submission).report))return false;
  if(p==='await-logistics')return e.after===null&&e.relocation===null;
  if(e.relocation?.beforeAsset!==E01_BEFORE_ASSET||e.relocation.afterAsset!==E01_AFTER_ASSET||e.relocation.afterAssetSHA256!==E01_AFTER_PIN||!finite(e.relocation.ts))return false;
  if(raw.observations.some(o=>o.epoch==='after'&&o.ts<e.relocation.ts))return false;
  if(p==='after')return e.after===null;
  return Boolean(e.after&&sameReport(e.after,evaluatedReport(raw,'after',e.after.submission).report)&&(p==='accepted'?e.transfer.import!==null:e.transfer.import===null));
}
export function validateCompletedE01(data){return validateSavedE01(data)&&data.e01.phase==='accepted'&&data.passed===true&&data.progressAwarded===1;}

