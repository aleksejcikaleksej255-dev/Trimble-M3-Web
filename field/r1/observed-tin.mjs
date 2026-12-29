/**
 * GeoLab observed terrain TIN candidate (no grading, no hidden scene/target data).
 * Strict single-valued 2.5D NEH surface. Uses only journal-derived surface rows.
 * Constrained triangulation over actual measured vertices, then bounded local
 * Delaunay legalization. Numeric failure, crossing or lost constraint throws.
 */
export const TIN_VERSION = 'observed-tin-candidate/v1'
const MAX_POINTS = 1000
const MAX_COORD = 1e9     // numeric domain guard, not a survey acceptance tolerance
const MIN_TWICE_AREA = 1e-10 // matches upstream f03-control.mjs numerical guard
const cmp = (a,b) => a<b?-1:a>b?1:0
const key = (a,b) => a<b?a+':'+b:b+':'+a
const fail = (code,message) => {const e=new RangeError(code+': '+message);e.code=code;throw e}
const must = (ok,code,message) => {if(!ok) fail(code,message)}
const text = s => typeof s==='string' && s.trim().length>0
const finiteCoord = n => Number.isFinite(n) && Math.abs(n)<=MAX_COORD
const cmpP = (a,b) => cmp(a.n,b.n)||cmp(a.e,b.e)||cmp(a.id,b.id)
const xyKey = p => [p.n===0?0:p.n,p.e===0?0:p.e].join(',')
const strictObject = (x,allowed,code) => {
  must(x && typeof x==='object' && !Array.isArray(x) &&
    Object.keys(x).every(k=>allowed.includes(k)),code,'unexpected input fields')
}
const aabb = pts => [Math.min(...pts.map(p=>p.n)),Math.min(...pts.map(p=>p.e)),
  Math.max(...pts.map(p=>p.n)),Math.max(...pts.map(p=>p.e))]
const aabbOverlap = (a,b) => a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3]

// Exact-sign fallback for cancellation/collinearity: IEEE754 numbers are
// dyadic rationals; place each operand on a common exact integer denominator.
// No rounding/snap of actual measured coordinates.
const bits = new DataView(new ArrayBuffer(8))
function dyadic(x) {
  if(x===0)return [0n,0]
  bits.setFloat64(0,x)
  const b=bits.getBigUint64(0), sg=(b>>63n)?-1n:1n
  const p=Number((b>>52n)&2047n), f=b&((1n<<52n)-1n)
  return [sg*(p?((1n<<52n)|f):f),p?p-1023-52:-1074]
}
function exactInts(nums) {
  const d=nums.map(dyadic)
  const exp=Math.min(...d.filter(([i])=>i!==0n).map(([,e])=>e),0)
  return d.map(([i,e])=>i===0n?0n:i<<BigInt(e-exp))
}
function bsign(n){return n>0n?1:n<0n?-1:0}
function rawCross(a,b,c){return (b.n-a.n)*(c.e-a.e)-(b.e-a.e)*(c.n-a.n)}
export function orientationSign(a,b,c) {
  const p=(b.n-a.n)*(c.e-a.e),q=(b.e-a.e)*(c.n-a.n),d=p-q
  // Bound is intentionally conservative; fallback computes exact sign.
  if(Math.abs(d)>(Math.abs(p)+Math.abs(q))*2e-15)return Math.sign(d)
  const [ax,ay,bx,by,cx,cy]=exactInts([a.n,a.e,b.n,b.e,c.n,c.e])
  return bsign((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))
}
function inCircleSign(a,b,c,d){
  const ax=a.n-d.n,ay=a.e-d.e,bx=b.n-d.n,by=b.e-d.e,cx=c.n-d.n,cy=c.e-d.e
  const al=ax*ax+ay*ay,bl=bx*bx+by*by,cl=cx*cx+cy*cy
  const t1=bx*cy-cx*by,t2=cx*ay-ax*cy,t3=ax*by-bx*ay
  const q=al*t1+bl*t2+cl*t3
  const perm=al*(Math.abs(bx*cy)+Math.abs(cx*by))+
    bl*(Math.abs(cx*ay)+Math.abs(ax*cy))+cl*(Math.abs(ax*by)+Math.abs(bx*ay))
  if(Math.abs(q)>perm*2e-14)return Math.sign(q)
  const z=exactInts([a.n,a.e,b.n,b.e,c.n,c.e,d.n,d.e])
  const A=z[0]-z[6],B=z[1]-z[7],C=z[2]-z[6],D=z[3]-z[7],E=z[4]-z[6],F=z[5]-z[7]
  return bsign((A*A+B*B)*(C*F-E*D)+(C*C+D*D)*(E*B-A*F)+(E*E+F*F)*(A*D-C*B))
}
function sameXY(a,b){return a.n===b.n&&a.e===b.e}
function onSegment(a,b,p) {
  return p.n>=Math.min(a.n,b.n)&&p.n<=Math.max(a.n,b.n)&&p.e>=Math.min(a.e,b.e)&&p.e<=Math.max(a.e,b.e)&&orientationSign(a,b,p)===0
}
function onOpen(a,b,p){return !sameXY(a,p)&&!sameXY(b,p)&&onSegment(a,b,p)}
function properCross(a,b,c,d) {
  if(!aabbOverlap(aabb([a,b]),aabb([c,d])))return false
  return orientationSign(a,b,c)*orientationSign(a,b,d)<0&&orientationSign(c,d,a)*orientationSign(c,d,b)<0
}
// True for interior crossing/T junction/collinear overlap. Shared endpoints OK.
function invalidEdgePair(a,b,c,d) {
  if(!aabbOverlap(aabb([a,b]),aabb([c,d])))return false
  if(properCross(a,b,c,d))return true
  return onOpen(a,b,c)||onOpen(a,b,d)||onOpen(c,d,a)||onOpen(c,d,b)
}
function triSign(p,a,b,c){return orientationSign(p[a],p[b],p[c])}
function triCCW(p,a,b,c) {
  const s=triSign(p,a,b,c)
  must(s!==0&&Math.abs(rawCross(p[a],p[b],p[c]))>MIN_TWICE_AREA,'DEGENERATE_FACE','zero or numerically unstable triangle')
  return s>0?[a,b,c]:[a,c,b]
}
function triPos(q,a,b,c) {
  const s=[orientationSign(a,b,q),orientationSign(b,c,q),orientationSign(c,a,q)]
  return s.some(x=>x<0)?-1:s.some(x=>x===0)?0:1
}
function triangleEdges(t){return [[t[0],t[1]],[t[1],t[2]],[t[2],t[0]]]}
function edgeMap(tris) {
  const map=new Map()
  for(let i=0;i<tris.length;i++)for(const [a,b] of triangleEdges(tris[i])){
    const k=key(a,b)
    if(!map.has(k))map.set(k,{a:Math.min(a,b),b:Math.max(a,b),faces:[]})
    map.get(k).faces.push({i,a,b})
  }
  return map
}
function rotateMin(t){const j=t.indexOf(Math.min(...t));return [...t.slice(j),...t.slice(0,j)]}
const sortTris = ts => ts.map(rotateMin).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2])
function ringArea2(points,ids) {
  const a=points[ids[0]]
  let s=0
  for(let i=1;i<ids.length-1;i++)s+=rawCross(a,points[ids[i]],points[ids[i+1]])
  return s
}
function ringPos(q,p,ids) {
  let inside=false
  for(let i=0,j=ids.length-1;i<ids.length;j=i++){
    const a=p[ids[j]],b=p[ids[i]]
    if(onSegment(a,b,q))return 0
    if((a.e>q.e)!==(b.e>q.e) && (orientationSign(a,b,q)>0)===(b.e>a.e))inside=!inside
  }
  return inside?1:-1
}
function validateRing(p,ids) {
  must(ids.length>=3&&new Set(ids).size===ids.length,'INVALID_RING','ring requires at least three distinct measured vertices')
  const s=ringArea2(p,ids)
  must(Math.abs(s)>MIN_TWICE_AREA,'INVALID_RING','zero or numerically unstable area')
  const edges=ids.map((a,i)=>[a,ids[(i+1)%ids.length]])
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
    const [a,b]=edges[i], [c,d]=edges[j]
    // Consecutive may share their exact endpoint, but a reversal/overlap cannot.
    must(!invalidEdgePair(p[a],p[b],p[c],p[d]),'INVALID_RING','self-intersection, reversal, or overlapping edges')
  }
  return rotateMin(s>0?[...ids]:[...ids].reverse())
}
function convexHull(p) {
  const ids=p.map((_,i)=>i), l=[],u=[]
  for(const i of ids){while(l.length>1&&triSign(p,l.at(-2),l.at(-1),i)<=0)l.pop();l.push(i)}
  for(const i of ids.slice().reverse()){while(u.length>1&&triSign(p,u.at(-2),u.at(-1),i)<=0)u.pop();u.push(i)}
  const h=[...l.slice(0,-1),...u.slice(0,-1)]
  must(h.length>=3,'COLLINEAR_SURFACE','all working points lie on one line')
  return h
}

// Start with the actual hull, no supertriangle. Every omitted collinear hull
// point and every interior point splits its containing actual face(s).
function initial(p,hull) {
  let tris=[]
  for(let i=1;i<hull.length-1;i++)tris.push(triCCW(p,hull[0],hull[i],hull[i+1]))
  const h=new Set(hull)
  for(let i=0;i<p.length;i++){
    if(h.has(i))continue
    let at=-1,split=null
    for(let j=0;j<tris.length;j++){
      const t=tris[j]
      const s=triangleEdges(t).map(([a,b])=>triSign(p,a,b,i))
      if(s.every(x=>x>=0)){at=j;const z=s.indexOf(0);if(z>=0)split=triangleEdges(t)[z];break}
    }
    must(at>=0,'INSERTION_FAILED','observed vertex not contained by initial hull')
    if(split){
      const [a,b]=split, affected=tris.map((t,j)=>t.includes(a)&&t.includes(b)?j:-1).filter(j=>j>=0)
      must(affected.length>=1&&affected.length<=2,'INSERTION_FAILED','edge adjacency invalid')
      const removed=new Set(affected), out=tris.filter((_,j)=>!removed.has(j))
      for(const j of affected){const c=tris[j].find(x=>x!==a&&x!==b)
        out.push(triCCW(p,a,i,c),triCCW(p,i,b,c))}
      tris=out
    }else{
      const [a,b,c]=tris[at]
      tris.splice(at,1,triCCW(p,a,b,i),triCCW(p,b,c,i),triCCW(p,c,a,i))
    }
  }
  return tris
}
function legalize(p,tris,locked) {
  // Locally update adjacency after a flip; do not rebuild all edges per flip.
  // Exact cocircular ties are left unchanged. Initial and incremental queue
  // ordering are deterministic on the canonical coordinate-sorted vertex list.
  const limit=Math.max(1000,Math.min(60000,p.length*p.length*4))
  const map=edgeMap(tris), edgecmp=(a,b)=>a.a-b.a||a.b-b.b
  const queue=[...map.values()].sort(edgecmp).map(e=>key(e.a,e.b)), pending=new Set(queue)
  let head=0,flips=0
  function remove(i,t) {
    for(const [a,b] of triangleEdges(t)){
      const k=key(a,b),ed=map.get(k)
      must(ed&&ed.faces.some(f=>f.i===i),'NON_MANIFOLD','missing edge owner during flip')
      ed.faces=ed.faces.filter(f=>f.i!==i)
      if(!ed.faces.length)map.delete(k)
    }
  }
  function append(i,t,touched) {
    for(const [a,b] of triangleEdges(t)){
      const k=key(a,b)
      if(!map.has(k))map.set(k,{a:Math.min(a,b),b:Math.max(a,b),faces:[]})
      const ed=map.get(k);ed.faces.push({i,a,b});ed.faces.sort((a,b)=>a.i-b.i)
      must(ed.faces.length<=2,'NON_MANIFOLD','too many edge owners during flip')
      touched.set(k,ed)
    }
  }
  while(head<queue.length){
    const k=queue[head++];pending.delete(k)
    const ed=map.get(k)
    if(!ed||ed.faces.length!==2||locked.has(k))continue
    const {a,b,faces}=ed, i=faces[0].i,j=faces[1].i
    const t=tris[i],v=tris[j],c=t.find(x=>x!==a&&x!==b),d=v.find(x=>x!==a&&x!==b)
    if(!properCross(p[a],p[b],p[c],p[d]))continue
    if(inCircleSign(p[t[0]],p[t[1]],p[t[2]],p[d])<=0)continue
    must(Math.abs(rawCross(p[c],p[d],p[a]))>MIN_TWICE_AREA&&Math.abs(rawCross(p[c],p[d],p[b]))>MIN_TWICE_AREA,
      'NUMERIC_FLIP','Delaunay edge flip would make invalid tiny face')
    must(!map.has(key(c,d)),'NON_MANIFOLD','replacement edge already exists')
    remove(i,t);remove(j,v)
    tris[i]=triCCW(p,c,d,a);tris[j]=triCCW(p,d,c,b)
    const touched=new Map();append(i,tris[i],touched);append(j,tris[j],touched)
    for(const e of [...touched.values()].sort(edgecmp)){
      const k0=key(e.a,e.b)
      if(!pending.has(k0)){queue.push(k0);pending.add(k0)}
    }
    flips++
    must(flips<=limit,'LEGALIZE_LIMIT','deterministic edge recovery work limit')
  }
  return flips
}
function earClip(p,ring) {
  if(ring.length===3)return [triCCW(p,...ring)]
  let v=validateRing(p,ring), out=[]
  while(v.length>3){
    let ear=-1
    for(let i=0;i<v.length;i++){
      const a=v[(i+v.length-1)%v.length],b=v[i],c=v[(i+1)%v.length]
      if(triSign(p,a,b,c)<=0||Math.abs(rawCross(p[a],p[b],p[c]))<=MIN_TWICE_AREA)continue
      if(v.some(j=>j!==a&&j!==b&&j!==c&&triPos(p[j],p[a],p[b],p[c])>=0))continue
      ear=i;out.push(triCCW(p,a,b,c));break
    }
    must(ear>=0,'EAR_CLIP_FAILED','constraint cavity cannot be safely triangulated')
    v.splice(ear,1)
  }
  out.push(triCCW(p,...v))
  return out
}
function recoverEdge(p,tris,a,b,locked) {
  const em=edgeMap(tris), target=key(a,b)
  if(em.has(target))return {tris,recovered:false}
  const indices=new Set()
  for(const [k,e] of em){
    if(!properCross(p[a],p[b],p[e.a],p[e.b]))continue
    must(!locked.has(k)&&e.faces.length===2,'CROSSING_CONSTRAINT','target crosses locked edge or hull')
    e.faces.forEach(f=>indices.add(f.i))
  }
  must(indices.size>=2,'EDGE_RECOVERY_FAILED','no cavity for missing constrained edge')
  const local=tris.filter((_,i)=>indices.has(i)), lm=edgeMap(local), neighbors=new Map()
  for(const [k,e] of lm){
    must(e.faces.length<=2,'NON_MANIFOLD','cavity edge adjacency')
    if(e.faces.length===2){
      must(!locked.has(k),'CAVITY_LOCKED_EDGE','cavity would erase existing constraint')
      continue
    }
    for(const [x,y] of [[e.a,e.b],[e.b,e.a]]){
      if(!neighbors.has(x))neighbors.set(x,[])
      neighbors.get(x).push(y)
    }
  }
  must(neighbors.has(a)&&neighbors.has(b)&&[...neighbors.values()].every(xs=>xs.length===2),'CAVITY_BOUNDARY','constraint cavity is not a simple two-chain polygon')
  function chain(first){
    const c=[a], seen=new Set(c);let last=a,next=first
    while(next!==b){
      must(!seen.has(next)&&neighbors.has(next),'CAVITY_BOUNDARY','chain cycle or gap')
      c.push(next);seen.add(next)
      const opts=neighbors.get(next);const old=next;next=opts.find(i=>i!==last);last=old
    }
    c.push(b);return c
  }
  const [c1,c2]=neighbors.get(a).sort((x,y)=>x-y).map(chain)
  const bd=new Set([...c1,...c2])
  must(c1.length+c2.length-2===neighbors.size&&bd.size===neighbors.size&&c1.length>=3&&c2.length>=3,
    'CAVITY_BOUNDARY','constraint cavity has extra cycle or invalid chain')
  const repl=[...earClip(p,c1),...earClip(p,c2)]
  const oldSet=new Set(local.flat()),newSet=new Set(repl.flat())
  must(oldSet.size===newSet.size&&[...oldSet].every(i=>newSet.has(i)),'CAVITY_VERTEX_LOSS','recovery would lose observed data')
  const area=ts=>ts.reduce((v,t)=>v+Math.abs(rawCross(p[t[0]],p[t[1]],p[t[2]])),0)
  const oldA=area(local),newA=area(repl)
  must(Math.abs(oldA-newA)<=Math.max(1e-8,oldA*1e-10),'CAVITY_AREA','replacement area differs')
  const out=[...tris.filter((_,i)=>!indices.has(i)),...repl]
  const outMap=edgeMap(out)
  must(outMap.has(target)&&[...locked].every(k=>outMap.has(k)),'LOST_CONSTRAINT','constraint recovery changed immutable edge')
  return {tris:out,recovered:true}
}

function verifyTopology(p,tris,locked,requireAll=true) {
  must(tris.length>0,'EMPTY_TIN','no supported working triangles')
  const faces=new Set(),used=new Set()
  for(const t of tris){
    must(t.length===3&&new Set(t).size===3&&triSign(p,...t)>0&&Math.abs(rawCross(...t.map(i=>p[i])))>MIN_TWICE_AREA,'DEGENERATE_FACE','invalid positive triangle')
    const k=[...t].sort((a,b)=>a-b).join(',')
    must(!faces.has(k),'DUPLICATE_FACE','duplicate triangle')
    faces.add(k);t.forEach(i=>used.add(i))
  }
  if(requireAll)must(used.size===p.length,'VERTEX_LOSS','a working observation is absent from the mesh')
  const em=edgeMap(tris), es=[...em.values()]
  for(const {faces:f} of es)must(f.length<=2&&(f.length===1||f[0].a===f[1].b&&f[0].b===f[1].a),'NON_MANIFOLD','invalid oriented adjacency')
  must([...locked].every(k=>em.has(k)),'LOST_CONSTRAINT','required measured line is not represented')
  const bounds=es.map(e=>aabb([p[e.a],p[e.b]]))
  for(let i=0;i<es.length;i++)for(let j=i+1;j<es.length;j++){
    if(!aabbOverlap(bounds[i],bounds[j]))continue
    const x=es[i],y=es[j]
    must(!invalidEdgePair(p[x.a],p[x.b],p[y.a],p[y.b]),'EDGE_INTERSECTION','triangulation crosses or leaves unsplit edge')
  }
  return {em,used}
}
const centroid = (p,t) => {const [a,b,c]=t.map(i=>p[i]);return {n:a.n+(b.n-a.n+c.n-a.n)/3,e:a.e+(b.e-a.e+c.e-a.e)/3}}
const areaFaces=(p,ts)=>ts.reduce((s,t)=>s+rawCross(...t.map(i=>p[i]))/2,0)
const checkArea=(a,b)=>must(Math.abs(a-b)<=Math.max(1e-8,Math.abs(a)*1e-10),'AREA_MISMATCH','computed coverage differs from requested measured rings')

/**
 * INPUT: EXACT surface rows {pointId, purpose:'surface', n,e,h};
 * breaklines and optional measured coverage/mask rings use pointId only.
 * All ring boundaries must be observed; see auditApprovedRegions for arbitrary
 * independently authored plan-only boundaries (never authored heights).
 * OUTPUT: triangles [pointId,pointId,pointId], surface, masks [[N,E]...]
 * directly compatible with checkF03Surface after separate evidence checks.
 */
export function buildObservedTin(input){
  strictObject(input,['surface','breaklines','coverageRings','maskRings'],'INVALID_INPUT')
  const {surface,breaklines=[],coverageRings=null,maskRings=[]}=input
  must(Array.isArray(surface)&&surface.length>=3&&surface.length<=MAX_POINTS,'POINT_LIMIT','requires 3…1000 working observations')
  must(Array.isArray(breaklines)&&Array.isArray(maskRings)&&(coverageRings===null||Array.isArray(coverageRings)&&coverageRings.length>0),'INVALID_INPUT','invalid constraint lists')
  const byID=new Set(), xy=new Map()
  for(const r of surface){
    strictObject(r,['pointId','purpose','n','e','h'],'INVALID_POINT')
    must(text(r.pointId)&&r.purpose==='surface'&&[r.n,r.e,r.h].every(finiteCoord)&&!byID.has(r.pointId),'INVALID_POINT','only unique finite working surface points allowed')
    byID.add(r.pointId)
    const q={id:r.pointId,n:r.n===0?0:r.n,e:r.e===0?0:r.e,h:r.h===0?0:r.h},k=xyKey(q)
    if(!xy.has(k))xy.set(k,[])
    const list=xy.get(k)
    must(!list.length||list[0].h===q.h,'CONFLICTING_XY','same plan position with different heights; choose valid observation explicitly, never average')
    list.push(q)
  }
  const groups=[...xy.values()].map(l=>l.sort((a,b)=>cmp(a.id,b.id))).sort((a,b)=>cmpP(a[0],b[0]))
  const p=groups.map(l=>l[0]), lookup=new Map()
  must(p.length>=3,'POINT_LIMIT','fewer than three distinct XY coordinates')
  groups.forEach((g,i)=>g.forEach(q=>lookup.set(q.id,i)))
  const aliases=groups.map(g=>({pointId:g[0].id,sourcePointIds:g.map(q=>q.id)}))
  function resolveLine(ids,closed){
    must(Array.isArray(ids)&&ids.length>=(closed?3:2)&&ids.every(id=>lookup.has(id)),'UNKNOWN_CONSTRAINT_POINT','line or ring must refer to actual surface point IDs')
    let v=ids.map(id=>lookup.get(id))
    if(closed&&v.length>3&&v.at(-1)===v[0])v=v.slice(0,-1)
    must(new Set(v).size===v.length,'REPEATED_CONSTRAINT_POINT','duplicate/revisited measured point in line or ring')
    return v
  }
  function expand(v,closed,isLine) {
    const out=[]
    for(let i=0;i<v.length-(closed?0:1);i++){
      const a=v[i],b=v[(i+1)%v.length],A=p[a],B=p[b]
      const middle=p.map((_,j)=>j).filter(j=>j!==a&&j!==b&&onOpen(A,B,p[j]))
      // A structural line is an explicit ordered record. A geometrically
      // collinear observation not named on that line must be reviewed/selected.
      must(!isLine||middle.length===0,'UNLISTED_BREAKLINE_VERTEX','explicit breakline omits intermediate observed XY')
      const dx=B.n-A.n,dy=B.e-A.e
      middle.sort((i,j)=>Math.abs(dx)>=Math.abs(dy)?cmp(p[i].n,p[j].n)*Math.sign(dx):cmp(p[i].e,p[j].e)*Math.sign(dy))
      out.push(a,...middle)
    }
    if(!closed)out.push(v.at(-1))
    return out
  }
  const hull=convexHull(p)
  const rings=(a)=>a.map(ids=>validateRing(p,expand(resolveLine(ids,true),true,false))).sort((a,b)=>cmp(a.join(','),b.join(',')))
  const cov=coverageRings===null?[validateRing(p,expand(hull,true,false))]:rings(coverageRings)
  const masks=rings(maskRings)
  const lines=breaklines.map(ids=>expand(resolveLine(ids,false),false,true))
    .map(v=>cmp(v.join(','),[...v].reverse().join(','))<=0?v:[...v].reverse())
    .sort((a,b)=>cmp(a.join(','),b.join(',')))
  const req=new Map()
  function record(v,closed,type){
    for(let i=0;i<v.length-(closed?0:1);i++){
      const a=v[i],b=v[(i+1)%v.length],k=key(a,b)
      if(!req.has(k))req.set(k,{a:Math.min(a,b),b:Math.max(a,b),types:new Set()})
      req.get(k).types.add(type)
    }
  }
  cov.forEach(v=>record(v,true,'coverage'));masks.forEach(v=>record(v,true,'mask'));lines.forEach(v=>record(v,false,'breakline'))
  must(req.size<=5000,'CONSTRAINT_LIMIT','too many measured constraint edges')
  const cons=[...req.values()].sort((a,b)=>a.a-b.a||a.b-b.b)
  for(let i=0;i<cons.length;i++)for(let j=i+1;j<cons.length;j++){
    const u=cons[i],v=cons[j]
    must(!invalidEdgePair(p[u.a],p[u.b],p[v.a],p[v.b]),'CROSSING_CONSTRAINT','required edges cross, overlap, or need an unobserved intersection')
  }
  for(const q of p){
    must(cov.some(v=>ringPos(q,p,v)>=0),'POINT_OUTSIDE_COVERAGE','working observation lies outside its declared measured coverage')
    must(!masks.some(v=>ringPos(q,p,v)>0),'POINT_INSIDE_MASK','known working observation lies strictly inside declared no-data hole')
  }
  let tris=initial(p,hull)
  const locked=new Set()
  const firstFlips=legalize(p,tris,locked)
  let recoveries=0
  for(const {a,b} of cons){
    const r=recoverEdge(p,tris,a,b,locked);tris=r.tris;if(r.recovered)recoveries++
    locked.add(key(a,b))
  }
  const finalFlips=legalize(p,tris,locked)
  const top=verifyTopology(p,tris,locked)
  // Independent structural sanity on the complete convex triangulation:
  // exact hull boundary, Euler triangle count and local constrained Delaunay.
  const fullHull=expand(hull,true,false)
  const expectedHullEdges=new Set(fullHull.map((a,i)=>key(a,fullHull[(i+1)%fullHull.length])))
  const boundary=[...top.em].filter(([,e])=>e.faces.length===1).map(([k])=>k)
  must(boundary.length===expectedHullEdges.size&&boundary.every(k=>expectedHullEdges.has(k))&&
    tris.length===2*p.length-2-fullHull.length,'HULL_TOPOLOGY','complete triangulation has holes or wrong convex boundary')
  for(const [k,e] of top.em){
    if(locked.has(k)||e.faces.length!==2)continue
    const a=e.a,b=e.b,t=tris[e.faces[0].i],v=tris[e.faces[1].i],c=t.find(i=>i!==a&&i!==b),d=v.find(i=>i!==a&&i!==b)
    must(!properCross(p[a],p[b],p[c],p[d])||inCircleSign(p[t[0]],p[t[1]],p[t[2]],p[d])<=0,
      'DELAUNAY_INVARIANT','unlocked flippable edge violates local Delaunay')
  }
  checkArea(areaFaces(p,tris),ringArea2(p,hull)/2)
  const kept=[],covered=[],excluded=[]
  for(const t of tris){
    const q=centroid(p,t), c=cov.map(v=>ringPos(q,p,v)),m=masks.map(v=>ringPos(q,p,v))
    must(!c.includes(0)&&!m.includes(0),'AMBIGUOUS_DOMAIN','triangle centroid lies on constrained boundary')
    must(c.filter(v=>v>0).length<=1&&m.filter(v=>v>0).length<=1,'OVERLAPPING_REGIONS','coverage or mask interiors overlap')
    if(c.includes(1)){covered.push(t);if(m.includes(1))excluded.push(t);else kept.push(t)}
  }
  checkArea(areaFaces(p,covered),cov.reduce((s,v)=>s+ringArea2(p,v)/2,0))
  const finalEdges=new Set(),edgeStats=[]
  const keptMap=edgeMap(kept)
  for(const e of cons){
    const k=key(e.a,e.b), retained=keptMap.has(k),types=[...e.types].sort()
    must(retained||!types.some(t=>t==='breakline'||t==='coverage'),'LOST_REQUIRED_EDGE','breakline/coverage edge removed by mask or unsupported region')
    if(retained)finalEdges.add(k)
    edgeStats.push({pointIds:[p[e.a].id,p[e.b].id],types,retained})
  }
  const f=verifyTopology(p,kept,finalEdges,false)
  must([...f.em].every(([k,e])=>e.faces.length!==1||req.has(k)),'DOMAIN_BOUNDARY','unexplained gap edge not on declared measured constraint')
  const coveredArea=areaFaces(p,covered), excludedArea=areaFaces(p,excluded), area=areaFaces(p,kept)
  checkArea(coveredArea,area+excludedArea)
  // Each known observation should be used, except a pure no-data mask vertex
  // outside included coverage is not permitted by the input domain above.
  must(f.used.size===p.length,'VERTEX_LOSS','working observation left without covered triangle')
  const pointIds=v=>v.map(i=>p[i].id)
  return {
    version:TIN_VERSION,status:'GEOMETRY_CANDIDATE_ONLY',gradingReady:false,
    surface:p.map(q=>({pointId:q.id,purpose:'surface',n:q.n,e:q.e,h:q.h})),
    triangles:sortTris(kept).map(pointIds),
    masks:masks.map(v=>v.map(i=>[p[i].n,p[i].e])),
    coverageRings:cov.map(pointIds),breaklines:lines.map(pointIds),constraints:edgeStats,
    aliases,diagnostics:{inputRows:surface.length,vertices:p.length,triangles:kept.length,rawHullTriangles:tris.length,
      declaredCoverageAreaM2:coveredArea,maskedIntersectionAreaM2:excludedArea,representedAreaM2:area,
      coverageMode:coverageRings===null?'observed-convex-hull-not-approved':'explicit-measured-rings-not-approved',
      recoveredConstraints:recoveries,firstLegalizeFlips:firstFlips,finalLegalizeFlips:finalFlips,
      hullAreaM2:ringArea2(p,hull)/2,topologyEdges:top.em.size}
  }
}

/**
 * Adapter for exact Astra f03-journal.js shape at 3a9f5d:
 * surface = validated/reduced journal.surface; surfaceObservationIds =
 * durable state's parallel list. Never supply raw unvalidated or author rows.
 * d.breaklines uses observationIds, not pointIds.
 * Optional outer/mask rings refer to observed IDs as well.
 */
export function buildF03JournalTin(input){
  strictObject(input,['surface','surfaceObservationIds','breaklines','coverageObservationRings','maskObservationRings'],'INVALID_JOURNAL_INPUT')
  const {surface,surfaceObservationIds,breaklines=[],coverageObservationRings=null,maskObservationRings=[]}=input
  must(Array.isArray(surface)&&Array.isArray(surfaceObservationIds)&&surfaceObservationIds.length===surface.length&&
    surfaceObservationIds.every(text)&&new Set(surfaceObservationIds).size===surfaceObservationIds.length,
    'INVALID_JOURNAL_IDS','surface rows must have exact one-to-one validated observation index')
  const obs=new Map(surfaceObservationIds.map((id,i)=>[id,surface[i]?.pointId]))
  const map=v=>{
    must(Array.isArray(v)&&v.every(id=>obs.has(id)),'UNKNOWN_OBSERVATION_ID','constraint references non-working or unknown journal row')
    return v.map(id=>obs.get(id))
  }
  must(Array.isArray(breaklines)&&Array.isArray(maskObservationRings)&&(coverageObservationRings===null||Array.isArray(coverageObservationRings)),
    'INVALID_JOURNAL_INPUT','invalid journal line or ring collection')
  const tin=buildObservedTin({surface,breaklines:breaklines.map(l=>map(Array.isArray(l)?l:l?.observationIds)),
    coverageRings:coverageObservationRings===null?null:coverageObservationRings.map(map),maskRings:maskObservationRings.map(map)})
  const reverse=new Map(surface.map((r,i)=>[r.pointId,surfaceObservationIds[i]]))
  return {...tin,sourceObservationIdsByVertex:tin.aliases.map(g=>({pointId:g.pointId,
    observationIds:g.sourcePointIds.map(id=>reverse.get(id))}))}
}

// Pure plan polygons for an independently reviewed required domain/masks.
// They have no heights and must NOT become working observations.
function parsePlanRings(rs,label){
  must(Array.isArray(rs)&&rs.length<=100,'INVALID_PLAN_POLYGONS',label+' list')
  return rs.map(r=>{
    must(Array.isArray(r)&&r.length>=3&&r.length<=1000&&r.every(v=>Array.isArray(v)&&v.length===2&&v.every(finiteCoord)),
      'INVALID_PLAN_POLYGONS',label+' NE ring')
    let p=r.map(([n,e],i)=>({id:String(i),n,e}))
    if(p.length>3&&sameXY(p[0],p.at(-1)))p=p.slice(0,-1)
    must(new Set(p.map(xyKey)).size===p.length,'INVALID_PLAN_POLYGONS','repeated polygon vertex')
    const ids=validateRing(p,p.map((_,i)=>i))
    const ts=earClip(p,ids).map(t=>t.map(i=>p[i]))
    return {p,ids,ts,area:ringArea2(p,ids)/2,bounds:aabb(p)}
  })
}
// Separating axis test for strictly positive interior overlap of 2 CCW triangles.
// Boundary touching alone never creates hidden terrain or a positive area overlap.
function overlapInterior(a,b){
  if(!aabbOverlap(aabb(a),aabb(b)))return false
  for(const [t,u] of [[a,b],[b,a]])for(let i=0;i<3;i++)
    if(u.every(q=>orientationSign(t[i],t[(i+1)%3],q)<=0))return false
  return true
}
function boundaryEntersTriangle(t,a,b){
  if(!aabbOverlap(aabb(t),aabb([a,b])))return false
  if(triPos(a,...t)>0||triPos(b,...t)>0)return true
  if(t.some((v,i)=>properCross(v,t[(i+1)%3],a,b)))return true
  // Boundary segment can enter through exact edge/vertex contacts without
  // proper crossing. If midpoint is strictly in face, it divides face.
  const q={n:a.n+(b.n-a.n)/2,e:a.e+(b.e-a.e)/2}
  return triPos(q,...t)>0
}
function containedTriangle(t,ring){
  if(t.some(q=>ringPos(q,ring.p,ring.ids)<0))return false
  const q={n:t[0].n+(t[1].n-t[0].n+t[2].n-t[0].n)/3,e:t[0].e+(t[1].e-t[0].e+t[2].e-t[0].e)/3}
  if(ringPos(q,ring.p,ring.ids)!==1)return false
  for(let i=0;i<ring.ids.length;i++){
    const a=ring.p[ring.ids[i]],b=ring.p[ring.ids[(i+1)%ring.ids.length]]
    if(boundaryEntersTriangle(t,a,b))return false
  }
  return true
}
function assertDisjoint(ps,label){
  for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
    if(!aabbOverlap(ps[i].bounds,ps[j].bounds))continue
    must(!ps[i].ts.some(t=>ps[j].ts.some(s=>overlapInterior(t,s))),'OVERLAPPING_PLAN_REGIONS',label+' interiors overlap')
  }
}

/**
 * Rebuild observed TIN from trusted journal reduction, then check arbitrary
 * independently authored horizontal domain polygons. Does NOT clip/interpolate
 * or add synthetic boundary heights. Incomplete/unsafe areas return diagnostic,
 * strict via requireExact throws. Domain data are not an approval or grading rule.
 * R1-style coverage may require reviewed observed boundary selection or a later
 * authored domain-aware clipping method: do not snap observed XY to these rings.
 */
export function auditTinRegions(input, policy, {requireExact=false}={}){
  strictObject(policy,['coverageRingsNE','noDataMasksNE'],'INVALID_PLAN_POLICY')
  const cover=parsePlanRings(policy.coverageRingsNE,'coverage'),masks=parsePlanRings(policy.noDataMasksNE||[],'mask')
  must(cover.length>0,'INVALID_PLAN_POLICY','explicit required coverage is missing')
  assertDisjoint(cover,'coverage');assertDisjoint(masks,'mask')
  for(const m of masks)must(m.ts.every(t=>cover.some(c=>containedTriangle(t,c))),
    'UNSUPPORTED_PLAN_MASK','mask must lie within one supported coverage union component; no partial or external mask area arithmetic')
  const tin=buildObservedTin(input), rows=new Map(tin.surface.map(r=>[r.pointId,r]))
  const rejected=[],safe=[]
  for(const face of tin.triangles){
    const t=face.map(id=>rows.get(id))
    const reasons=[]
    if(!cover.some(r=>containedTriangle(t,r)))reasons.push('OUTSIDE_OR_CROSSES_COVERAGE')
    if(masks.some(r=>r.ts.some(s=>overlapInterior(t,s))))reasons.push('MASK_INTERIOR_OVERLAP')
    if(reasons.length)rejected.push({pointIds:face,reasons});else safe.push(face)
  }
  const knownArea=cover.reduce((s,r)=>s+r.area,0)-masks.reduce((s,r)=>s+r.area,0)
  const safeArea=safe.reduce((s,t)=>s+rawCross(...t.map(i=>rows.get(i)))/2,0)
  must(knownArea>0&&safeArea<=knownArea+Math.max(1e-8,knownArea*1e-10),'PLAN_AREA_MISMATCH','safe triangles exceed supported domain')
  const gap=Math.max(0,knownArea-safeArea)
  const complete=rejected.length===0&&Math.abs(knownArea-safeArea)<=Math.max(1e-8,knownArea*1e-10)
  const idKey=(a,b)=>JSON.stringify([a,b].sort(cmp))
  const edges=new Set(safe.flatMap(t=>triangleEdges(t).map(([a,b])=>idKey(a,b))))
  const lostBreaklines=tin.constraints.filter(e=>e.types.includes('breakline')&&!edges.has(idKey(...e.pointIds))).map(e=>e.pointIds)
  const audit={status:complete?'PLAN_GEOMETRY_EXACT_CANDIDATE':'PLAN_GEOMETRY_INCOMPLETE_OR_UNSAFE',
    complete,gradingReady:false,requestedKnownAreaM2:knownArea,safeRepresentedAreaM2:safeArea,unrepresentedAreaM2:gap,
    rejectedTriangles:rejected,lostBreaklines,source:'plan-only NE polygons; no authored heights, no lesson acceptance'}
  if(requireExact&&!complete){const e=new RangeError('PLAN_COVERAGE_INCOMPLETE: observed TIN cannot cover independent plan without crossing or inventing boundary data');e.code='PLAN_COVERAGE_INCOMPLETE';e.audit=audit;throw e}
  // Never furnish a partly culled triangle list that a caller could mistake
  // for full coverage. On failure expose only diagnostics, not a control mesh.
  return {audit,controlCandidate:complete?{surface:tin.surface,triangles:tin.triangles,
    masks:masks.map(m=>m.ids.map(i=>[m.p[i].n,m.p[i].e]))}:null}
}

// Exact rational profile event parameters. The cut points along an arbitrary
// requested NE path are not new observations/TIN vertices. They are derived
// linear intersections with the measured candidate triangles.
const fracCmp=(a,b)=>bsign(a[0]*b[1]-b[0]*a[1])
function fraction(n,d){
  if(d<0n){n=-n;d=-d}
  must(d>0n,'PROFILE_NUMERIC','invalid profile fraction')
  return [n,d]
}
function fracNumber(f){
  const n=Number(f[0]),d=Number(f[1]),r=n/d
  must(Number.isFinite(r)&&r>=0&&r<=1,'PROFILE_NUMERIC','profile parameter cannot be represented')
  return r
}
function pairCross(a,b,s,t){
  const [ax,ay,bx,by,sx,sy,tx,ty]=exactInts([a.n,a.e,b.n,b.e,s.n,s.e,t.n,t.e])
  return [(bx-ax)*(sy-ay)-(by-ay)*(sx-ax),(bx-ax)*(ty-ay)-(by-ay)*(tx-ax)]
}
function profileClipRange(t,s,e){
  let lo=[0n,1n],hi=[1n,1n]
  for(let i=0;i<3;i++){
    const [a,b]=pairCross(t[i],t[(i+1)%3],s,e)
    if(a<0n&&b<0n)return null
    if(a<0n&&b>=0n){const f=fraction(a,a-b);if(fracCmp(f,lo)>0)lo=f}
    else if(a>=0n&&b<0n){const f=fraction(a,a-b);if(fracCmp(f,hi)<0)hi=f}
    if(fracCmp(lo,hi)>0)return null
  }
  return {lo,hi,t}
}
const containsFrac=(r,f)=>fracCmp(r.lo,f)<=0&&fracCmp(f,r.hi)<=0
function profileHeight(t,s,e,f){
  const [a,b,c]=t,k=fracNumber(f),det=rawCross(a,b,c)
  // Linear interpolation along the source path, not rounded pixel positions.
  const u=(rawCross(a,s,c)*(1-k)+rawCross(a,e,c)*k)/det
  const v=(rawCross(a,b,s)*(1-k)+rawCross(a,b,e)*k)/det
  const h=a.h+u*(b.h-a.h)+v*(c.h-a.h)
  must(Number.isFinite(h)&&Math.min(u,v,1-u-v)>=-1e-8,'PROFILE_NUMERIC','profile sample falls outside measured face')
  return h
}
/**
 * Draft piecewise-linear profile along explicit user-selected [N,E] polyline.
 * Exact triangle/mask intersection ordering; only actual TIN faces interpolate.
 * Mask boundary inclusive (height null), gaps preserved, never zero/extrapolate.
 * Policy optional; if supplied, independent plan-domain audit must be exact.
 * Does not verify that this is the mission-required section or accept PRE.
 */
export function profileObservedTin(input,pathNE,{policy=null}={}){
  must(Array.isArray(pathNE)&&pathNE.length>=2&&pathNE.length<=51&&
    pathNE.every(v=>Array.isArray(v)&&v.length===2&&v.every(finiteCoord)),
    'INVALID_PROFILE_PATH','expected 2…51 finite NE path vertices')
  const built=policy===null?buildObservedTin(input):auditTinRegions(input,policy,{requireExact:true}).controlCandidate
  const ids=new Map(built.surface.map(r=>[r.pointId,r])),tris=built.triangles.map(t=>t.map(id=>ids.get(id)))
  const masks=parsePlanRings(built.masks,'profile mask').flatMap(p=>p.ts)
  const bounds=tris.map(aabb),mb=masks.map(aabb),path=pathNE.map(([n,e])=>({n,e}))
  const intervals=[]
  let chain=0
  for(let index=0;index<path.length-1;index++){
    const s=path[index],e=path[index+1],ln=Math.hypot(e.n-s.n,e.e-s.e)
    must(Number.isFinite(ln)&&ln>0,'INVALID_PROFILE_PATH','zero or invalid segment length')
    const box=aabb([s,e]),rs=[],ms=[]
    for(let i=0;i<tris.length;i++)if(aabbOverlap(box,bounds[i])){const r=profileClipRange(tris[i],s,e);if(r)rs.push(r)}
    for(let i=0;i<masks.length;i++)if(aabbOverlap(box,mb[i])){const r=profileClipRange(masks[i],s,e);if(r)ms.push(r)}
    const events=[[0n,1n],[1n,1n],...[...rs,...ms].flatMap(r=>[r.lo,r.hi])].sort(fracCmp)
      .filter((f,i,v)=>i===0||fracCmp(f,v[i-1])!==0)
    const at=f=>{const x=fracNumber(f);return [s.n+(e.n-s.n)*x,s.e+(e.e-s.e)*x]}
    const masked=f=>ms.some(r=>containsFrac(r,f))
    for(let j=0;j<events.length-1;j++){
      const lo=events[j],hi=events[j+1],l=fracNumber(lo),h=fracNumber(hi)
      must(h>l,'PROFILE_NUMERIC','distinct exact events collapse in numeric display')
      const from=chain+ln*l,to=chain+ln*h
      must(to>from,'PROFILE_NUMERIC','chainage interval collapses')
      const middle=[lo[0]*hi[1]+hi[0]*lo[1],2n*lo[1]*hi[1]]
      const active=rs.filter(r=>containsFrac(r,middle)),inMask=masked(middle)
      const known=!inMask&&active.length>0
      function endpoint(f){
        if(!known||masked(f))return null
        const hs=active.map(r=>profileHeight(r.t,s,e,f))
        must(Math.max(...hs)-Math.min(...hs)<=1e-8,'PROFILE_AMBIGUOUS','adjacent measured faces disagree along profile')
        return hs[0]
      }
      const h0=endpoint(lo),h1=endpoint(hi)
      intervals.push({pathSegment:index,fromChainageM:from,toChainageM:to,fromNE:at(lo),toNE:at(hi),
        interiorStatus:known?'measured-tin-interpolation':inMask?'no-data-mask':'outside-measured-coverage',
        fromHeightM:h0,toHeightM:h1,
        signedSlopePermille:h0===null||h1===null?null:1000*(h1-h0)/(to-from)})
      must(intervals.length<=10000,'PROFILE_LIMIT','too many profile sections; partition explicitly')
    }
    chain+=ln
  }
  const knownOpen=intervals.filter(r=>r.interiorStatus==='measured-tin-interpolation')
    .reduce((v,r)=>v+r.toChainageM-r.fromChainageM,0)
  return {version:'observed-tin-profile-candidate/v1',status:'DRAFT_PROFILE_ONLY',gradingReady:false,
    pathNE:pathNE.map(v=>[...v]),lengthM:chain,knownInteriorLengthM:knownOpen,
    unknownInteriorLengthM:Math.max(0,chain-knownOpen),intervals}
}
