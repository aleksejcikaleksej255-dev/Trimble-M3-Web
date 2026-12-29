/**
 * GeoLab · independent cinematic route planner for the eventual 3D scene.
 * Metres in site coordinates: X/Y horizontal, Z up. No surveying state changes.
 * Scene supplies real camera anchors, target and current obstacle volumes.
 */
const finite = n => typeof n === 'number' && Number.isFinite(n);
const vec = v => Array.isArray(v) && v.length === 3 && v.every(finite);
const clone = v => v.slice();
const lerp = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
const dist = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
const smooth = t => t*t*(3-2*t);
const hash = str => {
  let n=2166136261;
  for (const c of str) n=Math.imul(n^c.charCodeAt(0),16777619);
  return n>>>0;
};
function checkPose(p,name) {
  if (!p || !vec(p.position) || !vec(p.lookAt) || dist(p.position,p.lookAt)<1e-5)
    throw new TypeError(name+' must contain distinct finite position and lookAt vectors');
  return {position:clone(p.position),lookAt:clone(p.lookAt)};
}
export function normalizeObstacles(input,clearance=1.5) {
  if (!Array.isArray(input)||!finite(clearance)||clearance<0)
    throw new TypeError('Invalid obstacles or clearance');
  return input.map((b,i)=>{
    if (!b||!vec(b.min)||!vec(b.max)||b.min.some((v,j)=>v>b.max[j]))
      throw new TypeError('Invalid obstacle '+i);
    return {min:b.min.map(v=>v-clearance),max:b.max.map(v=>v+clearance)};
  });
}
/** Exact closed-segment intersection with an expanded AABB (slab clipping). */
export function intersectsBox(a,b,box) {
  let lo=0,hi=1;
  for(let i=0;i<3;i++){
    const d=b[i]-a[i];
    if(Math.abs(d)<1e-10){
      if(a[i]<box.min[i]||a[i]>box.max[i])return false;
      continue;
    }
    let t0=(box.min[i]-a[i])/d,t1=(box.max[i]-a[i])/d;
    if(t0>t1)[t0,t1]=[t1,t0];
    lo=Math.max(lo,t0);hi=Math.min(hi,t1);
    if(lo>hi)return false;
  }
  return true;
}
const clear = (a,b,boxes) => !boxes.some(box=>intersectsBox(a,b,box));
function unique(points){
  const out=[];
  for(const p of points) if(!out.length||dist(p,out.at(-1))>1e-6)out.push(clone(p));
  return out;
}
/** Sample rounded corners. Every rendered chord is subsequently checked exactly. */
function round(points,boxes){
  const out=[clone(points[0])];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    let radius=Math.min(9,dist(a,b)*.24,dist(b,c)*.24);
    let arc=null;
    for(let n=0;n<6&&radius>.03;n++,radius/=2){
      const inP=lerp(b,a,radius/dist(b,a)),outP=lerp(b,c,radius/dist(b,c));
      const q=Array.from({length:13},(_,j)=>{
        const t=j/12;return lerp(lerp(inP,b,t),lerp(b,outP,t),t);
      });
      if(clear(out.at(-1),q[0],boxes)&&q.every((p,j)=>j===0||clear(q[j-1],p,boxes))){
        arc=q;break;
      }
    }
    out.push(...(arc||[clone(b)]));
  }
  out.push(clone(points.at(-1)));
  const cleaned=unique(out);
  return cleaned.every((p,i)=>!i||clear(cleaned[i-1],p,boxes))?cleaned:null;
}
function makeArc(points) {
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+dist(points[i-1],points[i]));
  return {points,lengths,length:lengths.at(-1)};
}
function cut(start,end,reason,targetId) {
  return {kind:'cut',variant:'cut',reason,start,end,targetId,durationMs:0,points:[start.position,end.position],lengths:[0,0],length:0};
}
/**
 * Plan a safe decorative camera route, not a physical walking route.
 * Coordinates are camera anchors supplied by the actual scene, NEVER from
 * SVG pixels, hidden survey targets, or assumed instrument coordinates.
 * The route is selected once using a stage key + persistent visit counter.
 * If there are no safe curves or access is inside a solid bounding volume,
 * return a fade/cut; the caller must use the exact end pose, never tunnel.
 */
export function planFlight({from,to,obstacles=[],focus,stageKey='',projectSeed='',visitIndex=0,previousVariant='',reducedMotion=false,instant=false,clearance=1.5,maxHeight=Infinity}={}) {
  const start=checkPose(from,'from'),end=checkPose(to,'to');
  if(typeof to.id!=='string'||!to.id)throw new TypeError('to.id required');
  if (!Number.isSafeInteger(visitIndex)||visitIndex<0)throw new TypeError('visitIndex must be a nonnegative integer');
  if ((!finite(maxHeight)&&maxHeight!==Infinity)||maxHeight<Math.max(start.position[2],end.position[2]))
    throw new TypeError('maxHeight below station anchors');
  if(focus!=null&&!vec(focus))throw new TypeError('Invalid scene focus');
  const boxes=normalizeObstacles(obstacles,clearance);
  if(reducedMotion||instant)return cut(start,end,'motion-preference',to.id);
  if(dist(start.position,end.position)<0.05)return cut(start,end,'same-anchor',to.id);
  const a=start.position,b=end.position;
  if(!clear(a,a,boxes)||!clear(b,b,boxes))return cut(start,end,'blocked-anchor',to.id);
  const min=[0,1].map(i=>Math.min(a[i],b[i],...boxes.map(o=>o.min[i])));
  const max=[0,1].map(i=>Math.max(a[i],b[i],...boxes.map(o=>o.max[i])));
  const mid=min.map((v,i)=>(v+max[i])/2);
  const extent=Math.max(max[0]-min[0],max[1]-min[1],20);
  const pad=clamp(extent*.08,6,20);
  const low=Math.max(a[2],b[2])+Math.min(14,Math.max(4,Math.abs(a[2]-b[2])*.1+4));
  const high=Math.max(low,...boxes.map(o=>o.max[2]+6));
  const candidates=[];
  function add(name,waypoints){
    const points=unique([a,...waypoints,b]);
    if(points.some(p=>p[2]>maxHeight)||!points.every((p,i)=>!i||clear(points[i-1],p,boxes)))return;
    const sampled=round(points,boxes);
    if(!sampled)return;
    const arc=makeArc(sampled);
    if(arc.length<.05)return;
    // Keep distinct routes only; avoid needlessly long detours when a shorter safe route exists.
    if(!candidates.some(c=>c.points.length===arc.points.length&&c.points.every((p,i)=>dist(p,arc.points[i])<.001)))
      candidates.push({variant:name,...arc});
  }
  const routeAt=(z,name)=>{
    const up=[a[0],a[1],z],down=[b[0],b[1],z];
    add(name+'-direct',[up,down]);
    const east=max[0]+pad,west=min[0]-pad,north=max[1]+pad,south=min[1]-pad;
    const corner=[[west,north,z],[east,north,z],[east,south,z],[west,south,z]];
    const side=[[mid[0],north,z],[east,mid[1],z],[mid[0],south,z],[west,mid[1],z]];
    const names=['north','east','south','west'];
    // Try either adjacent corner and edge as alternate views, not arbitrary random motion.
    for(let i=0;i<4;i++){
      add(name+'-'+names[i],[up,side[i],down]);
      add(name+'-corner-'+i,[up,corner[i],down]);
      add(name+'-edge-'+i,[up,corner[i],corner[(i+1)%4],down]);
      add(name+'-edge-reverse-'+i,[up,corner[(i+1)%4],corner[i],down]);
    }
  };
  if(low<=maxHeight)routeAt(low,'low');
  if(high>low+.01&&high<=maxHeight)routeAt(high,'high');
  if(!candidates.length&&clear(a,b,boxes))add('direct',[]);
  if(!candidates.length)return cut(start,end,'no-clear-route',to.id);
  const shortest=Math.min(...candidates.map(c=>c.length));
  let routes=candidates.filter(c=>c.length<=Math.max(shortest*2.35,shortest+35));
  // Stable ordering, cycling avoids returning the same route when possible.
  const key=String(projectSeed)+'|'+String(stageKey)+'|'+String(from.id)+'|'+to.id;
  routes.sort((x,y)=>hash(key+'|'+x.variant)-hash(key+'|'+y.variant)||x.variant.localeCompare(y.variant));
  let selected=routes[visitIndex%routes.length];
  if(routes.length>1&&selected.variant===previousVariant)selected=routes[(visitIndex+1)%routes.length];
  const durationMs=Math.round(clamp(1800+selected.length*16,2500,6500));
  return {kind:'flight',reason:null,targetId:to.id,start,end,focus:focus?clone(focus):null,...selected,durationMs,variantCount:routes.length};
}
/** Interpolate by arc length. Camera renderer must use these exact line segments. */
export function sampleFlight(plan,t) {
  if(!plan||!finite(t))throw new TypeError('Invalid route sampling');
  t=clamp(t,0,1);
  if(plan.kind==='cut'||t===1)return {position:clone(plan.end.position),lookAt:clone(plan.end.lookAt)};
  if(t===0)return {position:clone(plan.start.position),lookAt:clone(plan.start.lookAt)};
  const target=plan.length*smooth(t);
  let lo=1,hi=plan.lengths.length-1;
  while(lo<hi){const m=(lo+hi)>>1;if(plan.lengths[m]<target)lo=m+1;else hi=m;}
  const i=lo,ratio=(target-plan.lengths[i-1])/(plan.lengths[i]-plan.lengths[i-1]||1);
  const position=lerp(plan.points[i-1],plan.points[i],ratio);
  // Start/end orientations supplied by scene; the focal point is decorative only.
  const fallback=lerp(plan.start.lookAt,plan.end.lookAt,t);
  let lookAt=fallback;
  if(plan.focus){
    const weight=smooth(clamp(Math.min(t,1-t)/.22,0,1));
    lookAt=lerp(fallback,plan.focus,weight);
  }
  if(dist(position,lookAt)<.5){
    const direction=plan.end.lookAt.map((v,j)=>v-plan.end.position[j]);
    const n=Math.hypot(...direction);
    lookAt=position.map((v,j)=>v+direction[j]/n);
  }
  return {position,lookAt};
}
/** Optional clock adapter. Only onArrive may commit station selection, exactly once.
 * cancel() never commits; skip() snaps to the same final pose and commits once.
 */
export function playFlight(plan,{onPose,onArrive=()=>{},onCancel=()=>{},requestFrame=cb=>requestAnimationFrame(cb),cancelFrame=id=>cancelAnimationFrame(id)}={}){
  if(typeof onPose!=='function')throw new TypeError('onPose required');
  let done=false,frame=null,first=null;
  const finish=()=>{
    if(done)return;done=true;
    if(frame!=null)cancelFrame(frame);
    frame=null;onPose(sampleFlight(plan,1));onArrive(plan.targetId);
  };
  const cancel=()=>{
    if(done)return;done=true;
    if(frame!=null)cancelFrame(frame);
    frame=null;onCancel();
  };
  function tick(stamp){
    if(done)return;
    if(first==null)first=stamp;
    const t=clamp((stamp-first)/Math.max(1,plan.durationMs),0,1);
    if(t>=1){finish();return;}
    onPose(sampleFlight(plan,t));
    if(!done)frame=requestFrame(tick);
  }
  if(plan.kind==='cut')finish();
  else{onPose(sampleFlight(plan,0));frame=requestFrame(tick);}
  return {skip:finish,cancel,get active(){return !done;}};
}
