/** Visual-only pinned native M3: fixed tripod mounting; native Y azimuth,
 * native X telescope trunnion. No instrument state, observations or grades.
 * The camera drives this EXTERIOR pose, not the native measuring mechanism. */
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const halfTurn=(value,axis)=>{const a=value*.5;const q=[0,0,0,Math.cos(a)];q[axis]=Math.sin(a);return q};
const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function visualM3Pose(camera,preset){
 if(!camera||!preset||![camera.position,camera.target,preset.position,preset.target].every(finite3))throw Error('finite exterior M3 view required');
 const [e,n]=preset.position; // canonical station centre never follows camera orbit
 const baseYaw=angle(preset.position,preset.target)-Math.PI/2;
 const azimuth=angle(camera.position,camera.target)-Math.PI/2;
 const [dx,dy,dz]=camera.target.map((x,i)=>x-camera.position[i]);
 const pitch=Math.atan2(dz,Math.hypot(dx,dy));
 return {id:'m3-site',position:[e,n,0],rotation:[0,0,baseYaw],scale:[1,1,1],nodePatches:{
   M3_HEAD:{rotation:halfTurn(wrap(azimuth-baseYaw),1)},
   M3_TELESCOPE:{rotation:halfTurn(pitch,0)}
 }};
}
