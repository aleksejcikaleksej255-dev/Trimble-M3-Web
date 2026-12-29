/* U02 auditable physical journals. No DOM, no legacy TSV acceptance bit. */
import {POINTS,SETUPS,FWD,BWD,BWD_TRAP,sight} from './u02-layout.mjs';
export const U02_SCHEMA='geolab.u02/physical-leveling/v2';
const near=(a,b,t)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=t;
const ru=v=>{if(typeof v==='number')return Number.isFinite(v)?v:NaN;const s=String(v??'').trim().replace(',','.');return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)?Number(s):NaN};
const tidy=s=>String(s??'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
const r4=v=>Math.round(v*10000)/10000;
const r2=v=>Math.round(v*100)/100;
const clone=x=>JSON.parse(JSON.stringify(x));
const fail=reason=>({ok:false,reason});
function initial(){return {phase:'route',route:null,branch:null,revision:0,stationId:null,rows:[],archive:[],streetRejected:false,events:[],submission:null,grade:null}}
const legRows=(u,leg)=>u.rows.filter(r=>leg==='FWD'?r.leg==='FWD':r.leg!=='FWD');
const seq=u=>[...FWD,...(u.branch==='suspect'?BWD_TRAP:BWD)];
export function nextU02(u){
 if(!u||!['setup','observe'].includes(u.phase))return null;
 const index=Math.floor(u.rows.length/2),setupId=seq(u)[index];
 if(!setupId)return null;
 return {setupId,role:u.rows.length%2?'FS':'BS',revision:u.revision};
}
function journal(rows){
 if(rows.length!==6)return null;
 let bs=0,fs=0; for(const r of rows){if(!Number.isFinite(r.rod))return null;if(r.role==='BS')bs+=r.rod;else fs+=r.rod}
 return {sumBS:r4(bs),sumFS:r4(fs),dh:r4(bs-fs)};
}
export function deriveU02(u){
 const f=journal(legRows(u,'FWD')),b=journal(legRows(u,'BWD'));
 const ready=!!(f&&b),misclosureMm=ready?r2((f.dh+b.dh)*1000):null;
 const tolerable=ready&&Math.abs(misclosureMm)<=4.0001;
 const dhMean=tolerable?r4((f.dh-b.dh)/2):null,wallH=dhMean===null?null:r4(120.250+dhMean);
 return {fwdComplete:!!f,bwdComplete:!!b,ready,tolerable,sumBSFwd:f?.sumBS??null,sumFSFwd:f?.sumFS??null,dhFwd:f?.dh??null,sumBSBwd:b?.sumBS??null,sumFSBwd:b?.sumFS??null,dhBwd:b?.dh??null,misclosureMm,dhMean,wallH,diffG06Mm:wallH===null?null:r2((wallH-124)*1000)};
}
function grade(u,sub){
 const m=deriveU02(u),errors=[];
 if(u.phase!=='report-ready'||!m.ready)errors.push('Нужны два полных независимых журнала.');
 if(!m.tolerable)errors.push('Невязка превышает 4 мм: уравнивать нельзя, повторите обратный ход.');
 if(m.tolerable){
  if(!near(ru(sub.wallMarkH),m.wallH,.003))errors.push('Проверьте уравненную отметку репера.');
  if(!near(ru(sub.designPlaneH),124,.002))errors.push('Укажите отдельную проектную отметку Г06.');
  if(!near(ru(sub.diffMm),m.diffG06Mm,3)||ru(sub.diffMm)>=0)errors.push('Нужно знаковое отклонение: репер минус проект.');
  if(!near(ru(sub.misclosureMm),m.misclosureMm,.75))errors.push('Запишите знаковую невязку двух ходов.');
  if(sub.method!=='equal-weights')errors.push('Обоснуйте равные веса независимых ходов с одинаковым числом установок.');
  if(sub.verdict!=='Не брак (репер ниже Г06)')errors.push('Раздельно оцените метку и сам проектный горизонт.');
  const wall=tidy(sub.wallLabel),plane=tidy(sub.planeLabel);
  if(!['репер на стене','рп-6','репер рп-6','репер на стене рп-6'].includes(wall)||!['проектный горизонт г06','г06','проект г06'].includes(plane)||wall===plane)errors.push('Раздельно подпишите РП-6 и проектный горизонт Г06.');
 }
 const passed=!errors.length;
 return {passed,errors,metrics:m,summary:passed?`Оба хода приняты. Невязка ${m.misclosureMm.toFixed(1)} мм; РП-6 ${m.wallH.toFixed(3)} м, отклонение от Г06 ${m.diffG06Mm.toFixed(0)} мм.`:'Приёмка не пройдена.'};
}
function perform(u,e){
 if(!e||typeof e!=='object'||u.phase==='accepted')return fail('Серия уже закрыта или неверное событие.');
 switch(e.type){
 case 'route':
  if(u.phase!=='route')return fail('Маршрут уже зафиксирован.');
  if(e.route==='street'){if(u.streetRejected)return fail('Уличная линия уже исключена.');u.streetRejected=true;return {ok:true,reason:'Уличный ход закрыт: персональный подъёмник пересекает прямую линию визирования.'}}
  if(e.route!=='stairs')return fail('Выберите безопасный маршрут.');
  u.route='stairs';u.phase='setup';break;
 case 'branch':
  if(u.phase!=='branch'||!['clean','suspect'].includes(e.branch))return fail('Сначала завершите прямой ход.');
  u.branch=e.branch;u.phase='setup';break;
 case 'setup': {
  const n=nextU02(u);
  if(u.phase!=='setup'||!n||e.setupId!==n.setupId||e.revision!==u.revision+1)return fail('Нужна следующая независимая установка хода.');
  u.stationId=e.setupId;u.revision=e.revision;u.phase='observe';break;
 }
 case 'shot': {
  const n=nextU02(u),r=e.row,s=n&&sight(n.setupId,n.role);
  if(u.phase!=='observe'||!n||!r||!s||u.stationId!==n.setupId||r.setupId!==n.setupId||r.role!==n.role||r.revision!==u.revision||r.id!==`U02-${u.revision}-${n.role}`||r.leg!==s.leg||r.pointId!==s.pointId||r.target!==s.target||r.pointName!==s.pointName||r.source!=='SOUTH-DL202:pixel-decoder:v2'||r.focused!==true||r.levelled!==true||!near(r.cross,0,.048)||r.cross<0||!near(r.focusError,0,Math.max(.35,s.distance*.055))||r.focusError<0||!near(r.rod,s.rod,.002)||!near(r.dist,s.distance,.12)||r.dist<=0||r.rod<=0||u.rows.some(x=>x.id===r.id)||u.archive.some(a=>a.rows.some(x=>x.id===r.id)))return fail('Отсчёт не принадлежит текущей станции/рейке, неверен фокус, дистанция или пиксельное чтение.');
  u.rows.push(clone(r));
  if(n.role==='BS')break;
  if(u.rows.length===6){u.phase='branch';u.stationId=null;break}
  if(u.rows.length===12){const m=deriveU02(u);u.phase=m.tolerable?'report-ready':'repeat';u.stationId=null;break}
  u.phase='setup';u.stationId=null;break;
 }
 case 'repeat':{
  const m=deriveU02(u);
  if(u.phase!=='repeat'||!m.ready||m.tolerable||e.decision!=='reject-and-repeat')return fail('Повтор только после отказа по недопустимой невязке.');
  u.archive.push({branch:u.branch,rows:clone(legRows(u,'BWD')),misclosureMm:m.misclosureMm,decision:e.decision});
  u.rows=legRows(u,'FWD');u.branch='clean';u.phase='setup';u.stationId=null;break;
 }
 case 'grade':{
  const g=grade(u,e.submission||{});
  u.grade=g;u.submission=clone(e.submission||{});
  if(g.passed){u.phase='accepted';u.stationId=null}
  return {ok:true,grade:g};
 }
 default:return fail('Неизвестный шаг.');
 }
 return {ok:true};
}
export function replayU02(events){
 if(!Array.isArray(events)||events.length>300)return null;
 const u=initial();
 try{for(const e of events){const result=perform(u,e);if(!result.ok)return null;u.events.push(clone(e))}}catch{return null}
 return u;
}
function sync(state,u){
 state.u02={schema:U02_SCHEMA,...u};
 state.stationId=u.stationId||nextU02(u)?.setupId||'FWD-1';
 state.dlReadings=Object.fromEntries(u.rows.map(r=>[`${r.setupId}:${r.role}`,r]));
 state.observations=u.rows.slice();
 state.passed=u.phase==='accepted'&&u.grade?.passed===true;
 state.lastGrade=u.grade;
 state.exportImportVerified=false; // U02 does not require the F02 native transfer exercise.
 return state.u02;
}
export function ensureU02(state){
 if(state.missionId!=='U02')return null;
 const raw=state.u02;
 if(raw?.schema===U02_SCHEMA){const replay=replayU02(raw.events);if(replay)return sync(state,replay)}
 // Legacy unbound/fabricated raw rows cannot be promoted. Preserve old journal separately for inspection only.
 if(!state.u02Legacy&&state.dlReadings&&Object.keys(state.dlReadings).length)state.u02Legacy=clone(state.dlReadings);
 return sync(state,initial());
}
export function eventU02(state,e){
 const u=ensureU02(state);if(!u)return fail('Не U02.');
 const next=replayU02(u.events);const result=perform(next,e);if(!result.ok)return result;
 next.events.push(clone(e));sync(state,next);return result;
}
export function recordU02(state,row){return eventU02(state,{type:'shot',row})}
export function submitU02(state,sub){
 const u=ensureU02(state);
 if(u.phase==='accepted')return u.grade;
 const result=eventU02(state,{type:'grade',submission:sub||{}});
 return result.grade||{passed:false,errors:[result.reason],summary:'Приёмка не пройдена.'};
}
export function validateCompletedU02(raw){
 try{
  const state=typeof raw==='string'?JSON.parse(raw):raw;
  if(state?.missionId!=='U02'||state.passed!==true||state.u02?.schema!==U02_SCHEMA||state.u02.phase!=='accepted')return false;
  const u=replayU02(state.u02.events);
  if(!u||u.phase!=='accepted'||!u.grade?.passed||u.rows.length!==12||!deriveU02(u).tolerable)return false;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  return same(state.u02.rows,u.rows)&&same(state.u02.archive,u.archive)&&same(state.u02.grade,u.grade)&&same(state.u02.submission,u.submission)&&same(state.observations,u.rows)&&same(state.lastGrade,u.grade)&&same(state.dlReadings,Object.fromEntries(u.rows.map(r=>[`${r.setupId}:${r.role}`,r])));
 }catch{return false}
}
export function journalTsv(u){
 const header='branch\tattempt\tid\tsetup\tleg\trole\tpoint\trod_m\tdist_m';
 const lines=[];
 const add=(rows,branch,attempt)=>rows.forEach(r=>lines.push([branch,attempt,r.id,r.setupId,r.leg,r.role,r.pointName,r.rod.toFixed(4),r.dist.toFixed(3)].join('\t')));
 u.archive.forEach((a,i)=>add(a.rows,a.branch,`rejected-${i+1}`));add(u.rows,u.branch||'forward','current');
 return [header,...lines].join('\r\n');
}
