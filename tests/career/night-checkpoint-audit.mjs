/** Read-only audit of a genuine Playwright storage_state. Prints no project IDs,
 * storage contents or native ticket IDs. Does not grant mission receipts.
 * Usage: node tests/career/night-checkpoint-audit.mjs /private/checkpoint.json
 */
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {validateCompletedE01} from '../../field/early-career/ec/modules/e01-epoch.mjs';
import {validateCompletedE02} from '../../field/early-career/ec/modules/e02-measurement.mjs';
import {validateCompletedE03} from '../../field/early-career/ec/modules/e03-measurement.mjs';
import * as late from '../../field/later-career/u03/registry.mjs';
const filename=process.argv[2];
assert(filename,'Supply a private, genuine checkpoint path.');
const data=JSON.parse(readFileSync(filename,'utf8'));
const candidates=(data.origins||[]).flatMap(o=>(o.localStorage||[]).filter(i=>i.name.startsWith('geo.career.v1.project.')).map(i=>({origin:o,project:JSON.parse(i.value)})));
assert.equal(candidates.length,1,'Expected exactly one career project in the checkpoint.');
const {project:p,origin}=candidates[0];
const values=new Map(origin.localStorage.map(i=>[i.name,i.value]));
// Production read-only validators use localStorage for the native M3 service and
// F10/F11 linked journals. Deliberately refuse any mutation, including repairs.
globalThis.localStorage=Object.freeze({getItem:key=>values.get(key)??null,key:i=>[...values.keys()][i]??null,get length(){return values.size;},setItem(){throw Error('Read-only audit');},removeItem(){throw Error('Read-only audit');},clear(){throw Error('Read-only audit');}});
const ctx={window:{}}; for(const file of ['f01.js','f02.js'])vm.runInNewContext(readFileSync(new URL('../../field/src/career/'+file,import.meta.url),'utf8'),ctx);
const f01=p.attempt?.fieldVersion===1&&p.attempt.accepted&&p.checkCompleted&&!ctx.window.CareerF01.evaluate(p.attempt,p.attempt.decision);
const r=ctx.window.CareerF02.report(p.f02?.rows||[]);const f02=!!(p.f02?.restored&&p.f02?.result&&r&&Number.isFinite(r.adjusted)&&Math.abs(r.misclosureMm)<=4&&Math.abs(r.adjusted-p.f02.result.adjusted)<1e-8);
const order=['F01','F02','E01','E02','E03','F03','F04','F05','E04','E06','F06','F07','F08','U01','U02','U03','U04','F09','F10','F11'];
const linked=new Set(['U03','U04','E04','E06','F06','F07','F08','F09','F10','F11']);
const early={F01:!!f01,F02:f02,E01:()=>validateCompletedE01(p.e01),E02:()=>validateCompletedE02(p.e02),E03:()=>validateCompletedE03(p.e03)};
function present(id){return id==='F01'?!!p.attempt?.accepted:id==='F02'?!!p.f02?.result:['E01','E02','E03'].includes(id)?!!p[id.toLowerCase()]:!!p.lateReceipts?.[id];}
let broken=false; const missions=order.map((id,i)=>{
 let validated=false,reason='missing';
 if(present(id)){
  try{
   if(Object.hasOwn(early,id))validated=typeof early[id]==='function'?early[id]()===true:early[id];
   else {
    const receipt=p.lateReceipts[id];validated=receipt.storageScope==='career'&&(!linked.has(id)||receipt.projectId===p.projectId)&&late['validateCompleted'+id]?.(receipt)===true;
    if(id==='F06')validated=validated&&JSON.stringify(receipt.journal.context.preState)===JSON.stringify(p.lateReceipts.F03);
    if(id==='F07')validated=validated&&!!late.verifiedService(p);
    if(id==='F11')validated=validated&&late.verifiedPileChain(p,receipt)===true;
   }
   reason=validated?'verified':'invalid or incomplete';
  }catch{reason='validator error'}
 }
 const inSequence=validated&&!broken; if(!inSequence)broken=true;
 return {ordinal:i+1,mission:id,present:present(id),validated,inSequence,reason};
});
const consecutive=missions.filter(m=>m.inSequence).length;
console.log(JSON.stringify({scope:'Read-only replay of production validators on a private native checkpoint; not a new gameplay run or FPS proof',mode:p.mode,consecutiveAccepted:consecutive,total:order.length,missions},null,2));
if(missions.some(m=>m.present&&!m.validated))process.exitCode=2;
