/**
 * GeoLab · environment look controller. No renderer, storage, timer, global
 * listeners, surveying data or grading. Shared local metres: X/Y plan, Z up.
 */
export const LIGHTING_VERSION = 1;
export const SHIFTS = Object.freeze(['day', 'evening', 'night']);
export const QUALITY = Object.freeze(['low', 'medium', 'high']);
const frozen = obj => { if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) { Object.values(obj).forEach(frozen); Object.freeze(obj); } return obj; };
const rgb = h => [0,2,4].map(i=>{const x=parseInt(h.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
export const HUD = frozen({ background:'#15232e',text:'#f7fafb',muted:'#b6c8d3',focus:'#89def0',warning:'#ffce82' });
const state=(sky,horizon,ground,ambient,sunColor,sunPower,az,el,work,windows,beacons,haze)=>frozen({
 sky:rgb(sky),horizon:rgb(horizon),ground:rgb(ground),ambient,sunColor:rgb(sunColor),
 sunPower,az,el,work,windows,beacons,haze
});
// Sky/horizon/ground/sun colours are linear RGB; strengths artistic relative
// units, NOT illuminance, range, accuracy, exposure compensation or survey data.
const LOOKS = frozen({
 day:state('709dcc','c6d6d9','807e74',.74,'fff0d6',2.4,140,51,.10,.03,.20,.10),
 evening:state('525c86','e8ab85','726b71',.47,'ffd2a3',.83,247,11,.82,.39,.66,.16),
 night:state('152743','485369','494e5a',.26,'cedaff',0,275,-19,1,.80,.92,.13)
});
const BUDGET = frozen({
 low:{extraLights:0,optionalShadows:0,bloom:false},medium:{extraLights:2,optionalShadows:0,bloom:false},
 high:{extraLights:6,optionalShadows:1,bloom:true}
});
const nonnegative=(n,field)=>{if(!Number.isFinite(n)||n<0)throw RangeError('Invalid '+field);return n;};
const key=(v,k)=>{if(typeof v!=='string'||!v.trim()||v.length>150)throw TypeError('Invalid '+k);return v;};
const choice=(s,arr,k)=>{if(!arr.includes(s))throw RangeError('Unknown '+k);return s;};
const v3=(v,k)=>{if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw TypeError('Invalid '+k);return v.slice();};
const unit=a=>{const n=Math.hypot(...a);if(n<1e-8||!Number.isFinite(n))throw RangeError('Degenerate direction');return a.map(v=>v/n);};
const mix=(a,b,t)=>Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*t):a+(b-a)*t;
const rad=Math.PI/180;
function blend(a,b,t){
  const out={};for(const k of Object.keys(a))out[k]=mix(a[k],b[k],t);
  // Respect shortest angular route if future authored presets cross north.
  const delta=((b.az-a.az+540)%360)-180;out.az=(a.az+delta*t+360)%360;
  return out;
}
function lightRig(raw){
 if(!raw||!Array.isArray(raw.lights)||raw.lights.length>128)throw TypeError('Expected local lighting rig (max 128 fixtures)');
 const ids=new Set();
 const fixtures=raw.lights.map(obj=>{
   const id=key(obj?.id,'fixture id');
   if(ids.has(id))throw RangeError('Duplicate fixture '+id);ids.add(id);
   const role=choice(obj.role,['work','edge','passage','facade','beacon','window'],'fixture role');
   const position=v3(obj.position,'fixture position');
   const isSpot=['work','edge','passage','facade'].includes(role);
   let direction=null,reach=null,cone=null;
   if(isSpot){
     direction=unit(v3(obj.direction,'fixture direction'));
     reach=nonnegative(obj.reachM,'visual cone reach');if(reach<=0)throw RangeError('Zero visual cone reach');
     cone=nonnegative(obj.halfAngleDeg,'cone half-angle');if(cone<=0||cone>=89)throw RangeError('Invalid cone angle');
   }
   const colour=obj.colorSRGB??(role==='beacon'?'ec7563':'ffd8ad');if(!/^[a-f0-9]{6}$/i.test(colour))throw TypeError('Invalid fixture color');
   const strength=nonnegative(obj.strength??1,'fixture strength');
   if(strength===0&&['work','edge','passage'].includes(role))throw RangeError('Critical fixture is unlit');
   const priority=nonnegative(obj.priority??0,'fixture priority');
   return {id,role,position,direction,reachM:reach,halfAngleDeg:cone,color:rgb(colour),strength,priority};
 });
 fixtures.sort((a,b)=>a.priority===b.priority?(a.id<b.id?-1:a.id>b.id?1:0):b.priority-a.priority);
 return frozen({id:key(raw.id,'rig id'),revision:key(raw.revision,'rig revision'),lights:fixtures});
}
const bindings=['attemptId','stageRevision','geometryRevision','visibilityRevision','weatherRevision','rigId','rigRevision','shift'];
function binding(raw){
 if(!raw||typeof raw!=='object')throw TypeError('Expected attempt binding');
 const out={version:LIGHTING_VERSION};
 for(const k of bindings)out[k]=k==='shift'?choice(raw[k],SHIFTS,k):key(raw[k],k);
 return frozen(out);
}
function sameBinding(a,b){return bindings.every(k=>a[k]===b[k]);}
function canonicalVisual(s,q,rig){
 const az=s.az*rad,el=s.el*rad;
 const sunDirection=unit([Math.cos(el)*Math.sin(az),Math.cos(el)*Math.cos(az),Math.sin(el)]);
 let remaining=BUDGET[q].extraLights;
 const fixtures=rig.lights.map(item=>{
  const critical=['work','edge','passage'].includes(item.role);
  const marker=['beacon','window'].includes(item.role);
  let realization=critical?'required-spot':marker?'emissive':'emissive-only';
  if(!critical&&!marker&&remaining>0){realization='optional-spot';remaining--;}
  const gain=item.role==='window'?s.windows:item.role==='beacon'?s.beacons:s.work;
  return {...item,power:item.strength*gain,realization,critical};
 });
 return frozen({colorSpace:'linear-srgb', axes:'local-XYZ-Z-up',sky:[...s.sky],horizon:[...s.horizon],ground:[...s.ground],
  // The sun must not emit from below the horizon during a transition.
  ambient:s.ambient,sun:{color:[...s.sunColor],power:s.sunPower*Math.min(1,Math.max(0,s.el)/4),directionToSource:sunDirection},
  hazeArtistic:s.haze,fixtures,quality:q,decorativeBudget:BUDGET[q],hud:HUD});
}
export function createShiftLighting({rig,shift='day',quality='medium',reducedMotion=false}={}){
 let scene=lightRig(rig),target=choice(shift,SHIFTS,'shift'),tier=choice(quality,QUALITY,'quality');
 let look=LOOKS[target],motion=Boolean(reducedMotion),transition=null,attempt=null,cached=null;
 const dirty=()=>{cached=null;};
 const requireRig=a=>{if(a.rigId!==scene.id||a.rigRevision!==scene.revision)throw RangeError('Authored light rig revision unavailable');};
 function setQuality(q){tier=choice(q,QUALITY,'quality');dirty();}
 function setReducedMotion(on){
  motion=Boolean(on);
  if(motion&&transition){look=LOOKS[target];transition=null;dirty();}
 }
 function setRig(raw){
  if(attempt)throw Error('Attempt lighting is locked');
  scene=lightRig(raw);dirty();
 }
 function requestShift(next,{durationMs=800}={}){
  choice(next,SHIFTS,'shift');nonnegative(durationMs,'transition duration');
  if(attempt)throw Error('Attempt lighting is locked');
  if(next===target)return false;
  target=next;
  if(motion||!durationMs){look=LOOKS[next];transition=null;}
  else transition={start:look,elapsed:0,duration:Math.min(durationMs,5000)};
  dirty();return true;
 }
 function tick(deltaMs){
  nonnegative(deltaMs,'frame delta');
  if(attempt||!transition)return false;
  transition.elapsed=Math.min(transition.duration,transition.elapsed+deltaMs);
  const t=transition.elapsed/transition.duration;
  if(t===1){look=LOOKS[target];transition=null;}
  else look=blend(transition.start,LOOKS[target],t*t*(3-2*t));
  dirty();return true;
 }
 function beginAttempt(raw){
  const a=binding(raw);requireRig(a);
  if(attempt&&!sameBinding(attempt,a))throw Error('Another or incompatible attempt is locked');
  if(attempt)return attempt;
  // Resolve to authored endpoint BEFORE exposing an active attempt.
  attempt=a;target=a.shift;look=LOOKS[target];transition=null;dirty();return attempt;
 }
 function restoreAttempt(saved,current){
  // Separate trusted core binding is mandatory: old save cannot silently use
  // a new occlusion mesh, new weather, changed stage, or another attempt.
  if(!saved||saved.version!==LIGHTING_VERSION)throw RangeError('Unsupported lighting snapshot version');
  const a=binding(saved),expected=binding(current);
  if(!sameBinding(a,expected))throw RangeError('Saved attempt conditions do not match core');
  return beginAttempt(a);
 }
 function endAttempt(attemptId){
  if(!attempt||attempt.attemptId!==attemptId)throw Error('Not the active attempt');
  attempt=null;dirty();
 }
 function frame(){
  if(!cached)cached=frozen({shift:target,transitioning:!!transition,locked:!!attempt,
   conditions:attempt,visual:canonicalVisual(look,tier,scene)});
  return cached;
 }
 return Object.freeze({setRig,setQuality,setReducedMotion,requestShift,tick,beginAttempt,restoreAttempt,
  endAttempt,frame,saveAttempt:()=>attempt?{...attempt}:null});
}
