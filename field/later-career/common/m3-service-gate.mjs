// Story gate after F07, before F08. Simulated storage only; never deletes OS or other browser data.
// E04 native serial exercise must supply a parsed, validated complete archive via its adapter.
import {canonicalJSON,exactEvidence,replayEvents} from './measurement-contract.mjs';
export const SERVICE_PROGRESS=Object.freeze({accepted:12,total:50,percent:24,next:'F08'});
export const SERVICE_PROGRESS_LEGACY=Object.freeze({accepted:16,total:50,percent:32,next:'F08'});
const bad=reason=>({ok:false,reason});
const good=state=>({ok:true,state});
const validUnits=u=>u==='m';
export function createM3ServiceState({projectId,jobId,acceptedCount,job}={}){
 if(typeof projectId!=='string'||!projectId||typeof jobId!=='string'||!jobId||![12,16].includes(acceptedCount)||
    !validJob(job,projectId,jobId))throw Error('F07 service gate must bind the actual accepted E04 job and a verified 16/50');
 return {schema:'GeoLab-M3-Service/v1',projectId,jobId,progress:structuredClone(acceptedCount===16?SERVICE_PROGRESS_LEGACY:SERVICE_PROGRESS),phase:'backup',baseline:structuredClone(job),memory:{[jobId]:structuredClone(job)},archive:null,events:[],resolved:false};
}
export function validJob(job,projectId,jobId){
 try{
 if(!job||job.projectId!==projectId||job.jobId!==jobId||!validUnits(job.units)||job.coordinateSystem!=='ENU'||
    !Array.isArray(job.station)||job.station.length===0||!Array.isArray(job.observations)||job.observations.length===0)return false;
 const seen=new Set();
 for(const x of job.observations){
   if(!x||typeof x.id!=='string'||!x.id||seen.has(x.id)||typeof x.pointId!=='string'||!x.pointId||
      typeof x.code!=='string'||!Array.isArray(x.enu)||x.enu.length!==3||!x.enu.every(Number.isFinite)||
      !x.raw||typeof x.raw!=='object'||!Object.keys(x.raw).length)return false;
   seen.add(x.id);
 }
 canonicalJSON(job);return true;
 }catch{return false}
}
// Honest educational container. Final E04 implementation must map actual native menu output into this exact content,
// not claim manufacturer M5/RAW compatibility. Adapter can replace parser with its final documented exact format.
export function parseEducationalM3Archive(text){
 if(typeof text!=='string'||!text.trim()||text.length>16_000_000)throw Error('Empty/damaged M3 archive');
 const a=JSON.parse(text);
 if(a?.format!=='GeoLab-M3-JobArchive/v1'||a.model!=='Trimble M3'||a.channel!=='serial'||!validJob(a.job,a.job?.projectId,a.job?.jobId))throw Error('Wrong model, format, channel or incomplete job');
 return a;
}
function proof(event,op,s){
 // Native adapter must send actual scoped menu evidence and archive bytes. A generic checkbox cannot satisfy this.
 return event.native?.source==='Trimble-M3-native-menu'&&event.native.model==='Trimble M3'&&event.native.channel==='serial'&&event.native.operation===op&&event.native.projectId===s.projectId&&event.native.jobId===s.jobId&&typeof event.native.transferId==='string'&&event.native.transferId.length>0;
}
function reduce(state,event,parse){
 const s=structuredClone(state);
 if(s.resolved)return bad('Service already completed; do not reset again');
 if(event.type==='export'){
  if(s.phase!=='backup'||!proof(event,'export',s))return bad('Use actual connected M3 transfer menu before service');
  let a;try{a=parse(event.archive)}catch{return bad('Archive cannot be read')}
  if(!exactEvidence(a.job,s.memory[s.jobId])||!exactEvidence(a.job,s.baseline))return bad('Archive differs from actual linked job');
  s.archive={text:event.archive,parsed:structuredClone(a),exportTransferId:event.native.transferId,readVerified:false};s.phase='read-back';return good(s);
 }
 if(event.type==='inspect-backup'){
  if(s.phase!=='read-back'||event.archive!==s.archive?.text)return bad('Select the actual exported archive');
  let a;try{a=parse(event.archive)}catch{return bad('Archive damaged')}
  if(!exactEvidence(a,s.archive.parsed)||!exactEvidence(a.job,s.baseline))return bad('Archive differs from current job');
  s.archive.readVerified=true;s.phase='confirm';return good(s);
 }
 if(event.type==='confirm-service'){
  if(s.phase!=='confirm'||event.confirmed!==true||!s.archive?.readVerified||!exactEvidence(s.memory[s.jobId],s.baseline))return bad('Read and consciously confirm valid backup first');
  // Simulate resetting only this private educational job in this state object. No localStorage.clear, OS I/O, or real deletes.
  s.memory={};s.phase='restore';return good(s);
 }
 if(event.type==='restore'){
  if(s.phase!=='restore'||!proof(event,'import',s)||event.native.transferId===s.archive.exportTransferId||event.archive!==s.archive.text)return bad('Use real native menu to restore the saved archive into the same linked job');
  let a;try{a=parse(event.archive)}catch{return bad('Invalid archive')}
  if(!validJob(event.restoredJob,s.projectId,s.jobId)||!exactEvidence(event.restoredJob,a.job)||!exactEvidence(event.restoredJob,s.baseline))return bad('Restored raw journal/coordinates/units/settings differ');
  s.memory={[s.jobId]:structuredClone(event.restoredJob)};s.phase='verify';return good(s);
 }
 if(event.type==='verify-restore'){
  if(s.phase!=='verify'||!exactEvidence(event.inspectedJob,s.memory[s.jobId])||!exactEvidence(event.inspectedJob,s.baseline))return bad('Re-open restored job and compare actual data');
  s.phase='done';s.resolved=true;return good(s);
 }
 return bad('Unexpected service event');
}
export function applyM3ServiceEvent(state,event,{parse=parseEducationalM3Archive}={}){
 if(!state||typeof event?.id!=='string'||!event.id||event.seq!==state.events.length+1||state.events.some(e=>e.id===event.id))return bad('Duplicate or unordered event');
 const result=reduce(state,event,parse);
 if(!result.ok)return result;
 result.state.events.push(structuredClone(event));return result;
}
export function validateCompletedM3Service(raw,initial,{parse=parseEducationalM3Archive}={}){
 try{
 const s=typeof raw==='string'?JSON.parse(raw):raw;
 if(s?.schema!=='GeoLab-M3-Service/v1'||s?.resolved!==true||!(exactEvidence(s.progress,SERVICE_PROGRESS)||exactEvidence(s.progress,SERVICE_PROGRESS_LEGACY)))return false;
 const replay=replayEvents(s.events,initial,(prev,event)=>applyM3ServiceEvent(prev,event,{parse}));
 return replay.resolved&&exactEvidence(replay,s)&&exactEvidence(replay.memory[initial.jobId],initial.baseline);
 }catch{return false}
}
