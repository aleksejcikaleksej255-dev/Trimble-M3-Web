// F01 visual state only. Called before native-first-world's same-stage early return;
// F01 -> F02 can keep the same bare mesh, but must lose the F01 colour treatment.
let isF01 = false;
export function setF01SoilMission(mission) { isF01 = mission === 'F01'; }
export function useF01Soil(key, sha, material) {
  return isF01 && material === 'Field_clay' &&
    key === 'dot-props/native-f01/terrain-bare-stage5-material.glb' &&
    sha === 'f44dd754b5304b0948e35616007a5157b900b97a85e7262e063398fb7d068ef3';
}

// One optional uniform; remember the value independently per compiled GL program.
// Other materials and other missions keep the original shader path.
const last = new WeakMap();
export function bindF01Soil(gl, uni, enabled) {
  if (last.get(uni) === enabled) return;
  gl.uniform1i(uni.uF01Soil, enabled ? 1 : 0);
  last.set(uni, enabled);
}

// No new texture reads: warp, grit, bump and soilPatch come from the original clay PBR.
export const F01_SOIL_GLSL = `
      if (uF01Soil != 0) {
        // Keep the original close-up PBR. At the scale of the whole site, separate
        // old mineral soil, compact loam and the few driven approaches.
        vec2 plot = world + warp * 3.8;
        float drift = 2.8*sin(plot.x*.084 + plot.y*.059) + 1.7*sin(plot.y*.177 - plot.x*.061);
        float strata = .54*sin(plot.x*.113+plot.y*.037)
                      +.28*sin(plot.y*.079-plot.x*.053)
                      +.18*sin((plot.x+plot.y)*.223+1.6);
        float layer = clamp(.54+.29*strata+.23*(soilPatch-.5)+.16*(grit-.5),0.,1.);
        base.rgb *= mix(vec3(.84,.80,.77),vec3(1.26,1.19,1.08),smoothstep(.17,.87,layer));
        // Uneven exposed mineral fines around the early survey workface; no raised mesh.
        // Soft core with irregular dissolving edges; all dimensions are metres.
        vec2 a=(plot-vec2(4.,24.))/vec2(22.,11.);
        vec2 b=(plot-vec2(61.,47.))/vec2(23.,17.);
        vec2 c=(plot-vec2(-40.,44.))/vec2(21.,15.);
        vec2 d=(plot-vec2(20.,-13.))/vec2(14.,8.);
        float crumble=.14*drift+.31*(soilPatch-.5)+.18*(grit-.5);
        float paleNear=1.-smoothstep(.17,1.30,length(vec2(a.x+.26*a.y,a.y))+crumble);
        float paleEast=1.-smoothstep(.27,1.16,length(vec2(b.x-.36*b.y,b.y))-.64*crumble);
        float paleWest=1.-smoothstep(.13,1.21,length(vec2(c.x+.18*c.y,c.y))+.72*crumble);
        float paleEntry=1.-smoothstep(.09,1.23,length(vec2(d.x+.20*d.y,d.y))-.66*crumble);
        float mineral=max(max(paleNear*.83,paleEast*.66),max(paleWest*.57,paleEntry*.73));
        // Recolour the existing textured soil, not a featureless decal.
        vec3 finesTint=base.rgb*vec3(1.44,1.50,1.52)+vec3(.024,.022,.018)*(.66+.56*grit);
        base.rgb=mix(base.rgb,finesTint,min(.81,mineral*(.68+.46*soilPatch)));
        vec2 compact=(plot-vec2(37.,5.))/vec2(21.,10.);
        vec2 damp=(plot-vec2(-19.,23.))/vec2(17.,8.);
        float hardpan=1.-smoothstep(.19,1.31,length(compact)-.11*drift+.23*(grit-.5));
        float lowWet=1.-smoothstep(.14,1.19,length(damp)+.08*drift);
        base.rgb *= 1.-hardpan*vec3(.18,.19,.20)-lowWet*.70*vec3(.13,.16,.17);
        // Follow the southern entry toward the east spoil; old wheel scuffs fade
        // unevenly before reaching the active target area. Avoid the ruler-straight lane.
        float t=clamp((world.y+40.)/64.,0.,1.);
        float laneX=6.+37.*t*t*(2.-t)+1.2*sin(3.14159*t);
        float crossLane=world.x-laneX+warp.x*.28;
        float pass=(1.-smoothstep(15.,25.,world.y))*smoothstep(-40.,-35.,world.y);
        float used=pass*(.54+.46*smoothstep(-.55,.65,sin(world.y*.19+t*1.1)+.52*(soilPatch-.5)));
        float shoulder=1.-smoothstep(.94,2.52,abs(crossLane)+.15*drift);
        float laneCore=1.-smoothstep(.72,1.72,abs(crossLane));
        float centre=1.-smoothstep(.37,.84,abs(crossLane));
        float tread=1.-smoothstep(.11,.38,abs(abs(crossLane)-.82)+.095*warp.x);
        float breaks=smoothstep(-.54,.43,sin(world.y*.29+t*2.)+.56*sin(world.y*.51+1.)+.38*(grit-.5));
        float tracks=used*tread*breaks;
        float lane=used*shoulder;
        base.rgb*=1.+lane*vec3(.13,.13,.10)+used*laneCore*centre*.09-tracks*(.25+.13*soilPatch);
        orm.g=mix(orm.g,.49,min(1.,tracks*.42+lane*.18));
        // Old grass creeps inward at patchy intervals; preserve the lawn itself.
        // Nonuniform soil/grass transition, not a continuous painted green frame.
        float lotEdge=min(min(world.x+100.,160.-world.x),min(world.y+40.,160.-world.y));
        float recession=5.1+3.9*strata+1.8*drift;
        float broad=1.-smoothstep(.35,max(1.4,recession+4.0),lotEdge+(grit-.5)*2.1);
        float tufts=(1.-smoothstep(.6,max(1.4,recession+13.),lotEdge+.8*warp.y))
                    *smoothstep(.39,.73,layer+.13*drift+.27*(soilPatch-.5));
        float growth=clamp(broad*(.78+.22*grit)+tufts*.56,0.,1.);
        growth*=1.-pass*.93*shoulder; // trampled gap where the approach reaches the plot
        vec3 vergeTint=vec3(.18,.27,.11)*(.67+.39*grit+.18*soilPatch);
        base.rgb=mix(base.rgb,vergeTint,growth);
      }
`;