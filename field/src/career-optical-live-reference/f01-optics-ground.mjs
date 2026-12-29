// The F01 viewport is built from frozen real scene primitives; only UV/material
// presentation changes. The world draw's matrix is already local -> ENU.
import {F01_SOIL_GLSL} from '../career-final-early-immersive/f01-soil.mjs';
export const GROUND_PIN='f44dd754b5304b0948e35616007a5157b900b97a85e7262e063398fb7d068ef3';
export const MAP_PINS=Object.freeze({
 basecolor:'619df52076b012a32b9c56ebe1235207ae0e39ee89afa704ae082dcd4ee338f2',
 normal_gl:'b068f973ef1a319e949383f1c28cb3a192d59882fb83aaf3390eeb97c086163e',
 orm:'c066c0a18ced1e1b1b95e8000a22346c807686408a067b6ef05a86046ab9b99a'
});
const BASE='../../tools/career-second-dot-visual-reference/05/textures/';
export function isFrozenGround(m,d){
 return m?.name==='Field_clay'&&d?.file==='dot-props/native-f01/terrain-bare-stage5-material.glb'&&
 d.sha===GROUND_PIN&&d.id==='dot-native-f01-bare-ground'&&!d.targetId;
}
export function worldUV(M,x,y,z){
 // No extra transform to optical axes: native GL world vPos.xy is E,N.
 // Three's local ground positions are z=-N, but this frozen matrix is ENU.
 return [(M[0]*x+M[4]*y+M[8]*z+M[12])/2,
         (M[1]*x+M[5]*y+M[9]*z+M[13])/2];
}
const projected=new WeakMap();
export function applyFrozenGroundUV(T,geo,m,d){
 if(!isFrozenGround(m,d))return false;
 const M=d.matrix,prior=projected.get(geo),pose=JSON.stringify(M);
 if(prior===pose)return true;
 const pos=geo.attributes.position,uv=new Float32Array(pos.count*2);
 for(let i=0;i<pos.count;i++) uv.set(worldUV(M,pos.getX(i),pos.getY(i),pos.getZ(i)),i*2);
 // An additional visual UV attribute is not a ray/bounds/normal adjustment.
 geo.setAttribute('uv',new T.FloatAttribute(uv,2));projected.set(geo,pose);
 return true;
}
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const cache=new WeakMap();
async function loadMap(T,kind,pin){
 const url=new URL(BASE+'clay_loam_'+kind+'.png',import.meta.url);
 if(url.origin!==location.origin)throw Error('Nonlocal soil map');
 const response=await fetch(url,{credentials:'same-origin'});
 if(!response.ok)throw Error('Missing local clay_loam '+kind);
 const raw=await response.arrayBuffer();if(await digest(raw)!==pin)throw Error('Clay_loam pin '+kind);
 const bitmap=await createImageBitmap(new Blob([raw],{type:'image/png'}),{colorSpaceConversion:'none'});
 const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
 canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
 const tx=new T.CanvasTexture(canvas);tx.flipY=false;
 tx.wrapS=tx.wrapT=1000;tx.magFilter=1006;tx.minFilter=1008;
 tx.colorSpace=kind==='basecolor'?T.SRGB:'';tx.anisotropy=4;tx.needsUpdate=true;
 return tx;
}
function maps(T){
 if(!cache.has(T))cache.set(T,Promise.all(Object.entries(MAP_PINS).map(async([k,v])=>[k,await loadMap(T,k,v)]))
  .then(Object.fromEntries).catch(e=>{cache.delete(T);throw e;}));
 return cache.get(T);
}
// Reuse exactly the installed F01 tone code (v1 or v2). These inputs are based on
// native surface.mjs's actual clay maps/repeat, not new synthesized photo/geometry.
export function patchGroundShader(shader){
 const anchor='#include <roughnessmap_fragment>';
 if(shader.fragmentShader.split(anchor).length!==2)throw Error('Unexpected shared-optics soil ShaderChunk');
 const tone=F01_SOIL_GLSL.replace('if (uF01Soil != 0)','if (true)');
 if(tone===F01_SOIL_GLSL)throw Error('Missing F01-only scope in original soil shader');
 const local=`
   {
    vec2 world=vMapUv*2.;
    vec2 warp=texture2D(normalMap,world*.043).rg-.5;
    vec2 macroUV=world*.033,uv2=vMapUv+.17*warp+.07*sin(world.yx*.9);
    float basin=texture2D(map,macroUV).g;
    float soilPatch=texture2D(roughnessMap,macroUV*2.7).g;
    vec3 albedo=texture2D(map,uv2).rgb;
    vec3 orm=texture2D(roughnessMap,uv2).rgb;
    vec3 detail=texture2D(map,mat2(.79,.61,-.61,.79)*uv2*.311).rgb;
    float varTone=clamp(.65+detail.g*2.,.69,1.26);
    vec3 fines=texture2D(map,uv2*3.47+warp*.13).rgb;
    vec2 hollow=world-(world.x<0.?vec2(-7.,38.):world.y>7.?vec2(15.,12.9):vec2(6.,1.));
    float shore=1.-smoothstep(.78,1.45,length(hollow/vec2(2.,.74))+.42*warp.x);
    float wet=1.-smoothstep(.04,.19,basin+.075*(soilPatch-.5));
    vec3 soil=mix(albedo,detail,.15+.26*soilPatch);
    float sand=texture2D(map,world*.114+warp*.13).r;
    float grit=smoothstep(.07,.29,sand+.21*warp.y);
    // Three PBR is independent of native WebGL lighting; align the colour
    // input first, and let the existing shared scene's real lights render it.
    vec4 base=vec4(diffuse,diffuseColor.a);
    base.rgb=mix(base.rgb,soil,.52+.29*grit)*orm.r*varTone;
    base.rgb*=mix(vec3(.71,.64,.59),vec3(1.34,1.27,1.19),grit);
    base.rgb*=1.-.66*shore;
    base.rgb*=.74+.26*smoothstep(.0,.74,length(world));
    wet=max(wet,shore);
    base.rgb*=mix(vec3(1.13,1.04,.91),vec3(.54,.46,.39),wet);
    base.rgb*=clamp(.68+2.35*fines.g,.62,1.52);
    orm.g=mix(orm.g,.41,wet*wet);
    ${tone}
    diffuseColor.rgb=max(vec3(.0),base.rgb);
    roughnessFactor=clamp(mix(.79,orm.g,.72),.16,1.);
   }`;
 shader.fragmentShader=shader.fragmentShader.replace(anchor,anchor+'\n'+local);
 return shader;
}
export async function applyFrozenGroundMaterial(T,out,m,d){
 if(!isFrozenGround(m,d)||!out.isMeshStandardMaterial)return false;
 let tex;try{tex=await maps(T);}catch(e){
  // If a local art texture unexpectedly fails, authentic survey still works.
  console.warn('F01 optical ground material fallback',e);return false;
 }
 out.map=tex.basecolor;out.normalMap=tex.normal_gl;out.normalMapType=0;
 out.normalScale.set(1.14,1.14);out.roughnessMap=tex.orm;out.aoMap=tex.orm;
 out.roughness=1;out.aoMapIntensity=.45;out.metalness=0;
 const prior=out.onBeforeCompile;out.onBeforeCompile=function(shader,renderer){
  prior?.call(this,shader,renderer);patchGroundShader(shader);
 };
 // Same standard PBR geometry + no extra draw/pass; use a distinct program.
 out.customProgramCacheKey=()=> 'geolab-f01-optics-ground-v2';
 out.needsUpdate=true;
 return true;
}
