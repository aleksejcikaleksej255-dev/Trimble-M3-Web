import test from 'node:test';
import assert from 'node:assert/strict';
import {sameF09Replay} from '../../field/native1821/15-18/f09-replay-equality.mjs';
const replayed = {grade:{passed:true,metrics:{independent:{predictedAz:53.13010152140862,angleErrorDeg:.000003535088808348519,predictedHD:10}}},trace:{independent:{predictedAz:53.13010152140862,angleErrorDeg:.000003535088808348519}},rows:[{haDeg:21}],events:[{type:'shot',id:'regression-only',row:{haDeg:21}}],passed:true};
const saved=structuredClone(replayed);
for (const a of [saved.grade.metrics.independent,saved.trace.independent]) {
  a.predictedAz=53.130101521408676;
  a.angleErrorDeg=.000003535088694661681;
}
test('exact F09 angular differences observed between Chromium and Node do not invalidate the actual journal',()=>{
  const original=JSON.stringify(saved);
  assert.ok(sameF09Replay(replayed,saved));assert.equal(JSON.stringify(saved),original);
});
test('raw event angles, coordinates, control distances and verdicts are never relaxed',()=>{
  for (const modify of [
    s=>{s.events[0].row.haDeg+=1e-12},s=>{s.rows[0].haDeg+=1e-12},
    s=>{s.grade.metrics.independent.predictedHD+=.001},s=>{s.grade.passed=false},
    s=>{s.trace.independent.predictedAz+=.001},s=>{s.grade.metrics.independent.angleErrorDeg+=1e-6},
    s=>{delete s.trace.independent.predictedAz},s=>{s.trace.independent.angleErrorDeg='0'},
    s=>{s.trace.independent.extra=0}
  ]) {const broken=structuredClone(saved);modify(broken);assert.equal(sameF09Replay(replayed,broken),false);}
});
