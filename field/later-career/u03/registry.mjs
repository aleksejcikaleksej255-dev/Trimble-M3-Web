export * from '../ec/modules/engine-06-10.mjs';
import {validateCompletedU03 as verifyU03} from './missions.mjs';
export function validateCompletedU03(r){return r?.missionId==='U03' && r.storageScope==='career' && r.projectId===r.journal?.projectId && verifyU03(r.journal)}
import {validateCompletedU04 as verifyU04} from './missions.mjs';
export function validateCompletedU04(r){return r?.missionId==='U04' && r.storageScope==='career' && r.projectId===r.journal?.projectId && verifyU04(r.journal)}
import {validateCompletedE04 as verifyE04} from './missions.mjs';
export function validateCompletedE04(r){return r?.missionId==='E04' && r.storageScope==='career' && r.projectId===r.journal?.projectId && verifyE04(r.journal)}
import {validateCompletedE06 as verifyE06} from './missions.mjs';
export function validateCompletedE06(r){return r?.missionId==='E06' && r.storageScope==='career' && r.projectId===r.journal?.projectId && verifyE06(r.journal)}
import {validateCompletedF06 as verifyVolume} from '../f06/f06-engine.mjs';
import {validateCompletedF03 as verifyPRE} from '../ec/modules/engine-06-10.mjs';
export function validateCompletedF06(r){
 return r?.missionId==='F06'&&r.storageScope==='career'&&r.projectId===r.journal?.projectId&&verifyVolume(r.journal,verifyPRE);
}
import {validateCompletedF07 as replay7} from '../f07/f07-engine.mjs';export function validateCompletedF07(r){return r?.missionId==='F07' && r.storageScope==='career' && r.projectId===r.journal?.projectId && replay7(r.journal)}
import {validateCompletedF08 as replay8} from '../f08/f08-engine.mjs';export {verifiedService} from '../f08/link.mjs';export function validateCompletedF08(r){return r?.missionId==='F08' && r.storageScope==='career' && r.projectId===r.journal?.projectId && replay8(r.journal)}
import {validateCompletedF09 as replayF09} from '../../native1821/15-18/f09-engine.mjs';
export function validateCompletedF09(r){return r?.missionId==='F09' && r.storageScope==='career' && r.projectId===r.journal?.projectId && replayF09(r.journal)}
import {validateCompletedF10 as replayF10} from '../../native1821/19-22/field-engine.mjs';
export function validateCompletedF10(r){return r?.missionId==='F10' && r.storageScope==='career' && (!r.journal?.projectId || r.journal.projectId===r.projectId) && replayF10(r.journal)}

import {localEnvelope, CARD} from '../../native1821/route11_plan.mjs';
import {validateCompletedF11 as replay11} from '../../native1821/19-22/field-engine.mjs';
export function validateCompletedF11(r){
 return r?.missionId==='F11' && r.ordinal===20 && r.mode==='career' && r.storageScope==='career' &&
   r.sourceCardSHA256===CARD.sha256 && replay11(r.journal)===true;
}
export function verifiedPileChain(p,r){
 const job=p?.lateReceipts?.F08?.journal?.context?.service?.jobId;
 if(!job||!validateCompletedF11(r))return false;
 for(const row of [p.lateReceipts.F10,r]){
   if(!row||row.projectId!==p.projectId||row.jobId!==job)return false;
   const disk=localEnvelope(row.missionId,p.projectId,job,localStorage);
   if(!disk||row.sourceCardSHA256!==disk.sourceCardSHA256||JSON.stringify(row.journal)!==JSON.stringify(disk.journal))return false;
 }
 return true;
}
