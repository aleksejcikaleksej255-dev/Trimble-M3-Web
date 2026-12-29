/** The organic native water, grass and physical station assets stay untouched.
 * Only supplementary near-ground geometry; no target flags / no ray exclusions.
 * The low banks and grass are outside all five native survey corridors.
 */
const FILE='dot-props/f01-quality/water-vegetation.glb',ID='dot-f01-local-water-banks';
const PIN='e8561e7e5f219045074f39c384da46c2dd6ebc318e633fc63708f1059d1e13e7',SIZE=132876;
export async function installLocalBanks({renderer,root,parseGLB}){
  const u=new URL(FILE,root);
  if(u.origin!==location.origin)throw Error('Local bank asset must stay on the same origin');
  const r=await fetch(u); if(!r.ok)throw Error('Missing local banks');
  const raw=await r.arrayBuffer();
  const pin=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(raw.byteLength!==SIZE||pin!==PIN)throw Error('Unexpected local bank asset');
  const data=await renderer.prepare(FILE,parseGLB(raw),{sourceSHA256:PIN});
  renderer.instance({id:ID,file:FILE,assetSHA256:PIN,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],role:'near-ground vegetation and damp margin',measurementTarget:false,corridorCheck:false},data);
  renderer.setAssetVisible(ID,false);
  let on=false;
  return (ctx)=>{ const next=ctx?.mission==='F01'; if(next!==on){renderer.setAssetVisible(ID,next);on=next;} };
}

