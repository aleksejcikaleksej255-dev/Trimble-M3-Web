import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,dispatch,restore} from '../../field/later-career/u03/missions.mjs';
import {sameSurveyJournal} from '../../field/later-career/common/survey-journal-equality.mjs';
const events=JSON.parse(readFileSync(new URL('./evidence/u04-portable-first-series.json',import.meta.url)));
let base=createState('U04','regression-project');
for(const event of events){const r=dispatch(base,event);assert.ok(r.ok,r.error);base=r.state;}
assert.equal(base.observations.length,11);
const copy=()=>structuredClone(base);
test('observed Chromium/Node difference on Nikon N_LOW restores without changing the saved journal',()=>{
  const s=copy(), o=s.observations[10];
  assert.equal(o.target,'N_LOW');
  for(const name of ['point','enu']) {
    assert.ok(Math.abs(o[name][1]-55.54003290045956)<1e-12);
    o[name][1]=o[name][1]===55.54003290045956 ? 55.54003290045955 : 55.54003290045956;
  }
  const bytes=JSON.stringify(s);
  assert.ok(restore(s)); assert.equal(JSON.stringify(s),bytes);
});
test('millimetre changes, nonfinite geometry, native values, links and structural changes still fail',()=>{
  for (const change of [
    o=>{o.point[1]+=.001},o=>{o.enu[1]+=.001},o=>{o.point[1]=NaN},
    o=>{o.native.hzDeg+=1e-12},o=>{o.native.focused=false},
    o=>{o.id+='x'},o=>{o.setupRevision+=1e-12},o=>{delete o.target},o=>{o.unexpected=true}
  ]) {const s=copy();change(s.observations[10]);assert.equal(restore(s),null);}
});
test('round-off on derived physical reports only; raw events and grading fields compare exactly',()=>{
  const a={events:[{hzDeg:33}],receipt:{repeat:{deltaMm:[9,-12],relative:.0012},mandatoryPercent:100,accepted:true}};
  const b=structuredClone(a);b.receipt.repeat.deltaMm[0]+=1e-12;assert.ok(sameSurveyJournal(a,b));
  b.receipt.repeat.deltaMm[0]+=.001;assert.equal(sameSurveyJournal(a,b),false);
  for(const field of ['event','progress','accept','extra']){
    const c=structuredClone(a);
    if(field==='event')c.events[0].hzDeg+=1e-12;
    if(field==='progress')c.receipt.mandatoryPercent-=1e-12;
    if(field==='accept')c.receipt.accepted=false;
    if(field==='extra')c.events[0].x=0;
    assert.equal(sameSurveyJournal(a,c),false);
  }
});
