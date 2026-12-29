// E03-only native soil/wheel track and old-yard approach. No new geometry.
import {E01_ASSET_PINS,E01_SOIL_GLSL,loadE01OpticsGround,e01GroundUV,applyE01OpticsGround} from './e01-ground-context.mjs';
let isE03=false;
export function observeE03GroundMission(mission){isE03=mission==='E03';}
export const E03_ASSET_PINS=Object.freeze({
 'early-career/terrain-bare-stage5-material.glb':E01_ASSET_PINS['early-career/terrain-bare-stage5-material.glb'],
 'early-career/e01-outer-landscape.glb':E01_ASSET_PINS['early-career/e01-outer-landscape.glb'],
 'early-career/e01-access-approach.glb':E01_ASSET_PINS['early-career/e01-access-approach.glb'],
 'kits/kit-e03-decor.glb':'fcad5f9ef05447ecb59f616ff362ed800899d502c276f065edec154a093e5215',
});
export const E03_GROUND_CONTEXT_ROWS=Object.freeze([
 {id:'e03-outer-landscape',file:'early-career/e01-outer-landscape.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
 {id:'e03-west-access',file:'early-career/e01-access-approach.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
]);
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
export async function verifyE03GroundAsset(rel,raw){
 if(!isE03||!E03_ASSET_PINS[rel])return null;
 const sha=await digest(raw);if(sha!==E03_ASSET_PINS[rel])throw Error('E03 ground context pin mismatch: '+rel);
 return sha;
}
export function e03GroundKind(key,sha,mat){
 if(!isE03||!sha||sha!==E03_ASSET_PINS[key])return 0;
 if(key==='early-career/terrain-bare-stage5-material.glb'&&mat==='Field_clay')return 1;
 // Same world-projected real clay maps on the old haul track and bare grade.
 // The old lane remains its original exact physical extent and 3 cm elevation.
 if(key==='kits/kit-e03-decor.glb'&&mat==='WheelTrack')return 1;
 if(key==='early-career/e01-outer-landscape.glb'||key==='early-career/e01-access-approach.glb'){
  if(mat==='ROAD / outer asphalt')return 2;
  if(mat==='LANDSCAPE / lawn 0')return 3;
  if(mat==='ROAD / compacted gray gravel')return 4;
 }
 return 0;
}
export const e03OpticalGroundKind=(key,mat)=>e03GroundKind(key,E03_ASSET_PINS[key],mat);
export function e03NativeGroundSelection(key,sha,mat){
 const kind=e03GroundKind(key,sha,mat);
 if(kind===1)return {name:'earth',strength:.97,rough:.59,tone:1,e03Ground:1};
 if(kind===2)return {name:'asphalt',strength:.90,rough:.62,tone:1,e03Ground:2};
 if(kind===3)return {name:'earth',strength:.22,rough:.25,tone:.84,e03Ground:3};
 if(kind===4)return {name:'earth',strength:.90,rough:.52,tone:.93,e03Ground:4};
 return null;
}
const old=new WeakMap();
export function bindE03Ground(gl,uni,kind){
 if(old.get(uni)===kind)return;
 old.set(uni,kind);gl.uniform1i(uni.uE03GroundKind,kind);
}
const oldTail=E01_SOIL_GLSL.indexOf('  }else if(uE01GroundKind==2)');
if(oldTail<0)throw Error('Unexpected published E01 soil material block');
// Matching native/optical tone. A=(-54,-2), unit tangent (.6,.8), left (-.8,.6).
// Natural ENU color variation, no invented elevations, paint or stake placement.
// Track center and width are from the ORIGINAL glTF rectangle, not arbitrary decor.
export const E03_SOIL_GLSL=`
  if(uE03GroundKind==1){
    vec2 plot=world+warp*3.1;
    float drift=2.3*sin(plot.x*.084+plot.y*.059)+1.4*sin(plot.y*.177-plot.x*.061);
    float strata=.53*sin(plot.x*.106+plot.y*.051)+.29*sin(plot.y*.084-plot.x*.059)+.18*sin((plot.x+plot.y)*.223+1.6);
    float layer=clamp(.54+.29*strata+.23*(soilPatch-.5)+.16*(grit-.5),0.,1.);
    base.rgb*=mix(vec3(.82,.80,.77),vec3(1.25,1.20,1.09),smoothstep(.15,.87,layer));
    vec2 a=(plot-vec2(-83.,-11.))/vec2(11.,9.);
    vec2 b=(plot-vec2(-31.,1.))/vec2(14.,11.);
    vec2 c=(plot-vec2(-64.,25.))/vec2(15.,18.);
    float crumble=.14*drift+.31*(soilPatch-.5)+.18*(grit-.5);
    float mineral=max(max((1.-smoothstep(.22,1.28,length(vec2(a.x+.18*a.y,a.y))+crumble))*.70,
                 (1.-smoothstep(.12,1.22,length(vec2(b.x-.28*b.y,b.y))-.65*crumble))*.67),
                 (1.-smoothstep(.16,1.24,length(vec2(c.x+.20*c.y,c.y))+.72*crumble))*.63);
    base.rgb=mix(base.rgb,base.rgb*vec3(1.43,1.45,1.48)+vec3(.024,.022,.017)*(.66+.56*grit),min(.81,mineral*(.68+.46*soilPatch)));
    // Existing lane is s=-1..21 and lateral offset RIGHT 2m. The worn wheel
    // bands are on the right, with a dusty centre; never through W1/W2 on left.
    vec2 local=world-vec2(-54.,-2.);
    float along=dot(local,vec2(.6,.8));
    float left=dot(local,vec2(-.8,.6));
    float gentle=.12*sin(along*.48)+.10*sin(along*.97+.8)+.11*(soilPatch-.5);
    float lateral=abs(left+2.+gentle);
    float caps=smoothstep(-3.,-.6,along)*(1.-smoothstep(20.3,25.0,along));
    float haul=(1.-smoothstep(1.55,2.38,lateral+.12*warp.y))*caps;
    float wheel=(1.-smoothstep(.17,.43,abs(lateral-1.11)+.09*(soilPatch-.5)))*caps;
    // Existing west road ends at (-73,-26.1). Soft, connected turnoff joins
    // the old lane start (-53,-4). Piecewise closest-point projection avoids
    // a disconnected rectangle. Shoulder dust dissolves into grade.
    vec2 p=world;
    vec2 a0=vec2(-73.,-26.1),a1=vec2(-67.5,-21.5),a2=vec2(-57.,-15.),a3=vec2(-52.5,-7.),a4=vec2(-53.,-4.);
    vec2 d0=a1-a0,d1=a2-a1,d2=a3-a2,d3=a4-a3;
    float r0=length(p-a0-d0*clamp(dot(p-a0,d0)/dot(d0,d0),0.,1.));
    float r1=length(p-a1-d1*clamp(dot(p-a1,d1)/dot(d1,d1),0.,1.));
    float r2=length(p-a2-d2*clamp(dot(p-a2,d2)/dot(d2,d2),0.,1.));
    float r3=length(p-a3-d3*clamp(dot(p-a3,d3)/dot(d3,d3),0.,1.));
    float route=min(min(r0,r1),min(r2,r3));
    float turn=(1.-smoothstep(1.68,2.26,route+.16*warp.x))*smoothstep(-75.5,-72.6,p.x);
    float turnPair=(1.-smoothstep(.19,.42,abs(route-1.08)+.10*warp.y))*turn;
    float packed=max(haul,turn),rut=max(wheel,turnPair);
    // Same soil map at both sides of old WheelTrack mesh. Suppress its old
    // asphalt-looking rectangle at the seam without changing vertices/collision.
    vec3 sharedLoam=soil*orm.r*varTone*mix(vec3(.86,.78,.70),vec3(1.16,1.12,1.08),grit);
    sharedLoam*=clamp(.83+1.6*fines.g,.72,1.38);
    float seam=max((1.-smoothstep(1.84,2.45,lateral))*caps,packed);
    base.rgb=mix(base.rgb,sharedLoam,min(.96,seam*.96));
    base.rgb*=1.+packed*vec3(.16,.14,.085);
    base.rgb*=1.-rut*vec3(.28,.29,.27)*(.72+.28*soilPatch);
    orm.g=mix(orm.g,.83,packed*.29);orm.g=mix(orm.g,.58,rut*.42);
    // Short, unobtrusive tufts along left shoulder and fence work strip.
    // Shader only, no raised blades in real station/partner/marking envelope.
    float strip=(1.-smoothstep(.4,1.35,abs(left-4.65+.21*drift)))*smoothstep(1.0,4.0,along)*(1.-smoothstep(18.5,23.,along));
    float broken=smoothstep(.57,.77,layer+.15*(soilPatch-.5)+.07*sin(along*1.7));
    float st1=length(world-vec2(-58.,2.)),st2=length(world-vec2(-53.,15.5));
    float surveyed=smoothstep(.8,2.3,min(st1,st2));
    base.rgb=mix(base.rgb,vec3(.17,.25,.10)*(.72+.40*grit),strip*broken*surveyed*.36);
    float feet=(1.-smoothstep(.5,1.4,min(st1,st2)));
    base.rgb*=1.+feet*vec3(.095,.075,.035);
    // Tie the plot to the original surrounding municipality grass, no blue edge.
    float edge=min(min(world.x+100.,160.-world.x),min(world.y+40.,160.-world.y));
    float recession=5.1+4.4*strata+1.7*drift;
    float broad=1.-smoothstep(.35,max(1.4,recession+3.8),edge+(grit-.5)*2.1);
    float tufts=(1.-smoothstep(.5,max(1.4,recession+12.),edge+.8*warp.y))*smoothstep(.36,.74,layer+.13*drift+.27*(soilPatch-.5));
    float growth=clamp(broad*(.78+.22*grit)+tufts*.55,0.,1.);
    float entryClear=(1.-smoothstep(4.5,8.,abs(world.y+26.1)))*(1.-smoothstep(-93.,-86.,world.x));
    base.rgb=mix(base.rgb,vec3(.18,.27,.11)*(.67+.39*grit+.18*soilPatch),growth*(1.-entryClear)*(1.-packed));
`+E01_SOIL_GLSL.slice(oldTail).replaceAll('uE01GroundKind','uE03GroundKind');
export const loadE03OpticsGround=loadE01OpticsGround;
export function e03GroundUV(T,geo,values,count,kind){return e01GroundUV(T,geo,values,count,kind);}
export function applyE03OpticsGround(mat,kind,loaded){
 if(!applyE01OpticsGround(mat,kind,loaded))return false;
 const before=mat.onBeforeCompile,prior=E01_SOIL_GLSL.replaceAll('uE01GroundKind',String(kind)),tone=E03_SOIL_GLSL.replaceAll('uE03GroundKind',String(kind));
 mat.onBeforeCompile=function(shader,renderer){
   before?.call(this,shader,renderer);
   if(shader.fragmentShader.split(prior).length!==2)throw Error('E03 optics expected E01 tone hook');
   shader.fragmentShader=shader.fragmentShader.replace(prior,tone);
 };
 mat.customProgramCacheKey=()=> 'geolab-e03-context-'+kind;mat.needsUpdate=true;
 return true;
}