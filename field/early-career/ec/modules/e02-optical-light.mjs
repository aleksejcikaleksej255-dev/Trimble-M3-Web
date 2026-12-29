// Gallery uses the already verified E01 authentic sky and daylight. Separate E02-only local
// contact depth pass from actual gallery/van meshes; never affects measurement/ray occlusion.
import {configureE01Day,E01_SUN_DIR} from './e01-optical-light.mjs';
export const E02_SHADOW_FOCUS=Object.freeze([-64,-10.5,2.4]);
export function configureE02Day(T,renderer,scene,hemi,sun,origin,quality){
 configureE01Day(T,renderer,scene,hemi,sun,origin,quality);
 const target=new T.Vector3(E02_SHADOW_FOCUS[0],E02_SHADOW_FOCUS[2],-E02_SHADOW_FOCUS[1]);
 sun.target.position.copy(target);sun.position.copy(target).addScaledVector(new T.Vector3(...E01_SUN_DIR),70);
 if(quality===0)return;
 const cam=sun.shadow.camera;
 Object.assign(cam,{left:-17,right:17,top:17,bottom:-17,near:47,far:98});
 cam.updateProjectionMatrix();sun.shadow.normalBias=.014;
 // Same 1024² static allocation as E01. Gallery beam, pillars and van get physical contact shadows.
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
}
export function markE02OpticalShadow(mesh,id,path,materialName){
 const m=mesh.material;
 const kit=/^kits\/(?:kit-e02-(?:playable|decor|occluder)|e02-traffic-boundary)\.glb$/.test(path||'');
 const context=typeof id==='string'&&id.startsWith('e02-')&&!kit;
 const existingGround=id==='ground-bare'||id==='ground-detail';
 if(kit||existingGround||context)mesh.receiveShadow=true;
 // Ground, road markings, puddles/grass and context-only roadway do not cast their own contact shadow.
 // Everything else opaque in the actual gallery kit and van casts by true geometry only.
 const groundish=/LaneSurface|LaneCrossMark|StripeYellow|OffsetPuddle|VergeGrass|ground|road|verge|puddle|terrain|landscape/i.test(materialName+' '+id);
 if(kit&&!groundish&&!m.transparent)mesh.castShadow=true;
}