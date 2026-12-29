// Shared tiny material finish for actual E01 gate components; NO geometry, UV or alpha edits.
const KIT=/^kits\/kit-e01-(?:after-)?(?:playable|decor)\.glb$/;
const FINISH=Object.freeze({
 GateSteel:1,InnerEdgeTrim:2,GalvRail:2,ProtrudeWarn:3,DistractorBolt:4,
 PostPlinth:5,SignFrame:6,FenceLeaf:6,ConeOrange:7,ConeWhite:7,RubberDark:8
});
export const e01FinishKind=(path,name)=>KIT.test(path||'')?(FINISH[name]||0):0;
// One common inline GLSL body, using metres in ENU and the actual underlying base color.
// Subtle bandlimited coarse/weather variation and roughness only. Sign lettering, section
// lines, road surfaces, water, grass, instrument, transparency and measurement geometry stay unchanged.
export const E01_FINISH_BODY=`
  vec3 e01Q=e01P*vec3(3.1,3.7,4.2);
  float e01Coarse=.5+.5*sin(e01Q.z+sin(e01Q.x*.79+e01Q.y*.64)*1.7);
  float e01Grid=max(max(fwidth(e01Q.x*8.),fwidth(e01Q.y*8.)),fwidth(e01Q.z*8.));
  float e01Fine=mix(.5,fract(sin(dot(floor(e01Q*8.),vec3(12.9898,78.233,37.719)))*43758.5453),
                   1.-smoothstep(.20,1.20,e01Grid));
  float e01Wear=.56*e01Coarse+.44*e01Fine;
  float e01Dust=(1.-smoothstep(.05,.70,max(e01P.z,0.)))*(.62+.38*e01Coarse);
  if(e01Kind<1.5){
    // Weathered powder-coated gate steel: dielectric coat on steel, slight embedded dust.
    e01Color*=.84+.23*e01Coarse+.08*e01Fine;
    e01Color=mix(e01Color,vec3(.118,.087,.063),.15*e01Dust);
    e01Rough=.56+.12*e01Wear; e01Metal=.14;
  }else if(e01Kind<2.5){
    // Satin zinc and edge trim, small mottling without obscuring true edges.
    e01Color*=.80+.20*e01Coarse+.10*e01Fine;
    e01Rough=.34+.14*e01Wear;e01Metal=.56;
  }else if(e01Kind<3.5){
    e01Color*=.88+.12*e01Coarse+.07*e01Fine;
    e01Color=mix(e01Color,vec3(.21,.105,.032),.09*e01Dust);
    e01Rough=.49+.13*e01Wear;e01Metal=.04;
  }else if(e01Kind<4.5){
    e01Color*=.78+.23*e01Coarse+.10*e01Fine;
    e01Rough=.29+.13*e01Wear;e01Metal=.75;
  }else if(e01Kind<5.5){
    // Existing concrete texture remains intact, tiny grain of weathered casting.
    e01Color*=.84+.23*e01Coarse+.07*e01Fine;
    e01Rough=.86+.10*e01Wear;e01Metal=0.;
  }else if(e01Kind<6.5){
    e01Color*=.84+.20*e01Coarse+.08*e01Fine;
    e01Rough=.63+.12*e01Wear;e01Metal=min(e01Metal,.38);
  }else if(e01Kind<7.5){
    e01Color*=.89+.15*e01Coarse+.05*e01Fine;
    e01Color=mix(e01Color,vec3(.22,.15,.09),.11*e01Dust);
    e01Rough=.52+.11*e01Wear;e01Metal=0.;
  }else{
    e01Color*=.80+.22*e01Coarse+.08*e01Fine;
    e01Rough=.90+.08*e01Wear;e01Metal=0.;
  }
`;

export function e01NativeFinishBlock(){
 return `
    if(uE01Finish>0.5){
      vec3 e01Color=base.rgb;
      float e01Rough=groundRough,e01Metal=cityMetal,e01Kind=uE01Finish;
      vec3 e01P=vPos;
      ${E01_FINISH_BODY}
      base.rgb=e01Color;groundRough=e01Rough;cityMetal=e01Metal;
    }
 `;
}
export function attachE01Finish(material,path,name){
 const k=e01FinishKind(path,name);
 if(!k||!material?.isMeshStandardMaterial)return false;
 const prior=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  prior?.call(this,shader,renderer);
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec3 e01World;')
    .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\ne01World=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec3 e01World;')
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      {
        vec3 e01Color=diffuseColor.rgb;
        float e01Rough=roughnessFactor,e01Metal=metalnessFactor,e01Kind=${k.toFixed(1)};
        vec3 e01P=vec3(e01World.x,-e01World.z,e01World.y);
        ${E01_FINISH_BODY}
        diffuseColor.rgb=e01Color;roughnessFactor=e01Rough;metalnessFactor=e01Metal;
      }`);
 };
 material.customProgramCacheKey=()=> 'geolab-e01-finish-v1-'+k;
 material.needsUpdate=true;
 return true;
}



