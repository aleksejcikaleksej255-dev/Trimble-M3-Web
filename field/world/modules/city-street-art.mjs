// Presentation-only. The canonical city rows, SURVEY rays, optics, task targets and route controls are unchanged.
export const ORIGINAL_CITY_GROUND='career_unified_17_v2/assets/outer-city-ground-skirt.glb';
export const CITY_GROUND_URL='career_unified_17_v2/assets/city-quarter-ground.glb';
export const FACADE_KEYS=['P09','B04','O05','M01'];
const SOIL=new Set(['terrain.bare','s05-terrain-pre-cutout','s16-terrain-pre-pit-cutout','s23-terrain-cutout']);
const FACADE=/^tools\/career-city-architecture-reference\/models\/(P09|B04|O05|M01)_far\.glb$/;
const textures=new Map();
export function citySurfaceRows(rows,groups){
  if(groups.some(g=>g.startsWith('landscape.final.')||g==='landscape.masterplan.final'))return rows;
  return rows.map(r=>SOIL.has(r._group)?{...r,id:r.id+'.city-earth',cityFineEarth:true}:r);
}
export function attachGroundMicroDetail(glb,overrides){
  // Exact opt-in material, with the original UVs, colors and texture intact. Only the world-only
  // surface hook recognizes it. Preserve the accepted warm look by carrying its override too.
  for(const mat of glb.json.materials||[])if(mat.name==='TER_GroundBlend'){
    const original=mat.name;mat.name='TER_CityPass_Graded';
    if(overrides?.[original]){overrides={...overrides,[mat.name]:overrides[original]};}
  }
  return overrides;
}
export function replaceFacadeAtlas(glb,png){
  const [mat]=glb.json.materials||[];
  if(mat?.name!=='Horizon elevation atlas'||mat.alphaMode&&mat.alphaMode!=='MASK'&&mat.alphaMode!=='OPAQUE')throw Error('Unsupported city facade atlas');
  const img=glb.json.images[glb.json.textures[mat.pbrMetallicRoughness.baseColorTexture.index].source];
  const offset=(glb.bin.byteLength+3)&~3;
  const bytes=new Uint8Array(offset+png.byteLength);
  bytes.set(new Uint8Array(glb.bin));bytes.set(new Uint8Array(png),offset);
  img.bufferView=glb.json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:png.byteLength})-1;
  img.mimeType='image/png';glb.json.buffers[0].byteLength=bytes.byteLength;glb.bin=bytes.buffer;
  return glb;
}
export async function polishFacade(key,glb){
  const name=FACADE.exec(key)?.[1];if(!name)return glb;
  if(!textures.has(name))textures.set(name,fetch(new URL('./city-art/'+name+'-facade.png',import.meta.url)).then(r=>{
    if(!r.ok)throw Error('Facade art HTTP '+r.status); return r.arrayBuffer();
  }).catch(e=>{textures.delete(name);throw e;}));
  return replaceFacadeAtlas(glb,await textures.get(name));
}
