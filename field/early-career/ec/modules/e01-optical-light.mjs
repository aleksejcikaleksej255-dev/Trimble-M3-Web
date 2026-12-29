// E01 frozen optic environment parity; the same authentic exterior sun vector (daylight(true))
// and same verified original panorama. No per-frame shadow recompute, no changes to rays.
const DAY_SKY='geo/terrain/kloofendal_48d_partly_cloudy.jpg';
const DAY_AZ=327*Math.PI/180,DAY_EL=34*Math.PI/180;
export const E01_SUN_DIR=Object.freeze([Math.cos(DAY_EL)*Math.sin(DAY_AZ),Math.sin(DAY_EL),-Math.cos(DAY_EL)*Math.cos(DAY_AZ)]);
export function configureE01Day(T,renderer,scene,hemi,sun,origin,quality){
 const target=new T.Vector3(origin[0]+1.5,1.0,-origin[1]);
 sun.target.position.copy(target);scene.add(sun.target);
 sun.position.copy(target).addScaledVector(new T.Vector3(...E01_SUN_DIR),70);
 sun.color.setRGB(1,.89,.73);sun.intensity=2.25;
 hemi.color.setRGB(.36,.77,.99);hemi.groundColor.setRGB(.49,.45,.37);hemi.intensity=1.62;
 if(scene.fog){scene.fog.density=.00155;scene.fog.color.setRGB(.47,.59,.70);}
 if(quality===0)return;
 // Gate workface only, small amortized shadow map. Real static depth from actual mesh.
 const cam=sun.shadow.camera;Object.assign(cam,{left:-14,right:14,top:14,bottom:-14,near:48,far:96});
 cam.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0002;sun.shadow.normalBias=.018;
 sun.castShadow=true;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
}
export async function makeE01Sky(T,root){
 const url=new URL(DAY_SKY,root);if(url.origin!==location.origin)throw Error('E01 local sky origin');
 const response=await fetch(url);if(!response.ok)throw Error('E01 sky HTTP '+response.status);
 const w=2048,h=1024,bitmap=await createImageBitmap(await response.blob(),{resizeWidth:w,resizeHeight:h,resizeQuality:'high',colorSpaceConversion:'none'});
 try{
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{alpha:false});
  // Exterior panorama longitude is .24+atan(N,E)/2pi; Three spherical lookup .5+atan(-N,E)/2pi.
  for(const shift of [0,1]){g.setTransform(-1,0,0,1,(.74+shift)*w,0);g.drawImage(bitmap,0,0,w,h);}
  g.resetTransform();const grad=g.createLinearGradient(0,0,0,h);
  for(const [t,col] of [[0,'rgba(137,166,193,0)'],[.437,'rgba(137,166,193,.02)'],[.467,'rgba(142,170,194,.45)'],[.481,'rgba(146,173,196,.98)'],[.5,'rgb(151,174,191)'],[.6,'rgb(133,151,158)'],[1,'rgb(88,97,96)']])grad.addColorStop(t,col);
  g.fillStyle=grad;g.fillRect(0,0,w,h);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.mapping=T.EquirectangularReflectionMapping;return map;
 }finally{bitmap.close()}
}
export function markE01OpticalShadow(mesh,id,path,materialName){
 const kit=typeof id==='string'&&id.startsWith('e01-');
 const existingGround=id==='ground-bare'||id==='ground-detail';
 const m=mesh.material;
 const groundish=/ground|road|verge|puddle|terrain|city|landscape/i.test(id+' '+materialName);
 // Ground receives; opaque/masked near gate only casts, never city or transparent puddle.
 if(kit||existingGround)mesh.receiveShadow=true;
 if(kit&&!groundish&&!m.transparent)mesh.castShadow=true;
}
// glTF data maps must share the UV that existing adapter already projects.
const uvKey=i=>{
 const x=i?.extensions?.KHR_texture_transform||{};
 return JSON.stringify([x.texCoord??i?.texCoord??0,x.offset??[0,0],x.scale??[1,1],x.rotation??0]);
};
export async function attachE01CityPBR(mat,m,loadLinear){
 if(!mat?.isMeshStandardMaterial||!m)return;
 const p=m.pbrMetallicRoughness||{},uv=uvKey(p.baseColorTexture),same=i=>i?.index!==undefined&&uvKey(i)===uv;
 if(same(p.metallicRoughnessTexture)){const t=await loadLinear(p.metallicRoughnessTexture.index);mat.roughnessMap=t;mat.metalnessMap=t;}
 if(same(m.normalTexture)){mat.normalMap=await loadLinear(m.normalTexture.index);const s=m.normalTexture.scale??1;mat.normalScale.set(s,s);}
 if(same(m.occlusionTexture)){mat.aoMap=await loadLinear(m.occlusionTexture.index);mat.aoMapIntensity=m.occlusionTexture.strength??1;}
 mat.needsUpdate=true;
}
