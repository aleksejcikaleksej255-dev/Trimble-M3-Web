import test from 'node:test';
import assert from 'node:assert/strict';
import {u02PanelReady} from '../field/career/u02-panel-ready.mjs';
function el(options={}) {
  return {disabled:false,hidden:false,textContent:'',getClientRects:()=>[{}],closest:()=>null,...options};
}
function fixture(phase, names, options={}) {
  const controls = new Map(names.map(name=>[name,el()]));
  const journal = el({querySelector:selector=>controls.get(selector.match(/="(.+)"/)[1])});
  const stage = el();
  const mission = {
    state:{missionId:'U02',u02:{phase,stationId:phase==='observe'?'FWD-2':null}},
    getDevStatus:()=>({activeMode:options.mode||'overview'}),
    isIframeReady:()=>Boolean(options.iframeReady),
    setMode(){throw Error('Host must never force the native instrument');},
  };
  const doc = {querySelector:s=>({'#ecmStage':stage,'#u02SumsBox':journal,'#ecmInstFrame':options.native})[s]};
  return {doc,mission,controls,journal};
}
for(const [phase,names] of Object.entries({route:['stairs'],setup:['setup'],branch:['clean','suspect'],observe:['open'],repeat:['repeat'],'report-ready':['report']})){
  test(`U02 ${phase} starts through its actual enabled action, without an iframe`,()=>{
    const {doc,mission,controls}=fixture(phase,names);
    assert.equal(u02PanelReady(doc,mission),true);
    for(const action of controls.values())action.disabled=true;
    assert.equal(u02PanelReady(doc,mission),false);
  });
}
test('Empty or error pages, hidden and wrong-phase controls do not pass',()=>{
  assert.equal(u02PanelReady({querySelector:()=>null},null),false);
  const wrong=fixture('route',['open']);assert.equal(u02PanelReady(wrong.doc,wrong.mission),false);
  const hidden=fixture('route',['stairs']);hidden.controls.get('stairs').closest=()=>({});assert.equal(u02PanelReady(hidden.doc,hidden.mission),false);
  const incompatible=fixture('setup',['setup']);incompatible.mission.state.missionId='U01';assert.equal(u02PanelReady(incompatible.doc,incompatible.mission),false);
});
test('Already accepted local journal can recover failed Career receipt confirmation',()=>{
  const {doc,mission}=fixture('accepted',[]);assert.equal(u02PanelReady(doc,mission),false);
  mission.state.passed=true;mission.state.u02.grade={passed:true};assert.equal(u02PanelReady(doc,mission),true);
});
function nativeDoc({url='http://localhost/Trimble-M3-Web/field/later-career/instruments/south-dl-202-ec.html?ecMission=U02',station='FWD-2',bridge=true,bodyButton=true,key=false}={}){
  const chip=el({textContent:station+' · задняя рейка'});
  return el({clientWidth:660,contentWindow:{location:{href:url},__dlBridge:{active:bridge}},contentDocument:{body:{},readyState:'complete',querySelector:s=>({'#ecDlChip':chip,'#dlPanel[open] #dlFire':key?el():null,'button[data-view="panel"]':bodyButton?el():null})[s]}});
}
test('Player-activated SOUTH accepts a real current setup and visible native body/panel, never blank/loading/foreign iframe',()=>{
  for(const native of [nativeDoc(),nativeDoc({bodyButton:false,key:true})]){
    const s=fixture('observe',['open'],{mode:'instrument',iframeReady:true,native});assert.equal(u02PanelReady(s.doc,s.mission),true);
  }
  for(const native of [undefined,nativeDoc({url:'about:blank'}),nativeDoc({station:'FWD-1'}),nativeDoc({bridge:false}),nativeDoc({bodyButton:false,key:false}),nativeDoc({url:'http://localhost/other?ecMission=U02'})]){
    const s=fixture('observe',['open'],{mode:'instrument',iframeReady:true,native});assert.equal(u02PanelReady(s.doc,s.mission),false);
  }
  const waiting=fixture('observe',['open'],{mode:'instrument',native:nativeDoc()});assert.equal(u02PanelReady(waiting.doc,waiting.mission),false);
  const invalidPhase=fixture('route',['stairs'],{mode:'instrument',iframeReady:true,native:nativeDoc()});assert.equal(u02PanelReady(invalidPhase.doc,invalidPhase.mission),false);
});
