import {surfaceAtlas,finish,motionKind,pivots} from '/Trimble-M3-Web/field/world/modules/film-render.mjs';
import {createFieldFX,scatter} from './field-effects.mjs';
import {paintedBase} from '../career-bright-day-lookdev/bright-config.mjs';
import {branchTexture} from './surface.mjs';
import {mul,place,trs,point,normalMatrix,lookAt,perspective,ortho,norm,add,sub,dot,scale} from '../career-live-viewer/math.mjs';
import {accessor,collectMeshes} from '../career-live-viewer/glb.mjs';
import {loadIbl} from '../../tools/career-sky-ibl/webgl-ibl.mjs';
import {sceneFragmentWithIbl,SKY_FRAGMENT_IBL} from '../career-ibl-adapter/shader-ibl.mjs?v=evening1';
import {macroFogFragment} from '../career-horizon-ibl-viewer/macro-fog.mjs';
import {validateEarlyFarProfile as validateMacroProfile} from './final-config.mjs';
import {groundSelection,groundDetailFragment,GROUND_UNIFORMS,loadGroundDetail} from './surface.mjs';
const V=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNormal;layout(location=2) in vec2 aUV;layout(location=3) in vec4 aColor;
layout(location=4) in vec3 aPivot;layout(location=5) in vec4 aIM0;layout(location=6) in vec4 aIM1;layout(location=7) in vec4 aIM2;layout(location=8) in vec4 aIM3;layout(location=9) in vec4 aISeed;uniform float uFlight,uKind;uniform int uInstanced;uniform mat4 uModel,uVP,uLightVP;uniform mat3 uNormal;uniform vec4 uInstSeed;out vec3 vPos,vNormal,vLocal,vCrownN;out vec2 vUV;out vec4 vColor,vLight,vInstSeed;
void main(){mat4 M=uInstanced==1?mat4(aIM0,aIM1,aIM2,aIM3):uModel;vec3 c0=cross(M[1].xyz,M[2].xyz),c1=cross(M[2].xyz,M[0].xyz),c2=cross(M[0].xyz,M[1].xyz);float det=dot(M[0].xyz,c0);mat3 NM=uInstanced==1?(abs(det)>1e-8?mat3(c0,c1,c2)*(1./det):mat3(M)):uNormal;vec4 p=M*vec4(aPos,1.);// Option A: Disciplined Crane-Axis Architectural Reverse Construction (v3).
// Shared identically between the color vertex shader and the shadow vertex shader.
// Guarantees:
//   - At uFlight == 0 (and uFlight -> 0+), displacement is strictly 0.0 (C1 smooth, ZERO seam).
//   - Zero shrinking, zero alpha fade, zero confetti scatter, zero explosion.
//   - Tower & Amber de-stack in coherent quantized storey bands (glazing -> frames -> concrete slabs).
//   - Entrance canopies/vestibules lift cleanly upward; granite porches/steps withdraw below grade.
//   - Trees, pavers, lawns, roads withdraw intact below grade in an orderly radial peel.
float shFade=1.;
if(uFlight>0.){
 vec3 pivot=(uModel*vec4(aPivot,1.)).xyz;
 float origZ=p.z;
 if(uKind==16.){
  // South, West & Amber A/B/C entrance canopies, glazed vestibules, mullions & soffit lights lift cleanly upward.
  bool isAmberEnt=(pivot.x<28.||pivot.y>86.);
  float isWest=step(pivot.x,44.);
  float start=isAmberEnt?.46:mix(.44,.47,isWest);
  float t=clamp((uFlight-start)/.25,0.,1.);
  float eDet=smoothstep(0.,.22,t);
  float eLift=t*t*(2.2-1.2*t);
  vec2 nDir=isAmberEnt?(pivot.x<-35.?vec2(1.,0.):vec2(0.,-1.)):(isWest>.5?vec2(-1.,0.):vec2(0.,-1.));
  p.xyz+=vec3(nDir*(2.6*eDet),(isAmberEnt?185.:225.)*eLift);
  shFade=(1.-smoothstep(.02,.28,t))*(1.-smoothstep(8.,34.,p.z-origZ));
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==17.){
  // Entrance granite porches, steps, cheek curbs & column plinths withdraw cleanly below plaza grade.
  bool isAmberEnt=(pivot.x<28.||pivot.y>86.);
  float isWest=step(pivot.x,44.);
  float start=isAmberEnt?.57:mix(.56,.58,isWest);
  float t=clamp((uFlight-start)/.18,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*2.8;
  shFade=1.-smoothstep(.02,.35,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==13.){
  // Intact full-scale trees (trunks + crowns + hedges) withdraw smoothly straight below ground grade.
  float dEdge=clamp(length(pivot.xy-vec2(66.,60.))/135.,0.,1.);
  float start=.46+.12*(1.-dEdge);
  float t=clamp((uFlight-start)/.18,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*(max(0.,pivot.z)+5.5);
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==7.){
  // Intact full-scale lawns descend flat below grade as a smooth west-to-east wave.
  float wave=clamp((pivot.x+85.)/195.,0.,1.);
  float t=clamp((uFlight-(.48+.14*wave))/.16,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*2.4;
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==8.){
  // Intact full-scale plaza pavers descend flat below grade in a calm architectural wave.
  float wave=clamp((pivot.x+80.)/185.,0.,1.);
  float t=clamp((uFlight-(.50+.14*wave))/.16,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*2.6;
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind>=11.){
  // Remaining masterplan (asphalt, curbs, benches, street lamps, walks) sinks intact below grade.
  float wave=clamp((pivot.x+85.)/195.,0.,1.);
  float t=clamp((uFlight-(.52+.14*wave))/.16,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*(max(0.,pivot.z)+5.5);
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else{
  // Structural building reverse construction: distinguish Main Tower vs Amber annexes by ENU world footprint.
  bool pane=uKind==2.;
  bool frame=uKind==4.;
  bool isAmber=(pivot.x<34.||pivot.y>88.);
  if(isAmber){
   // Coherent whole-storey structural sections for Amber A/B/C (4.2m ground + 3.3m upper storeys).
   // Zero material time-split and zero radial burst: cladding, glass, slab, columns & roof stay locked per floor!
   float band=pivot.z<4.15?0.:(1.+floor((pivot.z-4.15)/3.30));
   float topBand=(pivot.y<70.)?6.:(pivot.x<-4.?8.:10.);
   band=min(band,topBand);
   float hNorm=clamp(band/10.,0.,1.);
   float start=.22+.34*(1.-hNorm);
   float dur=.24;
   float t=clamp((uFlight-start)/dur,0.,1.);
   float eLift=t*t*(2.2-1.2*t);
   float lift=215.;
   p.z+=lift*eLift;
   shFade=(1.-smoothstep(.02,.28,t))*(1.-smoothstep(10.,40.,p.z-origZ));
   if(t>=.999)p.xyz=vec3(0.,0.,-800.);
  }else{
   // Main Tower: crisp 4.2 m storey bands, deterministic bay order, strict facade-normal detach + vertical hoist lift.
   float band=floor(clamp(pivot.z,0.,176.)/4.2);
   float maxBand=41.;
   float hNorm=clamp(band/maxBand,0.,1.);
   vec2 center=vec2(68.,60.);
   vec2 radial=pivot.xy-center;
   float rLen=length(radial);
   vec2 wall=abs(radial)/vec2(30.,22.5);
   vec2 face=wall.x>wall.y?vec2(sign(radial.x),0.):vec2(0.,sign(radial.y));
   if(rLen<1.5)face=vec2(0.,-1.);
   // Deterministic smooth bay wave along facade perimeter (0..0.015), zero chaotic random jitter.
   float bayPhase=.5+.5*sin(atan(radial.y,radial.x)*2.+hNorm*1.5);
   float start=.40*(1.-hNorm)+.015*bayPhase+(pane?.0:(frame?.048:.095));
   float dur=pane?.24:(frame?.25:.27);
   float t=clamp((uFlight-start)/dur,0.,1.);
   float eDet=smoothstep(0.,.24,t);
   float eLift=t*t*(2.2-1.2*t);
   vec3 piece=p.xyz-pivot;
   // Subtle mechanical hoist tilt (< 2.9 deg glazing, < 1.2 deg concrete slabs) — zero tumbling!
   float tiltMax=pane?.050:(frame?.032:.018);
   float tilt=tiltMax*sin(t*3.141593);
   float rProj=dot(piece.xy,face);
   vec2 tProj=piece.xy-face*rProj;
   float cp=cos(tilt),sp=sin(tilt);
   piece=vec3(tProj+face*(rProj*cp-piece.z*sp),rProj*sp+piece.z*cp);
   float det=pane?3.8:(frame?2.6:0.6);
   float lift=pane?275.:(frame?285.:300.);
   p.xyz=pivot+piece+vec3(face*(det*eDet),lift*eLift);
   shFade=(1.-smoothstep(.02,.30,t))*(1.-smoothstep(12.,46.,p.z-origZ));
   if(t>=.999)p.xyz=vec3(0.,0.,-800.);
  }
 }
}

vPos=p.xyz;vLocal=aPos;vNormal=normalize(NM*aNormal);vUV=aUV;vColor=aColor;vCrownN=normalize(NM*(aPos-vec3(0.,5.2,0.)+vec3(0.,.001,0.)));vLight=uLightVP*p;vInstSeed=uInstanced==1?aISeed:uInstSeed;gl_Position=uVP*p;}`;
const F=`#version 300 es
precision highp float;in vec3 vPos,vNormal,vLocal,vCrownN;in vec2 vUV;in vec4 vColor,vLight,vInstSeed;out vec4 frag;
uniform vec3 uEye,uSun,uSunColor,uMoon,uMoonColor,uSkyTop,uSkyGround,uFogColor;
uniform float uAmbient,uSunGain,uMoonGain,uFogNear,uFogFar,uFogStrength;
uniform int uSpotCount,uShadows;
uniform vec3 uSpotPositions[5],uSpotDirections[5],uSpotColors[5];uniform vec4 uSpotParams[5];
uniform vec4 uBase;uniform vec3 uEmissive;uniform float uMetal,uRough,uCutoff,uUnlit,uShadowTexel,uNormScale,uAOStrength;uniform highp sampler2D uMap,uShadow,uMRMap,uNormMap,uAOMap;uniform int uAlphaMode,uHasMR,uHasNorm,uHasAO;
vec3 encodeSRGB(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
uniform float uSceneFlight;
uniform sampler2D uAtlas;
uniform float uFinish;
uniform vec4 uVehSh[8], uVehSz[8];
float gDist = 0.;
float gPuddle = 0.;
float gWater = 0.;
float gRough = -1.;
float gMetal = -1.;
float gAO = 1.;

// Single 4x2 atlas on TEXTURE14 (15/16 WebGL2 samplers total — preserves surface.mjs dome clouds!).
// Row 0: (0,0) clay_loam | (1,0) clay_loam_normal (linear) | (2,0) crushed_granite | (3,0) aged_asphalt
// Row 1: (0,1) leafy_grass | (1,1) concrete_wall_004 | (2,1) metal_plate | (3,1) bark_brown_02
vec3 plate42(vec2 uv, vec2 cell) {
  return textureGrad(
    uAtlas,
    (cell + .006 + .988 * fract(uv)) * vec2(.25, .5),
    dFdx(uv) * vec2(.247, .494),
    dFdy(uv) * vec2(.247, .494)
  ).rgb;
}
vec3 lin(vec3 s) { return s * s; }
float rand2(vec2 v) {
  vec3 a = fract(vec3(v.xyx) * vec3(.1031, .103, .0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y) * a.z);
}
float field(vec2 v) {
  vec2 i = floor(v), f = fract(v);
  f = f * f * (3. - 2. * f);
  return mix(mix(rand2(i), rand2(i + vec2(1., 0.)), f.x), mix(rand2(i + vec2(0., 1.)), rand2(i + 1.), f.x), f.y);
}
float pool(vec2 p, vec2 o, vec2 size) {
  vec2 a = p - o;
  return length(vec2(a.x + .38 * a.y, a.y - .22 * a.x) / size);
}
vec3 rotSample(vec2 uv, vec2 cell, float k) {
  vec3 a = plate42(uv, cell);
  if (gDist > 58.) return a;
  mat2 r = mat2(.809, .588, -.588, .809);
  vec3 b = plate42(r * uv * .371 + vec2(.31, .67), cell);
  return mix(a, b, k * (1. - smoothstep(34., 58., gDist)));
}

// Dual-lobe grounded contact shadow under active moving vehicles (dark core + soft penumbra, early-out!).
float vehContactAO(vec2 p) {
  if (gDist > 120. || uVehSz[0].z <= .01) return 1.;
  float ao = 1.;
  for (int i = 0; i < 8; i++) {
    vec4 sz = uVehSz[i];
    if (sz.z <= .01) continue;
    vec4 sh = uVehSh[i];
    vec2 d = p - sh.xy;
    if (abs(d.x) > 8. || abs(d.y) > 8.) continue;
    vec2 loc = vec2(d.x * sh.z + d.y * sh.w, -d.x * sh.w + d.y * sh.z);
    vec2 q = abs(loc) - sz.xy;
    float dist = length(max(q, vec2(0.))) + min(max(q.x, q.y), 0.);
    float mCore = 1. - smoothstep(-.35, .42, dist);
    float mSoft = 1. - smoothstep(.08, 1.30, dist);
    ao *= 1. - clamp(mCore * sz.z * 1.05 + mSoft * sz.z * .38, 0., .84);
  }
  return ao;
}

vec3 bumpNormal(vec3 N, vec2 dxy, float amt) {
  if (gDist > 96.) return N;
  float fade = 1. - smoothstep(60., 96., gDist);
  vec3 up = abs(N.z) > .85 ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
  vec3 T = normalize(cross(up, N));
  vec3 B = cross(N, T);
  return normalize(N + (T * dxy.x + B * dxy.y) * (amt * fade));
}

// Running-bond brick courses helper (returns vec2(mortarMask, brickHash)).
vec2 brickPattern(vec2 uv, vec2 scale) {
  vec2 st = uv * scale;
  st.x += mod(floor(st.y), 2.) * .5;
  vec2 cell = floor(st);
  vec2 f = fract(st);
  vec2 aa = max(fwidth(st), vec2(.003));
  vec2 edge = min(f, 1. - f);
  vec2 m = 1. - smoothstep(vec2(.025), vec2(.078) + aa, edge);
  float mortar = clamp(max(m.x, m.y) / (1. + max(aa.x, aa.y) * 6.), 0., 1.);
  return vec2(mortar, rand2(cell + 11.3));
}

// Pre-lighting PBR albedo, world-space normal relief, true roughness/metal/AO (fast tiered near/mid/far LOD!).
void preArt(inout vec3 c, inout vec3 N) {
  gDist = length(uEye - vPos);
  gPuddle = 0.;
  gRough = -1.;
  gMetal = -1.;
  gAO = 1.;
  bool wantVehAO = false;
  vec2 bDxy = vec2(0.);
  float bAmt = 0.;
  vec2 p = vPos.xy;
  vec2 uv = abs(N.z) > .76 ? p : vec2(dot(p, normalize(vec2(-N.y, N.x) + vec2(.0001))), vPos.z);

  if (uFinish == 1.) {
    // Fast tiered ground LOD: macro atlas preserved, near-field clods & 3D-shadowed pebbles only < 26 m!
    float f = field(p * .125), f2 = field(p * .038);
    float micro = gDist < 85. ? field(p * 1.45) : .5;
    float grit = gDist < 26. ? field(p * 6.5) : .5;
    vec2 gUV = p * .45;
    vec3 clay = lin(rotSample(gUV, vec2(0., 0.), .26));
    vec3 snorm = gDist < 55. ? (plate42(gUV, vec2(1., 0.)) * 2. - 1.) : vec3(0., 0., 1.);
    float nearFade = 1. - smoothstep(10., 26., gDist);
    if (nearFade > .01) {
      snorm.xy += .44 * nearFade * (plate42(p * 1.65, vec2(1., 0.)).xy * 2. - 1.);
    }
    vec3 grav = lin(plate42(p * .48, vec2(2., 0.)));
    vec3 turf = lin(plate42(p * .20, vec2(0., 1.)));

    // Organic lateral wobble so service corridors & ruts look driven by real trucks.
    float wob = .26 * sin(p.x * .14) + .11 * sin(p.x * .41);
    float trace = p.y - .22 * p.x + .65 * sin(p.x * .081) + wob;
    float d1 = trace - 57., d2 = trace - 4.8, d3 = p.x + 65. + sin(p.y * .13), d4 = p.y + 14. + wob * .85;
    float ad1 = abs(d1), ad2 = abs(d2), ad3 = abs(d3), ad4 = abs(d4);
    float road = min(min(ad1, ad2), min(ad3, ad4));
    vec2 roadGrad = ad1 <= ad2 && ad1 <= ad3 && ad1 <= ad4 ? sign(d1) * vec2(-.22, 1.)
                  : ad2 <= ad3 && ad2 <= ad4 ? sign(d2) * vec2(-.22, 1.)
                  : ad3 <= ad4 ? sign(d3) * vec2(1., .13 * cos(p.y * .13))
                  : vec2(0., sign(d4));
    roadGrad = normalize(roadGrad + vec2(.0001));

    float corridor = 1. - smoothstep(1.9, 5.1, road + (f - .5) * 1.45);
    float rutOff = road - 1.04;
    float rut = exp(-rutOff * rutOff * 16.);
    float rutSlope = -rutOff * rut * 8.4;
    float tread = gDist < 36. ? smoothstep(.32, .78, sin(26. * p.x + 8. * p.y + 11. * road)) : .5;

    float grassTuft = (gDist < 48. ? field(p * 3.6) : .5) * .55 + turf.g * .45;
    float moss = smoothstep(.56, .84, .42 * f + .32 * f2 + .26 * grassTuft) * (1. - corridor);
    float verge = min(min(p.x + 100., 160. - p.x), min(p.y + 40., 160. - p.y));
    float border = 1. - smoothstep(.5, 13., verge + 4.8 * (f - .5) + 2.4 * (grassTuft - .5));

    float clod = clamp(clay.r * 1.75, .24, 1.48);
    vec3 soilBase = mix(vec3(.028, .016, .010), vec3(.112, .064, .034), .48 * f + .32 * micro + .20 * f2);
    vec3 soil = soilBase * clod * (.86 + .26 * grit);
    soil = mix(c * (.58 + .28 * clod), soil, .66);

    // Near-field 3D-shadowed gravel pebbles & soil clods (< 22 m only — huge perceived depth for ~0.2 ms!).
    if (gDist < 22.) {
      float pf = 1. - smoothstep(10., 22., gDist);
      float h0 = field(p * 11.5);
      float h1 = field(p * 11.5 + uSun.xy * .18);
      float pebShade = clamp(1. + (h0 - h1) * 1.45, .60, 1.30);
      soil *= mix(1., pebShade, pf * (.55 + .45 * corridor));
    }

    vec3 roadCol = mix(vec3(.072, .065, .057), grav * vec3(.40, .37, .33), .64);
    soil = mix(soil, roadCol, corridor * .76);
    float shoulder = smoothstep(.2, .6, corridor) * (1. - smoothstep(.75, 1., corridor));
    soil = mix(soil, soil * vec3(1.10, 1.05, .98), shoulder * .22);
    soil *= 1. - rut * (.30 + .14 * tread);

    vec3 meadow = turf * vec3(.25, .42, .15) * (.82 + .34 * grassTuft);
    soil = mix(soil, meadow, clamp(max(moss * .74, border * .88), 0., 1.));

    // Skip analytical puddle distance math when elevated (slopes/berms/mounds).
    float wet = 0., pud = 0.;
    if (abs(vPos.z) < .22) {
      float d = min(min(pool(p, vec2(2.7, -.8), vec2(1.95, .68)), pool(p, vec2(-3.9, 1.2), vec2(2.1, 1.04))),
                    min(pool(p, vec2(-69., -15.), vec2(4., 1.4)), pool(p, vec2(87., 6.), vec2(3.4, 1.17))));
      d = min(d, min(pool(p, vec2(40., 18.), vec2(6.7, 1.96)), pool(p, vec2(112., 82.), vec2(2.3, .8))));
      d += .48 * (micro - .5) + .18 * (grit - .5) + .24 * (f - .5);
      float zMask = 1. - smoothstep(.05, .20, abs(vPos.z));
      wet = (1. - smoothstep(.76, 1.50, d)) * zMask;
      pud = (1. - smoothstep(.78, .94, d + .08 * grit)) * zMask;
    }
    // Crisp capillary wet-mud rim around authored uWaterMask puddles too!
    float wetRim = smoothstep(.02, .26, gWater) * (1. - smoothstep(.45, .85, gWater));
    wet = max(wet, wetRim);
    gPuddle = pud;

    soil *= 1. - .58 * wet;
    soil = mix(soil, soil * .24 + vec3(.010, .013, .016), pud);

    float rough = mix(.93, .84, corridor);
    rough = mix(rough, .95, max(moss * .7, border * .8));
    rough = mix(rough, .56, rut * .75);
    rough = mix(rough, .28, wet * (1. - pud));
    rough = mix(rough, .085, pud);
    gRough = clamp(rough, .035, .98);
    gMetal = 0.;
    gAO = clamp(1. - .28 * rut - .12 * (1. - clod) - .08 * moss * (1. - grassTuft), .56, 1.);
    wantVehAO = true;

    c = mix(soil, vec3(.105, .078, .054), .10 * smoothstep(70., 210., gDist));

    if (gDist < 68.) {
      vec2 bump = snorm.xy * .52 * (1. - .72 * wet) + roadGrad * (rutSlope * .38 + rut * tread * .14);
      // Reuse the already sampled normal detail: irregular rainwater, not parallel wave bands.
      vec3 wRipple = normalize(vec3(.018 * snorm.xy * (1.-smoothstep(42.,55.,gDist)), 1.));
      N = normalize(mix(bumpNormal(N, bump, .48), wRipple, pud * .96));
    }
  } else if (uFinish == 2. || uFinish == 11.) {
    // Cohesive architectural curtain-wall & Amber glazing with subtle interior bay depth (ZERO checkerboard squares!).
    vec2 pf = fract(uv / vec2(1.85, 3.8));
    float spandrel = 1. - smoothstep(.04, .18, pf.y);
    float mullX = 1. - smoothstep(.014, .042, min(pf.x, 1. - pf.x));
    float transom = 1. - smoothstep(.012, .032, min(pf.y, 1. - pf.y));
    float wave = field(uv * .13);
    vec2 bay = floor(uv / vec2(3.7, 3.8));
    float interiorDepth = gDist < 140. ? mix(.84, 1.10, rand2(bay + 3.1) * .65 + smoothstep(.22, .82, pf.y) * .35) : 1.;
    vec3 glassBase = c * (.96 + .08 * wave) * interiorDepth;
    c = mix(glassBase, glassBase * .50, spandrel * .56);
    c *= 1. - .20 * max(mullX, transom * .75);
    if (gDist < 180.) {
      vec2 warpN = vec2(wave - .5, field(uv * .13 + 7.4) - .5) * .038;
      N = normalize(N + vec3(warpN.x, warpN.y, (wave - .5) * .012) * (1. - spandrel));
    }
    gRough = mix(mix(.038, .090, wave), .36, max(spandrel * .72, max(mullX, transom) * .65));
    gMetal = mix(.24, .12, spandrel);
    gAO = 1. - .18 * spandrel - .16 * mullX - .10 * transom;
  } else if (uFinish == 3.) {
    // Realistic cast/precast concrete: formwork seams, tie-rod cone holes, vertical rain streaks, edge chips & roughness variation.
    if (gDist > 120.) {
      gRough = .86;
      gAO = mix(.72, 1., smoothstep(0., 1.4, vPos.z));
    } else {
      float f = field(uv * .28);
      vec3 grain = lin(rotSample(uv * .28, vec2(1., 1.), .34));
      vec2 seamUV = vec2(uv.x / 3.0, uv.y / 1.5);
      vec2 sf = fract(seamUV);
      vec2 sd = min(sf, 1. - sf), aa = max(fwidth(seamUV), vec2(.002));
      float seam = max(1. - smoothstep(.004, .016 + aa.x, sd.x), 1. - smoothstep(.004, .016 + aa.y, sd.y));
      // Tie-rod cone holes (2 per 3x1.5m formwork panel on vertical walls)
      float isWall = 1. - smoothstep(.45, .78, abs(N.z));
      vec2 tf = fract(vec2(uv.x / 1.5, uv.y / 1.5)) - .5;
      float tieHole = isWall * (1. - smoothstep(.018, .036, length(tf))) * (1. - smoothstep(28., 64., gDist));
      // Subtle vertical rain streaks / drip stains under horizontal joints
      float streakNoise = field(vec2(uv.x * 3.8, uv.y * .45));
      float dripMask = (1. - smoothstep(.0, .62, 1. - sf.y)) * smoothstep(.52, .86, streakNoise) * isWall;
      // Light joint micro-chipping along formwork edges
      float chip = seam * smoothstep(.62, .90, field(uv * 11.5)) * (1. - smoothstep(18., 46., gDist));
      float splash = 1. - smoothstep(.05, .72, vPos.z + .18 * f);
      float plinth = 1. - smoothstep(3.2, 4.4, vPos.z);
      c *= mix(vec3(.76, .74, .70), vec3(1.17, 1.14, 1.08), clamp(grain.r * 2.1, 0., 1.));
      c *= (1. - .22 * seam) * (1. - .34 * tieHole) * (1. - .13 * dripMask) * (1. - .18 * splash * isWall);
      c = mix(c, c * vec3(1.14, 1.11, 1.06), chip * .45);
      c = mix(c, c * vec3(.78, .79, .82), plinth * .26 * isWall);
      gRough = clamp(mix(.74, .94, clamp(seam * .75 + splash * .45 + dripMask * .25 + (1. - grain.r) * .28, 0., 1.)) - chip * .08, .68, .96);
      gAO = clamp((1. - .24 * seam - .28 * tieHole - .08 * dripMask) * mix(.66, 1., smoothstep(0., 1.4, vPos.z)), .54, 1.);
      if (abs(N.z) > .7) wantVehAO = true;
      vec2 gxy = vec2(sf.x - .5, sf.y - .5) * seam;
      bDxy = (grain.rg - .5) * .48 + gxy * .90 + tf * tieHole * .8;
      bAmt = .26;
    }
  } else if (uFinish == 4.) {
    float isRust = smoothstep(.18, .48, c.r - c.b * 1.15);
    if (gDist < 90.) {
      vec3 metal = lin(plate42(uv * .60, vec2(2., 1.)));
      vec2 pf = fract(uv / vec2(2.4, 3.6));
      float seam = max(1. - smoothstep(.005, .018, min(pf.x, 1. - pf.x)), 1. - smoothstep(.005, .018, min(pf.y, 1. - pf.y)));
      float brush = .94 + .06 * sin(uv.x * 48.0);
      c *= clamp(.78 + .42 * metal.r, .68, 1.24) * brush * (1. - .16 * seam);
      bDxy = (metal.rg - .5) * mix(.28, .65, isRust);
      bAmt = mix(.14, .24, isRust);
      gAO = clamp(mix(.70, 1., smoothstep(0., .75, vPos.z)) * (1. - .20 * seam), .52, 1.);
    } else {
      gAO = mix(.72, 1., smoothstep(0., .75, vPos.z));
    }
    gRough = mix(.28, .68, isRust);
    gMetal = mix(.80, .28, isRust);
  } else if (uFinish == 5.) {
    float phase = uv.x * 52.36;
    float rib = sin(phase), dRib = cos(phase);
    float dirt = 1. - smoothstep(.08, .70, vPos.z + .16 * field(uv * 3.5));
    vec3 sheet = lin(plate42(uv * .42, vec2(2., 1.)));
    c = mix(c * (.80 + .34 * sheet.r) * (.88 + .13 * rib), vec3(.20, .14, .09), dirt * .32);
    gRough = mix(.48, .92, dirt);
    gAO = clamp(mix(.64, 1., smoothstep(0., .95, vPos.z)) * (.90 + .10 * rib), .58, 1.);
    bDxy = vec2(dRib * .70, (sheet.g - .5) * .16);
    bAmt = .42;
  } else if (uFinish == 6.) {
    vec3 grav = lin(plate42(uv * .56, vec2(2., 0.)));
    float peb = clamp(grav.r * 2.2, .12, 1.45);
    c = mix(c * (.58 + .72 * peb), grav * vec3(.56, .52, .47), .28);
    gRough = .90;
    gAO = clamp(.76 + .24 * peb, .70, 1.);
    wantVehAO = true;
    bDxy = (grav.rg - .5) * .95;
    bAmt = .42;
  } else if (uFinish == 7.) {
    if (gDist > 130.) {
      gRough = .94;
    } else {
      float f1 = field(p * .045), f2 = field(p * .20);
      vec3 grass = lin(plate42(p * .18, vec2(0., 1.)));
      float mow = .94 + .06 * sin((p.x * .7 + p.y * .7) * .55);
      vec3 clump = mix(grass * vec3(.34, .56, .22), grass * vec3(.52, .56, .26), f1 * .65 + f2 * .35);
      c = mix(c, clump, .48) * mow * (.84 + .26 * f2);
      gRough = .94;
      gAO = .86 + .14 * f2;
      wantVehAO = true;
      bDxy = (grass.rg - .5) * .55;
      bAmt = .24;
    }
  } else if (uFinish == 8. || uFinish == 12.) {
    if (gDist > 120.) {
      gRough = .76;
      wantVehAO = true;
    } else {
      vec2 st = uv * vec2(1.25, 2.5);
      st.x += mod(floor(st.y), 2.) * .5;
      vec2 d = min(fract(st), 1. - fract(st)), aa = max(fwidth(st), vec2(.002));
      vec2 joint = 1. - smoothstep(vec2(.006), .024 + aa, d);
      float grout = max(joint.x / (1. + aa.x * 22.), joint.y / (1. + aa.y * 22.));
      vec3 stone = lin(plate42(uv * .24, vec2(1., 1.)));
      float tileTint = .86 + .20 * rand2(floor(st));
      c *= vec3(1.00, .97, .92) * tileTint * (.76 + .52 * stone.r) * (1. - grout * .38);
      gRough = mix(.66, .95, grout);
      gAO = 1. - .26 * grout;
      wantVehAO = true;
      vec2 bev = vec2(sign(fract(st.x) - .5), sign(fract(st.y) - .5)) * grout;
      bDxy = (stone.rg - .5) * .28 - bev * .55;
      bAmt = .24;
    }
  } else if (uFinish == 9.) {
    float tread = field(uv * 38.);
    float lug = sin(uv.x * 28.) * .5 + .5;
    float dust = 1. - smoothstep(.04, .48, vPos.z + .08 * field(p * 6.));
    c = mix(c * (.68 + .26 * tread + .12 * lug), vec3(.21, .15, .10), dust * .32);
    gRough = mix(.88, .96, dust);
    gAO = clamp(mix(.52, 1., smoothstep(0., .58, vPos.z)), .50, 1.);
    bDxy = vec2((lug - .5) * .65, (tread - .5) * .55);
    bAmt = .30;
  } else if (uFinish == 10.) {
    vec3 sheet = lin(plate42(uv * .55, vec2(2., 1.)));
    float grime = 1. - smoothstep(.18, .98, vPos.z + .18 * field(p * 7.5));
    float spatter = field(uv * 13.);
    float mudMask = clamp(grime * (.55 + .45 * spatter), 0., 1.);
    c = mix(c * (.90 + .22 * sheet.r), vec3(.20, .14, .09), mudMask * .42);
    gRough = mix(.24, .88, mudMask);
    gMetal = mix(.18, 0., mudMask);
    gAO = clamp(mix(.62, 1., smoothstep(0., .85, vPos.z)), .56, 1.);
    bDxy = (sheet.rg - .5) * .16 + vec2(spatter - .5) * mudMask * .38;
    bAmt = .12 + .18 * mudMask;
  } else if (uFinish == 13.) {
    // 5 natural botanical tree species tones + inner-canopy depth & soft underside AO (fast early-out >75m).
    float sp = rand2(vInstSeed.xy + 1.9);
    vec3 species = sp < .20 ? vec3(.44, .64, .46)   // deep spruce pine
                 : sp < .42 ? vec3(.62, .80, .48)   // rich linden green
                 : sp < .64 ? vec3(.84, .92, .56)   // sunlit birch lime-olive
                 : sp < .84 ? vec3(.68, .78, .58)   // silver-olive poplar
                 :            vec3(.88, .86, .52);  // warm golden-olive accent
    c = mix(c, vec3(.84,1.,.72)*dot(c,vec3(.2126,.7152,.0722)),.36);
    float crownTop = clamp(.28 + .72 * max(N.z, 0.), 0., 1.);
    float crownZ = clamp((vPos.z - 1.2) / 7.5, 0., 1.);
    if (gDist > 75.) {
      c *= species * mix(.62, 1.06, crownTop * .65 + crownZ * .35);
      gRough = .86;
      gAO = mix(.48, 1., crownTop * .7 + crownZ * .3);
    } else {
      vec2 twig = vLocal.xz + vLocal.y * vec2(.73, -.64);
      float mass = field(twig * 2.4) * .58 + field(vLocal.xy * 5.8) * .42;
      float leaf = field(twig * 15.);
      float innerAO = clamp(.30 + .70 * smoothstep(.16, .84, mass) * (.42 + .58 * crownZ), .28, 1.);
      float sunLeaf = pow(max(0., dot(N, uSun) * .5 + .5), 2.0) * (.4 + .6 * crownZ);
      c *= species * mix(.58, 1.16, crownTop * (.35 + .65 * mass)) * (.70 + .34 * leaf);
      c += species * vec3(.038, .046, .016) * sunLeaf;
      gRough = mix(.80, .92, 1. - mass);
      gAO = clamp(mix(.36, 1., innerAO * (.32 + .68 * crownTop)), .34, 1.);
      bDxy = vec2(leaf - .5, mass - .5);
      bAmt = .36;
    }
  } else if (uFinish == 14.) {
    float lum = dot(c, vec3(.333));
    if (lum > .52) {
      gRough = .82;
      wantVehAO = true;
    } else if (gDist > 120.) {
      gRough = .84;
    } else {
      vec3 asp = lin(plate42(p * .36, vec2(3., 0.)));
      float wear = field(vec2(p.x * .38, p.y * .09));
      c *= clamp(.62 + 1.15 * asp.r, .54, 1.24) * (.90 + .14 * wear);
      gRough = mix(.88, .74, wear * .65);
      gAO = .90 + .10 * asp.r;
      wantVehAO = true;
      bDxy = (asp.rg - .5) * .48;
      bAmt = .22;
    }
  } else if (uFinish == 15.) {
    // Fast far-city early-out (>105m: zero rotSample/field/bump!).
    float contactAO = mix(.58, 1., smoothstep(0., 2.9, vPos.z));
    if (gDist > 105.) {
      gRough = abs(N.z) > .72 ? .88 : .84;
      gAO = abs(N.z) > .72 ? 1. : contactAO;
    } else if (abs(N.z) > .72) {
      vec3 roof = lin(plate42(p * .24, vec2(2., 0.)));
      vec2 rGrid = min(fract(p / 3.2), 1. - fract(p / 3.2));
      float rSeam = 1. - smoothstep(.01, .04, min(rGrid.x, rGrid.y));
      c = mix(c, roof * vec3(.60, .60, .58), .40) * (1. - .18 * rSeam);
      gRough = .88;
      gAO = 1. - .18 * rSeam;
      bDxy = (roof.rg - .5) * .35;
      bAmt = .18;
    } else {
      float lum = dot(c, vec3(.333));
      float isWin = 1. - smoothstep(.07, .17, lum);
      vec2 blk = floor(p / 22.);
      float fam = rand2(blk + 7.3);

      if (isWin > .35) {
        // Glossy coated real-IBL windows with crisp recessed lintel shadow & sunlit bottom sill!
        vec2 wf = fract(uv / vec2(1.8, 3.2));
        float frame = 1. - smoothstep(.04, .12, min(min(wf.x, 1. - wf.x), min(wf.y, 1. - wf.y)));
        float lintelAO = smoothstep(.78, .96, wf.y);
        float sill = 1. - smoothstep(.0, .09, wf.y);
        c *= mix(vec3(.92, .96, 1.04), vec3(.58, .62, .66), frame * .55);
        c += vec3(.08, .075, .065) * sill;
        gRough = mix(.08, .48, frame);
        gMetal = mix(.22, .06, frame);
        gAO = contactAO * (1. - .26 * frame - .22 * lintelAO);
      } else {
        // Subtle architectural floor overhang / cornice ledge & parapet AO every 3.4 m.
        float overhang = 1. - smoothstep(.0, .10, fract(vPos.z / 3.4));
        float parapet = smoothstep(2.6, 3.3, mod(vPos.z, 3.4)) * .08;
        if (fam < .27) {
          vec2 br = brickPattern(uv, vec2(3.8, 11.0));
          c = mix(c * vec3(1.08, .90, .80), vec3(.40, .38, .36), br.x * .44) * (.82 + .30 * br.y) * (1. - parapet);
          gRough = .90;
          gAO = contactAO * (1. - .24 * br.x - .14 * overhang);
          bDxy = vec2((br.y - .5) * .28, (br.x - .5) * .72);
          bAmt = .26;
        } else if (fam < .54) {
          vec3 grain = lin(plate42(uv * .22, vec2(1., 1.)));
          vec2 pf = fract(vec2(uv.x / 3.2, uv.y / 3.0));
          vec2 sd = min(pf, 1. - pf);
          float seam = 1. - smoothstep(.008, .030, min(sd.x, sd.y));
          c = c * vec3(.96, .95, .94) * (.84 + .34 * grain.r) * (1. - .22 * seam);
          gRough = .85;
          gAO = contactAO * (1. - .26 * seam - .16 * overhang);
          bDxy = (grain.rg - .5) * .32;
          bAmt = .20;
        } else if (fam < .80) {
          vec3 stucco = lin(plate42(uv * .20, vec2(1., 1.)));
          float cornice = 1. - smoothstep(.015, .060, abs(fract(vPos.z / 3.4) - .5) - .43);
          c = c * vec3(1.05, .99, .91) * (.86 + .28 * stucco.r) * (1. - .16 * cornice);
          gRough = .87;
          gAO = contactAO * (1. - .20 * cornice - .12 * overhang);
          bDxy = (stucco.rg - .5) * .30;
          bAmt = .16;
        } else {
          float band = 1. - smoothstep(.06, .18, abs(fract(vPos.z / 3.5) - .5) - .32);
          c = mix(c * vec3(.94, .97, 1.02), c * vec3(.44, .48, .54), band * .58);
          gRough = mix(.50, .78, band);
          gMetal = mix(.32, .10, band);
          gAO = contactAO * (1. - .16 * band - .12 * overhang);
        }
      }
    }
  } else if (uFinish == 16.) {
    // Non-birch brown/grey-brown bark & timber: deep vertical fissures, subtle lower-trunk moss & root AO (zero white plastic!).
    if (gDist > 70.) {
      c = min(c, vec3(.28, .22, .17)) * mix(.58, 1., smoothstep(0., 1.15, vPos.z));
      gRough = .93;
      gAO = clamp(mix(.52, 1., smoothstep(0., 1.15, vPos.z)), .48, 1.);
    } else {
      vec2 wUV = abs(N.z) > .7 ? p * .55 : vec2(uv.x * .72, uv.y * .24);
      vec3 wood = lin(plate42(wUV, vec2(3., 1.)));
      float furrow = smoothstep(.28, .78, field(vec2(uv.x * 7.5, uv.y * 1.15)));
      float moss = (1. - smoothstep(.15, .95, vPos.z + .22 * field(vec2(uv.x * 3.0, vPos.z * 2.5)))) * smoothstep(.48, .84, field(uv * 2.8));
      vec3 barkBase = mix(vec3(.13, .09, .065), vec3(.27, .20, .145), furrow * .6 + wood.r * .4);
      c = mix(c * clamp(.55 + .85 * wood.r, .42, 1.15), barkBase, abs(N.z) <= .65 ? .62 : .22);
      c = mix(c, vec3(.14, .19, .09), moss * .36);
      gRough = mix(.89, .96, furrow);
      gAO = clamp(mix(.50, 1., smoothstep(0., 1.2, vPos.z)) * (.78 + .22 * furrow), .44, 1.);
      bDxy = vec2((furrow - .5) * .9 + (wood.r - .5) * .45, (wood.g - .5) * .35);
      bAmt = .38;
    }
  } else if (uFinish == 20.) {
    // True birch bark ONLY: natural weathered off-white/greyish-cream with dark horizontal lenticels, knotholes & fissured dark base.
    if (gDist > 70.) {
      float bBase = 1. - smoothstep(.15, 1.25, vPos.z);
      c = mix(c * vec3(.78, .75, .70), vec3(.09, .08, .07), bBase * .82);
      gRough = .90;
      gAO = clamp(mix(.52, 1., smoothstep(0., 1.2, vPos.z)), .48, 1.);
    } else {
      vec2 wUV = abs(N.z) > .7 ? p * .55 : vec2(uv.x * .65, uv.y * .28);
      vec3 wood = lin(plate42(wUV, vec2(3., 1.)));
      float dash = smoothstep(.76, .91, field(vec2(uv.x * 2.1, vPos.z * 14.5)));
      float knot = smoothstep(.85, .94, field(vec2(uv.x * 1.3 + 2.1, vPos.z * 2.4)));
      float baseBark = 1. - smoothstep(.18, 1.25, vPos.z + .28 * field(vec2(uv.x * 3.5, vPos.z * 2.0)));
      vec3 paper = mix(vec3(.44, .41, .36), c * vec3(.84, .80, .74), .55) * (.86 + .16 * wood.r);
      c = mix(paper, vec3(.065, .058, .050), clamp(dash * .80 + knot * .86 + baseBark * .86, 0., .94));
      gRough = mix(.86, .96, max(baseBark, dash * .5));
      gAO = clamp(mix(.50, 1., smoothstep(0., 1.25, vPos.z)) * (1. - .18 * dash), .46, 1.);
      bDxy = (wood.rg - .5) * .68 + vec2(0., dash * .45);
      bAmt = .32;
    }
  } else if (uFinish == 18.) {
    vec2 br = brickPattern(uv, vec2(4.0, 12.0));
    c = mix(c * (.84 + .28 * br.y), vec3(.40, .38, .36), br.x * .42);
    gRough = .90;
    gAO = clamp((1. - .24 * br.x) * mix(.68, 1., smoothstep(0., .9, vPos.z)), .58, 1.);
    bDxy = vec2((br.y - .5) * .25, (br.x - .5) * .70);
    bAmt = .28;
  } else if (uFinish == 19.) {
    c = vec3(.042, .046, .048);
    gRough = .035;
    gMetal = .02;
    N = normalize(vec3(sin(p.x * 14. + p.y * 8.) * .012, cos(p.y * 12. - p.x * 6.) * .012, 1.));
  } else if (uFinish == 21.) {
    // Amber architectural anodized champagne-copper cassettes vs deep espresso-bronze mullions & coping.
    float isBronze = 1. - smoothstep(.18, .38, c.r);
    vec2 cellUV = vec2(uv.x / 1.65, uv.y / 1.10);
    vec2 cf = fract(cellUV), cd = min(cf, 1. - cf), aa = max(fwidth(cellUV), vec2(.003));
    float seam = max(1. - smoothstep(.005, .020 + aa.x, cd.x), 1. - smoothstep(.005, .020 + aa.y, cd.y));
    float storeyPhase = fract((vPos.z - 4.20) / 3.30);
    float reveal = (1. - smoothstep(.005, .035, min(storeyPhase, 1. - storeyPhase))) * (1. - smoothstep(.50, .80, abs(N.z)));
    float tint = .90 + .20 * rand2(floor(cellUV) + 4.7);
    vec3 metal = gDist < 120. ? lin(plate42(uv * .52, vec2(2., 1.))) : vec3(.5);
    float grain = clamp(.86 + .28 * metal.r, .76, 1.14);
    float baseAO = mix(.76, 1., smoothstep(0., 1.2, vPos.z));
    vec3 copperCol = mix(c * vec3(1.04, .92, .78), c * vec3(.78, .62, .48), isBronze * .15) * tint * grain;
    vec3 bronzeCol = c * vec3(.58, .54, .50) * (.92 + .16 * metal.r);
    c = mix(copperCol, bronzeCol, isBronze) * (1. - .26 * seam * (1. - isBronze * .5)) * (1. - .24 * reveal);
    gRough = mix(clamp(.30 + .14 * (1. - metal.r) + .18 * seam, .28, .54), clamp(.28 + .10 * (1. - metal.r), .26, .40), isBronze);
    gMetal = mix(.62, .72, isBronze);
    gAO = clamp(baseAO * (1. - .26 * seam) * (1. - .20 * reveal), .52, 1.);
    if (gDist < 110.) {
      vec2 bevel = vec2(sign(cf.x - .5), sign(cf.y - .5)) * seam * .45;
      bDxy = (metal.rg - .5) * .20 + bevel;
      bAmt = .18;
    }
  } else if (uFinish == 22.) {
    // Amber deep recessed framed office windows (mullions, transom, lintel overhang AO & warm smoked glazing).
    vec2 wUV = vec2(uv.x / 1.65, uv.y / 3.30);
    vec2 pf = fract(wUV), pd = min(pf, 1. - pf), aa = max(fwidth(wUV), vec2(.003));
    float outerX = 1. - smoothstep(.032, .056 + aa.x, pd.x);
    float outerY = 1. - smoothstep(.022, .044 + aa.y, pd.y);
    float transom = 1. - smoothstep(.010, .024 + aa.y, abs(pf.y - .74));
    float frameMask = clamp(max(max(outerX, outerY), transom), 0., 1.);
    float lintelAO = smoothstep(.74, .98, pf.y) * (1. - frameMask);
    vec2 bay = floor(wUV);
    float bayVar = rand2(bay + 9.3);
    float blinds = .90 + .10 * smoothstep(.42, .65, sin(pf.y * 42. + bayVar * 6.28)) * step(.52, bayVar);
    float wave = field(uv * .16);
    float interiorDepth = gDist < 150. ? mix(.74, 1.08, bayVar * .60 + smoothstep(.18, .72, pf.y) * .40) * blinds : 1.;
    vec3 smokedGlass = mix(c * vec3(.44, .48, .50), vec3(.07, .09, .11), .48) * (.94 + .10 * wave) * interiorDepth;
    smokedGlass *= (1. - .38 * lintelAO);
    vec3 frameCol = vec3(.095, .078, .064);
    c = mix(smokedGlass, frameCol, frameMask);
    gRough = mix(mix(.045, .090, wave), .36, frameMask);
    gMetal = mix(.22, .65, frameMask);
    gAO = clamp(1. - .26 * frameMask - .28 * lintelAO, .44, 1.);
    if (gDist < 150.) {
      vec2 warpN = vec2(wave - .5, field(uv * .16 + 5.7) - .5) * .034;
      N = normalize(N + vec3(warpN.x, warpN.y, (wave - .5) * .01) * (1. - frameMask));
    }
  } else if (uFinish == 23.) {
    // Commercial ballasted EPDM roof membrane with crushed-gravel grain & roll seams.
    vec3 ballast = lin(plate42(p * .32, vec2(2., 0.)));
    float seam = 1. - smoothstep(.008, .026, min(fract(p.x / 2.2), 1. - fract(p.x / 2.2)));
    c = mix(vec3(.13, .135, .14), ballast * vec3(.42, .41, .39), .48) * (1. - .24 * seam);
    gRough = .88;
    gMetal = .04;
    gAO = 1. - .18 * seam;
    if (gDist < 130.) {
      bDxy = (ballast.rg - .5) * .55;
      bAmt = .28;
    }
  }

  if (wantVehAO) gAO *= vehContactAO(p);
  if (bAmt > 0.) N = bumpNormal(N, bDxy, bAmt);
}

vec3 postArt(vec3 col, vec3 baseCol, vec3 N, float shade) {
  vec3 V = normalize(uEye - vPos);
  float shadeMod = mix(.66, 1., shade);

  if (uFinish == 1. && gPuddle > .02) {
    vec3 R = reflect(-V, vec3(0., 0., 1.));
    float glint = pow(max(0., dot(R, normalize(uSun))), 240.) * shade;
    return col + glint * gPuddle * vec3(1., .92, .76) * .42;
  } else if (uFinish == 2. || uFinish == 11. || uFinish == 22.) {
    vec3 R = reflect(-V, N);
    float fres = pow(1. - clamp(abs(dot(N, V)), 0., 1.), 4.);
    float glint = pow(max(0., dot(R, normalize(uSun))), 260.) * shade;
    return col + (vec3(.020, .032, .048) * fres + glint * vec3(1., .90, .72) * .30) * shadeMod;
  } else if (uFinish == 13. && gDist < 95.) {
    float sss = pow(max(0., dot(V, -normalize(uSun))), 3.) * max(N.z, 0.) * shade;
    return col + sss * vec3(.10, .14, .04);
  } else if (uFinish == 17.) {
    vec3 R = reflect(-V, N);
    float glint = pow(max(0., dot(R, normalize(uSun))), 120.) * shade;
    float lum = dot(baseCol, vec3(.333));
    vec3 glow = baseCol * .85;
    if (lum > .55) glow = vec3(1.0, .95, .82) * 1.18;
    else if (baseCol.r > .45 && baseCol.g > .15) glow = vec3(1.0, .54, .08) * 1.22;
    else if (baseCol.r > .28 && baseCol.g < .12) glow = vec3(.96, .08, .04) * 1.10;
    return max(col, glow) + glint * .35;
  }

  return col;
}
uniform float uPitReceiver;\nvoid main(){vec4 base=uBase*vColor*texture(uMap,vUV);if(uAlphaMode==1&&base.a<uCutoff)discard;
vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;float nd=max(0.,dot(n,uSun));vec3 view=normalize(uEye-vPos);vec3 halfv=normalize(view+uSun);if(uFinish>.5){preArt(base.rgb,n);nd=max(0.,dot(n,uSun));}
vec3 q=vLight.xyz/vLight.w*.5+.5;float shade=1.;if(uShadows==1&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z>0.&&q.z<1.){float bias=max(.000055,.00024*(1.-nd));if(uSceneFlight<=0.&&distance(uEye,vPos)>72.){shade=q.z-bias<=texture(uShadow,q.xy).r?1.:0.;}else{vec2 o=vec2(uShadowTexel*(uSceneFlight>0.&&distance(uEye,vPos)>72.?1.15:.75));shade=.25*((q.z-bias<=texture(uShadow,q.xy+vec2(-o.x,-o.y)).r?1.:0.)+(q.z-bias<=texture(uShadow,q.xy+vec2(o.x,-o.y)).r?1.:0.)+(q.z-bias<=texture(uShadow,q.xy+vec2(-o.x,o.y)).r?1.:0.)+(q.z-bias<=texture(uShadow,q.xy+vec2(o.x,o.y)).r?1.:0.));}
       float rim=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
       shade=mix(1.,shade,smoothstep(.002,.063,rim));}
vec3 sky=mix(uSkyGround,uSkyTop,n.z*.5+.5)*uAmbient+vec3(.04)*uAmbient;
float spec=pow(max(0.,dot(n,halfv)),mix(128.,8.,uRough))*nd*shade*uSunGain;
vec3 irradiance=sky+nd*shade*uSunColor*uSunGain+max(0.,dot(n,uMoon))*uMoonColor*uMoonGain;
for(int i=0;i<5;i++){
 if(i>=uSpotCount)break;
 vec4 params=uSpotParams[i];if(params.x<=.001)continue;
 vec3 offset=vPos-uSpotPositions[i];float dist=length(offset);if(dist<.01||dist>=params.y)continue;
 vec3 ray=offset/dist;float cone=dot(ray,uSpotDirections[i]);if(cone<=params.w)continue;
 float t=clamp((cone-params.w)/max(.0001,params.z-params.w),0.,1.),edge=clamp((params.y-dist)/max(1.,params.y*.26),0.,1.);
 float fall=params.x*t*t*(3.-2.*t)*edge*edge*(3.-2.*edge)*min(1.,pow(12./max(12.,dist),2.));
 irradiance+=fall*uSpotColors[i]*max(0.,dot(n,-ray));
}
vec3 lit=base.rgb*irradiance*(1.-.25*uMetal)+mix(vec3(.05),base.rgb,uMetal)*spec*.75+uEmissive;
vec3 col=mix(lit,base.rgb+uEmissive,uUnlit);if(uFinish>.5)col=postArt(col,base.rgb,n,shade);// Warm diffuse sky bounce into the deep workface; no change to global exposure.
if(uPitReceiver>.5 && uEye.z< -2.5 && uEye.x>106. && uEye.x<146. && uEye.y>88. && uEye.y<136.
 && vPos.z< -.5 && vPos.x>106. && vPos.x<146. && vPos.y>88. && vPos.y<136.
 && uFinish!=1. && uFinish!=6. && uFinish!=7. && uFinish!=8. && uFinish!=18. && uFinish!=19.
 && uAlphaMode!=2 && uUnlit<.5){
 float pitWalls=1.-smoothstep(.55,.78,abs(n.z));
 float pitReceiver=uPitReceiver>1.5?1.:pitWalls;
 float pitNear=1.-smoothstep(8.,25.,length(uEye-vPos));
 float pitShade=.35+.65*(1.-shade);
 col+=(base.rgb*vec3(.30,.29,.26)+vec3(.015,.014,.012))*pitReceiver*pitNear*pitShade;
}
float fog=smoothstep(uFogNear,uFogFar,distance(uEye,vPos));col=mix(col,uFogColor,fog*uFogStrength);
col=col/(1.+col*.28);frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);}`;
const SKYV=`#version 300 es
out vec2 vUV;void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);vUV=p*.5+.5;gl_Position=vec4(p,.999,1.);}`;
const SKYF=`#version 300 es
precision mediump float;in vec2 vUV;out vec4 frag;uniform vec3 uTop,uHorizon;
void main(){vec3 c=mix(uHorizon,uTop,smoothstep(.15,.95,vUV.y));c=mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));frag=vec4(clamp(c,0.,1.),1.);}`;
const DV_STATIC=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=2) in vec2 aUV;layout(location=5) in vec4 aIM0;layout(location=6) in vec4 aIM1;layout(location=7) in vec4 aIM2;layout(location=8) in vec4 aIM3;out vec2 vMask;uniform mat4 uLVP,uModel;uniform int uInstanced;void main(){vMask=aUV;mat4 M=uInstanced==1?mat4(aIM0,aIM1,aIM2,aIM3):uModel;gl_Position=uLVP*(M*vec4(aPos,1.));}`;
const DV=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=2) in vec2 aUV;layout(location=4) in vec3 aPivot;layout(location=5) in vec4 aIM0;layout(location=6) in vec4 aIM1;layout(location=7) in vec4 aIM2;layout(location=8) in vec4 aIM3;out vec2 vMask;out float vShFade;uniform mat4 uMVP,uLVP,uModel;uniform float uFlight,uKind;uniform int uInstanced;void main(){vMask=aUV;if(uInstanced==1){vShFade=1.;gl_Position=uLVP*(mat4(aIM0,aIM1,aIM2,aIM3)*vec4(aPos,1.));}else{vec4 p=uModel*vec4(aPos,1.);
// Option A: Disciplined Crane-Axis Architectural Reverse Construction (v3).
// Shared identically between the color vertex shader and the shadow vertex shader.
// Guarantees:
//   - At uFlight == 0 (and uFlight -> 0+), displacement is strictly 0.0 (C1 smooth, ZERO seam).
//   - Zero shrinking, zero alpha fade, zero confetti scatter, zero explosion.
//   - Tower & Amber de-stack in coherent quantized storey bands (glazing -> frames -> concrete slabs).
//   - Entrance canopies/vestibules lift cleanly upward; granite porches/steps withdraw below grade.
//   - Trees, pavers, lawns, roads withdraw intact below grade in an orderly radial peel.
float shFade=1.;
if(uFlight>0.){
 vec3 pivot=(uModel*vec4(aPivot,1.)).xyz;
 float origZ=p.z;
 if(uKind==16.){
  // South, West & Amber A/B/C entrance canopies, glazed vestibules, mullions & soffit lights lift cleanly upward.
  bool isAmberEnt=(pivot.x<28.||pivot.y>86.);
  float isWest=step(pivot.x,44.);
  float start=isAmberEnt?.46:mix(.44,.47,isWest);
  float t=clamp((uFlight-start)/.25,0.,1.);
  float eDet=smoothstep(0.,.22,t);
  float eLift=t*t*(2.2-1.2*t);
  vec2 nDir=isAmberEnt?(pivot.x<-35.?vec2(1.,0.):vec2(0.,-1.)):(isWest>.5?vec2(-1.,0.):vec2(0.,-1.));
  p.xyz+=vec3(nDir*(2.6*eDet),(isAmberEnt?185.:225.)*eLift);
  shFade=(1.-smoothstep(.02,.28,t))*(1.-smoothstep(8.,34.,p.z-origZ));
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==17.){
  // Entrance granite porches, steps, cheek curbs & column plinths withdraw cleanly below plaza grade.
  bool isAmberEnt=(pivot.x<28.||pivot.y>86.);
  float isWest=step(pivot.x,44.);
  float start=isAmberEnt?.57:mix(.56,.58,isWest);
  float t=clamp((uFlight-start)/.18,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*2.8;
  shFade=1.-smoothstep(.02,.35,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==13.){
  // Intact full-scale trees (trunks + crowns + hedges) withdraw smoothly straight below ground grade.
  float dEdge=clamp(length(pivot.xy-vec2(66.,60.))/135.,0.,1.);
  float start=.46+.12*(1.-dEdge);
  float t=clamp((uFlight-start)/.18,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*(max(0.,pivot.z)+5.5);
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==7.){
  // Intact full-scale lawns descend flat below grade as a smooth west-to-east wave.
  float wave=clamp((pivot.x+85.)/195.,0.,1.);
  float t=clamp((uFlight-(.48+.14*wave))/.16,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*2.4;
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind==8.){
  // Intact full-scale plaza pavers descend flat below grade in a calm architectural wave.
  float wave=clamp((pivot.x+80.)/185.,0.,1.);
  float t=clamp((uFlight-(.50+.14*wave))/.16,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*2.6;
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else if(uKind>=11.){
  // Remaining masterplan (asphalt, curbs, benches, street lamps, walks) sinks intact below grade.
  float wave=clamp((pivot.x+85.)/195.,0.,1.);
  float t=clamp((uFlight-(.52+.14*wave))/.16,0.,1.);
  float e=t*t*(3.-2.*t);
  p.z-=e*(max(0.,pivot.z)+5.5);
  shFade=1.-smoothstep(.02,.32,t);
  if(t>=.999)p.xyz=vec3(0.,0.,-800.);
 }else{
  // Structural building reverse construction: distinguish Main Tower vs Amber annexes by ENU world footprint.
  bool pane=uKind==2.;
  bool frame=uKind==4.;
  bool isAmber=(pivot.x<34.||pivot.y>88.);
  if(isAmber){
   // Coherent whole-storey structural sections for Amber A/B/C (4.2m ground + 3.3m upper storeys).
   // Zero material time-split and zero radial burst: cladding, glass, slab, columns & roof stay locked per floor!
   float band=pivot.z<4.15?0.:(1.+floor((pivot.z-4.15)/3.30));
   float topBand=(pivot.y<70.)?6.:(pivot.x<-4.?8.:10.);
   band=min(band,topBand);
   float hNorm=clamp(band/10.,0.,1.);
   float start=.22+.34*(1.-hNorm);
   float dur=.24;
   float t=clamp((uFlight-start)/dur,0.,1.);
   float eLift=t*t*(2.2-1.2*t);
   float lift=215.;
   p.z+=lift*eLift;
   shFade=(1.-smoothstep(.02,.28,t))*(1.-smoothstep(10.,40.,p.z-origZ));
   if(t>=.999)p.xyz=vec3(0.,0.,-800.);
  }else{
   // Main Tower: crisp 4.2 m storey bands, deterministic bay order, strict facade-normal detach + vertical hoist lift.
   float band=floor(clamp(pivot.z,0.,176.)/4.2);
   float maxBand=41.;
   float hNorm=clamp(band/maxBand,0.,1.);
   vec2 center=vec2(68.,60.);
   vec2 radial=pivot.xy-center;
   float rLen=length(radial);
   vec2 wall=abs(radial)/vec2(30.,22.5);
   vec2 face=wall.x>wall.y?vec2(sign(radial.x),0.):vec2(0.,sign(radial.y));
   if(rLen<1.5)face=vec2(0.,-1.);
   // Deterministic smooth bay wave along facade perimeter (0..0.015), zero chaotic random jitter.
   float bayPhase=.5+.5*sin(atan(radial.y,radial.x)*2.+hNorm*1.5);
   float start=.40*(1.-hNorm)+.015*bayPhase+(pane?.0:(frame?.048:.095));
   float dur=pane?.24:(frame?.25:.27);
   float t=clamp((uFlight-start)/dur,0.,1.);
   float eDet=smoothstep(0.,.24,t);
   float eLift=t*t*(2.2-1.2*t);
   vec3 piece=p.xyz-pivot;
   // Subtle mechanical hoist tilt (< 2.9 deg glazing, < 1.2 deg concrete slabs) — zero tumbling!
   float tiltMax=pane?.050:(frame?.032:.018);
   float tilt=tiltMax*sin(t*3.141593);
   float rProj=dot(piece.xy,face);
   vec2 tProj=piece.xy-face*rProj;
   float cp=cos(tilt),sp=sin(tilt);
   piece=vec3(tProj+face*(rProj*cp-piece.z*sp),rProj*sp+piece.z*cp);
   float det=pane?3.8:(frame?2.6:0.6);
   float lift=pane?275.:(frame?285.:300.);
   p.xyz=pivot+piece+vec3(face*(det*eDet),lift*eLift);
   shFade=(1.-smoothstep(.02,.30,t))*(1.-smoothstep(12.,46.,p.z-origZ));
   if(t>=.999)p.xyz=vec3(0.,0.,-800.);
  }
 }
}

vShFade=shFade;if(uFlight>0.&&shFade<=.001)p.xyz=vec3(0.,0.,-900.);gl_Position=uLVP*p;}}`;
const DF_STATIC=`#version 300 es
precision mediump float;in vec2 vMask;uniform sampler2D uLeaf;uniform bool uCut;void main(){if(uCut&&texture(uLeaf,vMask).a<.35)discard;}`;
const DF=`#version 300 es
precision mediump float;in vec2 vMask;in float vShFade;uniform sampler2D uLeaf;uniform bool uCut;void main(){if(uCut&&texture(uLeaf,vMask).a<.35)discard;if(vShFade<.999){ivec2 b=ivec2(gl_FragCoord.xy)&3;const float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);if(vShFade<=(B[(b.y<<2)|b.x]+.5)/16.)discard;}}`;
function startProg(gl,vs,fs,label=''){const t0=performance.now(),p=gl.createProgram(),v=gl.createShader(gl.VERTEX_SHADER),f=gl.createShader(gl.FRAGMENT_SHADER);gl.shaderSource(v,vs);gl.compileShader(v);gl.shaderSource(f,fs);gl.compileShader(f);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);return {p,v,f,linked:false,t0,label};}
function finishProg(gl,h,timings){if(h.linked)return h.p;if(!gl.getProgramParameter(h.p,gl.LINK_STATUS)){const vl=gl.getShaderInfoLog(h.v)||'',fl=gl.getShaderInfoLog(h.f)||'',pl=gl.getProgramInfoLog(h.p)||'';throw Error((h.label?h.label+': ':'')+pl+'\nVS:'+vl+'\nFS:'+fl);}gl.deleteShader(h.v);gl.deleteShader(h.f);h.linked=true;if(timings&&h.label)timings[h.label]=Math.round(performance.now()-h.t0);return h.p;}
function program(gl,vs,fs,label='',timings=null){return finishProg(gl,startProg(gl,vs,fs,label),timings);}
const attr=(gl,loc,v,n)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0);return b;};
function makeNormals(p,idx){const n=new Float32Array(p.length);for(let i=0;i<idx.length;i+=3){const ia=idx[i]*3,ib=idx[i+1]*3,ic=idx[i+2]*3,ab=[p[ib]-p[ia],p[ib+1]-p[ia+1],p[ib+2]-p[ia+2]],ac=[p[ic]-p[ia],p[ic+1]-p[ia+1],p[ic+2]-p[ia+2]],v=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(let a of [ia,ib,ic])for(let k=0;k<3;k++)n[a+k]+=v[k];}for(let i=0;i<n.length;i+=3){const d=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=d;n[i+1]/=d;n[i+2]/=d;}return n;}
// Compact the renderer-owned index accessor, never the source GLB. Identical endpoints
// (including a cinematic pivot, if present) rasterize no samples in either pass.
// Keep near-collinear faces, material seams, winding, vertex attributes and draw order.
function compactRasterIndices(pos,idx,pivot){
 const same=(a,b)=>a===b||(pos[a]===pos[b]&&pos[a+1]===pos[b+1]&&pos[a+2]===pos[b+2]&&(!pivot||(pivot[a]===pivot[b]&&pivot[a+1]===pivot[b+1]&&pivot[a+2]===pivot[b+2])));
 let w=0;
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2];
  if(same(a*3,b*3)||same(b*3,c*3)||same(c*3,a*3))continue;
  if(w!==i){idx[w]=a;idx[w+1]=b;idx[w+2]=c;}w+=3;
 }
 return w===idx.length?idx:idx.subarray(0,w);
}
const defaultMaterial={pbrMetallicRoughness:{baseColorFactor:[.76,.76,.76,1],metallicFactor:0,roughnessFactor:1}};
function validatedIblMaterial(base,override,extensions) {
 const valid=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
 const ior=extensions?.KHR_materials_ior?.ior??1.5,c=extensions?.KHR_materials_clearcoat||{};
 const ext={...base,f0:valid(ior,1,3)?((ior-1)/(ior+1))**2:.04,coat:valid(c.clearcoatFactor,0,1)?c.clearcoatFactor:0,
           coatRough:valid(c.clearcoatRoughnessFactor,0,1)?c.clearcoatRoughnessFactor:0};
 if(!override)return ext;
 const v=override,co=v.baseColorLinear;
 if(!Array.isArray(co)||co.length!==4||!co.every(x=>valid(x,0,1))||!valid(v.metallic,0,1)||!valid(v.roughness,0,1)||
    (v.ior!==undefined&&!valid(v.ior,1,3))||(v.coatWeight!==undefined&&!valid(v.coatWeight,0,1))||
    (v.coatRoughness!==undefined&&!valid(v.coatRoughness,0,1)))throw Error('invalid opt-in IBL material palette');
 return {...ext,base:[...co],metal:v.metallic,rough:v.roughness,f0:v.ior===undefined?ext.f0:((v.ior-1)/(v.ior+1))**2,
         coat:v.coatWeight??0,coatRough:v.coatRoughness??0};
}
import {makeSkyline} from '../../modules/skyline.mjs';
export function createRenderer(canvas,{pixelRatio=1.5,allowIbl=true,maxPixelRatio=2}={}){
 let opaqueDepthPilot=(()=>{if(new URLSearchParams(location.search).get('gpuPilot')==='opaque-depth')return true;try{return parent!==window&&new URLSearchParams(parent.location.search).get('gpuPilot')==='opaque-depth';}catch{return false;}})();
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL2 недоступен. Проверьте драйвер/аппаратное ускорение.');
 const staticShadowShader=program(gl,DV_STATIC,DF_STATIC,'shadow:static'),skyShader=program(gl,SKYV,SKYF,'sky:scalar'),skyTopLoc=gl.getUniformLocation(skyShader,'uTop'),skyHorizonLoc=gl.getUniformLocation(skyShader,'uHorizon'),skyVAO=gl.createVertexArray();const getBaseProg=()=>{if(!_baseProg){const p=program(gl,V,F,'base:scalar',shaderTimings);_baseProg={scene:p,uni:getUniforms(p)};}return _baseProg;};const u=name=>gl.getUniformLocation(getBaseProg().scene,name);
 let flight=0,lastShadowFlight=-1,atlas=null,vehSh=new Float32Array(32),vehSz=new Float32Array(32),lastF=-9,lastK=-9,lastFl=-9,lastActualDraws=0,lastInstBatches=0,nextTmplId=1,visDirty=true;
 const enabledAssets=[];
 const tqExt=gl.getExtension('EXT_disjoint_timer_query_webgl2'),tqPending=[];let lastGpuMs=null;
 const instBuf=gl.createBuffer();let instCap=4096,instData=new Float32Array(instCap*20);
 gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);gl.bufferData(gl.ARRAY_BUFFER,instData.byteLength,gl.STREAM_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,null);
 const ensureInstCap=n=>{if(n<=instCap)return;while(instCap<n)instCap*=2;instData=new Float32Array(instCap*20);};
 const getInstVao=p=>{
  if(p._iVao)return p._iVao;
  const v=gl.createVertexArray();gl.bindVertexArray(v);
  for(const [loc,buf,sz] of p._bufs){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,sz,gl.FLOAT,false,0,0);}
  gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);
  for(let k=0;k<5;k++){const loc=5+k;gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,80,k*16);gl.vertexAttribDivisor(loc,1);}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,p._ib);
  gl.bindVertexArray(null);
  if(p._res)p._res.vaos.push(v);
  p._iVao=v;return v;
 };
 const canMergeKey=k=>/^\/fleet\/|transit-stop|parked-bicycle|cafe-seating|streetlight|bulldozer|-decor\.glb/i.test(k||'');
 const ANIM_NODE_RE=/^(front|rear|wheel_|AD-32 \| (Rear frame|Bed hinge|Wheel )|barrel AD-32|piston AD-32|RC-05 \| (Front drum|Rear wheel|Steering fork)|blade_lift|roller_|sprocket_|EX-24 \| (Slew|Boom|Stick|Bucket))/i;
 const unionClipBox=draws=>{
  let lo0=Infinity,lo1=Infinity,lo2=Infinity,hi0=-Infinity,hi1=-Infinity,hi2=-Infinity,ok=false;
  for(const d of draws){const b=d.worldClipBox;if(!b)return null;ok=true;
   if(b.c[0]-b.e[0]<lo0)lo0=b.c[0]-b.e[0];if(b.c[1]-b.e[1]<lo1)lo1=b.c[1]-b.e[1];if(b.c[2]-b.e[2]<lo2)lo2=b.c[2]-b.e[2];
   if(b.c[0]+b.e[0]>hi0)hi0=b.c[0]+b.e[0];if(b.c[1]+b.e[1]>hi1)hi1=b.c[1]+b.e[1];if(b.c[2]+b.e[2]>hi2)hi2=b.c[2]+b.e[2];}
  return ok?{c:[(lo0+hi0)*.5,(lo1+hi1)*.5,(lo2+hi2)*.5],e:[(hi0-lo0)*.5,(hi1-lo1)*.5,(hi2-lo2)*.5]}:null;
 };
 const rebuildEnabledAssets=()=>{enabledAssets.length=0;for(const a of assetInstances.values()){if(a.enabled)enabledAssets.push(a);}visDirty=false;};
 const colorPool=[],opqSingles=[],transPool=[],instGroups=new Map(),instBatches=[],shadowSingles=[],shadowInstGroups=new Map();
 const ZERO_SEED=[0,0,0,0];
 const uniformNames=['uFarRimFeather','uFarRimBlueHour','uPitReceiver','uFinish','uAtlas','uFlight','uSceneFlight','uKind','uInstanced','uVehSh[0]','uVehSz[0]','uModel','uVP','uLightVP','uNormal','uEye','uSun','uBase','uEmissive','uMetal','uRough','uCutoff','uUnlit','uShadowTexel','uMap','uShadow','uAlphaMode','uInstSeed','uMRMap','uNormMap','uAOMap','uHasMR','uHasNorm','uHasAO','uNormScale','uAOStrength','uSunColor','uMoon','uMoonColor','uSkyTop','uSkyGround','uFogColor','uAmbient','uSunGain','uMoonGain','uFogNear','uFogFar','uFogStrength','uSpotCount','uShadows','uSpotPositions[0]','uSpotDirections[0]','uSpotColors[0]','uSpotParams[0]'];
 const getUniforms=(p,more=[])=>Object.fromEntries([...uniformNames,...more].map(name=>[name,gl.getUniformLocation(p,name)]));
 const kpcExt=gl.getExtension('KHR_parallel_shader_compile'),shaderTimings={},pendingGround=new Map();let _baseProg=null,flightShadowObj=null,pendingFlightShadow=null;const staticSh={prog:staticShadowShader,duLVP:gl.getUniformLocation(staticShadowShader,'uLVP'),duModel:gl.getUniformLocation(staticShadowShader,'uModel'),duInst:gl.getUniformLocation(staticShadowShader,'uInstanced'),cut:gl.getUniformLocation(staticShadowShader,'uCut'),leaf:gl.getUniformLocation(staticShadowShader,'uLeaf')};const ensureFlightShadow=()=>{if(flightShadowObj)return flightShadowObj;const p=pendingFlightShadow?finishProg(gl,pendingFlightShadow,shaderTimings):program(gl,DV,DF,'shadow:flight',shaderTimings);pendingFlightShadow=null;flightShadowObj={prog:p,duLVP:gl.getUniformLocation(p,'uLVP'),duModel:gl.getUniformLocation(p,'uModel'),duSFlight:gl.getUniformLocation(p,'uFlight'),duSKind:gl.getUniformLocation(p,'uKind'),duInst:gl.getUniformLocation(p,'uInstanced'),cut:gl.getUniformLocation(p,'uCut'),leaf:gl.getUniformLocation(p,'uLeaf')};return flightShadowObj;};
 const white=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,white);gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const maxShadowSize=Math.min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE)),shadow=gl.createTexture();let shadowSize=maxShadowSize;gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const fx=createFieldFX(gl,program,scatter);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('shadow framebuffer unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const cut=staticSh.cut,leaf=staticSh.leaf;
 let shadowDirty=true,lightVP,sun=norm([-0.54,-0.43,.74]),ratio=pixelRatio;
 let lighting={skyTop:[.40,.61,.77],skyHorizon:[.56,.69,.78],skyGround:[.28,.27,.25],ambient:.69,sunDirection:sun,sunColor:[1,.95,.79],sunGain:1,
   moonDirection:[0,0,1],moonColor:[.45,.64,1],moonGain:0,spotCount:0,spotPositions:new Float32Array(15),spotDirections:new Float32Array(15),spotColors:new Float32Array(15),spotParams:new Float32Array(20),
   fogColor:[.40,.54,.67],fogNear:160,fogFar:600,fogStrength:.4,shadowEnabled:true};
 const dotCityShaderKey=key=>typeof key==='string'&&(key.startsWith('v8-city/')||/^tools\/career-city-architecture-reference\/models\/(P09|B04|M01|O05)_near\.glb$/.test(key));
 const dotCitySeed=id=>{let h=2166136261>>>0;for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return [(h&1023)/1023,((h>>>10)&1023)/1023,((h>>>20)&1023)/1023,((h>>>8)&1023)/1023];};
 const prepared=new Map(),items=[],warnings=new Set(),assetInstances=new Map();let dynamicShadows=true,shadowTime=-Infinity;
 let skyline=null;
 let iblPrograms=null,activeIbl=null,iblRequest=null,iblError=null,iblGain=1;
 let activeGround=null,groundRequest=null,groundError=null,lastGroundRelease=null,lastGroundDraws=0;
 const groundPrograms=new Map();
 function artFinal(s,usingIbl){if(!usingIbl)return s;let out=s;
          if(out.includes('uRepeatM <= -40.5')){
            out=out
              .replace(/float uWaterMask=0\.;\s*/,'')
              .replace(/float cityGlassMask = 0\.;\s*/,'')
              .replace(/float cityFoliageMask = 0\.;\s*/,'')
              .replace(/if\s*\(uRepeatM\s*<=\s*-40\.5\s*&&\s*uRepeatM\s*>=\s*-56\.5\)\s*\{[\s\S]*?\}\s*else\s*if\s*\(uRepeatM\s*<\s*-1\.5\)\s*\{/,'if(uRepeatM < -1.5){')
              .replace(/if\(uRepeatM\s*>\s*-3\.5\)\s*\{([\s\S]*?)\}\s*else\s*\{[\s\S]*?\}\s*\}\s*else\s*if\(uRepeatM<0\.\)\{/,'$1}else if(uRepeatM<0.){')
              .replace(/if\(uWaterMask>0\.\s*&&\s*uSunGain>3\.\)\{[\s\S]*?(\/\/ Compress the toe of the daylight response)/,'$1');
          }
          const wm=out.includes('float uWaterMask=0.;')?'gWater=uWaterMask;':'gWater=0.;';return out
          .replace(/if\(uFinish>\.5\)\{preArt\(base\.rgb,n\);/,'if(uFinish>.5){'+wm+'preArt(base.rgb,n);')
          .replace(/float r=clamp\(([^,]+),0\.,1\.\),metal=clamp\(([^,]+),0\.,1\.\);/,'float r=clamp(gRough>=0.?gRough:$1,0.,1.),metal=clamp(gMetal>=0.?gMetal:$2,0.,1.);')
          .replace('vec3 lit=indirect*uIblGain*glbAO+','vec3 lit=indirect*uIblGain*glbAO*gAO+')
          .replace('vec3 lit=indirect*uIblGain+','vec3 lit=indirect*uIblGain*gAO+')
          .replace(/float beam=0\.;\s*for\(int i=0;i<7;i\+\+\)\{[\s\S]*?\}\s*float phase=[\s\S]*?lit=lit\*\(1\.-extinction\*\.48\)[^;]*;/,'float phase=.48+2.2*pow(max(dot(dir,uSun),0.),5.);float beam=mix(.42,1.,shade)*exp(-max(0.,uEye.z+dir.z*rangeM*.5)*.085);float extinction=1.-exp(-.00165*rangeM);lit=lit*(1.-extinction*.40)+extinction*(vec3(.074,.100,.138)+beam*(phase*.22)*vec3(.95,.78,.54));')
          .replace('col=max(col,vec3(0.));col=col/(1.+col);','col=max(col,vec3(0.));vec3 fc=col*.68;col=clamp((fc*(2.51*fc+.03))/(fc*(2.43*fc+.59)+.14),0.,1.);');}
 // Feather only the authored visual-only far terrain boundaries into the
 // matching IBL sky. Reuse macro fog's existing ray and cube sample.
 // Square atlas mode affects only its far base plane in aerial views;
 // preserve roads, vegetation, foreground, station/pit and survey optics.
 function rimFeatherFragment(code,usingIbl,macro){
   if(!usingIbl||!macro)return code;
   const decl='vec3 encodeSRGB(vec3 c)';
   const out='frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);';
   if(code.split(decl).length!==2||code.split(out).length!==2||!code.includes('vec3 fogSky=textureLod(uIblSpec,toIbl(ray),0.).rgb*uIblGain;'))throw Error('rim feather: shader contract changed');
   return code.replace(decl,'uniform float uFarRimFeather;uniform int uFarRimBlueHour;\n'+decl).replace(out,`if(uFarRimFeather>.5&&ray.z<=.025){
     float radial=length(vPos.xy-vec2(30.,60.));
     float edge=smoothstep(500.,850.,radial);
     if(uFarRimFeather>1.5){
       // The 8 square atlas base triangles stop at |X|/|Y|=520 m.
       // Fade only beyond 420 m, at their authored z=-.14; match the
       // existing rim's radial haze rather than overfade its green mid-ring.
       edge*=smoothstep(420.,518.,max(abs(vPos.x),abs(vPos.y)))*smoothstep(15.,35.,uEye.z);
       edge*=1.-step(.005,abs(vPos.z+.14));
     }
     edge*=1.-smoothstep(.015,.025,ray.z);
     vec3 skyLinear=max(fogSky,vec3(0.));skyLinear=skyLinear/(1.+skyLinear);
     if(uFarRimBlueHour==0)skyLinear=mix(skyLinear,vec3(.11,.51,.98),.24+.29*smoothstep(.02,.48,ray.z));
     col=mix(col,skyLinear,edge);
   }
   `+out);
 }
        function ensureGroundProgram(usingIbl,macro,opaqueOnly=false){
   const key=`${usingIbl}:${Boolean(macro)}:${Boolean(opaqueOnly)}`;if(groundPrograms.has(key))return groundPrograms.get(key);
   let f=usingIbl?sceneFragmentWithIbl(F):F;if(macro)f=macroFogFragment(f,usingIbl);
   let code=rimFeatherFragment(artFinal(groundDetailFragment(f,usingIbl),usingIbl),usingIbl,macro);if(usingIbl)code=code.replace('frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);','frag=vec4(gradeInline(encodeSRGB(col)),uAlphaMode==2?base.a:1.);');
   if(opaqueOnly){
     const alphaDiscard='if(uAlphaMode==1&&base.a<uCutoff)discard;';
     if(code.split(alphaDiscard).length!==2)throw Error('opaque depth pilot alpha contract changed');
     code=code.replace(alphaDiscard,'');
     if(/\bdiscard\b/.test(code))throw Error('opaque depth pilot cannot guarantee discard-free shader');
   }
   const scene=pendingGround.has(key)?finishProg(gl,pendingGround.get(key),shaderTimings):program(gl,V,code,'ground:'+key,shaderTimings);pendingGround.delete(key);
   const extra=usingIbl?['uIblSpec','uIblBrdf','uIblSH[0]','uIblMaxLod','uIblGain','uF0','uCoat','uCoatRough']:macro?['uMacroSkyHorizon','uMacroViewHeight']:[];
   const p={scene,uni:getUniforms(scene,[...extra,...GROUND_UNIFORMS])};groundPrograms.set(key,p);return p;
 }
 function tryOpaqueDepthProgram(usingIbl,macro){
   if(!opaqueDepthPilot||!usingIbl)return null;
   try{return ensureGroundProgram(usingIbl,macro,true);}catch(e){opaqueDepthPilot=false;console.warn('opaque-depth pilot disabled',e);return null;}
  }
  function disableGroundDetail(){
   groundRequest?.abort();groundRequest=null;
   if(activeGround){const count=activeGround.textures.size,gpuBytes=activeGround.gpuBytes;lastGroundRelease={textures:count,gpuBytes,allDeleted:activeGround.dispose()};activeGround=null;}
   for(const p of groundPrograms.values())gl.deleteProgram(p.scene);groundPrograms.clear();groundError=null;
 }
 async function setGroundDetail(url,{signal}={}){
   groundRequest?.abort();const req=new AbortController();groundRequest=req;groundError=null;if(signal?.aborted)req.abort();
   const relay=()=>req.abort();signal?.addEventListener('abort',relay,{once:true});let value=null;
   try{value=await loadGroundDetail(gl,url,{signal:req.signal});
       if(req.signal.aborted||groundRequest!==req){value.dispose();return false;}
       activeGround?.dispose();activeGround=value;return true;
   }catch(e){if(value)value.dispose();if(!req.signal.aborted&&groundRequest===req)groundError=String(e?.message||e);return false;}
   finally{signal?.removeEventListener('abort',relay);if(groundRequest===req)groundRequest=null;}
 }
 canvas.addEventListener('webglcontextlost',disableGroundDetail);
 const macroPrograms={scalar:null,ibl:null};let lastMacro=false,lastNear=0,lastFar=1200,lastDepthBits=0,lastShadowDraws=0,lastRelease=null;
 function ensureMacro(usingIbl){
  const key=usingIbl?'ibl':'scalar';if(macroPrograms[key])return macroPrograms[key];
  const fragment=macroFogFragment(usingIbl?sceneFragmentWithIbl(F):F,usingIbl);
  let mCode=rimFeatherFragment(artFinal(fragment,usingIbl),usingIbl,true);if(usingIbl)mCode=mCode.replace('frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);','frag=vec4(gradeInline(encodeSRGB(col)),uAlphaMode==2?base.a:1.);');const scene=program(gl,V,mCode);
  const extra=usingIbl?['uIblSpec','uIblBrdf','uIblSH[0]','uIblMaxLod','uIblGain','uF0','uCoat','uCoatRough']:['uMacroSkyHorizon','uMacroViewHeight'];
  return macroPrograms[key]={scene,uni:getUniforms(scene,extra)};
 }
 function releaseOwned(resources){
   for(const v of resources.vaos)gl.deleteVertexArray(v);
   for(const b of resources.buffers)gl.deleteBuffer(b);
   for(const t of resources.textures)gl.deleteTexture(t);
   return {vaos:resources.vaos.length,buffers:resources.buffers.length,textures:resources.textures.size,
    geometryBytes:resources.geometryBytes,textureBytes:resources.textureBytes,
    allDeleted:resources.vaos.every(v=>!gl.isVertexArray(v))&&resources.buffers.every(b=>!gl.isBuffer(b))&&[...resources.textures].every(t=>!gl.isTexture(t))};
 }
 function removeMacroAsset(id,key){
   const a=assetInstances.get(id),data=prepared.get(key);
   if(!a||!data||a.data!==data||!a.macroOnly||!data.transientMacro)throw Error('not a transient macro asset');
   if([...assetInstances.values()].some(x=>x!==a&&x.data===data))throw Error('cannot dispose shared asset');
   for(let i=items.length-1;i>=0;i--)if(items[i].assetId===id)items.splice(i,1);
   assetInstances.delete(id);visDirty=true;prepared.delete(key);lastRelease=releaseOwned(data.resources);return {...lastRelease};
 }

 function ensureIblPrograms(){
   if(iblPrograms)return iblPrograms;
   const sky=program(gl,SKYV,SKY_FRAGMENT_IBL,'sky:ibl',shaderTimings);
   const skyUni=Object.fromEntries(['uSpec','uDome','uUseDome','uBlueHour','uRight','uUp','uForward','uTanHalfFov','uAspect','uIblGain'].map(n=>[n,gl.getUniformLocation(sky,n)]));
   return iblPrograms={scene:null,sky,uni:null,skyUni};
 }
 function ensureIblScene(){
   const ip=ensureIblPrograms();if(ip.scene)return ip;
   ip.scene=program(gl,V,artFinal(sceneFragmentWithIbl(F),true).replace('frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);','frag=vec4(gradeInline(encodeSRGB(col)),uAlphaMode==2?base.a:1.);'),'ibl:scene',shaderTimings);
   ip.uni=getUniforms(ip.scene,['uIblSpec','uIblBrdf','uIblSH[0]','uIblMaxLod','uIblGain','uF0','uCoat','uCoatRough']);
   return ip;
 }
 function disableEnvironment(){
   iblRequest?.abort();iblRequest=null;activeIbl?.value.dispose();activeIbl=null;iblError=null;
 }
 async function setEnvironment(manifestUrl,key,{signal,gain=1,lightingFrame}={}){
   if(!allowIbl){iblError='IBL disabled by profile';return false;}
   if(key!=='day'&&key!=='blue-hour')throw Error('unsupported IBL sky key');
   if(!Number.isFinite(gain)||gain<0||gain>4)throw Error('bad IBL gain');
   iblRequest?.abort();const req=new AbortController();iblRequest=req;iblError=null;
   const relay=()=>req.abort();if(signal?.aborted)req.abort();else signal?.addEventListener('abort',relay,{once:true});
   let value=null;
   try{
     if(req.signal.aborted)return false;
     ensureIblPrograms();value=await loadIbl(gl,manifestUrl,key,{signal:req.signal});
     if(req.signal.aborted||iblRequest!==req){value.dispose();return false;}
     const gpuErr=gl.getError();if(gpuErr!==gl.NO_ERROR)throw Error('IBL GPU upload error '+gpuErr);
     // No RAF between lighting frame and environment commit; previous mode remains while loading.
     if(lightingFrame)setLighting(lightingFrame);
     const previous=activeIbl;activeIbl={key,value};iblGain=gain;previous?.value.dispose();value=null;
     return true;
   }catch(err){
     value?.dispose();
     if(!req.signal.aborted&&iblRequest===req){iblError=String(err?.message||err);warnings.add('IBL unavailable; scalar or prior sky retained');}
     return false;
   }finally{
     if(iblRequest===req)iblRequest=null;
     signal?.removeEventListener('abort',relay);
   }
 }
 canvas.addEventListener('webglcontextlost',disableEnvironment);
 let nearSun=null;const updateShadowMatrix=()=>{ // authored site: 260×200 m, broad shadow map; no per-frame regeneration.
 const center=nearSun||[30,60,8],lightEye=add(center,scale(sun,480));lightVP=mul(nearSun?ortho(-32,32,-32,32,260,420):ortho(-185,185,-185,185,140,820),lookAt(lightEye,center));};updateShadowMatrix();
 async function texture(glb,idx,cache,resources,linear=false){
  if(idx===undefined)return white;
  const t=glb.json.textures?.[idx],effective=glb.json.samplers?.[t?.sampler]||{};
  const rawKey=resources.transientMacro?JSON.stringify([t?.source,effective.wrapS??gl.REPEAT,effective.wrapT??gl.REPEAT,effective.minFilter??gl.LINEAR_MIPMAP_LINEAR,effective.magFilter??gl.LINEAR]):idx;const cacheKey=linear?"L:"+rawKey:rawKey;
  if(cache.has(cacheKey))return cache.get(cacheKey);
  const image=glb.json.images?.[t?.source],view=glb.json.bufferViews?.[image?.bufferView];if(!view||view.buffer!==0||!['image/png','image/jpeg','image/webp'].includes(image.mimeType)){warnings.add('unsupported image; base factor used');return white;}
  const bytes=new Uint8Array(glb.bin,view.byteOffset||0,view.byteLength),bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType}),{colorSpaceConversion:'none'});
  const tex=gl.createTexture(),sampler=glb.json.samplers?.[t.sampler]||{};resources.textures.add(tex);
  for(let w=bitmap.width,h=bitmap.height;;w=Math.max(1,w>>1),h=Math.max(1,h>>1)){resources.textureBytes+=w*h*4;if(w===1&&h===1)break;}
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,linear?gl.RGBA8:gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);bitmap.close();
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,sampler.wrapS??gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,sampler.wrapT??gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,sampler.minFilter??gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,sampler.magFilter??gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);{const ae=gl.getExtension("EXT_texture_filter_anisotropic")||gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");if(ae)gl.texParameterf(gl.TEXTURE_2D,ae.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ae.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1));}cache.set(cacheKey,tex);return tex;
 }
 async function prepare(key,glb,{materialOverrides=null,transientMacro=false,sourceSHA256=null}={}){
  const paletteSignature=JSON.stringify([materialOverrides,sourceSHA256]);
  if(prepared.has(key)){const old=prepared.get(key);if(old.paletteSignature!==paletteSignature||old.transientMacro!==transientMacro)throw Error('prepared asset contract changed');return old;}
  const resources={transientMacro,buffers:[],vaos:[],textures:new Set(),geometryBytes:0,textureBytes:0};
  try{
  const mats=[],textures=new Map();for(const m of [...(glb.json.materials||[]),defaultMaterial]){const p=m.pbrMetallicRoughness||{},info=p.baseColorTexture,tf=info?.extensions?.KHR_texture_transform||{},tex=await texture(glb,info?.index,textures,resources);const dotCity=dotCityShaderKey(key);
        const mrTex=dotCity?await texture(glb,p.metallicRoughnessTexture?.index,textures,resources,true):white;
        const normTex=dotCity?await texture(glb,m.normalTexture?.index,textures,resources,true):white;
        const aoTex=dotCity?await texture(glb,m.occlusionTexture?.index,textures,resources,true):white;
        if(!dotCity&&(m.normalTexture||m.occlusionTexture||p.metallicRoughnessTexture))warnings.add('normal/occlusion/metalness maps approximated by scalar material');
        mats.push({dotCity,mrTex,normTex,aoTex,hasMR:+(mrTex!==white),hasNorm:+(normTex!==white),hasAO:+(aoTex!==white),normScale:m.normalTexture?.scale??1,aoStrength:m.occlusionTexture?.strength??1,base:p.baseColorFactor||[1,1,1,1],metal:p.metallicFactor??1,rough:p.roughnessFactor??1,emissive:m.emissiveFactor||[0,0,0],unlit:+!!m.extensions?.KHR_materials_unlit,mode:m.alphaMode==='BLEND'?2:m.alphaMode==='MASK'?1:0,cutoff:m.alphaCutoff??.5,tex,uvSet:tf.texCoord??info?.texCoord??0,tf});
   const base=mats.at(-1),override=materialOverrides?.[m.name];base.base=paintedBase(key,sourceSHA256,m.name,base.base);if(m.name?.startsWith('Leaf ')){
     if(!textures.has('foliage')){
       const tex=gl.createTexture();const tile=branchTexture();
       gl.bindTexture(gl.TEXTURE_2D,tex);
       gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,tile);
       gl.generateMipmap(gl.TEXTURE_2D);
       textures.set('foliage',tex);resources.textures.add(tex);
       resources.textureBytes+=Math.ceil(tile.width*tile.height*16/3);
     }
     base.tex=textures.get('foliage');base.mode=1;base.cutoff=.35;
   }base.groundKey=key;base.groundSHA=sourceSHA256;base.groundMaterial=m.name;base.ibl=validatedIblMaterial(base,override,m.extensions);base.iblOverride=Boolean(override);
  }
  const out=[];for(const mesh of glb.json.meshes||[]){const prim=[];for(const p of mesh.primitives||[]){if((p.mode??4)!==4)throw Error('only triangle GLB primitives supported');
   const pos=accessor(glb,p.attributes.POSITION),count=pos.count;if(pos.n!==3)throw Error('POSITION must be VEC3');
   let idx=p.indices===undefined?Uint32Array.from({length:count},(_,i)=>i):accessor(glb,p.indices,{asFloat:false}).values;
   if(idx.length%3||idx.some(i=>i>=count))throw Error('bad triangle indices');
   const normal=p.attributes.NORMAL!==undefined?accessor(glb,p.attributes.NORMAL).values:makeNormals(pos.values,idx);
   if(normal.length!==count*3)throw Error('invalid normal accessor');
   const mat=mats[p.material??mats.length-1]||mats.at(-1),uvIndex=p.attributes['TEXCOORD_'+mat.uvSet];let uv=uvIndex!==undefined?accessor(glb,uvIndex).values:new Float32Array(count*2);
   if(uv.length!==count*2)throw Error('invalid UV accessor');
   const tf=mat.tf;if(tf.offset||tf.scale||tf.rotation){const sin=Math.sin(tf.rotation||0),cos=Math.cos(tf.rotation||0),os=tf.offset||[0,0],sc=tf.scale||[1,1];for(let i=0;i<uv.length;i+=2){const x=uv[i]*sc[0],y=uv[i+1]*sc[1];uv[i]=os[0]+x*cos-y*sin;uv[i+1]=os[1]+x*sin+y*cos;}}
   let color=new Float32Array(count*4).fill(1);if(p.attributes.COLOR_0!==undefined){const c=accessor(glb,p.attributes.COLOR_0);if(c.count!==count||![3,4].includes(c.n))throw Error('invalid vertex color');for(let i=0;i<count;i++)for(let j=0;j<c.n;j++)color[i*4+j]=c.values[i*c.n+j];}
   const matIdx=p.material??mats.length-1;
   const centers=/needle-b|amber-blocks|landscape-masterplan|hero-rooftops/i.test(key)?pivots(pos.values,idx):null;
   idx=compactRasterIndices(pos.values,idx,centers);
   const rawEntry={pos:pos.values,norm:normal,uv,col:color,idx,mat,matIdx,count,artName:glb.json.materials?.[p.material]?.name||''};
   if(canMergeKey(key)){prim.push({_raw:rawEntry});}
   else{
    const vao=gl.createVertexArray();resources.vaos.push(vao);gl.bindVertexArray(vao);
    const bufs=[];
    for(const [loc,values,size] of [[0,pos.values,3],[1,normal,3],[2,uv,2],[3,color,4]]){const b=attr(gl,loc,values,size);resources.buffers.push(b);resources.geometryBytes+=values.byteLength;bufs.push([loc,b,size]);}
    let pivotClipBox=null;
    if(centers){pivotClipBox=localBox(centers);resources.buffers.push(attr(gl,4,centers,3));resources.geometryBytes+=centers.byteLength;}
    const maxIndex=idx.reduce((a,b)=>Math.max(a,b),0),element=maxIndex<=65535?new Uint16Array(idx):idx,ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,element,gl.STATIC_DRAW);resources.buffers.push(ib);resources.geometryBytes+=element.byteLength;
    const center=[0,0,0];for(let i=0;i<count;i++)for(let j=0;j<3;j++)center[j]+=pos.values[i*3+j]/count;
    prim.push({artName:rawEntry.artName,vao,_bufs:bufs,_ib:ib,_res:resources,_tmplId:nextTmplId++,count:idx.length,type:element instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,mat,center,vertices:count,localClipBox:localBox(pos.values),pivotClipBox});
   }
  }out.push(prim);}
  const rawNodes=collectMeshes(glb);let finalNodes=rawNodes;
  if(canMergeKey(key)){
   const uploadPrim=(posV,normV,uvV,colV,idxV,mat,artName)=>{
    const vao=gl.createVertexArray();resources.vaos.push(vao);gl.bindVertexArray(vao);
    const bufs=[];
    for(const [loc,values,size] of [[0,posV,3],[1,normV,3],[2,uvV,2],[3,colV,4]]){const b=attr(gl,loc,values,size);resources.buffers.push(b);resources.geometryBytes+=values.byteLength;bufs.push([loc,b,size]);}
    const maxIndex=idxV.reduce((a,b)=>Math.max(a,b),0),element=maxIndex<=65535?new Uint16Array(idxV):new Uint32Array(idxV),ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,element,gl.STATIC_DRAW);resources.buffers.push(ib);resources.geometryBytes+=element.byteLength;
    const vCount=posV.length/3,center=[0,0,0];for(let i=0;i<vCount;i++)for(let j=0;j<3;j++)center[j]+=posV[i*3+j]/vCount;
    return {artName,vao,_bufs:bufs,_ib:ib,_res:resources,_tmplId:nextTmplId++,count:idxV.length,type:element instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,mat,center,vertices:vCount,localClipBox:localBox(posV)};
   };
   const hasAnimChain=n=>(n.chain||[]).some(c=>ANIM_NODE_RE.test(c?.name||''))||ANIM_NODE_RE.test(n.node||'');
   const staticBuckets=new Map(),keepNodes=[],uploadedRaw=new Map();
   for(const n of rawNodes){
    const prims=out[n.mesh]||[];
    if(hasAnimChain(n)){
     const uploaded=[];
     for(const [pi,p] of prims.entries()){
      const rk=`${n.mesh}:${pi}`;
      if(!uploadedRaw.has(rk)){const r=p._raw;uploadedRaw.set(rk,uploadPrim(r.pos,r.norm,r.uv,r.col,r.idx,r.mat,r.artName));}
      uploaded.push(uploadedRaw.get(rk));
     }
     out[n.mesh]=uploaded;keepNodes.push(n);
    }else{
     const nm=normalMatrix(n.matrix);
     for(const p of prims){
      const r=p._raw,bk=`${r.matIdx}|${r.mat.mode}|${r.mat.unlit}`;
      if(!staticBuckets.has(bk))staticBuckets.set(bk,{mat:r.mat,artName:r.artName,parts:[],vTot:0,iTot:0});
      const b=staticBuckets.get(bk);b.parts.push({r,m:n.matrix,nm});b.vTot+=r.count;b.iTot+=r.idx.length;
     }
    }
   }
   const mergedPrims=[];
   for(const b of staticBuckets.values()){
    const posV=new Float32Array(b.vTot*3),normV=new Float32Array(b.vTot*3),uvV=new Float32Array(b.vTot*2),colV=new Float32Array(b.vTot*4),idxV=new Uint32Array(b.iTot);
    let vo=0,io=0;
    for(const {r,m,nm} of b.parts){
     for(let i=0;i<r.count;i++){
      const s3=i*3,d3=(vo+i)*3;
      const px=r.pos[s3],py=r.pos[s3+1],pz=r.pos[s3+2];
      posV[d3]=m[0]*px+m[4]*py+m[8]*pz+m[12];posV[d3+1]=m[1]*px+m[5]*py+m[9]*pz+m[13];posV[d3+2]=m[2]*px+m[6]*py+m[10]*pz+m[14];
      const nx=r.norm[s3],ny=r.norm[s3+1],nz=r.norm[s3+2];
      let rx=nm[0]*nx+nm[3]*ny+nm[6]*nz,ry=nm[1]*nx+nm[4]*ny+nm[7]*nz,rz=nm[2]*nx+nm[5]*ny+nm[8]*nz;
      const rl=Math.hypot(rx,ry,rz)||1;normV[d3]=rx/rl;normV[d3+1]=ry/rl;normV[d3+2]=rz/rl;
      uvV[(vo+i)*2]=r.uv[i*2];uvV[(vo+i)*2+1]=r.uv[i*2+1];
      const c4=i*4,dc4=(vo+i)*4;colV[dc4]=r.col[c4];colV[dc4+1]=r.col[c4+1];colV[dc4+2]=r.col[c4+2];colV[dc4+3]=r.col[c4+3];
     }
     for(let j=0;j<r.idx.length;j++)idxV[io+j]=r.idx[j]+vo;
     vo+=r.count;io+=r.idx.length;
    }
    mergedPrims.push(uploadPrim(posV,normV,uvV,colV,idxV,b.mat,b.artName));
   }
   if(mergedPrims.length){
    const mIdx=out.length;out.push(mergedPrims);
    const idMat=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    keepNodes.push({mesh:mIdx,node:'__static_merged__',matrix:idMat,chain:[]});
   }
   finalNodes=keepNodes;
  }
  gl.bindVertexArray(null);const data={meshes:out,nodes:finalNodes,paletteSignature,transientMacro,resources,opticFile:key,opticSha:sourceSHA256};prepared.set(key,data);return data;
  }catch(err){gl.bindVertexArray(null);releaseOwned(resources);throw err;}
 }
 // CPU clipping: conservative world AABB reconstructed from actual POSITION and each current model matrix.
 function localBox(pos){
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let j=0;j<pos.length;j++){let v=pos[j],k=j%3;if(!Number.isFinite(v))return null;if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
   return lo.every(Number.isFinite)&&hi.every(Number.isFinite)?{c:lo.map((x,i)=>(x+hi[i])*.5),e:lo.map((x,i)=>(hi[i]-x)*.5)}:null;
 }
 function transformedBox(b,m){
   if(!b||m.some(v=>!Number.isFinite(v)))return null;const c=point(m,b.c),e=b.e;
   return {c,e:[0,1,2].map(k=>Math.abs(m[k])*e[0]+Math.abs(m[k+4])*e[1]+Math.abs(m[k+8])*e[2]+.025)};
 }
 // Skip a moving primitive only after every vertex has completed V/DV's
 // reverse-construction schedule (t >= .999 collapses to one point).
 // Bound the latest finish from real uploaded pivots and their model matrix.
 // The world AABB is inflated .025 m; .003 extra progress also covers Float32.
 // Never change instance visibility or use this for static/ray geometry.
 function collapsedAt(kind,pivotBox,model){
   const b=transformedBox(pivotBox,model);
   if(!b||!Number.isFinite(kind))return Infinity;
   const lo=b.c.map((v,i)=>v-b.e[i]),hi=b.c.map((v,i)=>v+b.e[i]);
   const clamp01=v=>Math.max(0,Math.min(1,v));
   const x=hi[0],z=lo[2];
   let end=0;
   if(kind===16)end=.47+.25;
   else if(kind===17)end=.58+.18;
   else if(kind===13)end=.58+.18;
   else if(kind===7)end=.48+.14*clamp01((x+85)/195)+.16;
   else if(kind===8)end=.50+.14*clamp01((x+80)/185)+.16;
   else if(kind>=11)end=.52+.14*clamp01((x+85)/195)+.16;
   else {
     // Mixed Amber/Main primitives must satisfy both possible schedules.
     if(lo[0]<34||hi[1]>88){
       const band=Math.min(z<4.15?0:1+Math.floor((z-4.15)/3.3),6);
       end=Math.max(end,.22+.34*(1-clamp01(band/10))+.24);
     }
     if(hi[0]>=34&&lo[1]<=88){
       const band=Math.floor(Math.max(0,Math.min(176,z))/4.2);
       // .015 is the maximum deterministic bay-wave delay.
       const offset=kind===2?0:kind===4?.048:.095;
       const duration=kind===2?.24:kind===4?.25:.27;
       end=Math.max(end,.40*(1-clamp01(band/41))+.015+offset+duration);
     }
   }
   return end>0?end+.003:Infinity;
 }
 function outsideBox(m,b){ // exact support function for an AABB and all 6 homogeneous clip planes
   if(!b)return false;
   for(let k=0;k<3;k++)for(let sign=-1;sign<=1;sign+=2){
    let x=m[3]+sign*m[k],y=m[7]+sign*m[k+4],z=m[11]+sign*m[k+8],t=m[15]+sign*m[k+12];
    let best=x*b.c[0]+y*b.c[1]+z*b.c[2]+t+Math.abs(x)*b.e[0]+Math.abs(y)*b.e[1]+Math.abs(z)*b.e[2];
    if(best<-1e-5)return true;
   }return false;
 }
 let cityBudgetOn=true,lastCityBudget={},lastColourItems=null;
 
 function instance(asset,data){
  const macroOnly=Boolean(asset.visualOnly&&asset.excludeFromSurveyRays&&asset.excludeFromShadowCastingNearSite);
  if(macroOnly!==data.transientMacro)throw Error('macro asset not prepared for dedicated ownership');
  const outer=place(asset),draws=[],a={id:asset.id,placement:{...asset},base:{...asset},draws,patches:{},dynamic:false,macroOnly,enabled:true,worldClipBox:null,data};
  for(const n of data.nodes){const matrix=mul(outer,n.matrix),normal=normalMatrix(matrix),prims=data.meshes[n.mesh];if(!prims)throw Error('invalid mesh index');
   for(const [primitive,p] of prims.entries()){const _pitRecv=/^(arrival\.(F08|F09|F10|F11)$|ext-inst-)/.test(asset.id)?2:((/^visual-(pit-retaining-and-two-run-access|lower-control-strut-reference|pile-centres-offsets-and-installation|as-built-piles-p01-hold-p02-logged|rbl-physical-mark-candidate)$/.test(asset.id)||/^front\.(F09|F10|F11)\.(pre|post)\.(pitWalls|f09-common-pit|F07|f07-access|F09|f09-w-prisms|f11-physical-piles|native-drill-montage)$/.test(asset.id))?1:0);const _rimKind=macroOnly?(asset.id==='forest-horizon'&&/^Stand[0-3]$/.test(p.artName)?1:(asset.id==='city.outer-ground-skirt'&&p.artName==='City / quarters atlas'?2:0)):0;const it={...p,finish:finish(asset.id,p.artName),motionKind:motionKind(asset.id,p.artName),moving:/^(tower\.|amber[.-]|landscape\.masterplan)/.test(asset.id),pitReceiver:_pitRecv,rimKind:_rimKind,opticMesh:n.mesh,opticPrimitive:primitive,model:matrix,normal,center:point(matrix,p.center),localCenter:p.center,worldClipBox:transformedBox(p.localClipBox,matrix),chain:n.chain,assetId:asset.id,node:n.node,enabled:true,macroOnly,instSeed:p.mat.dotCity?dotCitySeed(asset.id):null};it.motionCollapsedAt=it.moving?collapsedAt(it.motionKind,it.pivotClipBox,matrix):Infinity;draws.push(it);items.push(it);}
  }
  a.worldClipBox=unionClipBox(draws);a.hasMoving=draws.some(d=>d.moving);assetInstances.set(asset.id,a);visDirty=true;if(!macroOnly)shadowDirty=true;
 }
 function updateAssetTransform(id,{position,rotation,scale,nodePatches={}}={}){
   const a=assetInstances.get(id);if(!a)throw Error('unknown asset '+id);
   if(position&&(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)))throw Error('bad position');
   if(rotation&&(!Array.isArray(rotation)||rotation.length!==3||!rotation.every(Number.isFinite)))throw Error('bad rotation');
   if(scale&&(!Array.isArray(scale)||scale.length!==3||!scale.every(v=>Number.isFinite(v)&&v>0)))throw Error('bad scale');
   for(const [name,v] of Object.entries(nodePatches)){if(!v||typeof v!=='object')throw Error('bad node patch '+name);for(const [k,x] of Object.entries(v)){const len=k==='rotation'?4:k==='translation'||k==='scale'?3:0;if(!len||!Array.isArray(x)||x.length!==len||!x.every(Number.isFinite)||(k==='scale'&&x.some(t=>t<=0)))throw Error('bad '+k+' in '+name);}}
   a.placement={...a.placement,position:position?[...position]:a.placement.position,rotation:rotation?[...rotation]:a.placement.rotation,scale:scale?[...scale]:a.placement.scale};
   a.patches=nodePatches?{...nodePatches}:{};a.dynamic=true;
   const outer=place(a.placement),overrides=new Map(Object.entries(nodePatches));
   const nodeModels=new Map();
   for(const p of a.draws){
     let matrix=nodeModels.get(p.chain);if(!matrix){let m=outer;for(const n of p.chain)m=mul(m,overrides.has(n.name)?trs({...n.raw,...overrides.get(n.name)}):n.local);matrix=m;nodeModels.set(p.chain,matrix);}
     p.model=matrix;p.normal=normalMatrix(matrix);p.center=point(matrix,p.localCenter);p.worldClipBox=transformedBox(p.localClipBox,matrix);if(p.moving)p.motionCollapsedAt=collapsedAt(p.motionKind,p.pivotClipBox,matrix);
   }
   a.worldClipBox=unionClipBox(a.draws);
   if(dynamicShadows&&!a.macroOnly&&!id.startsWith('city-moving-')&&!id.startsWith('site-moving-'))shadowDirty=true;
 }
 function frozenF01Geometry(){
  const targetPlacements=[],draws=[],worldPresence={m3Visible:false,dlVisible:false,legacySightVisible:0,replacementMarkersVisible:0};
  for(const a of assetInstances.values()){
   if(a.id.startsWith('city-infill-')&&a.placement.visualOnly===true&&a.placement.excludeFromSurveyRays===true)continue;
   const shown=a.draws.some(p=>p.enabled);
   if(a.id==='m3-site')worldPresence.m3Visible=shown;
   if(a.id==='dl-site')worldPresence.dlVisible=shown;
   if(['sight-K2','sight-K3','sight-K4'].includes(a.id)&&shown)worldPresence.legacySightVisible++;
   if(a.placement.measurementTarget&&a.placement.targetId&&shown)worldPresence.replacementMarkersVisible++;
   if(a.macroOnly)continue; // authored far art-only assets are not survey optics.
   // Preserve the actual c21 station-view body and tap in the parent world. The instrument
   // cannot see its own housing; F02 body is inactive in F01. Legacy fixed sight-* are replaced.
   if(a.id==='m3-site'||a.id==='dl-site'||['sight-K2','sight-K3','sight-K4'].includes(a.id))continue;
   const city=Boolean(a.placement.cityKind),target=a.placement.measurementTarget? a.placement.targetId:null;
   // Exterior angular culling is not physical visibility. Native camera culls these itself.
   if(target&&a.draws.some(p=>p.enabled))targetPlacements.push({...a.placement,file:a.data.opticFile});
   for(const p of a.draws){
    if(!p.enabled&&!city)continue;
    draws.push({id:a.id,file:a.data.opticFile,sha:a.data.opticSha,node:p.node,mesh:p.opticMesh,primitive:p.opticPrimitive,matrix:[...p.model],targetId:target,
     material:{base:Array.from(p.mat.base),metal:p.mat.metal,rough:p.mat.rough,emissive:Array.from(p.mat.emissive),unlit:p.mat.unlit,mode:p.mat.mode,cutoff:p.mat.cutoff}});
   }
  }
  return {draws,targetPlacements,worldPresence,lights:{skyHorizon:Array.from(lighting.skyHorizon),skyGround:Array.from(lighting.skyGround),sunDirection:Array.from(lighting.sunDirection),sunColor:Array.from(lighting.sunColor)}};
 }
 function getAssetTransform(id){const a=assetInstances.get(id);if(!a)return null;return {position:[...a.placement.position],rotation:[...a.placement.rotation],nodePatches:JSON.parse(JSON.stringify(a.patches)),models:a.draws.map(p=>({node:p.node,matrix:[...p.model]}))};}
 function setDynamicAssets(ids){for(const id of ids){const a=assetInstances.get(id);if(!a)throw Error('unknown asset '+id);a.dynamic=true;}shadowDirty=true;}

 function drawShadow(){gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,shadowSize,shadowSize);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);const useFlightSh=flight>0,sh=useFlightSh?ensureFlightShadow():staticSh;gl.useProgram(sh.prog);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);
 gl.activeTexture(gl.TEXTURE0);gl.uniform1i(sh.leaf,0);gl.bindTexture(gl.TEXTURE_2D,white);
 if(visDirty)rebuildEnabledAssets();
 lastCityBudget.shadowSavedDraws=lastCityBudget.shadowSavedTris=0;lastCityBudget.flightCollapsedShadowDraws=lastCityBudget.flightCollapsedShadowTris=0;lastShadowDraws=0;
 shadowSingles.length=0;for(const arr of shadowInstGroups.values())arr.length=0;
 gl.uniformMatrix4fv(sh.duLVP,false,lightVP);
 for(const a of enabledAssets){
  if(a.macroOnly||(!dynamicShadows&&(a.id.startsWith('city-moving-')||a.id.startsWith('site-moving-'))))continue;
  if(cityBudgetOn&&!(flight>0&&a.hasMoving)&&a.worldClipBox&&outsideBox(lightVP,a.worldClipBox)){lastCityBudget.shadowSavedDraws+=a.draws.length;continue;}
  for(const p of a.draws){
   if(!p.enabled||p.mat.mode===2)continue;
   if(p.moving&&flight>0&&flight>=p.motionCollapsedAt){lastCityBudget.flightCollapsedShadowDraws++;lastCityBudget.flightCollapsedShadowTris+=p.count/3;continue;}
   if(cityBudgetOn&&!(flight>0&&p.moving)&&outsideBox(lightVP,p.worldClipBox)){lastCityBudget.shadowSavedDraws++;lastCityBudget.shadowSavedTris+=p.count/3;continue;}
   if(flight>0&&p.moving){shadowSingles.push(p);continue;}
   let b=shadowInstGroups.get(p._tmplId);if(!b){b=[];shadowInstGroups.set(p._tmplId,b);}b.push(p);
  }
 }
 const sBatches=[];let sTot=0;
 for(const b of shadowInstGroups.values()){
  const n=b.length;if(!n)continue;
  if(n===1){shadowSingles.push(b[0]);continue;}
  sBatches.push(b);sTot+=n;
 }
 if(sBatches.length){
  ensureInstCap(sTot);let sCur=0;
  for(const b of sBatches){
   const n=b.length;b._off=sCur;
   for(let i=0;i<n;i++){const o=(sCur+i)*20;instData.set(b[i].model,o);instData[o+16]=0;instData[o+17]=0;instData[o+18]=0;instData[o+19]=0;}
   sCur+=n;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);
  gl.bufferData(gl.ARRAY_BUFFER,instData.subarray(0,sTot*20),gl.STREAM_DRAW);
  gl.uniform1i(sh.duInst,1);
  for(const b of sBatches){
   const p0=b[0],n=b.length,bb=b._off*80;
   gl.uniform1i(sh.cut,p0.mat.mode===1?1:0);if(p0.mat.mode===1)gl.bindTexture(gl.TEXTURE_2D,p0.mat.tex);
   gl.bindVertexArray(getInstVao(p0));
   gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);
   gl.vertexAttribPointer(5,4,gl.FLOAT,false,80,bb);gl.vertexAttribPointer(6,4,gl.FLOAT,false,80,bb+16);gl.vertexAttribPointer(7,4,gl.FLOAT,false,80,bb+32);gl.vertexAttribPointer(8,4,gl.FLOAT,false,80,bb+48);gl.vertexAttribPointer(9,4,gl.FLOAT,false,80,bb+64);
   gl.drawElementsInstanced(gl.TRIANGLES,p0.count,p0.type,0,n);lastShadowDraws++;
  }
 }
 gl.uniform1i(sh.duInst,0);
 for(const p of shadowSingles){lastShadowDraws++;gl.uniform1i(sh.cut,p.mat.mode===1?1:0);if(p.mat.mode===1)gl.bindTexture(gl.TEXTURE_2D,p.mat.tex);gl.uniformMatrix4fv(sh.duModel,false,p.model);if(useFlightSh){gl.uniform1f(sh.duSFlight,p.moving?flight:0);gl.uniform1f(sh.duSKind,p.motionKind);}gl.bindVertexArray(p.vao);gl.drawElements(gl.TRIANGLES,p.count,p.type,0);}
 gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowDirty=false;shadowTime=performance.now();}
 function render(camera,{forceShadow=false,macroProfile=null}={}){
  if(tqExt){const dj=gl.getParameter(tqExt.GPU_DISJOINT_EXT);while(tqPending.length){const q=tqPending[0];if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))break;tqPending.shift();if(!dj)lastGpuMs=gl.getQueryParameter(q,gl.QUERY_RESULT)*1e-6;gl.deleteQuery(q);}}
  let _tq=null;if(tqExt&&tqPending.length<4){_tq=gl.createQuery();gl.beginQuery(tqExt.TIME_ELAPSED_EXT,_tq);}
  const macro=validateMacroProfile(macroProfile,camera);
  lastMacro=Boolean(macro);
  const w=Math.max(1,Math.floor(canvas.clientWidth*ratio)),h=Math.max(1,Math.floor(canvas.clientHeight*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const current=activeIbl,usingIbl=Boolean(current),groundProg=activeGround?ensureGroundProgram(usingIbl,macro):null,macroProg=(!groundProg&&macro)?ensureMacro(usingIbl):null,opaqueProg=groundProg?tryOpaqueDepthProgram(usingIbl,macro):null;const fallbackProg=(!groundProg&&!macroProg)?(usingIbl?ensureIblScene():getBaseProg()):null;let uni=(opaqueProg??groundProg??macroProg??fallbackProg).uni;lastGroundDraws=0;
  const pad=null;
  if(pad?.[0]!==nearSun?.[0]||pad?.[1]!==nearSun?.[1]){nearSun=pad;updateShadowMatrix();shadowTime=-Infinity;shadowDirty=true;}
  const near=camera.position[2]<4?.55:Math.max(.7,Math.min(7,Math.hypot(...sub(camera.position,camera.target))*.02));
  const minHorizontal=(camera.position[2]<4?49:62)*Math.PI/180;const fov=Math.min(105*Math.PI/180,Math.max((camera.fov||53)*Math.PI/180,2*Math.atan(Math.tan(minHorizontal/2)/(w/h))));
  const far=macro?macro.farClipM:1200;lastNear=near;lastFar=far;
  const view=lookAt(camera.position,camera.target),vp=mul(perspective(fov,w/h,near,far),view);globalThis.__shotVP=vp;
  if(lighting.shadowEnabled&&shadowDirty&&(forceShadow||shadowTime===-Infinity||performance.now()-shadowTime>=42))drawShadow();gl.viewport(0,0,w,h);gl.clearColor(.05,.06,.08,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(skyVAO);
  if(usingIbl){
    const sky=iblPrograms.skyUni;gl.useProgram(iblPrograms.sky);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,activeGround?.dome||white);
    gl.uniform1i(sky.uDome,4);gl.uniform1i(sky.uUseDome,current.key==='day'&&activeGround?.dome?1:0);
    gl.uniform1i(sky.uBlueHour,current.key==='blue-hour'?1:0);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,current.value.specular);gl.uniform1i(sky.uSpec,5);
    gl.uniform3fv(sky.uRight,[view[0],view[4],view[8]]);gl.uniform3fv(sky.uUp,[view[1],view[5],view[9]]);
    gl.uniform3fv(sky.uForward,[-view[2],-view[6],-view[10]]);gl.uniform1f(sky.uTanHalfFov,Math.tan(fov/2));gl.uniform1f(sky.uAspect,w/h);gl.uniform1f(sky.uIblGain,iblGain);
  }else{gl.useProgram(skyShader);gl.uniform3fv(skyTopLoc,lighting.skyTop);gl.uniform3fv(skyHorizonLoc,lighting.skyHorizon);}
  gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  skyline?.(vp,lighting.sunDirection[2]<.4);
  const bindFrameProgram=(program)=>{gl.useProgram(program);
  if(usingIbl){
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,current.value.specular);
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,current.value.brdf);
   gl.uniform1i(uni.uIblSpec,5);gl.uniform1i(uni.uIblBrdf,6);gl.uniform3fv(uni['uIblSH[0]'],current.value.irradianceSH);
   gl.uniform1f(uni.uIblMaxLod,current.value.maxLod);gl.uniform1f(uni.uIblGain,iblGain);gl.uniform1i(uni.uFarRimBlueHour,current.key==='blue-hour'?1:0);
  }
  gl.uniformMatrix4fv(uni.uVP,false,vp);gl.uniformMatrix4fv(uni.uLightVP,false,lightVP);gl.uniform3fv(uni.uEye,camera.position);gl.uniform3fv(uni.uSun,lighting.sunDirection);gl.uniform3fv(uni.uSunColor,lighting.sunColor);gl.uniform3fv(uni.uMoon,lighting.moonDirection);gl.uniform3fv(uni.uMoonColor,lighting.moonColor);gl.uniform3fv(uni.uSkyTop,lighting.skyTop);gl.uniform3fv(uni.uSkyGround,lighting.skyGround);gl.uniform3fv(uni.uFogColor,lighting.fogColor);
  lastF=-9;lastK=-9;lastFl=-9;gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,atlas);gl.uniform1i(uni.uAtlas,14);gl.activeTexture(gl.TEXTURE0);
  if(uni['uVehSh[0]'])gl.uniform4fv(uni['uVehSh[0]'],vehSh);if(uni['uVehSz[0]'])gl.uniform4fv(uni['uVehSz[0]'],vehSz);
  if(uni.uSceneFlight)gl.uniform1f(uni.uSceneFlight,flight);
  gl.uniform1f(uni.uAmbient,lighting.ambient);gl.uniform1f(uni.uSunGain,lighting.sunGain);gl.uniform1f(uni.uMoonGain,lighting.moonGain);gl.uniform1f(uni.uFogNear,macro?255.:lighting.fogNear);gl.uniform1f(uni.uFogFar,macro?1080.:lighting.fogFar);gl.uniform1f(uni.uFogStrength,macro ? .88 : lighting.fogStrength);
  if(macro&&!usingIbl){gl.uniform3fv(uni.uMacroSkyHorizon,lighting.skyHorizon);gl.uniform1f(uni.uMacroViewHeight,h);}
  gl.uniform1i(uni.uSpotCount,lighting.spotCount);gl.uniform1i(uni.uShadows,+lighting.shadowEnabled);gl.uniform3fv(uni['uSpotPositions[0]'],lighting.spotPositions);gl.uniform3fv(uni['uSpotDirections[0]'],lighting.spotDirections);gl.uniform3fv(uni['uSpotColors[0]'],lighting.spotColors);gl.uniform4fv(uni['uSpotParams[0]'],lighting.spotParams);gl.uniform1i(uni.uMap,0);gl.uniform1i(uni.uShadow,1);gl.uniform1f(uni.uShadowTexel,1/shadowSize);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadow);gl.activeTexture(gl.TEXTURE0);
  };bindFrameProgram((opaqueProg??groundProg??macroProg??fallbackProg).scene);
  let dotCityBound=false,groundBound=false,lastTex=null,lastVao=null,lastAlpha=-1,lastPitReceiver=-1,lastRimFeather=-1,lastMat=null;
  const resetMaterialBindings=()=>{
   dotCityBound=false;groundBound=false;lastTex=null;lastVao=null;lastAlpha=-1;lastPitReceiver=-1;lastRimFeather=-1;lastMat=null;
   if(groundProg){gl.uniform1i(uni.uGroundMap,7);gl.uniform4fv(uni.uGroundParams,[1,0,0,1]);activeGround.bind(uni,null,"",0);gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,white);gl.activeTexture(gl.TEXTURE0);gl.uniform1i(uni.uHasMR,0);gl.uniform1i(uni.uHasNorm,0);gl.uniform1i(uni.uHasAO,0);}
  };resetMaterialBindings();
  const bindMat=(p,isInst)=>{const m=usingIbl?p.mat.ibl:p.mat;
    const rimFeather=macro&&usingIbl&&p.rimKind?(p.rimKind===1?1:(camera.position[2]>15?2:0)):0;
    if(rimFeather!==lastRimFeather){gl.uniform1f(uni.uFarRimFeather,rimFeather);lastRimFeather=rimFeather;}
   if(groundProg&&p.mat.dotCity){
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,p.mat.mrTex||white);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,p.mat.normTex||white);
    gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,p.mat.aoTex||white);
    gl.uniform1i(uni.uMRMap,2);gl.uniform1i(uni.uNormMap,3);gl.uniform1i(uni.uAOMap,13);
    gl.uniform1i(uni.uHasMR,p.mat.hasMR);gl.uniform1i(uni.uHasNorm,p.mat.hasNorm);gl.uniform1i(uni.uHasAO,p.mat.hasAO);
    gl.uniform1f(uni.uNormScale,p.mat.normScale);gl.uniform1f(uni.uAOStrength,p.mat.aoStrength);
    if(!isInst)gl.uniform4fv(uni.uInstSeed,p.instSeed||ZERO_SEED);
    gl.activeTexture(gl.TEXTURE0);dotCityBound=true;
   }else if(groundProg&&dotCityBound){gl.uniform1i(uni.uHasMR,0);gl.uniform1i(uni.uHasNorm,0);gl.uniform1i(uni.uHasAO,0);dotCityBound=false;}
   if(groundProg){let opt=p._gOpt;if(opt===undefined){opt=p._gOpt=groundSelection(p.mat.groundKey,p.mat.groundSHA,p.mat.groundMaterial,p.node);}const map=opt&&activeGround.textures.get(opt.name);
    if(map){gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,map.texture);gl.activeTexture(gl.TEXTURE0);activeGround.bind(uni,opt,p.mat.groundMaterial,assetInstances.get("vis-dumptruck")?.placement.position[0]??27);gl.uniform4fv(uni.uGroundParams,[map.tileM,opt.strength,opt.rough,opt.tone]);gl.uniform3fv(uni.uGroundMean,map.mean??[1,1,1]);groundBound=true;lastGroundDraws++;}
    else if(groundBound){gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,white);gl.activeTexture(gl.TEXTURE0);activeGround.bind(uni,null,"",0);gl.uniform4fv(uni.uGroundParams,[1,0,0,1]);groundBound=false;}
   }
   const pitReceiver=p.pitReceiver||0;
   if(pitReceiver!==lastPitReceiver){gl.uniform1f(uni.uPitReceiver,pitReceiver);lastPitReceiver=pitReceiver;}
   const nf=atlas?p.finish:0,nk=p.motionKind,nfl=p.moving?flight:0;
   if(nf!==lastF){gl.uniform1f(uni.uFinish,nf);lastF=nf;}
   if(nk!==lastK){gl.uniform1f(uni.uKind,nk);lastK=nk;}
   if(nfl!==lastFl){gl.uniform1f(uni.uFlight,nfl);lastFl=nfl;}
   if(m!==lastMat){
    lastMat=m;
    if(usingIbl){gl.uniform1f(uni.uF0,m.f0);gl.uniform1f(uni.uCoat,m.coat);gl.uniform1f(uni.uCoatRough,m.coatRough);}
    gl.uniform4fv(uni.uBase,m.base);gl.uniform3fv(uni.uEmissive,m.emissive);gl.uniform1f(uni.uMetal,m.metal);gl.uniform1f(uni.uRough,m.rough);gl.uniform1f(uni.uCutoff,m.cutoff);gl.uniform1f(uni.uUnlit,m.unlit);
    if(m.mode!==lastAlpha){gl.uniform1i(uni.uAlphaMode,m.mode);lastAlpha=m.mode;}
    if(m.tex!==lastTex){gl.bindTexture(gl.TEXTURE_2D,m.tex);lastTex=m.tex;}
   }
  };
  const draw=p=>{bindMat(p,false);if(p.vao!==lastVao){gl.bindVertexArray(p.vao);lastVao=p.vao;}gl.uniformMatrix4fv(uni.uModel,false,p.model);gl.uniformMatrix3fv(uni.uNormal,false,p.normal);gl.drawElements(gl.TRIANGLES,p.count,p.type,0);lastActualDraws++;};
  if(visDirty)rebuildEnabledAssets();
  colorPool.length=0;opqSingles.length=0;transPool.length=0;instBatches.length=0;
  for(const arr of instGroups.values())arr.length=0;
  lastCityBudget.colorSavedDraws=lastCityBudget.colorSavedTris=0;lastCityBudget.flightCollapsedColorDraws=lastCityBudget.flightCollapsedColorTris=0;lastActualDraws=0;lastInstBatches=0;
  const cx=camera.position[0],cy=camera.position[1],cz=camera.position[2];
  for(const a of enabledAssets){
   if(a.macroOnly&&!macro)continue;
   if(cityBudgetOn&&!(flight>0&&a.hasMoving)&&a.worldClipBox&&outsideBox(vp,a.worldClipBox)){lastCityBudget.colorSavedDraws+=a.draws.length;continue;}
   for(const p of a.draws){
    if(!p.enabled)continue;
    if(p.moving&&flight>0&&flight>=p.motionCollapsedAt){lastCityBudget.flightCollapsedColorDraws++;lastCityBudget.flightCollapsedColorTris+=p.count/3;continue;}
    if(cityBudgetOn&&!(flight>0&&p.moving)&&outsideBox(vp,p.worldClipBox)){lastCityBudget.colorSavedDraws++;lastCityBudget.colorSavedTris+=p.count/3;continue;}
    colorPool.push(p);
    if(p.mat.mode===2){const dx=p.center[0]-cx,dy=p.center[1]-cy,dz=p.center[2]-cz;p._d=dx*dx+dy*dy+dz*dz;transPool.push(p);continue;}
    let hasGMap=false;
    if(groundProg){let opt=p._gOpt;if(opt===undefined){opt=p._gOpt=groundSelection(p.mat.groundKey,p.mat.groundSHA,p.mat.groundMaterial,p.node);}hasGMap=Boolean(opt&&activeGround.textures.get(opt.name));}
    if(!p.moving&&!hasGMap&&p._tmplId){
     let b=instGroups.get(p._tmplId);if(!b){b=[];instGroups.set(p._tmplId,b);}b.push(p);
    }else{const dx=p.center[0]-cx,dy=p.center[1]-cy,dz=p.center[2]-cz;p._d=dx*dx+dy*dy+dz*dz;opqSingles.push(p);}
   }
  }
  for(const b of instGroups.values()){
   const n=b.length;if(!n)continue;
   if(n===1){const p=b[0],dx=p.center[0]-cx,dy=p.center[1]-cy,dz=p.center[2]-cz;p._d=dx*dx+dy*dy+dz*dz;opqSingles.push(p);continue;}
   let minD=Infinity;for(let i=0;i<n;i++){const c=b[i].center,dx=c[0]-cx,dy=c[1]-cy,dz=c[2]-cz,d=dx*dx+dy*dy+dz*dz;if(d<minD)minD=d;}
   b._d=minD;instBatches.push(b);
  }
  instBatches.sort((a,b)=>a[0].mat.mode-b[0].mat.mode||a._d-b._d);
  opqSingles.sort((a,b)=>a.mat.mode-b.mat.mode||a._d-b._d);
  lastColourItems=colorPool;
  gl.disable(gl.BLEND);gl.depthMask(true);
  if(instBatches.length){
   let totInst=0;for(const b of instBatches)totInst+=b.length;
   ensureInstCap(totInst);let cur=0;
   for(const b of instBatches){
    const n=b.length;b._off=cur;
    for(let i=0;i<n;i++){const p=b[i],o=(cur+i)*20;instData.set(p.model,o);const sd=p.instSeed||ZERO_SEED;instData[o+16]=sd[0];instData[o+17]=sd[1];instData[o+18]=sd[2];instData[o+19]=sd[3];}
    cur+=n;
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);
   gl.bufferData(gl.ARRAY_BUFFER,instData.subarray(0,totInst*20),gl.STREAM_DRAW);
   gl.uniform1i(uni.uInstanced,1);
   for(const b of instBatches){
    if(b[0].mat.mode!==0)continue;
    const n=b.length,p0=b[0],bb=b._off*80;
    bindMat(p0,true);
    const iv=getInstVao(p0);if(iv!==lastVao){gl.bindVertexArray(iv);lastVao=iv;}
    gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);
    gl.vertexAttribPointer(5,4,gl.FLOAT,false,80,bb);gl.vertexAttribPointer(6,4,gl.FLOAT,false,80,bb+16);gl.vertexAttribPointer(7,4,gl.FLOAT,false,80,bb+32);gl.vertexAttribPointer(8,4,gl.FLOAT,false,80,bb+48);gl.vertexAttribPointer(9,4,gl.FLOAT,false,80,bb+64);
    gl.drawElementsInstanced(gl.TRIANGLES,p0.count,p0.type,0,n);lastActualDraws++;lastInstBatches++;
   }
  }
  gl.uniform1i(uni.uInstanced,0);
  for(const p of opqSingles)if(p.mat.mode===0)draw(p);
  if(opaqueProg){
    uni=groundProg.uni;bindFrameProgram(groundProg.scene);resetMaterialBindings();
  }
  if(instBatches.length){
   gl.uniform1i(uni.uInstanced,1);
   for(const b of instBatches){
    if(b[0].mat.mode!==1)continue;
    const n=b.length,p0=b[0],bb=b._off*80;
    bindMat(p0,true);
    const iv=getInstVao(p0);if(iv!==lastVao){gl.bindVertexArray(iv);lastVao=iv;}
    gl.bindBuffer(gl.ARRAY_BUFFER,instBuf);
    gl.vertexAttribPointer(5,4,gl.FLOAT,false,80,bb);gl.vertexAttribPointer(6,4,gl.FLOAT,false,80,bb+16);gl.vertexAttribPointer(7,4,gl.FLOAT,false,80,bb+32);gl.vertexAttribPointer(8,4,gl.FLOAT,false,80,bb+48);gl.vertexAttribPointer(9,4,gl.FLOAT,false,80,bb+64);
    gl.drawElementsInstanced(gl.TRIANGLES,p0.count,p0.type,0,n);lastActualDraws++;lastInstBatches++;
   }
  }
  gl.uniform1i(uni.uInstanced,0);
  for(const p of opqSingles)if(p.mat.mode===1)draw(p);
  transPool.sort((a,b)=>b._d-a._d);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);for(const p of transPool)draw(p);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  if(groundProg){gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);}
  if(usingIbl){gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,null);gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);}
  fx.frame(w,h,vp,lightVP,sun,shadow,lighting.shadowEnabled,assetInstances.get('vis-dumptruck')?.placement.position,ratio<=.81||w<700,camera.position,usingIbl);
  if(!lastDepthBits)lastDepthBits=gl.getParameter(gl.DEPTH_BITS);if(_tq){gl.endQuery(tqExt.TIME_ELAPSED_EXT);tqPending.push(_tq);}
 }
 function setLighting(frame){
   if(!frame||!Number.isInteger(frame.spotCount)||frame.spotCount<0||frame.spotCount>5)throw Error('invalid light rig');
   const direction=frame.sunDirection;if(direction.length!==3||!Array.from(direction).every(Number.isFinite))throw Error('bad sun direction');
   const expected=frame.shadowEnabled?Math.min(maxShadowSize,frame.shadowSize??1024):1;if(!Number.isInteger(expected)||expected<1)throw Error('invalid shadow budget');
   const wasShadow=lighting.shadowEnabled;const changed=Array.from(direction).some((x,i)=>Math.abs(x-sun[i])>.0001);
   if(shadowSize!==expected){
    shadowSize=expected;gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);shadowDirty=true;shadowTime=-Infinity;
   }
   lighting=frame;if(changed){sun=Array.from(direction);updateShadowMatrix();}
   if(changed||wasShadow!==frame.shadowEnabled){shadowDirty=true;shadowTime=-Infinity;}
 }
 return {async loadSkyline(){skyline=await makeSkyline(gl,program);return true},async loadArt(){atlas=await surfaceAtlas(gl)},kickBootProgram(macro=true){const key=`true:${Boolean(macro)}:false`;if(groundPrograms.has(key)||pendingGround.has(key))return;let f=sceneFragmentWithIbl(F);if(macro)f=macroFogFragment(f,true);pendingGround.set(key,startProg(gl,V,rimFeatherFragment(artFinal(groundDetailFragment(f,true),true),true,macro).replace('frag=vec4(clamp(encodeSRGB(col),0.,1.),uAlphaMode==2?base.a:1.);','frag=vec4(gradeInline(encodeSRGB(col)),uAlphaMode==2?base.a:1.);'),'ground:'+key));},kickDeferredPrograms(){if(!flightShadowObj&&!pendingFlightShadow)pendingFlightShadow=startProg(gl,DV,DF,'shadow:flight');},getBootShaderTimings(){return {kpcAvailable:Boolean(kpcExt),timings:{...shaderTimings}};},setFlight(k){const v=Math.max(0,Number(k)||0);if((flight===0)!==(v===0)||(v>0&&Math.abs(v-lastShadowFlight)>=0.0025)){shadowDirty=true;lastShadowFlight=v;}else if(v===0){lastShadowFlight=-1;}flight=v},setVehicleShadows(sh,sz){if(sh)vehSh.set(sh);if(sz)vehSz.set(sz);},getLastGpuMs(){return lastGpuMs;},hasGpuTimer(){return Boolean(tqExt);},prewarmPrograms(){ensureGroundProgram(Boolean(activeIbl),true);tryOpaqueDepthProgram(Boolean(activeIbl),true);},setCityBudgetEnabled(v){cityBudgetOn=Boolean(v);shadowDirty=true;shadowTime=-Infinity;},prepare,instance,removeMacroAsset,render,setLighting,setEnvironment,disableEnvironment,setGroundDetail,disableGroundDetail,updateAssetTransform,getAssetTransform,frozenF01Geometry,setDynamicAssets,setDynamicShadows(on){const v=Boolean(on);if(v!==dynamicShadows){dynamicShadows=v;shadowDirty=true;shadowTime=-Infinity;}},readPixels(){const bytes=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;},setPixelRatio(v){ratio=Math.max(.45,Math.min(maxPixelRatio,v));},setShadowSize(sz){const next=lighting.shadowEnabled?Math.min(maxShadowSize,Math.max(512,Math.round(sz))):1;if(next!==shadowSize){shadowSize=next;gl.bindTexture(gl.TEXTURE_2D,shadow);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);shadowDirty=true;shadowTime=-Infinity;}},setAssetVisible(id,value){const v=Boolean(value),a=assetInstances.get(id);if(!a)return;let changed=false;if(a.enabled!==v){a.enabled=v;changed=true;}for(const p of a.draws)if(p.enabled!==v){p.enabled=v;changed=true;}if(changed){visDirty=true;if(!a.macroOnly&&!(flight>0&&/^(tower\.|amber[.-]|landscape\.masterplan)/.test(id)))shadowDirty=true;}},
  setNodeVisible(assetId,nodePrefix,value){if(typeof nodePrefix!=='string'||!nodePrefix)throw Error('node prefix required');const a=assetInstances.get(assetId);if(!a)return 0;const v=Boolean(value);let n=0,anyOn=false;for(const p of a.draws){if(p.node.startsWith(nodePrefix)){p.enabled=v;n++;}if(p.enabled)anyOn=true;}a.enabled=anyOn;visDirty=true;shadowDirty=true;return n;},
  diagnostics(){const rendered=lastColourItems??items.filter(i=>i.enabled&&(!i.macroOnly||lastMacro)),forest=[...prepared.values()].filter(x=>x.transientMacro);
    return {fieldFX:{...fx.stats},cityBudget:{...lastCityBudget,enabled:cityBudgetOn,assetGpuBytes:[...prepared.values()].reduce((s,p)=>s+p.resources.geometryBytes+p.resources.textureBytes,0),textureGpuBytes:[...prepared.values()].reduce((s,p)=>s+p.resources.textureBytes,0)},groundDetail:activeGround?{networkBytes:activeGround.loadedBytes,gpuBytes:activeGround.gpuBytes,draws:lastGroundDraws}:null,groundError,lastGroundRelease,drawCalls:lastActualDraws||rendered.length,logicalPrimitives:rendered.length,instancedBatches:lastInstBatches,triangles:rendered.reduce((s,p)=>s+p.count/3,0),uniqueGLBs:prepared.size,warnings:[...warnings],gpuError:gl.getError(),shadowSize:lighting.shadowEnabled?shadowSize:0,
      ibl:activeIbl?activeIbl.key:'scalar',iblGpuBytes:activeIbl?.value.gpuBytes??0,iblLoading:Boolean(iblRequest),iblError,iblOverrideDraws:activeIbl?rendered.filter(i=>i.mat.iblOverride).length:0,
      macro:lastMacro,nearClipM:lastNear,farClipM:lastFar,depthBits:lastDepthBits,shadowDrawsLastPass:lighting.shadowEnabled?lastShadowDraws:0,
      shadowExcludedMacroDraws:rendered.filter(i=>i.macroOnly).length,forestDraws:rendered.filter(i=>i.macroOnly).length,
      forestGeometryBytes:forest.reduce((n,x)=>n+x.resources.geometryBytes,0),forestTextureBytes:forest.reduce((n,x)=>n+x.resources.textureBytes,0),
      forestTextures:forest.reduce((n,x)=>n+x.resources.textures.size,0),forestPrepared:forest.length,lastRelease};}};
}
