// Recompute quantities from a sanitized record of actual device readings.
// This isn't a new optical run and cannot award history or substitute for the M3 service checkpoint.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {LAYOUT} from '../../field/later-career/f07/layout-data.mjs';
import {deriveF07} from '../../field/later-career/f07/f07-engine.mjs';
const evidence=JSON.parse(readFileSync(new URL('../../qa/evidence/2026-12-30-f07-isolated.json',import.meta.url)));
test('F07 isolated SOUTH evidence: exact targets, station order and quantities from the participant log',()=>{
 const {rows,result}=evidence;
 assert.equal(evidence.measurementSource,'SOUTH-DL202:pixel-decoder:v2');
 assert.equal(result.shots,24);assert.equal(result.setups,12);assert.equal(rows.length,24);
 const routes={A:LAYOUT.F07.routeA,B:LAYOUT.F07.routeB};
 for(const [leg,setups] of Object.entries(routes)){
  const batch=rows.filter(r=>r.leg===leg);
  assert.equal(batch.length,12);
  for(const [i,row] of batch.entries()){
   const isBS=i%2===0,setup=LAYOUT.F07.setups[setups[Math.floor(i/2)]];
   assert.equal(row.setup,setup.id);assert.equal(row.role,isBS?'BS':'FS');
   assert.equal(row.point,isBS?setup.a:setup.b);assert.ok(row.rod>0);
   assert.ok(Math.abs(row.distance-(isBS?setup.distanceA:setup.distanceB))<.002);
  }
 }
 const calc=deriveF07({rows});
 for(const [x,y,t] of [[calc.A.H,result.heightA,.0001],[calc.B.H,result.heightB,.0001],[calc.checkMm,result.differenceMm,.001],[calc.acceptedH,result.acceptedHeight,.0001]])assert.ok(Math.abs(x-y)<t);
 assert.ok(Math.abs(result.wrongHeightRejected-calc.acceptedH)>.01);
 assert.equal(result.strictLevelingJournalReplay,true);assert.equal(result.retainedAfterReload,true);
});
