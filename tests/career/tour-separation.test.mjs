import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlyoverDirector } from '../../field/world/modules/flyover-director.mjs';

test('skip intro, finish arrival, advance lesson or skip only that lesson', t => {
  const events = [];
  const camera = [[0,0,1],[1,1,1]];
  const director = createFlyoverDirector({
    onComplete: (_, shot) => events.push('complete '+shot.kind),
    onSkip: (_, shot) => events.push('skip '+shot.kind)
  });
  const play = kind => director.play({kind, durationMs:24000, posKeys:camera, targetKeys:camera});
  const old = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame];
  let frame;
  globalThis.requestAnimationFrame = fn => {frame = fn; return 1};
  globalThis.cancelAnimationFrame = () => { frame = null };
  t.after(() => {
    [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] = old;
  });
  play('intro');
  director.skip();
  play('arrival');
  director.nextTrainingStep();
  assert.equal(director.getProgress(),0);
  frame(performance.now()+25000);
  play('training-tour');
  director.nextTrainingStep();
  assert.equal(director.getProgress(), .37);
  director.nextTrainingStep();
  assert.equal(director.getProgress(), .65);
  director.nextTrainingStep();
  play('training-tour');
  director.skip();
  assert.deepEqual(events,['skip intro','complete arrival','complete training-tour','skip training-tour']);
  assert.equal(director.isPlaying(), false);
});
