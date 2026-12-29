// F02 visual setting. Independent from F01, existing geometric/datum/optical layer.
let isF02=false;
export function observeF02SceneContext(context){isF02=context?.mission==='F02';}
export const BARE_SHA='f44dd754b5304b0948e35616007a5157b900b97a85e7262e063398fb7d068ef3';
export const ROAD_SHA='a300128d4d7341b4d86da3e99eb7055793f7e58f3804bd789bfe7a7b432a7de4';
export function f02SurfaceKind(key,sha,mat){
 if(!isF02)return 0;
 if(key==='dot-props/native-f01/terrain-bare-stage5-material.glb'&&sha===BARE_SHA&&mat==='Field_clay')return 1;
 // This legacy F02 visual loader did not pass sourceSHA for pre-existing rows.
 // Installer verifies exact road GLB and asphalt maps. Reject a supplied wrong hash.
 if(key==='f02-visual/assets/s02-access-road.glb'&&(!sha||sha===ROAD_SHA)&&mat==='asphalt')return 2;
 return 0;
}
const previous=new WeakMap();
export function bindF02Context(gl,uni,kind){
 if(previous.get(uni)===kind)return;
 gl.uniform1i(uni.uF02Soil,kind===1?1:0);gl.uniform1i(uni.uF02Road,kind===2?1:0);
 previous.set(uni,kind);
}
// Localized clay/loam tone, linked to the authored S02 road:
// west access is at E=-72..-55, N=-39.5..-12.5.
// The new control points are S1[-38,-25], S2[-26,21], A[-50,-9],
// T[-26,-9], B[-8,45]. No false material marking or elevation changes at datums.
export const F02_SOIL_GLSL=`
  if (uF02Soil != 0) {
    vec2 plot=world+warp*3.0;
    float drift=2.6*sin(plot.x*.084+plot.y*.059)+1.4*sin(plot.y*.177-plot.x*.061);
    float strata=.53*sin(plot.x*.106+plot.y*.051)+.29*sin(plot.y*.084-plot.x*.059)+.18*sin((plot.x+plot.y)*.223+1.6);
    float layer=clamp(.54+.29*strata+.23*(soilPatch-.5)+.16*(grit-.5),0.,1.);
    base.rgb*=mix(vec3(.82,.80,.77),vec3(1.24,1.20,1.09),smoothstep(.15,.87,layer));
    // Pale disturbed mineral seams and compact dry patches; no concrete / new excavation.
    vec2 a=(plot-vec2(-45.,-1.))/vec2(16.,13.);
    vec2 b=(plot-vec2(-13.,-16.))/vec2(17.,8.);
    vec2 c=(plot-vec2(-11.,24.))/vec2(21.,14.);
    vec2 d=(plot-vec2(41.,31.))/vec2(28.,15.);
    float crumble=.14*drift+.31*(soilPatch-.5)+.18*(grit-.5);
    float mineral=max(max((1.-smoothstep(.24,1.27,length(vec2(a.x+.18*a.y,a.y))+crumble))*.70,
                 (1.-smoothstep(.10,1.20,length(vec2(b.x-.28*b.y,b.y))-.65*crumble))*.78),
                 max((1.-smoothstep(.14,1.22,length(vec2(c.x+.20*c.y,c.y))+.72*crumble))*.63,
                 (1.-smoothstep(.18,1.19,length(vec2(d.x-.24*d.y,d.y))-.52*crumble))*.65));
    base.rgb=mix(base.rgb,base.rgb*vec3(1.46,1.50,1.50)+vec3(.023,.021,.017)*(.66+.56*grit),
                 min(.82,mineral*(.68+.46*soilPatch)));
    vec2 firm=(plot-vec2(-37.,7.))/vec2(15.,10.);
    base.rgb*=1.-(1.-smoothstep(.18,1.23,length(firm)+.11*drift))*vec3(.15,.16,.17);
    // Motor access bends off the eastern edge of actual west road, then follows
    // south shoulder (>=6m clear of S1). Pale top and interrupted wheel scuffs.
    float drive=clamp((world.x+58.)/43.,0.,1.);
    float driveY=-24.-8.8*sin(3.14159*drive*.69);
    float crossLane=world.y-driveY+.26*warp.x;
    float enter=smoothstep(-60.,-56.,world.x),leave=1.-smoothstep(-24.,-13.,world.x);
    float passage=enter*leave;
    float shoulder=1.-smoothstep(1.15,3.10,abs(crossLane)+.16*drift);
    float laneCore=1.-smoothstep(.82,1.82,abs(crossLane));
    float tread=1.-smoothstep(.13,.41,abs(abs(crossLane)-.96)+.08*warp.y);
    float interruptions=smoothstep(-.57,.42,sin(world.x*.25+drive*1.3)+.50*sin(world.x*.53+1.)+.38*(grit-.5));
    float rut=passage*tread*interruptions;
    float lane=passage*shoulder;
    base.rgb*=1.+lane*vec3(.31,.28,.20)+passage*laneCore*.08-rut*(.25+.13*soilPatch);
    orm.g=mix(orm.g,.49,min(1.,rut*.45+lane*.18));
    // Faint crew footpath along the clear east side, not the measurement line or a new road.
    float walk=clamp((world.y+28.)/55.,0.,1.);
    float walkX=-18.+6.2*walk+1.0*sin(3.14159*walk);
    float footArc=(1.-smoothstep(.48,1.27,abs(world.x-walkX)+.13*warp.x))*
                  smoothstep(-30.,-23.,world.y)*(1.-smoothstep(19.,27.,world.y));
    footArc*=.54+.46*smoothstep(-.52,.62,sin(world.y*.29)+.4*(soilPatch-.5));
    base.rgb*=1.+footArc*vec3(.18,.16,.12);
    // Break the lawn into varied inner tongues along the outskirts. Keep clear entrance.
    float lotEdge=min(min(world.x+100.,160.-world.x),min(world.y+40.,160.-world.y));
    float recession=5.1+4.4*strata+1.7*drift;
    float broad=1.-smoothstep(.35,max(1.4,recession+3.8),lotEdge+(grit-.5)*2.1);
    float tufts=(1.-smoothstep(.5,max(1.4,recession+12.),lotEdge+.8*warp.y))
                 *smoothstep(.36,.74,layer+.13*drift+.27*(soilPatch-.5));
    float growth=clamp(broad*(.78+.22*grit)+tufts*.55,0.,1.);
    float gateClear=(1.-smoothstep(6.5,12.5,abs(world.x+64.)))*(1.-smoothstep(-29.,-23.,world.y));
    growth*=1.-max(lane*.91,gateClear);
    base.rgb=mix(base.rgb,vec3(.18,.27,.11)*(.67+.39*grit+.18*soilPatch),growth);
  }
`;
// Existing authored asphalt, original 0.8m maps already present/loaded by renderer.
// Native generic soil path is deliberately bypassed for these in-scope fragments.
export const F02_ROAD_GLSL=`
  if (uF02Road != 0) {
    base.rgb=mix(albedo,detail,.15)*(.86+.14*grit)*orm.r+vec3(.009,.010,.009);
    orm.g=clamp(orm.g,.54,.99);
  }
`;
// Only small pre-existing scenery, all well away from measurement spots and rays.
const positions=Object.freeze({
 'f02-worktable-s1':[-28,-20,0],
 'f02-cone-s1-a':[-42,-30,0],'f02-cone-s1-b':[-30,-22,0],
 'f02-cone-t-a':[-22,-13,0],'f02-cone-t-b':[-20,-5,0],
 'f02-cone-s2-a':[-32,17,0],'f02-cone-s2-b':[-19.5,21.5,0],
 'f02-cone-rpa':[-55,-5,0],'f02-cone-rpb':[-3,42,0],
 'f02-gravel-rpa':[-46,-4.5,0],'f02-gravel-rpb':[-2,39,0],
 'f02-track-a':[-51,-29.3,0],'f02-track-b':[-31,-32.4,0],
 'f02-track-c':[-18,-20,0],'f02-track-d':[-13.8,3,0],
 'f02-verge-a':[-45,-1,0],'f02-verge-b':[-58,-10,0],'f02-verge-c':[-3,34,0],
});
export function f02DecorPlacement(item){
 const position=positions[item.id];
 return position?{...item,position:[...position]}:item;
}
export const F02_QUALITY_PLACEMENT=Object.freeze({
 id:'f02-quality-low-verge',file:'f02-quality-low-verge.glb',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],show:'always'
});
