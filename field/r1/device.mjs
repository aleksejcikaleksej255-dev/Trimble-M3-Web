import {makeReviewRaw,REVIEW_HOST_AXIS_Y_OFFSET_M} from './review-bridge.mjs';
let session=null;
const origin=location.origin;
function send(m){parent.postMessage(m,origin);}
window.addEventListener('message',e=>{
 if(e.origin!==origin||e.source!==parent)return;
 const m=e.data;
 if(m?.type==='career:f03-review-init'){
   session={token:m.token,projectId:m.projectId,init:m.init};return;
 }
 if(m?.type!=='career:f03-review-command'||!session||m.token!==session.token||m.projectId!==session.projectId)return;
 try{
   window.preReading=()=>makeReviewRaw({bindPreM3:window.bindPreM3,init:session.init,controls:m.controls,fields:m.fields});
   const raw=window.preKey('MEAS/ENT');
   if (!raw) throw Error('Нет измерения');
   send({type:'career:f03-review-meas',token:session.token,projectId:session.projectId,requestId:m.requestId,raw});
 }catch{send({type:'career:f03-review-meter-error',token:session.token,projectId:session.projectId,requestId:m.requestId});}finally{delete window.preReading}
});
function verifiedHost(){
 if(typeof window.axis30!=='function'||typeof window.bindPreM3!=='function')return false;
 try{
  for(const [az,el,flip] of [[0,0,false],[90,0,false],[37,-15,false],[37,-15,true]]){
   const o=window.axis30({az,el,flip,dx:0,dy:0,tx:0,ty:0,e:20,n:4,h:1.55,ih:1.55,ht:1.6,focus:10}).origin;
   if(Math.abs(o.x-20)>1e-8||Math.abs(o.z+4)>1e-8||Math.abs(o.y-1.55-REVIEW_HOST_AXIS_Y_OFFSET_M)>1e-8)return false;
  }
  return true;
 }catch{return false;}
}
send({type:verifiedHost()?'career:f03-review-device-ready':'career:f03-review-device-unavailable'});
