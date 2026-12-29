/** Macro-only fragment variant. The base scalar/IBL shader is unchanged when not in macro view. */
function once(s,from,to){const i=s.indexOf(from);if(i<0||s.indexOf(from,i+from.length)>=0)throw Error('macro fog: shader contract changed');return s.slice(0,i)+to+s.slice(i+from.length)}
export function macroFogFragment(source,usingIbl){
 const old='float fog=smoothstep(uFogNear,uFogFar,distance(uEye,vPos));col=mix(col,uFogColor,fog*uFogStrength);';
 if(usingIbl){
  // Sample exactly the same cube and linear radiance as the rendered background world ray.
  // At horizon this is the sky horizon; above/below horizon it follows the actual view ray.
  return once(source,old,`float fog=smoothstep(uFogNear,uFogFar,distance(uEye,vPos));
    vec3 ray=normalize(vPos-uEye);vec3 fogSky=textureLod(uIblSpec,toIbl(ray),0.).rgb*uIblGain;
    col=mix(col,fogSky,clamp(fog*uFogStrength,0.,1.));`);
 }
 // Scalar sky shader outputs sRGB of linear gradient without material tone compression.
 // Invert scalar material c/(1+.28*c) so fully fogged RGB exactly matches visible sky,
 // blend in linear pre-tone radiance, not in sRGB.
 let s=once(source,'vec3 encodeSRGB(vec3 c)','uniform vec3 uMacroSkyHorizon;uniform float uMacroViewHeight;\nvec3 encodeSRGB(vec3 c)');
 return once(s,old,`float fog=smoothstep(uFogNear,uFogFar,distance(uEye,vPos));
    float sy=clamp(gl_FragCoord.y/uMacroViewHeight,0.,1.);
    vec3 skyLinear=clamp(mix(uMacroSkyHorizon,uSkyTop,smoothstep(.15,.95,sy)),0.,1.);
    vec3 fogSky=skyLinear/max(vec3(1.)-.28*skyLinear,vec3(.001));
    col=mix(col,fogSky,clamp(fog*uFogStrength,0.,1.));`);
}
const MACRO_CAMERAS=['hero','roof','masterplan'];
// Exact approved scene profile. No instrument/optical use and no arbitrary far planes.
export function validateMacroProfile(profile,camera){
 if(!profile)return null;
 if(camera?.visualOnly!==true||camera?.instrumentOcular||camera?.surveyCamera||!MACRO_CAMERAS.includes(camera.id))
    throw Error('macro horizon prohibited outside visual macro camera');
 if(profile.id!=='woodland-air-perspective-day'||profile.units!=='m'||profile.neverApplyToInstrumentOcular!==true||
    profile.disposeForestWhenNotInMacroView!==true||!Array.isArray(profile.enabledForMacroCameras)||
    profile.enabledForMacroCameras.length!==MACRO_CAMERAS.length||MACRO_CAMERAS.some(n=>!profile.enabledForMacroCameras.includes(n))||
    profile.farClipM!==3600||profile.fogStartM!==750||profile.fogEndM!==2800||profile.fogStrength!==1)
    throw Error('unexpected frozen macro horizon profile');
 return profile;
}
