// E03 scoped fence and Focus optics quality v1
import {e03FinishKind,e03NativeFinishBlock} from './e03-material-quality.mjs';
// GeoLab E03 ground quality scope
import {e03NativeGroundSelection,bindE03Ground,E03_SOIL_GLSL} from '../../ec/quality/e03-ground-context.mjs';
// E02 scoped gallery and Nikon optical quality v1
import {e02FinishKind,e02NativeFinishBlock} from './e02-material-quality.mjs';
// GeoLab E02 ground quality scope
import {e02NativeGroundSelection,bindE02Ground,E02_SOIL_GLSL} from '../../ec/quality/e02-ground-context.mjs';
// E01 scoped material and contact quality v1
import {e01FinishKind,e01NativeFinishBlock} from './e01-material-quality.mjs';
// GeoLab E01 ground quality scope
import {e01NativeGroundSelection,bindE01Ground,E01_SOIL_GLSL} from '../../ec/quality/e01-ground-context.mjs';
import * as base from '../career-unified-ground-lookdev/ground-detail.mjs'
import {cityCategory,CITY_PBR_VARS_GLSL,CITY_PBR_MATERIAL_GLSL,cityLightGLSL} from './city-pbr.mjs'
const dotCityShaderKey=key=>typeof key==='string'&&key.startsWith('v8-city/');
import {finish as fleetFinish,material,finishLight} from './fleet-finish.mjs'
export function groundSelection(key,sha,mat,node){
  const e03Finish=e03FinishKind(key,mat);if(e03Finish)return {e03Finish};
  const e02Finish=e02FinishKind(key,mat);if(e02Finish)return {e02Finish};
  const e01Finish=e01FinishKind(key,mat);if(e01Finish)return {e01Finish};
  const e03GroundOpt=e03NativeGroundSelection(key,sha,mat);if(e03GroundOpt)return e03GroundOpt;
  const e02GroundOpt=e02NativeGroundSelection(key,sha,mat);if(e02GroundOpt)return e02GroundOpt;
  const e01GroundOpt=e01NativeGroundSelection(key,sha,mat);if(e01GroundOpt)return e01GroundOpt;
  if(dotCityShaderKey(key)){const city=cityCategory(key,mat);if(city!==null)return {city};}
  if(key.startsWith('fleet/'))return {fleet: fleetFinish(mat)}
  if(/Structure interior|Base stone|concrete|бетон/i.test(mat) ||
    (/mineral/i.test(mat) && /precast_ring|ring_stack|road_barrier/.test(key)))
    return {name:'concrete',strength:.88,rough:.7,tone:.76}
  if(/Field_(sand|timber|roof|clad)/.test(mat))return {name:'concrete',strength:.57,rough:.36,tone:.88}
  if(mat==='Field_track')return {name:'earth',strength:.98,rough:.62,tone:.84}
  if(/^Field_(gravel|clay|cut|wet)$/.test(mat))return {name:mat==='Field_wet'?'mud':'earth',strength:.97,rough:.59,tone:mat==='Field_cut'?.71:1}
  if(/rebar|steel|metal/i.test(mat))return {name:'concrete',strength:.28,rough:.18,tone:.94}
  if(/Field_pavers|barrier|cement|precast|ring|formwork/i.test(mat))return {name:'concrete',strength:.85,rough:.56,tone:.94}
  const original=base.groundSelection(key,sha,mat,node)
  if(original)return original
  return null
}
const maps=['uSoil','uMicro','uOrm']
export const GROUND_UNIFORMS=['uE03GroundKind','uE02GroundKind','uE01GroundKind',...base.GROUND_UNIFORMS,...maps,'uE03Finish','uE02Finish','uE01Finish','uReflection','uClay','uLoamN','uRepeatM','uTruckX']
export function groundDetailFragment(source,ibl){
  return base.groundDetailFragment(source,ibl)
    .replace('uniform sampler2D uGroundMap;', 'uniform mat4 uLightVP;uniform sampler2D uGroundMap,uSoil,uMicro,uOrm,uClay,uLoamN,uReflection;uniform int uE03GroundKind;uniform int uE02GroundKind;uniform int uE01GroundKind;uniform float uE03Finish;uniform float uE02Finish;uniform float uE01Finish;uniform float uRepeatM,uTruckX;')
    .replace('vec3 col=mix(lit,',`
      if(uWaterMask>0. && uSunGain>3.){
        float grazing=pow(1.-clamp(dot(view,n),0.,1.),4.);
        vec3 reflected=reflect(-view,n);
        vec2 st=vec2(atan(reflected.y,reflected.x)*.15915494+.24,.5-asin(clamp(reflected.z,-1.,1.))*.31830989);
        vec3 clouds=textureLod(uReflection,st,1.8).rgb;
        float sediment=texture(uSoil,vPos.xy*.67).g;
        lit=mix(lit*.48+vec3(.078,.039,.017)*sediment,clouds,uWaterMask*(.14+.52*grazing));
      }
      ${ibl?cityLightGLSL(true):cityLightGLSL(false).replace('uIblGain > 0. ? uIblGain * 1.15 : 1.','1.')}
      ${finishLight}\n      // Compress the toe of the daylight response without crushing night work lights.
      if(uSunGain>3.)lit=max(vec3(.0),lit*1.10-vec3(.014,.012,.009));
      // Integrate light to the visible surface using the live sun shadow map.
      if(uSunGain>1. && uShadows==1 && uUnlit<.5){
        float len=max(.01,length(vPos-uEye));
        vec3 dir=(vPos-uEye)/len;
        float rangeM=min(len,74.);
        vec3 start=(uLightVP*vec4(uEye,1.)).xyz*.5+.5;
        vec3 stepL=(uLightVP*vec4(dir*rangeM,0.)).xyz*.5;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        float beam=0.;
        for(int i=0;i<7;i++){
          float t=(float(i)+jitter)/7.;
          vec3 q=start+stepL*t;
          float sunlit=1.;
          if(all(greaterThan(q,vec3(0.))) && all(lessThan(q,vec3(1.))))
            sunlit=step(q.z-.0004,textureLod(uShadow,q.xy,0.).r);
          beam+=sunlit*exp(-max(0.,uEye.z+dir.z*t*rangeM)*.115);
        }
        float phase=.48+2.6*pow(max(dot(dir,uSun),0.),6.);
        float extinction=1.-exp(-.00195*rangeM);
        lit=lit*(1.-extinction*.48)+extinction*(vec3(.078,.104,.141)+beam*(phase/7.)*vec3(.95,.777,.529));
      }
      vec3 col=mix(lit,`)
    .replace('float r=clamp(groundRough,0.,1.),metal=clamp(uMetal,0.,1.);','float r=clamp(groundRough,0.,1.),metal=clamp(cityMetal,0.,1.);')
    .replace('vec3 lit=indirect*uIblGain+','vec3 lit=indirect*uIblGain*glbAO+')
    .replace('float nd=',`
    float uWaterMask=0.;
    ${CITY_PBR_VARS_GLSL}
    ${CITY_PBR_MATERIAL_GLSL}
    ${material} if(uRepeatM < -7.5){
      // Soft folds, boot-height dust and bright retroreflective yarn.
      vec2 uv=vec2(vLocal.x+.74*vLocal.z,vLocal.y);
      vec2 weave=texture(uMicro,uv*4.).rg-.5;
      float folds=sin(uv.y*84.+sin(uv.x*33.)*1.6+weave.x);
      float dirt=1.-smoothstep(.07,.41,uv.y+weave.y*.13);
      float sheen=pow(max(dot(n,normalize(uEye-vPos)),0.),6.);
      base.rgb*=.87+.095*folds+.25*weave.x;
      base.rgb=mix(base.rgb,vec3(.118,.069,.032),.54*dirt);
      groundRough=.83;
      if(uRepeatM< -8.5){base.rgb*=1.22+sheen*.88;groundRough=.35;}
      n=normalize(n+vec3(weave.x,folds*.45,weave.y)*.13);
    }else if(uRepeatM < -6.5){
      vec4 leaves=texture(uMap,vUV);
      vec2 uv=vPos.xy+vPos.z*vec2(.72,.49);
      vec3 speckle=texture(uMicro,uv*.42).rgb;
      float variation=texture(uSoil,uv*.28).g;
      float tips=smoothstep(.04,.31,variation+.31*(speckle.r-.5));
      float exposure=clamp(.65+n.z*.38+.12*sin(vPos.z*2.7),.28,1.);
      base.rgb=mix(base.rgb*.52,vec3(.151,.236,.038),tips*.79)*exposure;
      base.rgb*=(.48+speckle.g*.62)*(.48+leaves.g);
      base.rgb+=vec3(.039,.068,.011)*leaves.g;
      n=normalize(n*.52+vec3(0.,0.,.75));
      n=normalize(n+(speckle-.5)*.81);
      groundRough=.87;
    }else if(uRepeatM < -5.5){
      vec2 uv=vec2(vPos.x+vPos.y,vPos.z*.18);
      base.rgb*=.5+texture(uSoil,uv*1.3).g*2.7;
    }else if(uRepeatM < -4.5){
      vec2 uv=vPos.xy;
      vec2 ripple=texture(uMicro,uv*vec2(.51,1.82)).rg-.5;
      float silt=texture(uSoil,uv*.51).g;
      ripple+=.38*(texture(uMicro,uv.yx*vec2(3.2,1.17)).gr-.5);
      float depth=1.-smoothstep(.66,1.,length((uv-(uv.x<0.?vec2(-7.,38.):uv.y>7.?vec2(15.,12.9):vec2(6.,1.)))/vec2(2.,.74))+.2*ripple.x);
      base.rgb=mix(vec3(.014,.009,.006),vec3(.086,.048,.022),smoothstep(.07,.31,silt));
      base.rgb*=.62+.38*depth;
      groundRough=mix(.24,.13,depth);
      uWaterMask=.76+.24*depth;
      n=normalize(vec3(.21*ripple,1.));
    }else if(uRepeatM < -1.5){
      // Stay in model space so dirt follows the body, even through a slew.
      vec3 localN=abs(normalize(cross(dFdx(vLocal),dFdy(vLocal))));
      vec2 uv=localN.z>max(localN.x,localN.y)?vLocal.xy:localN.x>localN.y?vLocal.zy:vLocal.xz;
      vec3 grain=texture(uMicro,uv*.84).xyz*2.-1.;
      float dust=texture(uOrm,uv*.51).g;
      vec3 alloy=texture(uOrm,uv*vec2(.43,.63)+vec2(.37,.08)).rgb;
      float dirt=clamp(1.33-vPos.z*.68+.51*grain.x,0.,1.);
      float baked=texture(uSoil,uv*vec2(.78,.24)).g;
      float fleck=smoothstep(.15,.33,baked+.16*grain.y);
      float patina=texture(uSoil,uv*vec2(2.16,.41)).r;
      if(uRepeatM > -3.5) {
        float paint=step(-2.5,uRepeatM);
        float chips=smoothstep(.28,.55,grain.x+.3*grain.y);
        float streak=texture(uSoil,uv*vec2(1.33,.16)+grain.xy*.018).g;
        float abrasion=smoothstep(.18,.31,streak+.16*grain.x);
        base.rgb=mix(base.rgb,vec3(.102,.058,.022),abrasion*.34);
        base.rgb*=.86+smoothstep(.06,.27,streak)*.23;
        base.rgb*=.65+.24*dust+.24*grain.y+.57*baked;
        base.rgb=mix(base.rgb,vec3(.244,.15,.069),fleck*(.17+.54*dirt));
        base.rgb*=.84+.37*smoothstep(.05,.4,patina);
        base.rgb=mix(base.rgb,vec3(.08,.047,.021),chips*.45);
        base.rgb*=.63+.37*smoothstep(.0,.63,vPos.z);
        base.rgb=mix(base.rgb,vec3(.132,.073,.035),dirt*(.23+.28*dust));
        float wear=clamp(.12+1.91*alloy.g,.39,1.32);
        base.rgb*=wear;
        float splash=clamp((1.53-vPos.z)*.53+grain.y*.34+.53*patina,0.,.75);
        base.rgb=mix(base.rgb,vec3(.132,.082,.038)*wear,splash*.48);
        groundRough=mix(.56-.23*paint,.92,dirt);
        n=normalize(n+grain*.052);
      }else{
        vec3 ray=reflect(normalize(vPos-uEye),n);
        vec2 st=vec2(atan(ray.y,ray.x)*.15915494+.24,.5-asin(clamp(ray.z,-1.,1.))*.31830989);
        base.rgb=vec3(.005,.012,.017)+textureLod(uReflection,st,2.).rgb*.075;
        base.rgb*=.88+.4*baked;
        groundRough=.17;
        base.rgb+=vec3(.024,.038,.044)*smoothstep(.16,.29,dust);
        n=normalize(n+grain*.009);
      }
    }else if(uRepeatM<0.){
      // Separate casting batches, board courses and water leaching on vertical faces.
      vec2 p=abs(n.z)>.65?vPos.xy:vec2(abs(n.x)>.7?vPos.y:vPos.x,vPos.z);
      float wall=1.-smoothstep(.36,.67,abs(n.z));
      vec2 cell=abs(fract(p/vec2(2.4,1.2))-.5);
      float seam=smoothstep(.486,.499,max(cell.x,cell.y));
      float holes=1.-smoothstep(.009,.019,length(cell-vec2(.41,.36)));
      float nearMask=1.-smoothstep(24.,104.,length(uEye-vPos));
      vec4 castPBR=texture(uMicro,p/3.2);
      vec3 grain=vec3(castPBR.xy*2.-1.,0.);
      vec3 pores=vec3(texture(uMicro,p*2.7).xy*2.-1.,0.);
      // Six metres per fracture tile. Mipmaps fade hairlines at distance.
      vec3 castColor=texture(uSoil,p/3.2).rgb;
      float fissure=texture(uOrm,p/6.+.015*grain.xy).r;
      float shade=texture(uSoil,p*vec2(.31,.062)+.35).g;
      float run=1.-smoothstep(.06,.22,shade);
      float wash=texture(uSoil,mat2(.8,.6,-.6,.8)*p*.087).r;
      vec2 panel=floor(p/vec2(2.4,1.2));
      float age=fract(sin(dot(panel,vec2(14.1,83.5)))*832.7);
      float soot=1.-smoothstep(.0,.63,vPos.z+.21*grain.x);
      float value=clamp(.19+1.91*castColor.g+.44*wash,.32,1.25);
      vec3 cement=mix(vec3(.185,.174,.148),vec3(.275,.27,.25),age);
      vec3 damage=texture(uOrm,p/vec2(8.,4.)+.003*grain.xy).rgb;
      float trickle=texture(uSoil,p*vec2(.82,.049)+grain.xy*.013).r;
      float scum=smoothstep(.19,.28,trickle+.045*pores.y)*wall;
      float oxide=damage.g*wall;
      float lime=damage.b*wall;
      float form=abs(fract(p.x*4.1+.012*grain.x)-.5);
      float pinholes=smoothstep(.28,.53,pores.x+.3*grain.x);
      base.rgb=mix(cement,base.rgb,.12)*value;
      base.rgb*=1.-wall*(.22*scum+.14*smoothstep(.46,.5,form));
      base.rgb=mix(base.rgb,vec3(.113,.049,.018),oxide*.87);
      base.rgb+=vec3(.093,.08,.056)*lime;
      base.rgb*=1.-nearMask*(.43*pinholes+.13*grain.y);
      base.rgb*=mix(vec3(1.),vec3(.74,.53,.36),run*.62+soot*.35);
      base.rgb*=1.-.86*fissure;
      // The stage B frame has 4 m storeys. Shade wall and slab junctions.
      if(uRepeatM<-.9 && uRepeatM> -1.1){
        float h=mod(vPos.z,4.);
        float cavity=1.-smoothstep(.0,.79,min(h,4.-h));
        float recess=smoothstep(.0,7.,min(vPos.x-40.,vPos.y-39.));
        base.rgb*=mix(1.-.38*cavity,.61+.39*max(0.,n.z),abs(n.z))*(1.-.38*recess);
        float drip=(1.-smoothstep(.0,.44+.72*run,4.-h))*wall;
        base.rgb*=.82+.18*smoothstep(.0,1.2,h);
        base.rgb*=1.-drip*(.32+.42*scum);
        base.rgb*=.76+.24*smoothstep(.0,2.1,vPos.z+grain.x);
      }
      base.rgb*=mix(.72,1.04,castPBR.a);
      groundRough=clamp(castPBR.b+.07*pores.x-.19*soot-.12*scum,.45,.97);
      vec2 slope=nearMask*(.37*grain.xy+.11*pores.xy);
      n=normalize(n+(abs(n.z)>.65?vec3(slope,0.):abs(n.x)>.7?vec3(0.,slope):vec3(slope.x,0.,slope.y)));
      base.rgb*=1.-nearMask*(.38*seam+.64*holes+.046*sin(p.y*79.+grain.x));
    }
    if(uRepeatM>0. && n.z>.28){
      vec2 uv2=vPos.xy/uRepeatM;
      vec2 world=vPos.xy;
      float ruts=abs(abs(world.y-9.35)-1.11);
      float spur=smoothstep(21.,24.,world.x)*(1.-smoothstep(46.,49.,world.x));
      float rut=(1.-smoothstep(.19,.365,ruts))*spur;
      vec2 warp=texture(uMicro,world*.043).rg-.5;
      vec2 macroUV=world*.033;
      float basin=texture(uSoil,macroUV).g;
      float soilPatch=texture(uOrm,macroUV*2.7).g;
      uv2+=.17*warp+.07*sin(world.yx*.9);
      vec3 albedo=texture(uSoil,uv2).rgb;
      vec3 bump=texture(uMicro,uv2).xyz*2.-1.;
      vec3 orm=texture(uOrm,uv2).rgb;
      vec3 detail=texture(uSoil,mat2(.79,.61,-.61,.79)*uv2*.311).rgb;
      float varTone=clamp(.65+detail.g*2.,.69,1.26);
      vec3 fines=texture(uSoil,uv2*3.47+warp*.13).rgb;
      vec2 hollow=world-(world.x<0.?vec2(-7.,38.):world.y>7.?vec2(15.,12.9):vec2(6.,1.));
      float shore=1.-smoothstep(.78,1.45,length(hollow/vec2(2.,.74))+.42*warp.x);
      float wet=1.-smoothstep(.04,.19,basin+.075*(soilPatch-.5));
      vec3 soil=mix(albedo,detail,.15+.26*soilPatch);
      float sand=texture(uSoil,world*.114+warp*.13).r;
      float grit=smoothstep(.07,.29,sand+.21*warp.y);
      base.rgb=mix(base.rgb,soil,.52+.29*grit)*orm.r*varTone;
      base.rgb*=mix(vec3(.71,.64,.59),vec3(1.34,1.27,1.19),grit);
      // Blend the edges of the gravel lane through the surrounding loam.
      if(uRepeatM<1.5 && uE01GroundKind==0 && uE02GroundKind==0 && uE03GroundKind==0){
        float edge=min(min(world.x-2.,26.99-world.x),min(world.y+1.78,2.8-world.y));
        float lane=1.-smoothstep(.34,1.37,edge+.76*warp.x+.62*(grit-.5));
        float south=1.-smoothstep(2.75,3.8,world.y);
        vec3 clay=texture(uClay,world*.5+.12*warp).rgb;
        base.rgb=mix(base.rgb,clay*vec3(.89,.81,.74),south*(.27+.73*lane));
        bump.xy=mix(bump.xy,texture(uLoamN,world*.5).xy*2.-1.,south*lane);
        float wheel=abs(abs(world.y-1.1-.12*sin(world.x*.61))-.88);
        base.rgb*=1.-south*(1.-smoothstep(.11,.29,wheel+.1*warp.x))*(.2+.22*smoothstep(-.4,.4,cos(32.*world.x+wheel*19.)));
      }
      base.rgb*=1.-.66*shore;
      base.rgb*=.74+.26*smoothstep(.0,.74,length(world));
      // Shared material along the graded south lane, independent of mesh triangulation.
      if(uE01GroundKind==0 && uE02GroundKind==0 && uE03GroundKind==0 && world.x>0. && world.x<29. && world.y<3.){
        float edge=min(min(world.x-2.,26.99-world.x),min(world.y+1.78,2.8-world.y));
        float soften=1.-smoothstep(.21,.76,abs(edge));
        vec2 st=world*.5+.09*warp;
        vec3 border=texture(uClay,st).rgb;
        base.rgb=mix(base.rgb,border*vec3(.91,.83,.76)*(.84+.42*grit),soften);
        bump.xy=mix(bump.xy,texture(uLoamN,st).xy*2.-1.,soften);
      }
      wet=max(wet,shore);
      base.rgb*=mix(vec3(1.13,1.04,.91),vec3(.54,.46,.39),wet);
      base.rgb*=clamp(.68+2.35*fines.g,.62,1.52);
      orm.g=mix(orm.g,.41,wet*wet);
      base.rgb*=mix(.54,1.,smoothstep(-1.5,.05,vPos.z));
      bump.xy+=.32*(texture(uMicro,uv2*4.3).xy*2.-1.);
      if(uE01GroundKind==0 && uE02GroundKind==0 && uE03GroundKind==0){
      float tread=smoothstep(.15,.55,cos(world.x*27.+abs(ruts)*12.));
      base.rgb*=1.-rut*(.25+.29*tread);
      float truckAO=length((world-vec2(uTruckX,9.35))/vec2(4.95,1.91));
      float rigAO=length((world-vec2(29.,5.))/vec2(2.95,2.1));
      base.rgb*=.31+.69*smoothstep(.38,1.14,min(truckAO,rigAO));
      }
      ${E01_SOIL_GLSL}
      ${E02_SOIL_GLSL}
      ${E03_SOIL_GLSL}
      groundRough=mix(groundRough,orm.g,.72);
      n=normalize(n+vec3(bump.xy*1.14,0.));
    }
    ${e01NativeFinishBlock()}
    ${e02NativeFinishBlock()}
    ${e03NativeFinishBlock()}
    float nd=`)
}

// Seeded shrinkage fractures, drawn once. Each branch narrows towards its tip.
function fractureMask(){
  const tile=document.createElement('canvas')
  tile.width=tile.height=1024
  const ctx=tile.getContext('2d')
  ctx.fillRect(0,0,1024,1024)
  let seed=8129
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function branch(x,y,angle,count,width){
    for(let i=0;i<count;i++){
      const len=3+rand()*11,dir=angle+(rand()-.5)*1.51
      const x1=x+Math.cos(dir)*len,y1=y+Math.sin(dir)*len
      if(Math.min(x1,y1,1024-x1,1024-y1)<6)return
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1)
      ctx.lineWidth=width*(1-i/count)+.35;ctx.strokeStyle='#e33018';ctx.stroke()
      ctx.lineWidth+=4;ctx.strokeStyle='#ff38001a';ctx.stroke()
      if(width>1.3 && rand()<.1)branch(x,y,dir+(rand()<.5?1:-1),12,.8)
      angle+=(rand()-.5)*.49;x=x1;y=y1
    }
  }
  ctx.lineCap='round'
  for(let i=0;i<19;i++)branch(64+rand()*896,64+rand()*896,rand()*6.28,18+rand()*35,1.5+rand()*1.7)
  // Green encodes ferric runoff, blue encodes mineral deposits.
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<137;i++){
    const x=rand()*1024,y=rand()*940,h=Math.min(1016-y,22+rand()**2*248)
    const rgb=rand()<.72?'0,189,0':'0,0,151'
    for(let k=0;k<8;k++){
      const left=x+(rand()-.5)*35,width=1+rand()*9
      const end=y+h*(.37+rand()*.63)
      const grad=ctx.createLinearGradient(0,y,0,end)
      grad.addColorStop(0,'rgba('+rgb+',0)')
      grad.addColorStop(.09,'rgba('+rgb+',.42)')
      grad.addColorStop(1,'rgba('+rgb+',0)')
      ctx.fillStyle=grad;ctx.fillRect(left,y,width,end-y)
    }
  }
  return tile
}

// An alpha-cut spray per branch, assembled from individual lanceolate leaves.
export function branchTexture(){
  const tile=document.createElement('canvas')
  tile.width=tile.height=512
  const g=tile.getContext('2d')
  let seed=783
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function twig(x,y,angle,len,depth){
    const u=x+len*Math.cos(angle),v=y+len*Math.sin(angle)
    g.lineWidth=depth*1.25+.8;g.strokeStyle='#594933'
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
    if(depth){
      for(let j=0;j<4;j++){
        const f=.24+j*.24
        twig(x+(u-x)*f,y+(v-y)*f,angle+(j%2?1:-1)*(.46+rng()*.83),len*(.48+rng()*.23),depth-1)
      }
    }else{
      for(let j=0;j<17;j++){
        const f=rng(),k=88+Math.floor(rng()*160)
        g.save();g.translate(x+f*(u-x),y+f*(v-y))
        g.rotate(angle+(j%2?1:-1)*(.18+rng()*1.41))
        const size=6+rng()*14
        g.fillStyle='rgb('+k+','+k+','+k+')'
        g.beginPath();g.moveTo(0,0)
        g.quadraticCurveTo(size*.5,-size*.49,size,0)
        g.quadraticCurveTo(size*.55,size*.43,0,0);g.fill();g.restore()
      }
    }
  }
  for(let i=0;i<11;i++)twig(255,259,i*2.4,86+rng()*38,3)
  return tile
}

// Aperiodic scuffs at a different scale to the soil and contact dust.
function paintWear(){
  const tile=document.createElement('canvas')
  tile.width=tile.height=768
  const g=tile.getContext('2d')
  g.fillStyle='#777777';g.fillRect(0,0,768,768)
  let seed=873
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<620;i++){
    const x=rand()*768,y=rand()*768,r=rand()*48+7
    const layer=g.createRadialGradient(x,y,0,x,y,r)
    layer.addColorStop(0,rand()<.52?'#160f0939':'#f3d9b928')
    layer.addColorStop(1,'#674f2200')
    g.fillStyle=layer;g.fillRect(x-r,y-r,2*r,2*r)
    for(let j=0;j<12;j++){
      const a=rand()*6.283,d=r*rand(),s=.4+rand()**5*3
      g.fillStyle=rand()<.67?'#251d15a4':'#c7bba881'
      g.fillRect(x+d*Math.cos(a),y+d*Math.sin(a),s,s*.73)
    }
    if(i%6===0){
      g.strokeStyle='#34281478';g.lineWidth=.6+rand()
      g.beginPath();g.moveTo(x,y);g.lineTo(x+r*.75,y+r*.24);g.stroke()
    }
  }
  return tile
}

export async function loadGroundDetail(gl,url,opts){
  const detail=await base.loadGroundDetail(gl,url,opts)
  const textures=[]
  const sets=[['clay_loam',2],['crushed_granite',1.25],['aged_asphalt',.8]]
  const dispose=()=>{textures.forEach(t=>gl.deleteTexture(t));return detail.dispose()}
  try {
    for(const [name] of sets)for(const kind of ['basecolor','normal_gl','orm']){
      const path='../../tools/career-second-dot-visual-reference/05/textures/'+name+'_'+kind+'.png'
      const response=await fetch(new URL(path,import.meta.url),opts)
      if(!response.ok)throw Error(path)
      const image=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'})
      const texture=gl.createTexture();textures.push(texture)
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.texImage2D(gl.TEXTURE_2D,0,kind==='basecolor'?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image)
      gl.generateMipmap(gl.TEXTURE_2D);image.close()
    }
    const wall=await fetch(new URL('../../geo/terrain/concrete_wall_004.jpg',import.meta.url),opts)
    if(!wall.ok)throw Error('Missing concrete diffuse')
    const cast=await createImageBitmap(await wall.blob(),{colorSpaceConversion:'none'})
    const steelResponse=await fetch(new URL('../../geo/terrain/metal_plate.jpg',import.meta.url),opts)
    const plate=steelResponse.ok?await createImageBitmap(await steelResponse.blob(),{resizeWidth:1024,resizeHeight:1024}):cast
    for(const image of [cast,fractureMask(),plate,paintWear(),castMaps(cast)]){
      const tex=gl.createTexture();textures.push(tex)
      gl.bindTexture(gl.TEXTURE_2D,tex)
      if(image instanceof Uint8Array)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1024,1024,0,gl.RGBA,gl.UNSIGNED_BYTE,image)
      else gl.texImage2D(gl.TEXTURE_2D,0,image===cast?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    if(plate!==cast)plate.close()
    cast.close()
    // Reuse the trainer's equirectangular sky. Decoding it is optional on low-memory devices.
    let dome=null
    if(gl.getParameter(gl.MAX_TEXTURE_SIZE)>=4096){
      try{
        const res=await fetch(new URL('../../geo/terrain/kloofendal_48d_partly_cloudy.jpg',import.meta.url),opts)
        if(res.ok){
          const img=await createImageBitmap(await res.blob(),{resizeWidth:3072,resizeHeight:1536,resizeQuality:'high'})
          dome=gl.createTexture();textures.push(dome)
          gl.bindTexture(gl.TEXTURE_2D,dome)
          gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,img)
          gl.generateMipmap(gl.TEXTURE_2D);img.close()
        }
      }catch(e){if(opts?.signal?.aborted)throw e}
    }
    return {...detail,dome,dispose,bind(uni,opt,material,truckX){
      gl.uniform1f(uni.uTruckX,truckX)
      gl.uniform1f(uni.uE01Finish,opt?.e01Finish||0)
      gl.uniform1f(uni.uE02Finish,opt?.e02Finish||0)
      gl.uniform1f(uni.uE03Finish,opt?.e03Finish||0)
      bindE01Ground(gl,uni,opt?.e01Ground||0)
      bindE02Ground(gl,uni,opt?.e02Ground||0)
      bindE03Ground(gl,uni,opt?.e03Ground||0)
      const index=opt?.name==='asphalt'?2:/gravel|granite/i.test(material)?1:
        ['earth','mud'].includes(opt?.name)?0:-1
      const finish=opt?.city ?? opt?.fleet ?? (/retroreflective|^Trim$/.test(material)?-9:/^Workwear|high visibility|boot leather|grey work glove|Utility belt/.test(material)?-8:
        /canopy|^Leaf /.test(material)?-7:/LANDSCAPE . bark|^Branch$/.test(material)?-6:material==='Field_water'?-5:/^(Body ridge|Enamel|ochre|cream|VEH_safety_ochre|VEH_truck_bed_green|VEH_cab_ivory)$/.test(material)?-2:/^(glass|VEH_opaque_window)$/.test(material)?-4:/^(Step plate|Bucket wear|Zinc|Cable|rubber|frame|steel|oxide|Tread rubber|Field_pipe|Field_collar)$/.test(material)?-3:0)
      const concrete=index<0 && opt?.name==='concrete' && opt.strength>.4 && !/Field_(sand|timber|roof|clad)/.test(material)
      gl.uniform1f(uni.uRepeatM,finish||(concrete?(/^B growth/.test(material)?-1:-.7):index<0?0:sets[index][1]))
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D,dome||textures[0]);gl.uniform1i(uni.uReflection,4)
      gl.activeTexture(gl.TEXTURE12)
      gl.bindTexture(gl.TEXTURE_2D,textures[1]);gl.uniform1i(uni.uLoamN,12)
      gl.activeTexture(gl.TEXTURE11)
      gl.bindTexture(gl.TEXTURE_2D,textures[0]);gl.uniform1i(uni.uClay,11)
      maps.forEach((key,i)=>{
        gl.activeTexture(gl.TEXTURE0+8+i)
        gl.bindTexture(gl.TEXTURE_2D,textures[(finish===-2||finish===-3||(finish< -10&&opt?.city===undefined))&&i===2?(material==='Step plate'?11:12):concrete?[9,13,10][i]:Math.max(0,index)*3+i])
        gl.uniform1i(uni[key],8+i)
      })
      gl.activeTexture(gl.TEXTURE0)
    }}
  }catch(e){dispose();throw e}
}
// Pack tangent slope RG, roughness B and recess occlusion A from the same casting.
function castMaps(img){
 const c=document.createElement('canvas'),m=1024
 c.width=c.height=m
 const ctx=c.getContext('2d')
 ctx.drawImage(img,0,0,m,m)
 const pixels=ctx.getImageData(0,0,m,m).data
 const out=new Uint8Array(m*m*4)
 for(let y=0;y<m;y++)for(let x=0;x<m;x++){
   const k=y*m+x,i=k*4
   const l=pixels[(y*m+(x+m-1)%m)*4+1], r=pixels[(y*m+(x+1)%m)*4+1]
   const b=pixels[((k-m)&(m*m-1))*4+1], t=pixels[((k+m)&(m*m-1))*4+1]
   const pit=Math.max(0,(l+r+b+t)*.25-pixels[i+1])
   out[i]=128+Math.round(125*Math.tanh((l-r)*.032))
   out[i+1]=128+Math.round(125*Math.tanh((b-t)*.032))
   out[i+2]=Math.min(245,179+.21*pixels[i+1]+pit)
   out[i+3]=255-Math.min(155,pit*6)
 }
 return out
}
