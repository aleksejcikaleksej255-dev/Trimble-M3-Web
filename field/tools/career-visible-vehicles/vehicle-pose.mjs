/** Render-neutral patches for the authored GLB rig; never mutate survey/campaign state. */
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finite=(v,label)=>{if(!Number.isFinite(v))throw new TypeError(label+' must be finite');return v};
export const siteToGLTF=([e,n,h])=>[finite(e,'E'),finite(h,'H'),-finite(n,'N')];
const qY=a=>[0,Math.sin(a/2),0,Math.cos(a/2)];
const qNegZ=a=>[0,0,-Math.sin(a/2),Math.cos(a/2)];
const boundedAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
/**
 * @param {string} id manifest model ID
 * @param {object} s ambient-motion slot (x,y,z,yaw, wheelAngle, mastHeightM, trolleyM, hookHeightM)
 * @return root transform, node patches and optional mast instance count.
 * Viewer must resolve exact manifest node names and preserve child hierarchy.
 */
export function vehiclePose(id,s){
 if(!s||typeof s!=='object')throw new TypeError('ambient slot missing');
 const yaw=finite(s.yaw,'yaw');
 const root={translation:siteToGLTF([s.x,s.y,s.z]),rotation:qY(id==='tower-crane'?0:boundedAngle(yaw)),visible:s.visible!==false};
 const nodes={};
 if(id==='bulldozer'){
  const drive=qNegZ(boundedAngle(finite(s.wheelAngle??0,'wheelAngle')));
  for(const side of ['left','right']){
   nodes['sprocket_'+side]={rotation:drive.slice()};
   for(let j=1;j<=4;j++)nodes['roller_'+side+'_'+j]={rotation:drive.slice()};
  }
  // Upward lift: negative local axis rotation. Hold nominal while surveying.
  nodes.blade_lift={rotation:qNegZ(-clamp(finite(s.bladeLiftRadians??0,'bladeLiftRadians'),0,.16))};
  return {root,nodes};
 }
 if(id==='delivery-truck'){
  const drive=qNegZ(boundedAngle(finite(s.wheelAngle??0,'wheelAngle')));
  for(const side of ['left','right'])for(let j=0;j<3;j++)nodes['wheel_'+side+'_'+j]={rotation:drive.slice()};
  // Bed only allowed to tip during explicitly idle presentation; renderer defaults to nominal.
  const tipping=s.action==='idle'?clamp(finite(s.bedTipRadians??0,'bedTipRadians'),0,.60):0;
  nodes.cargo_bed={rotation:qNegZ(-tipping)};
  return {root,nodes};
 }
 if(id==='tower-crane'){
  const mastTarget=finite(s.mastHeightM??33.32,'mastHeightM');
  const mastSectionCount=clamp(Math.ceil((mastTarget-.32-1e-8)/3),1,60),slewHeight=.32+3*mastSectionCount;
  const trolleyX=clamp(finite(s.trolleyM??18,'trolleyM'),2,29);
  const cableTop=slewHeight+.60;
  const hookM=clamp(finite(s.hookHeightM??(cableTop-12),'hookHeightM'),1,cableTop-.4);
  const drop=cableTop-hookM;
  nodes.slew={translation:[0,slewHeight,0],rotation:qY(boundedAngle(yaw))};
  nodes.trolley={translation:[trolleyX,.62,0]};
  nodes.hoist_cable={translation:[0,-.02,0],scale:[1,drop/12,1]};
  nodes.hook={translation:[0,-.02-drop,0]};
  return {root,nodes,mastSectionCount,slewHeight,hookHeightM:hookM};
 }
 throw new RangeError('unknown vehicle model '+id);
}
