// E03 material quality only; same ENU finish on native exterior and Focus optical view.
// Target optics, prism glass base color/alpha, actual meshes/indices/normals, and target IDs unchanged.
const KIT=/^kits\/kit-e03-(?:playable|decor|prism|stake)(?:-optical)?\.glb$/;
const FINISH=Object.freeze({
 OldFenceMesh:1,MonConcrete:2,BlockConc:2,MonBrass:3,
 PoleRed:4,PoleWhite:4,PRed:4,PWht:4,PrismPlate:4,PrismOrange:4,PPlt:4,POrg:4,StakePrism:4,
 StakeWood:5,PalletWood:5,FrameDark:6,StakeFrame:6,BaseDark:6,
 PartnerVest:7,PartnerPants:7,PartnerHelm:8,ConeOrange:4,ConeWhite:4
});
const GLASS=new Set(['PrismGlass','PGls','StakeGlass']);
export const e03FinishKind=(path,name)=>KIT.test(path||'')?(FINISH[name]||0):0;
// One physically filtered surface finish, never changes alpha, geometry, optics or painted target markings.
export const E03_FINISH_BODY=`
  vec3 e03Q=e03P*vec3(3.2,3.8,4.0);
  float e03Coarse=.5+.5*sin(e03Q.z+sin(e03Q.x*.79+e03Q.y*.64)*1.6);
  float e03Grid=max(max(fwidth(e03Q.x*8.),fwidth(e03Q.y*8.)),fwidth(e03Q.z*8.));
  float e03Fine=mix(.5,fract(sin(dot(floor(e03Q*8.),vec3(12.9898,78.233,37.719)))*43758.5453),
                    1.-smoothstep(.20,1.20,e03Grid));
  float e03Wear=.58*e03Coarse+.42*e03Fine;
  float e03Dust=(1.-smoothstep(.035,.55,max(e03P.z,0.)))*(.64+.36*e03Coarse);
  if(e03Kind<1.5){
    // Real alpha-cutout wire fence: preserve authored texture and holes; aged galvanized/painted finish.
    e03Color*=.85+.22*e03Coarse+.07*e03Fine;
    e03Color=mix(e03Color,vec3(.17,.115,.07),.13*e03Dust);
    e03Rough=.56+.14*e03Wear;e03Metal=.39;
  }else if(e03Kind<2.5){
    e03Color*=.90+.15*e03Coarse+.05*e03Fine;
    e03Rough=.85+.10*e03Wear;e03Metal=0.;
  }else if(e03Kind<3.5){
    // Actual brass monument insert, not a reflector or fake target.
    e03Color*=.88+.16*e03Coarse+.05*e03Fine;
    e03Rough=.29+.13*e03Wear;e03Metal=.79;
  }else if(e03Kind<4.5){
    // Pole bands and reflector mounts retain their original survey colours.
    e03Color*=.93+.09*e03Coarse+.035*e03Fine;
    e03Color=mix(e03Color,vec3(.21,.15,.09),.06*e03Dust);
    e03Rough=.45+.11*e03Wear;e03Metal=0.;
  }else if(e03Kind<5.5){
    float grain=.5+.5*sin(e03P.z*23.+sin(e03P.x*19.+e03P.y*13.)*.8);
    float grainFilter=1.-smoothstep(.25,1.5,fwidth(e03P.z*23.));
    e03Color*=.88+.12*e03Coarse+.06*mix(.5,grain,grainFilter);
    e03Rough=.77+.13*e03Wear;e03Metal=0.;
  }else if(e03Kind<6.5){
    e03Color*=.85+.16*e03Coarse+.06*e03Fine;
    e03Rough=.79+.13*e03Wear;e03Metal=0.;
  }else if(e03Kind<7.5){
    // Existing high-vis vest and work trousers; tiny cloth roughness, not a new person/shape.
    e03Color*=.91+.14*e03Coarse+.05*e03Fine;
    e03Rough=.77+.14*e03Wear;e03Metal=0.;
  }else{
    e03Color*=.95+.08*e03Coarse+.03*e03Fine;
    e03Rough=.36+.10*e03Wear;e03Metal=0.;
  }
`;
export function e03NativeFinishBlock(){
 return `
    if(uE03Finish>0.5){
      vec3 e03Color=base.rgb;
      float e03Rough=groundRough,e03Metal=cityMetal,e03Kind=uE03Finish;
      vec3 e03P=vPos;
      ${E03_FINISH_BODY}
      base.rgb=e03Color;groundRough=e03Rough;cityMetal=e03Metal;
    }
 `;
}
export function attachE03Finish(material,path,name){
 const k=e03FinishKind(path,name);
 if(!k||!material?.isMeshStandardMaterial)return false;
 const prior=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  prior?.call(this,shader,renderer);
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nvarying vec3 e03World;')
    .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\ne03World=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nvarying vec3 e03World;')
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      {
        vec3 e03Color=diffuseColor.rgb;
        float e03Rough=roughnessFactor,e03Metal=metalnessFactor,e03Kind=${k.toFixed(1)};
        vec3 e03P=vec3(e03World.x,-e03World.z,e03World.y);
        ${E03_FINISH_BODY}
        diffuseColor.rgb=e03Color;roughnessFactor=e03Rough;metalnessFactor=e03Metal;
      }`);
 };
 material.customProgramCacheKey=()=> 'geolab-e03-finish-v1-'+k;
 material.needsUpdate=true;
 return true;
}
// Actual prism glass material only: tiny environment reflection from the SAME real day panorama,
// no colored dot, emitter, screen overlay, glow, face replacement or synthetic return.
// Original color/metal/roughness/alpha and first-hit triangle remain untouched. Existing scene sky
// texture is reused, Three caches one environment conversion for all actual prism glasses.
export function attachE03PrismEnvironment(material,path,name,sky){
 if(!KIT.test(path||'')||!GLASS.has(name)||!material?.isMeshStandardMaterial||!sky?.isTexture)return false;
 material.envMap=sky;material.envMapIntensity=.28;material.needsUpdate=true;return true;
}