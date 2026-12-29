import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Evaluate the production renderer-bound mount lifecycle with a controlled
// async installation, not fake observations or artificial mission acceptances.
const src=readFileSync(new URL('../../field/src/career-shell/career-site-adapter.mjs',import.meta.url),'utf8');
const start=src.indexOf('  let f02World=null, f02Load=null, f02Error=null;');
const end=src.indexOf('\n  }',src.indexOf('function loadF02IfSelected(',start))+4;
assert.ok(start>0 && end>start);
function mount({childState='loading'}={}) {
  const calls={install:0,sync:[],refresh:[],draw:0}, shell={mission:'F01',stationId:'K1'};
  let complete;
  const child={__geoSharedF02:{diag:()=>({state:childState})},postMessage:(m,o)=>calls.refresh.push([m.type,o])};
  const globals={renderer:{},SITE_ROOT:{},parseGLB(){},ready:true,disposed:false,instrumentLocked:true,
    F02_VISUAL_ENABLED:true,window:{__shell:{getWorldContext:()=>shell}},
    document:{getElementById:()=>({contentWindow:child})},location:{origin:'https://test.invalid'},console,
    requestDraw:()=>calls.draw++,
    installF02World:()=>{calls.install++;return new Promise(r=>{complete=()=>r({loaded:true,sync:c=>calls.sync.push(c.stationId)})})}};
  const ctx=vm.createContext(globals);
  const api=vm.runInContext(src.slice(start,end)+';({loadF02IfSelected,ensureF02World,world:()=>f02World})',ctx);
  return {calls,shell,globals:ctx,api,complete:()=>complete()};
}
test('F01 remains lazy; same-document F02 installs once for changes, poll, and both stations',async()=>{
  const {calls,shell,api,complete}=mount();
  api.loadF02IfSelected(shell);assert.equal(calls.install,0);
  Object.assign(shell,{mission:'F02',stationId:'S1'});api.loadF02IfSelected(shell);api.loadF02IfSelected(shell);
  const ready=api.ensureF02World();assert.equal(calls.install,1);complete();await ready;
  assert.equal(api.world().loaded,true);assert.deepEqual(calls.sync,['S1']);assert.equal(calls.draw,1);
  shell.stationId='S2';api.loadF02IfSelected(shell);assert.equal(calls.install,1);assert.deepEqual(calls.refresh,[]);
});
test('late assets wake only a timed-out real optical client on the same origin',async()=>{
  const {calls,shell,api,complete}=mount({childState:'error'});Object.assign(shell,{mission:'F02',stationId:'S1'});
  api.loadF02IfSelected(shell);const ready=api.ensureF02World();complete();await ready;
  assert.deepEqual(calls.refresh,[['career:f02-world-refresh','https://test.invalid']]);
});
test('an obsolete mount never updates a new renderer or signals its child',async()=>{
  const {calls,globals,api,complete}=mount({childState:'error'});const ready=api.ensureF02World();
  globals.disposed=true;complete();await ready;assert.equal(api.world(),null);assert.equal(calls.draw,0);assert.deepEqual(calls.refresh,[]);
});
