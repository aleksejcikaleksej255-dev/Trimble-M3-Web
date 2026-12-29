// Surface codes used only by the V8 fleet. All texture projection is body-local.
export function finish(name){
 if(/^(glass|VEH_opaque_window|Optical)$/.test(name))return -14
 if(/^(Sidewall|Tyre|Tire rubber|rubber|Tread rubber|VEH_rubber)$/.test(name))return -13
 if(/^(Garnet|Ocean|Pearl|Cab blue)$/.test(name))return -12
 if(/^(Body ridge|Enamel|ochre|petrol|cream|light|VEH_safety_ochre|VEH_truck_bed_green|VEH_cab_ivory|VEH_edge_amber)$/.test(name))return -11
 if(/^(Alloy|Steel chrome|silver|Zinc|Steel rim|Trim)$/.test(name))return -15
 if(/^(Bucket wear|steel|VEH_steel|Step plate|Steel weathered|Rotor|oxide)$/.test(name))return -16
 if(/^(Lens|Stop|Marker|Signal|tail|lamp|Signal amber|VEH_lamp|VEH_marker_red)$/.test(name))return -17
 return -18
}
export const material=`
 if(uRepeatM < -10.){
   vec3 gn=abs(normalize(cross(dFdx(vLocal),dFdy(vLocal))));
   vec2 panelUV=gn.z>max(gn.x,gn.y)?vLocal.xy:gn.x>gn.y?vLocal.zy:vLocal.xz;
   vec2 fineN=texture(uMicro,panelUV*2.7).rg*2.-1.;
   vec3 bump=gn.z>max(gn.x,gn.y)?vec3(fineN,0.):gn.x>gn.y?vec3(0.,fineN.yx):vec3(fineN.x,0.,fineN.y);
   vec3 scuff=texture(uOrm,panelUV*vec2(.73,.59)).rgb;
   float fine=texture(uSoil,panelUV*vec2(4.5,.57)).g;
   float dirt=(1.-smoothstep(.07,1.42,vPos.z))*(.25+.75*smoothstep(.03,.38,fine+fineN.x*.16));
   float closeFade=1.-smoothstep(8.,45.,length(uEye-vPos));
   if(uRepeatM> -12.5){
     bool civil=uRepeatM< -11.5;
     float chips=1.-smoothstep(.16,.38,scuff.r+fineN.x*.28);
     float stain=smoothstep(.13,.41,fine+.09*fineN.y);
     float chalk=texture(uOrm,panelUV*vec2(.9,.185)+.023*fineN).r;
     float salt=smoothstep(.46,.61,scuff.g+.28*fineN.y);
     base.rgb*=mix(.72,1.23,chalk)*(1.-stain*(civil?.045:.19));
     base.rgb=mix(base.rgb,vec3(.243,.15,.087),salt*(civil?.15:.37)*(.3+dirt));
     base.rgb=mix(base.rgb,vec3(.11,.061,.027),chips*(civil?.04:.41));
     base.rgb=mix(base.rgb,vec3(.16,.103,.059),dirt*(civil?.21:.50));
     groundRough=mix(civil?.235:.39,.82,dirt*.8)+.065*stain;
     n=normalize(n+bump*(civil?.007:.034)*closeFade);
   }else if(uRepeatM> -13.5){
     float cake=smoothstep(.07,.34,fine+.12*fineN.x);
     base.rgb=base.rgb*(.43+.74*scuff.r)+vec3(.093,.047,.024)*(.19+dirt)*cake;
     groundRough=.76+.13*cake;
     n=normalize(n+bump*closeFade*.11);
   }else if(uRepeatM> -14.5){
     groundRough=.215+.045*scuff.g;
     base.rgb=vec3(.008,.015,.022);
   }else if(uRepeatM> -16.5){
     float wear=texture(uSoil,panelUV*vec2(.9,18.)).g;
     bool polished=uRepeatM> -15.5;
     base.rgb*=.72+.57*wear;
     base.rgb=mix(base.rgb,vec3(.118,.064,.03),dirt*(polished?.26:.48));
     groundRough=(polished?.235:.52)+.2*dirt+.17*wear;
     n=normalize(n+closeFade*bump*(polished?.018:.081));
   }else if(uRepeatM> -17.5){
     float fins=.5+.5*cos(panelUV.x*398.);
     base.rgb*=.75+.25*fins*closeFade;
     groundRough=.20;
   }else{
     base.rgb*=.76+.49*scuff.g;
     groundRough=.62;
   }
 }else`
export const finishLight=`
 if(uRepeatM< -10.){
   vec3 v=normalize(uEye-vPos);
   vec3 ray=reflect(-v,n);
   vec2 st=vec2(atan(ray.y,ray.x)*.15915494+.24,.5-asin(clamp(ray.z,-1.,1.))*.31830989);
   float rim=pow(1.-clamp(dot(v,n),0.,1.),4.);
   float sky=smoothstep(-.21,.23,ray.z);
   vec3 reflection=textureLod(uReflection,st,uRepeatM== -14.?1.25:2.7).rgb;
   reflection=mix(vec3(.096,.073,.052),reflection,sky);
   float glint=pow(max(0.,dot(ray,uSun)),126.)*shade;
   if(uRepeatM== -14.){
     float glaze=texture(uSoil,vLocal.xy*.71+vLocal.zy*.53).r;
     vec3 tint=vec3(.008,.019,.027)+vec3(.038,.081,.109)*sky;
     lit=tint+reflection*(.095+rim*.54)+vec3(1.,.88,.69)*glint*.24+glaze*.014;
   }else if(uRepeatM>= -12.){
     float coat=uRepeatM== -12.?.15:.073;
     lit=lit/(1.+lit*.235);
     lit+=reflection*coat*(.16+rim*2.)+glint*coat*.54;
   }else if(uRepeatM== -15. || uRepeatM== -17.){
     lit+=reflection*(.092+.18*rim)+glint*.44;
   }
 }`
