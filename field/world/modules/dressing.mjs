// Inspection only. Never feed decoration into the instrument scene or the survey registry.
import { attachSiteFleet } from './site-fleet.mjs';

export const EXTERNAL_INSTRUMENT_ASSETS = Object.freeze({
  M3: 'm3-articulated.glb',
  SOUTH: '/f02-visual/assets/south-dl202-native-field-indexed.glb',
  FOCUS: '/early-career/instruments/focus-6plus-articulated.glb',
  Nikon: '/early-career/instruments/nikon-nivo-articulated.glb',
});

// Exact native station arrival transforms & landmarks aligned with Astra ec4b3e9 (modules/arrivals.mjs).
// Optics always use the field engines' original poses; these external tripods are visualOnly.
export const NATIVE_STATION_STARTS = Object.freeze({
  F01: ['M3',    0,     0,      0],
  F02: ['SOUTH', -38,   -25,    102.574 - 100.34 - 1.540],
  E01: ['FOCUS', -73.5, -27.2,  0],
  E02: ['Nikon', -64,   -19.2,  0],
  E03: ['FOCUS', -58,   2,      0],
  F03: ['FOCUS', 76,    -6,     0],
  F04: ['FOCUS', 0,     0,      0],
  F05: ['FOCUS', 10.6,  33.2,   0],
  E04: ['M3',    100,   76,     0],
  E06: ['SOUTH', 123,   75.5,   0.13335711],
  F06: ['FOCUS', 75,    -4,     0],
  F07: ['SOUTH', 122.4, 93.8,   0.821356783],
  F08: ['SOUTH', 122.8, 106.6,  -8.14864322],
  U01: ['FOCUS', 46.5,  45,     20],
  U02: ['SOUTH', 58,    26,     0],
  U03: ['FOCUS', 68.5,  47.5,   20],
  U04: ['Nikon', 51,    49,     20],
  F09: ['SOUTH', 122.8, 106.6,  -8.14864322],
  F10: ['FOCUS', 124,   125,    -8.2],
  F11: ['FOCUS', 124,   125,    -8.2],
});

export const NATIVE_STATION_LANDMARKS = Object.freeze({
  F06: [78,    2,     -0.75, 'P0'],
  F07: [116,   89,    1.25,  'RP-A'],
  F08: [111.2, 95.4,  -7.65, 'RB-L'],
  U01: [50,    48,    20,    'P1'],
  U02: [60,    36.2,  1.25,  'РП-Н'],
  U03: [50,    48,    20.001,'B1'],
  U04: [50,    48,    20.001,'B1'],
  F09: [111.2, 95.4,  -7.65, 'RB-L'],
  F10: [118.6, 132.2, -6.55, 'W2'],
  F11: [118.6, 132.2, -6.55, 'W2'],
});

export function alignStationArrivals(m, views) {
  for (const st of m.stages.slice(1, 21)) {
    const mid = st.missionId;
    const spec = NATIVE_STATION_STARTS[mid];
    if (!spec) continue;
    const [kind, x, y, z] = spec;
    const assetKey = EXTERNAL_INSTRUMENT_ASSETS[kind];
    if (mid === 'F11') {
      st.stationId = 'S';
    }
    st.instrumentId = kind.toLowerCase();
    if (mid === 'F01') {
      if (st.flyover?.posKeys?.length) {
        st.flyover.posKeys[st.flyover.posKeys.length - 1] = st.stationCamera.position;
        st.flyover.targetKeys[st.flyover.targetKeys.length - 1] = st.stationCamera.target;
      }
      continue;
    }
    const mark = NATIVE_STATION_LANDMARKS[mid] || views?.[st.ordinal]?.[0];
    if (!mark) continue;
    const yaw = Math.atan2(mark[0] - x, mark[1] - y);
    const dx = Math.sin(yaw);
    const dy = Math.cos(yaw);
    const position = [x - 2.85 * dx - 1.15 * dy, y - 2.85 * dy + 1.15 * dx, z + 1.85];
    const target = [x + 0.36 * dx, y + 0.36 * dy, z + 1.12];
    const id = 'arrival.' + mid;
    if (!m.assets.some((a) => a.key === assetKey)) m.assets.push({ key: assetKey, file: assetKey });
    m.groups[id] = [{
      id,
      assetKey,
      position: [x, y, z],
      rotation: [0, 0, -yaw],
      scale: [1, 1, 1],
      visualOnly: true,
      measurementTarget: false,
      excludeFromSurveyRays: true,
      instrumentKind: kind.toLowerCase(),
    }];
    if (!st.beforeGroups.includes(id)) st.beforeGroups = [...st.beforeGroups, id];
    st.stationCamera = { position, target, fov: 52 };
    const f = st.flyover;
    if (f?.posKeys?.length) {
      f.posKeys[f.posKeys.length - 1] = position;
      f.targetKeys[f.targetKeys.length - 1] = target;
      if (st.ordinal > 10) {
        f.durationMs = 13800;
        f.posKeys.splice(-1, 0, [position[0] - dx * 1.6, position[1] - dy * 1.6, z + 3.1]);
        f.targetKeys.splice(-1, 0, [x, y, z + 1.4]);
      }
    }
  }
}

export function dress(m){
 const g=m.groups, props=[...g['site.construction-props'],...g['site.early-mobilization']];
 for(const id in g)g[id]=g[id].filter(row=>!row.id.startsWith('worker-'));
 // Use the native occupation of the posts and beam, not the old illustrative gate.
 for(const [group,files] of [
  ['s02-gate-before',['kit-e01-playable','kit-e01-decor']],
  ['s03-gate-open',['kit-e01-after-playable','kit-e01-decor']],
  ['s03-gallery-common',['kit-e02-playable','kit-e02-decor']],
  ['s04-fence-before',['kit-e03-playable-optical','kit-e03-decor']]
 ]){
   g[group]=files.map(name=>{
    const key='/early-career/kits/'+name+'.glb';
    if(!m.assets.some(a=>a.key===key))m.assets.push({key,file:key});
    return {id:group+'-'+name,assetKey:key,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true}
   });
 }
 const pre='s05-pre-R1';
 g[pre]=['kit-f03-playable-ground-repair','kit-f03-decor','f03-shoulders'].map(name=>{
   const key='/later-career/kits/'+name+'.glb';
   if(!m.assets.some(a=>a.key===key))m.assets.push({key,file:key});
   return {id:'pre6-'+name,assetKey:key,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true}
 });
 for(const stage of m.stages.slice(1,21))for(const field of ['beforeGroups','activeGroups']){
   if(stage[field]?.includes(pre))stage[field]=stage[field].map(x=>x==='s05-terrain-pre-cutout'?'terrain.bare':x);
 }
 // Register all 4 canonical external instrument GLBs (single shared cache per instrument).
 for(const file of Object.values(EXTERNAL_INSTRUMENT_ASSETS)){
   if(!m.assets.some(a=>a.key===file))m.assets.push({key:file,file});
 }
 const fleet={'delivery-01':'delivery','dozer-01':'dozer','vis-excavator':'scoop','vis-dumptruck':'payload','vis-roller':'roller','vis-03_panel_van':'03_panel_van','vis-01_sedan':'01_sedan'};
 for(const model of Object.values(fleet)){
   const file='/fleet/'+model+'.glb';
   if(!m.assets.some(a=>a.key===file))m.assets.push({key:file,file});
 }
 const bands=Array.from({length:21},()=>[]);
 function place(from,name,x,y,yaw=0,size=1,z=0){
  if(name.startsWith('worker-'))return;
  const asset=props.find(a=>a.id===name);
  if(!asset||asset.measurementTarget)throw Error('Missing art '+name);
  bands[from].push({id:'cin-'+from+'-'+bands[from].length,assetKey:fleet[name]?"/fleet/"+fleet[name]+".glb":asset.assetKey,
   position:[x,y,z],rotation:[0,0,yaw],scale:[size,size,size],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true})
 }
 // Diverse instanced shelter-belt species (0 extra GLBs, 0 extra draw calls — all 4 species already instanced!).
 const speciesKeys=[
  'tools/career-city-greenery-reference/assets/linden-far.glb',
  'tools/career-city-greenery-reference/assets/poplar-far.glb',
  'tools/career-city-greenery-reference/assets/birch-far.glb',
  'tools/career-city-greenery-reference/assets/spruce-far.glb',
 ];
 for(const sk of speciesKeys){
  if(!m.assets.some(a=>a.key===sk))m.assets.push({key:sk,file:sk});
 }
 const hedge='vis-early-mob-hedge-sw1';
 let treeIdx=0;
 // Shelter belts with gaps at the site gate and the service entrances.
 for(const [x,y,a,count] of [[-90,-10,1.57,6],[-82,18,0,6],[-44,57,.2,5],[21,83,.08,6],[123,5,1.3,5],[143,68,1.55,7],[73,109,0,8],[-14,-21,.08,4]]){
  for(let i=0;i<count;i++){
   const X=x+Math.cos(a)*i*6+Math.sin(i*12.7+y)*2,Y=y+Math.sin(a)*i*6+Math.cos(i*13.4+x)*2;
   const sk=speciesKeys[(treeIdx++)%speciesKeys.length];
   const sz=.66+.46*Math.abs(Math.sin(x+i*7));
   bands[1].push({id:'cin-1-tree-'+treeIdx,assetKey:sk,
    position:[X,Y,0],rotation:[0,0,i*2.1],scale:[sz*(.90+.13*Math.cos(i*2.7)),sz*(.97+.1*Math.sin(y+i)),sz*(1+.09*Math.sin(x-i))],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true});
   if(i%2===0)place(1,hedge,X+1,Y-2,a,.78);
  }
 }
 // Accumulated construction staging props across stages 1..20 (strictly clear of tower, pit, decks & survey rays).
 for(const row of [
 [1,'vis-03_panel_van',-9,-6,.28],[1,'worker-supervisor',-6,-4,1.2],
 [1,'vis-road_barrier',-4,-6,.28],[1,'vis-road_barrier',-1,-5,.28],
 [1,'rough-berm-east',-17,-10,.2],[1,'rough-pile-east',-18,-7,0,.7],
 [2,'vis-cabin',-76,-11,.1],[2,'vis-works_sign',-77,-14,.2],[2,'vis-01_sedan',-78,-26,.1],
 [2,'worker-cabin',-73,-12,.5],[2,'vis-gravel_heap',-80,-10,0,1.4],[2,'vis-ring_stack',-80,-13],
 [3,'delivery-01',-55,-16,1.6],[3,'worker-delivery-guide',-57,-21,0],
 [3,'vis-pallet_stack',-51,-14],[3,'vis-pipe_bundle_600',-50,-17,1.58],
 [3,'vis-road_barrier',-58,-23,1.55],[3,'rough-pile-east',-49,-12],
 [4,'vis-reel_timber',-55,-1],[4,'vis-roller',-47,-5,.34],[4,'vis-precast_ring',-52,-3],
 [5,'vis-cabin',-43,21,-.3],[5,'worker-stock',-44,18],[5,'vis-reel_steel',-41,17],
 [5,'rough-pipes-east',-47,17],[5,'rough-pile-east',-36,20,0,1.4],
 [6,'vis-dumptruck',100,26,.1],[6,'rough-pile-east',105,29,0,1.55],
 [6,'rough-berm-east',115,21,1.5],[6,'rough-rail-east',108,21],[6,'rough-rail-east',104,21],
 [6,'worker-supervisor',111,17],[6,'vis-pipe_bundle_600',115,16,1.5],
 [7,'delivery-01',15,45,-.5],[7,'vis-cabin',9,44,-.45],[7,'worker-stock',16,41,1.8],
 [7,'vis-pallet_stack',13,39],[7,'vis-ring_stack',12,41],[7,'vis-reel_steel',11,39],
 [7,'vis-pipe_bundle_250',20,49,1.6],[7,'rough-berm-east',25,54,.36],
 [7,'vis-03_panel_van',30,46,-.4],[7,'worker-supervisor',27,44],[7,'vis-reel_timber',29,44],
 [8,'dozer-01',32,55,1.1],[8,'rough-pile-east',37,56,.3,1.3],[8,'rough-pile-east',41,57],
 [9,'vis-dumptruck',103,91,3.2],[9,'vis-cabin',100,99],[9,'worker-stock',104,96],
 [9,'vis-pipe_bundle_600',109,98],[9,'vis-pipe_bundle_250',109,96],[9,'vis-ring_stack',112,96],
 [9,'vis-gravel_heap',116,101,0,1.5],[9,'rough-berm-east',126,100,.4],
 [10,'vis-roller',134,88,-.8],[10,'vis-precast_ring',128,90],[10,'vis-ring_stack',130,92],
 [10,'rough-pile-east',138,85,.3,1.75],[10,'rough-pile-east',138,82],[10,'worker-supervisor',132,81],
 // Stages 11–20 pit & foundation staging (outside pit [110..142,92..130] and tower [42..86,40..78]).
 [11,'vis-road_barrier',94,18,.4],[11,'vis-road_barrier',97,19,.4],[11,'vis-gravel_heap',96,24,0,1.35],
 [12,'vis-road_barrier',106,96,1.57],[12,'vis-road_barrier',106,102,1.57],[12,'vis-precast_ring',103,106],
 [13,'vis-ring_stack',102,112],[13,'vis-pipe_bundle_250',104,116,1.57],
 [14,'vis-pallet_stack',36,34,.2],[14,'vis-reel_steel',32,34,0],
 [15,'vis-reel_timber',30,38,.4],
 [16,'vis-pallet_stack',38,31,.1],
 [18,'vis-road_barrier',105,118,1.57],[18,'vis-precast_ring',101,122],
 [19,'vis-pipe_bundle_600',98,125,0.2],[19,'vis-ring_stack',103,128],
 [20,'vis-works_sign',108,88,.4],[20,'vis-road_barrier',110,88,.4]
 ])place(...row);
 const forest='/world/modules/rim.glb';
 if(!m.assets.some(a=>a.key===forest))m.assets.push({key:forest,file:forest});
 g['city.exterior'].push({id:'forest-horizon',assetKey:forest,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true,excludeFromShadowCastingNearSite:true});
 const key='/world/modules/verges.glb';
 if(!m.assets.some(a=>a.key===key))m.assets.push({key,file:key});
 bands[1].push({id:'verge',assetKey:key,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true});
 // Register lightweight Amber rooftop HVAC/skylight/parapet assemblies (disassemble in lockstep with amber.work-30).
 const roofKey='career_unified_17_v2/assets/hero-rooftops.glb';
 if(!m.assets.some(a=>a.key===roofKey))m.assets.push({key:roofKey,file:roofKey});
 if(Array.isArray(g['amber.work-30']) && !g['amber.work-30'].some(r=>r.id==='amber.hero-rooftops')){
  g['amber.work-30'].push({id:'amber.hero-rooftops',assetKey:roofKey,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,excludeFromSurveyRays:true});
 }
 // The reviewed post occupies the same pad as the introductory tripod.
 m.stages[1].activeGroups=m.stages[1].activeGroups.filter(id=>id!=='intro.m3.k1');

 // Fix #20 F11 visual continuity & exact stationId='S' (Astra ec4b3e9): retain the 5-storey exterior (ZERO 5->10 jump!).
 const s20=m.stages[20];
 if(s20){
  s20.stationId='S';
  const fixRetained=(list)=>list
   .filter(id=>id!=='tower.floor-10'&&id!=='amber.work-12'&&id!=='site.materials.central'&&id!=='site.materials.east')
   .concat(['tower.floor-05','amber.work-08','s09-g06-deck-controls','s10-height-release','s11-column-offsets','s12-verified-deck'])
   .filter((id,idx,arr)=>arr.indexOf(id)===idx);
  s20.beforeGroups=fixRetained(s20.beforeGroups);
  s20.activeGroups=fixRetained(s20.activeGroups);
 }

 // The verified upper anchors were authored at the tenth-floor deck. The
 // retained five-storey exterior has no support there; keep the original
 // group for a future real tenth floor, but do not mount it in these shots.
 const upperAnchors='s12-verified-deck';
 const hasTowerFloor=(groups,floor)=>groups.some(id=>(g[id]||[]).some(row=>
  row.id.startsWith('tower.chunk.')&&row.nodePrefixMask?.includes(floor)));
 for(const st of m.stages.slice(1,21)){
  let suppressed=false;
  for(const key of ['beforeGroups','activeGroups']){
   const groups=st[key];
   if(groups.includes(upperAnchors)&&hasTowerFloor(groups,'perm.floor-05')&&!hasTowerFloor(groups,'perm.floor-10')){
    st[key]=groups.filter(id=>id!==upperAnchors);suppressed=true;
   }
  }
  if(suppressed&&st.changes){
   const changes=st.changes;
   st.changes={...changes,
    add:(changes.add||[]).filter(id=>id!==upperAnchors||st.activeGroups.includes(upperAnchors)),
    remove:(changes.remove||[]).filter(id=>id!==upperAnchors||st.beforeGroups.includes(upperAnchors))};
  }
 }

 const cameras=[
  [[-3.1,-3.6,1.65],[.45,.4,.86]],
  [[-88,-23,1.9],[-81.6,-17.8,.85]],
  [[-67,-35,2.65],[-63.5,-21.5,1.65]],
  [[-75,-18,2.55],[-66,-9.6,2]],
  [[-63,-3,2.1],[-51.7,10,1.3]],
  [[78,-8.5,3.4],[97,11,1.1]],
  [[24,24,2.05],[21,32,.8]],
  [[13,34,2.6],[25,37,1.16]],
  [[96,79,5.3],[105,88,.78]],
  [[115.5,83,2.9],[124,80,1.1]],
  // Stages 11–20 landing cameras framed cleanly behind the real external station instrument.
  [[72.7,17,4.2],[88.5,8,0]],
  [[124.5,87.4,4.0],[129,114,-4.0]],
  [[117,101,-5.5],[126,117,-7.7]],
  [[33,39,22.8],[48,58,20.4]],
  [[35,41,22.8],[48,58,20.4]],
  [[44,44,22.6],[61,55,22.0]],
  [[45,42,23.2],[67,59,23.0]],
  [[124.4,105.5,-5.5],[123,119,-6.52]],
  [[116,111.2,-5.5],[123,119,-5.7]],
  [[115,110.8,-5.5],[122.2,116.3,-7.45]],
 ];
 attachSiteFleet(m, bands);
 for(let i=1;i<=20;i++){
  const st=m.stages[i],f=st.flyover,[position,target]=cameras[i-1];
  const id='cinema.'+i;
  const rows=bands.slice(1,i+1).flat();
  g[id]=rows;
  if(!st.beforeGroups.includes(id))st.beforeGroups=[...st.beforeGroups,id];
  if(!st.activeGroups.includes(id))st.activeGroups=[...st.activeGroups,id];
  st.stationCamera={...st.stationCamera,position,target};
  if(f&&f.posKeys&&f.posKeys.length){
   f.posKeys[f.posKeys.length-1]=position;
   f.targetKeys[f.targetKeys.length-1]=target;
  }
  if(i===1){f.posKeys=[[-39,32,28],[-29,3,14],[-14,-10,5],position];f.targetKeys=[[10,20,0],[4,2,1],[0,0,1],target];}
 }
 m.intro.bareGroups.push('cinema.1');
}
