import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhysicalDynamicUpdates} from '../field/later-career/ec/modules/physical-dynamic-updates.mjs';
function message(id,pos,rev,visible=true){return {type:'ec:set-dynamic',id,visible,positionENU:pos,...(rev===undefined?{}:{f05TargetRevision:rev})};}
test('real F04/F05 input sets: identical targets do not force redraws, moved targets retain exact order and state',()=>{
 for(const size of [7,5]){
  const cache=createPhysicalDynamicUpdates(),expect=new Map(),actual=new Map(),changes=[];
  let old=0,newPaint=0;
  const n=Array.from({length:size},(_,i)=>message('p'+i,[i,3,0],size===5?1:undefined,!!i));
  for (const [j,delta] of [0,.25,.25,.5].entries()){
   const msgs=n.map((x,i)=>({...x,positionENU:i===1?[1+delta,3,0]:[...x.positionENU]}));
   for(const m of msgs){expect.set(m.id,m);old++;cache.deliver(m,x=>{actual.set(x.id,x);newPaint++;changes.push(x.id);return true;});}
   assert.deepEqual(actual,expect);assert.equal(newPaint,size+[0,1,1,2][j]);
  }
  assert.equal(old,size*4);assert.deepEqual(changes.slice(size),['p1','p1']);
  cache.reset();assert.equal(cache.deliver(actual.get('p1'),()=>true),true);
 }
});
test('new F05 physical target revision, visibility, orientation, reconnect or failed binding cannot be skipped',()=>{
 const cache=createPhysicalDynamicUpdates(),m=message('glass',[10,20,1.05],1);
 let n=0;const paint=()=>{n++;return true;};
 assert.equal(cache.deliver(m,paint),true);assert.equal(cache.deliver({...m},paint),false);
 for(const x of [{...m,f05TargetRevision:2},{...m,visible:false},{...m,rotationZ:.1},m])assert.equal(cache.deliver(x,paint),true);
 cache.reset();assert.equal(cache.deliver(m,()=>false),true);assert.equal(cache.deliver(m,paint),true);
 const extra={...m,newRenderProperty:true};assert.equal(cache.deliver(extra,paint),true);assert.equal(cache.deliver(extra,paint),true);
 assert.equal(n,8);
});

test('cold init still applies the full scene; its first identical live transform is already satisfied',()=>{
 const cache=createPhysicalDynamicUpdates(),m=message('glass',[10,20,1.05],1);
 let initialInstalls=0,live=0;
 for(let epoch=0;epoch<2;epoch++){
  cache.reset();initialInstalls++;cache.noteInitialized(m,true);
  assert.equal(cache.deliver(m,()=>{live++;return true}),false);
  assert.equal(cache.deliver({...m,f05TargetRevision:2},()=>{live++;return true}),true);
 }
 assert.equal(initialInstalls,2);assert.equal(live,2);
});
