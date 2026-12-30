import assert from 'node:assert/strict';
import {modelBuffer} from '../field/src/career-optical-live-reference/model-buffer.mjs';

const original = new Uint8Array([1, 2, 3]);
globalThis.window = {};
globalThis.parent = {GeoCareerSite3D: {
  copyModelBytes: (file, hash) =>
    file === 'scene.glb' && hash === 'expected' ? original.buffer.slice(0) : null,
}};
let requests = 0;
globalThis.fetch = async () => {
  requests++;
  return new Response(new Uint8Array([4]));
};
const load = hash => modelBuffer('scene.glb', 'scene.glb', hash);
const bytes = new Uint8Array(await load('expected'));
assert.deepEqual(bytes, original);
bytes[0] = 9;
assert.equal(original[0], 1);
assert.equal(requests, 0);
assert.deepEqual(new Uint8Array(await load('other')), new Uint8Array([4]));
globalThis.parent = window;
await load('expected');
assert.equal(requests, 2);
