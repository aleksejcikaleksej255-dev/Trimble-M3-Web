/* Revision 2: original v1 perimeter/case + three low terrain detail islands.
 * No generated terrain, changed survey geometry or ray masks.
 * ENU metres; same authored source meshes, reused with conservative transforms. */
const GUARD='tools/career-rough-ground-props/temporary-edge-guard.glb';
const CASE='dot-props/f01-composition/F01-survey-transit-case.glb';
const BERM='tools/career-rough-ground-props/long-earth-berm.glb';
const RUT='tools/career-rough-ground-props/raised-muddy-ruts.glb';
const GRASS='dot-props/f01-composition/original-grass-only.glb';
export const SHA=Object.freeze({
  [GUARD]:'61044fc68687133c20abbc46790d3f7c14f91b16353b3cf1d1589b8ea19bdb50',
  [CASE]:'7a39385b8d5b7171789b0d391e00b7c1a766c1d9365e98863a0d5da9baf3aa1b',
  [BERM]:'80ebbdfea57d8b9ca75c0e83a740127099f17334bf1ac9e5c918994ec58e3c0b',
  [RUT]:'2b8489ce75171678e2de2858cda930ee927a45082232860fe2879f7fb8334572',
  [GRASS]:'9ef0dd7ba2de25705baacb3dd863f880096f926ccee5968aab40fbe849397303',
});
export const ROWS=Object.freeze([
  ['f01-quality-east-rail-s',GUARD,[33.7,25.1,0],Math.PI/2],
  ['f01-quality-east-rail-n',GUARD,[33.7,27.7,0],Math.PI/2],
  ['f01-quality-station-case',CASE,[6.2,-0.65,0],-0.42],
  ['f01-quality-earth-berm',BERM,[47,28.5,0],-0.24,[1.35,0.92,0.55]],
  ['f01-quality-mid-ruts',RUT,[23,34,0],0.89,[1.5,1.10,0.78]],
  ['f01-quality-north-verge',GRASS,[9.6,44.1,0],-0.07,[0.95,1.08,0.86]],
]);
export async function installComposition({renderer,root,parseGLB}){
  const prepared=new Map(await Promise.all(Object.entries(SHA).map(async([file,sha])=>{
    const url=new URL(file,root);
    if(url.origin!==location.origin)throw Error('F01 perimeter: non-local model');
    const res=await fetch(url);if(!res.ok)throw Error('F01 perimeter: missing '+file);
    const raw=await res.arrayBuffer();
    const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('');
    if(actual!==sha)throw Error('F01 perimeter: asset pin differs: '+file);
    return [file,await renderer.prepare(file,parseGLB(raw),{sourceSHA256:sha})];
  })));
  for(const [id,file,position,yaw,scale=[1,1,1]] of ROWS){
    renderer.instance({id,file,position:position.slice(),rotation:[0,0,yaw],scale:scale.slice(),
      role:'temporary field equipment',measurementTarget:false,corridorCheck:false,assetSHA256:SHA[file]},prepared.get(file));
    renderer.setAssetVisible(id,false);
  }
  let shown=false;
  return {sync(context){
    const show=context?.mission==='F01';
    if(show!==shown)for(const [id] of ROWS)renderer.setAssetVisible(id,show);
    shown=show;return show;
  }};
}

