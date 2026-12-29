/**
 * Isolated developer-review display. No storage, no author surface vertices,
 * no scoring, no check estimator. Input only reduced surface rows from the
 * pinned current journal and explicit plan-only [N,E] boundary policy.
 */
import {buildF03JournalTin,buildObservedTin,auditTinRegions} from './observed-tin.mjs'
const $=id=>document.getElementById(id)
const idKey=face=>JSON.stringify([...face].sort())
const f1=v=>Number(v.toFixed(1)).toLocaleString('ru-RU')
const show=(id,v)=>{const e=$(id);if(e)e.textContent=String(v)}
function planArea(r){if(r.length<3)return 0;const [a,b]=r[0];return Math.abs(r.slice(1,-1).reduce((s,p,i)=>s+(p[0]-a)*(r[i+2][1]-b)-(p[1]-b)*(r[i+2][0]-a),0))/2}
function policyArea(p){return p.coverageRingsUV.reduce((s,r)=>s+planArea(r),0)-p.noDataMasksUV.reduce((s,r)=>s+planArea(r),0)}
const xy=p=>Array.isArray(p)?p:[p.n,p.e]
function transform(canvas,values,pad=34){
 const q=values.map(xy)
 const n0=Math.min(...q.map(v=>v[0])),n1=Math.max(...q.map(v=>v[0]))
 const e0=Math.min(...q.map(v=>v[1])),e1=Math.max(...q.map(v=>v[1]))
 const spanN=Math.max(.5,n1-n0),spanE=Math.max(.5,e1-e0)
 const scale=Math.min((canvas.height-2*pad)/spanN,(canvas.width-2*pad)/spanE)
 return {scale,project:p=>{const [n,e]=xy(p);return [canvas.width/2+(e-(e0+e1)/2)*scale,canvas.height/2-(n-(n0+n1)/2)*scale]}}
}
function path(ctx,vs){ctx.beginPath();vs.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath()}
function grid(ctx,canvas){ctx.fillStyle='#0a1a24';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#1b3440';ctx.lineWidth=1
 for(let x=14;x<canvas.width;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke()}
 for(let y=14;y<canvas.height;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(canvas.width,y);ctx.stroke()}}
function blank(ctx,canvas,text){grid(ctx,canvas);ctx.fillStyle='#a1bcbf';ctx.font='16px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,canvas.width/2,canvas.height/2);ctx.textAlign='left'}
function compass(ctx,canvas){ctx.fillStyle='#9bbabd';ctx.font='13px system-ui';ctx.fillText('N',canvas.width-25,23);ctx.beginPath();ctx.moveTo(canvas.width-19,28);ctx.lineTo(canvas.width-19,56);ctx.strokeStyle='#9bbabd';ctx.lineWidth=1.5;ctx.stroke()}
function drawFaces(ctx,tin,safe,to,labels=true) {
 const byId=new Map(tin.surface.map(r=>[r.pointId,r])),hs=tin.surface.map(r=>r.h),lo=Math.min(...hs),hi=Math.max(...hs)
 for(const face of safe){
   const ps=face.map(id=>byId.get(id)),avg=ps.reduce((s,p)=>s+p.h,0)/3, t=hi===lo?.5:(avg-lo)/(hi-lo)
   path(ctx,ps.map(to));ctx.fillStyle='hsl('+Math.round(192-32*t)+' 60% '+Math.round(30+31*t)+'% / 0.88)';ctx.fill();ctx.strokeStyle='#90e9d8';ctx.lineWidth=1.6;ctx.stroke()
 }
 for(const p of tin.surface){
  const [x,y]=to(p);ctx.beginPath();ctx.arc(x,y,labels?5:3.4,0,Math.PI*2);ctx.fillStyle='#ffcb78';ctx.fill();ctx.strokeStyle='#112531';ctx.lineWidth=1.5;ctx.stroke()
  if(labels){ctx.font='bold 14px system-ui';ctx.fillStyle='#f6e5bb';const tx=x>ctx.canvas.width-90?x-12:x+10;ctx.textAlign=x>ctx.canvas.width-90?'right':'left';ctx.fillText(p.pointId,tx,y-9);ctx.textAlign='left'}
 }
}
function drawZoom(tin,safe,points){
 const canvas=$('tin-zoom'),ctx=canvas.getContext('2d')
 if(!points.length){blank(ctx,canvas,'Нет рабочих пикетов');return}
 if(!tin){const tr=transform(canvas,points);grid(ctx,canvas);drawFaces(ctx,{surface:points},[],tr.project);compass(ctx,canvas);return}
 const tr=transform(canvas,tin.surface,48);grid(ctx,canvas);drawFaces(ctx,tin,safe,tr.project);compass(ctx,canvas)
 // 1 m scale bar from the observed working metric alone.
 const bar=tr.scale;ctx.strokeStyle='#b9ccce';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(18,canvas.height-20);ctx.lineTo(18+Math.min(bar,canvas.width-44),canvas.height-20);ctx.stroke();ctx.fillStyle='#b9ccce';ctx.font='13px system-ui';ctx.fillText(bar<=canvas.width-44?'1 м':f1((canvas.width-44)/bar)+' м',18,canvas.height-29)
}
function drawDomain(policy,tin,safe,points){
 const canvas=$('tin-domain'),ctx=canvas.getContext('2d'),tr=transform(canvas,policy.coverageRingsNE.flat(),28),to=tr.project
 grid(ctx,canvas)
 for(const r of policy.coverageRingsNE){path(ctx,r.map(to));ctx.fillStyle='#182b36';ctx.fill();ctx.strokeStyle='#adc4c9';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.stroke();ctx.setLineDash([])}
 for(const r of policy.noDataMasksNE){path(ctx,r.map(to));ctx.fillStyle='#53636c';ctx.fill();ctx.strokeStyle='#a5aeb0';ctx.lineWidth=1.6;ctx.stroke()
   ctx.save();ctx.clip();ctx.strokeStyle='#273a43';ctx.lineWidth=1;for(let i=-canvas.height;i<canvas.width;i+=9){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+canvas.height,canvas.height);ctx.stroke()}ctx.restore()}
 if(tin)drawFaces(ctx,tin,safe,to,false)
 else if(points.length)drawFaces(ctx,{surface:points},[],to,false)
 compass(ctx,canvas)
}
function workingInput(surface,draft){
 const o=draft.surfaceObservationIds
 if(!Array.isArray(o)||o.length!==surface.length)throw Error('Несоответствие рабочего журнала')
 const p=new Map(o.map((id,i)=>[id,surface[i].pointId]))
 const breaklines=(draft.breaklines||[]).map(line=>(Array.isArray(line)?line:line.observationIds).map(id=>p.get(id)))
 return {surface,breaklines}
}
// Strict source polygons use exact axis-aligned authored UV coordinates.
// Use UV *only* for the independent plan audit: rotating a working NE row
// preserves H. If the deterministic UV triangulation chooses a different
// diagonal because of floating-point ties, suppress that NE face rather than
// assuming it is safe. Render the original NE vertices only. No snap to a
// boundary, no synthetic H, and no source authored elevations are used.
export function buildObservedReviewGeometry(surface,draft,policy){
 const tin=buildF03JournalTin({surface,surfaceObservationIds:draft.surfaceObservationIds,breaklines:draft.breaklines||[]})
 const original=workingInput(surface,draft), f=policy.auditFrameNE
 if(!f||!Array.isArray(f.origin)||!Array.isArray(f.u)||!Array.isArray(f.v)||!Array.isArray(policy.coverageRingsUV)||!Array.isArray(policy.noDataMasksUV))throw RangeError('UV plan-only frame missing')
 const toUV=p=>{const n=p.n-f.origin[0], e=p.e-f.origin[1]
  return {...p,n:n*f.u[0]+e*f.u[1],e:n*f.v[0]+e*f.v[1]}}
 const local={...original,surface:original.surface.map(toUV)}
 const uvTin=buildObservedTin(local)
 const audit=auditTinRegions(local,{coverageRingsNE:policy.coverageRingsUV,noDataMasksNE:policy.noDataMasksUV}).audit
 const uvKeys=new Set(uvTin.triangles.map(idKey)), rejected=new Set(audit.rejectedTriangles.map(r=>idKey(r.pointIds)))
 const safe=tin.triangles.filter(face=>uvKeys.has(idKey(face))&&!rejected.has(idKey(face)))
 const byId=new Map(tin.surface.map(r=>[r.pointId,r])), area=safe.reduce((sum,face)=>{const [a,b,c]=face.map(id=>byId.get(id));return sum+Math.abs((b.n-a.n)*(c.e-a.e)-(b.e-a.e)*(c.n-a.n))/2},0)
 return {tin,safe,audit,visibleAreaM2:area,omittedFaceCount:tin.triangles.length-safe.length}
}
let last=null
/** Call from the existing review render only, using fresh validated core outputs. */
export function renderObservedReviewTin({projectId,draft,surface,independentCount,policy}){
 const panel=$('observed-tin-panel');if(!panel)return
 if(!Array.isArray(surface)||!draft||!Array.isArray(policy?.coverageRingsNE)||!Array.isArray(policy?.noDataMasksNE))throw Error('Недопустимый контракт черновика')
 // No control rows are passed to the geometry builder. Only count is displayed.
 const cache=JSON.stringify([projectId,draft.journalLength,draft.breaklines,draft.surfaceObservationIds,surface,independentCount,policy])
 if(cache===last)return;last=cache
 const expected=policyArea(policy)
 let tin=null,safe=[],audit=null,reason='';let checkCount=Number.isInteger(independentCount)&&independentCount>=0?independentCount:0
 if(surface.length>=3){
  try{
   const result=buildObservedReviewGeometry(surface,draft,policy)
   tin=result.tin;safe=result.safe;audit={...result.audit,visibleAreaM2:result.visibleAreaM2,omittedFaceCount:result.omittedFaceCount}
  }catch(e){tin=null;safe=[];audit=null;reason=(typeof e?.code==='string'?e.code:'TIN_GEOMETRY_BLOCKED')}
 }
 const area=audit?.visibleAreaM2??0,gap=Math.max(0,expected-area)
 show('tin-points',surface.length);show('tin-faces',safe.length);show('tin-area',f1(area)+' м²');show('tin-checks',checkCount)
 drawZoom(tin,safe,surface);drawDomain(policy,tin,safe,surface)
 const rejects=audit?.omittedFaceCount??0
 const warning=reason?'Рабочая геометрия пока не построена ('+reason+'). Снимите разнесённые точки и проверьте линии.':
   !audit?'Снимите не менее трёх разнесённых рабочих пикетов.':
   'Неполное/неутверждённое покрытие: '+f1(gap)+' м² из '+f1(expected)+' м² ещё не представлено. '+(rejects?'Скрыто '+rejects+' граней, пересекающих маски или границу. ':'')+'Неизвестный грунт не дорисован.'
 show('tin-warning',warning+' Оценка и приёмка закрыты.')
 show('tin-detail','Контрольные отсчёты: '+checkCount+'; не входят в вершины. Структурных линий в сохранённом журнале: '+(draft.breaklines?.length??0)+'. PRE R1 и общая высотная привязка не утверждены.')
 // Non-secret DOM diagnostics for development QA; not acceptance or persisted state.
 panel.dataset.reviewStatus='draft-observed-only'
 panel.dataset.workingVertices=String(tin?.surface.length??surface.length)
 panel.dataset.visibleFaces=String(safe.length);panel.dataset.rejectedFaces=String(rejects)
 panel.dataset.controlCount=String(checkCount);panel.dataset.partial='true';panel.dataset.gradeReady='false'
 panel.dataset.actualAreaM2=String(area)
}
