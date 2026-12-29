/* Strict DOM-free replay for #27 E10, #28 E11, #29 E12, #30 E13. All grade values derive from actual bound rows.
 * No write APIs on window, no generated measurements in production. External native adapters must submit genuine capture envelopes. */
import {SPECS,NATIVE_TS_SOURCE,NATIVE_DL_SOURCE,expectedNative,reducePoint,dxy,d3} from './layout.mjs';
const VERSION='geolab.career.27-30/v1';
const clone=x=>JSON.parse(JSON.stringify(x));
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const near=(x,y,t)=>finite(x)&&finite(y)&&Math.abs(x-y)<=t;
const vec=x=>Array.isArray(x)&&x.length===3&&x.every(finite);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const n=v=>{if(finite(v))return v;const t=String(v??'').trim().replace(',','.');return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(t)?Number(t):NaN};
const ang=(a,b)=>Math.abs(((a-b+540)%360+360)%360-180);
const fromFace=(v,face)=>((v-(face==='FR'?180:0))%360+360)%360;
const dot=(a,b)=>a.reduce((x,v,i)=>x+v*b[i],0);
const unit=v=>{const d=Math.hypot(...v);return d>0?v.map(x=>x/d):null};
const fail=reason=>({ok:false,reason});
const round=(x,p=4)=>{const v=Number(x.toFixed(p));return Object.is(v,-0)?0:v};
function initial(missionId,variant='full',mode='training'){
 const spec=SPECS[missionId];if(!spec||!['training','practice','pro'].includes(mode)||!['full','schematic-only'].includes(variant)||(variant!=='full'&&missionId!=='E11'))throw Error('Unknown fixture');
 return {schema:VERSION,missionId,variant,mode,assistance:[],phase:missionId==='E10'?'presentation':missionId==='E11'?'inspection':'setup',stationId:null,stationRevision:0,targetRevision:0,preparedTarget:null,rows:[],events:[],submission:null,grade:null,presented:false,straightA:false,straightB:false,document:null,firstDecision:null,unknown:{route:null,cableH:null,depth:null},passed:false};
}
function plan(u){return SPECS[u.missionId].sequence.filter(s=>!(u.missionId==='E11'&&u.variant==='schematic-only'&&['Bm','Bp'].includes(s[1])))}
export function nextStep(state){const q=plan(state)[state.rows.length];return q?{stationId:q[0],targetId:q[1],role:q[2]}:null;}
export function createState(missionId,{variant='full',mode='training'}={}){return initial(missionId,variant,mode)}
function validateRaw(u,r){
 const spec=SPECS[u.missionId],q=nextStep(u);if(!q||!r||u.phase!=='observe'||u.stationId!==q.stationId||r.stationId!==q.stationId||r.targetId!==q.targetId||r.role!==q.role||r.stationRevision!==u.stationRevision||r.targetRevision!==u.targetRevision||r.id!==`${u.missionId}-${u.stationRevision}-${u.targetRevision}-${u.rows.length+1}`||u.rows.some(x=>x.id===r.id)||r.focused!==true||r.levelled!==true||r.code!==spec.points[q.targetId].code)return fail('Снимите именно текущую физическую цель со штатного прибора; старая запись/станция/код не допускаются.');
 const t=spec.points[q.targetId],physical=expectedNative(u.missionId,q.stationId,q.targetId);
 if(u.missionId==='E10'){
  if(r.source!==NATIVE_DL_SOURCE||r.edmMode!=='LEVEL'||!near(r.rod,physical.rod,.0025)||!near(r.dist,physical.distance,.12)||!near(r.cross,0,.048)||r.cross<0||!near(r.focusError,0,Math.max(.35,physical.distance*.055))||r.focusError<0||r.rayClear!==true||r.zeroOffset!==t.zeroOffset||r.assetId!==`e10-staff-${q.targetId}`||r.scanNode!=='CORE_STAFF_SCAN_FACE'||!vec(r.physicalFootENU)||d3(r.physicalFootENU,t.enu)>.001||!vec(r.scanZeroENU)||d3(r.scanZeroENU,physical.scanZero)>.001||typeof r.nativeObservationId!=='string'||!r.nativeObservationId||u.rows.some(x=>x.nativeObservationId===r.nativeObservationId)||!u.presented)return fail('Отсчёт должен быть реальным пиксельным чтением безопасно предъявленной рейки с документированным нулём.');
 }else{
  if(r.source!==NATIVE_TS_SOURCE||r.edmMode!==t.mode||r.rayHit!==true||r.nodeName!==t.node||r.assetId!==t.assetId||!vec(r.enu)||d3(r.enu,t.enu)>(t.mode==='PR'?.025:.018)||!near(r.distance,physical.distance,.04)||!near(r.hd,physical.hd,.04)||!finite(r.haDeg)||!finite(r.vaDeg)||r.haDeg<0||r.haDeg>=360||r.vaDeg<0||r.vaDeg>360||!['FL','FR'].includes(r.face)||!vec(r.rayOriginENU)||d3(r.rayOriginENU,spec.stations[q.stationId].axis)>.003||!vec(r.rayDirectionENU)||!near(Math.hypot(...r.rayDirectionENU),1,.003)||typeof r.nativeObservationId!=='string'||!r.nativeObservationId||u.rows.some(x=>x.nativeObservationId===r.nativeObservationId)||!finite(r.aimErrorDeg)||r.aimErrorDeg<0||r.aimErrorDeg>.15||!finite(r.focusError)||r.focusError<0||r.focusError>Math.max(.35,physical.distance*.055)||!near(r.distance**2,r.hd**2+(r.enu[2]-spec.stations[q.stationId].axis[2])**2,Math.max(.08,r.distance*.08)))return fail('Не подтверждён реальный оптический луч/поверхность, режим, резкость, код или геометрия исходного отсчёта.');
  // Native VA is zenith or attached direction-angle convention; adapter must explicitly supply calibrated signed elevation.
  const delta=r.enu.map((x,i)=>x-r.rayOriginENU[i]),d=unit(delta);const elev=Math.atan2(delta[2],Math.hypot(delta[0],delta[1]))*180/Math.PI;const bearing=(Math.atan2(delta[0],delta[1])*180/Math.PI+360)%360;
  if(!d||dot(d,r.rayDirectionENU)<Math.cos(.20*Math.PI/180)||!near(r.elevationDeg,elev,.20)||!near(r.elevationDeg,physical.elevation,.20)||ang(r.vaDeg,r.face==='FR'?270+elev:90-elev)>.20||!near(r.distance,Math.hypot(...delta),.04)||!near(r.hd,Math.hypot(delta[0],delta[1]),.04))return fail('Сырые VA/SD/HD и луч не согласуются с физической целью и системой лица.');
  const ori=u.rows.find(o=>o.role==='ORIENT');
  if(r.role==='ORIENT'){
   if(t.mode!=='PR'||!near(r.bearingDeg,physical.bearing,.20))return fail('Нужен физический исходный ориентир известной станции.');
  }else if(!ori||ang((fromFace(r.haDeg,r.face)-fromFace(ori.haDeg,ori.face)+expectedNative(u.missionId,ori.stationId,ori.targetId).bearing+360)%360,bearing)>.20)return fail('Горизонтальный угол не привязан к принятому ориентиру.');
  if(u.missionId==='E12'&&q.targetId!=='ORI'&&(u.preparedTarget!==q.targetId||r.targetRevision!==t.poseRevision||r.material!=='HDPE'||r.axisSource!=='visible-crown+known-pole'||r.axisTransfer!==1.68))return fail('Сначала предъявите текущую фактическую вершину с вертикальной вехой и известным переносом на ось.');
 }
 return {ok:true};
}
function derived10(u){
 if(u.rows.length!==6)return null;const [bs,k1,fs,tbs,k2,check]=u.rows.map(r=>r.rod);const s1=SPECS.E10,hi1=s1.points.BM.H+bs,h1=hi1-k1-s1.points.K1.zeroOffset,tH=hi1-fs,hi2=tH+tbs,h2=hi2-k2-s1.points.K2.zeroOffset,checkH=hi2-check,length=dxy(s1.points.K1.enu,s1.points.K2.enu),delta=h2-h1,slope=delta/length*1000;
 return {k1H:round(h1),k2H:round(h2),tH:round(tH),checkH:round(checkH),closureMm:round((checkH-s1.points.BM2.H)*1000,3),length,delta:round(delta),signedSlopePerMille:round(slope,3),fallPerMille:round(-slope,3),direction:slope<0?'K1->K2':slope>0?'K2->K1':'flat'};
}
const row=(u,id)=>u.rows.find(r=>r.targetId===id);
const reduced=(u,id)=>{const r=row(u,id),t=SPECS[u.missionId].points[id];return r?r.enu.map((x,i)=>x+(t.reduce?.[i]||0)):null};
function intersection(a,b,c,d){const ux=b[0]-a[0],uy=b[1]-a[1],vx=d[0]-c[0],vy=d[1]-c[1],den=ux*vy-uy*vx;if(Math.abs(den)<1e-10)return null;const qx=c[0]-a[0],qy=c[1]-a[1],t=(qx*vy-qy*vx)/den,s=(qx*uy-qy*ux)/den;if(t<0||t>1||s<0||s>1)return null;return {e:a[0]+t*ux,n:a[1]+t*uy,t,s,hA:a[2]+t*(b[2]-a[2]),hB:c[2]+s*(d[2]-c[2])};}
function derived11(u){if(u.variant==='schematic-only')return {status:'not-established',clearance:null,p:null,required:.250};const a=reduced(u,'A0'),b=reduced(u,'A20'),c=reduced(u,'Bm'),d=reduced(u,'Bp');if(!a||!b||!c||!d||!u.straightA||!u.straightB)return null;const p=intersection(a,b,c,d);if(!p)return null;const gap=p.hB-p.hA;return {status:'measured',p:[round(p.e-4),round(p.n-8)],outerTopA:round(p.hA+SPECS.E11.datum),outerBottomB:round(p.hB+SPECS.E11.datum),clearance:round(gap),required:.250,deficitMm:round((.250-gap)*1000,2)};}
function derived12(u){const points=['A','B','C','D'].map(id=>reduced(u,id));if(points.some(p=>!p))return null;const local=points.map(p=>[p[0]-8,p[1]-11,p[2]+SPECS.E12.datum]);const lens=points.slice(1).map((p,i)=>dxy(points[i],p));const a=local[0],d=local[3],chordV=a[1]+(6-a[0])/(d[0]-a[0])*(d[1]-a[1]);return {points:local.map(p=>p.map(x=>round(x))),order:['A','B','C','D'],length:round(lens.reduce((a,b)=>a+b,0)),legs:lens.map(x=>round(x)),chord:round(dxy(points[0],points[3])),chordVAt6:round(chordV),deviationAt6:round(local[2][1]-chordV),scope:'presented-only'};}
function derived13(u){const a=reduced(u,'C1'),b=reduced(u,'C2');if(!a||!b)return null;const st=SPECS.E13.stand.enu,dx=b[0]-a[0],dy=b[1]-a[1],toCoverLine=Math.abs(dx*(st[1]-a[1])-dy*(st[0]-a[0]))/Math.hypot(dx,dy);return {coverH:[round(a[2]+SPECS.E13.datum),round(b[2]+SPECS.E13.datum)],toCoverLine:round(toCoverLine),inferredCableRoute:null,inferredCableH:null,documentPoint:u.document?{enu:u.document.enu,H:u.document.H,planGap:round(dxy(st,u.document.enu)),coverage:'one point only'}:null,clearanceEstablished:false};}
export function derive(u){return ({E10:derived10,E11:derived11,E12:derived12,E13:derived13}[u.missionId])(u)}
function grade(u,sub){const m=derive(u),errors=[];
 if(u.phase!=='report-ready'||!m)errors.push('Сначала завершите подтверждённую полевую последовательность.');
 else if(u.missionId==='E10'){
  if(Math.abs(m.closureMm)>4)errors.push('Контрольный репер не замкнулся: повторите ход, не подгоняйте значения.');
  if(!near(n(sub.k1H),m.k1H,.004)||!near(n(sub.k2H),m.k2H,.004)||!near(n(sub.length),m.length,.02))errors.push('Сверьте оба INVERT и горизонтальную длину из осевого плана.');
  if(sub.arrow!=='K1->K2'||sub.arrow!==m.direction)errors.push('Стрелка должна показывать фактическое направление стока.');
  if(sub.units!=='‰'||!(['signed','fall'].includes(sub.convention))||!near(n(sub.slope),sub.convention==='signed'?m.signedSlopePerMille:m.fallPerMille,.15))errors.push('Уклон в промилле; подпишите знаковую конвенцию.');
  if(sub.intervalVerdict!==(m.fallPerMille>=5&&m.fallPerMille<=7?'within-plan-interval':'out-of-interval'))errors.push('Сопоставьте фактическую величину падения с учебным интервалом 5–7‰.');
  if(sub.scope!=='geodetic-profile-only')errors.push('Нивелирование не доказывает гидравлическую пропускную способность.');
 }else if(u.missionId==='E11'){
  if(u.variant==='schematic-only'){if(sub.status!=='not-established'||sub.clearance!==null||sub.verdict!=='hold-request-presentation')errors.push('Схема B не доказывает фактический просвет; укажите «не установлен» и предъявление.');}
  else{if(sub.status!=='measured'||!near(n(sub.pu),m.p[0],.025)||!near(n(sub.pv),m.p[1],.025)||!near(n(sub.topA),m.outerTopA,.004)||!near(n(sub.bottomB),m.outerBottomB,.004)||!near(n(sub.clearance),m.clearance,.005)||!near(n(sub.deficitMm),m.deficitMm,4))errors.push('Нужен просвет ближайших наружных поверхностей именно в общей точке пересечения, не оси.');if(sub.verdict!=='hold-designer')errors.push('Не изменяйте трассы сами: оформите расхождение проектировщику.');}
 }else if(u.missionId==='E12'){
  if(!eq(sub.order,['A','B','C','D'])||!near(n(sub.length),m.length,.025)||!near(n(sub.chord),m.chord,.025)||!near(n(sub.deviationAt6),m.deviationAt6,.025)||sub.scope!=='presented-only'||sub.status!=='asbuilt-change-request')errors.push('Сдайте все фактические вершины по порядку, длины и поперечное отклонение, отдельный открытый запрос; не заменяйте ломаную хордой.');
  if(!Array.isArray(sub.vertices)||sub.vertices.length!==4||sub.vertices.some((p,i)=>!Array.isArray(p)||p.length!==3||p.some((v,j)=>!near(n(v),m.points[i][j],.02))))errors.push('Исполнительная запись каждой вершины должна соответствовать измерению в общей системе, включая видимую H.');
 }else if(u.missionId==='E13'){
  if(u.firstDecision!=='insufficient-data'||!u.document||!near(n(sub.cover1H),m.coverH[0],.005)||!near(n(sub.cover2H),m.coverH[1],.005)||!near(n(sub.coverLineGap),m.toCoverLine,.02)||sub.route!==null||sub.depth!==null||sub.cableH!==null||sub.documentId!==u.document.id||!near(n(sub.documentH),u.document.H,.003)||!near(n(sub.documentGap),m.documentPoint.planGap,.02)||sub.coverage!=='one-point-only'||sub.verdict!=='hold-assessment')errors.push('Две крышки — только видимые признаки; одна документальная точка не подтверждает трассу, глубину или свободное место фундамента.');
 }
 return {passed:errors.length===0,errors,metrics:m,summary:errors.length?'Отчёт не принят.':'Измеренная ведомость принята; проектные ограничения сохранены.'};
}
function step(u,e){if(!e||u.phase==='accepted')return fail('Попытка закрыта или неверное событие.');const q=nextStep(u),spec=SPECS[u.missionId];switch(e.type){
 case 'help':if(u.mode==='pro'||typeof e.hintId!=='string'||e.hintId.length>80||e.hintId!==`${u.missionId}:${u.phase}:${u.rows.length}`)return fail('Самостоятельный режим или неверный запрос помощи.');u.assistance.push({hintId:e.hintId,phase:u.phase,rows:u.rows.length});break;
 case 'presentation':if(u.missionId!=='E10'||u.phase!=='presentation'||e.method!=='present-safe-staff'||e.zeroOffset!==.65)return fail('Запросите безопасное предъявление лотков с документированным нулём.');u.presented=true;u.phase='setup';break;
 case 'inspection':if(u.missionId!=='E11'||u.phase!=='inspection'||e.source!=='presented-straight-segments'||e.straightA!==true||e.straightB!==(u.variant==='full'))return fail('Подтвердите предъявление прямых участков; схемную B не выдавайте за измеренную.');u.straightA=true;u.straightB=e.straightB;u.phase='setup';break;
 case 'setup':if(u.phase!=='setup'||!q||e.stationId!==q.stationId||e.revision!==u.stationRevision+1)return fail('Перейдите именно на следующую безопасную станцию.');u.stationId=e.stationId;u.stationRevision=e.revision;u.targetRevision=u.missionId==='E12'?0:1;u.phase='observe';break;
 case 'present-prism':if(u.missionId!=='E12'||u.phase!=='present-prism'||!q||e.targetId!==q.targetId||e.revision!==spec.points[q.targetId].poseRevision)return fail('Предъявите следующую вершину, не перемещайте призму в угаданную точку.');u.preparedTarget=q.targetId;u.targetRevision=e.revision;u.phase='observe';break;
 case 'shot':{const v=validateRaw(u,e.row);if(!v.ok)return v;u.rows.push(clone(e.row));const next=nextStep(u);if(!next){u.phase=u.missionId==='E13'?'first-assessment':'report-ready';break}if(next.stationId!==u.stationId){u.phase='setup';u.stationId=null;break}if(u.missionId==='E12'){u.phase='present-prism';u.preparedTarget=null;}else {u.targetRevision++;u.phase='observe';}break;}
 case 'first-assessment':if(u.missionId!=='E13'||u.phase!=='first-assessment'||e.decision!=='insufficient-data'||e.route!==null||e.depth!==null||e.cableH!==null||!near(n(e.coverLineGap),derive(u)?.toCoverLine,.02))return fail('Сдайте измеренную линию крышек как видимый признак; глубина и трасса неизвестны.');u.firstDecision=e.decision;u.phase='request-investigation';break;
 case 'investigation':if(u.missionId!=='E13'||u.phase!=='request-investigation'||e.documentId!==spec.document.id)return fail('Сначала отдельный запрос обследования.');u.document=clone(spec.document);u.phase='report-ready';break;
 case 'grade':{const g=grade(u,e.submission||{});u.grade=g;u.submission=clone(e.submission||{});u.passed=g.passed;if(g.passed)u.phase='accepted';return {ok:true,grade:g};}
 default:return fail('Неизвестный шаг.');}
 return {ok:true};}
export function replay(missionId,variant,events,mode='training'){try{if(!Array.isArray(events)||events.length>300)return null;const u=initial(missionId,variant,mode);for(const e of events){const r=step(u,e);if(!r.ok)return null;u.events.push(clone(e))}return u}catch{return null}}
export function dispatch(state,event){const u=replay(state.missionId,state.variant,state.events,state.mode);if(!u)return fail('Повреждён исходный журнал.');const result=step(u,event);if(!result.ok)return result;u.events.push(clone(event));Object.assign(state,u);return result;}
export function submit(state,submission){if(state.phase==='accepted')return state.grade;return dispatch(state,{type:'grade',submission}).grade??{passed:false,errors:['Отчёт не принят']};}
export function restore(raw){try{const x=typeof raw==='string'?JSON.parse(raw):raw;if(x?.schema!==VERSION)return null;const u=replay(x.missionId,x.variant,x.events,x.mode);if(!u||!eq(x,u))return null;return u}catch{return null}}
export function validateCompleted(raw,missionId){const u=restore(raw);return !!u&&u.missionId===missionId&&u.phase==='accepted'&&u.passed===true&&u.grade?.passed===true&&u.rows.length===plan(u).length;}
export const validateCompletedE10=raw=>validateCompleted(raw,'E10');export const validateCompletedE11=raw=>validateCompleted(raw,'E11');export const validateCompletedE12=raw=>validateCompleted(raw,'E12');export const validateCompletedE13=raw=>validateCompleted(raw,'E13');
export const storageKey=(projectId,id)=>`geolab.ec.next20.v1:career:${encodeURIComponent(projectId)}:${id}`;
