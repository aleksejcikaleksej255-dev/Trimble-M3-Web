// Full author-set city (E01/E02 activation, E03 only after verified matching ground).
// No alternate layout, no procedural city, no truncated compass sectors.
const FULL_RING_MISSIONS=Object.freeze(["E01","E02","E03"]);
export const FULL_CITY_COUNT=484;
export const usesFullCityRing=mission=>FULL_RING_MISSIONS.includes(mission);
export function cityRingFile(mission){
  if(!usesFullCityRing(mission))return 'early-career/city-manifest.json';
  // Retain already-published E01 resource byte and URL; later branches share exact asset.
  return mission==='E01'?'early-career/e01-city.json':'early-career/full-city-ring.json';
}
export function cityRingRows(city,mission,legacyLimit=72){
  if(!usesFullCityRing(mission))return city.nodes.slice(0,legacyLimit);
  if(city.nodes.length!==FULL_CITY_COUNT||city.count!==FULL_CITY_COUNT||new Set(city.nodes.map(x=>x.id)).size!==FULL_CITY_COUNT||city.nodes.some(x=>x.file==='v8-city/district-pavements.glb'))
    throw Error(`${mission} authored city ring incomplete`);
  return city.nodes;
}
