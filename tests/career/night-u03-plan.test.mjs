import test from 'node:test';
import assert from 'node:assert/strict';
import {SPECS} from '../../field/later-career/u03/geometry-data.mjs';
import {surveyPlanPoints} from '../../field/later-career/u03/plan-points.mjs';

for (const station of ['S1', 'S2']) test('U03: finite map coordinates, no scalar tolerances rendered, '+station, () => {
  const spec = SPECS.U03, points = surveyPlanPoints(spec, station);
  assert.deepEqual(Object.keys(points).sort(), ['B1','B2','C1','C2','K1','K2',station].sort());
  for (const [e,n] of Object.values(points)) {
    assert.ok(Number.isFinite(e)); assert.ok(Number.isFinite(n));
  }
  assert.deepEqual(points[station], spec.stations[station].foot);
  assert.deepEqual(points.K1, [57,55]); assert.deepEqual(points.K2, [63,55]);
});
