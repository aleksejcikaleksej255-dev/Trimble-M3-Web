import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Evaluate the production renderer-bound mount lifecycle with a controlled
// async installation, not fake observations or artificial mission acceptances.
const src=readFileSync(new URL('../../field/src/career-shell/career-site-adapter.mjs',import.meta.url),'utf8');
const start=src.indexOf('  let f02World=null, f02Load=null, f02Error=null;');
const end=src.indexOf('\n  }',src.indexOf('function retryF02OnOpen(',start))+4;
assert.ok(start>0 && end>start);
function mount({childState='loading',failMessage=null}={}) {
  const calls={install:0,sync:[],refresh:[],draw:0}, shell={mission:'F01',stationId:'K1'};
  let complete;
  const child={__geoSharedF02:{diag:()=>({state:childState})},postMessage:(m,o)=>calls.refresh.push([m.type,o])};
  const globals={renderer:{},SITE_ROOT:{},parseGLB(){},ready:true,disposed:false,instrumentLocked:true,
    F02_VISUAL_ENABLED:true,window:{__shell:{getWorldContext:()=>shell}},
    document:{getElementById:()=>({contentWindow:child})},location:{origin:'https://test.invalid'},console,
    requestDraw:()=>calls.draw++,
    installF02World:()=>{calls.install++;if(failMessage)return Promise.reject(Error(failMessage));return new Promise(r=>{complete=()=>r({loaded:true,sync:c=>calls.sync.push(c.stationId)})})}};
  const ctx=vm.createContext(globals);
  const api=vm.runInContext(src.slice(start,end)+';({loadF02IfSelected,retryF02OnOpen,ensureF02World,world:()=>f02World})',ctx);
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
test('transient failure retries once on reopen, never from repeated sync or a permanent asset mismatch',async()=>{
  for (const [failMessage,second] of [['Failed to fetch',2],['Missing F02 asset bla.glb (503)',2],['F02 physical asset pin differs: bad.glb',1]]) {
    const {calls,shell,api}=mount({failMessage});Object.assign(shell,{mission:'F02',stationId:'S1'});
    api.loadF02IfSelected(shell);
    await assert.rejects(api.ensureF02World());
    for(let i=0;i<5;i++)api.loadF02IfSelected(shell);
    assert.equal(calls.install,1);
    api.retryF02OnOpen(shell);await assert.rejects(api.ensureF02World());assert.equal(calls.install,second);
    api.retryF02OnOpen(shell);api.loadF02IfSelected(shell);assert.equal(calls.install,second);
  }
  assert.match(src,/if\(next\)retryF02OnOpen\(c\)/);
});
test('the actual checked-in 24 GLBs load and switch the physical staves across S1/S2, without a GPU',async t=>{
  // Only HTTP transport and the renderer sink are substituted here. All GLBs,
  // parsing, checks of the physical asset digests, placements and station
  // visibility are production code. This is not a native measurement receipt.
  const {installF02World}=await import('../../field/f02-visual/f02-world.mjs');
  const {parseGLB}=await import('../../field/src/career-live-viewer/glb.mjs');
  const {webcrypto}=await import('node:crypto');
  const origin='https://qa.invalid', prepared=[],active=new Map();
  const oldLocation=Object.getOwnPropertyDescriptor(globalThis,'location');
  const oldCrypto=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  Object.defineProperty(globalThis,'location',{configurable:true,value:{origin}});
  if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis,'crypto',{configurable:true,value:webcrypto});
  t.after(()=>{if(oldLocation)Object.defineProperty(globalThis,'location',oldLocation);else delete globalThis.location;
    if(oldCrypto)Object.defineProperty(globalThis,'crypto',oldCrypto);else delete globalThis.crypto;});
  t.mock.method(globalThis,'fetch',async u=>{
    assert.equal(u.origin,origin);assert.ok(u.pathname.startsWith('/f02-visual/assets/'));
    return new Response(readFileSync(new URL('../../field'+u.pathname,import.meta.url)));
  });
  const sink={
    async prepare(file,data,{sourceSHA256}){assert.ok(data.json.meshes.length);assert.equal(sourceSHA256.length,64);prepared.push(file);return data;},
    instance(n){assert.ok(!active.has(n.id));active.set(n.id,false);},setAssetVisible(id,value){active.set(id,value);},
    updateAssetTransform(id,pose){assert.ok(active.has(id));assert.equal(pose.position.length,3);}
  };
  const scene=await installF02World({renderer:sink,root:origin+'/',parseGLB});
  assert.equal(scene.loaded,true);assert.equal(new Set(prepared).size,24);assert.equal(scene.instanceCount,47);
  const staves=()=>['rpa','t','rpb'].filter(n=>active.get('f02-staff-'+n));
  scene.sync({mission:'F01',stationId:'K4'});assert.deepEqual(staves(),[]);
  scene.sync({mission:'F02',stationId:'S1'});assert.deepEqual(staves(),['rpa','t']);
  scene.sync({mission:'F02',stationId:'S2'});assert.deepEqual(staves(),['t','rpb']);
});
