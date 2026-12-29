import test from 'node:test';
import assert from 'node:assert/strict';
import {rejectedGridReport,restoreReportInputs} from '../field/later-career/common/report-inputs.mjs';

test('F08 rejection: last participant entry is restored, not a computed solution',()=>{
 const bad={epoch:'BEFORE',HI:'91,2',points:{G1:{H:'9999',mm:'-9',action:'ok'}},decision:'hold-marked-areas',excludedSump:true,excludedRamp:true};
 const state={phase:'report',epoch:'BEFORE',grade:{passed:false},reports:{},events:[{type:'report',submission:bad}]};
 assert.deepEqual(rejectedGridReport(state),{HI:'91,2',G1:'9999',G1mm:'-9',G1act:'ok',decision:'hold-marked-areas',skip:true});
 assert.equal(rejectedGridReport({...state,epoch:'AFTER'}),null);
 assert.equal(rejectedGridReport({...state,events:[...state.events,{type:'select'}]}),null);
 assert.equal(rejectedGridReport({...state,phase:'await-rework'}),null);
 assert.equal(rejectedGridReport({...state,grade:{passed:true}}),null);
});
test('input recovery preserves decimal commas, select and checkbox; unset fields stay blank',()=>{
 const elements=[{name:'primaryH',type:'text',value:''},{name:'acceptedH',value:''},{name:'decision',type:'select-one',value:''},{name:'skip',type:'checkbox',checked:false},{}];
 restoreReportInputs({elements},{primaryH:'001,2000',decision:'hold-marked-areas',skip:true});
 assert.equal(elements[0].value,'001,2000');assert.equal(elements[1].value,'');assert.equal(elements[2].value,'hold-marked-areas');assert.equal(elements[3].checked,true);
});

import {levelEntryStatus} from '../field/later-career/common/level-entry.mjs';
test('missing/stale and locked project links fail closed without modifying the project',async()=>{
 const denied={canEnterLate:async()=>false},missing={canEnterLate:async()=>{throw Error('Проект не найден.')}};
 const granted={canEnterLate:async (project,id)=>project==='owner'&&id==='F07'};
 assert.equal((await levelEntryStatus(missing,null,'F07','закрыто')).ok,false);
 assert.equal((await levelEntryStatus(missing,'gone','F07','закрыто')).ok,false);
 assert.deepEqual(await levelEntryStatus(denied,'held','F08','закрыто'),{ok:false,reason:'закрыто'});
 assert.deepEqual(await levelEntryStatus(granted,'owner','F07','закрыто'),{ok:true});
});
