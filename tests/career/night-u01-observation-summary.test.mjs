import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {U01_ST,U01_TARGETS} from '../../field/later-career/ec/modules/u01-measurement.mjs';
test('U01 isolated FOCUS readings: independently recalculate distance and horizontal/vertical angles',()=>{
 const e=JSON.parse(readFileSync(new URL('../../qa/evidence/2026-12-30-u01-preview-isolated.json',import.meta.url)));
 assert.equal(e.strictObservationReplay,e.measurements.length);assert.ok(e.measurements.length);
 const points={...U01_TARGETS.fixed,...U01_TARGETS.normal},names=new Set();
 for(const r of e.measurements){
  const k=[r.station,r.point].join(':');assert.ok(!names.has(k));names.add(k);assert.equal(r.EDM,'PR');
  const v=points[r.point].map((p,i)=>p-U01_ST[r.station][i]);const d=Math.hypot(...v),HA=(Math.atan2(v[0],v[1])*180/Math.PI+360)%360,VA=Math.acos(v[2]/d)*180/Math.PI;
  assert.ok(Math.abs(r.distance-d)<.00025);assert.ok(Math.abs(r.HA-HA)<.001);assert.ok(Math.abs(r.VA-VA)<.001);
 }
 if(e.strictIsolatedMissionReceipt){
  assert.equal(e.measurements.length,12);assert.ok(e.grade);
  for(const s of ['D1','D2'])for(const p of ['ORI','P1','P2','P3','P4','EXT_CTRL'])assert.ok(names.has(s+':MEAS_U01_'+p));
 }
});
