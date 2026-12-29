// F05 independently authored actual reflector-only scope. No generic prism constants used for F05 results.
export const F05_OPTICAL_PINS=Object.freeze({
 'kits/kit-f05-playable-optical.glb':'a4ae8fef601eeb929069e4316c6acf7ec8044e0b3f07d398255299c97fc801cc',
 'kits/kit-f05-prism-optical.glb':'5cd28b66485a4d3f3429aa9c6b7fcd8b7ad51c7a65859cc475368e38234a6fba',
 'kits/kit-f05-offset-stake-optical.glb':'31db6a230e3368513770ab0c062bab6d7b6be021837b832fc3a24621e207d337'
});
export const isF05OpticalPath=p=>Object.hasOwn(F05_OPTICAL_PINS,p);
export async function verifyF05OpticalAsset(path,raw){if(!isF05OpticalPath(path))return;const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');if(hash!==F05_OPTICAL_PINS[path])throw Error('F05 physical reflector asset pin differs: '+path);}
const allowed={ 'kits/kit-f05-playable-optical.glb':'PrismGlass','kits/kit-f05-prism-optical.glb':'PGls','kits/kit-f05-offset-stake-optical.glb':'OffPrismGlass' };
export const f05ReflectorMaterial=(path,node,mat)=>isF05OpticalPath(path)&&node?.extras?.f05Reflector===true&&mat?.name===allowed[path]?mat.name:null;
export function f05EffectiveNode(path,pr,nodeNameOverride,id){return isF05OpticalPath(path)?(nodeNameOverride&&pr.f05ReflectorMaterial?nodeNameOverride:pr.nodeName||id):null;}
export const F05_CROSS_TRACK_TOL=.018;
export function computeF05OpticalCalibration(T,hit,origin,dir){
 const mesh=hit?.object,material=mesh?.userData?.f05ReflectorMaterial;
 if(!material||!hit.point||!origin||!dir||!mesh.geometry?.boundingBox)return null;
 const center=mesh.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld),ray=hit.point.clone().sub(origin),delta=center.clone().sub(origin),sd=delta.length(),raw=ray.length(),along=delta.dot(dir),cross=delta.clone().addScaledVector(dir,-along).length(),correction=sd-raw;
 if(![sd,raw,along,cross,correction].every(Number.isFinite)||along<=0||cross>F05_CROSS_TRACK_TOL||correction<.025||correction>.075)return null;
 const toENU=p=>[p.x,-p.z,p.y].map(x=>Number(x.toFixed(7)));
 return {kind:'physical-glass-centroid',material,nodeName:mesh.userData.nodeName,assetId:mesh.userData.assetId,rawHitENU:toENU(hit.point),centerENU:toENU(center),rawDistance:Number(raw.toFixed(7)),correctionM:Number(correction.toFixed(7)),crossTrackM:Number(cross.toFixed(7))};
}