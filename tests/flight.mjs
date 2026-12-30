import assert from 'node:assert/strict';
import {createFlyoverDirector} from '../field/world/modules/flyover-director.mjs';

let tick;
globalThis.requestAnimationFrame = callback => {tick=callback;return 1};
globalThis.cancelAnimationFrame = () => {tick=null};
const frames=[];
let arrivals=0,skips=0;
const director=createFlyoverDirector({
  onFrame:k=>frames.push(k),
  onComplete:()=>arrivals++,
  onSkip:()=>skips++,
});
const shot={kind:'mission',durationMs:4000,posKeys:[[0,1,2],[4,5,6]],targetKeys:[[0,0,0],[1,1,1]]};
director.play(shot);
const start=performance.now();
tick(start+2000);
tick(start+4001);
assert.equal(frames.length,3);
assert.equal(frames[0],0);
assert.ok(Math.abs(frames[1]-.5)<.01);
assert.equal(frames[2],1);
assert.equal(arrivals,1);
assert.equal(tick,null);
director.play(shot);
assert.ok(director.skip());
assert.equal(director.skip(),false);
assert.equal(skips,1);
assert.equal(tick,null);
director.play(shot,{instant:true});
assert.equal(skips,2);
assert.equal(tick,null);
