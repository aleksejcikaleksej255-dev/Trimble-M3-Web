import test from 'node:test';
import assert from 'node:assert/strict';
import {f05Guidance} from '../field/later-career/ec/modules/f05-guidance.mjs';
import {F05_OFFSETS,MISSIONS_06_10} from '../field/later-career/ec/modules/specs-06-10.mjs';
import {createState0610,gradeF03,gradeF04,gradeF05,saveState0610} from '../field/later-career/ec/modules/engine-06-10.mjs';

// Guidance projections only (not simulated measurements and not proof of mission completion).
const fresh=()=>createState0610('F05',{storage:null});
const seen=(s,node,extras={})=>s.observations.push({id:'J'+s.observations.length,nodeName:node,stationId:s.stationId,f05StationRevision:s.f05.stationRevision,f05Seq:s.observations.length+1,f05Valid:true,...extras});
const placed=(s,x)=>{s.offsets[x.id]={revision:F05_OFFSETS.indexOf(x)+1,enu:x.enu,boundSeq:s.observations.length};};

test('a reflector shot is not placement; station 2 comes only after four placements',()=>{
 const s=fresh();
 assert.equal(f05Guidance(s).node,'MEAS_REF_K1_PRISM');
 seen(s,'MEAS_REF_K4_PRISM');seen(s,'MEAS_PARTNER_PRISM',{f05TargetRevision:s.f05.partnerRevision});
 for(const x of F05_OFFSETS) {
   assert.equal(f05Guidance(s).station,'ST1');
   assert.equal(f05Guidance(s).label,x.id);
   placed(s,x);
 }
 assert.deepEqual(f05Guidance(s).enu,MISSIONS_06_10.F05.stations.ST2.enu);
});

test('ST2 checks every current stake including both B ends; stale, wrong and pre-orientation rows do not count',()=>{
 const s=fresh();s.stationId='ST2';
 assert.equal(f05Guidance(s).station,'ST1');
 F05_OFFSETS.forEach(x=>placed(s,x));
 seen(s,'MEAS_OFF_1A',{f05StakeRevision:1,f05TargetRevision:1});
 assert.equal(f05Guidance(s).node,'MEAS_REF_K2_PRISM');
 seen(s,'MEAS_REF_K2_PRISM');
 seen(s,'MEAS_OFF_1A',{f05Valid:false,f05StakeRevision:1,f05TargetRevision:1});
 seen(s,'MEAS_OFF_1A',{f05StakeRevision:2,f05TargetRevision:2});
 for(const x of F05_OFFSETS){
  assert.equal(f05Guidance(s).node,x.nodeName);
  const rev=s.offsets[x.id].revision;
  seen(s,x.nodeName,{f05StakeRevision:rev,f05TargetRevision:rev});
 }
 assert.equal(f05Guidance(s),null);
 // A second backsight must not erase the existing independent series.
 seen(s,'MEAS_REF_K4_PRISM');assert.equal(f05Guidance(s),null);
 // Re-occupying the station requires another orientation.
 s.f05.stationRevision++;assert.equal(f05Guidance(s).node,'MEAS_REF_K2_PRISM');
});

for (const [id,grade] of [['F03',gradeF03],['F04',gradeF04],['F05',gradeF05]]){
 test(id+': blank or plausible typed answers without native measurements never pass, even after reload',()=>{
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const options={storage,storageScope:'career',storagePrefix:'test.'};
  const s=createState0610(id,options);
  const answer={checkH:100.12,deltaMm:0,crewVerdict:'Отклонить',crewShiftMm:250,hdK1A1:40,diagonalM:56.604,spanM:12,offsetM:2,direction:'к линии ограждения (+v / +u)'};
  assert.equal(grade(s,answer).passed,false);
  saveState0610(s,storage,options);
  const restored=createState0610(id,options);assert.equal(restored.passed,false);assert.equal(restored.observations.length,0);
  assert.equal(grade(restored,answer).passed,false);
 });
}

import {bindOverviewLandmark} from '../field/later-career/ec/modules/overview-landmark.mjs';
import {u01Guidance} from '../field/later-career/ec/modules/u01-measurement.mjs';
import {currentTargetU02} from '../field/later-career/ec/modules/u02-field.mjs';
import {ensureU02,eventU02} from '../field/later-career/ec/modules/u02-state.mjs';

for (const mode of ['training','practice','pro']) {
 test('visible point control works without aiming or an observation in all five missions: '+mode,()=>{
  for(const id of ['F03','F04','F05','U01','U02']){
   const state=createState0610(id,{storage:null});
   if(id==='U02')ensureU02(state);
   state.mode=mode==='pro'?'control':'training';
   const button={},moves=[];
   const target=()=>id==='U02'?currentTargetU02(state):id==='U01'?u01Guidance(state):id==='F05'?f05Guidance(state):MISSIONS_06_10[id].guidanceTargets[0];
   const refresh=bindOverviewLandmark(button,target,enu=>moves.push(enu));
   refresh();
   if(id==='U02'){
    assert.equal(button.hidden,true);assert.equal(button.disabled,true);button.onclick();assert.deepEqual(moves,[]);
    assert.equal(eventU02(state,{type:'route',route:'stairs'}).ok,true);
    assert.equal(eventU02(state,{type:'setup',setupId:'FWD-1',revision:1}).ok,true);
    refresh();
   }
   assert.equal(button.hidden,false,id);assert.equal(button.disabled,false,id);
   const before=JSON.stringify(state);button.onclick();
   assert.deepEqual(moves,[target().enu],id);assert.equal(JSON.stringify(state),before,id);
  }
 });
}
