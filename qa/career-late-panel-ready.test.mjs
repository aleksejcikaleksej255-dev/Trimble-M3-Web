import test from 'node:test';
import assert from 'node:assert/strict';
import {lateNativePanelReady} from '../field/career/late-panel-ready.mjs';

// Minimal interface fixture: deliberately no project or observation data.
function docFor({mid='F09',title='SOUTH L-F09 → RB-L',msg='Прибор готов',tone='',action=false,
  native=true,real=true,complete=true,active=true,url=null}={}) {
  const panel={body:{},readyState:complete?'complete':'loading',
    querySelector(sel){return native ? (sel.startsWith('#dlPanel')||sel.startsWith('#nf')?{}:null):null}};
  const frame={clientWidth:840,inert:!active,contentDocument:panel,contentWindow:{
    location:{href:url??(mid==='F09'?'http://qa.invalid/Trimble-M3-Web/field/native1821/instruments/south-f08-after.html':'http://qa.invalid/Trimble-M3-Web/field/native1821/f06/optics/instruments/focus-6plus-ec.html')+'?ecMission='+mid},
    readWorld:()=>real?{scene:{},getRayMeshes(){return []}}:null,
  }};
  return {querySelector(s){
    if(s==='#n18Title')return {textContent:title};
    if(s==='#n18Status')return {textContent:msg,dataset:{tone}};
    if(s.startsWith('#n18Controls button'))return action?{}:null;
    if(s==='#n18Frame')return frame;
    return null;
  }};
}

test('F09 can open native SOUTH/FOCUS without a wrapper button in training or pro',()=>{
  assert.equal(lateNativePanelReady(docFor({msg:'Наведите на штрихкод рейки, настройте фокус и нажмите MEAS.'}),'F09'),true);
  assert.equal(lateNativePanelReady(docFor(),'F09'),true);
  assert.equal(lateNativePanelReady(docFor({url:'http://qa.invalid/field/native1821/f06/optics/instruments/focus-6plus-ec.html?ecMission=F09'}),'F09'),true);
});
test('F10 can open FOCUS after interrupted station orientation',()=>{
  assert.equal(lateNativePanelReady(docFor({mid:'F10',title:'S · Ориентирование на W2'}),'F10'),true);
});
test('native HTML, a hint/status, or a stale frame alone do not mark loading complete',()=>{
  for(const flags of [{native:false},{complete:false},{real:false},{active:false},
    {msg:''},{url:'about:blank'},{url:'http://qa.invalid/field/native1821/f06/optics/instruments/focus-6plus-ec.html?ecMission=F08'},{tone:'err'}])
    assert.equal(lateNativePanelReady(docFor(flags),'F09'),false,JSON.stringify(flags));
  assert.equal(lateNativePanelReady(docFor({title:'Загрузка задания…',action:true}),'F09'),false);
});
test('a submitted report or alternate revision after a recoverable error remains usable',()=>{
  for(const mid of ['F09','F10']){
    assert.equal(lateNativePanelReady(docFor({mid,title:'Проверка',msg:'Неверное расстояние',tone:'err',action:true,native:false}),mid),true);
    assert.equal(lateNativePanelReady(docFor({mid,title:'Не удалось открыть '+mid,msg:'Нет принятой работы',tone:'err',action:true}),mid),false);
  }
});
