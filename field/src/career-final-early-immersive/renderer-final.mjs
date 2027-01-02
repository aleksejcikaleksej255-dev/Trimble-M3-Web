import {createFieldFX,scatter} from './field-effects.mjs';
import {paintedBase} from '../career-bright-day-lookdev/bright-config.mjs';
import {branchTexture} from './surface.mjs';
import {mul,place,trs,point,normalMatrix,lookAt,perspective,ortho,norm,add,sub,dot,scale} from '../career-live-viewer/math.mjs';
import {accessor,collectMeshes} from '../career-live-viewer/glb.mjs';
import {loadIbl} from '../../tools/career-sky-ibl/webgl-ibl.mjs';
import {sceneFragmentWithIbl,SKY_FRAGMENT_IBL} from '../career-ibl-adapter/shader-ibl.mjs?v=workface-rig1';
import {macroFogFragment} from '../career-horizon-ibl-viewer/macro-fog.mjs';
import {validateEarlyFarProfile as validateMacroProfile} from './final-config.mjs';
import {groundSelection,groundDetailFragment,GROUND_UNIFORMS,loadGroundDetail} from './surface.mjs';
const V=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNormal;layout(location=2) in vec2 aUV;layout(location=3) in vec4 aColor;
uniform mat4 uModel,uVP,uLightVP;uniform mat3 uNormal;uniform vec4 uInstSeed;out vec3 vPos,vNormal,vLocal,vCrownN;out vec2 vUV;out vec4 vColor,vLight,vInstSeed;
void main(){vec4 p=uModel*vec4(aPos,1.);vPos=p.xyz;vLocal=aPos;vNormal=normalize(uNormal*aNormal);vUV=aUV;vColor=aColor;vCrownN=normalize(uNormal*(aPos-vec3(0.,5.2,0.)+vec3(0.,.001,0.)));vLight=uLightVP*p;vInstSeed=uInstSeed;gl_Position=uVP*p;}`;
const F=`#version 300 es
precision highp float;in vec3 vPos,vNormal,vLocal,vCrownN;in vec2 vUV;in vec4 vColor,vLight,vInstSeed;out vec4 frag;
uniform vec3 uEye,uSun,uSunColor,uMoon,uMoonColor,uSkyTop,uSkyGround,uFogColor;
uniform float uAmbient,uSunGain,uMoonGain,uFogNear,uFogFar,uFogStrength;
uniform int uSpotCount,uShadows;
uniform vec3 uSpotPositions[5],uSpotDirections[5],uSpotColors[5];uniform vec4 uSpotParams[5];
uniform vec4 uBase;uniform vec3 uEmissive;uniform float uMetal,uRough,uCutoff,uUnlit,uShadowTexel,uNormScale,uAOStrength;uniform highp sampler2D uMap,uShadow,uMRMap,uNormMap,uAOMap;uniform int uAlphaMode,uHasMR,uHasNorm,uHasAO;
vec3 encodeSRGB(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
void main(){vec4 base=uBase*vColor*texture(uMap,vUV);if(uAlphaMode==1&&base.a<uCutoff)discard;
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;float nd=max(0.,dot(n,uSun));vec3 view=normalize(uEye-vPos);vec3 halfv=normalize(view+uSun);
vec3 q=vLight.xyz/vLight.w*.5+.5;float shade=1.;if(uShadows==1&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z>0.&&q.z<1.){float bias=max(.000032,.00018*(1.-nd));shade=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){shade+=q.z-bias<=texture(uShadow,q.xy+vec2(float(i),float(j))*uShadowTexel).r?1.:0.;}shade/=9.;
       float rim=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
       shade=mix(1.,shade,smoothstep(.002,.063,rim));}
vec3 sky=mix(uSkyGround,uSkyTop,n.z*.5+.5)*uAmbient+vec3(.04)*uAmbient;
float spec=pow(max(0.,dot(n,halfv)),mix(128.,8.,uRough))*nd*shade*uSunGain;
vec3 irradiance=sky+nd*shade*uSunColor*uSunGain+max(0.,dot(n,uMoon))*uMoonColor*uMoonGain;
for(int i=0;i<5;i++){
 if(i>=uSpotCount)break;
 vec4 params=uSpotParams[i];if(params.x<=.001)continue;
 vec3 offset=vPos-uSpotPositions[i];float dist=length(offset);if(dist<.01||dist>=params.y)continue;
 vec3 ray=offset/dist;float cone=dot(ray,uSpotDirections[i]);if(cone<=params.w)continue;
 float t=clamp((cone-params.w)/max(.0001,params.z-params.w),0.,1.),edge=clamp((params.y-dist)/max(1.,params.y*.26),0.,1.);
 float fall=params.x*t*t*(3.-2.*t)*edge*edge*(3.-2.*edge)*min(1.,pow(12./max(12.,dist),2.));
 irradiance+=fall*uSpotColors[i]*max(0.,dot(n,-ray));
}
vec3 lit=base.rgb*irradiance*(1.-.25*uMetal)+mix(vec3(.05),base.rgb,uMetal)*spec*.75+uEmissive;
vec3 col=mix(lit,base.rgb+uEmissive,uUnlit);float fog=smoothstep(uFogNear,uFogFar,distance(uEye,vPos));col=mix(col,uFogColor,fog*uFogStrength);
col=col/(1.+col*.28);frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);}`;
const SKYV=`#version 300 es
out vec2 vUV;void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);vUV=p*.5+.5;gl_Position=vec4(p,.999,1.);}`;
const SKYF=`#version 300 es
precision mediump float;in vec2 vUV;out vec4 frag;uniform vec3 uTop,uHorizon;
void main(){vec3 c=mix(uHorizon,uTop,smoothstep(.15,.95,vUV.y));c=mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));frag=vec4(clamp(c,0.,1.),1.);}`;
const DV=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=2) in vec2 aUV;out vec2 vMask;uniform mat4 uMVP;void main(){vMask=aUV;gl_Position=uMVP*vec4(aPos,1.);}`;
const DF=`#version 300 es
precision mediump float;in vec2 vMask;uniform sampler2D uLeaf;uniform bool uCut;void main(){if(uCut&&texture(uLeaf,vMask).a<.35)discard;}`;
function program(gl,vs,fs){const compile=(type,source)=>{let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};const p=gl.createProgram(),v=compile(gl.VERTEX_SHADER,vs),f=compile(gl.FRAGMENT_SHADER,fs);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.deleteShader(v);gl.deleteShader(f);return p;}
const attr=(gl,loc,v,n)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0);return b;};
function makeNormals(p,idx){const n=new Float32Array(p.length);for(let i=0;i<idx.length;i+=3){const ia=idx[i]*3,ib=idx[i+1]*3,ic=idx[i+2]*3,ab=[p[ib]-p[ia],p[ib+1]-p[ia+1],p[ib+2]-p[ia+2]],ac=[p[ic]-p[ia],p[ic+1]-p[ia+1],p[ic+2]-p[ia+2]],v=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(let a of [ia,ib,ic])for(let k=0;k<3;k++)n[a+k]+=v[k];}for(let i=0;i<n.length;i+=3){const d=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=d;n[i+1]/=d;n[i+2]/=d;}return n;}
const defaultMaterial={pbrMetallicRoughness:{baseColorFactor:[.76,.76,.76,1],metallicFactor:0,roughnessFactor:1}};
function validatedIblMaterial(base,override,extensions) {
 const valid=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
 const ior=extensions?.KHR_materials_ior?.ior??1.5,c=extensions?.KHR_materials_clearcoat||{};
 const ext={...base,f0:valid(ior,1,3)?((ior-1)/(ior+1))**2:.04,coat:valid(c.clearcoatFactor,0,1)?c.clearcoatFactor:0,
           coatRough:valid(c.clearcoatRoughnessFactor,0,1)?c.clearcoatRoughnessFactor:0};
 if(!override)return ext;
 const v=override,co=v.baseColorLinear;
 if(!Array.isArray(co)||co.length!==4||!co.every(x=>valid(x,0,1))||!valid(v.metallic,0,1)||!valid(v.roughness,0,1)||
    (v.ior!==undefined&&!valid(v.ior,1,3))||(v.coatWeight!==undefined&&!valid(v.coatWeight,0,1))||
    (v.coatRoughness!==undefined&&!valid(v.coatRoughness,0,1)))throw Error('invalid opt-in IBL material palette');
 return {...ext,base:[...co],metal:v.metallic,rough:v.roughness,f0:v.ior===undefined?ext.f0:((v.ior-1)/(v.ior+1))**2,
         coat:v.coatWeight??0,coatRough:v.coatRoughness??0};
}
export function createRenderer(canvas,{pixelRatio=1.5,allowIbl=true}={}){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL2 недоступен. Проверьте драйвер/аппаратное ускорение.');
 const shader=program(gl,V,F),shadowShader=program(gl,DV,DF),skyShader=program(gl,SKYV,SKYF),skyTopLoc=gl.getUniformLocation(skyShader,'uTop'),skyHorizonLoc=gl.getUniformLocation(skyShader,'uHorizon'),skyVAO=gl.createVertexArray(),u=name=>gl.getUniformLocation(shader,name);
 const uniformNames=['uModel','uVP','uLightVP','uNormal','uEye','uSun','uBase','uEmissive','uMetal','uRough','uCutoff','uUnlit','uShadowTexel','uMap','uShadow','uAlphaMode','uInstSeed','uMRMap','uNormMap','uAOMap','uHasMR','uHasNorm','uHasAO','uNormScale','uAOStrength','uSunColor','uMoon','uMoonColor','uSkyTop','uSkyGround','uFogColor','uAmbient','uSunGain','uMoonGain','uFogNear','uFogFar','uFogStrength','uSpotCount','uShadows','uSpotPositions[0]','uSpotDirections[0]','uSpotColors[0]','uSpotParams[0]'];
 const getUniforms=(p,more=[])=>Object.fromEntries([...uniformNames,...more].map(name=>[name,gl.getUniformLocation(p,name)]));
 const baseUni=getUniforms(shader),du=gl.getUniformLocation(shadowShader,'uMVP');
 const white=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,white);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const maxShadowSize=Math.min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE)),shadow=gl.createTexture();let shadowSize=maxShadowSize;gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const fx=createFieldFX(gl,program,scatter);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('shadow framebuffer unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const cut=gl.getUniformLocation(shadowShader,'uCut'),leaf=gl.getUniformLocation(shadowShader,'uLeaf');
 let shadowDirty=true,lightVP,sun=norm([-0.54,-0.43,.74]),ratio=pixelRatio;
 let lighting={skyTop:[.40,.61,.77],skyHorizon:[.56,.69,.78],skyGround:[.28,.27,.25],ambient:.69,sunDirection:sun,sunColor:[1,.95,.79],sunGain:1,
   moonDirection:[0,0,1],moonColor:[.45,.64,1],moonGain:0,spotCount:0,spotPositions:new Float32Array(15),spotDirections:new Float32Array(15),spotColors:new Float32Array(15),spotParams:new Float32Array(20),
   fogColor:[.40,.54,.67],fogNear:160,fogFar:600,fogStrength:.4,shadowEnabled:true};
 const dotCityShaderKey=key=>typeof key==='string'&&key.startsWith('v8-city/');
 const dotCitySeed=id=>{let h=2166136261>>>0;for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return [(h&1023)/1023,((h>>>10)&1023)/1023,((h>>>20)&1023)/1023,((h>>>8)&1023)/1023];};
 const prepared=new Map(),items=[],warnings=new Set(),assetInstances=new Map();let dynamicShadows=true,shadowTime=-Infinity;
 let iblPrograms=null,activeIbl=null,iblRequest=null,iblError=null,iblGain=1;
 let activeGround=null,groundRequest=null,groundError=null,lastGroundRelease=null,lastGroundDraws=0;
 const groundPrograms=new Map();
 function ensureGroundProgram(usingIbl,macro){
   const key=`${usingIbl}:${Boolean(macro)}`;if(groundPrograms.has(key))return groundPrograms.get(key);
   let f=usingIbl?sceneFragmentWithIbl(F):F;if(macro)f=macroFogFragment(f,usingIbl);
   let gCode=groundDetailFragment(f,usingIbl);if(usingIbl)gCode=gCode.replace('frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);','frag=vec4(gradeInline(encodeSRGB(col)),uAlphaMode==2?base.a:1.);');const scene=program(gl,V,gCode);
   const extra=usingIbl?['uIblSpec','uIblBrdf','uIblSH[0]','uIblMaxLod','uIblGain','uF0','uCoat','uCoatRough']:macro?['uMacroSkyHorizon','uMacroViewHeight']:[];
   const p={scene,uni:getUniforms(scene,[...extra,...GROUND_UNIFORMS])};groundPrograms.set(key,p);return p;
 }
 function disableGroundDetail(){
   groundRequest?.abort();groundRequest=null;
   if(activeGround){const count=activeGround.textures.size,gpuBytes=activeGround.gpuBytes;lastGroundRelease={textures:count,gpuBytes,allDeleted:activeGround.dispose()};activeGround=null;}
   for(const p of groundPrograms.values())gl.deleteProgram(p.scene);groundPrograms.clear();groundError=null;
 }
 async function setGroundDetail(url,{signal}={}){
   groundRequest?.abort();const req=new AbortController();groundRequest=req;groundError=null;if(signal?.aborted)req.abort();
   const relay=()=>req.abort();signal?.addEventListener('abort',relay,{once:true});let value=null;
   try{ensureGroundProgram(Boolean(activeIbl),lastMacro);value=await loadGroundDetail(gl,url,{signal:req.signal});
       if(req.signal.aborted||groundRequest!==req){value.dispose();return false;}
       activeGround?.dispose();activeGround=value;return true;
   }catch(e){if(value)value.dispose();if(!req.signal.aborted&&groundRequest===req)groundError=String(e?.message||e);return false;}
   finally{signal?.removeEventListener('abort',relay);if(groundRequest===req)groundRequest=null;}
 }
 canvas.addEventListener('webglcontextlost',disableGroundDetail);
 const macroPrograms={scalar:null,ibl:null};let lastMacro=false,lastNear=0,lastFar=1200,lastDepthBits=0,lastShadowDraws=0,lastRelease=null;
 function ensureMacro(usingIbl){
  const key=usingIbl?'ibl':'scalar';if(macroPrograms[key])return macroPrograms[key];
  const fragment=macroFogFragment(usingIbl?sceneFragmentWithIbl(F):F,usingIbl);
  let mCode=fragment;if(usingIbl)mCode=mCode.replace('frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);','frag=vec4(gradeInline(encodeSRGB(col)),uAlphaMode==2?base.a:1.);');const scene=program(gl,V,mCode);
  const extra=usingIbl?['uIblSpec','uIblBrdf','uIblSH[0]','uIblMaxLod','uIblGain','uF0','uCoat','uCoatRough']:['uMacroSkyHorizon','uMacroViewHeight'];
  return macroPrograms[key]={scene,uni:getUniforms(scene,extra)};
 }
 function releaseOwned(resources){
   for(const v of resources.vaos)gl.deleteVertexArray(v);
   for(const b of resources.buffers)gl.deleteBuffer(b);
   for(const t of resources.textures)gl.deleteTexture(t);
   return {vaos:resources.vaos.length,buffers:resources.buffers.length,textures:resources.textures.size,
    geometryBytes:resources.geometryBytes,textureBytes:resources.textureBytes,
    allDeleted:resources.vaos.every(v=>!gl.isVertexArray(v))&&resources.buffers.every(b=>!gl.isBuffer(b))&&[...resources.textures].every(t=>!gl.isTexture(t))};
 }
 function removeMacroAsset(id,key){
   const a=assetInstances.get(id),data=prepared.get(key);
   if(!a||!data||a.data!==data||!a.macroOnly||!data.transientMacro)throw Error('not a transient macro asset');
   if([...assetInstances.values()].some(x=>x!==a&&x.data===data))throw Error('cannot dispose shared asset');
   for(let i=items.length-1;i>=0;i--)if(items[i].assetId===id)items.splice(i,1);
   assetInstances.delete(id);prepared.delete(key);lastRelease=releaseOwned(data.resources);return {...lastRelease};
 }

 function ensureIblPrograms(){
   if(iblPrograms)return iblPrograms;
   const scene=program(gl,V,sceneFragmentWithIbl(F));let sky;
   try{sky=program(gl,SKYV,SKY_FRAGMENT_IBL);}
   catch(err){gl.deleteProgram(scene);throw err;}
   const uni=getUniforms(scene,['uIblSpec','uIblBrdf','uIblSH[0]','uIblMaxLod','uIblGain','uF0','uCoat','uCoatRough']);
   const skyUni=Object.fromEntries(['uSpec','uDome','uUseDome','uBlueHour','uRight','uUp','uForward','uTanHalfFov','uAspect','uIblGain'].map(n=>[n,gl.getUniformLocation(sky,n)]));
   return iblPrograms={scene,sky,uni,skyUni};
 }
 function disableEnvironment(){
   iblRequest?.abort();iblRequest=null;activeIbl?.value.dispose();activeIbl=null;iblError=null;
 }
 async function setEnvironment(manifestUrl,key,{signal,gain=1,lightingFrame}={}){
   if(!allowIbl){iblError='IBL disabled by profile';return false;}
   if(key!=='day'&&key!=='blue-hour')throw Error('unsupported IBL sky key');
   if(!Number.isFinite(gain)||gain<0||gain>4)throw Error('bad IBL gain');
   iblRequest?.abort();const req=new AbortController();iblRequest=req;iblError=null;
   const relay=()=>req.abort();if(signal?.aborted)req.abort();else signal?.addEventListener('abort',relay,{once:true});
   let value=null;
   try{
     if(req.signal.aborted)return false;
     ensureIblPrograms();value=await loadIbl(gl,manifestUrl,key,{signal:req.signal});
     if(req.signal.aborted||iblRequest!==req){value.dispose();return false;}
     const gpuErr=gl.getError();if(gpuErr!==gl.NO_ERROR)throw Error('IBL GPU upload error '+gpuErr);
     // No RAF between lighting frame and environment commit; previous mode remains while loading.
     if(lightingFrame)setLighting(lightingFrame);
     const previous=activeIbl;activeIbl={key,value};iblGain=gain;previous?.value.dispose();value=null;
     return true;
   }catch(err){
     value?.dispose();
     if(!req.signal.aborted&&iblRequest===req){iblError=String(err?.message||err);warnings.add('IBL unavailable; scalar or prior sky retained');}
     return false;
   }finally{
     if(iblRequest===req)iblRequest=null;
     signal?.removeEventListener('abort',relay);
   }
 }
 canvas.addEventListener('webglcontextlost',disableEnvironment);
 let nearSun=null;const updateShadowMatrix=()=>{ // authored site: 260×200 m, broad shadow map; no per-frame regeneration.
 const center=nearSun||[30,60,8],lightEye=add(center,scale(sun,350));lightVP=mul(nearSun?ortho(-32,32,-32,32,260,420):ortho(-168,168,-166,166,110,590),lookAt(lightEye,center));};updateShadowMatrix();
 async function texture(glb,idx,cache,resources,linear=false){
  if(idx===undefined)return white;
  const t=glb.json.textures?.[idx],effective=glb.json.samplers?.[t?.sampler]||{};
  const rawKey=resources.transientMacro?JSON.stringify([t?.source,effective.wrapS??gl.REPEAT,effective.wrapT??gl.REPEAT,effective.minFilter??gl.LINEAR_MIPMAP_LINEAR,effective.magFilter??gl.LINEAR]):idx;const cacheKey=linear?"L:"+rawKey:rawKey;
  if(cache.has(cacheKey))return cache.get(cacheKey);
  const image=glb.json.images?.[t?.source],view=glb.json.bufferViews?.[image?.bufferView];if(!view||view.buffer!==0||!['image/png','image/jpeg','image/webp'].includes(image.mimeType)){warnings.add('unsupported image; base factor used');return white;}
  const bytes=new Uint8Array(glb.bin,view.byteOffset||0,view.byteLength),bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType}),{colorSpaceConversion:'none'});
  const tex=gl.createTexture(),sampler=glb.json.samplers?.[t.sampler]||{};resources.textures.add(tex);
  for(let w=bitmap.width,h=bitmap.height;;w=Math.max(1,w>>1),h=Math.max(1,h>>1)){resources.textureBytes+=w*h*4;if(w===1&&h===1)break;}
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,linear?gl.RGBA8:gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);bitmap.close();
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,sampler.wrapS??gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,sampler.wrapT??gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,sampler.minFilter??gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,sampler.magFilter??gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);cache.set(cacheKey,tex);return tex;
 }
 async function prepare(key,glb,{materialOverrides=null,transientMacro=false,sourceSHA256=null}={}){
  const paletteSignature=JSON.stringify([materialOverrides,sourceSHA256]);
  if(prepared.has(key)){const old=prepared.get(key);if(old.paletteSignature!==paletteSignature||old.transientMacro!==transientMacro)throw Error('prepared asset contract changed');return old;}
  const resources={transientMacro,buffers:[],vaos:[],textures:new Set(),geometryBytes:0,textureBytes:0};
  try{
  const mats=[],textures=new Map();for(const m of [...(glb.json.materials||[]),defaultMaterial]){const p=m.pbrMetallicRoughness||{},info=p.baseColorTexture,tf=info?.extensions?.KHR_texture_transform||{},tex=await texture(glb,info?.index,textures,resources);const dotCity=dotCityShaderKey(key);
        const mrTex=dotCity?await texture(glb,p.metallicRoughnessTexture?.index,textures,resources,true):white;
        const normTex=dotCity?await texture(glb,m.normalTexture?.index,textures,resources,true):white;
        const aoTex=dotCity?await texture(glb,m.occlusionTexture?.index,textures,resources,true):white;
        if(!dotCity&&(m.normalTexture||m.occlusionTexture||p.metallicRoughnessTexture))warnings.add('normal/occlusion/metalness maps approximated by scalar material');
        mats.push({dotCity,mrTex,normTex,aoTex,hasMR:+(mrTex!==white),hasNorm:+(normTex!==white),hasAO:+(aoTex!==white),normScale:m.normalTexture?.scale??1,aoStrength:m.occlusionTexture?.strength??1,base:p.baseColorFactor||[1,1,1,1],metal:p.metallicFactor??1,rough:p.roughnessFactor??1,emissive:m.emissiveFactor||[0,0,0],unlit:+!!m.extensions?.KHR_materials_unlit,mode:m.alphaMode==='BLEND'?2:m.alphaMode==='MASK'?1:0,cutoff:m.alphaCutoff??.5,tex,uvSet:tf.texCoord??info?.texCoord??0,tf});
   const base=mats.at(-1),override=materialOverrides?.[m.name];base.base=paintedBase(key,sourceSHA256,m.name,base.base);if(m.name?.startsWith('Leaf ')){
     if(!textures.has('foliage')){
       const tex=gl.createTexture();const tile=branchTexture();
       gl.bindTexture(gl.TEXTURE_2D,tex);
       gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,tile);
       gl.generateMipmap(gl.TEXTURE_2D);
       textures.set('foliage',tex);resources.textures.add(tex);
       resources.textureBytes+=Math.ceil(tile.width*tile.height*16/3);
     }
     base.tex=textures.get('foliage');base.mode=1;base.cutoff=.35;
   }base.groundKey=key;base.groundSHA=sourceSHA256;base.groundMaterial=m.name;base.ibl=validatedIblMaterial(base,override,m.extensions);base.iblOverride=Boolean(override);
  }
  const out=[];for(const mesh of glb.json.meshes||[]){const prim=[];for(const p of mesh.primitives||[]){if((p.mode??4)!==4)throw Error('only triangle GLB primitives supported');
   const pos=accessor(glb,p.attributes.POSITION),count=pos.count;if(pos.n!==3)throw Error('POSITION must be VEC3');
   const idx=p.indices===undefined?Uint32Array.from({length:count},(_,i)=>i):accessor(glb,p.indices,{asFloat:false}).values;
   if(idx.length%3||idx.some(i=>i>=count))throw Error('bad triangle indices');
   const normal=p.attributes.NORMAL!==undefined?accessor(glb,p.attributes.NORMAL).values:makeNormals(pos.values,idx);
   if(normal.length!==count*3)throw Error('invalid normal accessor');
   const mat=mats[p.material??mats.length-1]||mats.at(-1),uvIndex=p.attributes['TEXCOORD_'+mat.uvSet];let uv=uvIndex!==undefined?accessor(glb,uvIndex).values:new Float32Array(count*2);
   if(uv.length!==count*2)throw Error('invalid UV accessor');
   const tf=mat.tf;if(tf.offset||tf.scale||tf.rotation){const sin=Math.sin(tf.rotation||0),cos=Math.cos(tf.rotation||0),os=tf.offset||[0,0],sc=tf.scale||[1,1];for(let i=0;i<uv.length;i+=2){const x=uv[i]*sc[0],y=uv[i+1]*sc[1];uv[i]=os[0]+x*cos-y*sin;uv[i+1]=os[1]+x*sin+y*cos;}}
   let color=new Float32Array(count*4).fill(1);if(p.attributes.COLOR_0!==undefined){const c=accessor(glb,p.attributes.COLOR_0);if(c.count!==count||![3,4].includes(c.n))throw Error('invalid vertex color');for(let i=0;i<count;i++)for(let j=0;j<c.n;j++)color[i*4+j]=c.values[i*c.n+j];}
   const vao=gl.createVertexArray();resources.vaos.push(vao);gl.bindVertexArray(vao);
   for(const [loc,values,size] of [[0,pos.values,3],[1,normal,3],[2,uv,2],[3,color,4]]){resources.buffers.push(attr(gl,loc,values,size));resources.geometryBytes+=values.byteLength;}
   const maxIndex=idx.reduce((a,b)=>Math.max(a,b),0),element=maxIndex<=65535?new Uint16Array(idx):idx,ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,element,gl.STATIC_DRAW);resources.buffers.push(ib);resources.geometryBytes+=element.byteLength;
   const center=[0,0,0];for(let i=0;i<count;i++)for(let j=0;j<3;j++)center[j]+=pos.values[i*3+j]/count;
   prim.push({vao,count:idx.length,type:element instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,mat,center,vertices:count,localClipBox:localBox(pos.values)});
  }out.push(prim);}
  gl.bindVertexArray(null);const data={meshes:out,nodes:collectMeshes(glb),paletteSignature,transientMacro,resources,opticFile:key,opticSha:sourceSHA256};prepared.set(key,data);return data;
  }catch(err){gl.bindVertexArray(null);releaseOwned(resources);throw err;}
 }
 // CPU clipping: conservative world AABB reconstructed from actual POSITION and each current model matrix.
 function localBox(pos){
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let j=0;j<pos.length;j++){let v=pos[j],k=j%3;if(!Number.isFinite(v))return null;if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
   return lo.every(Number.isFinite)&&hi.every(Number.isFinite)?{c:lo.map((x,i)=>(x+hi[i])*.5),e:lo.map((x,i)=>(hi[i]-x)*.5)}:null;
 }
 function transformedBox(b,m){
   if(!b||m.some(v=>!Number.isFinite(v)))return null;const c=point(m,b.c),e=b.e;
   return {c,e:[0,1,2].map(k=>Math.abs(m[k])*e[0]+Math.abs(m[k+4])*e[1]+Math.abs(m[k+8])*e[2]+.025)};
 }
 function outsideBox(m,b){ // exact support function for an AABB and all 6 homogeneous clip planes
   if(!b)return false;
   for(let k=0;k<3;k++)for(let sign=-1;sign<=1;sign+=2){
    let x=m[3]+sign*m[k],y=m[7]+sign*m[k+4],z=m[11]+sign*m[k+8],t=m[15]+sign*m[k+12];
    let best=x*b.c[0]+y*b.c[1]+z*b.c[2]+t+Math.abs(x)*b.e[0]+Math.abs(y)*b.e[1]+Math.abs(z)*b.e[2];
    if(best<-1e-5)return true;
   }return false;
 }
 let cityBudgetOn=true,lastCityBudget={},lastColourItems=null;
 // The station panorama replaces only distant decorative COLOR draws.
 // Original instances, ray snapshots, visibility and shadow draw lists are retained.
 let stationSkyline=null,skylineRequest=null,skylineAttempted=false,lastStationBackdrop=false;
 async function loadStationBackdrop(){
   if(stationSkyline)return true;
   if(skylineRequest)return skylineRequest.promise;
   if(skylineAttempted)return false;
   skylineAttempted=true;
   const controller=new AbortController(),req={controller,promise:null};skylineRequest=req;
   req.promise=(async()=>{
     let draw;
     try{
       const {makeSkyline}=await import('../../world/modules/skyline.mjs?v=station-map1');
       if(controller.signal.aborted)return false;
       draw=await makeSkyline(gl,program,{signal:controller.signal,strict:true});
       if(controller.signal.aborted||skylineRequest!==req||gl.isContextLost()){draw.dispose?.();return false;}
       stationSkyline=draw;return true;
     }catch(e){draw?.dispose?.();return false;}
     finally{if(skylineRequest===req)skylineRequest=null;}
   })();
   return req.promise;
 }
 function disposeStationBackdrop(){
   skylineRequest?.controller.abort();skylineRequest=null;
   stationSkyline?.dispose?.();stationSkyline=null;skylineAttempted=true;
 }
 function outsideSkyline(lo,hi){
   return lo.length===3&&hi.length===3&&lo.every(Number.isFinite)&&hi.every(Number.isFinite)&&
     lo[2]>=-6&&hi[2]<=66&&Math.hypot(Math.max(lo[0]-35,35-hi[0],0),Math.max(lo[1]-55,55-hi[1],0))>460;
 }
 function isSkylineDecor(a){
   const n=a.placement,b=n.cityBounds;
   if(!['building','tree'].includes(n.cityKind)||n.visualOnly!==true||n.decorOnly!==true||n.excludeFromSurveyRays!==true||n.measurementTarget!==false||n.corridorCheck||
      !/^v8-city\/(?:[BPOM]\d\d_far|[RS]\d\d_LOD1|(?:spruce|poplar|birch|linden)-far)\.glb$/.test(n.file)||
      !Array.isArray(b)||b.length!==2||!b.every(Array.isArray)||!outsideSkyline(b[0],b[1]))return false;
   return a.draws.length>0&&a.draws.every(p=>p.worldClipBox&&outsideSkyline(
     p.worldClipBox.c.map((v,i)=>v-p.worldClipBox.e[i]),
     p.worldClipBox.c.map((v,i)=>v+p.worldClipBox.e[i])));
 }
 
 function instance(asset,data){
  const macroOnly=Boolean(asset.visualOnly&&asset.excludeFromSurveyRays&&asset.excludeFromShadowCastingNearSite);
  if(macroOnly!==data.transientMacro)throw Error('macro asset not prepared for dedicated ownership');
  const outer=place(asset),draws=[],a={id:asset.id,placement:{...asset},base:{...asset},draws,patches:{},dynamic:false,macroOnly,data};
  for(const n of data.nodes){const matrix=mul(outer,n.matrix),normal=normalMatrix(matrix),prims=data.meshes[n.mesh];if(!prims)throw Error('invalid mesh index');
   for(const [primitive,p] of prims.entries()){const it={...p,opticMesh:n.mesh,opticPrimitive:primitive,model:matrix,normal,center:point(matrix,p.center),localCenter:p.center,worldClipBox:transformedBox(p.localClipBox,matrix),chain:n.chain,assetId:asset.id,node:n.node,enabled:true,macroOnly,instSeed:p.mat.dotCity?dotCitySeed(asset.id):null};draws.push(it);items.push(it);}
  }
  a.skylineDecor=isSkylineDecor(a);
  assetInstances.set(asset.id,a);if(!macroOnly)shadowDirty=true;
 }
 function updateAssetTransform(id,{position,rotation,scale,nodePatches={}}={}){
   const a=assetInstances.get(id);if(!a)throw Error('unknown asset '+id);
   if(position&&(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)))throw Error('bad position');
   if(rotation&&(!Array.isArray(rotation)||rotation.length!==3||!rotation.every(Number.isFinite)))throw Error('bad rotation');
   if(scale&&(!Array.isArray(scale)||scale.length!==3||!scale.every(v=>Number.isFinite(v)&&v>0)))throw Error('bad scale');
   for(const [name,v] of Object.entries(nodePatches)){if(!v||typeof v!=='object')throw Error('bad node patch '+name);for(const [k,x] of Object.entries(v)){const len=k==='rotation'?4:k==='translation'||k==='scale'?3:0;if(!len||!Array.isArray(x)||x.length!==len||!x.every(Number.isFinite)||(k==='scale'&&x.some(t=>t<=0)))throw Error('bad '+k+' in '+name);}}
   a.placement={...a.placement,position:position?[...position]:a.placement.position,rotation:rotation?[...rotation]:a.placement.rotation,scale:scale?[...scale]:a.placement.scale};
   a.patches=JSON.parse(JSON.stringify(nodePatches));a.dynamic=true;
   const outer=place(a.placement),overrides=new Map(Object.entries(nodePatches));
   const nodeModels=new Map();
   for(const p of a.draws){
     let matrix=nodeModels.get(p.chain);if(!matrix){let m=outer;for(const n of p.chain)m=mul(m,overrides.has(n.name)?trs({...n.raw,...overrides.get(n.name)}):n.local);matrix=m;nodeModels.set(p.chain,matrix);}
     p.model=matrix;p.normal=normalMatrix(matrix);p.center=point(matrix,p.localCenter);p.worldClipBox=transformedBox(p.localClipBox,matrix);
   }
   if(dynamicShadows&&!a.macroOnly)shadowDirty=true;
 }
 function frozenF01Geometry(){
  const targetPlacements=[],draws=[],worldPresence={m3Visible:false,dlVisible:false,legacySightVisible:0,replacementMarkersVisible:0};
  for(const a of assetInstances.values()){
   if(a.id.startsWith('city-infill-')&&a.placement.visualOnly===true&&a.placement.excludeFromSurveyRays===true)continue;
   const shown=a.draws.some(p=>p.enabled);
   if(a.id==='m3-site')worldPresence.m3Visible=shown;
   if(a.id==='dl-site')worldPresence.dlVisible=shown;
   if(['sight-K2','sight-K3','sight-K4'].includes(a.id)&&shown)worldPresence.legacySightVisible++;
   if(a.placement.measurementTarget&&a.placement.targetId&&shown)worldPresence.replacementMarkersVisible++;
   if(a.macroOnly)continue; // authored far art-only assets are not survey optics.
   // Preserve the actual c21 station-view body and tap in the parent world. The instrument
   // cannot see its own housing; F02 body is inactive in F01. Legacy fixed sight-* are replaced.
   if(a.id==='m3-site'||a.id==='dl-site'||['sight-K2','sight-K3','sight-K4'].includes(a.id))continue;
   const city=Boolean(a.placement.cityKind),target=a.placement.measurementTarget? a.placement.targetId:null;
   // Exterior angular culling is not physical visibility. Native camera culls these itself.
   if(target&&a.draws.some(p=>p.enabled))targetPlacements.push({...a.placement,file:a.data.opticFile});
   for(const p of a.draws){
    if(!p.enabled&&!city)continue;
    draws.push({id:a.id,file:a.data.opticFile,sha:a.data.opticSha,node:p.node,mesh:p.opticMesh,primitive:p.opticPrimitive,matrix:[...p.model],targetId:target,
     material:{base:Array.from(p.mat.base),metal:p.mat.metal,rough:p.mat.rough,emissive:Array.from(p.mat.emissive),unlit:p.mat.unlit,mode:p.mat.mode,cutoff:p.mat.cutoff}});
   }
  }
  return {draws,targetPlacements,worldPresence,lights:{skyHorizon:Array.from(lighting.skyHorizon),skyGround:Array.from(lighting.skyGround),sunDirection:Array.from(lighting.sunDirection),sunColor:Array.from(lighting.sunColor)}};
 }
 function getAssetTransform(id){const a=assetInstances.get(id);if(!a)return null;return {position:[...a.placement.position],rotation:[...a.placement.rotation],nodePatches:JSON.parse(JSON.stringify(a.patches)),models:a.draws.map(p=>({node:p.node,matrix:[...p.model]}))};}
 function setDynamicAssets(ids){for(const id of ids){const a=assetInstances.get(id);if(!a)throw Error('unknown asset '+id);a.dynamic=true;}shadowDirty=true;}

 function drawShadow(){gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,shadowSize,shadowSize);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(shadowShader);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);
 gl.activeTexture(gl.TEXTURE0);gl.uniform1i(leaf,0);gl.bindTexture(gl.TEXTURE_2D,white);
 lastCityBudget.shadowSavedDraws=lastCityBudget.shadowSavedTris=0;lastShadowDraws=0;for(const p of items){if(!p.enabled||p.macroOnly||p.mat.mode===2||!dynamicShadows&&assetInstances.get(p.assetId)?.dynamic)continue;if(cityBudgetOn&&outsideBox(lightVP,p.worldClipBox)){lastCityBudget.shadowSavedDraws++;lastCityBudget.shadowSavedTris+=p.count/3;continue;}lastShadowDraws++;gl.uniform1i(cut,p.mat.mode===1?1:0);if(p.mat.mode===1)gl.bindTexture(gl.TEXTURE_2D,p.mat.tex);gl.bindVertexArray(p.vao);gl.uniformMatrix4fv(du,false,mul(lightVP,p.model));gl.drawElements(gl.TRIANGLES,p.count,p.type,0);}
 gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowDirty=false;shadowTime=performance.now();}
 function render(camera,{forceShadow=false,macroProfile=null,stationBackdrop=false}={}){
  const macro=validateMacroProfile(macroProfile,camera);
  lastMacro=Boolean(macro);
  const useBackdrop=Boolean(stationBackdrop&&stationSkyline&&!gl.isContextLost()&&
    camera.position[2]<4&&camera.position[2]>=0&&(camera.fov||53)>=40&&
    Math.hypot(camera.position[0]-35,camera.position[1]-55)<150);
  lastStationBackdrop=useBackdrop;
  const w=Math.max(1,Math.floor(canvas.clientWidth*ratio)),h=Math.max(1,Math.floor(canvas.clientHeight*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const current=activeIbl,usingIbl=Boolean(current),macroProg=macro?ensureMacro(usingIbl):null,groundProg=activeGround?ensureGroundProgram(usingIbl,macro):null,uni=groundProg?.uni??macroProg?.uni??(usingIbl?iblPrograms.uni:baseUni);lastGroundDraws=0;
  const pad=null; // Stable light space across height and tile boundaries.
  if(pad?.[0]!==nearSun?.[0]||pad?.[1]!==nearSun?.[1]){nearSun=pad;updateShadowMatrix();shadowTime=-Infinity;shadowDirty=true;}
  const near=camera.position[2]<4?.55:Math.max(.7,Math.min(7,Math.hypot(...sub(camera.position,camera.target))*.02));
  const minHorizontal=(camera.position[2]<4?49:62)*Math.PI/180;const fov=Math.min(105*Math.PI/180,Math.max((camera.fov||53)*Math.PI/180,2*Math.atan(Math.tan(minHorizontal/2)/(w/h))));
  const far=macro?macro.farClipM:1200;lastNear=near;lastFar=far;
  const view=lookAt(camera.position,camera.target),vp=mul(perspective(fov,w/h,near,far),view);
  if(lighting.shadowEnabled&&shadowDirty&&(forceShadow||shadowTime===-Infinity||performance.now()-shadowTime>=42))drawShadow();gl.viewport(0,0,w,h);gl.clearColor(.05,.06,.08,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(skyVAO);
  if(usingIbl){
    const sky=iblPrograms.skyUni;gl.useProgram(iblPrograms.sky);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,activeGround?.dome||white);
    gl.uniform1i(sky.uDome,4);gl.uniform1i(sky.uUseDome,current.key==='day'&&activeGround?.dome?1:0);
    gl.uniform1i(sky.uBlueHour,current.key==='blue-hour'?1:0);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,current.value.specular);gl.uniform1i(sky.uSpec,5);
    gl.uniform3fv(sky.uRight,[view[0],view[4],view[8]]);gl.uniform3fv(sky.uUp,[view[1],view[5],view[9]]);
    gl.uniform3fv(sky.uForward,[-view[2],-view[6],-view[10]]);gl.uniform1f(sky.uTanHalfFov,Math.tan(fov/2));gl.uniform1f(sky.uAspect,w/h);gl.uniform1f(sky.uIblGain,iblGain);
  }else{gl.useProgram(skyShader);gl.uniform3fv(skyTopLoc,lighting.skyTop);gl.uniform3fv(skyHorizonLoc,lighting.skyHorizon);}
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(useBackdrop){gl.depthMask(false);gl.disable(gl.CULL_FACE);stationSkyline(vp,lighting.sunDirection[2]<.4);gl.depthMask(true);}
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(groundProg?.scene??macroProg?.scene??(usingIbl?iblPrograms.scene:shader));
  if(usingIbl){
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,current.value.specular);
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,current.value.brdf);
   gl.uniform1i(uni.uIblSpec,5);gl.uniform1i(uni.uIblBrdf,6);gl.uniform3fv(uni['uIblSH[0]'],current.value.irradianceSH);
   gl.uniform1f(uni.uIblMaxLod,current.value.maxLod);gl.uniform1f(uni.uIblGain,iblGain);
  }
  gl.uniformMatrix4fv(uni.uVP,false,vp);gl.uniformMatrix4fv(uni.uLightVP,false,lightVP);gl.uniform3fv(uni.uEye,camera.position);gl.uniform3fv(uni.uSun,lighting.sunDirection);gl.uniform3fv(uni.uSunColor,lighting.sunColor);gl.uniform3fv(uni.uMoon,lighting.moonDirection);gl.uniform3fv(uni.uMoonColor,lighting.moonColor);gl.uniform3fv(uni.uSkyTop,lighting.skyTop);gl.uniform3fv(uni.uSkyGround,lighting.skyGround);gl.uniform3fv(uni.uFogColor,lighting.fogColor);
  gl.uniform1f(uni.uAmbient,lighting.ambient);gl.uniform1f(uni.uSunGain,lighting.sunGain);gl.uniform1f(uni.uMoonGain,lighting.moonGain);gl.uniform1f(uni.uFogNear,macro?.fogStartM??lighting.fogNear);gl.uniform1f(uni.uFogFar,macro?.fogEndM??lighting.fogFar);gl.uniform1f(uni.uFogStrength,macro?.fogStrength??lighting.fogStrength);
  if(macro&&!usingIbl){gl.uniform3fv(uni.uMacroSkyHorizon,lighting.skyHorizon);gl.uniform1f(uni.uMacroViewHeight,h);}
  gl.uniform1i(uni.uSpotCount,lighting.spotCount);gl.uniform1i(uni.uShadows,+lighting.shadowEnabled);gl.uniform3fv(uni['uSpotPositions[0]'],lighting.spotPositions);gl.uniform3fv(uni['uSpotDirections[0]'],lighting.spotDirections);gl.uniform3fv(uni['uSpotColors[0]'],lighting.spotColors);gl.uniform4fv(uni['uSpotParams[0]'],lighting.spotParams);gl.uniform1i(uni.uMap,0);gl.uniform1i(uni.uShadow,1);gl.uniform1f(uni.uShadowTexel,1/shadowSize);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadow);gl.activeTexture(gl.TEXTURE0);
  let dotCityBound=false,lastMat=null,lastTex=null,lastAlpha=-1;
  if(groundProg){gl.uniform1i(uni.uGroundMap,7);gl.uniform1i(uni.uHasMR,0);gl.uniform1i(uni.uHasNorm,0);gl.uniform1i(uni.uHasAO,0);}
  const draw=p=>{const m=usingIbl?p.mat.ibl:p.mat;
  if(groundProg&&p.mat.dotCity){
    // Native slot 4 is sky/reflection; never overwrite it with AO.
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,p.mat.mrTex||white);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,p.mat.normTex||white);
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,p.mat.aoTex||white);
    gl.uniform1i(uni.uMRMap,2);gl.uniform1i(uni.uNormMap,3);gl.uniform1i(uni.uAOMap,13);
    gl.uniform1i(uni.uHasMR,p.mat.hasMR);gl.uniform1i(uni.uHasNorm,p.mat.hasNorm);gl.uniform1i(uni.uHasAO,p.mat.hasAO);
    gl.uniform1f(uni.uNormScale,p.mat.normScale);gl.uniform1f(uni.uAOStrength,p.mat.aoStrength);
    gl.uniform4fv(uni.uInstSeed,p.instSeed||[0,0,0,0]);gl.activeTexture(gl.TEXTURE0);dotCityBound=true;
  }else if(groundProg&&dotCityBound){gl.uniform1i(uni.uHasMR,0);gl.uniform1i(uni.uHasNorm,0);gl.uniform1i(uni.uHasAO,0);dotCityBound=false;}
  if(groundProg){const opt=groundSelection(p.mat.groundKey,p.mat.groundSHA,p.mat.groundMaterial,p.node),map=opt&&activeGround.textures.get(opt.name);
    // Bind a valid sampler even on untouched draws. Uniform zero keeps original shading.
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,map?.texture??white);gl.activeTexture(gl.TEXTURE0);
    activeGround.bind(uni,opt,p.mat.groundMaterial,assetInstances.get("vis-dumptruck")?.placement.position[0]??27);gl.uniform4fv(uni.uGroundParams,map?[map.tileM,opt.strength,opt.rough,opt.tone]:[1,0,0,1]);gl.uniform3fv(uni.uGroundMean,map?.mean??[1,1,1]);if(map)lastGroundDraws++;
  }
  if(m!==lastMat){lastMat=m;if(usingIbl){gl.uniform1f(uni.uF0,m.f0);gl.uniform1f(uni.uCoat,m.coat);gl.uniform1f(uni.uCoatRough,m.coatRough);}gl.uniform4fv(uni.uBase,m.base);gl.uniform3fv(uni.uEmissive,m.emissive);gl.uniform1f(uni.uMetal,m.metal);gl.uniform1f(uni.uRough,m.rough);gl.uniform1f(uni.uCutoff,m.cutoff);gl.uniform1f(uni.uUnlit,m.unlit);if(m.mode!==lastAlpha){gl.uniform1i(uni.uAlphaMode,m.mode);lastAlpha=m.mode;}if(m.tex!==lastTex){gl.bindTexture(gl.TEXTURE_2D,m.tex);lastTex=m.tex;}}gl.bindVertexArray(p.vao);gl.uniformMatrix4fv(uni.uModel,false,p.model);gl.uniformMatrix3fv(uni.uNormal,false,p.normal);gl.drawElements(gl.TRIANGLES,p.count,p.type,0);};
  const color=[];lastCityBudget.colorSavedDraws=lastCityBudget.colorSavedTris=0;
  lastCityBudget.backdropSavedDraws=lastCityBudget.backdropSavedTris=0;
  const skylineAssets=new Set();
  if(useBackdrop)for(const a of assetInstances.values())if(a.skylineDecor&&!a.dynamic&&a.draws.every(p=>p.enabled))skylineAssets.add(a.id);
  for(const p of items){if(!p.enabled||(p.macroOnly&&!macro))continue;
    if(cityBudgetOn&&outsideBox(vp,p.worldClipBox)){lastCityBudget.colorSavedDraws++;lastCityBudget.colorSavedTris+=p.count/3;}
    else if(skylineAssets.has(p.assetId)){lastCityBudget.backdropSavedDraws++;lastCityBudget.backdropSavedTris+=p.count/3;}
    else color.push(p);}
  lastColourItems=color;gl.disable(gl.BLEND);gl.depthMask(true);for(const p of color)if(p.mat.mode!==2)draw(p);
  const trans=color.filter(p=>p.mat.mode===2).sort((a,b)=>dot(sub(b.center,camera.position),sub(b.center,camera.position))-dot(sub(a.center,camera.position),sub(a.center,camera.position)));
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);for(const p of trans)draw(p);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  if(groundProg){gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);}
  if(usingIbl){gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,null);gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);}
  fx.frame(w,h,vp,lightVP,sun,shadow,lighting.shadowEnabled,assetInstances.get('vis-dumptruck')?.placement.position,ratio<=.81||w<700,camera.position,usingIbl);
  lastDepthBits=gl.getParameter(gl.DEPTH_BITS);
 }
 function setLighting(frame){
   if(!frame||!Number.isInteger(frame.spotCount)||frame.spotCount<0||frame.spotCount>5)throw Error('invalid light rig');
   const direction=frame.sunDirection;if(direction.length!==3||!Array.from(direction).every(Number.isFinite))throw Error('bad sun direction');
   const expected=frame.shadowEnabled?Math.min(maxShadowSize,frame.shadowSize??1024):1;if(!Number.isInteger(expected)||expected<1)throw Error('invalid shadow budget');
   const wasShadow=lighting.shadowEnabled;const changed=Array.from(direction).some((x,i)=>Math.abs(x-sun[i])>.0001);
   if(shadowSize!==expected){
    shadowSize=expected;gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);shadowDirty=true;shadowTime=-Infinity;
   }
   lighting=frame;if(changed){sun=Array.from(direction);updateShadowMatrix();}
   if(changed||wasShadow!==frame.shadowEnabled){shadowDirty=true;shadowTime=-Infinity;}
 }
 return {loadStationBackdrop,disposeStationBackdrop,setCityBudgetEnabled(v){cityBudgetOn=Boolean(v);shadowDirty=true;shadowTime=-Infinity;},prepare,instance,removeMacroAsset,render,setLighting,setEnvironment,disableEnvironment,setGroundDetail,disableGroundDetail,updateAssetTransform,getAssetTransform,frozenF01Geometry,setDynamicAssets,setDynamicShadows(on){const v=Boolean(on);if(v!==dynamicShadows){dynamicShadows=v;shadowDirty=true;shadowTime=-Infinity;}},readPixels(){const bytes=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;},setPixelRatio(v){ratio=Math.max(.45,Math.min(2,v));},setAssetVisible(id,value){let changed=false;for(const p of items)if(p.assetId===id&&p.enabled!==Boolean(value)){p.enabled=Boolean(value);changed=true;}if(changed&&!assetInstances.get(id)?.macroOnly)shadowDirty=true;},
  setNodeVisible(assetId,nodePrefix,value){if(typeof nodePrefix!=='string'||!nodePrefix)throw Error('node prefix required');let n=0;for(const p of items)if(p.assetId===assetId&&p.node.startsWith(nodePrefix)){p.enabled=Boolean(value);n++;}shadowDirty=true;return n;},
  diagnostics(){const rendered=lastColourItems??items.filter(i=>i.enabled&&(!i.macroOnly||lastMacro)),forest=[...prepared.values()].filter(x=>x.transientMacro);
    return {stationBackdrop:lastStationBackdrop,fieldFX:{...fx.stats},cityBudget:{...lastCityBudget,enabled:cityBudgetOn,assetGpuBytes:[...prepared.values()].reduce((s,p)=>s+p.resources.geometryBytes+p.resources.textureBytes,0),textureGpuBytes:[...prepared.values()].reduce((s,p)=>s+p.resources.textureBytes,0)},groundDetail:activeGround?{networkBytes:activeGround.loadedBytes,gpuBytes:activeGround.gpuBytes,draws:lastGroundDraws}:null,groundError,lastGroundRelease,drawCalls:rendered.length,triangles:rendered.reduce((s,p)=>s+p.count/3,0),uniqueGLBs:prepared.size,warnings:[...warnings],gpuError:gl.getError(),shadowSize:lighting.shadowEnabled?shadowSize:0,
      ibl:activeIbl?activeIbl.key:'scalar',iblGpuBytes:activeIbl?.value.gpuBytes??0,iblLoading:Boolean(iblRequest),iblError,iblOverrideDraws:activeIbl?rendered.filter(i=>i.mat.iblOverride).length:0,
      macro:lastMacro,nearClipM:lastNear,farClipM:lastFar,depthBits:lastDepthBits,shadowDrawsLastPass:lighting.shadowEnabled?lastShadowDraws:0,
      shadowExcludedMacroDraws:rendered.filter(i=>i.macroOnly).length,forestDraws:rendered.filter(i=>i.macroOnly).length,
      forestGeometryBytes:forest.reduce((n,x)=>n+x.resources.geometryBytes,0),forestTextureBytes:forest.reduce((n,x)=>n+x.resources.textureBytes,0),
      forestTextures:forest.reduce((n,x)=>n+x.resources.textures.size,0),forestPrepared:forest.length,lastRelease};}};
}
