import {applyFrozenGroundMaterial,applyFrozenGroundUV} from './f02-optics-ground.mjs';
// Shared existing optical environment appearance helper
import {isNativeCity,applyFrozenDaylight,applyFrozenCityMaterial} from './f01-optical-environment.mjs';
/* Opt-in native renderer adapter. Parent world is FROZEN while this scene is used.
 * No write to native state, progress, angle, focus, rows, Acknowledge, or target selection.
 * GLB primitives+matrices match parent renderer's current actual instances. */
import {branchTexture} from '../career-final-early-immersive/surface.mjs'
import {parseGLB,accessor} from '../career-live-viewer/glb.mjs';
import {mul,point,place,trs,identity} from '../career-live-viewer/math.mjs';
// Separate frozen F02 adapter for the existing SOUTH field world, without any alternative readings.
 // Base decoder and its exact station/target values remain in south-dl-202.html.
 import {WORLD_TO_SOUTH,STAFF_IDS,SCAN_FACE,STATIONS,FEET,expectedDistance,checkNear,queryActualTriangles} from './f02-optical-contract.mjs';
 const stationIdOK=s=>s==='S1'||s==='S2';
 const finite16=m=>Array.isArray(m)&&m.length===16&&m.every(Number.isFinite);
 // createSharedSouth uses the same pinned source loading, geom/UV/embedded textures, day sky and city
 // appearance bridge as the working F01. Source generator injects existing helper functions here.
const digest=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
export function createSharedSouth(T){
 const files=new Map(),geoms=new Map(),mats=new Map(),texs=new Map();
 let scene=null,objects=[],byTarget=new Map(),worldObjects=[],epoch=null,stats=null,guardStatus='Нет общего полигона';
 const vec=v=>new T.Vector3(...v);
 async function load(file,hash){
  if(typeof file!=='string'||file.includes('..')||file.startsWith('/')||!file.endsWith('.glb')||!/^[a-f0-9]{64}$/.test(hash))throw Error('Неутверждённый GLB');
  const key=file+'|'+hash;if(files.has(key))return files.get(key);
  const promise=(async()=>{const url=new URL(file,location.href);if(url.origin!==location.origin)throw Error('Внешний GLB запрещён');
   const r=await fetch(url,{credentials:'same-origin'});if(!r.ok)throw Error('Нет бинарника сцены: '+file);
   const ab=await r.arrayBuffer();if(await digest(ab)!==hash)throw Error('Изменилась модель сцены: '+file);return parseGLB(ab)})();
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
 async function material(glb,prim,d,key){
  const k=key+'|'+JSON.stringify(d.material);if(mats.has(k))return mats.get(k);
  const m=glb.json.materials?.[prim.material],cfg=d.material,b=cfg.base;
  if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite))throw Error('bad material');
  const tex=await texture(glb,m?.pbrMetallicRoughness?.baseColorTexture?.index,key.split('|').slice(0,2).join('|')),opt={color:new T.Color().setRGB(...b.slice(0,3)),map:tex,side:T.DoubleSide,transparent:cfg.mode===2,opacity:b[3],alphaTest:cfg.mode===1?cfg.cutoff:0,depthWrite:cfg.mode!==2,vertexColors:prim.attributes.COLOR_0!==undefined};
  if(m?.name?.startsWith('Leaf ')){
    if(!leafMap){
      const tile=branchTexture();
      leafPixels=tile.getContext('2d').getImageData(0,0,tile.width,tile.height);
      leafMap=new T.CanvasTexture(tile);leafMap.flipY=false;
    }
    opt.map=leafMap;opt.alphaTest=.35;
  }
  if(!isNativeCity(d)&&/concrete|Structure interior|Base stone/i.test(m?.name||''))opt.color.setRGB(.211,.199,.178);
  if(d.targetId&&d.node?.startsWith(SCAN_FACE)){opt.toneMapped=false;opt.side=0;}
  const out=cfg.unlit?new T.BasicMaterial(opt):new T.Material({...opt,roughness:cfg.rough,metalness:cfg.metal,emissive:new T.Color().setRGB(...cfg.emissive)});
  await applyFrozenCityMaterial(out,m,d,index=>texture(glb,index,key.split('|').slice(0,2).join('|'),''));
  await applyFrozenGroundMaterial(T,out,m,d);
  mats.set(k,out);return out;
 }
 function firstHit(objs,origin,dir,max){
  const direction=vec(dir).normalize();if(!Number.isFinite(max)||max<.001)return null;
  const ray=new T.Raycaster(vec(origin),direction,.00005,max);
  return queryActualTriangles(ray,objs).find(h=>{
    if(!h.object.visible)return false;
    if(!leafMap||h.object.material.map!==leafMap||!h.uv)return true;
    const {width:w,height:t,data}=leafPixels;
    const i=Math.max(0,Math.min(w-1,Math.floor(h.uv.x*w)));
    const j=Math.max(0,Math.min(t-1,Math.floor(h.uv.y*t)));
    return data[(j*w+i)*4+3]>=.35*255;
  })||null;
 }

 // Exact existing renderer draw -> native SOUTH camera. Geometry itself is never changed.
 function clear(){scene=null;objects=[];byTarget=new Map();epoch=null;stats=null;guardStatus='No frozen F02 station';}
 const SCAN=o=>o.userData.node?.startsWith(SCAN_FACE);
 function planeCorners(o){
    const p=o.geometry.attributes.position;const vs=[];
    for(let i=0;i<p.count;i++)vs.push(new T.Vector3(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(o.matrixWorld));
    const lo=Math.min(...vs.map(v=>v.y)),hi=Math.max(...vs.map(v=>v.y));
    const foots=vs.filter(v=>Math.abs(v.y-lo)<1e-5), avg=k=>foots.reduce((a,v)=>a+v[k],0)/foots.length;
    return {foot:[avg('x'),lo,avg('z')],height:hi-lo,count:p.count};
 }
 async function build(snapshot,stationId,axisOrigin,stillActive){
   if(!snapshot||snapshot.freeze!==true||snapshot.mission!=='F02'||!stationIdOK(stationId)||snapshot.stationId!==stationId||!snapshot.epoch||
      !Array.isArray(snapshot.draws)||snapshot.draws.length>6500||!checkNear(axisOrigin,STATIONS[stationId].axis,1e-7))throw Error('F02 frozen geometry or station does not match SOUTH');
   const presence=snapshot.worldPresence;
   if(!presence?.dlVisible||presence.m3Visible||presence.legacySightVisible!==0)throw Error('F02 exterior instrument not at SOUTH');
   const ids=new Set(STATIONS[stationId].targets);
   if(snapshot.draws.some(d=>!finite16(d.matrix)||!Number.isInteger(d.mesh)||!Number.isInteger(d.primitive)))throw Error('Invalid frozen F02 draw');
   // The IDs are authoritative authored assets. No added dummy/pixel targets. A/B/C only
   // map actual frozen staff geometry back to original firmware's logical route.
   const named=new Set(snapshot.draws.filter(d=>STAFF_IDS[d.id]).map(d=>STAFF_IDS[d.id]));
   if(named.size!==ids.size||[...named].some(n=>!ids.has(n)))throw Error('F02 physical staff visibility differs');
   const needed=new Map();
   for(const d of snapshot.draws){
     if(!/^[a-f0-9]{64}$/.test(d.sha||''))throw Error('Unpinned frozen F02 asset: '+d.file);
     if(needed.has(d.file)&&needed.get(d.file)!==d.sha)throw Error('F02 inconsistent GLB identity');
     needed.set(d.file,d.sha);
   }
   if(needed.size>240)throw Error('Too many frozen F02 assets');
   const loaded=new Map(),list=[...needed];
   for(let i=0;i<list.length;i+=6){
     for(const [f,g] of await Promise.all(list.slice(i,i+6).map(async([f,h])=>[f,await load(f,h)])))loaded.set(f,g);
     if(!stillActive())return false;
   }
   const NS=new T.Scene(),sky=snapshot.lights?.skyHorizon||[.32,.62,.9],ground=snapshot.lights?.skyGround||[.33,.31,.25];
   NS.background=new T.Color().setRGB(...sky);await applyFrozenDaylight(T,NS);
   const hemi=new T.HemisphereLight(new T.Color().setRGB(...sky),new T.Color().setRGB(...ground),1.62);hemi.position.set(0,1,0);NS.add(hemi);
   const s=snapshot.lights?.sunDirection||[-.52,-.65,.72],rgb=snapshot.lights?.sunColor||[1,.92,.79],sun=new T.DirectionalLight(new T.Color().setRGB(...rgb),2.25);sun.position.set(s[0]*80,s[2]*80,-s[1]*80);sun.castShadow=false;NS.add(sun);
   const all=[],targetMap=new Map();let tris=0;
   for(let i=0;i<snapshot.draws.length;i++){
     const source=snapshot.draws[i],name=STAFF_IDS[source.id]||null,d={...source,targetId:name};
     if(name&&!ids.has(name))throw Error('Unexpected F02 staff');
     const g=loaded.get(d.file),p=g.json.meshes?.[d.mesh]?.primitives?.[d.primitive];
     if(!p)throw Error('Missing F02 frozen primitive');
     const key=d.file+'|'+d.sha+'|'+d.mesh+'|'+d.primitive,geo=geom(g,p,key),mat=await material(g,p,d,key);
     applyFrozenGroundUV(T,geo,g.json.materials?.[p.material],d);
     const o=new T.Mesh(geo,mat);o.matrixAutoUpdate=false;o.matrix.fromArray(mul(WORLD_TO_SOUTH,d.matrix));o.matrixWorldNeedsUpdate=true;o.castShadow=false;o.receiveShadow=false;o.frustumCulled=true;
     o.userData={targetId:name,node:d.node,asset:d.id};NS.add(o);all.push(o);
     if(name){if(!targetMap.has(name))targetMap.set(name,[]);targetMap.get(name).push(o);}
     tris+=(geo.index?.count??geo.attributes.position.count)/3;
     if(i%70===0&&!stillActive())return false;
   }
   NS.updateMatrixWorld(true);
   let rayClear=0,support=0,supportFailures=0,centerError=0;
   const targets=[];
   for(const name of ids){
     const rows=targetMap.get(name),plane=rows?.filter(SCAN);
     if(plane?.length!==1)throw Error('Expected single actual canonical F02 scan plane '+name);
     const scan=planeCorners(plane[0]),foot=FEET[name];centerError=Math.max(centerError,Math.hypot(...scan.foot.map((v,i)=>v-foot[i])));
     if(!checkNear(scan.foot,foot,1e-5)||Math.abs(scan.height-3)>1e-5)throw Error('F02 scan plane does not match unchanged SOUTH rod datum '+name);
     // The actual scene must contain the crown beneath the plane. Exclude only the
     // staff's own body when testing the crown contact; all other visible obstacles stay.
     const supportHit=firstHit(all.filter(o=>o.userData.targetId!==name),[foot[0],foot[1]+.05,foot[2]],[0,-1,0],.1);
     support++;if(!supportHit||Math.abs(supportHit.distance-.05)>.004)supportFailures++;
     const dir=[foot[0]-axisOrigin[0],0,foot[2]-axisOrigin[2]],dist=expectedDistance(stationId,name),hit=firstHit(all,axisOrigin,dir,dist+.02);
     const clear=hit?.object.userData.targetId===name&&SCAN(hit.object)&&Math.abs(hit.distance-dist)<.01;
     if(clear)rayClear++;
     targets.push({name,foot:scan.foot,planeHeight:scan.height,distance:dist,rayClear:clear,supportAsset:supportHit?.object.userData.asset,supportError:supportHit?Math.abs(supportHit.distance-.05):null});
   }
   if(!stillActive())return false;
   stats={station:stationId,epoch:snapshot.epoch,models:needed.size,meshCount:all.length,triangles:tris,physicalTargets:ids.size,referenceRays:ids.size,clearReferenceRays:rayClear,supportPoints:support,supportFailures,freeze:true,centerError,targets,worldPresence:{...presence}};
   if(supportFailures||rayClear!==ids.size)throw Error('F02 physical scan/foot support failure: '+JSON.stringify(stats));
   scene=NS;objects=all;byTarget=targetMap;epoch=snapshot.epoch;guardStatus='Shared F02 scene ready';
   return true;
 }
 function canMeasure(target,axis,direction,distance){
   if(!scene||!byTarget.has(target))return {ok:false,reason:'Общий полигон F02 не готов.'};
   const hit=firstHit(objects,axis,direction,distance+.08);
   return hit?.object.userData.targetId===target&&SCAN(hit.object)?{ok:true}:{ok:false,reason:'Сигнал закрыт или визирная ось не попала на физическую рейку.'};
 }
 return {build,clear,scene:()=>scene,canMeasure,diagnostics:()=>stats?{...stats,guardStatus}:null};
}

