// Analytic CPU cases for the production F06 calculator, not recorded field measurements.
import assert from 'node:assert/strict';
import {calculateCommonVolume} from '../field/later-career/f06/f06-engine.mjs';
const eps=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const rect=[[0,0],[4,0],[4,2],[0,2]], exclusion=[[0,0],[1,0],[1,2],[0,2]];
const tin=(coords,height)=>[[0,1,2],[0,2,3]].map(ids=>ids.map(i=>[...coords[i],height(...coords[i])]));
const flat=tin(rect,()=>10), slope=tin(rect,(x,y)=>10+x-2);
let r=calculateCommonVolume(flat,slope,rect);
eps(r.cut,4);eps(r.fill,4);eps(r.commonArea,8);eps(r.unknownArea,0);
r=calculateCommonVolume(flat,slope,rect,[exclusion]);
eps(r.cut,1);eps(r.fill,4);eps(r.excludedArea,2);eps(r.commonArea,6);
r=calculateCommonVolume(flat,[slope[0]],rect);
eps(r.commonArea,4);eps(r.unknownArea,4);
assert.throws(()=>calculateCommonVolume(flat,[slope[0],slope[0]],rect));
console.log('F06: signed cut/fill, exclusion, unknown coverage and overlapping TIN rejected');
