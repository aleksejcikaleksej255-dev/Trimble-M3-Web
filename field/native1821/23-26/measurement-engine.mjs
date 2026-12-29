// GeoLab 23–26: deterministic measurement reducers and independent synchronous replay validators.
// All observation coordinates come from actual pinned triangles and native controls; no auto aim.
import {SPECS,stationAxis,supportAt,physicalSample,dist,plan,bearing,norm,angleDiff,R,vec} from './physical-runtime.mjs';
import {decodeStripEvidence} from './south-pixels.mjs';
export const SCHEMA='geolab.career.23-26/v1';
export const SCENARIO_DATE='2026-12-28'; // Authored exercise date; canonical cards prescribe date but no fixed calendar date.
const ids=['E09','E05','E07','E08'],stageSig=id=>SPECS[id].layout.stage.preOrdinal;
const clone=x=>JSON.parse(JSON.stringify(x));
const stable=x=>x===null?'null':Array.isArray(x)?'['+x.map(stable).join(',')+']':typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const close=(a,b,t)=>Number.isFinite(a)&&Math.abs(a-b)<=t,nn=x=>typeof x==='number'?x:typeof x==='string'&&x.trim()?Number(x.trim().replace(',','.')):NaN;
const first=(s,n,st=s.stationId)=>s.observations.find(o=>o.target===n&&o.stationId===st),last=(s,n,st=s.stationId)=>[...s.observations].reverse().find(o=>o.target===n&&o.stationId===st);
const count=(s,n,st)=>s.observations.filter(o=>o.target===n&&o.stationId===st).length;
const reject=reason=>({ok:false,reason}),ok=(x={})=>({ok:true,...x});
export const token=s=>s.attemptId+':'+s.generation+':'+s.stationId;
export function createState(id,{projectId,attemptId,mode='training',instrument=SPECS[id]?.layout.instrument}={}){
 if(!ids.includes(id)||typeof projectId!=='string'||!projectId||typeof attemptId!=='string'||!attemptId||!['training','practice','pro'].includes(mode)||!SPECS[id].layout.compatible.includes(instrument))throw Error('Invalid career assignment');
 return {schema:SCHEMA,missionId:id,projectId,attemptId,mode,instrument,preOrdinal:stageSig(id),stationId:'S1',generation:1,
  phase:id==='E09'||id==='E05'?'orient':'backsight',observations:[],rejections:[],events:[],captureIds:[],orientation:{},
  partner:id==='E05'?{foot:SPECS.E05.layout.curve.initialPartner.slice(),visible:true,revision:0}:null,stake:null,lastPartnerObsId:null,
  rod:null,receipt:null,passed:false};
}
function allowedShots(s){
 const id=s.missionId;
 if(id==='E09')return !s.orientation.S1?['ORI']:['CROWN','CURRENT_EDGE'].filter(n=>!first(s,n,'S1'));
 if(id==='E05'){
  if(s.stationId==='S1'){
   if(!s.orientation.S1)return ['ORI1'];
   const rem=['C','A','B'].filter(n=>!first(s,n,'S1'));return rem.length?rem:s.stake?[]:['PARTNER'];
  }
  if(!s.orientation.S2)return ['ORI2'];
  return ['C','MID_STAKE'].filter(n=>!first(s,n,'S2'));
 }
 const p=SPECS[id].layout;
 if(id==='E07'){
  const st=s.stationId,all=st==='S1'?['BM',...p.drain.profileA,'S4','S6']:['BM',...p.drain.profileB,'N4','N6'];
  if(!first(s,'BM',st))return ['BM'];
  return all.slice(1).filter(n=>!first(s,n,st));
 }
 if(!first(s,'BM','S1'))return ['BM'];
 const rem=['A','B','C','D'].filter(n=>!first(s,n,'S1'));return rem.length?rem:count(s,'BM','S1')===1?['BM']:[];
}
const needNext=s=>allowedShots(s).length;
const epochMeta=s=>({stationId:s.stationId,token:token(s),generation:s.generation});
function sameSession(s,e){return e.token===token(s)&&e.stationId===s.stationId;}
const inputKeys=['type','token','stationId','toStation','targetId','fieldCode','u','v','obsId','nativeKey','edmMode','azDeg','elevDeg','focusM','blurPx','levelOk','tripodStable','captureId','captureAt','decodedReadingM','decodedDistanceM','decoder','pixelHash','scanStrip','report'];
function sanitize(e){
 if(!e||typeof e!=='object'||Array.isArray(e))throw Error('Bad event');
 const out={};for(const k of inputKeys)if(Object.hasOwn(e,k)){const val=e[k];if(typeof val==='number'&&!Number.isFinite(val))throw Error('Bad finite input');if(val===undefined||typeof val==='function')throw Error('Bad input');out[k]=clone(val);}
 return out;
}
const circleZero={S1:17.321,S2:336.334};
function rawObs(s,e,sample,n){
 const row={id:'O'+String(s.observations.length+1).padStart(3,'0'),stationId:s.stationId,target:n,token:e.token,captureId:e.captureId,captureAt:e.captureAt,generation:s.generation,edmMode:e.edmMode,nativeKey:e.nativeKey,azDeg:e.azDeg,elevDeg:e.elevDeg,focusM:e.focusM,blurPx:e.blurPx,
  source:{assetId:sample.hit.assetId,node:sample.hit.node,sourceNode:sample.hit.sourceNode,material:sample.hit.material,rawHitENU:sample.hit.hitENU,rawSD:sample.hit.distance},};
 if(e.edmMode==='LEVEL'){
  Object.assign(row,{decoder:e.decoder,pixelHash:e.pixelHash,scanStrip:e.scanStrip,readingM:e.decodedReadingM,distanceM:e.decodedDistanceM,physicalReadingM:sample.reading,physicalHD:sample.hd,rod:{...s.rod,foot:s.rod.foot.slice()}});
 }else{
  const c=sample.center,rawCircle=norm(sample.ha-circleZero[s.stationId]);const known=s.orientation[s.stationId],angle=known?norm(rawCircle+known.correctionDeg):sample.ha,st=stationAxis(s);
  const enu=[st[0]+sample.hd*Math.sin(angle*R),st[1]+sample.hd*Math.cos(angle*R),st[2]+sample.vd];
  Object.assign(row,{calibratedCenterENU:c.slice(),enu,rawCircleDeg:rawCircle,haDeg:angle,vaDeg:sample.va,distanceM:sample.sd,hdM:sample.hd,vdM:sample.vd,hAbs:SPECS[s.missionId].layout.datumH0+enu[2],correctionM:sample.correctionM??0});
 }
 return row;
}
function orientation(s,e,sample,id){
 const st=stationAxis(s),expected=SPECS[s.missionId].layout.points[id];
 if(sample.hit.node!==id||sample.hit.kind!=='reflector'||plan(sample.center,expected)>.003)return reject('WRONG_ORIENTATION_REFERENCE');
 const row=rawObs(s,e,sample,id),knownBearing=bearing(st,expected),c=norm(knownBearing-row.rawCircleDeg);
 s.orientation[s.stationId]={obsId:row.id,approved:id,stationENU:st,knownBearingDeg:knownBearing,rawCircleDeg:row.rawCircleDeg,correctionDeg:c};
 s.observations.push(row);s.phase=s.missionId==='E09'?'survey':'controls';return ok({observation:row});
}
function capture(s,e){
 if(typeof e.captureId!=='string'||e.captureId.length<6||e.captureId.length>160||!Number.isFinite(e.captureAt)||e.captureAt<=0||s.captureIds.includes(e.captureId))return reject('DUPLICATE_OR_INVALID_CAPTURE');
 // Stale inputs are recorded as rejected without creating any measurement.
 s.captureIds.push(e.captureId);
 if(!sameSession(s,e))return reject('STALE_STATION_OR_POSE');
 if(e.levelOk!==true||e.tripodStable!==true||!Number.isFinite(e.azDeg)||e.azDeg<0||e.azDeg>=360||!Number.isFinite(e.elevDeg)||Math.abs(e.elevDeg)>89.5||!Number.isFinite(e.focusM)||e.focusM<=0||!Number.isFinite(e.blurPx)||e.blurPx<0||e.blurPx>.65)return reject('NOT_LEVEL_OR_FOCUSED');
 const isDL=s.instrument==='SOUTH',mode=e.edmMode;
 if(isDL?(mode!=='LEVEL'||e.nativeKey!=='MEAS'||Math.abs(e.elevDeg)>.0005):(s.instrument==='M3'?e.nativeKey!=='MEAS'||!['PR','NP'].includes(mode):!((mode==='PR'&&e.nativeKey==='MSR1')||(mode==='NP'&&e.nativeKey==='MSR2'))))return reject('WRONG_NATIVE_MODE');
 const sample=physicalSample(s,{az:e.azDeg,elev:e.elevDeg,mode});
 if(!sample.ok)return reject(sample.reason);
 const range=sample.hit.distance;
 if(Math.abs(e.focusM-range)>Math.max(isDL?.45:.25,range*(isDL?.05:.04)))return reject('FOCUS_INCONSISTENT_WITH_ACTUAL_RAY');
 const l=SPECS[s.missionId].layout,allowed=allowedShots(s),id=s.missionId;
 if(isDL){
  if(!s.rod||s.rod.generation!==s.generation||!allowed.includes(s.rod.targetId)||sample.hit.assetId!=='ROD_'+s.rod.targetId)return reject('WRONG_OR_STALE_ROD');
  const decoded=decodeStripEvidence(e.scanStrip,e.pixelHash);
  if(e.decoder!=='SOUTH_NATIVE_PIXEL_BARCODE'||!decoded||decoded.dir!==1||!close(e.decodedReadingM,decoded.r,.0005)||!close(e.decodedDistanceM,decoded.d,.025)||!close(e.decodedReadingM,sample.reading,.0015)||!close(e.decodedDistanceM,sample.hd,Math.max(.15,sample.hd*.02)))return reject('PIXEL_DECODE_OR_PHYSICAL_FACE_MISMATCH');
  const row=rawObs(s,e,sample,s.rod.targetId);s.observations.push(row);s.rod=null;s.generation++;
  s.phase=needNext(s)?'leveling':id==='E07'&&s.stationId==='S1'?'second-station':'report-ready';
  return ok({observation:row});
 }
 if(!s.orientation[s.stationId]){
  if(mode!=='PR')return reject('ORIENT_FIRST');
  return orientation(s,e,sample,id==='E09'?'ORI':s.stationId==='S1'?'ORI1':'ORI2');
 }
 let n=sample.hit.node;
 if(id==='E09'){
  if(mode!=='NP')return reject('CROWN_AND_GRADE_REQUIRE_NP');
  if(n==='E09_PIPE_OUTER'){
   const p=l.points.CROWN,q=sample.center;
   if(Math.abs(q[0]-p[0])>.035||Math.abs(q[1]-p[1])>.025||Math.abs(q[2]-p[2])>.0025)return reject('NOT_OUTER_CROWN_AT_FIXED_SECTION');
   n='CROWN';
  }else if(n==='terrain.ground'&&plan(sample.center,l.points.CURRENT_EDGE)<.04&&Math.abs(sample.center[2]-l.points.CURRENT_EDGE[2])<.003)n='CURRENT_EDGE';
  else return reject('NOT_CURRENT_SURFACE_OR_EXPOSED_CROWN');
  if(!allowed.includes(n))return reject('ALREADY_MEASURED');
  const row=rawObs(s,e,sample,n);s.observations.push(row);s.phase=needNext(s)?'survey':'report-ready';return ok({observation:row});
 }
 if(mode!=='PR'||!allowed.includes(n))return reject('WRONG_GLASS_OR_SEQUENCE');
 if(n==='PARTNER'&&(!s.partner.visible||sample.hit.assetId!=='PARTNER'))return reject('STALE_PARTNER');
 const row=rawObs(s,e,sample,n);
 if(n==='PARTNER'){row.partnerRevision=s.partner.revision;row.partnerFoot=s.partner.foot.slice();s.lastPartnerObsId=row.id;}
 if(n==='MID_STAKE'){row.sourcePlacementObsId=s.stake.sourceObsId;row.stakeFoot=s.stake.foot.slice();}
 s.observations.push(row);
 s.phase=s.stationId==='S2'?(needNext(s)?'independent-check':'report-ready'):allowedShots(s).length===1&&allowedShots(s)[0]==='PARTNER'?'stakeout':'controls';
 return ok({observation:row});
}
function selectStation(s,e){
 if(!sameSession(s,e))return reject('STALE_STATION');
 if(e.toStation===s.stationId)return reject('SAME_STATION');
 if(e.toStation!=='S2'||!SPECS[s.missionId].layout.stations.S2||s.stationId!=='S1')return reject('STATION_NOT_AVAILABLE');
 if(s.missionId==='E05'&&(!s.stake||s.partner.visible)||s.missionId==='E07'&&needNext(s))return reject('INDEPENDENT_SETUP_LOCKED');
 s.stationId='S2';s.generation++;s.rod=null;s.lastPartnerObsId=null;s.phase=s.instrument==='SOUTH'?'backsight':'orient';return ok(epochMeta(s));
}
function moveRod(s,e){
 if(s.instrument!=='SOUTH'||!sameSession(s,e))return reject('STALE_OR_INCOMPATIBLE_STAFF');
 if(!allowedShots(s).includes(e.targetId))return reject('WRONG_ROD_POINT_OR_ORDER');
 const code=e.targetId==='BM'?'BENCHMARK':'SURFACE';
 if(e.fieldCode!==code)return reject(e.fieldCode==='WATER'?'DO_NOT_MEASURE_WATER':'SURFACE_CODE_REQUIRED');
 const p=SPECS[s.missionId].layout.points[e.targetId],h=supportAt(s,p);
 if(!h||Math.abs(h.hitENU[2]-p[2])>.003||(!h.node.includes('PAVEMENT')&&!h.node.includes('TIN_')&&!h.node.includes('BENCHMARK')))return reject('STAFF_FOOT_NOT_ON_ACTUAL_SURFACE');
 s.generation++;s.rod={targetId:e.targetId,fieldCode:code,foot:h.hitENU.slice(),support:{assetId:h.assetId,node:h.node},generation:s.generation};return ok(epochMeta(s));
}
function curveMetric(p){
 const c=SPECS.E05.layout.curve.origin,u=p[0]-c[0],v=c[1]-p[1],a=Math.atan2(v,u),r=Math.hypot(u,v);
 return {u,v,r,angleDeg:a/R,chainM:10*a};
}
function movePartner(s,e){
 if(s.missionId!=='E05'||s.stationId!=='S1'||!sameSession(s,e)||s.stake||!allowedShots(s).includes('PARTNER'))return reject('PARTNER_UNAVAILABLE');
 const u=nn(e.u),v=nn(e.v),l=SPECS.E05.layout.curve,[e0,n0]=l.origin,p=[e0+u,n0-v,0],b=l.travelBounds;
 if(!Number.isFinite(u)||!Number.isFinite(v)||p[0]<b[0]||p[0]>b[2]||p[1]<b[1]||p[1]>b[3])return reject('OUTSIDE_SAFE_TRAVEL');
 const h=supportAt(s,p);if(!h||h.hitENU[2]>.25||h.hitENU[2]<-.04||!['terrain.ground','OCCL_E05_BROKEN_CURB_0','OCCL_E05_BROKEN_CURB_1'].includes(h.node))return reject('UNSAFE_PARTNER_SUPPORT');
 s.partner={visible:true,foot:h.hitENU.slice(),revision:s.partner.revision+1};s.generation++;s.lastPartnerObsId=null;return ok(epochMeta(s));
}
function place(s,e){
 if(s.missionId!=='E05'||s.stationId!=='S1'||!sameSession(s,e)||s.stake||e.obsId!==s.lastPartnerObsId)return reject('STALE_OR_MISSING_PARTNER_SHOT');
 const o=last(s,'PARTNER','S1');if(!o||o.id!==e.obsId||o.partnerRevision!==s.partner.revision||o.generation!==s.generation)return reject('STALE_OR_REUSED_PARTNER_SHOT');
 const p=[o.enu[0],o.enu[1],o.enu[2]-1.5],c=curveMetric(p);
 if(Math.abs(c.r-10)>.010)return reject('RADIUS_OUTSIDE_10MM');
 if(c.angleDeg<=0||c.angleDeg>=90||Math.abs(c.chainM-10*Math.PI/4)>.015)return reject('CHAINAGE_OUTSIDE_15MM');
 const h=supportAt(s,p);if(!h||h.node!=='terrain.ground'||Math.abs(h.hitENU[2]-p[2])>.004)return reject('STAKE_FOOT_NOT_ON_GROUND');
 s.stake={foot:[p[0],p[1],h.hitENU[2]],sourceObsId:o.id,sourcePartnerRevision:s.partner.revision,measurement:c};s.phase='clear-partner';return ok({stake:s.stake});
}
function clearPartner(s,e){
 if(s.missionId!=='E05'||!sameSession(s,e)||!s.stake||!s.partner.visible)return reject('NO_FIXED_MARK');
 s.partner.visible=false;s.partner.revision++;s.generation++;s.phase='second-station';return ok(epochMeta(s));
}
const trace=(id)=>({
 E09:{kind:'utility-section-reviewed',section:'UT-23 / E11.500',measuredProperty:'CROWN',axisDerived:true,closedContinuation:'HOLD_UNMEASURED',noExcavationOrBackfillAuthorization:true,nextShiftEffect:'responsible-crew-cover-not-auto'},
 E05:{kind:'surveyed-arc-stake-handoff',handoff:'foreman',replacement:'continuous-design-curb-only-after-crew',noAutoRoadDesign:true},
 E07:{kind:'drainage-rework-notice',twoProfiles:true,sideOutletsChecked:true,scope:'local likely accumulation, not hydraulic design',reprofileByCrew:true},
 E08:{kind:'geometric-fill-estimate',diagonal:'AC',units:'m3',supplyApprovalExternal:true,noTruckOrMassOrder:true},
})[id];
function resultE09(s,r){
 const l=SPECS.E09.layout,c=first(s,'CROWN','S1'),now=first(s,'CURRENT_EDGE','S1');if(!c||!now)return reject('TWO_ACTUAL_SURFACES_REQUIRED');
 const h=c.hAbs,axis=h-l.pipe.OD/2,currentH=now.hAbs,projectH=l.pipe.projectH;
 if(r.property!=='CROWN'||r.units!=='m'||r.section!==l.surveySection||r.date!==SCENARIO_DATE||r.currentSurface!=='CURRENT_EDGE'||r.futureSurface!=='PROJECT_FINAL'||r.closedContinuation!=='HOLD_CLOSED'||r.axisIsDerived!==true||!close(nn(r.OD),l.pipe.OD,.0005))return reject('WRONG_SOURCE_PROPERTY_OR_EPOCH');
 const vals=[['crownH',h,.003],['axisH',axis,.003],['currentH',currentH,.003],['futureH',projectH,.001],['coverNow',currentH-h,.003],['coverFuture',projectH-h,.003],['pointE',c.enu[0],.02],['pointN',c.enu[1],.02]];
 if(vals.some(([k,v,t])=>!close(nn(r[k]),v,t)))return reject('WRONG_DERIVED_HEIGHT_OR_COVER');
 return ok({crownH:h,axisH:axis,currentH,projectH,coverNow:currentH-h,coverFuture:projectH-h,measuredPlan:c.enu.slice(0,2),observed:[c.id,now.id],OD:l.pipe.OD});
}
function resultE05(s,r){
 if(!s.stake||s.partner.visible)return reject('NO_FIXED_AND_CLEARED_STAKE');
 const a=first(s,'A','S1'),b=first(s,'B','S1'),c1=first(s,'C','S1'),c2=first(s,'C','S2'),m=first(s,'MID_STAKE','S2');
 if(!a||!b||!c1||!c2||!m||m.sourcePlacementObsId!==s.stake.sourceObsId)return reject('INDEPENDENT_SERIES_REQUIRED');
 const r2=plan(m.enu,c2.enu),arc=curveMetric(m.enu),repeat=plan(m.enu,s.stake.foot),control=plan(c1.enu,c2.enu),chord=plan(a.enu,b.enu);
 if(Math.abs(r2-10)>.010||Math.abs(arc.chainM-10*Math.PI/4)>.015||repeat>.005||control>.005)return reject('INDEPENDENT_CONTROL_OUTSIDE_TOLERANCE');
 if(r.direction!=='FIRST_TO_SECOND_LOCAL_QUADRANT'||r.verdict!=='ACCEPT'||!close(nn(r.radius),r2,.004)||!close(nn(r.chainage),arc.chainM,.004)||!close(nn(r.fullArc),5*Math.PI,.004)||!close(nn(r.chord),chord,.004)||!close(nn(r.u),arc.u,.004)||!close(nn(r.v),arc.v,.004))return reject('WRONG_ARC_RESULT');
 return ok({radius:r2,chainage:arc.chainM,fullArc:5*Math.PI,chord,localMid:[arc.u,arc.v],independentRepeatMm:repeat*1000,centerRepeatMm:control*1000,sourceObsId:s.stake.sourceObsId,independentObsIds:[c2.id,m.id]});
}
function levels(s,station){
 const bm=first(s,'BM',station);if(!bm)return null;const p=SPECS[s.missionId].layout,datum=(p.drain||p.volume).benchmarkH,hi=datum+bm.readingM;
 const rows=s.observations.filter(o=>o.stationId===station&&o.target!=='BM');return {HI:hi,benchmarkId:bm.id,heights:Object.fromEntries(rows.map(o=>[o.target,hi-o.readingM])),ids:rows.map(o=>o.id)};
}
function diffs(values){return values.slice(1).map((v,i)=>1000*(v-values[i]));}
function allNums(a,b,t){return Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>close(nn(x),b[i],t));}
function resultE07(s,r){
 const l=SPECS.E07.layout.drain,a=levels(s,'S1'),b=levels(s,'S2');if(!a||!b)return reject('TWO_SETUP_PROFILES_REQUIRED');
 const h1=l.profileA.map(n=>a.heights[n]),h2=l.profileB.map(n=>b.heights[n]),side=l.lateral.map(n=>a.heights[n]??b.heights[n]);
 if([...h1,...h2,...side].some(x=>!Number.isFinite(x)))return reject('MISSING_LATERAL_OR_PROFILE_OBS');
 const d1=diffs(h1),d2=diffs(h2),i1=d1[2]/20,i2=d2[2]/20,minimum=Math.min(h1[2],h2[2]);
 if(d1[2]<=0||d2[2]<=0||side.some(h=>h<=minimum))return reject('NO_PROVEN_TRAP');
 if(!allNums(r.primaryDeltaMm,d1,2)||!allNums(r.secondaryDeltaMm,d2,2)||!close(nn(r.lastSlopePct),i1,.1)||!allNums(r.lateralH,side,.0025)||r.direction!=='RISES_TO_GRATE'||r.accumulation!=='PK4_BEFORE_GRATE'||r.sideRoute!=='NO_LOWER_OUTLET_ON_MAP'||r.verdict!=='REPROFILE')return reject('WRONG_SIGN_OR_DRAINAGE_CONCLUSION');
 return ok({profiles:[h1,h2],primaryDeltaMm:d1,secondaryDeltaMm:d2,lastSlopesPct:[i1,i2],lateralH:side,accumulation:'PK4_BEFORE_GRATE',measuredIds:[...a.ids,...b.ids],benchmarkIds:[a.benchmarkId,b.benchmarkId]});
}
function area(p,q,r){return Math.abs((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))/2;}
function resultE08(s,r){
 const l=SPECS.E08.layout,a=levels(s,'S1'),bms=s.observations.filter(o=>o.stationId==='S1'&&o.target==='BM');
 if(!a||bms.length!==2||bms[0].id===bms[1].id||Math.abs(bms[0].readingM-bms[1].readingM)>.003)return reject('BENCHMARK_REPEAT_REQUIRED');
 const names=['A','B','C','D'],h=names.map(n=>a.heights[n]);if(h.some(x=>!Number.isFinite(x)))return reject('FOUR_ACTUAL_CORNER_READINGS_REQUIRED');
 const t=h.map(x=>l.volume.designH-x);if(t.some(x=>x<=0))return reject('SIGN_CHANGE_REQUIRES_SPLIT');
 const tv=l.volume.triangles.map(tr=>area(...tr.map(n=>l.points[n]))*tr.reduce((sum,n)=>sum+t[names.indexOf(n)],0)/3),v=tv.reduce((x,y)=>x+y,0);
 if(r.diagonal!=='AC'||r.units!=='m3'||r.sign!=='PROJECT_MINUS_FACT'||r.noMassOrTruck!==true||!allNums(r.thicknesses,t,.003)||!allNums(r.triangleVolumes,tv,.02)||!close(nn(r.total),v,.02))return reject('WRONG_TRIANGULATION_OR_VOLUME');
 return ok({observedH:h,designH:l.volume.designH,thicknesses:t,areas:l.volume.triangles.map(tr=>area(...tr.map(n=>l.points[n]))),triangleVolumes:tv,totalM3:v,benchmarkRepeatMm:(bms[1].readingM-bms[0].readingM)*1000,diagonal:'AC',measuredIds:a.ids});
}
function submit(s,e){
 if(!sameSession(s,e)||s.phase!=='report-ready'||!e.report||typeof e.report!=='object')return reject('REPORT_NOT_READY');
 const f={E09:resultE09,E05:resultE05,E07:resultE07,E08:resultE08}[s.missionId],out=f(s,e.report);if(!out.ok)return out;
 s.passed=true;s.phase='accepted';s.receipt={schema:SCHEMA,missionId:s.missionId,projectId:s.projectId,attemptId:s.attemptId,instrument:s.instrument,mode:s.mode,preOrdinal:s.preOrdinal,submission:clone(e.report),calculation:out,observations:s.observations.map(o=>o.id),trace:trace(s.missionId),source:'physically derived pinned scene and actual native instrument events'};return out;
}
function transition(s,e){
 if(s.passed)return reject('ACCEPTED_IMMUTABLE');
 if(e.type==='measure')return capture(s,e);
 if(e.type==='station')return selectStation(s,e);
 if(e.type==='rodMove')return moveRod(s,e);
 if(e.type==='partnerMove')return movePartner(s,e);
 if(e.type==='placeStake')return place(s,e);
 if(e.type==='clearPartner')return clearPartner(s,e);
 if(e.type==='submit')return submit(s,e);
 return reject('UNKNOWN_ACTION');
}
export function applyEvent(previous,input){
 if(previous.passed)return {state:previous,result:reject('ACCEPTED_IMMUTABLE')};
 const s=clone(previous);let e;
 try{e=sanitize(input);}catch{return {state:previous,result:reject('BAD_EVENT')};}
 const result=transition(s,e),i=s.events.length+1;
 s.events.push({sequence:i,input:e,result:clone(result)});
 if(!result.ok)s.rejections.push({sequence:i,type:e.type,reason:result.reason,captureId:e.captureId??null});
 return {state:s,result};
}
export function validateResumed(raw,id=raw?.missionId){
 try{
  if(!raw||raw.schema!==SCHEMA||raw.missionId!==id||!Array.isArray(raw.events))return false;
  let s=createState(id,{projectId:raw.projectId,attemptId:raw.attemptId,mode:raw.mode,instrument:raw.instrument});
  for(const rec of raw.events){if(rec.sequence!==s.events.length+1||s.passed)return false;const {state,result}=applyEvent(s,rec.input);if(state===s||stable(result)!==stable(rec.result))return false;s=state;}
  return stable(s)===stable(raw);
 }catch{return false;}
}
const completed=(id,raw)=>Boolean(raw?.passed===true&&raw.phase==='accepted'&&raw.receipt?.missionId===id&&validateResumed(raw,id));
export const validateCompletedE09=raw=>completed('E09',raw);
export const validateCompletedE05=raw=>completed('E05',raw);
export const validateCompletedE07=raw=>completed('E07',raw);
export const validateCompletedE08=raw=>completed('E08',raw);
export function resumeState(id,raw,meta){if(!validateResumed(raw,id)||raw.projectId!==meta.projectId||raw.attemptId!==meta.attemptId||raw.instrument!==meta.instrument||raw.mode!==meta.mode)throw Error('Unverified career journal');return clone(raw);}
export function getStatus(s){return {phase:s.phase,stationId:s.stationId,token:token(s),allowedStations:s.stationId==='S1'&&(s.missionId==='E05'&&s.stake&&!s.partner.visible||s.missionId==='E07'&&!needNext(s))?['S1','S2']:[s.stationId],remaining:s.mode==='training'?allowedShots(s):null,count:s.observations.length,passed:s.passed};}
export function exportJournal(s){return JSON.stringify({format:'GeoLab educational complete journal JSON (not manufacturer USB format)',state:s},null,2);}
