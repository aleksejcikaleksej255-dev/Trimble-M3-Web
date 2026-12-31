/** Pure regression checks. These do not simulate shots or claim a played career. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {readPartnerMove} from '../../field/early-career/ec/modules/e03-flow.mjs';
import {validateE03Mark, placeE03Stake, moveE03Partner} from '../../field/early-career/ec/modules/e03-measurement.mjs';
import {createMissionState,recordObservation,gradeE01,gradeE02,gradeE03} from '../../field/early-career/ec/modules/mission-engine.mjs';
import {modeAllowsCue,modeAllowsLandmark} from '../../field/early-career/ec/modules/e01-field.mjs';
import {createE01Transfer,verifyE01Transfer} from '../../field/early-career/ec/modules/e01-transfer.mjs';
import {createE02Transfer,verifyE02Transfer} from '../../field/early-career/ec/modules/e02-transfer.mjs';

test('F01 refuses unknown bolt and an observation before orientation; no mutation',()=>{
 const context={window:{}};vm.runInNewContext(readFileSync(new URL('../../field/src/career/f01.js',import.meta.url),'utf8'),context);
 const api=context.window.CareerF01, a={stationId:'K1',observations:[]};
 assert.throws(()=>api.record(a,{pt:'Без номера'}),/Безымянный/);
 assert.throws(()=>api.record(a,{stationId:'K1',pt:'K3',hz:0,d:10}),/K2/);
 assert.equal(a.observations.length,0);assert.notEqual(api.evaluate(a,{}),'');
});
test('F02 incomplete four-reading circuit does not produce a result',()=>{
 const context={window:{}};vm.runInNewContext(readFileSync(new URL('../../field/src/career/f02.js',import.meta.url),'utf8'),context);
 assert.equal(context.window.CareerF02.report([]),null);assert.equal(context.window.CareerF02.report([{},{}]),null);
});
for (const [id,grade] of Object.entries({E01:gradeE01,E02:gradeE02,E03:gradeE03})) test(id+' does not accept a wrong target or an empty report',()=>{
 const s=createMissionState(id);assert.equal(recordObservation(s,{nodeName:'WRONG',kind:'world'}),null);
 assert.equal(s.observations.length,0);assert.equal(s.rejected.length,1);assert.equal(grade(s,{}).passed,false);
 assert.equal(s.progressAwarded,0);assert.equal(s.passed,false);
});
for (const [id,make,verify] of [['E01',createE01Transfer,verifyE01Transfer],['E02',createE02Transfer,verifyE02Transfer]]) test(id+' empty/wrong native USB data cannot attest completion',()=>{
 const t=make();assert.equal(verify(t,[],false),true);assert.equal(verify(t,[],true),false);
 assert.equal(verify({...t,export:{text:'{}'}},[],true),false);
});
test('E03 relative movement is atomic on malformed input and supports decimal commas',()=>{
 assert.deepEqual(readPartnerMove('−1,25','+.5'),[-1.25,0.5]);assert.deepEqual(readPartnerMove('', '1'),[0,1]);
 assert.deepEqual(readPartnerMove('-1', ''),[-1,0]);
 for(const pair of [['oops','2'],['1','1..5'],['',''],['3','1e3'],['Infinity','2']])assert.equal(readPartnerMove(...pair),null);
});
test('E03 accepts 1 метр/1 м as equivalent measurements, not 11 м or a wrong side',()=>{
 for(const t of ['1 м вправо','1 метр вправо','1,0 метр вправо'])assert.equal(validateE03Mark(t).ok,true,t);
 for(const t of ['1 метр влево','11 м вправо','метр вправо','2 м вправо'])assert.equal(validateE03Mark(t).ok,false,t);
 const s=createMissionState('E03');assert.equal(placeE03Stake(s,'W1','unknown','1 метр вправо').ok,false);
 assert.equal(moveE03Partner(s,[2,4]).ok,false);assert.deepEqual(s.partnerLocal,[2,3]);
});
test('three help modes: landmark always readable, only easy gets precision aiming cue',()=>{
 for(const mode of ['training','practice','pro']){assert.equal(modeAllowsLandmark(mode),true,mode);assert.equal(modeAllowsCue(mode),mode==='training',mode);}
});
