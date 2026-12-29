// E02 gallery and actual traffic occluder — surface finish only, identical ENU shader on both renderers.
// Real named beam/road/van geometry, object IDs, alpha, index, normals, ray targets and optics remain unchanged.
const KIT=/^kits\/kit-e02-(?:playable|decor|occluder)\.glb$/;
const FINISH=Object.freeze({
 GallerySteel:1,GallerySteelD:1,BeamUnderside:2,BeamUpperFlange:2,
 FootingConc:3,SignFrame:4,ConeOrange:5,ConeWhite:5,BaseDark:6,
 VanBody:7,VanCab:7,VanGlass:8,VanTire:6,VanWarn:5
});
export const e02FinishKind=(path,name)=>KIT.test(path||'')?(FINISH[name]||0):0;
// Leave authored lower/upper beam tonal difference intact: same actual rolled-steel finish on both,
// no artificial correct-target marking. Weather variation is filtered, no fake normal/displacement.
export const E02_FINISH_BODY=`
  vec3 e02Q=e02P*vec3(3.2,3.8,4.0);
  float e02Coarse=.5+.5*sin(e02Q.z+sin(e02Q.x*.79+e02Q.y*.64)*1.6);
  float e02Grid=max(max(fwidth(e02Q.x*8.),fwidth(e02Q.y*8.)),fwidth(e02Q.z*8.));
  float e02Fine=mix(.5,fract(sin(dot(floor(e02Q*8.),vec3(12.9898,78.233,37.719)))*43758.5453),
                    1.-smoothstep(.20,1.20,e02Grid));
  float e02Wear=.55*e02Coarse+.45*e02Fine;
  float e02Dust=(1.-smoothstep(.06,.68,max(e02P.z,0.)))*(.62+.38*e02Coarse);
  if(e02Kind<1.5){
    // Existing blue-green structural paint on steel; powder-coated, lightly weathered.
    e02Color*=.88+.20*e02Coarse+.05*e02Fine;
    e02Color=mix(e02Color,vec3(.118,.087,.063),.11*e02Dust);
    e02Rough=.51+.13*e02Wear;e02Metal=.19;
  }else if(e02Kind<2.5){
    // Actual underside and nearby upper flange share steel finish but retain original base factors.
    e02Color*=.88+.16*e02Coarse+.06*e02Fine;
    e02Rough=.36+.14*e02Wear;e02Metal=.60;
  }else if(e02Kind<3.5){
    // Keep original concrete diffuse, fine mottling only.
    e02Color*=.90+.15*e02Coarse+.05*e02Fine;
    e02Rough=.85+.10*e02Wear;e02Metal=0.;
  }else if(e02Kind<4.5){
    e02Color*=.88+.17*e02Coarse+.04*e02Fine;
    e02Rough=.62+.10*e02Wear;e02Metal=min(e02Metal,.38);
  }else if(e02Kind<5.5){
    e02Color*=.91+.12*e02Coarse+.05*e02Fine;
    e02Color=mix(e02Color,vec3(.22,.15,.09),.10*e02Dust);
    e02Rough=.50+.12*e02Wear;e02Metal=0.;
  }else if(e02Kind<6.5){
    e02Color*=.83+.18*e02Coarse+.07*e02Fine;
    e02Rough=.90+.08*e02Wear;e02Metal=0.;
  }else if(e02Kind<7.5){
    // Opaque actual van body remains the same physical occluder; automotive finish stays dielectric.
    e02Color*=.92+.10*e02Coarse+.035*e02Fine;
    e02Color=mix(e02Color,vec3(.20,.17,.13),.08*e02Dust);
    e02Rough=.33+.09*e02Wear;e02Metal=.20;
  }else{
    // Glass colour/alpha unchanged; preserve physical opaqueness of the authored van.
    e02Rough=.13+.055*e02Wear;e02Metal=.43;
  }
`;
export function e02NativeFinishBlock(){
 return `
    if(uE02Finish>0.5){
      vec3 e02Color=base.rgb;
      float e02Rough=groundRough,e02Metal=cityMetal,e02Kind=uE02Finish;
      vec3 e02P=vPos;
      ${E02_FINISH_BODY}
      base.rgb=e02Color;groundRough=e02Rough;cityMetal=e02Metal;
    }
 `;
}
export function attachE02Finish(material,path,name){
 const k=e02FinishKind(path,name);
 if(!k||!material?.isMeshStandardMaterial)return false;
 const prior=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  prior?.call(this,shader,renderer);
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec3 e02World;')
    .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\ne02World=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec3 e02World;')
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      {
        vec3 e02Color=diffuseColor.rgb;
        float e02Rough=roughnessFactor,e02Metal=metalnessFactor,e02Kind=${k.toFixed(1)};
        vec3 e02P=vec3(e02World.x,-e02World.z,e02World.y);
        ${E02_FINISH_BODY}
        diffuseColor.rgb=e02Color;roughnessFactor=e02Rough;metalnessFactor=e02Metal;
      }`);
 };
 material.customProgramCacheKey=()=> 'geolab-e02-finish-v1-'+k;
 material.needsUpdate=true;
 return true;
}