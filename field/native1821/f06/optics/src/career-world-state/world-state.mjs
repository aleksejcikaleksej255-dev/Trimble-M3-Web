/**
 * GeoLab · world presentation / «Башня у реки».
 * No clock, storage, network, answers, tolerances, coordinates or mission mutation.
 * All inputs come from a trusted snapshot adapter, never directly from an uploaded save.
 */
const freeze = x => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x); Object.values(x).forEach(freeze);
  }
  return x;
};
export const SCHEMA = 'geolab.world/1';

// ACTS: mission-register.json (GeoLab-Career-Astra-v1.1.zip), not the superseded early draft.
export const ACTS = freeze([
  {act:'I',floors:5,ids:'F01 F02 E01 E02 E03 F03 F04 F05 U01 U02 U03 U04'.split(' ')},
  {act:'II',floors:10,ids:'E04 E06 F06 F07 F08 F09 F10 F11 F12 U05 E09'.split(' ')},
  {act:'III',floors:15,ids:'E05 E07 E08 E10 E11 E12 E13 U06 U07 E15'.split(' ')},
  {act:'IV',floors:20,ids:'U08 U09 U10 E16 E17 E18 E19'.split(' ')},
  {act:'V',floors:25,ids:'U11 E20 E21 E22 E14 E23'.split(' ')},
  {act:'VI',floors:30,ids:'U12 U13 U14 U15'.split(' ')}
]);
const ids=ACTS.flatMap(x=>x.ids);
const knownIds=new Set(ids);
const floorId=n=>String(n).padStart(2,'0');
const levelIds=Array.from({length:30},(_,i)=>'tower.frame.'+floorId(i+1));

// Art direction ONLY: signed physical stage chooses the scenery, not point-count thresholds.
// Each string describes a distinct authored GLB group, never scales the existing geometry.
const LOOK=freeze([
 {tag:'05',podium:'excavation',glass:[0,0],wingA:'shell-low',wingB:'groundworks',road:'haul',hoist:'base',crane:'erecting',stageTitle:'Каркас виден над бытовкой'},
 {tag:'10',podium:'lower-prep',glass:[2,0],wingA:'shell',wingB:'base',road:'haul',hoist:'low',crane:'low-rise',stageTitle:'Прежний пятый этаж теперь посередине'},
 {tag:'15',podium:'joined-slab',glass:[5,2],wingA:'partial-glazing',wingB:'shell-low',road:'haul',hoist:'mid',crane:'mid-rise',stageTitle:'На нижнем фасаде появился стык вставок и открытых пролётов'},
 {tag:'20',podium:'service-yard',glass:[10,5],wingA:'fit-out',wingB:'shell',road:'split',hoist:'mid-high',crane:'high-rise',stageTitle:'Модули фасада закрыли часть прежних направлений'},
 {tag:'25',podium:'finished-apron',glass:[15,10],wingA:'finished',wingB:'partial-glazing',road:'east-paved',hoist:'high',crane:'high-rise',stageTitle:'Восточная дорожка отделена от грузового въезда'},
 {tag:'30',podium:'final-works',glass:[24,18],wingA:'finished',wingB:'fit-out',road:'final-works',hoist:'top',crane:'roof-works',stageTitle:'Каркас готов; сдача кровли и фасада ещё впереди'},
 {tag:'accepted',podium:'landscaped',glass:[30,30],wingA:'finished',wingB:'finished',road:'landscaped',hoist:'removed',crane:'removed',stageTitle:'Исполнительная передача и благоустроенная площадь'}
]);

// Sub-stage receipts represent an actual persistent site consequence (including holds), NOT an answer.
// Example: a correct report of a defect may count as accepted, but can NOT install a panel.
// Slots replace older visual variants; conflict in a single snapshot -> warning, withhold BOTH.
export const SITE_FACTS=freeze([
 {id:'network.k3.hold',mission:'F01',slot:'network-k3',group:'detail.network.k3.notice'},
 {id:'datum.mark.installed',mission:'F02',slot:'datum-mark',group:'detail.datum.protected-mark'},
 {id:'gallery.fence.relocated',mission:'E03',slot:'gallery',group:'detail.gallery.fence-relocated'},
 {id:'podium.recheck.pending',mission:'F12',slot:'podium-photo',group:'detail.podium.recheck-board'},
 {id:'podium.handover.posted',mission:'F12',slot:'podium-photo',group:'detail.podium.handover-board'},
 {id:'facade.bay.held',mission:'U09',slot:'east-bay',group:'detail.facade.one-bay-held'},
 {id:'facade.bay.installed',mission:'U09',slot:'east-bay',group:'detail.facade.one-bay-installed'},
 {id:'paving.rework.posted',mission:'E14',slot:'paving',group:'detail.paving.rework-board'},
 {id:'paving.strip.relaid',mission:'E14',slot:'paving',group:'detail.paving.relaid-strip'},
 {id:'roof.profile.reviewed',mission:'U12',slot:'roof-board',group:'detail.roof.record-board'}
]);
const factMap=new Map(SITE_FACTS.map(f=>[f.id,f]));
function getStringList(raw,name){
 if(!Array.isArray(raw)||raw.some(x=>typeof x!=='string'))throw new TypeError(name+' must be string[]');
 return [...new Set(raw)];
}
function floorIds(prefix,count){return Array.from({length:count},(_,i)=>prefix+floorId(i+1));}
function scenery(k,final){
 const skin=LOOK[final?6:k], floors=ACTS[k].floors;
 const result=[
  'base.site','base.site-fence','base.welfare','base.station-aprons','base.guard-barriers',
  ...levelIds.slice(0,floors),final?'tower.roof-cap':'tower.top-form.'+skin.tag,'podium.'+skin.podium,
  ...floorIds('tower.glass.east.',skin.glass[0]),...floorIds('tower.glass.west.',skin.glass[1]),
  'wing.a.'+skin.wingA,'wing.b.'+skin.wingB,'road.'+skin.road,
 ];
 if(!final){result.push('plant.crane.'+skin.crane,'plant.hoist.'+skin.hoist,'site.material-stacks','site.service-lane');}
 if(k<3)result.push('site.excavator-work');
 if(k>=2&&!final)result.push('tower.facade-pallets');
 if(k>=3&&!final)result.push('tower.facade-access.'+skin.tag);
 if(k===5)result.push(final?'roof.complete':'roof.work-zone');
 if(final)result.push('site.finished-square');
 return result;
}
const managed=new Set([...ACTS.flatMap((_,i)=>scenery(i,false)),...scenery(5,true),...SITE_FACTS.map(f=>f.group)]);
export const MANAGED_GROUPS=freeze([...managed].sort());

/**
 * fields projected FROM authoritative core:
 * projectId, floorsBuilt:5|10|15|20|25|30 after intershift,
 * acceptedMissionIds (only verified acceptance), optional siteFacts: current physical effects,
 * optional handoverComplete:true only AFTER final intershift. No floor change is inferred from count.
 */
export function projectWorld(s){
 if(!s||typeof s!=='object'||typeof s.projectId!=='string'||!s.projectId.trim())throw new TypeError('projectId required');
 const claimed=ACTS.findIndex(a=>a.floors===s.floorsBuilt);
 if(claimed<0)throw new RangeError('floorsBuilt must be one of 5,10,15,20,25,30');
 const accepted=new Set(getStringList(s.acceptedMissionIds,'acceptedMissionIds'));
 const facts=getStringList(s.siteFacts===undefined?[]:s.siteFacts,'siteFacts');
 if(s.handoverComplete!==undefined&&typeof s.handoverComplete!=='boolean')throw new TypeError('handoverComplete must be boolean');
 const warnings=[];
 if([...accepted].some(x=>!knownIds.has(x)&&x!=='E24'))warnings.push('UNKNOWN_MISSION');
 const verified=ids.filter(id=>accepted.has(id));
 let supported=0;
 while(supported<claimed&&ACTS[supported].ids.every(id=>accepted.has(id)))supported++;
 if(supported<claimed)warnings.push('INCOMPLETE_PRIOR_ACT');
 // Freeze visual gate on inconsistent inputs; never mutate core/backfill inferred progress.
 const act=ACTS[supported], allAccepted=verified.length===50;
 const final=s.handoverComplete===true&&supported===5&&allAccepted;
 if(s.handoverComplete&&!final)warnings.push('HANDOVER_NOT_SUPPORTED');
 const eligibleIds=new Set(ACTS.slice(0,supported+1).flatMap(a=>a.ids));
 if(verified.some(id=>!eligibleIds.has(id)))warnings.push('FUTURE_ACCEPTANCE');
 const groups=scenery(supported,final);
 const eligible=new Map();
 for(const x of facts){
  const f=factMap.get(x);
  if(!f){warnings.push('UNKNOWN_SITE_FACT');continue;}
  if(!accepted.has(f.mission)||!eligibleIds.has(f.mission)){warnings.push('UNSUPPORTED_SITE_FACT');continue;}
  if(!eligible.has(f.slot))eligible.set(f.slot,[]);
  eligible.get(f.slot).push(f);
 }
 for(const values of eligible.values()){
  if(values.length===1){const f=values[0];if(!final||!['east-bay','paving','roof-board','podium-photo'].includes(f.slot))groups.push(f.group);}
  else warnings.push('CONFLICTING_SITE_FACT');
 }
 const skin=LOOK[final?6:supported];
 return freeze({
  schema:SCHEMA,projectId:s.projectId,stageIndex:supported,act:act.act,floorsBuilt:act.floors,
  complete:final,visualKey:skin.tag,title:skin.stageTitle,
  learning:{accepted:verified.length,total:50,percent:verified.length*2,bonus:accepted.has('E24')},
  visibleGroups:[...new Set(groups)].sort(),warnings:[...new Set(warnings)].sort()
 });
}

/** Transition events are NOT stored or replayed by this module.
 * Only explicit core intershift notification may animate a single forward gate.
 * Restore, new project, rollback, skipped stages -> instant reconciliation.
 */
export function diffWorld(previous,next,{cause='sync'}={}){
 if(!next||next.schema!==SCHEMA)throw new TypeError('next world required');
 if(previous!=null&&previous.schema!==SCHEMA)throw new TypeError('incompatible previous world');
 if(!['sync','restore','intershift'].includes(cause))throw new RangeError('unknown cause');
 const sameProject=previous!=null&&previous.projectId===next.projectId;
 const before=new Set(previous?.visibleGroups||[]),after=new Set(next.visibleGroups);
 const added=[...after].filter(id=>!before.has(id)),removed=[...before].filter(id=>!after.has(id));
 const oneGate=sameProject&&!previous.complete&&!next.complete&&next.stageIndex===previous.stageIndex+1;
 const finalGate=sameProject&&!previous.complete&&next.complete&&previous.stageIndex===5&&next.stageIndex===5;
 return freeze({added,removed,
   transition:cause==='intershift'&&sameProject&&!previous.warnings.length&&!next.warnings.length&&
    next.learning.accepted>=previous.learning.accepted&&(oneGate||finalGate)?'between-shifts':'snap',
   from:previous?.visualKey??null,to:next.visualKey
 });
}

/** Index existing renderer nodes (e.g. Three.js GLTFLoader Object3D tree).
 * Mark a Blender object with string custom property geoWorldGroup and export custom properties.
 * Multiple parts may share one tag. Different managed tags must be siblings, not nested.
 * No GLB parsing or renderer dependency and no access to the named station geometry.
 */
export function bindWorldNodes(scene){
 if(!scene||typeof scene!=='object')throw new TypeError('scene root required');
 const stack=[[scene,'']],seen=new WeakSet(),groups=new Map(),unknown=new Set();
 while(stack.length){
  const [node,parentTag]=stack.pop();
  if(!node||typeof node!=='object'||seen.has(node))throw new TypeError('scene must be an acyclic node tree');
  seen.add(node);
  const tag=node.userData?.geoWorldGroup;
  let inherited=parentTag;
  if(tag!==undefined){
   if(typeof tag!=='string')throw new TypeError('geoWorldGroup must be a string');
   if(!managed.has(tag))unknown.add(tag);
   else{
    if(parentTag&&parentTag!==tag)throw new TypeError('nested independent groups: '+parentTag+' / '+tag);
    if(typeof node.visible!=='boolean')throw new TypeError('render node lacks visible: '+tag);
    if(!groups.has(tag))groups.set(tag,[]);
    groups.get(tag).push(node);inherited=tag;
   }
  }
  if(node.children!==undefined&&!Array.isArray(node.children))throw new TypeError('invalid children');
  for(const child of node.children||[])stack.push([child,inherited]);
 }
 return {groups,unknown:[...unknown].sort()};
}

/** Synchronise scene-local groups (Map or plain object of {visible:boolean} or arrays of nodes).
 * Never writes a material or coordinate, only visibility of our public IDs.
 * Not-yet-streamed optional groups are reported. Call again on asset load.
 */
export function applyWorld(registry,state){
 if(!registry||typeof registry!=='object'||state?.schema!==SCHEMA)throw new TypeError('registry and projected world required');
 const visible=new Set(state.visibleGroups),changed=[],missing=[],writes=[];
 for(const id of MANAGED_GROUPS){
  const group=registry instanceof Map?registry.get(id):Object.hasOwn(registry,id)?registry[id]:null;
  const nodes=group==null?[]:Array.isArray(group)?group:[group];
  if(!nodes.length){if(visible.has(id))missing.push(id);continue;}
  let dirty=false;
  for(const node of nodes){
   if(!node||typeof node!=='object'||typeof node.visible!=='boolean')throw new TypeError('non-renderable group: '+id);
   if(node.visible!==visible.has(id)){writes.push([node,visible.has(id)]);dirty=true;}
  }
  if(dirty)changed.push(id);
 }
 for(const [group,value] of writes)group.visible=value;
 return {changed,missing};
}
