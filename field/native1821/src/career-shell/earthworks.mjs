// Coordinates are local visual ENU only. No campaign writes.
import {firstHit} from './living-collider.mjs'
import {missions} from './work-orders.mjs'
export function events(accepted) {
  const done=new Set(accepted)
  return missions.filter(([id])=>done.has(id)).map(([id,title,role])=>({id,title,role}))
}
export function serviceStage(accepted){
  const done=new Set(events(accepted).map(e=>e.id))
  if(!['E09','E10','E11','E12'].every(id=>done.has(id)))return 'survey'
  if(!done.has('E13'))return 'released'
  return done.has('E14')?'paved':'filled'
}
// Only the caller with a real, posed obstruction may defer a shot.
export function visibility(start,end,posed){
  const {blocked,hit}=firstHit(start,end,posed)
  return {retry:blocked,hit,penalty:0}
}
const ease=(t,a,b)=>{
  const v=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return v*v*(3-2*v)
}
const z=a=>[0,0,Math.sin(a/2),Math.cos(a/2)]
const yaw=a=>[0,Math.sin(a/2),0,Math.cos(a/2)]
export function cycle(seconds){
  const t=seconds%44, u=t<20?t%10:Math.min(3.2,t-20,44-t)
  const lift=ease(u,1.8,4)-ease(u,8.2,10)
  const swing=ease(u,3.8,5.7)-ease(u,6.9,8.5)
  const pour=ease(u,5.7,6.55)-ease(u,6.9,7.8)
  const ex={
    'EX-24 | Slew housing':{rotation:yaw(-1.655*swing)},
    'EX-24 | Boom pivot':{rotation:z(-.51+1.07*lift)},
    'EX-24 | Stick pivot':{rotation:z(.16+.26*lift)},
    'EX-24 | Bucket pin':{rotation:z(-.8*ease(u,.5,1.8)+1.55*pour+.8*ease(u,7,9))}
  }
  // Reverse along the loading spur, tip off the rear axle, return nose first.
  const travel=18*(ease(t,20,28)-ease(t,35,44))
  const tilt=.79*(ease(t,28,31)-ease(t,32,35))
  const truck={'AD-32 | Bed hinge':{rotation:z(tilt)}}
  // The barrel pivots at the chassis. Rod follows the underside of the raised bed.
  const dx=-3.64+2.9*Math.cos(tilt)+1.87,dy=1.54+2.9*Math.sin(tilt)-1.04
  const length=Math.hypot(dx,dy),rotation=z(Math.atan2(-dx,dy))
  for(const part of ['barrel','piston']){
    const f=part==='barrel'?0:.49/length
    truck[part+' AD-32 | Tractor']={translation:[-1.87+dx*f,1.04+dy*f,0],rotation,scale:[1,part==='barrel'?.55:length-.49,1]}
  }
  for(const axle of ['fore','mid','rear'])for(const side of ['L','R'])
    truck['AD-32 | Wheel '+axle+' '+side]={rotation:z(travel/.78)}
  const fill=(.48*ease(t,6,6.9)+.52*ease(t,16,16.9))*(1-ease(t,29,31.8))
  const load=(t<20?ease(u,1,1.9)-ease(u,5.9,6.55):0)
  ex['scoop']={scale:Array(3).fill(Math.max(.001,load))}
  truck['payload']={scale:[1,Math.max(.001,fill),1]}
  const drop=t<20?ease(u,5.9,6.2)-ease(u,6.6,6.95):0
  const dump=ease(t,29,29.6)-ease(t,31.6,32.2)
  const actor=(id,x,y,h,angle,nodePatches={},scale=[1,1,1])=>({id,position:[x,y,h],rotation:[0,0,angle],nodePatches,scale})
  // Spin around the model's tilted drum axis, retaining the exported rest pose.
  const a=seconds*Math.PI/12, sn=Math.sin(a), cs=Math.cos(a)
  const drum=[.11170411855*sn,.9937415719*sn,.9937415719*cs,.11170411855*cs]
  const roll=3.9*Math.sin(seconds*Math.PI/11)
  const rear={rotation:z(-roll/.62)}
  return [
    actor('vis-mixer',18,39,-.092,0,{'MX-09 | Drum spin local X':{rotation:drum}}),
    actor('vis-roller',33+roll,14,-.045,0,{'RC-05 | Rear wheel L':rear,'RC-05 | Rear wheel R':rear,'RC-05 | Front drum':{rotation:z(-roll/.64)}}),
    actor('vis-excavator',29,5,0,Math.PI,ex),
    actor('vis-dumptruck',27+travel,9.35,0,Math.PI,truck),
    actor('spill',29,9.35,3.25-1.6*ease(u,6,6.95),0,{},Array(3).fill(Math.max(.001,drop))),
    actor('tip',49.35,9.35,1.08,0,{},[.68,.78,1.2].map(v=>Math.max(.001,v*dump))),
    actor('spoil',50,9.35,0,0,{},[1,1,.65+.34*ease(t,29,32)-.34*ease(t,36,44)])
  ]
}
