// GeoLab E01-only visual ground, same context in exterior and actual optics.
let isE01=false;
export function observeE01GroundMission(mission){isE01=mission==='E01';}
export const E01_ASSET_PINS=Object.freeze({
 'early-career/terrain-bare-stage5-material.glb':'f44dd754b5304b0948e35616007a5157b900b97a85e7262e063398fb7d068ef3',
 'early-career/e01-outer-landscape.glb':'a21310149f1b0f6a15e6356471b4ddacd5a066d4c7aa71fa3d5d03c9dacd376c',
 'early-career/e01-access-approach.glb':'eea505873a1902e2eb790480b948602ba7436dcb013e906c52a62c016db4fb8f',
 'kits/kit-e01-decor.glb':'5da86dbfe68ab5debcf703008e2b2b121f8a8edf813a0523faa0b0665a15c55a',
});
export const E01_GROUND_CONTEXT_ROWS=Object.freeze([
 {id:'e01-outer-landscape',file:'early-career/e01-outer-landscape.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
 {id:'e01-access-approach',file:'early-career/e01-access-approach.glb',position:[0,0,0],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true},
]);
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
export async function verifyE01GroundAsset(rel,raw){
 if(!isE01||!E01_ASSET_PINS[rel])return null;
 const sha=await digest(raw);if(sha!==E01_ASSET_PINS[rel])throw Error('E01 ground context pin mismatch: '+rel);
 return sha;
}
export function e01GroundKind(key,sha,mat){
 if(!isE01||sha!==E01_ASSET_PINS[key]||!sha)return 0;
 if(key==='early-career/terrain-bare-stage5-material.glb'&&mat==='Field_clay')return 1;
 if(key==='early-career/e01-outer-landscape.glb'||key==='early-career/e01-access-approach.glb'){
  if(mat==='ROAD / outer asphalt')return 2;
  if(mat==='LANDSCAPE / lawn 0')return 3;
  if(mat==='ROAD / compacted gray gravel')return 4;
 }
 if(key==='kits/kit-e01-decor.glb'&&mat==='ConcreteRoad')return 5;
 return 0;
}
// Optics validates exact bytes at fetch; this wrapper supplies already-pinned hash.
export const e01OpticalGroundKind=(key,mat)=>e01GroundKind(key,E01_ASSET_PINS[key],mat);
export function e01NativeGroundSelection(key,sha,mat){
 const kind=e01GroundKind(key,sha,mat);
 if(kind===1)return {name:'earth',strength:.97,rough:.59,tone:1,e01Ground:1};
 if(kind===2)return {name:'asphalt',strength:.9,rough:.62,tone:1,e01Ground:2};
 if(kind===3)return {name:'earth',strength:.22,rough:.25,tone:.84,e01Ground:3};
 if(kind===4)return {name:'earth',strength:.9,rough:.52,tone:.93,e01Ground:4};
 // Keep native concrete road shading untouched; its existing concrete rule works.
 return null;
}
const old=new WeakMap();
export function bindE01Ground(gl,uni,kind){
 if(old.get(uni)===kind)return;
 old.set(uni,kind);gl.uniform1i(uni.uE01GroundKind,kind);
}
// Exactly same tone body used for native and optical ground. Existing map readings
// from the original shader; no extra texture reads or geometry added here.
export const E01_SOIL_GLSL=`
  if(uE01GroundKind==1){
    vec2 plot=world+warp*3.1;
    float drift=2.3*sin(plot.x*.084+plot.y*.059)+1.4*sin(plot.y*.177-plot.x*.061);
    float strata=.53*sin(plot.x*.106+plot.y*.051)+.29*sin(plot.y*.084-plot.x*.059)+.18*sin((plot.x+plot.y)*.223+1.6);
    float layer=clamp(.54+.29*strata+.23*(soilPatch-.5)+.16*(grit-.5),0.,1.);
    base.rgb*=mix(vec3(.82,.80,.77),vec3(1.25,1.20,1.09),smoothstep(.15,.87,layer));
    // Early compacted construction edge, no markings or raised geometry at measured gate.
    vec2 a=(plot-vec2(-83.,-14.))/vec2(13.,6.);
    vec2 b=(plot-vec2(-48.,-20.))/vec2(16.,10.);
    vec2 c=(plot-vec2(-34.,10.))/vec2(20.,15.);
    vec2 d=(plot-vec2(39.,53.))/vec2(29.,16.);
    float crumble=.14*drift+.31*(soilPatch-.5)+.18*(grit-.5);
    float mineral=max(max((1.-smoothstep(.22,1.28,length(vec2(a.x+.18*a.y,a.y))+crumble))*.72,
                 (1.-smoothstep(.12,1.22,length(vec2(b.x-.28*b.y,b.y))-.65*crumble))*.76),
                 max((1.-smoothstep(.16,1.24,length(vec2(c.x+.20*c.y,c.y))+.72*crumble))*.62,
                 (1.-smoothstep(.25,1.17,length(vec2(d.x-.24*d.y,d.y))-.54*crumble))*.63));
    base.rgb=mix(base.rgb,base.rgb*vec3(1.43,1.45,1.48)+vec3(.024,.022,.017)*(.66+.56*grit),min(.81,mineral*(.68+.46*soilPatch)));
    // A very light irregular clay turnoff AFTER the actual concrete hardstanding.
    float tail=clamp((world.x+57.)/33.,0.,1.);
    float turnY=-26.1+4.4*tail*tail;
    float clear=(1.-smoothstep(2.0,4.0,abs(world.y-turnY)+.16*drift))*smoothstep(-58.,-55.,world.x)*(1.-smoothstep(-35.,-23.,world.x));
    base.rgb*=1.+clear*vec3(.16,.15,.10);
    // Exact yard/lawn transition from 0 to -0.06 m outside native lot.
    float edge=min(min(world.x+100.,160.-world.x),min(world.y+40.,160.-world.y));
    float recession=5.1+4.4*strata+1.7*drift;
    float broad=1.-smoothstep(.35,max(1.4,recession+3.8),edge+(grit-.5)*2.1);
    float tufts=(1.-smoothstep(.5,max(1.4,recession+12.),edge+.8*warp.y))*smoothstep(.36,.74,layer+.13*drift+.27*(soilPatch-.5));
    float growth=clamp(broad*(.78+.22*grit)+tufts*.55,0.,1.);
    float entryClear=(1.-smoothstep(4.5,8.,abs(world.y+26.1)))*(1.-smoothstep(-93.,-86.,world.x));
    growth*=1.-entryClear;
    base.rgb=mix(base.rgb,vec3(.18,.27,.11)*(.67+.39*grit+.18*soilPatch),growth);
  }else if(uE01GroundKind==2){
    // True existing aged_asphalt maps. Match the old outer road across approach.
    base.rgb=mix(vec3(.105,.115,.115),mix(albedo,detail,.15),.75)*(.86+.14*grit)*orm.r+vec3(.009,.010,.009);
    orm.g=clamp(orm.g,.54,.99);
  }else if(uE01GroundKind==3){
    float lawn=.66+.24*soilPatch+.29*grit+.15*sin(world.x*.038+world.y*.062);
    base.rgb=vec3(.18,.27,.11)*lawn;orm.g=.94;
  }else if(uE01GroundKind==4){
    base.rgb=mix(vec3(.31,.30,.27),mix(albedo,detail,.22),.64)*(.87+.16*grit)*orm.r;
    orm.g=clamp(orm.g,.65,1.);
  }
`;
export const mapRepeat=kind=>kind===2?.8:kind===4?1.25:kind===5?3.2:2;
export const E01_TEXTURE_PINS=Object.freeze({
 clay_loam_basecolor:'619df52076b012a32b9c56ebe1235207ae0e39ee89afa704ae082dcd4ee338f2',
 clay_loam_normal_gl:'b068f973ef1a319e949383f1c28cb3a192d59882fb83aaf3390eeb97c086163e',
 clay_loam_orm:'c066c0a18ced1e1b1b95e8000a22346c807686408a067b6ef05a86046ab9b99a',
 aged_asphalt_basecolor:'931bce9d92db375b19bcea6d910f1c9621f65c32bf2e75330dc9fdd6412938f2',
 aged_asphalt_normal_gl:'a4baa62e80a79759caaec0ffd860f553f363d7718b22e7dae3a7008477bbaec0',
 aged_asphalt_orm:'bdb4264c89831d8f3e3f31fec64895325c2680924eb8a5d3f083ed9eac63ec94',
 crushed_granite_basecolor:'c1ac17b19057c2c9257a6c962ee217fe8de46c9e8b7687236b04f21056a274f5',
 crushed_granite_normal_gl:'3df6b8038596b374503bc8d39057b5ed1e08daa67449ed485148a713b422f132',
 crushed_granite_orm:'7a945ab0bcd8dc1efb844a50dbd892c5381ca1d2cbc6de6f8a2cbd182c0585fb',
 concrete_wall_004:'446261c8d9ae49e5ca9858fe590a71a53cbd3c3b5fcf54f6adcc5c14a649c14f',
});
const maps=new WeakMap();
async function loadMap(T,root,key,sha){
 const concrete=key==='concrete_wall_004';
 const path=concrete?'geo/terrain/concrete_wall_004.jpg':'tools/career-second-dot-visual-reference/05/textures/'+key+'.png';
 const url=new URL(path,root);if(url.origin!==location.origin)throw Error('E01 ground texture outside origin');
 const response=await fetch(url,{credentials:'same-origin'});if(!response.ok)throw Error('Missing ground texture: '+path);
 const raw=await response.arrayBuffer();if(await digest(raw)!==sha)throw Error('E01 ground texture pin: '+path);
 const bmp=await createImageBitmap(new Blob([raw],{type:concrete?'image/jpeg':'image/png'}),{colorSpaceConversion:'none'});
 const canvas=document.createElement('canvas');canvas.width=bmp.width;canvas.height=bmp.height;canvas.getContext('2d').drawImage(bmp,0,0);bmp.close();
 const tx=new T.CanvasTexture(canvas);tx.colorSpace=concrete||key.endsWith('_basecolor')?T.SRGBColorSpace:T.NoColorSpace;
 tx.flipY=false;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4;tx.needsUpdate=true;
 return tx;
}
export async function loadE01OpticsGround(T,root){
 if(!maps.has(T))maps.set(T,Promise.all(Object.entries(E01_TEXTURE_PINS).map(async([k,v])=>[k,await loadMap(T,root,k,v)])).then(Object.fromEntries).catch(e=>{maps.delete(T);throw e;}));
 return maps.get(T);
}
// The current E01 ground/road sources have identity node+group transforms,
// positions baked in glTF E,Zup,-N. No vertex or normal is modified.
export function e01GroundUV(T,geo,values,count,kind){
 const uv=new Float32Array(count*2),repeat=mapRepeat(kind);
 for(let i=0;i<count;i++){uv[i*2]=values[i*3]/repeat;uv[i*2+1]=-values[i*3+2]/repeat;}
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));
}
export function patchE01OpticsGroundShader(shader,kind){
 const anchor='#include <roughnessmap_fragment>';
 if(shader.fragmentShader.split(anchor).length!==2)throw Error('E01 optics ground ShaderChunk anchor differs');
 const tone=E01_SOIL_GLSL.replaceAll('uE01GroundKind',String(kind)),repeat=String(mapRepeat(kind))+((kind===1||kind===3)?'.0':'');
 const local=`
   {
    vec2 world=vMapUv*${repeat};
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
    vec4 base=vec4(diffuse,diffuseColor.a);
    base.rgb=mix(base.rgb,soil,.52+.29*grit)*orm.r*varTone;
    base.rgb*=mix(vec3(.71,.64,.59),vec3(1.34,1.27,1.19),grit);
    base.rgb*=1.-.66*shore;
    base.rgb*=.74+.26*smoothstep(.0,.74,length(world));
    wet=max(wet,shore);base.rgb*=mix(vec3(1.13,1.04,.91),vec3(.54,.46,.39),wet);
    base.rgb*=clamp(.68+2.35*fines.g,.62,1.52);orm.g=mix(orm.g,.41,wet*wet);
    ${tone}
    diffuseColor.rgb=max(vec3(.0),base.rgb);
    roughnessFactor=clamp(mix(.79,orm.g,.72),.16,1.);
   }`;
 shader.fragmentShader=shader.fragmentShader.replace(anchor,anchor+'\n'+local);return shader;
}
export function applyE01OpticsGround(mat,kind,loaded){
 if(!mat.isMeshStandardMaterial||!kind||!loaded)return false;
 if(kind===5){
  mat.map=loaded.concrete_wall_004;mat.bumpMap=loaded.concrete_wall_004;mat.bumpScale=.012;
  mat.color.setRGB(.58,.55,.49);mat.roughness=.83;mat.metalness=0;mat.needsUpdate=true;return true;
 }
 if(kind===1)mat.color.setRGB(.4,.26,.14);
 const name=kind===2?'aged_asphalt':kind===4?'crushed_granite':'clay_loam';
 mat.map=loaded[name+'_basecolor'];mat.normalMap=loaded[name+'_normal_gl'];mat.normalMapType=0;
 mat.normalScale.set(.95,.95);mat.roughnessMap=loaded[name+'_orm'];mat.aoMap=loaded[name+'_orm'];mat.aoMapIntensity=.40;
 mat.metalness=0;mat.roughness=1;
 const prior=mat.onBeforeCompile;mat.onBeforeCompile=function(shader,renderer){prior?.call(this,shader,renderer);patchE01OpticsGroundShader(shader,kind);};
 mat.customProgramCacheKey=()=> 'geolab-e01-context-'+kind;mat.needsUpdate=true;
 return true;
}
