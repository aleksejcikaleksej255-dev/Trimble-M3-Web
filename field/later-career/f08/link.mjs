import {createM3ServiceState,applyM3ServiceEvent,validateCompletedM3Service} from '../common/m3-service-gate.mjs';
export function verifiedService(p){
 try{
  const {job}=p.lateReceipts.E04.journal.archive,projectId=p.projectId;
  if(!p.lateReceipts.F07.journal.passed)return null;
  const serviceInitial=createM3ServiceState({projectId,jobId:job.jobId,acceptedCount:12,job});
  let service=serviceInitial;
  for(const ev of JSON.parse(localStorage.getItem('geolab.ec1114.career.'+encodeURIComponent(projectId)+'.service'))){
   const r=applyM3ServiceEvent(service,ev);
   if(!r.ok)return null;
   service=r.state;
  }
  return validateCompletedM3Service(service,serviceInitial)?{service,serviceInitial}:null;
 }catch{return null}
}
