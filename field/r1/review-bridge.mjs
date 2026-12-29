// Isolated F03 author review only. Never call this resolver from GeoCareer production.
// All actual F01/F02 support/datum approvals are still missing.
export const REVIEW_MARKER='F03-R1-DEVELOPER-REVIEW-NOT-GRADED';
export const R1_DIGEST='5459eef2a71374dcf40570bf75be643efda7f1de768717e3301602cef4f8ebc8';
const rad=Math.PI/180;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(x);
const copy=structuredClone;
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const finite3=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const forbidden=['qaOnly','controlTriangle','groundVertices','breaklines','independentWitnessPhysicalId','referenceUVH'];
// Explicit developer fixture shape. It is not approval and cannot be substituted into normal project core.
export function validateReviewGeometry(g){
  check(g?.schema==='geolab.f03.r1.developer-preview/v1'&&g.reviewOnly===true&&
    g.approvedForPlacement===false&&g.runtimeLocked===true&&g.sourceDraftDigestSHA256===R1_DIGEST&&
    g.geometryRevision==='f03-pre-east-sector-r1-draft'&&g.datumRevision==='review-unapproved-new-datum-r0'&&
    g.sourceSupportRevision==='review-unapproved-F01-F02','Неверная геометрия чернового просмотра.');
  check(g.anchor?.n===1000&&g.anchor?.e===2000&&g.anchor?.h===100&&g.stations?.length===2&&g.triangles?.length===136,
    'Неверная метрическая система R1.');
  const serialized=JSON.stringify(g);
  check(!forbidden.some(s=>serialized.includes('"'+s+'"')),'Авторская контрольная информация не допускается.');
  for(const t of g.triangles){
    check(['terrain','prism','obstacle'].includes(t.kind)&&['pre','orientation','blocked'].includes(t.returnDomain)&&
      /^hit-\d{3}$/.test(t.physicalId)&&t.vertices?.length===3&&t.vertices.every(finite3),'Некорректная фасета.');
    check(t.returnDomain!=='pre'||t.kind==='terrain','Неверный тип PRE.');
    check(t.returnDomain!=='orientation'||t.kind==='prism','Неверный тип ориентира.');
  }
  for(const s of g.stations)check(id(s.id)&&[s.n,s.e,s.h,s.backN,s.backE,s.backH,s.reviewFixedPrismHtM,s.reviewCircleOffsetDeg].every(Number.isFinite)&&
    /^hit-\d{3}$/.test(s.backId)&&g.triangles.some(t=>t.physicalId===s.backId&&t.kind==='prism'),'Некорректная установка.');
  check(new Set(g.stations.map(s=>s.id)).size===2,'Повтор установки.');
  return copy(g);
}
// Metric reconstruction from raw normalized azimuth/zenith and actual HI. Technical numeric
// epsilon accommodates the approx 8.3 micrometre difference between historical real rig axis
// and nominal ideal-centred origin; NOT a change to any geodetic acceptance tolerance.
const NUMERIC_RAY_TOLERANCE_M=.00005;
// Measured in the exact-axis historical local host at ideal centred/levelled pose.
// Only used to reconstruct verifier ray origin, never added to M3 readings or student NEH.
export const REVIEW_HOST_AXIS_Y_OFFSET_M=-.0000083183958203;
export function firstReviewHit(triangles,origin,direction){
  let hit=null;
  for(const t of triangles){
    const [a,b,c]=t.vertices,ab=sub(b,a),ac=sub(c,a),p=cross(direction,ac),det=dot(ab,p);
    if(Math.abs(det)<1e-12)continue;
    const v=sub(origin,a),u=dot(v,p)/det;
    if(u<0||u>1)continue;
    const q=cross(v,ab),w=dot(direction,q)/det;
    if(w<0||u+w>1)continue;
    const distance=dot(ac,q)/det;
    if(distance>0&&(!hit||distance<hit.distance))hit={triangle:t,distance};
  }
  return hit;
}
function verifyReturn(g,st,r,axisYOffset){
  if(!['orientation','surface','check'].includes(r?.purpose)||
    ![r.hzDeg,r.zenithDeg,r.slopeDistanceM,r.instrumentHeightM,r.targetHeightM].every(Number.isFinite)||
    r.instrumentHeightM<=0||r.hzDeg<0||r.hzDeg>=360||r.zenithDeg<=0||r.zenithDeg>=180||r.slopeDistanceM<=0)return false;
  const az=(r.hzDeg-st.reviewCircleOffsetDeg)*rad,z=r.zenithDeg*rad;
  const origin=[st.e-g.anchor.e,st.h-g.anchor.h+r.instrumentHeightM+axisYOffset,-(st.n-g.anchor.n)];
  const dir=[Math.sin(z)*Math.sin(az),Math.cos(z),-Math.sin(z)*Math.cos(az)];
  const h=firstReviewHit(g.triangles,origin,dir);
  if(!h||h.triangle.physicalId!==r.targetPhysicalId||
    Math.abs(h.distance-r.slopeDistanceM)>NUMERIC_RAY_TOLERANCE_M)return false;
  if(r.purpose==='orientation')return r.edmMode==='PR'&&r.targetPhysicalId===st.backId&&
    h.triangle.returnDomain==='orientation'&&h.triangle.kind==='prism'&&
    Math.abs(r.targetHeightM-st.reviewFixedPrismHtM)<1e-9;
  // No fake movable prism: only measured DR on an actual R1 terrain first hit is implemented.
  return r.edmMode==='DR'&&r.targetHeightM===0&&h.triangle.kind==='terrain'&&h.triangle.returnDomain==='pre';
}
function reviewProject(p){
  return p?.kind===REVIEW_MARKER&&p.runtimeLocked===true&&p.approvedSupport===false&&
    typeof p.projectId==='string'&&/^review-[A-Za-z0-9_-]+$/.test(p.projectId)&&
    p.schemaVersion===1&&p.mode==='pro'&&p.checkCompleted===false&&!p.attempt&&!p.f02&&
    (!p.f03||p.f03.epochStatus==='draft');
}
// The real application must preserve its current createF03(..., () => null) production gate.
export function createLockedReviewResolver(input,{axisYOffsetM=0}={}){
  check(axisYOffsetM===0||axisYOffsetM===REVIEW_HOST_AXIS_Y_OFFSET_M,'Не проверена ось review host.');
  const g=validateReviewGeometry(input);
  return project=>reviewProject(project)?{
    geometryRevision:g.geometryRevision,datumRevision:g.datumRevision,
    sourceSupportRevision:g.sourceSupportRevision,stations:copy(g.stations),
    verifyReturn:(station,row)=>verifyReturn(g,station,row,axisYOffsetM)
  }:null;
}
export function createReviewProjectStore(storage,{uuid=()=>crypto.randomUUID()}={}){
  const prefix='geo.career.f03.review.r1.';
  function key(id){check(typeof id==='string'&&/^review-[A-Za-z0-9_-]+$/.test(id),'Изолированный projectId обязателен.');return prefix+id;}
  function snapshot(id){
    const raw=storage.getItem(key(id));check(raw,'Черновой проект просмотра не найден.');
    const p=JSON.parse(raw);check(reviewProject(p)&&p.projectId===id,'Неизвестный формат просмотра.');return p;
  }
  function save(p,verify=true){
    check(reviewProject(p),'Нельзя записать учебную приёмку в review.');
    const k=key(p.projectId),raw=JSON.stringify(p);
    storage.setItem(k,raw);
    if(verify)check(storage.getItem(k)===raw,'Не подтверждено сохранение review.');
    return copy(p);
  }
  function create(){
    const projectId='review-'+uuid();
    check(!storage.getItem(key(projectId)),'Дублированный review projectId.');
    return save({kind:REVIEW_MARKER,runtimeLocked:true,approvedSupport:false,schemaVersion:1,
      projectId,name:'F03 R1 · разработческий просмотр',mode:'pro',checkCompleted:false});
  }
  return {create,snapshot,save,storagePrefix:prefix};
}
export function reviewDeviceInit(geometry,project){
  const g=validateReviewGeometry(geometry),d=project?.f03;
  check(reviewProject(project)&&d&&d.geometryRevision===g.geometryRevision,'Нет текущей review-установки.');
  const s=g.stations.find(t=>t.id===d.stationId);check(s,'Неизвестная установка.');
  // Minimal instrument-side data, no author oracle. Actual circle offset only supports raw fixture.
  return {draft:{stationId:d.stationId,attemptId:d.attemptId,geometryRevision:d.geometryRevision,
    orientationObservationId:d.orientationObservationId,rawObservationJournal:{length:d.journalLength}},station:{id:s.id,n:s.n-g.anchor.n,e:s.e-g.anchor.e,h:s.h-g.anchor.h,
    fixedPrismHtM:s.reviewFixedPrismHtM},circleOffsetDeg:s.reviewCircleOffsetDeg,
    triangles:g.triangles.map(({vertices,kind,physicalId})=>({vertices,kind,physicalId}))};
}
export function buildReviewInstrumentState(st,controls){
  check(st&&[st.n,st.e,st.h,controls?.az,controls?.el,controls?.hi,controls?.ht,controls?.focus].every(Number.isFinite)&&
    controls.hi>0&&controls.hi<4&&controls.ht>=0&&controls.ht<4&&controls.focus>0&&
    controls.el>-89&&controls.el<89&&Math.abs(controls.az)<=360&&typeof controls.flip==='boolean',
    'Проверьте параметры review-прибора.');
  // Explicit ideal centred, levelled review pose. Not a replacement for native M3 setup UI.
  return {az:controls.az,el:controls.el,flip:controls.flip,dx:0,dy:0,tx:0,ty:0,
    n:st.n,e:st.e,h:st.h+controls.hi,focus:controls.focus,ih:controls.hi,ht:controls.ht,loose:false};
}
export function makeReviewRaw({bindPreM3,init,controls,fields}){
  check(typeof bindPreM3==='function'&&init&&id(fields?.pointId)&&typeof fields.code==='string'&&fields.code.length<=64&&
    ['orientation','surface','check'].includes(fields.purpose)&&['PR','DR'].includes(fields.edmMode),'Некорректная команда MEAS просмотра.');
  check(fields.purpose==='orientation'?fields.edmMode==='PR':fields.edmMode==='DR','Подвижная PR-веха в R1 review ещё не подключена.');
  return bindPreM3(init.triangles,init.circleOffsetDeg)(buildReviewInstrumentState(init.station,controls),init.draft,fields);
}
// Parent-side message gate. Current core is the only journal writer. ACK follows durable save.
export function createReviewReceiver({origin,source,token,projectId,core,store,send}){
  check(typeof origin==='string'&&origin!=='null'&&origin.startsWith('http')&&source&&id(token)&&
    typeof send==='function'&&core&&store,'Нужен изолированный same-origin review bridge.');
  const seen=new Map();
  return event=>{
    const m=event?.data;
    if(event?.origin!==origin||event?.source!==source||m?.type!=='career:f03-review-meas'||
      m.token!==token||m.projectId!==projectId||!id(m.requestId))return false;
    const ack=(ok,code,extra={})=>({type:'career:f03-review-ack',token,projectId,requestId:m.requestId,
      reviewOnly:true,ok,code,...extra});
    let signature;try{signature=JSON.stringify(m.raw??null);}catch{send(ack(false,'MEAS_NOT_CONFIRMED'));return true;}
    if(seen.has(m.requestId)){
      const previous=seen.get(m.requestId);
      send(previous.signature===signature?previous.ack:ack(false,'REQUEST_ID_CONFLICT'));return true;
    }
    let response;
    try{
      const p=store.snapshot(projectId),d=p.f03;
      check(d&&m.raw?.attemptId===d.attemptId&&m.raw?.stationId===d.stationId&&
         m.raw?.geometryRevision===d.geometryRevision&&m.raw?.sequence===d.journalLength+1,'Старая попытка/станция.');
      const result=core.observeF03(projectId,m.raw);
      const saved=store.snapshot(projectId).f03;
      check(saved.rawObservationJournal.at(-1)?.observationId===result.observationId&&saved.journalLength===result.sequence,
        'Запись не подтверждена.');
      response=ack(true,'SAVED_DRAFT',{observationId:result.observationId,sequence:result.sequence});
    }catch{response=ack(false,'MEAS_NOT_CONFIRMED');}
    // Bounded transient cache: after reload duplicate raw observation still rejected by core.
    seen.set(m.requestId,{signature,ack:response});if(seen.size>256)seen.delete(seen.keys().next().value);
    send(response);return true;
  };
}
