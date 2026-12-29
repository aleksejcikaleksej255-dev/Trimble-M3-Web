import {createE02Transfer,verifyE02Transfer,verifyE02Export,verifyE02Import} from './e02-transfer.mjs';
export const E02_SCHEMA=1;
export const E02_ASSET='e02-playable';
export const E02_ORIGIN=[-64,-10.5,0];
export const E02_STATION=[-64,-19.2,1.50333];
export const E02_SEQUENCE=Object.freeze([
 {nodeName:'MEAS_LEFT_ROAD',series:'left'},
 {nodeName:'MEAS_LEFT_BEAM',series:'left'},
 {nodeName:'MEAS_RIGHT_ROAD',series:'right-initial'},
 {nodeName:'MEAS_RIGHT_BEAM',series:'right-initial'},
 {nodeName:'MEAS_RIGHT_ROAD',series:'right-repeat'},
 {nodeName:'MEAS_RIGHT_BEAM',series:'right-repeat'},
].map(Object.freeze));
const planes={
 MEAS_LEFT_ROAD:[-66,-10.5,.185],MEAS_LEFT_BEAM:[-66,-10.5,4.630],
 MEAS_RIGHT_ROAD:[-62,-10.5,.215],MEAS_RIGHT_BEAM:[-62,-10.5,4.650]
};
export const E02_LIMIT=4.450;
// Educational measurement checks, not a normative engineering tolerance.
export const E02_PLAN_TOL=.12,E02_REPEAT_TOL=.010;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const near=(a,b,t=.0003)=>finite(a)&&Math.abs(a-b)<=t;
const round=x=>Math.round(x*1e6)/1e6;
const clone=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const n=v=>{if(v===null||v===undefined)return NaN;v=String(v).trim().replace(',','.').replace(/\s+/g,'');return /^-?\d+(?:\.\d+)?$/.test(v)?Number(v):NaN};
const plan=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const validShotId=x=>typeof x==='string'&&/^[a-zA-Z0-9._-]{6,160}$/.test(x);
export function createE02State(){return {version:E02_SCHEMA,phase:'observe',occlusion:{on:false,revision:0},occlusionHistory:[{on:false,revision:0}],report:null,transfer:createE02Transfer(),trace:null}}
export function validateE02Observation(o,index){
 const k=E02_SEQUENCE[index],p=planes[o?.nodeName];
 if(!k||!p||o.nodeName!==k.nodeName)return 'Следующий отсчёт должен быть на поверхности текущего поперечника: '+(k?.nodeName||'серия закрыта');
 if(o.kind!=='meas'||o.assetId!==E02_ASSET||o.stationId!=='ST1'||o.edmMode!=='NP'||o.focused!==true||
  !finite(o.blurPx)||o.blurPx<0||o.blurPx>.65||!validShotId(o.shotId)||!Number.isInteger(o.occlusionRevision)||o.occlusionRevision<0)
  return 'Требуется новый физический отсчёт MSR2 в фокусе с подтверждённой станции.';
 if(!vec(o.enu)||!vec(o.local)||!o.local.every((x,j)=>near(x,o.enu[j]-E02_ORIGIN[j])))
  return 'Координаты реального попадания не согласованы.';
 // Both surveyed section targets must be in the actual 0.70 m plan patch,
 // and one must be road, the other only the actual underside (not the lip/flange).
 if(Math.abs(o.enu[0]-p[0])>.35||Math.abs(o.enu[1]-p[1])>.35||!near(o.enu[2],p[2],.004))
  return 'Измерьте заданную отметку покрытия или фактическую нижнюю грань над контрольной меткой.';
 const d=o.enu.map((x,j)=>x-E02_STATION[j]),sd=Math.hypot(...d),hd=Math.hypot(d[0],d[1]);
 const ha=(Math.atan2(d[0],d[1])*180/Math.PI+360)%360,va=Math.acos(d[2]/sd)*180/Math.PI;
 if(!near(o.distance,sd,.008)||!finite(o.haDeg)||Math.abs(((o.haDeg-ha+540)%360)-180)>.04||!near(o.vaDeg,va,.04))
  return 'Дальность/углы не согласуются с физическим попаданием.';
 if(!near(o.hd,hd,.008)||!near(o.vd,d[2],.008))return 'Плановая или вертикальная составляющая не сходится.';
 return null;
}
function pairError(rows,o,index){
 if(index%2===1){
  const prev=rows[index-1];
  if(!prev||plan(prev.enu,o.enu)>E02_PLAN_TOL)return 'Покрытие и нижняя грань должны быть в одной вертикали. Уточните наведение.';
 }
 if(index===4&&plan(rows[2].enu,o.enu)>E02_PLAN_TOL)return 'Повтор выполните на той же правой контрольной вертикали.';
 if(index===5){
  if(plan(rows[3].enu,o.enu)>E02_PLAN_TOL)return 'Повторите правую нижнюю грань в той же вертикали.';
  const first=rows[3].enu[2]-rows[2].enu[2],second=o.enu[2]-rows[4].enu[2];
  if(Math.abs(second-first)>E02_REPEAT_TOL)return 'Повтор правого просвета не согласуется с исходным: требуется новый отсчёт.';
 }
 return null;
}
export function recordE02(state,o){
 const e=state.e02,idx=state.observations.length;
 let reason=e?.phase!=='observe'?'Серия закрыта; сначала сдайте измерения.':validateE02Observation(o,idx);
 if(!reason&&(e.occlusion.on&&idx>=2))reason='Правая полоса перекрыта техникой; числового отсчёта нет.';
 if(!reason&&o.occlusionRevision!==e.occlusion.revision)reason='Отсчёт относится к старому положению помехи.';
 if(!reason&&state.observations.some(x=>x.shotId===o.shotId))reason='Повтор сообщения не является новым измерением.';
 if(!reason)reason=pairError(state.observations,o,idx);
 if(reason){state.rejected.push({reason,stationId:state.stationId,rawObservation:o?clone(o):null,ts:Date.now()});return null}
 const rec={...clone(o),id:'obs_'+(idx+1),series:E02_SEQUENCE[idx].series,ts:Date.now()};
 state.observations.push(rec);return rec;
}
export function setE02Occlusion(state,on){
 if(state.e02.phase!=='observe')return false;
 if(typeof on!=='boolean'||on===state.e02.occlusion.on)return false;
 state.e02.occlusion={on,revision:state.e02.occlusion.revision+1};state.e02.occlusionHistory.push({...state.e02.occlusion});return true;
}
function reportData(state,sub){
 const rows=state.observations,errors=[];
 if(rows.length!==6)return {errors:['Нужны шесть отдельных реальных отсчётов: левая пара, правая пара и новый повтор правой пары.']};
 for(let i=0;i<6;i++)if(validateE02Observation(rows[i],i)||pairError(rows.slice(0,i),rows[i],i))errors.push('Не подтверждён отсчёт '+(i+1));
 if(errors.length)return {errors};
 const left=rows[1].enu[2]-rows[0].enu[2],right1=rows[3].enu[2]-rows[2].enu[2],right2=rows[5].enu[2]-rows[4].enu[2];
 const right=(right1+right2)/2,min=Math.min(left,right),deficit=Math.max(0,(E02_LIMIT-min)*1000),residual=right2-right1;
 if(Math.abs(residual)>E02_REPEAT_TOL||!near(left,4.445,.012)||!near(right1,4.435,.012)||!near(right2,4.435,.012)||min>=E02_LIMIT)
  errors.push('Измеренные просветы и независимый повтор не соответствуют фактической геометрии.');
 const v={leftClearance:n(sub?.leftClearance),rightClearance:n(sub?.rightClearance),minClearance:n(sub?.minClearance),deficitMm:n(sub?.deficitMm),verdict:String(sub?.verdict??'').trim().toLowerCase()};
 if(!near(v.leftClearance,left,.010))errors.push('Левый просвет не совпадает с журналом.');
 if(!near(v.rightClearance,right,.010))errors.push('Правый просвет не совпадает с двумя независимыми парами.');
 if(!near(v.minClearance,min,.010))errors.push('Минимальный просвет неверен.');
 if(!near(v.deficitMm,deficit,8)||v.deficitMm<0)errors.push('Дефицит (мм) неверен.');
 if(!/^(не проходит|fail|нет)$/.test(v.verdict))errors.push('Выберите явное заключение: недостаточный просвет.');
 // A common error is subtracting a road height from the other lane beam.
 const crossL=rows[1].enu[2]-rows[2].enu[2],crossR=rows[3].enu[2]-rows[0].enu[2];
 if(near(v.leftClearance,crossL,.008)&&!near(v.leftClearance,left,.015)||near(v.rightClearance,crossR,.008)&&!near(v.rightClearance,right,.015))
  errors.push('Нельзя вычитать отметки разных полос.');
 if(errors.length)return {errors};
 return {errors:[],report:{left:round(left),rightInitial:round(right1),rightRepeat:round(right2),right:round(right),minimum:round(min),
  deficitMm:round(deficit),repeatResidualMm:round(residual*1000),limit:E02_LIMIT,verdict:'hold',ids:rows.map(x=>x.id),submission:v}};
}
const trace=(r)=>({type:'temporary-route-check-zone',zone:'E02_gallery_control_lanes',stationId:'ST1',
 enuBounds:{min:[-68.2,-12.5],max:[-59.8,-8.5]},minimum:r.minimum,deficitMm:r.deficitMm,action:'logistics-review-next-shift',studentVehicleAuthorization:false,observationIds:[...r.ids]});
function outcome(s,extra={}){return {passed:Boolean(s.passed),progressAwarded:s.progressAwarded,phase:s.e02.phase,errors:[],summary:'',...extra}}
export function gradeE02Measured(s,sub){
 const e=s.e02;
 if(e.phase==='accepted')return outcome(s,{summary:'E02 принята после проверки повторной серии и переноса данных.',newlyAccepted:false});
 if(e.phase==='await-transfer')return outcome(s,{measurementsAccepted:true,summary:'Обе полосы и независимый повтор приняты. Нужен экспорт и обратный импорт рабочего проекта Nikon.'});
 let c=reportData(s,sub);if(c.errors.length)return outcome(s,{errors:c.errors,summary:'Измерения или вывод не подтверждены.'});
 e.report={...c.report,acceptedAt:Date.now()};e.trace=trace(c.report);e.phase='await-transfer';
 return outcome(s,{measurementsAccepted:true,summary:'Левый '+c.report.left.toFixed(3)+' м, правый '+c.report.right.toFixed(3)+' м, повтор Δ '+c.report.repeatResidualMm.toFixed(1)+' мм, дефицит '+c.report.deficitMm.toFixed(0)+' мм. Зона передана логисту на проверку. Остался экспорт/импорт.'});
}
export function recordE02Transfer(s,kind,evidence){
 const e=s.e02;
 if(e?.phase!=='await-transfer'||!e.report||s.passed)return {ok:false,reason:'Сначала сдайте обе пары и повтор.'};
 const v={...evidence,ts:Date.now()};
 if(kind==='export'&&verifyE02Export(v,s.observations)){e.transfer.export=clone(v);e.transfer.import=null;return {ok:true,complete:false}}
 if(kind==='import'&&verifyE02Import(v,e.transfer.export,s.observations)){
  e.transfer.import=clone(v);e.phase='accepted';s.passed=true;s.progressAwarded=1;return {ok:true,complete:true}
 }
 return {ok:false,reason:'Рабочий проект Nikon или его восстановленная копия не совпадает с фактическим журналом, единицами и координатами.'};
}
export function serializeE02(s){return {schema:E02_SCHEMA,missionId:'E02',stationId:s.stationId,e02:clone(s.e02),observations:clone(s.observations),rejected:clone(s.rejected),passed:Boolean(s.passed),progressAwarded:s.progressAwarded}}
export function validateSavedE02(s){
 const e=s?.e02;
 if(s?.schema!==E02_SCHEMA||s.missionId!=='E02'||s.stationId!=='ST1'||e?.version!==E02_SCHEMA||
  !['observe','await-transfer','accepted'].includes(e.phase)||!Array.isArray(s.observations)||!Array.isArray(s.rejected)||
  s.observations.length>6||!Number.isInteger(e.occlusion?.revision)||e.occlusion.revision<0||typeof e.occlusion.on!=='boolean'||
  s.passed!==(e.phase==='accepted')||s.progressAwarded!==(e.phase==='accepted'?1:0))return false;
 if(!Array.isArray(e.occlusionHistory)||e.occlusionHistory.length!==e.occlusion.revision+1||e.occlusionHistory.some((v,i)=>v.revision!==i||v.on!==Boolean(i%2))||!same(e.occlusionHistory.at(-1),e.occlusion))return false;
 const seen=new Set;
 for(let i=0;i<s.observations.length;i++){
  const o=s.observations[i];
  if(o.id!=='obs_'+(i+1)||o.series!==E02_SEQUENCE[i].series||!finite(o.ts)||seen.has(o.shotId)||o.occlusionRevision>e.occlusion.revision||
   validateE02Observation(o,i)||pairError(s.observations.slice(0,i),o,i)||(i>=2&&e.occlusionHistory[o.occlusionRevision]?.on))return false;
  seen.add(o.shotId);
 }
 if(!verifyE02Transfer(e.transfer,s.observations,e.phase==='accepted'))return false;
 if(e.phase==='observe')return e.report===null&&e.trace===null&&e.transfer.export===null&&e.transfer.import===null;
 const c=reportData(s,e.report?.submission);
 if(!c.report||!finite(e.report?.acceptedAt))return false;
 const r={...e.report};delete r.acceptedAt;
 return same(r,c.report)&&same(e.trace,trace(c.report))&&(e.phase==='accepted'?e.transfer.import!==null:e.transfer.import===null);
}
export function validateCompletedE02(s){return validateSavedE02(s)&&s.e02.phase==='accepted'&&s.passed===true&&s.progressAwarded===1}
