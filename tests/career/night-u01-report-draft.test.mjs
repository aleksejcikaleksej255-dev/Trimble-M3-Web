import test from 'node:test';
import assert from 'node:assert/strict';
import {createState0610,saveState0610} from '../../field/later-career/ec/modules/engine-06-10.mjs';
import {activeU01,gradeU01Strict,switchU01Epoch,u01Protocol,validateResumedU01,validateCompletedU01} from '../../field/later-career/ec/modules/u01-measurement.mjs';
import {showU01ReportDraft} from '../../field/later-career/ec/modules/u01-report-view.mjs';
const store=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
const ids=['u01Ctrl','u01S1','u01S2','u01Diag','u01ExtMm','u01Rev','u01RevDate','u01Verdict'];
function form(){const fields=Object.fromEntries(ids.map(k=>[k,{value:''}]));return {fields,querySelector:s=>fields[s.slice(1)]}}
test('rejected U01 form survives reload in its own project and epoch; never supplies measurement evidence',()=>{
 const storage=store(),a={storage,storagePrefix:'test.project.A.'},b={storage,storagePrefix:'test.project.B.'};
 const state=createState0610('U01',a),controls=form();
 const submission={controlPointId:'MEAS_U01_P1',side1:'18,002',side2:'11,998',diag:'21,635',extModMm:'2,20',revision:'Г06-R2',revisionDate:'2026-12-28',verdict:'Принять'};
 assert.equal(gradeU01Strict(state,submission).passed,false);
 assert.ok(!JSON.stringify(JSON.parse(u01Protocol(state)).epochs).includes("reportDraft"));
 saveState0610(state,storage,a);
 const resumed=createState0610('U01',a);showU01ReportDraft(controls,resumed);
 assert.deepEqual(ids.map(id=>controls.fields[id].value),Object.values(submission));
 assert.equal(resumed.observations.length,0);assert.ok(validateResumedU01(resumed));assert.equal(validateCompletedU01(resumed),false);
 controls.fields.u01S1.value='18,003';showU01ReportDraft(controls,resumed);assert.equal(controls.fields.u01S1.value,'18,003');
 const other=createState0610('U01',b);showU01ReportDraft(controls,other);assert.ok(ids.every(id=>!controls.fields[id].value));
 showU01ReportDraft(controls,resumed);assert.equal(controls.fields.u01Ctrl.value,'MEAS_U01_P1');
 assert.equal(switchU01Epoch(resumed,true).ok,true);showU01ReportDraft(controls,resumed);
 assert.ok(ids.every(id=>!controls.fields[id].value));assert.equal(activeU01(resumed).reportDraft,undefined);
});
