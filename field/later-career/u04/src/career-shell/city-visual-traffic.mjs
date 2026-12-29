/** City-only decoration. ENU coordinates, closed city-street loop, no survey rays, no writes. */
export function cityAt(spec,sec) {
 const clockwise=spec.clockwise, width=clockwise?-1.5:1.5;
 const x0=-124.5-width,x1=186.5+width,y0=-61-width,y1=183+width;
 const r=5.1,w=x1-x0-2*r,h=y1-y0-2*r,arc=r*Math.PI/2,sz=2*(w+h)+4*arc;
 // Smooth slowdown before each turn, no instantaneous teleport or reversal (constant-radius tangencies).
 const parts=[['l',w,x0+r,y0,0],['a',arc,x1-r,y0+r,-Math.PI/2],['l',h,x1,y0+r,Math.PI/2],['a',arc,x1-r,y1-r,0],['l',w,x1-r,y1,Math.PI],['a',arc,x0+r,y1-r,Math.PI/2],['l',h,x0,y1-r,-Math.PI/2],['a',arc,x0+r,y0+r,Math.PI]];
 const v=spec.speed, vt=2.2, ramp=10;
 const durations=parts.map(([kind,L])=>kind==='a'?L/vt:2*(2*ramp/(vt+v))+(L-2*ramp)/v);
 const period=durations.reduce((a,b)=>a+b,0);let t=((sec/period*(clockwise?-1:1)+spec.phase)%1+1)%1*period;
 for(let i=0;i<8;i++){const [k,L,x,y,theta]=parts[i];if(t>durations[i]&&i<7){t-=durations[i];continue}
  let u,yaw,pos;if(k==='l'){
   const tr=2*ramp/(vt+v),tc=(L-2*ramp)/v,a=(v-vt)/tr;
   if(t<tr)u=vt*t+.5*a*t*t;else if(t<tr+tc)u=ramp+(t-tr)*v;else{const dt=t-tr-tc;u=L-ramp+v*dt-.5*a*dt*dt;}
   yaw=theta;pos=[x+u*Math.cos(yaw),y+u*Math.sin(yaw),spec.z];
  }else{u=t*vt/r;const angle=theta+u;pos=[x+r*Math.cos(angle),y+r*Math.sin(angle),spec.z];yaw=angle+Math.PI/2}
  const distance=parts.slice(0,i).reduce((d,part)=>d+part[1],0)+(k==='l'?u:u*r);
   const laps=Math.floor(sec/period*(clockwise?-1:1)+spec.phase);
   const angle=(clockwise?1:-1)*(laps*sz+distance)/spec.radius;
   const wheel={rotation:[0,0,Math.sin(angle/2),Math.cos(angle/2)]};
   return {id:spec.id,nodePatches:{front:wheel,rear:wheel},position:pos,rotation:[0,0,yaw+(clockwise?Math.PI:0)],visible:true};
 }
}
export function attachCity(renderer,scene,stage){
 const all=scene.nodes.filter(n=>n.cityKind), specs=scene.cityTraffic||[], flags=new Map(),moving=new Map(),diagnostic={count:all.length,visible:0,actors:[],kind:'exterior visuals only'},v3=(a,b)=>a.map((v,k)=>v-b[k]),dot=(v,w)=>v.reduce((a,x,i)=>a+x*w[i],0),unit=v=>{const a=Math.hypot(...v)||1;return v.map(x=>x/a)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 for(const n of all){const [lo,hi]=n.cityBounds;n._cityCentre=lo.map((x,i)=>(x+hi[i])/2);n._cityRadius=Math.hypot(...v3(hi,lo))/2}
 const update=sec=>{for(const s of specs){const a=cityAt(s,sec);moving.set(a.id,a);renderer.updateAssetTransform(a.id,a)}diagnostic.actors=[...moving.values()].map(({id,position,rotation})=>({id,position,rotation}));};
 update(0);let last='';
 function cull(cam,aspect){
  const key=[...cam.position,...cam.target,cam.fov,aspect].join(',');if(last===key)return;last=key;
  const dir=unit(v3(cam.target,cam.position)),right=unit(cross(dir,[0,0,1])),up=cross(right,dir);
  const half=Math.max((cam.fov||53)*Math.PI/360,Math.atan(Math.tan((cam.position[2]<4?49:62)*Math.PI/360)/aspect)),ty=Math.tan(half),tx=ty*aspect;
  let count=0;for(const n of all){const v=v3(n._cityCentre,cam.position),d=dot(dir,v),r=n._cityRadius+7;
   const show=n.cityKind==='vehicle'||n.cityKind==='ground network'||(d>=-r && Math.abs(dot(right,v))<=Math.max(0,d)*tx+r*(1+tx) &&Math.abs(dot(up,v))<=Math.max(0,d)*ty+r*(1+ty));if(show)count++;if(flags.get(n.id)!==show){renderer.setAssetVisible(n.id,show);flags.set(n.id,show)}}
  diagnostic.visible=count;
 }
 window.CityNightDiagnostics=()=>JSON.parse(JSON.stringify(diagnostic));
 return {update,cull};
}
