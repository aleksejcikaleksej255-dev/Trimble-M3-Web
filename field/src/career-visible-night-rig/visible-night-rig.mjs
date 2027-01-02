/** GeoLab first visible stage · authored, render-only lighting adapter.
 * No GLB reads, no task coordinates, no grading, no timestamps or hidden point
 * logic. Scene coordinates exactly from visible-site manifest, metres/Z up.
 */
const MAX_SPOTS=5;
const QUALITY_MAP=Object.freeze({mobile:'low',balanced:'medium',detail:'high',low:'low',medium:'medium',high:'high'});
const LIGHT_IDS=Object.freeze(['work-front-left','work-front-right','work-crane','work-cabin','work-delivery']);
// The assembled early-workface is a distinct, authored stage-5 layout.
const WORKFACE_LIGHT_IDS=Object.freeze(['warm-east-work','warm-east-two','crane-work','west-edge','service-work']);
const WORKFACE_ART_VIEWS=Object.freeze(['art-rough-eye','city-quarter','city-west','city-east','city-south','city-north']);
const CAMERA_IDS=Object.freeze(['hero','overview','K1','K4','yard']);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const norm=v=>{const n=Math.hypot(...v);if(!finite(n)||n<1e-8)throw RangeError('Degenerate visible light direction');return v.map(x=>x/n);};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const rad=Math.PI/180;
const deg=x=>x/rad;
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const hexLin=v=>v.map(x=>Math.round(255*clamp(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('');
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16).padStart(8,'0');};
const tier=q=>{if(!Object.hasOwn(QUALITY_MAP,q))throw RangeError('Unknown visible rig quality');return QUALITY_MAP[q];};
function requireVector(a,field){if(!vec(a))throw TypeError('Invalid '+field);return [...a];}
function requireId(id,kind){
 if(typeof id!=='string'||!id||id.length>100)throw TypeError('Invalid '+kind);return id;
}
function exactSet(array,wanted,kind){
 const ids=array.map(x=>requireId(x?.id,kind));
 if(ids.length!==wanted.length||new Set(ids).size!==wanted.length||wanted.some(x=>!ids.includes(x)))
    throw RangeError('Unexpected '+kind+' set for stage 5');
}
/**
 * Visible stage fixture only: require all five authored lamps and their actual
 * visual props. Surface appearance not changed by camera viewpoint or quality.
 * Returns render rig and a factual orientation audit; no changes to input.
 */
export function manifestToVisibleRig(manifest){
 if(!manifest||manifest.schema!=='geolab.visible-site/v1'||manifest.stage!==5||manifest.units!=='m')
    throw TypeError('Expected visible-site stage 5 manifest (metres)');
 if(!Array.isArray(manifest.nodes)||!Array.isArray(manifest.lights)||!Array.isArray(manifest.cameras))
    throw TypeError('Missing authored nodes/lights/cameras');
 const workface=manifest.lights.some(l=>l?.id===WORKFACE_LIGHT_IDS[0]);
 const lightIds=workface?WORKFACE_LIGHT_IDS:LIGHT_IDS;
 exactSet(manifest.lights,lightIds,'light');
 exactSet(manifest.cameras,workface?[...CAMERA_IDS,...WORKFACE_ART_VIEWS]:CAMERA_IDS,'camera');
 if(workface)for(const id of WORKFACE_ART_VIEWS){
   const c=manifest.cameras.find(x=>x.id===id);
   if(c.visualOnly!==true||c.notSurveyStation!==true||(c.notOcular!==true&&c.notInstrumentOcular!==true))
     throw RangeError('Unexpected role for stage 5 art camera '+id);
   if(!vec(c.position)||!vec(c.target)||Math.hypot(...sub(c.position,c.target))<.1||!finite(c.lensMM)||c.lensMM<10||c.lensMM>100)
     throw RangeError('Invalid stage 5 art camera '+id);
 }
 const nodes=manifest.nodes.filter(n=>/^floodlight-\d\d$/.test(n?.id||'')&&n.file?.endsWith('/portable-floodlight.glb'));
 if(nodes.length!==5||new Set(nodes.map(n=>n.id)).size!==5)throw RangeError('Expected five portable floodlight props');
 const lamps=new Set();
 const source=lightIds.map(id=>{
   const l=manifest.lights.find(x=>x.id===id);
   if(l.type!=='spot')throw TypeError('Expected spot '+id);
   const p=requireVector(l.position,id+' position'),t=requireVector(l.target,id+' target'),color=requireVector(l.color,id+' linear RGB');
   if(color.some(x=>x<0||x>1)||!finite(l.powerW)||l.powerW<=0||l.powerW>10000||!finite(l.coneDegrees)||l.coneDegrees<10||l.coneDegrees>150)
      throw RangeError('Invalid authored lighting parameters '+id);
   const direction=norm(sub(t,p)),targetDistanceM=Math.hypot(...sub(t,p));
   if(targetDistanceM<2||targetDistanceM>65)throw RangeError('Unreasonable stage 5 fixture aim '+id);
   const found=nodes.filter(n=>vec(n.position)&&Math.hypot(n.position[0]-p[0],n.position[1]-p[1])<.045&&Math.abs((p[2]-n.position[2])-1.8)<.06);
   if(found.length!==1||lamps.has(found[0].id))throw RangeError('Fixture not uniquely colocated with prop '+id);
   const n=found[0],r=requireVector(n.rotation,n.id+' rotation'),scale=requireVector(n.scale,n.id+' scale');
   if(Math.abs(r[0])+Math.abs(r[1])>.001||scale.some(x=>Math.abs(x-1)>.01))throw RangeError('Unexpected lamp stand transform '+n.id);
   lamps.add(n.id);
   const yaw=r[2];
   // Original portable-floodlight actual geometry: both light faces are built
   // along local -Y and angle=-12° around X (i.e. +12° elevation despite comment).
   // This is a conservative audit of visible prop facing, NOT a lighting model.
   const tilt=12*rad,actual=[Math.sin(yaw)*Math.cos(tilt),-Math.cos(yaw)*Math.cos(tilt),Math.sin(tilt)];
   const errorDeg=deg(Math.acos(clamp(dot(actual,direction),-1,1)));
   const desiredYaw=Math.atan2(direction[0],-direction[1]);
   const desiredHeadPitch=-Math.asin(clamp(direction[2],-1,1));
   const rangeM=clamp(targetDistanceM*1.65+4,24,66);
   return {id,propId:n.id,position:p,target:t,direction,color,powerW:l.powerW,halfAngleDeg:l.coneDegrees/2,rangeM,targetDistanceM,
      audit:{actualDirection:actual,errorDeg,withinAuthoredCone:errorDeg<=l.coneDegrees/2,
       suggestedStandYawRad:desiredYaw,suggestedHeadPitchRad:desiredHeadPitch,
       actualStandYawRad:yaw}};
 });
 const cameras=CAMERA_IDS.map(id=>{
   const c=manifest.cameras.find(x=>x.id===id),position=requireVector(c.position,id+' camera position'),target=requireVector(c.target,id+' camera target');
   if(Math.hypot(...sub(target,position))<.1)throw RangeError('Camera target degenerate');
   if(!finite(c.lensMM)||c.lensMM<10||c.lensMM>100)throw RangeError('Invalid camera lens');
   return {id,position,target,lensMM:c.lensMM};
 });
 // Stable revision includes authored poses and lights. Not a security hash
 // or measurement geometry version; only guards authored presentation rig.
 const id='visible-stage5-floodlights';
 const revision='vis5-'+hash(JSON.stringify({source,cameras}));
 const rig={id,revision,lights:source.map(l=>({
   id:l.id,role:'work',position:l.position,direction:l.direction,reachM:l.rangeM,
   halfAngleDeg:l.halfAngleDeg,colorSRGB:hexLin(l.color),strength:clamp(l.powerW/1800,.15,1.8),
   priority:Math.round(l.powerW/100)
 }))};
 return freeze({rig,source,cameras,revision,stage:5,role:'render-only'});
}
const MOON_DIRECTION=freeze(norm([-.58,.37,.73]));
const MOON_COLOR=freeze([.45,.64,1]);
const referenceProfile=Object.freeze({low:{pixelRatioCap:1,shadowSize:0},medium:{pixelRatioCap:1.25,shadowSize:1024},high:{pixelRatioCap:1.8,shadowSize:1536}});
/** Delegate lifecycle and attempt lock to original career-shift-lighting.
 * Dependency injected: caller imports existing createShiftLighting; no copy
 * of its shift state/rules and no synthetic measurement binding.
 */
export function createVisibleNightRig(manifest,{createShiftLighting,shift='day',quality='balanced',reducedMotion=false}={}){
 if(typeof createShiftLighting!=='function')throw TypeError('Pass original createShiftLighting');
 const site=manifestToVisibleRig(manifest);
 const env=createShiftLighting({rig:site.rig,shift,quality:tier(quality),reducedMotion});
 let last=null,out=null;
 function frame(){
    const a=env.frame();if(last===a)return out;
    last=a;const v=a.visual,q=v.quality;
    const source=v.sun.directionToSource, sunPower=clamp(v.sun.power/2.4,0,1.2);
    // Moon is a low-intensity artistic fill, not a local real-world lunar position.
    // Fade in continuously only as direct sun drops toward zero.
    const moonPower=.12*clamp((.16-sunPower)/.16);
    const castsSun=referenceProfile[q].shadowSize>0&&sunPower>.04;
    const spots=site.source.map(l=>{
      const f=v.fixtures.find(x=>x.id===l.id);
      if(!f||!f.critical)throw Error('Required visible work light is missing '+l.id);
      const half=l.halfAngleDeg*rad;
      return {id:l.id,position:[...f.position],direction:[...f.direction],color:[...f.color],gain:clamp(f.power,0,1.8),
        rangeM:f.reachM,cosInner:Math.cos(.77*half),cosOuter:Math.cos(half),
        shadow:false,propId:l.propId};
    });
    if(spots.length>MAX_SPOTS)throw Error('Visible spotlight budget exceeded');
    out=freeze({stage:5,shift:a.shift,transitioning:a.transitioning,locked:a.locked,
      rigId:site.rig.id,rigRevision:site.revision,conditions:a.conditions,
      axes:'ENU-local-XYZ-Z-up',colorSpace:'linear-srgb',units:'metres',renderOnly:true,quality:q,
      sky:{top:[...v.sky],horizon:[...v.horizon],ground:[...v.ground],ambient:v.ambient},
      directionals:[
       {id:'sun',directionToSource:[...source],color:[...v.sun.color],gain:sunPower,shadow:castsSun},
       {id:'moon-fill',directionToSource:[...MOON_DIRECTION],color:[...MOON_COLOR],gain:moonPower,shadow:false}],
      fog:{color:[...v.horizon],nearM:145,farM:550,strength:clamp(v.hazeArtistic*.95)},
      spots,
      budget:{maxLocalSpots:5,spotShadowCount:0,directionalShadowCount:castsSun?1:0,
              shadowSize:castsSun?referenceProfile[q].shadowSize:0,pixelRatioCap:referenceProfile[q].pixelRatioCap,
              bloom:false,volumetric:false}});
    return out;
 }
 return Object.freeze({site,frame,
   setShift:(s,opts)=>env.requestShift(s,opts),
   setQuality:q=>env.setQuality(tier(q)),setReducedMotion:env.setReducedMotion,tick:env.tick,
   beginAttempt:env.beginAttempt,restoreAttempt:env.restoreAttempt,endAttempt:env.endAttempt,saveAttempt:env.saveAttempt});
}
/** Fixed-size flat arrays for WebGL2 uniform arrays. Uses world Z-up vectors as
 * in live viewer; caller converts to actual scene axes only once. Renderer
 * should skip expensive spot contributions whose gain is 0, not mutate scope.
 * Fresh arrays (WebGL API consumers can safely reuse/update uniforms).
 */
export function packUniforms(frame){
 if(!frame||frame.renderOnly!==true||frame.spots?.length>MAX_SPOTS)throw TypeError('Expected visible rig frame');
 const positions=new Float32Array(3*MAX_SPOTS),directions=new Float32Array(3*MAX_SPOTS),colors=new Float32Array(3*MAX_SPOTS);
 const spotParams=new Float32Array(4*MAX_SPOTS);
 frame.spots.forEach((s,i)=>{positions.set(s.position,3*i);directions.set(s.direction,3*i);colors.set(s.color,3*i);spotParams.set([s.gain,s.rangeM,s.cosInner,s.cosOuter],4*i);});
 return {spotCount:frame.spots.length,spotPositions:positions,spotDirections:directions,spotColors:colors,spotParams,
    skyTop:new Float32Array(frame.sky.top),skyHorizon:new Float32Array(frame.sky.horizon),skyGround:new Float32Array(frame.sky.ground),
    ambient:frame.sky.ambient,sunDirection:new Float32Array(frame.directionals[0].directionToSource),
    sunColor:new Float32Array(frame.directionals[0].color),sunGain:frame.directionals[0].gain,
    moonDirection:new Float32Array(frame.directionals[1].directionToSource),
    moonColor:new Float32Array(frame.directionals[1].color),moonGain:frame.directionals[1].gain,
    fogColor:new Float32Array(frame.fog.color),fogNear:frame.fog.nearM,fogFar:frame.fog.farM,fogStrength:frame.fog.strength,
    shadowEnabled:frame.budget.directionalShadowCount===1};
}
/** CPU reference for matching local spot shader attenuation, not light in lux.
 * Return multiplier for light RGB before Lambert term/shadow.
 * No use in instrument LOS, accuracy, range or any pass criterion.
 */
export function visualSpotGainAt(spot,point){
 requireVector(point,'visual sample');
 const d=sub(point,spot.position),r=Math.hypot(...d);
 if(r>=spot.rangeM||r<.01)return 0;
 const c=dot(d.map(x=>x/r),spot.direction);
 if(c<=spot.cosOuter)return 0;
 const t=clamp((c-spot.cosOuter)/(spot.cosInner-spot.cosOuter));
 const edge=clamp((spot.rangeM-r)/Math.max(1,spot.rangeM*.26));
 return spot.gain*t*t*(3-2*t)*edge*edge*(3-2*edge)*Math.min(1,(12/Math.max(12,r))**2);
}
