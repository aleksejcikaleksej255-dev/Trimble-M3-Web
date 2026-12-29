// Render plan for original stage art, independent surveyed workface, and full city.
// This module provides geometry bindings; it deliberately does not grant career progress.
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
function fail(msg){throw Error(msg)}
function asset(source,base,pin){
 if(!source||source.authority!=='VISUAL_ONLY'||!hex(source.sha256)||!/^content\/[0-9a-f]{64}\.glb$/.test(source.file)||!source.file.includes(source.sha256))fail('Unpinned author asset '+pin);
 return new URL(source.file,base).href;
}
function pose(x){
 const position=x.position??[0,0,0],rotation=x.rotation??[0,0,0],scale=x.scale??[1,1,1];
 if(!vec(position)||!vec(rotation)||!vec(scale)||scale.some(v=>v<=0))fail('Invalid object transform '+x.id);
 return {position:[...position],rotation:[...rotation],scale:[...scale]};
}
export function resolveStagePlan(catalog,ordinal,{phase='pre',mode='career',receipt=null,validateReceipt=null,assetRoot,replaceGroups=[],overlays=[]}={}){
 const row=catalog.stages.find(x=>x.ordinal===ordinal);
 if(!row||!['pre','post'].includes(phase)||!['career','developer'].includes(mode))fail('Unknown preparation stage');
 if(phase==='post'&&mode==='career'&&(typeof validateReceipt!=='function'||validateReceipt(receipt)!==true))fail('Post-accept art cannot be shown until a verified receipt');
 const base=new URL(assetRoot);const wanted=phase==='pre'?row.preGroups:row.postGroups;
 const excluded=new Set(replaceGroups);
 if([...excluded].some(g=>!wanted.includes(g)||g==='city.exterior'))fail('Replacement must target a stage workface group; city is preserved');
 const objects=[];const ids=new Set();
 const emit=x=>{if(typeof x.id!=='string'||!x.id||ids.has(x.id))fail('Duplicate/invalid object '+x.id);ids.add(x.id);objects.push(Object.freeze(x))};
 if(!catalog.city485||catalog.city485.nodes.length!==485)fail('Full approved city ring missing');
 for(const n of catalog.city485.nodes){
  emit({...n,...pose(n),shaderAssetKey:n.file,file:asset(catalog.city485.assets[n.file],base,n.file),
    sha256:catalog.city485.assets[n.file].sha256,authority:'VISUAL_ONLY',
    measurementTarget:false,excludeFromSurveyRays:true,surveyRole:'background'});
 }
 // Shared outer context from exact final visual overlay, not fictitious flat blue void.
 const contextPaths=['early-career/late-outer-landscape.glb'];
 if(!wanted.includes('s02-access-road')||excluded.has('s02-access-road'))contextPaths.push('early-career/late-access-approach.glb');
 for(const path of contextPaths){
  const pin=catalog.city485.assets[path];if(!pin)fail('Approved ground context missing');
  emit({id:'context:'+path,group:'native-exterior-context',...pose({}),shaderAssetKey:path,file:asset(pin,base,path),sha256:pin.sha256,authority:'VISUAL_ONLY',measurementTarget:false,excludeFromSurveyRays:true,surveyRole:'background'});
 }
 for(const group of wanted){
  if(group==='city.exterior'||excluded.has(group))continue;
  const placements=catalog.groups[group];if(!Array.isArray(placements))fail('Unknown stage group '+group);
  for(const n of placements){
   if(n.visualOnly!==true||n.measurementTarget!==false)fail('Author art claims survey authority '+n.id);
   const pin=catalog.assets[n.assetKey];
   // Decorative objects are never survey targets; don't automatically turn opaque workface into see-through.
   emit({...n,...pose(n),group,shaderAssetKey:n.assetKey,file:asset(pin,base,n.assetKey),sha256:pin.sha256,authority:'VISUAL_ONLY',measurementTarget:false,
      surveyRole:n.excludeFromSurveyRays===true?'background':'occluder'});
  }
 }
 for(const n of overlays){
  if(!n||!hex(n.sha256)||typeof n.file!=='string'||!n.file||!['target','occluder','decor'].includes(n.surveyRole))fail('Unpinned or ambiguous task overlay');
  if(n.surveyRole==='target'){
   if(n.authority!=='SURVEY_BOUND'||n.sourceCardSHA256!==row.sourceCardSHA256||!Array.isArray(n.bindings)||!n.bindings.length||
     n.bindings.some(t=>!t||typeof t.node!=='string'||!t.node||!vec(t.world)||!vec(t.survey)|| !Array.isArray(t.materials)||!t.materials.length))fail('Survey overlay needs exact canonical card, physical node and coordinates');
  }
  emit({...n,...pose(n),group:'task-authoritative',file:new URL(n.file,base).href,measurementTarget:n.surveyRole==='target',
   excludeFromSurveyRays:n.surveyRole==='decor',authority:n.surveyRole==='target'?'SURVEY_BOUND':'VISUAL_ONLY'});
 }
 return Object.freeze({ordinal,mission:row.mission,phase,authority:'PREPARATION_MODEL',afterAcceptedPreview:phase==='post'&&mode==='developer',cityCount:485,objects:Object.freeze(objects)});
}
