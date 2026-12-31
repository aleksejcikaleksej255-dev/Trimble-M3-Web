// Run via node --test tests/career-night-15-17.test.mjs. Does not fabricate or persist measurements.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readSurveyState,nextSurveyPage} from '../field/later-career/u03/mission-entry.mjs';
import {createState,restore,SPECS,dispatch,castScene,stationOrigin,validateCompletedU03,validateCompletedU04} from '../field/later-career/u03/missions.mjs';
import {ensureU02,eventU02,recordU02,submitU02,validateCompletedU02,nextU02,journalTsv} from '../field/later-career/ec/modules/u02-state.mjs';
const project='night-test-survey';
for(const id of ['U03','U04']){
 const args={id,project,createState,restore};
 test(`${id} genuine station setup survives reload, malformed draft fails closed`,()=>{
  const initial=readSurveyState({...args,raw:null});const r=dispatch(initial,{type:'setup',station:'S1',instrument:SPECS[id].instrument});assert.ok(r.ok);
  assert.deepEqual(readSurveyState({...args,raw:JSON.stringify(r.state)}),r.state);
  assert.equal(readSurveyState({...args,raw:'{unreadable'}),null);
  assert.equal(readSurveyState({...args,project:'wrong-project',raw:JSON.stringify(r.state)}),null);
  assert.equal((id==='U03'?validateCompletedU03:validateCompletedU04)(r.state),false);
  if(id==='U03')assert.equal(dispatch(r.state,{type:'partnerSelect',target:'K1-E'}).ok,false);
 });
 test(`${id} marks used for orientation and independent control have an unobstructed physical first hit`,()=>{
  for(const [station,setup] of Object.entries(SPECS[id].stations)) {
   const s=dispatch(createState(id,project),{type:'setup',station,instrument:SPECS[id].instrument}).state;
   const o=stationOrigin(s);
   for(const target of [setup.back,setup.check]){
    const hit=castScene(s,SPECS[id].controls[target].map((c,i)=>c-o[i]));assert.equal(hit?.node,'MEAS_'+target);assert.equal(hit.material,'SurveyMark');
   }
  }
 });
}
test('standalone career redirects resolve physically and preserve project/level across native runtime boundary',()=>{
 for(const [id,next] of [['u03','U04'],['u04','F09']])for(const mode of ['training','practice','pro']){
  const target=nextSurveyPage(next,new URL('../field/later-career/'+id+'/index.html',import.meta.url),project,mode);
  assert.equal(target.searchParams.get('level'),mode);assert.equal(target.searchParams.get('careerProject'),project);target.search='';assert.ok(existsSync(target),target.href);
 }
});
test('U02 rejects premature submission and invalid readings; selected route and station replay with empty journal',()=>{
 const state={missionId:'U02'};ensureU02(state);assert.equal(submitU02(state,{}).passed,false);
 assert.equal(eventU02(state,{type:'route',route:'street'}).ok,true);assert.equal(state.u02.phase,'route');
 assert.equal(eventU02(state,{type:'route',route:'stairs'}).ok,true);assert.equal(eventU02(state,{type:'setup',setupId:'FWD-1',revision:1}).ok,true);
 assert.equal(recordU02(state,{}).ok,false);const reloaded=JSON.parse(JSON.stringify(state));ensureU02(reloaded);assert.deepEqual(nextU02(reloaded.u02),{setupId:'FWD-1',role:'BS',revision:1});
 assert.equal(reloaded.observations.length,0);assert.equal(validateCompletedU02(reloaded),false);assert.equal(journalTsv(reloaded.u02).split('\r\n').length,1);
});
