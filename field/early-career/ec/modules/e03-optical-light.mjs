// Focus optic daylight and contact shadows from actual shared world; no default aim changes.
import {configureE01Day,E01_SUN_DIR} from './e01-optical-light.mjs';
export const E03_SHADOW_FOCUS=Object.freeze([-50,6,1.2]);
export function configureE03Day(T,renderer,scene,hemi,sun,origin,quality){
 configureE01Day(T,renderer,scene,hemi,sun,origin,quality);
 const target=new T.Vector3(E03_SHADOW_FOCUS[0],E03_SHADOW_FOCUS[2],-E03_SHADOW_FOCUS[1]);
 sun.target.position.copy(target);sun.position.copy(target).addScaledVector(new T.Vector3(...E01_SUN_DIR),70);
 if(quality===0)return;
 const cam=sun.shadow.camera;Object.assign(cam,{left:-18,right:18,top:18,bottom:-18,near:47,far:98});
 cam.updateProjectionMatrix();sun.shadow.normalBias=.012;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
}
export const E03_DYNAMIC_SHADOW_IDS=Object.freeze(['e03-prism','e03-stake-w1','e03-stake-w2']);
export function markE03OpticalShadow(mesh,id,path,materialName){
 const m=mesh.material;
 const kit=/^kits\/(?:kit-e03-(?:playable|decor|prism|stake)(?:-optical)?|e03-haul-lane-delineators)\.glb$/.test(path||'');
 const context=typeof id==='string'&&id.startsWith('e03-')&&!kit;
 const existingGround=id==='ground-bare'||id==='ground-detail';
 if(kit||context||existingGround)mesh.receiveShadow=true;
 // Masked real fence holes are honoured by the unchanged alphaTest+map depth materials.
 // No transparent terrain/puddles cast; actual pole, monument, stakes and partner cast from geometry.
 const groundish=/WheelTrack|OrganicPuddle|VergeGrass|ground|road|verge|puddle|terrain|landscape/i.test(materialName+' '+id);
 if(kit&&!groundish&&!m.transparent)mesh.castShadow=true;
}