// GeoLab E02 visual ground. Reuse accepted E01 outer lawn/old roads and access,
// add split approaches without touching actual gallery clearance surfaces.
import {E01_ASSET_PINS,E01_SOIL_GLSL,loadE01OpticsGround,e01GroundUV,applyE01OpticsGround} from './e01-ground-context.mjs';
let isE02=false;
export function observeE02GroundMission(mission){isE02=mission==='E02';}
export const E02_ASSET_PINS=Object.freeze({
 'early-career/terrain-bare-stage5-material.glb':E01_ASSET_PINS['early-career/terrain-bare-stage5-material.glb'],
 'early-career/e01-outer-landscape.glb':E01_ASSET_PINS['early-career/e01-outer-landscape.glb'],
 'early-career/e01-access-approach.glb':E01_ASSET_PINS['early-career/e01-access-approach.glb'],
 'early-career/e02-pavement-context.glb':'60c6252d33d1ecda3584dfa07e9ecaf7480d1a50fb440506528933e5bf884b55',
 'kits/kit-e02-playable.glb':'11d25d95da5d852b9512c69c366633c1cec85e31f21434d8360715ac7871d0b0',
});
export const E02_GROUND_CONTEXT_ROWS=Object.freeze([
 {id:'e02-outer-landscape',file:'early-career/e01-outer-landscape.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
 {id:'e02-west-access',file:'early-career/e01-access-approach.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
 {id:'e02-pavement-context',file:'early-career/e02-pavement-context.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
]);
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
export async function verifyE02GroundAsset(rel,raw){
 if(!isE02||!E02_ASSET_PINS[rel])return null;
 const sha=await digest(raw);if(sha!==E02_ASSET_PINS[rel])throw Error('E02 ground context pin mismatch: '+rel);
 return sha;
}
export function e02GroundKind(key,sha,mat){
 if(!isE02||sha!==E02_ASSET_PINS[key]||!sha)return 0;
 if(key==='early-career/terrain-bare-stage5-material.glb'&&mat==='Field_clay')return 1;
 if(key==='early-career/e01-outer-landscape.glb'||key==='early-career/e01-access-approach.glb'||key==='early-career/e02-pavement-context.glb'){
  if(mat==='ROAD / outer asphalt')return 2;
  if(mat==='LANDSCAPE / lawn 0')return 3;
  if(mat==='ROAD / compacted gray gravel')return 4;
  if(mat==='ConcreteRoad')return 5;
 }
 // Only PBR material of actual existing road surface. Yellow cross-section
 // marks and the entire physical mesh/positions/raycasting are left alone.
 if(key==='kits/kit-e02-playable.glb'&&mat==='LaneSurface')return 2;
 return 0;
}
export const e02OpticalGroundKind=(key,mat)=>e02GroundKind(key,E02_ASSET_PINS[key],mat);
export function e02NativeGroundSelection(key,sha,mat){
 const kind=e02GroundKind(key,sha,mat);
 if(kind===1)return {name:'earth',strength:.97,rough:.59,tone:1,e02Ground:1};
 if(kind===2)return {name:'asphalt',strength:.90,rough:.62,tone:1,e02Ground:2};
 if(kind===3)return {name:'earth',strength:.22,rough:.25,tone:.84,e02Ground:3};
 if(kind===4)return {name:'earth',strength:.90,rough:.52,tone:.93,e02Ground:4};
 // Preserve the established native concrete pad shading rule.
 return null;
}
const old=new WeakMap();
export function bindE02Ground(gl,uni,kind){
 if(old.get(uni)===kind)return;
 old.set(uni,kind);gl.uniform1i(uni.uE02GroundKind,kind);
}
// Exactly reuse the accepted E01 asphalt/lawn/compacted material response.
// Drop its mission-specific clay pattern; situate modest compacted patches
// and shoulder dust around the actual gallery instead, no puddles or geometry.
const oldTail=E01_SOIL_GLSL.indexOf('  }else if(uE01GroundKind==2)');
if(oldTail<0)throw Error('Unexpected published E01 soil material block');
export const E02_SOIL_GLSL=`
  if(uE02GroundKind==1){
    vec2 plot=world+warp*3.1;
    float drift=2.3*sin(plot.x*.084+plot.y*.059)+1.4*sin(plot.y*.177-plot.x*.061);
    float strata=.53*sin(plot.x*.106+plot.y*.051)+.29*sin(plot.y*.084-plot.x*.059)+.18*sin((plot.x+plot.y)*.223+1.6);
    float layer=clamp(.54+.29*strata+.23*(soilPatch-.5)+.16*(grit-.5),0.,1.);
    base.rgb*=mix(vec3(.82,.80,.77),vec3(1.25,1.20,1.09),smoothstep(.15,.87,layer));
    vec2 a=(plot-vec2(-79.,-11.))/vec2(12.,9.);
    vec2 b=(plot-vec2(-49.,-12.))/vec2(13.,12.);
    vec2 c=(plot-vec2(-52.,9.))/vec2(20.,15.);
    float crumble=.14*drift+.31*(soilPatch-.5)+.18*(grit-.5);
    float mineral=max(max((1.-smoothstep(.22,1.28,length(vec2(a.x+.18*a.y,a.y))+crumble))*.70,
                 (1.-smoothstep(.12,1.22,length(vec2(b.x-.28*b.y,b.y))-.65*crumble))*.74),
                 (1.-smoothstep(.16,1.24,length(vec2(c.x+.20*c.y,c.y))+.72*crumble))*.62);
    base.rgb=mix(base.rgb,base.rgb*vec3(1.43,1.45,1.48)+vec3(.024,.022,.017)*(.66+.56*grit),min(.81,mineral*(.68+.46*soilPatch)));
    // Dusty stable central bay at ST1 (position unchanged). No cross-section line painted.
    vec2 survey=(plot-vec2(-64.,-19.2))/vec2(1.15,1.25);
    float compact=(1.-smoothstep(.15,1.25,length(survey)+.13*(soilPatch-.5)));
    base.rgb*=1.+compact*vec3(.12,.11,.08);orm.g=mix(orm.g,.76,compact*.32);
    // Faint compacted tracks extend past the low exit toward the same prepared plot.
    float tail=clamp((world.y-4.)/19.,0.,1.);
    float runX=-64.+5.0*tail;
    float pair=1.-smoothstep(2.4,4.6,abs(world.x-runX)+.16*drift);
    float clear=pair*smoothstep(3.,7.,world.y)*(1.-smoothstep(17.,23.,world.y));
    base.rgb*=1.+clear*vec3(.15,.13,.09);
    // Match old lawn ring colour outside native lot, break natural verge around road.
    float edge=min(min(world.x+100.,160.-world.x),min(world.y+40.,160.-world.y));
    float recession=5.1+4.4*strata+1.7*drift;
    float broad=1.-smoothstep(.35,max(1.4,recession+3.8),edge+(grit-.5)*2.1);
    float tufts=(1.-smoothstep(.5,max(1.4,recession+12.),edge+.8*warp.y))*smoothstep(.36,.74,layer+.13*drift+.27*(soilPatch-.5));
    float growth=clamp(broad*(.78+.22*grit)+tufts*.55,0.,1.);
    float entryClear=(1.-smoothstep(4.5,8.,abs(world.y+26.1)))*(1.-smoothstep(-93.,-86.,world.x));
    base.rgb=mix(base.rgb,vec3(.18,.27,.11)*(.67+.39*grit+.18*soilPatch),growth*(1.-entryClear));
`+E01_SOIL_GLSL.slice(oldTail).replaceAll('uE01GroundKind','uE02GroundKind');
export const loadE02OpticsGround=loadE01OpticsGround;
export function e02GroundUV(T,geo,values,count,kind){return e01GroundUV(T,geo,values,count,kind);}
export function applyE02OpticsGround(mat,kind,loaded){
 if(!applyE01OpticsGround(mat,kind,loaded))return false;
 if(kind!==5){
  const before=mat.onBeforeCompile,prior=E01_SOIL_GLSL.replaceAll('uE01GroundKind',String(kind)),tone=E02_SOIL_GLSL.replaceAll('uE02GroundKind',String(kind));
  mat.onBeforeCompile=function(shader,renderer){
   before?.call(this,shader,renderer);
   if(shader.fragmentShader.split(prior).length!==2)throw Error('E02 optics expected E01 tone hook');
   shader.fragmentShader=shader.fragmentShader.replace(prior,tone);
  };
  mat.customProgramCacheKey=()=> 'geolab-e02-context-'+kind;mat.needsUpdate=true;
 }
 return true;
}
