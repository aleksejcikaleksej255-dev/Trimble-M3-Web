// Called only by native MEAS/MSR handlers with live controls. Never sets direction/focus or yields a prefilled reading.
import {readFrameBridge} from './native-adapter.mjs';
import {norm} from './physical-runtime.mjs';
const fail=reason=>({ok:false,reason});
const finite=x=>Number.isFinite(x);
const V=v=>[v.x,v.y,v.z];
function rejectNative(ctx,back,result){
 if(ctx?.info)ctx.info('Нет достоверного измерения',[result.reason],back,'Проверьте установку, фокус, режим и положение отражателя/поверхности.',back);
 return result;
}
// Nikon / Focus bridge: add before the existing generic observe() sample branch, only for E09.
export function observeNikonFocus({ctx,world,cfgInit,n,options,done,back,win=window}){
 const b=readFrameBridge(win);if(!b||b.id!=='E09'||!['NIKON','FOCUS'].includes(b.instrument))return null;
 const scene=b.scene();if(!scene||!ctx||!world||!cfgInit||ctx.getState().measuring)return fail('NATIVE_WORLD_NOT_READY');
 const d=ctx.direction(),edmMode=(options?.target==='Призма'||n===0)?'PR':'NP';
 const h=norm(d.h),v=d.e,hit=world.castOpticalRay(cfgInit.stationENU,h,v);
 if(!hit?.hit||!finite(hit.distance))return rejectNative(ctx,back,fail('NO_RETURN'));
 const input={token:scene.token,stationId:scene.stationId,originENU:cfgInit.stationENU.slice(),nativeKey:n===0?'MSR1':'MSR2',edmMode,azDeg:h,elevDeg:v,focusM:ctx.getFocusDist(),blurPx:ctx.focusBlurPx(hit.distance),levelOk:!ctx.isOverTilt(),tripodStable:!ctx.isUnlockedOrLifted()};
 const answer=b.capture(input);
 if(!answer?.ok)return rejectNative(ctx,back,answer||fail('NATIVE_WORLD_NOT_READY'));
 const row=answer.observation;
 // Real calibrated glass center or raw DR hit, reconstructed from immutable mesh triangles in host.
 ctx.applySample({x:row.enu[0],y:row.enu[1],z:row.hAbs,ha:row.haDeg,va:row.vaDeg,sd:row.distanceM,hd:row.hdM,vd:row.vdM,ht:0,target:row.target,method:n+1,count:1,face:d.rev?'КП':'КЛ',az:row.haDeg});
 ctx.forcePaint();if(typeof done==='function')done(ctx.getLastSample());return answer;
}
// M3 scope/locking/focus from actual native s and axis30(s), not from selected target or a solution.
export function observeM3({s,axis30,edmMode,tilt,writeNativeLCD,win=window}){
 const b=readFrameBridge(win);if(!b||!['E09','E05'].includes(b.id)||b.instrument!=='M3')return null;
 const scene=b.scene();if(!scene||typeof axis30!=='function'||typeof tilt!=='function')return fail('NATIVE_WORLD_NOT_READY');
 tilt();const look=axis30(s),o=look.origin;
 // axis30 uses Three (E,H,-N), local H is the same exact world datum as physical mesh.
 const originENU=[o.x,-o.z,o.y];const azDeg=norm(look.az),elevDeg=look.el;
 const hit=b.capture({token:scene.token,stationId:scene.stationId,originENU,nativeKey:'MEAS',edmMode:edmMode==='DR'?'NP':edmMode,azDeg,elevDeg,focusM:s.focus,
 // The exact native M3 inverse-distance blur is calculated inside the host on the actual first triangle hit.
 levelOk:Math.hypot(s.tx,s.ty)<=3,tripodStable:!s.loose&&s.checked25===true&&Math.hypot(s.dx,s.dy)<=2&&Math.abs(s.ih-s.h)<=.002});
 if(hit?.ok&&typeof writeNativeLCD==='function')writeNativeLCD(hit.observation);
 return hit;
}
// SOUTH: actual Zoom canvas ImageData + exact built-in decoder's result, actual horizontal camera, actual native tilt.
export function observeSouth({imageData,nativeResult,camera,focusM,tiltMount,tripodStable,toENU,win=window}){
 const b=readFrameBridge(win);if(!b||!['E07','E08'].includes(b.id)||b.instrument!=='SOUTH')return null;
 const scene=b.scene();if(!scene||!camera||typeof toENU!=='function'||!nativeResult)return fail('NO_NATIVE_STAFF_RETURN');
 const originENU=toENU(V(camera.position)),dir=camera.getWorldDirection(camera.position.clone().set(0,0,0)),zero=toENU([0,0,0]),v=toENU(V(dir)).map((n,i)=>n-zero[i]);
 const azDeg=norm(Math.atan2(v[0],v[1])*180/Math.PI),elevDeg=Math.asin(v[2]/Math.hypot(...v))*180/Math.PI;
 const r=tiltMount.rotation,tilt=Math.acos(Math.max(-1,Math.min(1,Math.cos(r.x)*Math.cos(r.z))))*180/Math.PI*60;
 const d=nativeResult.d,blurPx=Math.min(24,Math.max(0,Math.abs(focusM-d)/Math.max(.35,d*.055)-.75)*7);
 return b.capture({token:scene.token,stationId:scene.stationId,originENU,nativeKey:'MEAS',edmMode:'LEVEL',azDeg,elevDeg,focusM,blurPx,levelOk:tilt<=12,tripodStable:tripodStable===true,nativeResult,imageData});
}