// F01 frozen Three scene appearance bridge. No geometry, ray list, targets or focus changes.
const SKY_FILE='world/transport/kloofendal_48d_partly_cloudy-007125ab85f0.webp';
export const isNativeCity=d=>!d.targetId&&typeof d.file==='string'&&d.file.startsWith('v8-city/');
let skyPromise;
async function loadDaySky(T){
  if(!skyPromise)skyPromise=(async()=>{
    // Original exterior's own sky panorama. Match its u=.24+atan(worldY,worldX)/2pi.
    // Three native coordinates are (worldX, worldZ,-worldY) and use u=.5+atan(z,x)/2pi.
    // Remap the equirectangular longitude, without adding any visible or physical mesh.
    const url=new URL(SKY_FILE,location.href);if(url.origin!==location.origin)throw Error('sky origin');
    const r=await fetch(url,{credentials:'same-origin'});if(!r.ok)throw Error('native sky missing');
    const w=2048,h=1024,bitmap=await createImageBitmap(await r.blob(),{resizeWidth:w,resizeHeight:h,resizeQuality:'high',colorSpaceConversion:'none'});
    try{
      const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{alpha:false});
      for(const shift of [0,1]) {
        g.setTransform(-1,0,0,1,(.74+shift)*w,0);
        g.drawImage(bitmap,0,0,w,h);
      }
      g.resetTransform();
      // The exterior mixes the photographic sky to a diffuse horizon below 11 degrees.
      // Keep that soft, dusty daylight horizon instead of green/brown panorama scenery.
      const grad=g.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,'rgba(137,166,193,0)');
      grad.addColorStop(.437,'rgba(137,166,193,0.02)');
      grad.addColorStop(.467,'rgba(142,170,194,0.45)');
      grad.addColorStop(.481,'rgba(146,173,196,0.98)');
      grad.addColorStop(.5,'rgb(151,174,191)');
      grad.addColorStop(.6,'rgb(133,151,158)');
      grad.addColorStop(1,'rgb(88,97,96)');
      g.fillStyle=grad;g.fillRect(0,0,w,h);
      const map=new T.CanvasTexture(c);map.colorSpace=T.SRGB;
      // Three's EquirectangularReflectionMapping. This is a background, not an added raycast object.
      map.mapping=303; map.generateMipmaps=true;
      return map;
    }finally{bitmap.close()}
  })().catch(e=>{skyPromise=null;throw e;});
  return skyPromise;
}
export async function applyFrozenDaylight(T,scene){
  try{scene.background=await loadDaySky(T);return true;}
  catch(e){console.warn('F01 optical photographic sky unavailable:',e.message);return false;}
}
const infoSignature=i=>{
  const x=i?.extensions?.KHR_texture_transform||{};
  return JSON.stringify([x.texCoord??i?.texCoord??0,x.offset??[0,0],x.scale??[1,1],x.rotation??0]);
};
export async function applyFrozenCityMaterial(out,m,d,loadLinear){
  if(!isNativeCity(d)||!m||!out?.isMeshStandardMaterial)return;
  // Reuse authored glTF PBR textures, when they share the UV already validated by adapter.
  // Never apply to targets, alpha masks, survey points or ground. Decode colorSpace as raw linear data.
  const p=m.pbrMetallicRoughness||{},uv=infoSignature(p.baseColorTexture);
  const same=i=>i?.index!==undefined&&infoSignature(i)===uv;
  if(same(p.metallicRoughnessTexture)){
    const map=await loadLinear(p.metallicRoughnessTexture.index);
    out.roughnessMap=map;out.metalnessMap=map;
  }
  if(same(m.normalTexture)){
    const map=await loadLinear(m.normalTexture.index);
    out.normalMap=map;const v=m.normalTexture.scale??1;out.normalScale.set(v,v);
  }
  if(same(m.occlusionTexture)){
    out.aoMap=await loadLinear(m.occlusionTexture.index);
    out.aoMapIntensity=m.occlusionTexture.strength??1;
  }
  // Existing Three fallback lacked the native distant city's dusty atmosphere. Use
  // a gentle distance-only lift for background assets, never for the reflector.
  // Preserve native direct+indirect light and depth. No extra map/fetch/draw.
  // The city tree atlas is green; flat leaf cards can otherwise catch a
  // near-white, billboard-wide highlight in the optical renderer. Preserve the
  // atlas, opacity/alpha cutoff, normals and all physical geometry/rays.
  const foliage=/_leaf_spray$/i.test(m.name||'')||m.name==='CITY_SHRUB_FOLIAGE';
  const old=out.onBeforeCompile;
  out.onBeforeCompile=function(shader,renderer){
    old.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      ${foliage?`
        // Keep foliage matte; diffuse detail is untouched and bright glare is attenuated.
        outgoingLight=max(vec3(0.),outgoingLight-.90*(reflectedLight.directSpecular+reflectedLight.indirectSpecular));
      `:''}
      float opticalCityDistance=length(vViewPosition);
      float opticalCityHaze=0.16*smoothstep(56.0,230.0,opticalCityDistance);
      float opticalCityGrey=dot(outgoingLight,vec3(0.2126,0.7152,0.0722));
      outgoingLight=mix(outgoingLight,vec3(opticalCityGrey),0.14);
      outgoingLight=mix(outgoingLight,vec3(.245,.315,.385),opticalCityHaze);
      #include <opaque_fragment>
    `);
  };
  out.customProgramCacheKey=()=> foliage?'f01-optical-foliage-matte-v1':'f01-optical-city-authored-pbr-v1';
  out.needsUpdate=true;
}
