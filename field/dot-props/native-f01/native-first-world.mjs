// GeoLab F02 scene quality context
import {observeF02SceneContext} from '../../f02-visual/quality/scene-context.mjs';
// GeoLab F01 soil quality hook
import {setF01SoilMission} from '../../src/career-final-early-immersive/f01-soil.mjs';
import {observeF01Mission} from '../../src/career-final-early-immersive/f01-shadow-scope.mjs';
import {installComposition} from '../f01-composition/composition.mjs';
/* F01 water-vegetation: v1 */
import {installLocalBanks} from '../f01-quality/water-vegetation.mjs';
/* F01 native initial-world visual projection. This is intentionally NOT the
 * chronology replay. It uses the actual native renderer and its physical
 * shared-optics geometry export, leaving task, target, instrument and save
 * authority with existing native code. Install only in a separate playable copy. */
export const BARE_FILE='dot-props/native-f01/terrain-bare-stage5-material.glb';
export const BARE_SHA='f44dd754b5304b0948e35616007a5157b900b97a85e7262e063398fb7d068ef3';
export const BARE_ID='dot-native-f01-bare-ground';
const DETAIL_ID='dot-native-f01-original-water-grass';
const DETAIL_FILE='dot-props/native-f01-look/native-stage5-water-grass-organic.glb';
const DETAIL_SHA='43279304e930e2d5dd44ddda64d9511ae49dcfd9f6e3560312be5886e7cf0ead';
const NATIVE_TERRAIN='terrain-ground-pit',YARD='courtyard-stylobate';
const query=new URLSearchParams(typeof location==='undefined'?'':location.search);
const allowed=query.get('nativefirst')!=='off';
const f02VisualAllowed=query.get('nativef02')!=='off';
// Exact original stage-5 construction/workface layers absent from canonical stage 0.
// They stay instantiated so existing native motion/utility systems retain their IDs.
export const HIDE_SITE_IDS=Object.freeze([
  "tower-stage5","crane-main","delivery-01","dozer-01","dozer-staging",
  "barrier-south-00","barrier-south-01","barrier-south-02","barrier-south-03","barrier-south-04","barrier-south-05","barrier-south-06","barrier-south-07","barrier-south-08","barrier-south-09",
  "pallet-00","rebar-00","pallet-01","rebar-01","pallet-02","rebar-02","pallet-stack","pallet-stack-top",
  "drum-00","drum-01","drum-02","drum-03","drum-04","floodlight-00","floodlight-01","floodlight-02","floodlight-03","floodlight-04",
  "amber-west-A","amber-northwest-B","amber-north-C","amber-link-north","construction-staging-bare-optional",
  "rough-pipes-east","rough-berm-east","rough-ruts-east","rough-rail-east","rough-berm-pit","rough-ruts-west","rough-pipes-pit","rough-berm-south","rough-ruts-south",
  "street-east-optional","street-west-optional",
  "work-61","work-62","work-63","work-64","work-65","work-66","work-67","work-68","work-69","work-70","work-71","work-72","work-73","work-74","work-75","work-76","work-79","work-80","work-81",
  "rough-pipes-K1-east-look","rough-pipes-K1-south-look","vis-cabin","vis-ring_stack","vis-precast_ring","vis-pipe_bundle_600","vis-reel_steel","vis-reel_timber","vis-sorted_offcuts","vis-rubble_skip","vis-pallet_stack","vis-pipe_bundle_250","vis-works_sign","vis-road_barrier","vis-excavator","vis-roller","vis-mixer","vis-dumptruck","vis-03_panel_van","vis-01_sedan",
  "vis-P09_LOD1","vis-R11_LOD1","vis-O05_LOD1","utility-fill","utility-finish","lane-32","lane-36","lane-40","lane-44","lane-48","stock-29","stock-32","stock-35","service","spill","tip","spoil"
]);
// Exact authored yard mesh partition. Canonical stage0 registry's
// city.outer-ground allows only VIS_outer_landscape. Keep this node and the
// native external city instances; suppress later podium/stylobate/fence and
// old duplicate distant-neighborhood nodes, rather than deleting the yard GLB.
export const HIDE_YARD_NODES=Object.freeze([
  "VIS_amber_roads_flat","VIS_shared_stylobate_grade","VIS_west_terrace_landscape",
  "VIS_north_stylobate_terraces","VIS_east_green_forecourt","VIS_peripheral_podium_edges",
  "VIS_service_perimeter_east","VIS_distant_neighbourhood"
]);
const preserve=new Set(["m3-site","dl-site","sight-K2","sight-K3","sight-K4","urban-far-retained-exact","woodland-horizon-visual","rough-pile-east","rough-pile-west","vis-gravel_heap"]);
const hiddenIds=new Set([NATIVE_TERRAIN,...HIDE_SITE_IDS]);
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
function requireThat(v,msg){if(!v)throw Error('Native first F01: '+msg);}
function vecEq(a,b){return Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<1e-8);}
export function verifyNativeFirstManifest(manifest){
  requireThat(manifest?.schema==='geolab.visible-site/v1'&&manifest.units==='m'&&manifest.stage===5&&Array.isArray(manifest.nodes)&&manifest.nodes.length===345,'Unexpected source site manifest');
  const nodes=new Map(manifest.nodes.map(n=>[n.id,n]));
  requireThat(nodes.size===manifest.nodes.length&&!nodes.has(BARE_ID),'Duplicate or preinstalled node IDs');
  for(const id of [...hiddenIds,YARD,...preserve])requireThat(nodes.has(id),'Expected authored node missing: '+id);
  for(const id of [...hiddenIds,YARD])requireThat(!nodes.get(id).cityKind,'Suppressed site node has city culling semantics: '+id);
  for(const n of manifest.nodes){
    if(hiddenIds.has(n.id)||n.id===YARD||preserve.has(n.id))continue;
    requireThat(Boolean(n.cityKind),'Unclassified native node: '+n.id);
  }
  requireThat(!nodes.has(DETAIL_ID),'Duplicate original native details ID');
  for(const [id,file,pos,pin] of [
    ['rough-pile-east','tools/career-rough-ground-props/excavated-spoil-pile.glb',[43.8,22.4,0],'3ae36400f94643626a0e162d3f4434297d625feec258fc65c7ca6c75b831918c'],
    ['rough-pile-west','tools/career-rough-ground-props/excavated-spoil-pile.glb',[-77.2,5.5,0],'3ae36400f94643626a0e162d3f4434297d625feec258fc65c7ca6c75b831918c'],
    ['vis-gravel_heap','tools/career-second-dot-visual-reference/04/assets/gravel_heap.glb',[53,5,0],null]
  ]){
    const row=nodes.get(id);
    requireThat(row?.file===file&&vecEq(row.position,pos)&&vecEq(row.rotation,[0,0,0])&&vecEq(row.scale,[1,1,1])&&(!pin||row.assetSHA256===pin),'Original pile pose/source differs: '+id);
  }
  const exact=(id,file,pin)=>{
    const n=nodes.get(id);
    requireThat(n.file===file&&n.assetSHA256===pin&&vecEq(n.position,[0,0,0])&&vecEq(n.rotation,[0,0,0])&&vecEq(n.scale,[1,1,1]),'Source geometry/pin differs: '+id);
  };
  exact(NATIVE_TERRAIN,'field.glb','95db3efd157ca89da660e8b637b44746e3139b3b04d2cd1c5104431e01b72c54');
  exact(YARD,'yard.glb','7b3a7307188ce96ffe88233752b1e811bddeb3c7e0a03cdb4dd2fd78334fc10e');
  requireThat(nodes.get('m3-site').file==='m3-articulated.glb'&&nodes.get('m3-site').assetSHA256==='a95d38d9c06375d77c2c4ab5938baca4e09d567e327f91ffe9f964a5100771fd','Native M3 asset changed');
  // Camera stations checked to coincide with actual pinned native station anchors.
  // Never create a target or compute an observation from these assertions.
  for(const [id,p] of [['K1',[0,0,1.6]],['K4',[-15,40,1.6]]]){
    requireThat(vecEq(manifest.cameras.find(c=>c.id===id)?.position,p),'Native station presentation pose changed: '+id);
  }
  return true;
}
export async function installNativeFirstWorld({renderer,manifest,root,parseGLB}){
  if(!allowed)return Object.freeze({loaded:false,get active(){return false;},sync:()=>false});
  verifyNativeFirstManifest(manifest);
  const f01Composition=await installComposition({renderer,root,parseGLB});
  requireThat(renderer&&typeof renderer.prepare==='function'&&typeof renderer.instance==='function'&&typeof renderer.setAssetVisible==='function'&&typeof renderer.setNodeVisible==='function','Native renderer API differs');
  const url=new URL(BARE_FILE,root);requireThat(url.origin===location.origin,'Outside asset prohibited');
  const response=await fetch(url);requireThat(response.ok,'Missing exact initial terrain');
  const raw=await response.arrayBuffer();
  requireThat(raw.byteLength===93868&&await hash(raw)===BARE_SHA,'Initial terrain pin differs');
  const parsed=parseGLB(raw);
  requireThat(parsed?.json?.nodes?.length===1&&parsed.json.nodes[0].name==='terrain.ground','Unexpected initial terrain content');
  const data=await renderer.prepare(BARE_FILE,parsed,{sourceSHA256:BARE_SHA});
  // Real ground receiver with ordinary opaque world triangles. Deliberately
  // not macroOnly / visual-only ray exclusion. Native frozen world sees this
  // physical ground; native prism foot/body support ray guards still run.
  renderer.instance({id:BARE_ID,file:BARE_FILE,assetSHA256:BARE_SHA,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],role:'terrain',measurementTarget:false,corridorCheck:false},data);
  // Verbatim source grass and water triangles; no procedural substitute.
  // Source puddle XY positions and materials are unchanged; the water node
  // has one approved Y translation (+.059m) to sit 1mm above the blank ground.
  // It remains an ordinary physical world surface in frozen native optics.
  const detailUrl=new URL(DETAIL_FILE,root);requireThat(detailUrl.origin===location.origin,'Outside original ground detail prohibited');
  const detailResponse=await fetch(detailUrl);requireThat(detailResponse.ok,'Missing exact original water/grass');
  const detailRaw=await detailResponse.arrayBuffer();
  requireThat(detailRaw.byteLength===54100&&await hash(detailRaw)===DETAIL_SHA,'Original native water/grass pin differs');
  const detailParsed=parseGLB(detailRaw);
  requireThat(detailParsed?.json?.materials?.map(m=>m.name).join('|')==='Field_water|Dry stem|Stem','Original detail material split differs');
  const detailData=await renderer.prepare(DETAIL_FILE,detailParsed,{sourceSHA256:DETAIL_SHA});
  renderer.instance({id:DETAIL_ID,file:DETAIL_FILE,assetSHA256:DETAIL_SHA,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],role:'original ground detail',measurementTarget:false,corridorCheck:false},detailData);
  const setAsset=renderer.setAssetVisible.bind(renderer);
  const setNode=renderer.setNodeVisible.bind(renderer);
  let active=false;
  const desired=new Map([...hiddenIds].map(id=>[id,true]));
  setAsset(BARE_ID,false);setAsset(DETAIL_ID,false);
  // Respect exact current native motion/utility intended visibility. Hide
  // later visual actors in F01 only, even when original motion updates run;
  // restore the last native intended visibility when user leaves F01. Do not
  // intercept the real rig, prism instances, city IDs or other measurements.
  renderer.setAssetVisible=(id,value)=>{
    if(!hiddenIds.has(id))return setAsset(id,value);
    const v=Boolean(value);desired.set(id,v);
    return setAsset(id,active?false:v);
  };
  const syncLocalBanks=await installLocalBanks({renderer,root,parseGLB});
  function sync(context){
    observeF02SceneContext(context);
    setF01SoilMission(context?.mission);
    observeF01Mission(context); // before any F01/F02 shared-visibility early return
    f01Composition.sync(context);
    syncLocalBanks(context);
    // Through accepted F01, keep the same empty location; F02 (or another
    // mission) restores original world unchanged. No project/progress writes.
    const next=context?.mission==='F01'||(f02VisualAllowed&&context?.mission==='F02');
    if(next===active)return active;
    active=next;
    for(const id of hiddenIds)setAsset(id,active?false:desired.get(id));
    for(const name of HIDE_YARD_NODES){
      requireThat(setNode(YARD,name,!active)>0,'Expected native yard node missing: '+name);
    }
    setAsset(BARE_ID,active);setAsset(DETAIL_ID,active);
    return active;
  }
  return Object.freeze({loaded:true,get active(){return active;},sync});
}

