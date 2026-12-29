// Exact author-native terrain context used on earlier accepted locations.
// F03/F04/F05 bare-grade branch only; U01/U02 already contain same authored outer yard.
export const LATE_VISUAL_GROUND_ROWS=Object.freeze([
 {id:'late-outer-landscape',file:'early-career/late-outer-landscape.glb',position:[0,0,0],visualOnly:true,excludeFromSurveyRays:true},
 {id:'late-access-approach',file:'early-career/late-access-approach.glb',position:[0,0,0],visualOnly:true,excludeFromSurveyRays:true}
]);
export function lateGroundKind(key,mat){
 if(key==='kits/f03-shoulders.glb'||(key==='kits/kit-f03-playable-ground-repair.glb'&&['ControlSoil','SculptedBerm','PadRimDark'].includes(mat)))return 1;
 if(key==='early-career/terrain-bare-stage5-material.glb'&&mat==='Field_clay')return 1;
 if(key==='early-career/late-outer-landscape.glb'&&mat==='LANDSCAPE / lawn 0')return 3;
 if((key==='early-career/late-outer-landscape.glb'||key==='early-career/late-access-approach.glb')&&mat==='ROAD / outer asphalt')return 2;
 if(key==='early-career/late-access-approach.glb'&&mat==='ROAD / compacted gray gravel')return 4;
 return 0;
}
export function lateGroundSelection(key,mat){const k=lateGroundKind(key,mat);if(k===1)return {name:'earth',strength:.97,rough:.59,tone:1,lateGround:1};if(k===2)return {name:'asphalt',strength:.9,rough:.62,tone:1,lateGround:2};if(k===3)return {name:'earth',strength:.22,rough:.25,tone:.84,lateGround:3};if(k===4)return {name:'earth',strength:.9,rough:.52,tone:.93,lateGround:4};return null;}
export const lateGroundRepeat=k=>k===2?.8:k===4?1.25:k===3?4:2;
// Exact existing loam/asphalt/gravel PBR map samples. Natural wide variation; no
// position-coded truck shadows, rig shadows, late ruts or fictitious shoreline.
// Original measured ground triangles/UV/ray material and positions never touched.
export const LATE_GROUND_GLSL=`
    if(uLateGroundKind>0 && uRepeatM>0. && n.z>.28){
      vec2 world=vPos.xy;
      float repeatM=uLateGroundKind==2?.8:uLateGroundKind==4?1.25:uLateGroundKind==3?4.:2.;
      vec2 warp=texture(uMicro,world*.043).rg-.5;
      vec2 uv=world/repeatM+.17*warp+.07*sin(world.yx*.9);
      vec3 albedo=texture(uSoil,uv).rgb;
      vec3 bump=texture(uMicro,uv).xyz*2.-1.;
      vec3 orm=texture(uOrm,uv).rgb;
      vec3 detail=texture(uSoil,mat2(.79,.61,-.61,.79)*uv*.311).rgb;
      float soilPatch=texture(uOrm,world*.0891).g;
      float varTone=clamp(.65+detail.g*2.,.69,1.26);
      float grit=smoothstep(.07,.29,texture(uSoil,world*.114+warp*.13).r+.21*warp.y);
      if(uLateGroundKind==1){
        vec3 soil=mix(albedo,detail,.15+.26*soilPatch);
        base.rgb=mix(vec3(.21,.125,.076),soil,.60+.25*grit)*orm.r*varTone;
        base.rgb*=mix(vec3(.71,.64,.59),vec3(1.34,1.27,1.19),grit);
        vec2 plot=world+warp*3.1;
        float drift=2.3*sin(plot.x*.084+plot.y*.059)+1.4*sin(plot.y*.177-plot.x*.061);
        float strata=.53*sin(plot.x*.106+plot.y*.051)+.29*sin(plot.y*.084-plot.x*.059)+.18*sin((plot.x+plot.y)*.223+1.6);
        float layer=clamp(.54+.29*strata+.23*(soilPatch-.5)+.16*(grit-.5),0.,1.);
        base.rgb*=mix(vec3(.82,.80,.77),vec3(1.25,1.20,1.09),smoothstep(.15,.87,layer));
        // Exact old lot/lawn transition, not new physical road or target.
        float edge=min(min(world.x+100.,160.-world.x),min(world.y+40.,160.-world.y));
        float recession=5.1+4.4*strata+1.7*drift;
        float broad=1.-smoothstep(.35,max(1.4,recession+3.8),edge+(grit-.5)*2.1);
        float tufts=(1.-smoothstep(.5,max(1.4,recession+12.),edge+.8*warp.y))*smoothstep(.36,.74,layer+.13*drift+.27*(soilPatch-.5));
        float growth=clamp(broad*(.78+.22*grit)+tufts*.55,0.,1.);
        float entryClear=(1.-smoothstep(4.5,8.,abs(world.y+26.1)))*(1.-smoothstep(-93.,-86.,world.x));
        base.rgb=mix(base.rgb,vec3(.18,.27,.11)*(.67+.39*grit+.18*soilPatch),growth*(1.-entryClear));
      }else if(uLateGroundKind==2){
        base.rgb=mix(vec3(.105,.115,.115),mix(albedo,detail,.15),.75)*(.86+.14*grit)*orm.r+vec3(.009,.010,.009);
        orm.g=clamp(orm.g,.54,.99);
      }else if(uLateGroundKind==3){
        float lawn=.66+.24*soilPatch+.29*grit+.15*sin(world.x*.038+world.y*.062);
        base.rgb=vec3(.18,.27,.11)*lawn;orm.g=.94;
      }else{
        base.rgb=mix(vec3(.31,.30,.27),mix(albedo,detail,.22),.64)*(.87+.16*grit)*orm.r;
        orm.g=clamp(orm.g,.65,1.);
      }
      groundRough=mix(groundRough,orm.g,.72);n=normalize(n+vec3(bump.xy*.74,0.));
    }else
`;
