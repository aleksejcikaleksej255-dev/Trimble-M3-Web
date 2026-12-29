/* Mission-scoped event-sourced physical acceptance for #19–22. No DOM or synthetic measurements here. */
import {MISSIONS,F10,F11,F12,U05,DATUM,PLAN,DIST,bearing,angleDelta,mid,centroid,isFiniteVector as vec} from './survey-data.mjs';
import {ASSET_PINS,TARGETS} from './asset-pins.mjs';
const SCHEMA='geolab.career.19-22/v1', EPS=.00001;
const num=x=>typeof x==='number'&&Number.isFinite(x),near=(a,b,t)=>num(a)&&num(b)&&Math.abs(a-b)<=t+EPS;
const clone=x=>JSON.parse(JSON.stringify(x)); const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);const ok=(extra={})=>({ok:true,...extra}); const no=reason=>({ok:false,reason});
const row=(s,id)=>s.rows.find(x=>x.id===id);const epochRows=(s,epoch)=>s.rows.filter(x=>x.epoch===epoch);
const subset=(s,epoch,station,target,kind='TS')=>s.rows.filter(x=>x.epoch===epoch&&x.station===station&&x.target===target&&x.kind===kind);const last=(a)=>a.at(-1);
const axisOf=(id,station)=>MISSIONS[id].stations[station]?.axis;
const expectedRef=(s,id)=>MISSIONS[s.missionId].refs?.[id];
const saneEpoch=(s,e)=>e.epoch===s.epoch&&e.station===s.station&&e.setupRevision===s.setupRevision;
const invalid=s=>{s.passed=false;s.submission=null;s.grade=null;};
function initial(missionId){const c=MISSIONS[missionId];if(!c)return null;return {schema:SCHEMA,missionId,revision:null,epoch:c.epochs?.[0]??c.epoch,phase:'active',station:null,setupRevision:0,oriented:false,partner:null,partnerRevision:0,partnerSettled:false,staffTarget:null,staffRevision:0,rows:[],observations:[],marks:{},witnesses:{},loss:null,recovery:null,photos:{},crew:null,preDecision:null,postDecision:null,benchmark:{},events:[],submission:null,grade:null,passed:false};}
function definition(s,e){
 const m=s.missionId,t=e.target,c=MISSIONS[m];
 if(m==='F10'&&t==='PARTNER')return s.partner&&{point:[s.partner[0],s.partner[1],s.partner[2]+c.initialPoleH],binding:TARGETS.F10.PARTNER,mode:'PR'};
 // Shared F09 W physical glass is pinned exactly; no fake K point reused.
 if(c.refs?.[t]&&m!=='U05')return {point:c.refs[t],binding:TARGETS.shared[t],mode:'PR'};
 if(m==='F11'&&s.epoch===F11.epoch){const p=F11.edges[t]??(t==='P02-CENTRE'?F11.piles.P02.actual:null);if(p)return {point:p,binding:TARGETS.F11[t],mode:'DR'};}
 if(m==='F12'){
  const p=s.epoch==='pre-defect'?F12.groupBefore[t]:s.epoch==='pre-corrected'?F12.groupCorrected[t]:F12.slab[t];
  if(p)return {point:p,binding:TARGETS.F12[s.epoch]?.[t],mode:'DR'};
 }
 return null;
}
function validateBinding(hit,b){return !!b&&hit&&hit.firstHit===true&&hit.assetId===b.assetId&&/^[a-f0-9]{64}$/.test(ASSET_PINS[b.file]||'')&&hit.assetSHA256===ASSET_PINS[b.file]&&hit.nodeName===b.nodeName&&hit.material===b.material;}
function physicalTS(s,e,def){
 const axis=axisOf(s.missionId,e.station),h=e.hit;if(!axis||!def||!def.binding||!validateBinding(h,def.binding)||e.source!=='native-ts:first-hit:v1'||e.focused!==true||e.edmMode!==def.mode||!vec(e.measuredENU)||!vec(h.rawENU)||!vec(e.rayOriginENU)||DIST(axis,e.rayOriginENU)>.00025||!num(e.haDeg)||!num(e.vaDeg)||!num(e.hd)||!num(e.sd)||!num(e.vd))return false;
 let measured=h.rawENU;
 if(def.mode==='PR'){
  const c=h.calibration;if(!c||c.kind!=='physical-glass-centroid'||!vec(c.centerENU)||!num(c.rawDistance)||!num(c.crossTrackM)||!num(c.correctionM))return false;
  measured=c.centerENU;const d=DIST(axis,h.rawENU),dr=h.rawENU.map((v,i)=>v-axis[i]),dc=measured.map((v,i)=>v-axis[i]),projection=dr.reduce((sum,v,i)=>sum+v*dc[i],0)/d,cross=Math.hypot(...dc.map((v,i)=>v-projection*dr[i]/d));
  if(!near(c.rawDistance,d,.0003)||!near(c.correctionM,DIST(axis,measured)-d,.0003)||!near(c.crossTrackM,cross,.0003)||c.correctionM<.035||c.correctionM>.075||cross>.0185||DIST(measured,def.point)>.005)return false;
 }else if(DIST(measured,def.point)>.004)return false; // physical DR surface, no canonical snap
 const sd=DIST(axis,measured),hd=PLAN(axis,measured),vd=measured[2]-axis[2],va=Math.acos(vd/sd)*180/Math.PI;
 return DIST(e.measuredENU,measured)<.00025&&near(e.sd,sd,.00025)&&near(e.hd,hd,.00025)&&near(e.vd,vd,.00025)&&Math.abs(angleDelta(e.haDeg,bearing(axis,measured)))<.001&&near(e.vaDeg,va,.001);
}
function dlDefinition(s,e){const m=s.missionId;if(m==='F11'&&['L11A','L11B'].includes(s.station))return F11.verticalRef[e.target]??({P01:F11.piles.P01.actual,P02:F11.piles.P02.actual}[e.target]);if(m==='U05')return U05.refs[e.target]??U05.grid[e.target];return null;}
function physicalDL(s,e,p){const axis=axisOf(s.missionId,e.station),b=TARGETS.staff,foot=(s.missionId==='F11'?TARGETS.footF11:TARGETS.footU05)[e.target];if(!axis||!p||!e.hit||!validateBinding(e.hit,b)||!validateBinding(e.footContact,foot)||!vec(e.footContact.rawENU)||DIST(e.footContact.rawENU,p)>.00025||e.source!=='SOUTH-DL202:pixel-decoder:v2'||e.focused!==true||e.levelled!==true||!vec(e.footENU)||DIST(e.footENU,p)>.00025||!vec(e.hit.rawENU)||!num(e.rod)||!num(e.dist)||!num(e.cross)||!num(e.focusError)||e.cross<0||e.cross>.048||e.focusError<0||e.focusError>Math.max(.35,e.dist*.055)||e.rod<=0||e.rod>=3)return false;
 const d=PLAN(axis,p),bias=s.missionId==='U05'&&s.station==='L5B'&&e.target==='Q3'?.001:0;
 // Input rod is real pixel decode; scenario expected value only bounds valid physical proof.
 return near(e.dist,d,.12)&&near(e.rod,axis[2]-p[2]+bias,.0015)&&Math.abs(e.hit.rawENU[2]-axis[2])<.003&&PLAN(e.hit.rawENU,p)<.055;
}
function readyRef(s,e){const c=MISSIONS[s.missionId],sta=c.stations[s.station];return sta?.bs===e.target;}
const activeObs=(s,x)=>x&&x.epoch===s.epoch&&x.station===s.station&&x.setupRevision===s.setupRevision;
function addMeasurement(s,e){
 if(!s.station||!saneEpoch(s,e)||!s.revision||s.phase!=='active'||!e.id||s.rows.some(x=>x.id===e.id))return no('Не текущая установка/эпоха/ревизия или повтор ID.');
 if(e.kind==='TS'){
  const d=definition(s,e);if(!physicalTS(s,e,d))return no('Нет подтверждённого первого попадания на нужную физическую поверхность/стекло.');
  if(e.target==='PARTNER'&&(!s.partnerSettled||e.partnerRevision!==s.partnerRevision||e.verticalPole!==true))return no('Веха должна быть остановлена, вертикальна и текущей ревизии.');
  const orientation=readyRef(s,e);if(!orientation&&!s.oriented)return no('Сначала независимое ориентирование по принятой марке.');
  if(orientation)s.oriented=true;
  const data={...clone(e),orientation,kind:'TS'};
  if(s.missionId==='F10'&&e.target==='PARTNER')data.planRecord={E:e.measuredENU[0],N:e.measuredENU[1],H:num(e.prismHeight)&&near(e.prismHeight,F10.initialPoleH,.001)?e.measuredENU[2]+DATUM-e.prismHeight:null};
  s.rows.push(data);
 }else if(e.kind==='DL'){
  const p=dlDefinition(s,e);if(e.target!==s.staffTarget||e.staffRevision!==s.staffRevision||!physicalDL(s,e,p))return no('Не физическая рейка/пятка, неверный отсчёт или фокус.');
  const bs=readyRef(s,e),key=`${s.epoch}:${s.setupRevision}:${s.station}`;let mark=s.benchmark[key];
  if(bs){if(mark?.closeId)return no('Установка закрыта контрольным отсчётом.');if(!mark){mark=s.benchmark[key]={bsId:e.id,fsIds:[],closeId:null};s.oriented=true;}else{if(mark.fsIds.length===0||mark.fsIds.length<(s.missionId==='U05'&&s.station==='L5A'?9:(s.missionId==='F11'&&s.station==='L11A'?2:1)))return no('Сначала снимите требуемые фактические точки; замыкание только в конце.');mark.closeId=e.id;}}
  else{if(!mark||mark.closeId||!s.oriented)return no('Нужен исходный отсчёт по реперу.');if(mark.fsIds.map(id=>row(s,id)?.target).includes(e.target))return no('Уже записана эта пятка на текущей установке.');mark.fsIds.push(e.id);}
  s.rows.push({...clone(e),kind:'DL',benchmarkRole:bs?(mark.bsId===e.id?'BS':'CLOSE'):'FS'});
 }else return no('Неизвестный физический прибор.');
 s.observations=s.rows.slice();invalid(s);return ok();
}
const distinct=(a)=>new Set(a).size===a.length;
function mark(s,e){if(s.missionId!=='F10'||s.epoch!=='marking'||s.station!=='S')return no('Не эпоха первоначальной установки центров.');const p=F10.piles[e.target]?.design??F10.witnesses[e.target],o=row(s,e.observationId);if(!p||!activeObs(s,o)||o.target!=='PARTNER'||o.partnerRevision!==s.partnerRevision||o.verticalPole!==true||!s.partnerSettled||PLAN(o.measuredENU,p)>F10.planTol||Object.values({...s.marks,...s.witnesses}).some(x=>x.obsId===o.id))return no('Нужна свежая измеренная веха на правильном именно этом знаке.');
 const record={id:e.target,obsId:o.id,enu:[...o.measuredENU.slice(0,2),s.partner[2]],planH:o.planRecord.H};
 if(e.target in F10.piles){if(s.marks[e.target])return no('Существующая закреплённая точка; новая серия оформляется отдельно.');s.marks[e.target]=record;}
 else{const pile=e.target.slice(0,3);if(!s.marks[pile]||s.witnesses[e.target])return no('Сначала закрепите соответствующий центр.');record.pile=pile;record.delta=record.enu.slice(0,2).map((x,i)=>s.marks[pile].enu[i]-x);s.witnesses[e.target]=record;}
 invalid(s);return ok();}
const allF10=(s)=>['P01','P02'].every(id=>s.marks[id])&&Object.keys(F10.witnesses).every(id=>s.witnesses[id]);
function f10Derived(s){if(!allF10(s)||!s.recovery)return null;const p=[s.marks.P01.enu,s.recovery.enu];const witnessPred=['P02A','P02B'].map(id=>s.witnesses[id].enu.slice(0,2).map((x,i)=>x+s.witnesses[id].delta[i]));return {p01:p[0],p02:p[1],spacingM:PLAN(...p),recoveryErrorM:PLAN(s.marks.P02.enu,p[1]),witnessAgreementM:PLAN(witnessPred[0],witnessPred[1]),witnessCount:4,method:s.recovery.method};}
function dlHeights(s,epoch,station){const key=Object.keys(s.benchmark).filter(k=>k.startsWith(`${epoch}:`)&&k.endsWith(`:${station}`)).at(-1),b=s.benchmark[key];if(!b?.closeId)return null;
 const bs=row(s,b.bsId),close=row(s,b.closeId),ref=MISSIONS[s.missionId].refs?.[bs?.target]??F11.verticalRef?.[bs?.target];if(!ref||!bs||!close||!near(bs.rod,close.rod,.002))return null;const h=(ref[2]+DATUM+bs.rod);return {horizon:h,closingError:close.rod-bs.rod,values:Object.fromEntries(b.fsIds.map(id=>{const x=row(s,id);return [x.target,{H:h-x.rod,id:x.id}]}))};}
function f11Derived(s){const a=Object.keys(F11.edges).map(t=>last(subset(s,F11.epoch,'S',t)));if(!a.every(Boolean)||!distinct(a.map(x=>x.id)))return null;const [xp,xm,yp,ym]=a.map(x=>x.measuredENU),cx=mid(xp,xm),cy=mid(yp,ym),centre=mid(cx,cy),radii=a.map(x=>PLAN(x.measuredENU,centre));
 const zSpread=Math.max(...a.map(x=>x.measuredENU[2]))-Math.min(...a.map(x=>x.measuredENU[2])),centreAgreement=PLAN(cx,cy),diameters=[PLAN(xp,xm),PLAN(yp,ym)],check=last(subset(s,F11.epoch,'S2','P02-CENTRE')),check2=last(subset(s,F11.epoch,'S3','P02-CENTRE'));
 if(!check||!check2||!near(diameters[0],1,.01)||!near(diameters[1],1,.01)||centreAgreement>.008||zSpread>.004||radii.some(r=>!near(r,.5,.006))||PLAN(check.measuredENU,check2.measuredENU)>.005)return null;
 const lvl=dlHeights(s,F11.epoch,'L11A'),repeat=dlHeights(s,F11.epoch,'L11B');if(!lvl?.values.P01||!lvl.values.P02||!repeat?.values.P01||!near(lvl.values.P01.H,repeat.values.P01.H,F11.independentTol))return null;
 const design=F11.piles.P01.design,dd=[centre[1]-design[1],centre[0]-design[0]].map(x=>x*1000),H=lvl.values.P01.H,hd=(H-F11.piles.P01.designTopH)*1000;
 return {centreEN:centre.slice(0,2),deltaXmm:dd[0],deltaYmm:dd[1],radialMm:Math.hypot(...dd),H,deltaHmm:hd,planDecision:Math.hypot(...dd)>F11.planTol*1000?'HOLD':'ACCEPT',heightDecision:Math.abs(hd)<=F11.hTol*1000?'IN':'OUT',p02PlanMm:PLAN(mid(check.measuredENU,check2.measuredENU),F11.piles.P02.design)*1000,p02HeightMm:(lvl.values.P02.H-F11.piles.P02.designTopH)*1000,radii,centreAgreementM:centreAgreement,diameters,edgeIds:a.map(x=>x.id),p02Ids:[check.id,check2.id],heightIds: [lvl.values.P01.id,lvl.values.P02.id,repeat.values.P01.id]};}
function groupResult(s,epoch){const a=Object.keys(F12.groupBefore).map(t=>last(subset(s,epoch,'A1',t))),b=Object.keys(F12.groupBefore).map(t=>last(subset(s,epoch,'A2',t)));if(!a.every(Boolean)||!b.every(Boolean)||!distinct([...a,...b].map(x=>x.id))||a.some((x,i)=>PLAN(x.measuredENU,b[i].measuredENU)>F12.controlTol))return null;const p=a.map((x,i)=>mid(x.measuredENU,b[i].measuredENU)),c=centroid(p),sides=[PLAN(p[0],p[1]),PLAN(p[1],p[2]),PLAN(p[2],p[3]),PLAN(p[3],p[0])],diagonals=[PLAN(p[0],p[2]),PLAN(p[1],p[3])];
 if(!near(sides[0],.6,.01)||!near(sides[2],.6,.01)||!near(sides[1],.4,.01)||!near(sides[3],.4,.01)||diagonals.some(d=>!near(d,F12.diagonal,.01)))return null;const dir=bearing(p[0],p[1]);if(Math.abs(angleDelta(dir,bearing([0,0],[.8,.6])))>1.5)return null;return {centre:c.slice(0,2),shiftMm:PLAN(c,F12.groupDesign)*1000,deltaE: c[0]-F12.groupDesign[0],deltaN:c[1]-F12.groupDesign[1],sides,diagonals,ids:[...a,...b].map(x=>x.id)};}
function f12Derived(s){const before=groupResult(s,'pre-defect'),after=groupResult(s,'pre-corrected');if(!before||!after||before.shiftMm<=10||after.shiftMm>10||!s.photos['pre-defect']||!s.preDecision||!s.crew)return null;const p=Object.keys(F12.slab).map(t=>last(subset(s,'post','A1',t))),check=last(subset(s,'post','A2','C'));if(!p.every(Boolean)||!check||!near(p[2].measuredENU[2],check.measuredENU[2],F12.controlTol))return null;const differences=p.map(x=>(x.measuredENU[2]+DATUM-F12.slabFinishH)*1000);return {before,after,slabHeights:p.map(x=>x.measuredENU[2]+DATUM),differences,hold: Object.keys(F12.slab).filter((t,i)=>Math.abs(differences[i])>F12.slabTol*1000),postIds:[...p,check].map(x=>x.id),dates:Object.keys(s.photos),crew:s.crew};}
function u05Derived(s){const a=dlHeights(s,U05.epoch,'L5A'),b=dlHeights(s,U05.epoch,'L5B');if(!a||!b?.values.Q3||Object.keys(a.values).length!==9||!Object.keys(U05.grid).every(t=>num(a.values[t]?.H))||!near(a.values.Q3.H,b.values.Q3.H,U05.repeatTol))return null;const H=Object.keys(U05.grid).map(t=>a.values[t].H),mm=H.map(h=>(h-U05.structuralH)*1000),hold=Object.keys(U05.grid).filter((t,i)=>Math.abs(mm[i])>U05.gridTol*1000);return {horizon:a.horizon,heights:H,mm,hold,repeatMm:(b.values.Q3.H-U05.structuralH)*1000,referenceClosures:[a.closingError,b.closingError],ids:Object.values(a.values).map(x=>x.id),repeatId:b.values.Q3.id,scope:'point-height-grid-only'};}
export function derive(state){switch(state.missionId){case'F10':return f10Derived(state);case'F11':return f11Derived(state);case'F12':return f12Derived(state);case'U05':return u05Derived(state);default:return null;}}
function grade(s,e){const m=derive(s),d=e.submission??{},errors=[];if(!m)errors.push('Не завершены независимые физические наблюдения/документы.');else switch(s.missionId){
 case'F10':if(!near(m.spacingM,8,F10.spacingTol)||m.recoveryErrorM>F10.planTol||m.witnessAgreementM>.005||!near(d.spacingM,m.spacingM,.003)||d.recovered!=='P02'||d.scope!=='plan-centres-not-bearing-capacity')errors.push('Неверные центры/восстановление/межосевое расстояние.');break;
 case'F11':if(!near(d.deltaXmm,m.deltaXmm,2)||!near(d.deltaYmm,m.deltaYmm,2)||!near(d.radialMm,m.radialMm,2)||!near(d.H,m.H,.002)||!near(d.deltaHmm,m.deltaHmm,2)||d.plan!==m.planDecision||d.height!==m.heightDecision||m.planDecision!=='HOLD'||m.heightDecision!=='IN'||m.p02PlanMm>25||Math.abs(m.p02HeightMm)>10||d.p02!=='ACCEPT'||d.action!=='report-not-move-pile')errors.push('Раздельно оцените векторное плановое отклонение, высоту и P02.');break;
 case'F12':if(!near(d.preShiftMm,m.before.shiftMm,2)||!near(d.correctedShiftMm,m.after.shiftMm,2)||!Array.isArray(d.postMm)||d.postMm.length!==4||d.postMm.some((x,i)=>!near(x,m.differences[i],2))||!same(d.hold,m.hold)||m.hold.join(',')!=='C'||d.scope!=='visible-surface-only'||!s.photos.post||!s.postDecision)errors.push('Не подтверждены две реальные эпохи, независимый повтор и карточка отклонения C.');break;
 case'U05':if(!near(d.projectH,140,.001)||!Array.isArray(d.mm)||d.mm.length!==9||d.mm.some((x,i)=>!near(x,m.mm[i],2))||!same(d.hold,m.hold)||m.hold.join(',')!=='Q3'||!near(d.repeatMm,m.repeatMm,2)||d.scope!==m.scope||d.action!=='issue-observation-no-structural-decision'||!s.postDecision)errors.push('Ошибка точечной ведомости: верх плиты, девять точек, Q3, повтор и замечание.');break;
 }
 s.grade={passed:errors.length===0,errors,metrics:m};s.submission=clone(d);s.passed=s.grade.passed;if(s.passed)s.phase='accepted';return ok({grade:s.grade});}
function apply(s,e){if(!e||typeof e!=='object'||s.phase==='accepted')return no('Эпоха закрыта или неверное событие.');const c=MISSIONS[s.missionId];switch(e.type){
 case'revision':if(s.rows.length||e.revision!==c.revision)return no('Требуется действующая ревизия.');s.revision=e.revision;return ok();
 case'setup':if(!s.revision||!c.stations[e.station]||e.epoch!==s.epoch||e.setupRevision!==s.setupRevision+1)return no('Не разрешённая установка/эпоха.');if(s.missionId==='F10'&&((s.epoch==='marking'&&e.station!=='S')||(s.epoch==='paint-lost'&&e.station!=='S2')))return no('Нужна текущая либо независимая станция по этапу.');s.station=e.station;s.setupRevision++;s.oriented=false;s.partnerSettled=false;s.staffTarget=null;return ok();
 case'move':if(s.missionId!=='F10'||!s.station||!vec(e.position)||e.position[2]!==-8.2||e.partnerRevision!==s.partnerRevision+1||Math.abs(e.position[0]-40)>20||Math.abs(e.position[1]-40)>20)return no('Не допустимая координата вехи.');s.partner=e.position.slice();s.partnerRevision++;s.partnerSettled=false;return ok();
 case'settle':if(s.missionId!=='F10'||e.partnerRevision!==s.partnerRevision||!s.partner||e.verticalPole!==true)return no('Веха не остановлена/не вертикальна.');s.partnerSettled=true;return ok();
 case'position-staff':if(!s.station||!['F11','U05'].includes(s.missionId)||!s.station.startsWith('L')||e.setupRevision!==s.setupRevision||e.staffRevision!==s.staffRevision+1||(!dlDefinition(s,{target:e.target})&&!(s.missionId==='U05'&&e.target==='WASHER')))return no('Недопустимая пятка рейки или не текущая установка.');s.staffTarget=e.target;s.staffRevision++;return ok();
 case'measure':return addMeasurement(s,e);
 case'bind':return mark(s,e);
 case'lose':if(s.missionId!=='F10'||s.epoch!=='marking'||!allF10(s)||e.target!=='P02'||!near(PLAN(s.marks.P01.enu,s.marks.P02.enu),8,F10.spacingTol))return no('Сначала закрепите оба центра и независимые выноски.');s.loss={target:'P02',sourceObsId:s.marks.P02.obsId};s.epoch='paint-lost';s.station=null;s.oriented=false;s.partnerSettled=false;return ok();
 case'recover':{if(s.missionId!=='F10'||s.epoch!=='paint-lost'||!s.loss||!['witnesses','accepted-network'].includes(e.method)||e.target!=='P02')return no('Нужно восстановление именно потерянного знака.');const o=row(s,e.observationId),a=s.witnesses.P02A,b=s.witnesses.P02B;if(!activeObs(s,o)||o.target!=='PARTNER'||s.station!=='S2'||!s.oriented||o.partnerRevision!==s.partnerRevision||!s.partnerSettled||PLAN(o.measuredENU,s.marks.P02.enu)>F10.planTol)return no('Восстановление требует нового действительного промера.');if(e.method==='witnesses'&&(!same(e.witnessIds,[a.obsId,b.obsId])||!vec(e.calculatedENU)||PLAN(e.calculatedENU,o.measuredENU)>F10.planTol||PLAN(e.calculatedENU,[a.enu[0]+a.delta[0],a.enu[1]+a.delta[1]])>.005||PLAN(e.calculatedENU,[b.enu[0]+b.delta[0],b.enu[1]+b.delta[1]])>.005))return no('Восстановление по двум независимым выноскам не подтверждено.');s.recovery={enu:[o.measuredENU[0],o.measuredENU[1],s.partner[2]],obsId:o.id,method:e.method};s.epoch='recovered';return ok();}
 case'photo':if(s.missionId!=='F12'||!['pre-defect','post'].includes(s.epoch)||e.epoch!==s.epoch||e.source!=='native-canvas-capture:v1'||!(/^[a-f0-9]{64}$/.test(e.sha256||''))||!Number.isFinite(e.capturedAt)||e.capturedAt<=0||!epochRows(s,s.epoch).length)return no('Нет фотофиксации текущей физической эпохи.');s.photos[s.epoch]={sha256:e.sha256,capturedAt:e.capturedAt,epoch:s.epoch};return ok();
 case'pre-hold':{const g=groupResult(s,'pre-defect');if(s.missionId!=='F12'||s.epoch!=='pre-defect'||!g||g.shiftMm<=10||!s.photos['pre-defect']||e.decision!=='hold-card-not-move-anchors'||!near(e.deltaE_mm,g.deltaE*1000,2))return no('Нужен верный фактический HOLD до закрытия карты.');s.preDecision={...clone(e),metrics:g};return ok();}
 case'crew-corrected':if(s.missionId!=='F12'||s.epoch!=='pre-defect'||!s.preDecision||e.document!=='PODIUM-G-CORRECTION-R2'||e.actor!=='responsible-crew')return no('Только подтверждённое решение профильной бригады.');s.crew={document:e.document};s.epoch='pre-corrected';s.station=null;s.oriented=false;return ok();
 case'pour':{const g=groupResult(s,'pre-corrected');if(s.missionId!=='F12'||s.epoch!=='pre-corrected'||!g||g.shiftMm>10||e.document!=='PODIUM-G-RELEASE-R2'||e.actor!=='responsible-crew')return no('Нельзя закрывать карту без текущего независимого повторного промера.');s.crew.release=e.document;s.epoch='post';s.station=null;s.oriented=false;return ok();}
 case'post-hold':if(s.missionId==='F12'){const m=f12Derived(s);if(!m||m.hold.join(',')!=='C'||e.decision!=='record-surface-deviation'||!s.photos.post)return no('Не подтверждён повторный замер отклонения C и фото.');}else if(s.missionId==='U05'){const m=u05Derived(s);if(!m||m.hold.join(',')!=='Q3'||e.decision!=='issue-observation-no-structural-decision')return no('Нужен независимый повтор Q3 и закрытие репера.');}else return no('Не такая задача.');s.postDecision=clone(e);return ok();
 case'grade':return grade(s,e);
 default:return no('Неизвестное действие текущей миссии.');}}
export function createState(missionId){return initial(missionId);}
export function replay(missionId,events){if(!Array.isArray(events)||events.length>600)return null;const s=initial(missionId);if(!s)return null;try{for(const e of events){const r=apply(s,e);if(!r.ok)return null;s.events.push(clone(e))}return s;}catch{return null;}}
export function event(state,e){const s=replay(state?.missionId,state?.events);if(!s||!same(Object.fromEntries(Object.entries(s).filter(([k])=>k!=='events')),Object.fromEntries(Object.entries(state).filter(([k])=>k!=='events'))))return no('Повреждён журнал; состояние не изменено.');const r=apply(s,e);if(!r.ok)return r;s.events.push(clone(e));Object.assign(state,s);return r;}
export function save(state,storage,key){if(!same(replay(state.missionId,state.events),state))return false;storage.setItem(key,JSON.stringify(state));return true;}
export function restore(missionId,raw){try{let stored=typeof raw==='string'?JSON.parse(raw):raw;const s=replay(missionId,stored.events);return s&&same(s,stored)?s:null;}catch{return null;}}
function validate(id,raw){const s=restore(id,raw);return !!s&&s.schema===SCHEMA&&s.missionId===id&&s.passed&&s.phase==='accepted'&&s.grade?.passed&&!!derive(s);}
export const validateCompletedF10=raw=>validate('F10',raw),validateCompletedF11=raw=>validate('F11',raw),validateCompletedF12=raw=>validate('F12',raw),validateCompletedU05=raw=>validate('U05',raw);
