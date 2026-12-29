import {mul,place,trs,point,normalMatrix,lookAt,perspective,ortho,norm,add,sub,dot,scale} from '../career-live-viewer/math.mjs';
import {accessor,collectMeshes} from '../career-live-viewer/glb.mjs';
const V=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNormal;layout(location=2) in vec2 aUV;layout(location=3) in vec4 aColor;
uniform mat4 uModel,uVP,uLightVP;uniform mat3 uNormal;out vec3 vPos,vNormal;out vec2 vUV;out vec4 vColor,vLight;
void main(){vec4 p=uModel*vec4(aPos,1.);vPos=p.xyz;vNormal=normalize(uNormal*aNormal);vUV=aUV;vColor=aColor;vLight=uLightVP*p;gl_Position=uVP*p;}`;
const F=`#version 300 es
precision highp float;in vec3 vPos,vNormal;in vec2 vUV;in vec4 vColor,vLight;out vec4 frag;
uniform vec3 uEye,uSun,uSunColor,uMoon,uMoonColor,uSkyTop,uSkyGround,uFogColor;
uniform float uAmbient,uSunGain,uMoonGain,uFogNear,uFogFar,uFogStrength;
uniform int uSpotCount,uShadows;
uniform vec3 uSpotPositions[5],uSpotDirections[5],uSpotColors[5];uniform vec4 uSpotParams[5];
uniform vec4 uBase;uniform vec3 uEmissive;uniform float uMetal,uRough,uCutoff,uUnlit,uShadowTexel;uniform sampler2D uMap,uShadow;uniform int uAlphaMode;
vec3 encodeSRGB(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
void main(){vec4 base=uBase*vColor*texture(uMap,vUV);if(uAlphaMode==1&&base.a<uCutoff)discard;
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;float nd=max(0.,dot(n,uSun));vec3 view=normalize(uEye-vPos);vec3 halfv=normalize(view+uSun);
vec3 q=vLight.xyz/vLight.w*.5+.5;float shade=1.;if(uShadows==1&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z>0.&&q.z<1.){float bias=max(.0006,.002*(1.-nd));shade=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){shade+=q.z-bias<=texture(uShadow,q.xy+vec2(float(i),float(j))*uShadowTexel).r?1.:0.;}shade/=9.;}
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
layout(location=0) in vec3 aPos;uniform mat4 uMVP;void main(){gl_Position=uMVP*vec4(aPos,1.);}`;
const DF=`#version 300 es
precision mediump float;void main(){}`;
function program(gl,vs,fs){const compile=(type,source)=>{let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};const p=gl.createProgram(),v=compile(gl.VERTEX_SHADER,vs),f=compile(gl.FRAGMENT_SHADER,fs);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.deleteShader(v);gl.deleteShader(f);return p;}
const attr=(gl,loc,v,n)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0);};
function makeNormals(p,idx){const n=new Float32Array(p.length);for(let i=0;i<idx.length;i+=3){const ia=idx[i]*3,ib=idx[i+1]*3,ic=idx[i+2]*3,ab=[p[ib]-p[ia],p[ib+1]-p[ia+1],p[ib+2]-p[ia+2]],ac=[p[ic]-p[ia],p[ic+1]-p[ia+1],p[ic+2]-p[ia+2]],v=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(let a of [ia,ib,ic])for(let k=0;k<3;k++)n[a+k]+=v[k];}for(let i=0;i<n.length;i+=3){const d=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=d;n[i+1]/=d;n[i+2]/=d;}return n;}
const defaultMaterial={pbrMetallicRoughness:{baseColorFactor:[.76,.76,.76,1],metallicFactor:0,roughnessFactor:1}};
export function createRenderer(canvas,{pixelRatio=1.5}={}){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL2 недоступен. Проверьте драйвер/аппаратное ускорение.');
 const shader=program(gl,V,F),shadowShader=program(gl,DV,DF),skyShader=program(gl,SKYV,SKYF),skyTopLoc=gl.getUniformLocation(skyShader,'uTop'),skyHorizonLoc=gl.getUniformLocation(skyShader,'uHorizon'),skyVAO=gl.createVertexArray(),u=name=>gl.getUniformLocation(shader,name);
 const uni=Object.fromEntries(['uModel','uVP','uLightVP','uNormal','uEye','uSun','uBase','uEmissive','uMetal','uRough','uCutoff','uUnlit','uShadowTexel','uMap','uShadow','uAlphaMode','uSunColor','uMoon','uMoonColor','uSkyTop','uSkyGround','uFogColor','uAmbient','uSunGain','uMoonGain','uFogNear','uFogFar','uFogStrength','uSpotCount','uShadows','uSpotPositions[0]','uSpotDirections[0]','uSpotColors[0]','uSpotParams[0]'].map(name=>[name,u(name)])),du=gl.getUniformLocation(shadowShader,'uMVP');
 const white=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,white);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const maxShadowSize=Math.min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE)),shadow=gl.createTexture();let shadowSize=maxShadowSize;gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('shadow framebuffer unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 let shadowDirty=true,lightVP,sun=norm([-0.54,-0.43,.74]),ratio=pixelRatio;
 let lighting={skyTop:[.40,.61,.77],skyHorizon:[.56,.69,.78],skyGround:[.28,.27,.25],ambient:.69,sunDirection:sun,sunColor:[1,.95,.79],sunGain:1,
   moonDirection:[0,0,1],moonColor:[.45,.64,1],moonGain:0,spotCount:0,spotPositions:new Float32Array(15),spotDirections:new Float32Array(15),spotColors:new Float32Array(15),spotParams:new Float32Array(20),
   fogColor:[.40,.54,.67],fogNear:160,fogFar:600,fogStrength:.4,shadowEnabled:true};
 const prepared=new Map(),items=[],warnings=new Set(),assetInstances=new Map();let dynamicShadows=true,shadowTime=-Infinity;
 const updateShadowMatrix=()=>{ // authored site: 260×200 m, broad shadow map; no per-frame regeneration.
 const center=[30,60,8],lightEye=add(center,scale(sun,350));lightVP=mul(ortho(-178,178,-176,176,3,700),lookAt(lightEye,center));};updateShadowMatrix();
 async function texture(glb,idx,cache){
  if(idx===undefined)return white;if(cache.has(idx))return cache.get(idx);
  const t=glb.json.textures?.[idx],image=glb.json.images?.[t?.source],view=glb.json.bufferViews?.[image?.bufferView];if(!view||view.buffer!==0||!['image/png','image/jpeg','image/webp'].includes(image.mimeType)){warnings.add('unsupported image; base factor used');return white;}
  const bytes=new Uint8Array(glb.bin,view.byteOffset||0,view.byteLength),bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType}),{colorSpaceConversion:'none'});
  const tex=gl.createTexture(),sampler=glb.json.samplers?.[t.sampler]||{};gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);bitmap.close();
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,sampler.wrapS??gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,sampler.wrapT??gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,sampler.minFilter??gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,sampler.magFilter??gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);cache.set(idx,tex);return tex;
 }
 async function prepare(key,glb){
  if(prepared.has(key))return prepared.get(key);
  const mats=[],textures=new Map();for(const m of [...(glb.json.materials||[]),defaultMaterial]){const p=m.pbrMetallicRoughness||{},info=p.baseColorTexture,tf=info?.extensions?.KHR_texture_transform||{},tex=await texture(glb,info?.index,textures);if(m.normalTexture||m.occlusionTexture||p.metallicRoughnessTexture)warnings.add('normal/occlusion/metalness maps approximated by scalar material');mats.push({base:p.baseColorFactor||[1,1,1,1],metal:p.metallicFactor??1,rough:p.roughnessFactor??1,emissive:m.emissiveFactor||[0,0,0],unlit:+!!m.extensions?.KHR_materials_unlit,mode:m.alphaMode==='BLEND'?2:m.alphaMode==='MASK'?1:0,cutoff:m.alphaCutoff??.5,tex,uvSet:tf.texCoord??info?.texCoord??0,tf});}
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
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);attr(gl,0,pos.values,3);attr(gl,1,normal,3);attr(gl,2,uv,2);attr(gl,3,color,4);
   const maxIndex=idx.reduce((a,b)=>Math.max(a,b),0),element=maxIndex<=65535?new Uint16Array(idx):idx,ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,element,gl.STATIC_DRAW);
   const center=[0,0,0];for(let i=0;i<count;i++)for(let j=0;j<3;j++)center[j]+=pos.values[i*3+j]/count;
   prim.push({vao,count:idx.length,type:element instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,mat,center,vertices:count});
  }out.push(prim);}
  gl.bindVertexArray(null);const data={meshes:out,nodes:collectMeshes(glb)};prepared.set(key,data);return data;
 }
 function instance(asset,data){
  const outer=place(asset),draws=[],a={id:asset.id,placement:{...asset},base:{...asset},draws,patches:{},dynamic:false};
  for(const n of data.nodes){const matrix=mul(outer,n.matrix),normal=normalMatrix(matrix),prims=data.meshes[n.mesh];if(!prims)throw Error('invalid mesh index');
   for(const p of prims){const it={...p,model:matrix,normal,center:point(matrix,p.center),localCenter:p.center,chain:n.chain,assetId:asset.id,node:n.node,enabled:true};draws.push(it);items.push(it);}
  }
  assetInstances.set(asset.id,a);shadowDirty=true;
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
     p.model=matrix;p.normal=normalMatrix(matrix);p.center=point(matrix,p.localCenter);
   }
   if(dynamicShadows)shadowDirty=true;
 }
 function getAssetTransform(id){const a=assetInstances.get(id);if(!a)return null;return {position:[...a.placement.position],rotation:[...a.placement.rotation],nodePatches:JSON.parse(JSON.stringify(a.patches)),models:a.draws.map(p=>({node:p.node,matrix:[...p.model]}))};}
 function setDynamicAssets(ids){for(const id of ids){const a=assetInstances.get(id);if(!a)throw Error('unknown asset '+id);a.dynamic=true;}shadowDirty=true;}

 function drawShadow(){gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,shadowSize,shadowSize);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(shadowShader);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);
 for(const p of items){if(!p.enabled||p.mat.mode===2||!dynamicShadows&&assetInstances.get(p.assetId)?.dynamic)continue;gl.bindVertexArray(p.vao);gl.uniformMatrix4fv(du,false,mul(lightVP,p.model));gl.drawElements(gl.TRIANGLES,p.count,p.type,0);}
 gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowDirty=false;shadowTime=performance.now();}
 function render(camera,{forceShadow=false}={}){
  const w=Math.max(1,Math.floor(canvas.clientWidth*ratio)),h=Math.max(1,Math.floor(canvas.clientHeight*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  if(lighting.shadowEnabled&&shadowDirty&&(forceShadow||shadowTime===-Infinity||performance.now()-shadowTime>=140))drawShadow();gl.viewport(0,0,w,h);gl.clearColor(.05,.06,.08,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(skyShader);gl.bindVertexArray(skyVAO);gl.uniform3fv(skyTopLoc,lighting.skyTop);gl.uniform3fv(skyHorizonLoc,lighting.skyHorizon);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.useProgram(shader);
  const near=camera.position[2]<4?.55:Math.max(.7,Math.min(7,Math.hypot(...sub(camera.position,camera.target))*.02));
  const minHorizontal=(camera.position[2]<4?49:62)*Math.PI/180;const fov=Math.min(105*Math.PI/180,Math.max((camera.fov||53)*Math.PI/180,2*Math.atan(Math.tan(minHorizontal/2)/(w/h))));
  const view=lookAt(camera.position,camera.target),vp=mul(perspective(fov,w/h,near,1200),view);
  gl.uniformMatrix4fv(uni.uVP,false,vp);gl.uniformMatrix4fv(uni.uLightVP,false,lightVP);gl.uniform3fv(uni.uEye,camera.position);gl.uniform3fv(uni.uSun,lighting.sunDirection);gl.uniform3fv(uni.uSunColor,lighting.sunColor);gl.uniform3fv(uni.uMoon,lighting.moonDirection);gl.uniform3fv(uni.uMoonColor,lighting.moonColor);gl.uniform3fv(uni.uSkyTop,lighting.skyTop);gl.uniform3fv(uni.uSkyGround,lighting.skyGround);gl.uniform3fv(uni.uFogColor,lighting.fogColor);
  gl.uniform1f(uni.uAmbient,lighting.ambient);gl.uniform1f(uni.uSunGain,lighting.sunGain);gl.uniform1f(uni.uMoonGain,lighting.moonGain);gl.uniform1f(uni.uFogNear,lighting.fogNear);gl.uniform1f(uni.uFogFar,lighting.fogFar);gl.uniform1f(uni.uFogStrength,lighting.fogStrength);
  gl.uniform1i(uni.uSpotCount,lighting.spotCount);gl.uniform1i(uni.uShadows,+lighting.shadowEnabled);gl.uniform3fv(uni['uSpotPositions[0]'],lighting.spotPositions);gl.uniform3fv(uni['uSpotDirections[0]'],lighting.spotDirections);gl.uniform3fv(uni['uSpotColors[0]'],lighting.spotColors);gl.uniform4fv(uni['uSpotParams[0]'],lighting.spotParams);gl.uniform1i(uni.uMap,0);gl.uniform1i(uni.uShadow,1);gl.uniform1f(uni.uShadowTexel,1/shadowSize);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadow);gl.activeTexture(gl.TEXTURE0);
  const draw=p=>{const m=p.mat;gl.bindVertexArray(p.vao);gl.uniformMatrix4fv(uni.uModel,false,p.model);gl.uniformMatrix3fv(uni.uNormal,false,p.normal);gl.uniform4fv(uni.uBase,m.base);gl.uniform3fv(uni.uEmissive,m.emissive);gl.uniform1f(uni.uMetal,m.metal);gl.uniform1f(uni.uRough,m.rough);gl.uniform1f(uni.uCutoff,m.cutoff);gl.uniform1f(uni.uUnlit,m.unlit);gl.uniform1i(uni.uAlphaMode,m.mode);gl.bindTexture(gl.TEXTURE_2D,m.tex);gl.drawElements(gl.TRIANGLES,p.count,p.type,0);};
  gl.disable(gl.BLEND);gl.depthMask(true);for(const p of items)if(p.enabled&&p.mat.mode!==2)draw(p);
  const trans=items.filter(p=>p.enabled&&p.mat.mode===2).sort((a,b)=>dot(sub(b.center,camera.position),sub(b.center,camera.position))-dot(sub(a.center,camera.position),sub(a.center,camera.position)));
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);for(const p of trans)draw(p);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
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
 return {prepare,instance,render,setLighting,updateAssetTransform,getAssetTransform,setDynamicAssets,setDynamicShadows(on){const v=Boolean(on);if(v!==dynamicShadows){dynamicShadows=v;shadowDirty=true;shadowTime=-Infinity;}},readPixels(){const bytes=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;},setPixelRatio(v){ratio=Math.max(.5,Math.min(2,v));},setAssetVisible(id,value){let changed=false;for(const p of items)if(p.assetId===id&&p.enabled!==Boolean(value)){p.enabled=Boolean(value);changed=true;}if(changed)shadowDirty=true;},
  setNodeVisible(assetId,nodePrefix,value){if(typeof nodePrefix!=='string'||!nodePrefix)throw Error('node prefix required');let n=0;for(const p of items)if(p.assetId===assetId&&p.node.startsWith(nodePrefix)){p.enabled=Boolean(value);n++;}shadowDirty=true;return n;},
  diagnostics(){return {drawCalls:items.filter(i=>i.enabled).length,triangles:items.filter(i=>i.enabled).reduce((s,p)=>s+p.count/3,0),uniqueGLBs:prepared.size,warnings:[...warnings],gpuError:gl.getError(),shadowSize:lighting.shadowEnabled?shadowSize:0};}};
}
