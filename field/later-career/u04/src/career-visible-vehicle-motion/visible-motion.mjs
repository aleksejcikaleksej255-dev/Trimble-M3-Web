/** Actual stage-5 visible scene traffic adapter. No survey/gameplay or visibility-scoring writes. */
import {createAmbientMotion} from '../career-ambient-motion/ambient-motion.mjs';
import {vehiclePose} from '/Trimble-M3-Web/field/tools/career-visible-vehicles/vehicle-pose.mjs';
import {STAGE5_LAYOUT} from './stage5-layout.mjs';

const EPS=1e-6,CLEARANCE=.35;
const copy=v=>JSON.parse(JSON.stringify(v));
const movingIDs=['dozer-01','delivery-01','crane-main'];
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const same3=(a,b)=>finite3(a)&&finite3(b)&&a.every((v,i)=>Math.abs(v-b[i])<EPS);
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const pairToBox=b=>({min:b[0].slice(),max:b[1].slice()});
const intersects=(a,b)=>a.min.every((v,i)=>v<=b.max[i]&&a.max[i]>=b.min[i]);
const inside=(a,b)=>a.min.every((v,i)=>v>=b.min[i]&&a.max[i]<=b.max[i]);
const finiteBox=b=>b&&finite3(b.min)&&finite3(b.max)&&b.min.every((v,i)=>v<=b.max[i]);
const wrap=(v,m)=>v-m*Math.floor(v/m);
const phaseOffset=(seed,id)=>{
 // Phase formula from the existing ambient-motion module, used only to align the first
 // display to the authored start. The moving coordinates themselves always come from it.
 let h=2166136261;for(const c of String(seed)+'|'+id)h=Math.imul(h^c.charCodeAt(0),16777619);
 return ((h>>>0)%65521)/65521*137;
};
const layoutNodes=new Map(STAGE5_LAYOUT.nodes.map(x=>[x.id,x]));
const findAsset=id=>STAGE5_LAYOUT.vehicleAssets.find(a=>a.id===id);
export function verifyStage5Manifest(m){
 if(!m||m.schema!=='geolab.visible-site/v1'||m.units!=='m'||m.stage!==5||!Array.isArray(m.nodes)||m.nodes.length!==STAGE5_LAYOUT.nodes.length)
  throw new Error('Unsupported or changed stage-5 manifest; keep static placement');
 if(!same3(m.siteExtent?.min,STAGE5_LAYOUT.siteExtent.min)||!same3(m.siteExtent?.max,STAGE5_LAYOUT.siteExtent.max))
  throw new Error('Changed site extent; authored motion review required');
 const seen=new Set();
 for(const n of m.nodes){
  const b=layoutNodes.get(n.id);
  if(!b||seen.has(n.id)||n.file!==b.file||!same3(n.position,b.position)||!same3(n.rotation,b.rotation)||!same3(n.scale,b.scale))
   throw new Error('Changed or unknown placement '+n.id+'; disable live vehicle motion');
  seen.add(n.id);
 }
 return true;
}
function sweep(points,r,h,pad=CLEARANCE){
 return {min:[Math.min(...points.map(p=>p[0]))-r-pad,Math.min(...points.map(p=>p[1]))-r-pad,Math.min(...points.map(p=>p[2]))-pad],
  max:[Math.max(...points.map(p=>p[0]))+r+pad,Math.max(...points.map(p=>p[1]))+r+pad,Math.max(...points.map(p=>p[2]))+h+pad]};
}
const routeData=()=>{
 const dozer=layoutNodes.get('dozer-01'),truck=layoutNodes.get('delivery-01'),crane=layoutNodes.get('crane-main');
 const ground=[
 {id:dozer.id,model:'bulldozer',kind:'dozer',points:[dozer.position.slice(),[-58,43,0]],speed:1.15,dwell:5,wheelRadius:.38,
  lane:{min:[-63,-10,-1],max:[-54,137,8]}},
 {id:truck.id,model:'delivery-truck',kind:'truck',points:[truck.position.slice(),[72,-15,0]],speed:2.2,dwell:6,wheelRadius:.52,
  lane:{min:[-63,-20,-1],max:[155,-10,8]}}
 ];
 for(const a of ground){
  const g=findAsset(a.model);a.radius=Math.ceil(g.restHorizontalRadiusM*100)/100;a.height=g.nominalHeightM;
  a.swept=sweep(a.points,a.radius,a.height);
 }
 const tower=layoutNodes.get('tower-stage5').boundsENU;
 const ca=findAsset('tower-crane'),mast=ca.rig.nominalSlewHeightM;
 const c={id:crane.id,model:'tower-crane',kind:'crane',points:[crane.position.slice()],radius:30.1,height:ca.nominalHeightM,mastHeight:mast,arm:30,slew:.85,
   minHookHeightM:tower[1][2]+3,towerRoofM:tower[1][2],nominalSlewY:crane.rotation[2]};
 c.fullSweep=sweep(c.points,c.radius,c.height);
 c.mastBase=sweep(c.points,2.7,c.height);
 // Above-ground boom/counterjib/cable/hook only: lowest part of hook hangs <0.5 m below its pivot.
 c.upperSweep={min:[c.fullSweep.min[0],c.fullSweep.min[1],c.minHookHeightM-.55-CLEARANCE],
  max:c.fullSweep.max.slice()};
 return {ground,crane:c};
};

export function proveStage5Routes(manifest,{additionalForbiddenZones=[]}={}){
 verifyStage5Manifest(manifest);
 if(!Array.isArray(additionalForbiddenZones)||!additionalForbiddenZones.every(finiteBox))throw new Error('Invalid additional protected boxes');
 const corridor=pairToBox(STAGE5_LAYOUT.protectedCorridor);
 // Terrain ground/roads and far context intentionally exempt (terrain authored land from exact source).
 // Known non-ground terrain structures nearest the lanes additionally reserved by bounds from its generator.
 const fixed=STAGE5_LAYOUT.nodes.filter(n=>!movingIDs.includes(n.id)&&!['terrain-stage5','distant-context'].includes(n.id))
  .map(n=>({id:n.id,...pairToBox(n.boundsENU)}));
 const terrainKeepouts=[
  {id:'south perimeter fence',min:[-51.2,-23.2,0],max:[156.2,-22.8,2.1]},
  {id:'west fence',min:[-85.2,-23,0],max:[-84.8,145,2.1]},
  {id:'nearest west stockpile',min:[-53.8,5.7,0],max:[-42.2,14.3,1.9]},
  {id:'second west stockpile',min:[-50.4,23.1,0],max:[-39.6,30.9,1.4]},
  {id:'west utility cabins',min:[-81,77,0],max:[-63,100,3.8]},
  {id:'excavation',min:[110.6,94,0],max:[147,132,4]},
  // Broader allowed decorative worker movement; not user/player or survey geometry.
  {id:'cabin worker area',min:[-75,59,0],max:[-62,75,3]},
  {id:'stock worker area',min:[37,11,0],max:[60,30,3]}
 ];
 const obstacles=[{id:'survey visual corridor',...corridor},...fixed,...terrainKeepouts,...additionalForbiddenZones.map((b,i)=>({id:'extra-'+i,...b}))];
 const {ground,crane}=routeData();
 for(const a of ground){
  if(!inside(a.swept,a.lane))throw new Error('Route leaves lane '+a.id);
  for(const z of obstacles)if(intersects(a.swept,z))throw new Error('Ground route '+a.id+' intersects '+z.id);
 }
 if(intersects(ground[0].swept,ground[1].swept))throw new Error('Ground vehicle lane overlap');
 // Crane's entire horizontal sweep is east of the reserved optical corridor.
 if(intersects(crane.fullSweep,corridor))throw new Error('Crane sweep enters guarded corridor');
 // Limit the fixed base/mast separately from the safe upper sweep; treating the whole
 // crane radius as a ground cylinder would incorrectly forbid the authored overflight.
 for(const z of obstacles){
  if(intersects(crane.mastBase,z)||intersects(crane.upperSweep,z))throw new Error('Crane base/upper sweep intersects '+z.id);
 }
 for(const a of ground){
  if(intersects(crane.mastBase,a.swept)||intersects(crane.upperSweep,a.swept))throw new Error('Crane intersects traffic');
 }
 if(crane.minHookHeightM>=crane.mastHeight-.8)throw new Error('Not enough vertical hoist clearance');
 return {verified:true,scope:'stage5 visible-site geometry envelopes only',protectedCorridor:corridor,clearanceM:CLEARANCE,
  ground:ground.map(a=>({id:a.id,points:a.points,radius:a.radius,height:a.height,lane:a.lane,swept:a.swept})),
  crane:{id:crane.id,base:crane.mastBase,upperSweep:crane.upperSweep,fullSweep:crane.fullSweep,minHookHeightM:crane.minHookHeightM,towerRoofM:crane.towerRoofM},
  obstacleCount:obstacles.length,vehicleAssets:copy(STAGE5_LAYOUT.vehicleAssets)};
}
function actorDefinition(a){
 const def={...a,motion:a.kind==='crane'?'crane':'shuttle',speed:a.speed??1, floors:[5],shifts:['day','evening','night'],heightByFloor:a.kind==='crane'?{5:a.mastHeight}:undefined,
  stride:1,atHandover:false};
 return def;
}
function phaseAlign(a,seed){
 const off=phaseOffset(seed,a.id);
 if(a.kind==='crane'){
  // solve smoothstep so trolley initially at 18 m, exactly the imported attachment.
  const goal=(18/30-.36)/.44;let lo=0,hi=1;
  for(let i=0;i<32;i++){const m=(lo+hi)/2;if(m*m*(3-2*m)<goal)lo=m;else hi=m;}
  const phase=48*(.22+.23*(lo+hi)/2);
  return wrap(phase-off,48);
 }
 const leg=1.5*Math.hypot(...a.points[1].map((v,i)=>v-a.points[0][i]))/a.speed;
 return wrap(-off,2*(leg+a.dwell));
}
function makeRecord(a,slot,initialSlew,transform,previousTravel,active){
 const isCrane=a.kind==='crane';
 const p=vehiclePose(a.model,isCrane?{...slot,yaw:slot.yaw-initialSlew,hookHeightM:Math.max(slot.hookHeightM,a.minHookHeightM)}:slot);
 const heading=isCrane?transform.rotation[2]:slot.yaw;
 const position=isCrane?transform.position.slice():[slot.x,slot.y,slot.z];
 return {id:a.id,model:a.model,position,rotation:[0,0,heading],scale:transform.scale.slice(),visible:true,
  nodePatches:p.nodes,animated:!!active,action:!active?'idle':!isCrane&&slot.travelM<previousTravel-1e-9?'reverse':slot.action,
  ...(isCrane?{hookHeightM:p.hookHeightM,mastSectionCount:p.mastSectionCount,trolleyM:p.nodes.trolley.translation[0]}:{wheelAngle:slot.wheelAngle})};
}
export function createVisibleVehicleMotion({manifest,seed='visible-stage5',enabled=true,reducedMotion=false,additionalForbiddenZones=[]}={}){
 const proof=proveStage5Routes(manifest,{additionalForbiddenZones});
 const {ground,crane}=routeData();
 const all=[...ground,crane];const instances=new Map(manifest.nodes.map(n=>[n.id,copy(n)]));const seeds=String(seed);
 const world={floors:5,shift:'day',tier:'high',handover:false};
 const engines=all.map(a=>createAmbientMotion({actors:[actorDefinition(a)],world,seed:seeds,timeSeconds:phaseAlign(a,seeds),
   forbiddenZones:[proof.protectedCorridor,...additionalForbiddenZones]}));
 if(engines.some(e=>!e.slots[0].visible))throw new Error('Ambient module rejected proven route');
 const initialSlew=engines[2].slots[0].yaw;
 // Assert API phase formula still agrees with current module. No hidden first-frame jump.
 for(let i=0;i<2;i++)if(!same3([engines[i].slots[0].x,engines[i].slots[0].y,engines[i].slots[0].z],all[i].points[0]))
  throw new Error('Ambient phase alignment changed; revalidate before motion');
 if(Math.abs(engines[2].slots[0].trolleyM-18)>1e-4)throw new Error('Ambient crane phase alignment changed');
 let on=!!enabled,paused=false,reduced=!!reducedMotion,measurement=false,disposed=false,t=0;
 let previousTravel=engines.map(e=>e.slots[0].travelM),records=[],appliedPaused=null;
 const active=()=>on&&!paused&&!reduced&&!measurement&&!disposed;
 function synchronize(){
  const blocked=!active();
  if(appliedPaused!==blocked){for(const e of engines)e.setPaused(blocked);appliedPaused=blocked;}
  records=all.map((a,i)=>makeRecord(a,engines[i].slots[0],initialSlew,instances.get(a.id),previousTravel[i],active()));
  previousTravel=engines.map(e=>e.slots[0].travelM);
  return copy(records);
 }
 function checkAlive(){if(disposed)throw new Error('disposed live vehicle motion');}
 synchronize();
 return Object.freeze({
  advance(dt){
   checkAlive();if(!Number.isFinite(dt)||dt<0||dt>1e6||t+dt>1e8)throw new RangeError('invalid visible delta');
   if(active()){t+=dt;for(const e of engines)e.advance(dt);}
   return synchronize();
  },
  snapshots(){return copy(records);},
  setEnabled(v){checkAlive();on=!!v;return synchronize();},
  setPaused(v){checkAlive();paused=!!v;return synchronize();},
  setReducedMotion(v){checkAlive();reduced=!!v;return synchronize();},
  setMeasurement(v){checkAlive();measurement=!!v;return synchronize();},
  diagnostics(){return {...copy(proof),active:active(),timeSeconds:t};},
  cameraObstacles(){
   if(disposed)return [];
   return copy([...proof.ground.map(a=>({id:a.id,...a.swept})),
    {id:'crane-main-mast',...proof.crane.base},{id:'crane-main-upper',...proof.crane.upperSweep}]);
  },
  get active(){return active();},get timeSeconds(){return t;},
  dispose(){disposed=true;for(const e of engines)e.dispose();records=[];}
 });
}
