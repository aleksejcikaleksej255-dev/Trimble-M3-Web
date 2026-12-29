// Arrival transforms in site ENU. Optics always use the field engines' original poses.
// F02 uses WORLD_TO_SOUTH; E01–F05 use the native station specs; E04/E06/U03/U04
// use SPECS. F06–09 use LAYOUT. F10/F11 use toWorld(id, stations.S.foot).
export const starts = {
 F01:['m3',0,0,0], F02:['south',-38,-25,102.574-100.34-1.540],
 E01:['focus',-73.5,-27.2,0], E02:['nikon',-64,-19.2,0], E03:['focus',-58,2,0],
 F03:['focus',76,-6,0], F04:['focus',0,0,0], F05:['focus',10.6,33.2,0],
 E04:['m3',100,76,0], E06:['south',123,75.5,.13335711],
 F06:['focus',75,-4,0], F07:['south',122.4,93.8,.821356783],
 F08:['south',122.8,106.6,-8.14864322], U01:['focus',46.5,45,20],
 U02:['south',58,26,0], U03:['focus',68.5,47.5,20], U04:['nikon',51,49,20],
 F09:['south',122.8,106.6,-8.14864322], F10:['focus',124,125,-8.2], F11:['focus',124,125,-8.2]
};
export const landmarks={
 F06:[78,2,-.75,'P0'], F07:[116,89,1.25,'RP-A'], F08:[111.2,95.4,-7.65,'RB-L'],
 U01:[50,48,20,'P1'], U02:[60,36.2,1.25,'РП-Н'], U03:[50,48,20.001,'B1'],
 U04:[50,48,20.001,'B1'], F09:[111.2,95.4,-7.65,'RB-L'],
 F10:[118.6,132.2,-6.55,'W2'], F11:[118.6,132.2,-6.55,'W2']
};
const models={
 focus:'/early-career/instruments/focus-6plus-articulated.glb',
 nikon:'/early-career/instruments/nikon-nivo-articulated.glb',
 m3:'m3-articulated.glb',south:'/f02-visual/assets/south-dl202-native-field-indexed.glb'
};
export function bindArrivals(m,views){
 for(const st of m.stages.slice(1,21)){
  const mid=st.missionId,[kind,x,y,z]=starts[mid],assetKey=models[kind];
  if(mid==='F11'){
   st.stationId='S';
   for(const key of ['beforeGroups','activeGroups'])st[key]=st[key].map(g=>g==='tower.floor-10'?'tower.floor-05':g==='amber.work-12'?'amber.work-08':g);
  }
  st.instrumentId=kind;
  if(mid==='F01'){
   st.flyover.posKeys[st.flyover.posKeys.length-1]=st.stationCamera.position;
   st.flyover.targetKeys[st.flyover.targetKeys.length-1]=st.stationCamera.target;
   continue;
  }
  const mark=landmarks[mid]||views[st.ordinal][0];
  const yaw=Math.atan2(mark[0]-x,mark[1]-y),dx=Math.sin(yaw),dy=Math.cos(yaw);
  const position=[x-2.85*dx-1.15*dy,y-2.85*dy+1.15*dx,z+1.85];
  const target=[x+.36*dx,y+.36*dy,z+1.12];
  const id='arrival.'+mid;
  if(!m.assets.some(a=>a.key===assetKey))m.assets.push({key:assetKey,file:assetKey});
  m.groups[id]=[{id,assetKey,position:[x,y,z],rotation:[0,0,-yaw],scale:[1,1,1],visualOnly:true,
   measurementTarget:false,excludeFromSurveyRays:true,instrumentKind:kind}];
  // The SOUTH origin is 8.643 mm above its metal tips. Use the same
  // compacted footing and gravel cap as the physical F02 site. No ray targets.
  if(mid==='E01'||mid==='E02')m.groups[id][0].legRise=mid==='E01'?.03:.07;
  const baseZ={F02:-.03,E06:-.03,F07:-.04,F08:-8.32}[mid];
  if(baseZ!==undefined){
   const top=z-.00864289;
   for(const [part,file,base,height] of [
    ['support','f02-grade-support.glb',baseZ,top-baseZ],
    ['cap','f02-station-pad.glb',top,1]
   ]){
    const path='/f02-visual/assets/'+file;
    if(!m.assets.some(a=>a.key===path))m.assets.push({key:path,file:path});
    m.groups[id].push({id:'landing-'+part+'-'+mid,assetKey:path,
      position:[x,y,base],rotation:[0,0,.2],scale:[1,1,height],
      visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true});
   }
  }
  st.beforeGroups=[...st.beforeGroups,id];
  st.stationCamera={position,target,fov:52};
  const f=st.flyover;
  f.posKeys[f.posKeys.length-1]=position;
  f.targetKeys[f.targetKeys.length-1]=target;
  if(st.ordinal>10){
   f.durationMs=13800;
   f.posKeys.splice(-1,0,[position[0]-dx*1.6,position[1]-dy*1.6,z+3.1]);
   f.targetKeys.splice(-1,0,[x,y,z+1.4]);
  }
 }
}
// Shared work-front GLBs from the actual optics manifests. The outer renderer
// never participates in measurement or supplies completion events.
export function bindFronts(m,night,recipes){
 const prior=m.stages[19].activeGroups.slice();
 for(const st of m.stages.slice(18,21)){
  const mid=st.missionId;
  if(mid==='F11'){
   // Carry forward native physical work, not the previous shot's decoration band.
   const retained=prior.map(g=>g==='cinema.19'&&m.groups['cinema.20']?'cinema.20':g);
   st.beforeGroups=retained.slice();
   st.activeGroups=[...retained.filter(g=>g!=='s19-pile-installation'),'s20-pile-executive-hold'];
  }
  for(const [key,phase] of [['beforeGroups','pre'],['activeGroups','post']]){
   const src=mid==='F09'?recipes.F10.pre:recipes[mid][phase];
   const group='front.'+mid+'.'+phase;
   const source=mid==='F09'?night:src.overlays.filter(r=>!['actual-native-focus','actual-native-south','native-south-staff','native-partner-prism'].includes(r.id));
   m.groups[group]=source.map(r=>{
    const file=r.file.startsWith('/')?r.file:'/native1821/'+r.file;
    const prev=m.assets.find(a=>a.key===file);
    if(prev&&prev.sha256!==r.sha256)throw Error('Asset conflict '+file);
    if(!prev)m.assets.push({key:file,file,sha256:r.sha256});
    return {id:group+'.'+r.id,assetKey:file,position:r.positionENU??r.position,
     rotation:r.rotation??[0,0,r.rotationZ??0],scale:r.scale??[1,1,1],
     visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true};
   });
   st[key]=[...st[key].filter(g=>!src.replaceGroups.includes(g)),group];
  }
  st.changes={add:st.activeGroups.filter(g=>!st.beforeGroups.includes(g)),remove:st.beforeGroups.filter(g=>!st.activeGroups.includes(g))};
 }
}

// Only the approach camera sees these telescoping leg adjustments. On E01
// the forward shoe rests on the raised slab. On E02 all feet rest on asphalt.
export function fitLegs(glb,row){
 if(!row.legRise)return;
 const {json,bin}=glb,done=new Set();
 const fixed=json.nodes.find(n=>/^(FOCUS|NIKON)_FIXED$/.test(n.name));
 if(!fixed)throw Error('Missing tripod mesh');
 const data=new DataView(bin);
 for(const prim of json.meshes[fixed.mesh].primitives){
  const k=prim.attributes.POSITION,a=json.accessors[k];
  if(done.has(k)||a.min[1]>=.49)continue;
  done.add(k);
  const v=json.bufferViews[a.bufferView],stride=v.byteStride||12;
  if(a.componentType!==5126||a.type!=='VEC3')throw Error('Tripod position layout');
  let low=Infinity,high=-Infinity;
  for(let i=0;i<a.count;i++){
   const off=(v.byteOffset||0)+(a.byteOffset||0)+stride*i;
   const y=data.getFloat32(off+4,true),z=data.getFloat32(off+8,true);
   const adjust=row.id==='arrival.E02'||z<0;
   const h=adjust?y+row.legRise*Math.min(1,Math.max(0,(.49-y)/.32)):y;
   data.setFloat32(off+4,h,true);
   low=Math.min(low,h);high=Math.max(high,h);
  }
  a.min[1]=low;a.max[1]=high;
 }
}
