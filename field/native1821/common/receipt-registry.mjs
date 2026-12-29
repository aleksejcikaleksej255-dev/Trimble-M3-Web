// Integration boundary for the next twenty. Never imports/rewrites the released first ten.
// A receipt is a complete replayable field journal, not a local flag or a result typed by the player.
import * as a from '../11-14/missions.mjs';
import * as f06 from '../15-18/f06-engine.mjs';
import * as f07 from '../15-18/f07-engine.mjs';
import * as f08 from '../15-18/f08-engine.mjs';
import * as f09 from '../15-18/f09-engine.mjs';
import * as b from '../19-22/field-engine.mjs';
import * as c from '../23-26/measurement-engine.mjs';
import * as d from '../27-30/engine.mjs';
import {validateCompletedM3Service} from './m3-service-gate.mjs';
import {exactEvidence} from './measurement-contract.mjs';
export const ORDER=Object.freeze(['U03','U04','E04','E06','F06','F07','F08','F09','F10','F11','F12','U05','E09','E05','E07','E08','E10','E11','E12','E13']);
const validators=Object.freeze({U03:a.validateCompletedU03,U04:a.validateCompletedU04,E04:a.validateCompletedE04,E06:a.validateCompletedE06,F06:f06.validateCompletedF06,F07:f07.validateCompletedF07,F08:f08.validateCompletedF08,F09:f09.validateCompletedF09,F10:b.validateCompletedF10,F11:b.validateCompletedF11,F12:b.validateCompletedF12,U05:b.validateCompletedU05,E09:c.validateCompletedE09,E05:c.validateCompletedE05,E07:c.validateCompletedE07,E08:c.validateCompletedE08,E10:d.validateCompletedE10,E11:d.validateCompletedE11,E12:d.validateCompletedE12,E13:d.validateCompletedE13});
// Mandatory live identity verifier must be provided by the native UI/session adapter. Some
// reducers deliberately don't contain a project ID; their journal is bound by this outer gate.
export function verifyFieldReceipt(envelope,{projectId,sourceCardSHA256,verifyNativeSession,verifyPRE}={}){
 try{
  const id=envelope?.missionId,validate=validators[id];
  if(typeof validate!=='function'||envelope.mode!=='career'||typeof projectId!=='string'||!projectId||envelope.projectId!==projectId||typeof sourceCardSHA256!=='string'||envelope.sourceCardSHA256!==sourceCardSHA256||envelope.ordinal!==11+ORDER.indexOf(id)||typeof verifyNativeSession!=='function')return false;
  const raw=typeof envelope.journal==='string'?JSON.parse(envelope.journal):envelope.journal;
  if(!raw||raw.missionId!==id||raw.projectId!==undefined&&raw.projectId!==projectId||verifyNativeSession(envelope)!==true)return false;
  if(id==='F06'&&typeof verifyPRE!=='function')return false;
  return validate(raw,verifyPRE)===true;
 }catch{return false}
}
// Returns a read-only next step from the archived accepted first-ten checkpoint and all
// subsequent strict journals. Developer previews never participate in a career sequence.
export function resumePreparedCareer({projectId,firstTenCheckpoint,receipts=[],serviceReceipt=null},{catalog,verifyFirstTen,verifyNativeSession,verifyPRE,getAcceptedF03,serviceInitial}={}){
 const bad=reason=>({ok:false,reason});
 if(typeof projectId!=='string'||!projectId||typeof verifyFirstTen!=='function'||verifyFirstTen(firstTenCheckpoint,projectId)!==true||!Array.isArray(receipts)||receipts.length>20)return bad('Verified existing 10/50 checkpoint required');
 const cards=new Map(catalog?.order?.map(x=>[x.id,x.sha256]));if(cards.size!==20||ORDER.some(id=>!cards.has(id)))return bad('Wrong canonical card catalog');
 const journal=row=>typeof row?.journal==='string'?JSON.parse(row.journal):row?.journal;
 let count=0;
 function validService(){
  try{const acceptedE04=journal(receipts[2]),acceptedF07=journal(receipts[5]);
   return !!acceptedE04?.archive?.job&&!!acceptedF07&&!!serviceInitial&&serviceInitial.projectId===projectId&&exactEvidence(serviceInitial.baseline,acceptedE04.archive.job)&&!!serviceReceipt&&validateCompletedM3Service(serviceReceipt,serviceInitial);
  }catch{return false}
 }
 for(const row of receipts){
  const id=ORDER[count];if(row?.missionId!==id||row.mode!=='career')return bad('Out of order or developer receipt');
  let raw;try{raw=journal(row)}catch{return bad('Malformed journal '+id)}
  if(id==='F06'){
   if(typeof getAcceptedF03!=='function'||typeof verifyPRE!=='function')return bad('Bind exact released F03 journal to current project checkpoint');
   let pre;try{pre=getAcceptedF03(firstTenCheckpoint,projectId)}catch{return bad('Cannot recover accepted F03 journal')}
   if(!pre||!exactEvidence(pre,raw?.context?.preState))return bad('F06 used a different F03 PRE journal');
  }
  if(id==='F08'){
   if(!validService())return bad('F07 service and exact accepted E04 job restore required before F08');
   if(!exactEvidence(raw?.context?.f07,journal(receipts[5]))||!exactEvidence(raw?.context?.service,serviceReceipt)||!exactEvidence(raw?.context?.serviceInitial,serviceInitial))return bad('F08 used a different accepted predecessor or service record');
  }
  if(id==='F09'&&!exactEvidence(raw?.context?.f08,journal(receipts[6])))return bad('F09 used a different F08 journal');
  if(!verifyFieldReceipt(row,{projectId,sourceCardSHA256:cards.get(id),verifyNativeSession,verifyPRE}))return bad('Invalid journal '+id);
  count++;
 }
 const maintenance=count===6&&!validService();
 return Object.freeze({ok:true,accepted:10+count,total:50,percent:(10+count)*2,next:maintenance?'M3_SERVICE':ORDER[count]??null,maintenance,preparedBlockFinished:count===20,sourceOrdinal:count+10});
}
// Consumers use this before showing after-accept art. No scene preview can make a receipt valid.
export function exactJournalEqual(a,b){return exactEvidence(a,b)}
