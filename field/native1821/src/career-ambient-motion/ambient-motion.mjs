/**
 * Decorative world motion. Local metres, Z-up, +X forward, CCW yaw (radians).
 * No renderer, storage, timers, sounds, DOM, survey targets or mission writes.
 * A renderer owns the individual meshes and matches them to permanent actor IDs.
 */
export const TIERS = Object.freeze({low: 4, medium: 7, high: 10});
const stages=[5,10,15,20,25,30], shifts=['day','evening','night'], TAU=Math.PI*2;
const kinds=['dozer','truck','worker','crane'];
const p3 = v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const finitePos = v=>Number.isFinite(v)&&v>0;
const cap=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>x-Math.floor(x);
const easing=x=>x*x*(3-2*x);
const mod=(a,b)=>a-b*Math.floor(a/b);
function hash(s){let x=2166136261; for(const c of s)x=Math.imul(x^c.charCodeAt(0),16777619);return x>>>0;}
function checkWorld(w){
  if(!w||!stages.includes(w.floors)||!shifts.includes(w.shift)||!Object.hasOwn(TIERS,w.tier)||typeof w.handover!=='boolean'||(w.handover&&w.floors!==30))throw new RangeError('world: floors=5…30 step 5, shift=day/evening/night, tier=low/medium/high; handover only at 30');
  return {...w};
}
function compileBox(b){
  if(!b||!p3(b.min)||!p3(b.max)||b.min.some((x,i)=>x>b.max[i]))throw new TypeError('zone must have ordered finite min/max');
  return {min:b.min.slice(),max:b.max.slice()};
}
function segmentInBox(a,b,lo,hi){
  let t0=0,t1=1;
  for(let k=0;k<3;k++){
    const d=b[k]-a[k];
    if(Math.abs(d)<1e-10){if(a[k]<lo[k]||a[k]>hi[k])return false;continue;}
    let enter=(lo[k]-a[k])/d,exit=(hi[k]-a[k])/d;
    if(enter>exit)[enter,exit]=[exit,enter];
    t0=Math.max(t0,enter);t1=Math.min(t1,exit);if(t0>t1)return false;
  }
  return true;
}
function compileActor(a){
  if(!a||typeof a.id!=='string'||!a.id||!kinds.includes(a.kind)||!finitePos(a.radius)||!finitePos(a.height)||!finitePos(a.speed)||!Array.isArray(a.points)||!a.points.length||!a.points.every(p3))throw new TypeError('actor: valid id, kind, footprint, height, speed and points required');
  if(!['loop','shuttle','crane'].includes(a.motion)||((a.kind==='crane') !== (a.motion==='crane')))throw new TypeError('actor motion mismatch');
  if(!Array.isArray(a.floors)||!a.floors.length||!a.floors.every(f=>stages.includes(f))||!Array.isArray(a.shifts)||!a.shifts.length||!a.shifts.every(s=>shifts.includes(s)))throw new RangeError('actor stage/shift eligibility');
  const points=a.points.map(v=>v.slice()),lengths=[0];
  if(a.motion==='crane'){
    if(a.heightByFloor!==undefined && (!a.heightByFloor||typeof a.heightByFloor!=='object'||!a.floors.every(f=>finitePos(a.heightByFloor[f])&&a.heightByFloor[f]>=4&&a.heightByFloor[f]<=a.height)))throw new TypeError('crane heightByFloor must be inside reserved height');
    if(points.length!==1||!finitePos(a.arm)||a.radius<a.arm||!Number.isFinite(a.slew)||a.slew<=0||a.slew>Math.PI||a.height<4)throw new TypeError('crane needs fixed anchor, swept radius >= arm, valid height and slew');
  }else{
    if(points.length<2)throw new TypeError('moving actor needs a path');
    if(a.motion==='loop')points.push(points[0].slice());
    for(let i=1;i<points.length;i++){
      let d=Math.hypot(...points[i].map((v,k)=>v-points[i-1][k]));
      if(d<1e-4)throw new RangeError('repeated path point');
      lengths.push(lengths.at(-1)+d);
    }
    if(!Number.isFinite(a.dwell)||a.dwell<0||!finitePos(a.stride)||!finitePos(a.wheelRadius))throw new TypeError('invalid idle time/animation dimensions');
  }
  const sweep=[];
  for(let i=0;i<Math.max(1,points.length-1);i++){
    const u=points[i],v=points[i+1]||u,r=a.radius;
    sweep.push({min:[Math.min(u[0],v[0])-r,Math.min(u[1],v[1])-r,Math.min(u[2],v[2])],
      max:[Math.max(u[0],v[0])+r,Math.max(u[1],v[1])+r,Math.max(u[2],v[2])+a.height]});
  }
  return {...a,heightByFloor:a.heightByFloor?{...a.heightByFloor}:null,points,lengths,sweep,length:lengths.at(-1),floors:[...a.floors],shifts:[...a.shifts]};
}
/** Pad a forbidden volume by full body/swept bounds and test every segment. */
function conflicts(actor,zones,clearance){
  for(const z of zones){
    const r=actor.radius+clearance;
    const lo=[z.min[0]-r,z.min[1]-r,z.min[2]-actor.height-clearance];
    const hi=[z.max[0]+r,z.max[1]+r,z.max[2]+clearance];
    const pts=actor.points;
    if(pts.length===1){if(segmentInBox(pts[0],pts[0],lo,hi))return true;}
    for(let i=1;i<pts.length;i++)if(segmentInBox(pts[i-1],pts[i],lo,hi))return true;
  }
  return false;
}
function where(actor,s,out,reverse){
  s=cap(s,0,actor.length);
  const pts=actor.points,lens=actor.lengths;
  let lo=1,hi=pts.length-1;
  while(lo<hi){const m=(lo+hi)>>1;if(lens[m]<s)lo=m+1;else hi=m;}
  const j=lo,f=(s-lens[j-1])/(lens[j]-lens[j-1]),a=pts[j-1],b=pts[j];
  out.x=a[0]+(b[0]-a[0])*f;out.y=a[1]+(b[1]-a[1])*f;out.z=a[2]+(b[2]-a[2])*f;
  out.yaw=Math.atan2(b[1]-a[1],b[0]-a[0])+(reverse&&actor.kind==='worker'?Math.PI:0);
}
function moving(a,t,out){
  let s,reverse=false,stopped=false,travel,turn=0;
  // Ease out of/into the delivery stops, but turn wheels from actual distance (not time).
  // Cubic ease has peak speed 1.5 times average; speed is the top speed.
  const leg=1.5*a.length/a.speed;
  if(a.motion==='loop'){
    const period=leg+a.dwell,phase=mod(t,period);
    stopped=phase>=leg; s=a.length*easing(cap(phase/leg,0,1));travel=Math.floor(t/period)*a.length+s;
  }else{
    const half=leg+a.dwell,i=Math.floor(t/half),phase=mod(t,half);reverse=(i%2)!==0;
    stopped=phase>=leg;
    const progress=easing(cap(phase/leg,0,1));
    s=a.length*(reverse?1-progress:progress);travel=s;
    if(stopped&&a.kind==='worker'&&a.dwell>0)turn=Math.PI*easing((phase-leg)/a.dwell);
  }
  where(a,s,out,reverse);out.yaw+=turn;
  out.action=stopped?'idle':(reverse&&a.kind==='dozer'?'reverse':a.kind==='worker'?'walk':'travel');
  out.wheelAngle=mod(travel/a.wheelRadius,TAU);out.gait=wrap(travel/a.stride);
  out.travelM=travel;
}
function crane(a,t,out,floors){
  // Decorative slew/trolley/hoist cycle. Full arm swept envelope reserved at configuration time.
  const phase=mod(t,48)/48;
  const swing=easing(cap((phase-.22)/.23,0,1))-easing(cap((phase-.72)/.23,0,1));
  const hoist=easing(cap((phase-.06)/.15,0,1))-easing(cap((phase-.49)/.18,0,1));
  out.x=a.points[0][0];out.y=a.points[0][1];out.z=a.points[0][2];
  out.yaw=a.slew*(swing-.5);
  out.trolleyM=a.arm*(.36+.44*swing);
  out.mastHeightM=a.heightByFloor?.[floors]??a.height;
  out.hookHeightM=out.mastHeightM*(.18+.72*hoist);
  out.action=phase<.06||phase>.95?'idle':phase<.22?'hoist':phase<.45?'slew':phase<.67?'lower':phase<.72?'idle':'return';
}
export function createAmbientMotion({
  actors, forbiddenZones=[], clearance=.35, seed='site',
  world={floors:5,shift:'day',tier:'medium',handover:false}, timeSeconds=0
}={}){
  if(!Array.isArray(actors)||actors.length>256)throw new TypeError('expected <=256 actor definitions');
  if(!Number.isFinite(clearance)||clearance<0)throw new RangeError('clearance >=0');
  if(!Number.isFinite(timeSeconds)||timeSeconds<0||timeSeconds>1e9)throw new RangeError('invalid initial time');
  if(!Array.isArray(forbiddenZones))throw new TypeError('zones');
  let current=checkWorld(world),pending=null,zones=forbiddenZones.map(compileBox);
  let t=timeSeconds,paused=false,measurement=false,reduced=false,disposed=false;
  const defs=actors.map(compileActor),ids=new Set(defs.map(a=>a.id));
  if(ids.size!==defs.length)throw new TypeError('duplicate actor id');
  const phases=defs.map(a=>(hash(String(seed)+'|'+a.id)%65521)/65521*137);
  const slots=Object.freeze(defs.map(a=>Object.seal({
    id:a.id,kind:a.kind,visible:false,reason:'inactive',action:'idle',x:0,y:0,z:0,yaw:0,
    wheelAngle:0,gait:0,travelM:0,trolleyM:0,mastHeightM:0,hookHeightM:0,lights:false,animated:false,decorative:true
  })));
  const allowed=new Uint8Array(defs.length),why=Array(defs.length);
  function rebuild(){
    let count=0;const reserved=[];
    for(let i=0;i<defs.length;i++){
      const a=defs[i];let reason='';
      if(!a.floors.includes(current.floors)||!a.shifts.includes(current.shift)||(current.handover&&!a.atHandover)) reason='stage-shift';
      else if(conflicts(a,zones,clearance))reason='protected-zone';
      else if(count>=TIERS[current.tier])reason='tier-cap';
      else if(conflicts(a,reserved,clearance))reason='shared-space';
      else {count++;for(const b of a.sweep)reserved.push(b);}
      allowed[i]=!reason;why[i]=reason;
    }
  }
  function render(){
    for(let i=0;i<slots.length;i++){
      const a=defs[i],s=slots[i];
      s.visible=!disposed&&!measurement&&!!allowed[i];
      s.animated=s.visible&&!paused&&!reduced;
      s.reason=disposed?'disposed':measurement?'measurement':why[i];
      if(!s.visible){s.lights=false;continue;}
      // Hidden renderers may reuse the same pooled object. Every field used by
      // its permanent kind is overwritten when it becomes visible.
      s.lights=current.shift!=='day'&&a.kind!=='worker';
      const local=t+phases[i];
      if(a.kind==='crane')crane(a,local,s,current.floors);else moving(a,local,s);
      if(reduced)s.action='idle';
    }
    return slots;
  }
  function assertLive(){if(disposed)throw new Error('disposed ambient motion');}
  rebuild();render();
  return Object.freeze({
    slots,
    /** Delta is seconds; monotonic caller clock. Paused/measurement time is not accumulated. */
    advance(dt){
      assertLive();if(!Number.isFinite(dt)||dt<0||dt>1e9||dt+t>1e9)throw new RangeError('invalid delta seconds');
      if(!paused&&!measurement&&!reduced)t+=dt;
      return render();
    },
    setPaused(v){assertLive();paused=!!v;return render();},
    setReducedMotion(v){assertLive();reduced=!!v;return render();},
    setWorld(w){assertLive();w=checkWorld(w);if(measurement)pending=w;else{current=w;rebuild();}return render();},
    setMeasurement(v){
      assertLive();measurement=!!v;
      if(!measurement&&pending){current=pending;pending=null;rebuild();}
      return render();
    },
    /** Replace authored site exclusion zones after geometry changes; no per-frame intersection cost. */
    setForbiddenZones(list){
      assertLive();if(!Array.isArray(list))throw new TypeError('zones');zones=list.map(compileBox);rebuild();return render();
    },
    /** Fresh conservative boxes of potentially visible actors; ask only when planning a flight.
     * Full routes are reserved even when a mesh is briefly paused or hidden in the eyepiece. */
    cameraObstacles(){
      if(disposed)return [];
      const out=[];
      for(let i=0;i<defs.length;i++) if(allowed[i]){
        const bounds=defs[i].sweep;
        out.push({id:defs[i].id,
          min:[0,1,2].map(k=>bounds.reduce((m,b)=>Math.min(m,b.min[k]),Infinity)),
          max:[0,1,2].map(k=>bounds.reduce((m,b)=>Math.max(m,b.max[k]),-Infinity))});
      }
      return out;
    },
    get timeSeconds(){return t;},get world(){return {...current};},
    get isPaused(){return paused;},get isMeasuring(){return measurement;},
    dispose(){disposed=true;render();}
  });
}
