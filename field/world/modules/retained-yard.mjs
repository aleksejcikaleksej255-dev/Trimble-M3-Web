// The 58 early fixtures aren't all permanent. Keep the 13 plantings and 4 concrete guards;
// leave the other 41 to the authors of the task that uses them. All optical targets stay native.
const green=/^vis-early-(?:mob-(?:birch|hedge)|yard-birch)-/;
const curb=/^vis-early-yard-curb-[1-4]$/;
const finalPhase=groups=>groups.some(g=>g.startsWith('landscape.final.')||g==='landscape.masterplan.final');
const signature=r=>JSON.stringify([r.assetKey,r.position,r.rotation,r.scale]);
export function retainWorkingSet(input){
  const source=[...(input.groups['site.early-mobilization']||[]), ...(input.groups['site.early-service-yard']||[])];
  const planting=source.filter(r=>green.test(r.id)),guards=source.filter(r=>curb.test(r.id));
  if(!planting.length&&!guards.length)return input;
  const groups={...input.groups},stages=input.stages.map(s=>({...s}));
  const define=(key,rows)=>{groups[key]=rows;return key;};
  const finalPlanting=planting.map(r=>{
    // The future road occupies the original N=-26 pits (confirmed against its actual mesh).
    // Transplant two eastern trees once into the established southern boundary planting strip.
    return /^vis-early-yard-birch-e[12]$/.test(r.id)?{...r,id:r.id+'.replanted',position:[r.position[0],-36.5,r.position[2]]}:r;
  });
  function retain(list){
    const keys=list.filter(g=>!g.startsWith('site.retained.'));
    const present=keys.flatMap(g=>groups[g]||[]), sigs=new Set(present.map(signature));
    const plants=finalPhase(keys)?finalPlanting:planting;
    const absent=plants.filter(r=>!sigs.has(signature(r)));
    if(absent.length){
      const ids=absent.length===plants.length?'':'.'+absent.map(r=>plants.indexOf(r)).join('-');
      keys.push(define('site.retained.verge'+(finalPhase(keys)?'-landscaped':'')+ids,absent));
    }
    // Canonical work-61..64 have identical transform AND GLB and replace the guards at #18 AFTER.
    // Once the loading yard is dismantled at landscaping the temporary guards are not needed.
    const missing=guards.filter(r=>!sigs.has(signature(r)));
    if(missing.length&&keys.includes('s02-access-road')&&!finalPhase(keys)){
      keys.push(define('site.retained.guards.'+missing.map(r=>r.id.slice(-1)).join(''),missing));
    }
    return keys;
  }
  for(const s of stages)if(s.ordinal>=14){
    s.beforeGroups=retain(s.beforeGroups);s.activeGroups=retain(s.activeGroups);
    const add=s.activeGroups.filter(g=>!s.beforeGroups.includes(g)), remove=s.beforeGroups.filter(g=>!s.activeGroups.includes(g));
    s.changes={...s.changes,add,remove,removeReasons:Object.fromEntries(remove.map(g=>[g,
      g.startsWith('site.retained.guards')?'Same four precast sections now carried by the accepted material yard.':
      g==='site.retained.verge'?'Two eastern birches transplanted clear of the new road; the remaining verge stays in place.':
      s.changes?.removeReasons?.[g]||'Superseded by next construction stage.']))};
    const prev=stages[s.ordinal-1];
    const held=s.activeGroups.filter(g=>g.startsWith('site.retained.')&&prev?.activeGroups.includes(g));
    s.preservedCount=s.activeGroups.filter(g=>g!=='city.exterior'&&prev?.activeGroups.includes(g)).length;
    s.preservedKeyObjects=[...(s.preservedKeyObjects||[]).filter(g=>!g.startsWith('site.retained.')),...held];
  }
  // Source manifest and the disassembly/blank intro remain immutable.
  return {...input,groups,stages};
}
