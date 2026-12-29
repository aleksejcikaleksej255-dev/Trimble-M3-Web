import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deriveF08 } from '../../field/later-career/f08/f08-engine.mjs';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
test('isolated F08 real SOUTH scans: separate before/after, two local defects then four points within tolerance',()=>{
 const d=read('../../qa/evidence/2026-12-30-f08-native-isolated.json');
 const ref=read('../../qa/evidence/2026-12-30-f07-isolated.json');
 assert.equal(d.rbLHeightFromIsolatedF07,ref.result.acceptedHeight);
 assert.equal(d.measurements.length,10);
 assert.equal(d.strictNativeRowValidation,'10/10');
 const rows={BEFORE:[],AFTER:[]};
 for(const r of d.measurements)rows[r.epoch].push({pointId:r.point,role:r.role,rod:r.rod});
 for(const epoch of ['BEFORE','AFTER']){
  assert.deepEqual(rows[epoch].map(r=>[r.pointId,r.role]),[['RB-L','BS'],...['G1','G2','G3','G4'].map(id=>[id,'FS'])]);
  const m=deriveF08({context:{f07:{trace:{H:d.rbLHeightFromIsolatedF07}}},rows},epoch);
  assert.equal(m.complete,true); assert.equal(m.allInTolerance,epoch==='AFTER');
  for(const [id,p] of Object.entries(m.values)){
   assert.equal(d.result[epoch].grid[id].classification,p.verdict);
   assert.ok(Math.abs(d.result[epoch].grid[id].deviationMm-p.mm)<0.001);
   assert.ok(Math.abs(d.result[epoch].grid[id].H-p.H)<0.00001);
  }
  assert.ok(Math.abs(d.result[epoch].HI-m.HI)<.00001);
 }
 assert.equal(d.result.BEFORE.grid.G3.classification,'недобор');
 assert.equal(d.result.BEFORE.grid.G4.classification,'перебор');
});
