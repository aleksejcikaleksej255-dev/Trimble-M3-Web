// The site plan is ENU metres. This changes rendering rows only, never the canonical stage,
// native instrument, mesh accessors, target data, or survey-ray coordinates.
const EARTH = new Set(['terrain.bare','s05-terrain-pre-cutout','s16-terrain-pre-pit-cutout','s23-terrain-cutout']);
const urlFor = name => new URL('./site-art/'+name+'.jpg', import.meta.url);

export const BAY_ASSET = {
  key:'viz.aggregate-receiving-bays',
  file:'career_unified_17_v2/assets/site-workyard-bays.glb',
};

export function decorateWorkRows(rows,groups){
  if (!groups.includes('s02-access-road')) return rows;
  // Finished landscapes and Intro explicitly keep their own surface. A gate still standing by
  // itself is not a permanent earthworks yard.
  if (groups.some(g=>g.startsWith('landscape.final.')||g==='landscape.masterplan.final')) return rows;
  const mid=groups.includes('site.mid-earthwork-staging')||groups.includes('site.crane');
  const stage=mid?'earthworks':'gate';
  const result=rows.map(r=>EARTH.has(r._group)?{...r,id:r.id+'.surface.'+stage,surface:stage}:r);
  const owner=groups.find(g=>g==='site.early-service-yard')||
    (groups.includes('site.crane') && groups.includes('site.materials.west')?'site.crane':null);
  if(owner)result.push({ id:'viz.aggregate-receiving-bays',assetKey:BAY_ASSET.key,
    position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,
    excludeFromSurveyRays:true,_group:owner});
  return result;
}

// Original atlases use one metre-indexed 1024² sRGB colour texture; the replacement retains the
// very same UVs/mipmap footprint. This is not a decal plane: no z-fighting or roof over the pit.
export function replaceGroundAtlas(glb,jpg){
  const img=glb.json.images?.find(i=>i.name==='TER_GroundBlend_ATLAS' && i.mimeType==='image/jpeg');
  if(!img) throw new Error('Unsupported workyard terrain atlas');
  const offset=(glb.bin.byteLength+3)&~3;
  const bytes=new Uint8Array(offset+jpg.byteLength);
  bytes.set(new Uint8Array(glb.bin));bytes.set(new Uint8Array(jpg),offset);
  img.bufferView=glb.json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:jpg.byteLength})-1;
  glb.json.buffers[0].byteLength=bytes.byteLength;
  glb.bin=bytes.buffer;
  return glb;
}
const plates=new Map();
export async function applyGroundPlate(glb,name) {
  if(name!=='gate'&&name!=='earthworks')throw new Error('Unexpected workyard surface');
  if(!plates.has(name))plates.set(name,fetch(urlFor(name)).then(r=>{
    if(!r.ok)throw new Error('workyard texture HTTP '+r.status); return r.arrayBuffer();
  }).catch(e=>{plates.delete(name);throw e;}));
  return replaceGroundAtlas(glb,await plates.get(name));
}
