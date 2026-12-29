// Form-component tests only. No career storage, observations or receipts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {previousEntry,spacingEvidence} from '../field/native1821/report-retry.mjs';

test('initial reports do not reveal an expected result or a stale submission',()=>{
  for (const grade of [undefined,null,{passed:true}])
    assert.equal(previousEntry({grade,submission:{X:'1111.2'}},'X'),'');
});
test('reloading a rejected form retains only the original learner entries',()=>{
  const stored={grade:{passed:false,metrics:{X:1003.1}},
    submission:{X:'1003,11',Y:'2240.012',orientationDeg:'17',heightH:'92.000',spacingM:0,plan:'HOLD',height:'OUT',p02:'ACCEPT'}};
  const restored=JSON.parse(JSON.stringify(stored));
  for (const [k,v] of Object.entries(stored.submission)) assert.equal(previousEntry(restored,k),String(v));
  assert.equal(previousEntry(restored,'W4Az'),'');
  assert.equal(previousEntry({grade:{passed:false},submission:{spacingM:null}},'spacingM'),'');
});
test('F10 measured deltas are not in the replaceable error output',()=>{
  const form=[],status={textContent:''},controls={ownerDocument:{createElement:()=>({})},append:e=>form.push(e)};
  spacingEvidence(controls,[3,7,9],[7.8,13.4,8]);
  status.textContent='Неверное межосевое расстояние.';
  assert.equal(form[0].textContent,'Измерено ΔE 4.800 м · ΔN 6.400 м');
  assert.doesNotMatch(form[0].textContent,/8\.000/);
});
