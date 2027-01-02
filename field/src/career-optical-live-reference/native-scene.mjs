import {modelBuffer} from './model-buffer.mjs';
import {applyFrozenGroundMaterial,applyFrozenGroundUV} from './f01-optics-ground.mjs';
// F01 optical environment appearance hook
import {isNativeCity,applyFrozenDaylight,applyFrozenCityMaterial} from './f01-optical-environment.mjs?v=leaf-matte1';
/* Opt-in native renderer adapter. Parent world is FROZEN while this scene is used.
 * No write to native state, progress, angle, focus, rows, Acknowledge, or target selection.
 * GLB primitives+matrices match parent renderer's current actual instances. */
import {branchTexture} from '../career-final-early-immersive/surface.mjs'
import {parseGLB,accessor} from '../career-live-viewer/glb.mjs';
import {mul,point,place,trs,identity} from '../career-live-viewer/math.mjs';
const worldToNative=[1,0,0,0,0,0,-1,0,0,1,0,0,100,0,-100,1];
const CORE='bc0a8dbce8a89ed0be149de7bca02dcb5b92a8cf';
const valid3=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const finite16=m=>Array.isArray(m)&&m.length===16&&m.every(Number.isFinite);
const nativeToWorld=([x,y,z])=>[x-100,-z-100,y];
const transform=(M,v)=>point(mul(worldToNative,M),v);
const nearEqual=(a,b,t)=>Math.hypot(...a.map((x,i)=>x-b[i]))<=t;
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
export function createSharedNative(T){
 const files=new Map(),geoms=new Map(),mats=new Map(),texs=new Map();
 let scene=null,objects=[],byTarget=new Map(),worldObjects=[],epoch=null,stats=null,guardStatus='Нет общего полигона';
 const vec=v=>new T.Vector3(...v);
 async function load(file,hash){
  if(typeof file!=='string'||file.includes('..')||file.startsWith('/')||!file.endsWith('.glb')||!/^[a-f0-9]{64}$/.test(hash))throw Error('Неутверждённый GLB');
  const key=file+'|'+hash;if(files.has(key))return files.get(key);
  const promise=(async()=>{const url=new URL(file,location.href);if(url.origin!==location.origin)throw Error('Внешний GLB запрещён');
   const ab=await modelBuffer(url,file,hash);if(await digest(ab)!==hash)throw Error('Изменилась модель сцены: '+file);return parseGLB(ab)})();
  files.set(key,promise);try{return await promise}catch(e){files.delete(key);throw e}
 }
 function geom(glb,prim,key) {
  if(geoms.has(key))return geoms.get(key);
  if((prim.mode??4)!==4)throw Error('Only triangles');
  const {POSITION,NORMAL,COLOR_0}=prim.attributes,pos=accessor(glb,POSITION),g=new T.BufferGeometry();
  g.setAttribute('position',new T.FloatAttribute(pos.values,3));
  if(NORMAL!==undefined)g.setAttribute('normal',new T.FloatAttribute(accessor(glb,NORMAL).values,3));
  if(prim.indices!==undefined)g.setIndex(Array.from(accessor(glb,prim.indices,{asFloat:false}).values));
  else g.setIndex(Array.from({length:pos.count},(_,i)=>i));
  if(NORMAL===undefined)g.computeVertexNormals();
  const mat=glb.json.materials?.[prim.material],info=mat?.pbrMetallicRoughness?.baseColorTexture,tf=info?.extensions?.KHR_texture_transform||{},uvId=prim.attributes['TEXCOORD_'+(tf.texCoord??info?.texCoord??0)];
  let uv=uvId===undefined?new Float32Array(pos.count*2):accessor(glb,uvId).values;
  if(tf.offset||tf.scale||tf.rotation){const sn=Math.sin(tf.rotation||0),cs=Math.cos(tf.rotation||0),of=tf.offset||[0,0],sc=tf.scale||[1,1];for(let i=0;i<uv.length;i+=2){const x=uv[i]*sc[0],y=uv[i+1]*sc[1];uv[i]=of[0]+x*cs-y*sn;uv[i+1]=of[1]+x*sn+y*cs;}}
  g.setAttribute('uv',new T.FloatAttribute(uv,2));
  if(COLOR_0!==undefined){const c=accessor(glb,COLOR_0);g.setAttribute('color',new T.FloatAttribute(c.values,c.n));}
  g.computeBoundingBox();g.computeBoundingSphere();geoms.set(key,g);return g;
 }
 async function texture(glb,index,key,colorSpace=T.SRGB){
  if(index===undefined)return null;const k=key+'|tex'+index+'|space:'+colorSpace;if(texs.has(k))return texs.get(k);
  const promise=(async()=>{const t=glb.json.textures?.[index],image=glb.json.images?.[t?.source],view=glb.json.bufferViews?.[image?.bufferView];if(!view||view.buffer!==0||!image.mimeType)throw Error('Embedded texture expected');
   const bytes=new Uint8Array(glb.bin,view.byteOffset||0,view.byteLength),bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType}),{colorSpaceConversion:'none'});
   const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
   const map=new T.CanvasTexture(canvas);map.flipY=false;map.colorSpace=colorSpace;
   const sampler=glb.json.samplers?.[t.sampler]||{},wrap=x=>x===33071?1001:x===33648?1002:1000,filter=x=>({9728:1003,9729:1006,9984:1004,9985:1007,9986:1005,9987:1008}[x]??1008);
   map.wrapS=wrap(sampler.wrapS);map.wrapT=wrap(sampler.wrapT);map.magFilter=filter(sampler.magFilter??9729);map.minFilter=filter(sampler.minFilter??9987);return map})();
  texs.set(k,promise);try{return await promise}catch(e){texs.delete(k);throw e}
 }
 let leafMap=null,leafPixels=null;
 const tagMaps=new Map();
 let tagGeom=null;
 function getTagGeometry(){
  if(tagGeom)return tagGeom;
  const g=new T.BufferGeometry();
  // Mounted directly atop the sighting board (X: ±0.158, Y: 1.760..1.918, front face Z: -0.029 facing +Z)
  const w=0.158,y0=1.760,y1=1.918,z=-0.029;
  g.setAttribute('position',new T.FloatAttribute(new Float32Array([
   -w,y1,z,  w,y1,z,  w,y0,z,  -w,y0,z
  ]),3));
  g.setAttribute('normal',new T.FloatAttribute(new Float32Array([
   0,0,1,  0,0,1,  0,0,1,  0,0,1
  ]),3));
  g.setAttribute('uv',new T.FloatAttribute(new Float32Array([
   0,0,  1,0,  1,1,  0,1
  ]),2));
  g.setIndex([0,3,2,0,2,1]);
  g.computeBoundingBox();g.computeBoundingSphere();
  tagGeom=g;return g;
 }
 function getTagMaterial(targetId){
  const key='tag|'+targetId;
  if(tagMaps.has(key))return tagMaps.get(key);
  const unmarked=targetId==='Без номера';
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const ctx=c.getContext('2d');
  ctx.fillStyle=unmarked?'#363e45':'#f5c542';
  ctx.fillRect(0,0,512,256);
  ctx.lineWidth=18;
  ctx.strokeStyle=unmarked?'#8a949d':'#13202b';
  ctx.strokeRect(12,12,488,232);
  // Corner rivets for realistic metal survey tag
  ctx.fillStyle=unmarked?'#677179':'#233544';
  for(const [rx,ry] of [[34,34],[478,34],[34,222],[478,222]]){
   ctx.beginPath();ctx.arc(rx,ry,9,0,Math.PI*2);ctx.fill();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';
  if(unmarked){
   ctx.fillStyle='#dfe5ea';
   ctx.font='900 116px system-ui, -apple-system, Segoe UI, sans-serif';
   ctx.fillText('Б/Н',256,104);
   ctx.fillStyle='#b6c0c8';
   ctx.font='700 40px system-ui, -apple-system, Segoe UI, sans-serif';
   ctx.fillText('БЕЗ НОМЕРА',256,192);
  }else{
   ctx.fillStyle='#101c26';
   ctx.font='900 156px system-ui, -apple-system, Segoe UI, sans-serif';
   ctx.fillText(targetId,256,134);
  }
  const map=new T.CanvasTexture(c);
  map.flipY=false;map.colorSpace=T.SRGB;
  const mat=new T.Material({color:new T.Color().setRGB(1,1,1),map,roughness:unmarked?0.8:0.52,metalness:0.06,side:T.DoubleSide});
  tagMaps.set(key,mat);return mat;
 }
 async function material(glb,prim,d,key,variant=''){
  const k=key+'|'+variant+'|'+JSON.stringify(d.material);if(mats.has(k))return mats.get(k);
  const m=glb.json.materials?.[prim.material],cfg=d.material,b=cfg.base;
  if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite))throw Error('bad material');
  const tex=await texture(glb,m?.pbrMetallicRoughness?.baseColorTexture?.index,key.split('|').slice(0,2).join('|')),opt={color:new T.Color().setRGB(...b.slice(0,3)),map:tex,side:T.DoubleSide,transparent:cfg.mode===2,opacity:b[3],alphaTest:cfg.mode===1?cfg.cutoff:0,depthWrite:cfg.mode!==2,vertexColors:prim.attributes.COLOR_0!==undefined};
  let rough=cfg.rough,metal=cfg.metal;
  if(variant==='unmarked'){
   const nm=m?.name||'';
   if(/Red reflective panel|Signal vermilion/i.test(nm)){
    opt.color.setRGB(0.16,0.19,0.22);rough=0.82;metal=0.08;
   }else if(/Survey board ivory|Pole ivory/i.test(nm)){
    opt.color.setRGB(0.41,0.44,0.46);rough=0.84;metal=0.06;
   }else if(!/Prism|Lens/i.test(nm)){
    opt.color.setRGB(b[0]*0.65,b[1]*0.68,b[2]*0.72);rough=Math.max(rough,0.72);
   }
  }
  if(m?.name?.startsWith('Leaf ')){
    if(!leafMap){
      const tile=branchTexture();
      leafPixels=tile.getContext('2d').getImageData(0,0,tile.width,tile.height);
      leafMap=new T.CanvasTexture(tile);leafMap.flipY=false;
    }
    opt.map=leafMap;opt.alphaTest=.35;
  }
  if(!isNativeCity(d)&&/concrete|Structure interior|Base stone/i.test(m?.name||''))opt.color.setRGB(.211,.199,.178);
  const out=cfg.unlit?new T.BasicMaterial(opt):new T.Material({...opt,roughness:rough,metalness:metal,emissive:new T.Color().setRGB(...cfg.emissive)});
  await applyFrozenCityMaterial(out,m,d,index=>texture(glb,index,key.split('|').slice(0,2).join('|'),''));
  await applyFrozenGroundMaterial(T,out,m,d);
  mats.set(k,out);return out;
 }
 function firstHit(objs,origin,dir,max){
  const direction=vec(dir).normalize();if(!Number.isFinite(max)||max<.001)return null;
  const ray=new T.Raycaster(vec(origin),direction,.00005,max);
  return ray.intersectObjects(objs,false).find(h=>{
    if(!h.object.visible)return false;
    if(!leafMap||h.object.material.map!==leafMap||!h.uv)return true;
    const {width:w,height:t,data}=leafPixels;
    const i=Math.max(0,Math.min(w-1,Math.floor(h.uv.x*w)));
    const j=Math.max(0,Math.min(t-1,Math.floor(h.uv.y*t)));
    return data[(j*w+i)*4+3]>=.35*255;
  })||null;
 }
 function anchors(glb){
  const out={};const visit=(i,m)=>{const n=glb.json.nodes[i],M=mul(m,trs(n));if(['CORE_FOOT_DATUM','CORE_PRISM_CENTER','BIPOD_CONTACT_LEFT','BIPOD_CONTACT_RIGHT'].includes(n.name))out[n.name]=point(M,[0,0,0]);for(const c of n.children||[])visit(c,M)};
  for(const i of glb.json.scenes[glb.json.scene||0].nodes)visit(i,identity());return out;
 }
 function clear(){scene=null;objects=[];worldObjects=[];byTarget=new Map();epoch=null;stats=null;guardStatus='Общий полигон закрыт'}
 async function build(snapshot,expected,axisOrigin,stillActive){
  if(!snapshot||snapshot.core!==CORE||snapshot.freeze!==true||!snapshot.epoch||!Array.isArray(snapshot.draws)||!Array.isArray(snapshot.targetPlacements)||snapshot.draws.length>6000||
    !expected||!Array.isArray(expected.points)||!valid3(axisOrigin))throw Error('Нет проверенного снимка стройки');
  if(snapshot.stationId!==expected.stationId)throw Error('Установка изменилась');
  const presence=snapshot.worldPresence;
  if(!presence?.m3Visible||presence.dlVisible||presence.legacySightVisible!==0||presence.replacementMarkersVisible!==expected.points.length)throw Error('Модель установки или набор видимых отражателей не совпали с общим миром');

  if(snapshot.draws.some(d=>!finite16(d.matrix)||!Number.isInteger(d.mesh)||!Number.isInteger(d.primitive)))throw Error('Повреждённая матрица объекта');
  const ids=new Set(expected.points.map(p=>p.name)),names=new Set(snapshot.targetPlacements.map(p=>p.targetId));
  if(ids.size!==names.size||[...ids].some(n=>!names.has(n)))throw Error('Не совпадают подлинные цели F01 ('+ids.size+' / '+names.size+')');
  const needed=new Map();for(const d of snapshot.draws){if(needed.has(d.file)&&needed.get(d.file)!==d.sha)throw Error('Несогласованный GLB');needed.set(d.file,d.sha)}
  if(needed.size>200)throw Error('Слишком много моделей оптической сцены');
  const loaded=new Map();const list=[...needed];for(let i=0;i<list.length;i+=6){for(const [file,x] of await Promise.all(list.slice(i,i+6).map(async([f,h])=>[f,await load(f,h)])))loaded.set(file,x);if(!stillActive())return false}
  const NS=new T.Scene(),sky=snapshot.lights?.skyHorizon||[.32,.62,.9],ground=snapshot.lights?.skyGround||[.33,.31,.25];
  NS.background=new T.Color().setRGB(...sky);
  await applyFrozenDaylight(T,NS);
  const light=new T.HemisphereLight(new T.Color().setRGB(...sky),new T.Color().setRGB(...ground),1.62);light.position.set(0,1,0);NS.add(light);
  const s=snapshot.lights?.sunDirection||[-.52,-.65,.72],rgb=snapshot.lights?.sunColor||[1,.92,.79],sun=new T.DirectionalLight(new T.Color().setRGB(...rgb),2.25);sun.position.set(s[0]*80,s[2]*80,-s[1]*80);sun.castShadow=false;NS.add(sun);
  const all=[],wobjs=[],targetMap=new Map();let tris=0;
  for(let i=0;i<snapshot.draws.length;i++){
   const d=snapshot.draws[i],g=loaded.get(d.file),p=g.json.meshes?.[d.mesh]?.primitives?.[d.primitive];if(!p)throw Error('Индекс GLB не совпал');
   const variant=d.targetId==='Без номера'&&!d.node?.startsWith('REFLECTOR_CENTROID')?'unmarked':'';
   const key=d.file+'|'+d.sha+'|'+d.mesh+'|'+d.primitive,geo=geom(g,p,key),mat=await material(g,p,d,key,variant);
   applyFrozenGroundUV(T,geo,g.json.materials?.[p.material],d);
   const o=new T.Mesh(geo,mat);o.matrixAutoUpdate=false;o.matrix.fromArray(mul(worldToNative,d.matrix));o.matrixWorldNeedsUpdate=true;o.castShadow=false;o.receiveShadow=false;o.frustumCulled=true;
   // IDs are existing native payload identities; they never become aim-assistance or visible text.
   o.userData={targetId:d.targetId||null,node:d.node,asset:d.id};NS.add(o);all.push(o);
   tris+=(geo.index?.count??geo.attributes.position.count)/3;
   if(d.targetId){if(!ids.has(d.targetId))throw Error('Чужая цель');if(!targetMap.has(d.targetId))targetMap.set(d.targetId,[]);targetMap.get(d.targetId).push(o)}else wobjs.push(o);
   if(i%70===0&&!stillActive())return false;
  }
  // Mount non-raycastable 3D survey nameplate above each reflector (K2/K3/K4 vs weathered Б/Н)
  for(const p of expected.points){
   const t=snapshot.targetPlacements.find(q=>q.targetId===p.name);
   if(!t)continue;
   const plate=new T.Mesh(getTagGeometry(),getTagMaterial(p.name));
   plate.matrixAutoUpdate=false;
   plate.matrix.fromArray(mul(worldToNative,place(t)));
   plate.matrixWorldNeedsUpdate=true;
   plate.castShadow=false;plate.receiveShadow=false;plate.frustumCulled=true;
   NS.add(plate);
  }
  NS.updateMatrixWorld(true);
  let rayClear=0,support=0,supportFailures=0,centerError=0;
  for(const p of expected.points){
   const t=snapshot.targetPlacements.find(q=>q.targetId===p.name);const g=loaded.get(t.file),aa=anchors(g),M=place(t),lum=targetMap.get(p.name),centre=[p.e,p.z+p.ht,-p.n];if(!lum||Object.keys(aa).length!==4)throw Error('Отражатель не найден');
   const trueOrigin=transform(M,aa.CORE_PRISM_CENTER);centerError=Math.max(centerError,Math.hypot(...trueOrigin.map((v,i)=>v-centre[i])));if(!nearEqual(trueOrigin,centre,2e-6))throw Error('Центр отражателя не совпал');
   const disk=lum.filter(o=>o.userData.node?.startsWith('REFLECTOR_CENTROID'));if(!disk.length)throw Error('Нет физического диска');
   // Direct actual world ray at the reference center, checking the calibrated GLB disk.
   const dir=centre.map((v,i)=>v-axisOrigin[i]),L=Math.hypot(...dir),hit=firstHit(all,axisOrigin,dir,L+.003);
   if(hit?.object.userData.targetId===p.name&&hit.object.userData.node?.startsWith('REFLECTOR_CENTROID'))rayClear++;
   for(const name of ['CORE_FOOT_DATUM','BIPOD_CONTACT_LEFT','BIPOD_CONTACT_RIGHT']){
    const q=transform(M,aa[name]);support++;const h=firstHit(wobjs,[q[0],q[1]+3,q[2]],[0,-1,0],5);
    if(!h||Math.abs(h.distance-3)>.002)supportFailures++;
   }
  }
  if(supportFailures)throw Error('Физическая опора не совпадает с грунтом');
  if(!stillActive())return false;
  scene=NS;objects=all;worldObjects=wobjs;byTarget=targetMap;epoch=snapshot.epoch;stats={station:expected.stationId,epoch,models:needed.size,meshCount:all.length,triangles:tris,physicalTargets:ids.size,referenceRays:ids.size,clearReferenceRays:rayClear,supportPoints:support,supportFailures,freeze:true,centerError,worldPresence:{...presence}};
  guardStatus=rayClear===ids.size?'Общий мир · техника на паузе':'Общий мир · часть линий закрыта';
  return true;
 }
 function canMeasure(point,axis){
  if(!scene||!axis||!byTarget.has(point?.name))return {ok:false,reason:'Общий мир ещё не готов; отсчёт не записан.'};
  const O=[axis.origin.x,axis.origin.y,axis.origin.z],F=[axis.forward.x,axis.forward.y,axis.forward.z],p=[point.e,point.z+point.ht,-point.n],distance=Math.hypot(...p.map((v,i)=>v-O[i]));
  const hit=firstHit(objects,O,F,distance+.15);
  if(hit?.object.userData.targetId===point.name&&hit.object.userData.node?.startsWith('REFLECTOR_CENTROID'))return {ok:true};
  if(hit?.object.userData.targetId==='Без номера')return {ok:false,reason:'В окуляре безымянный болт (Б/Н) — чужая точка без номера рядом с K3. Наведитесь на красно-белую призму с табличкой '+point.name+'.'};
  if(hit?.object.userData.targetId&&hit.object.userData.targetId!==point.name)return {ok:false,reason:'В окуляре призма '+hit.object.userData.targetId+', а выбрана '+point.name+'. Наведитесь на нужную призму.'};
  if(hit&&hit.object.userData.targetId===null)return {ok:false,reason:'Линия визирования закрыта объектом. Вернитесь в обзор, дайте технике пройти и снова откройте прибор.'};
  return {ok:false,reason:'Нет сигнала от выбранной призмы. Совместите перекрестие с её центром.'};
 }
 return {build,clear,scene:()=>scene,canMeasure,diagnostics:()=>stats?{...stats,guardStatus}:null};
}
