/** Additive material/sky variant for the frozen live-night scalar shader.
 * Base F remains unchanged and is selected when no IBL is enabled.
 */
import {IBL_GLSL} from '../../tools/career-sky-ibl/webgl-ibl.mjs';

function once(s,from,to) {
  const i=s.indexOf(from);
  if(i<0||s.indexOf(from,i+from.length)>=0)throw Error('IBL shader adapter: scalar shader contract changed');
  return s.slice(0,i)+to+s.slice(i+from.length);
}
export function sceneFragmentWithIbl(source) {
  // Existing renderer computes position/normal/view in ENU; cubemap is glTF (E,U,-N).
  let s=once(source,'vec3 encodeSRGB(vec3 c)',`
precision highp samplerCube;
uniform samplerCube uIblSpec;uniform sampler2D uIblBrdf;
uniform vec3 uIblSH[9];uniform float uIblMaxLod,uIblGain,uF0,uCoat,uCoatRough;
vec3 toIbl(vec3 e){ return vec3(e.x,e.z,-e.y); }
${IBL_GLSL}
vec3 glassCoatIbl(vec3 N,vec3 V,float coat,float rough,float maxLod){
  float nv=clamp(dot(N,V),.001,1.);
  vec3 r=textureLod(uIblSpec,reflect(-V,N),rough*maxLod).rgb;
  vec2 ab=texture(uIblBrdf,vec2(nv,rough)).rg;
  return coat*r*(.04*ab.x+ab.y);
}
float ggxG1(float nv,float a){
  return 2.*nv/max(nv+sqrt(a*a+(1.-a*a)*nv*nv),1.e-6);
}
vec3 directSpecGgx(vec3 n,vec3 v,vec3 l,float r,vec3 F0){
  float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001);
  if(nl<=0.)return vec3(0.);
  vec3 hv=v+l;vec3 h=hv/max(length(hv),1.e-5);
  float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
  float a=max(r*r,.0025),a2=a*a,den=nh*nh*(a2-1.)+1.;
  float D=a2/(3.14159265359*max(den*den,1.e-9));
  float G=ggxG1(nl,a)*ggxG1(nv,a);
  vec3 fr=F0+(vec3(1.)-F0)*pow(1.-vh,5.);
  return fr*D*G/(max(4.*nv,1.e-5)); // BRDF * NdotL
}
vec3 gradeInline(vec3 c){
 c=clamp(c,0.,1.);
 float l=dot(c,vec3(.2126,.7152,.0722));
 c+=.11*c*(1.-c)*(2.*c-1.);
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.052);
 c+=l*(1.-l)*mix(vec3(-.055,.009,.057),vec3(.103,.045,-.049),smoothstep(.16,.76,l));
 return clamp(c,0.,1.);
}
vec3 encodeSRGB(vec3 c)`);
  s=once(s,`vec3 sky=mix(uSkyGround,uSkyTop,n.z*.5+.5)*uAmbient+vec3(.04)*uAmbient;
float spec=pow(max(0.,dot(n,halfv)),mix(128.,8.,uRough))*nd*shade*uSunGain;
vec3 irradiance=sky+nd*shade*uSunColor*uSunGain+max(0.,dot(n,uMoon))*uMoonColor*uMoonGain;`,
    `vec3 irradiance=nd*shade*uSunColor*uSunGain+max(0.,dot(n,uMoon))*uMoonColor*uMoonGain;`);
  s=once(s,`vec3 lit=base.rgb*irradiance*(1.-.25*uMetal)+mix(vec3(.05),base.rgb,uMetal)*spec*.75+uEmissive;`,
    `vec3 gN=toIbl(n),gV=toIbl(view);
float r=clamp(uRough,0.,1.),metal=clamp(uMetal,0.,1.);
vec3 F0=mix(vec3(uF0),base.rgb,metal);
vec3 indirect=iblSingleLobe(uIblSpec,uIblBrdf,uIblSH,gN,gV,base.rgb,metal,r,uF0,uIblMaxLod,1.);
float coat=clamp(uCoat,0.,1.),coatR=clamp(uCoatRough,0.,1.);
float nv=clamp(dot(n,view),.001,1.),coatF=coat*(.04+.96*pow(1.-nv,5.));
if(coat>.0001)indirect=indirect*(1.-coatF)+glassCoatIbl(gN,gV,coat,coatR,uIblMaxLod);
vec3 direct=base.rgb*(vec3(1.)-F0)*(1.-metal)*irradiance/3.14159265359;
vec3 sunSpec=directSpecGgx(n,view,uSun,r,F0)*shade*uSunColor*uSunGain;
vec3 moonSpec=directSpecGgx(n,view,uMoon,r,F0)*uMoonColor*uMoonGain;
if(coat>.0001) {
 direct*=1.-coatF;sunSpec=sunSpec*(1.-coatF)+coat*directSpecGgx(n,view,uSun,coatR,vec3(.04))*shade*uSunColor*uSunGain;
 moonSpec=moonSpec*(1.-coatF)+coat*directSpecGgx(n,view,uMoon,coatR,vec3(.04))*uMoonColor*uMoonGain;
}
vec3 lit=indirect*uIblGain+direct+sunSpec+moonSpec+uEmissive;`);
  // For the IBL branch only, use the same simple linear HDR compression as the sky.
  s=once(s,`col=col/(1.+col*.28);`,`col=max(col,vec3(0.));col=col/(1.+col);`);
  return s;
}

export const SKY_FRAGMENT_IBL=`#version 300 es
precision highp float;precision highp samplerCube;in vec2 vUV;out vec4 frag;
uniform sampler2D uDome;uniform int uUseDome,uBlueHour;uniform samplerCube uSpec;uniform vec3 uRight,uUp,uForward;uniform float uTanHalfFov,uAspect,uIblGain;
vec3 gradeInline(vec3 c){
 c=clamp(c,0.,1.);
 float l=dot(c,vec3(.2126,.7152,.0722));
 c+=.11*c*(1.-c)*(2.*c-1.);
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.052);
 c+=l*(1.-l)*mix(vec3(-.055,.009,.057),vec3(.103,.045,-.049),smoothstep(.16,.76,l));
 return clamp(c,0.,1.);
}
vec3 encodeSRGB(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
void main(){vec2 p=vUV*2.-1.;vec3 ray=normalize(uForward+uRight*p.x*uTanHalfFov*uAspect+uUp*p.y*uTanHalfFov);
 vec3 c=max(textureLod(uSpec,vec3(ray.x,ray.z,-ray.y),0.).rgb*uIblGain,vec3(0.));c=c/(1.+c);if(uBlueHour==0)c=mix(c,vec3(.11,.51,.98),.24+.29*smoothstep(.02,.48,ray.z));
 if(uUseDome==1){
   vec2 st=vec2(atan(ray.y,ray.x)*.15915494+.24,.5-asin(clamp(ray.z,-1.,1.))*.31830989);
   vec3 clouds=textureLod(uDome,st,.35).rgb;
   c=mix(c,clouds*vec3(.94,.98,1.04),.96*smoothstep(.025,.135,ray.z));
 }
 frag=vec4(gradeInline(encodeSRGB(c)),1.);
}
`;
