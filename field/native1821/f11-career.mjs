import {start11} from './route11.mjs';
import {localEnvelope} from './route11_plan.mjs';
const output=document.querySelector('output');
const reject=e=>output.textContent=e.message;
try{
 const api=window.GeoCareer, projectId=new URLSearchParams(location.search).get('careerProject');
 if(!projectId||!await api.canEnterLate(projectId,'F11'))throw Error('Завершите разбивку свай в этом проекте.');
 const p=api.snapshot(projectId),jobId=p.lateReceipts.F08.journal.context.service.jobId;
 const prior=p.lateReceipts.F10,stored=localEnvelope('F10',projectId,jobId,localStorage);
 if(!stored||prior.jobId!==jobId||JSON.stringify(prior.journal)!==JSON.stringify(stored.journal))throw Error('В памяти FOCUS нет исходной серии разбивки этого проекта.');
 start11({prior,projectId,jobId,mode:p.mode==='pro'?'professional':p.mode,frame:document.querySelector('iframe'),
 async receiptReady(raw){
   try{
    await api.acceptLate(projectId,'F11',{...raw,storageScope:'career'});
    output.textContent='Исполнительная съёмка записана в проект.';
    parent.postMessage({type:'geolab:mission:accepted',missionId:'F11',projectId},location.origin);
   }catch(e){reject(e)}
 }});
}catch(e){reject(e)}
