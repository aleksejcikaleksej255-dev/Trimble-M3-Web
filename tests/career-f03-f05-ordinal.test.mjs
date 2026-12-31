import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {MISSIONS_06_10} from '../field/later-career/ec/modules/specs-06-10.mjs';
import {FIRST_TWENTY_ORDER} from '../field/career/mission-briefs-17.mjs';

test('U01/U02 use actual campaign ordinals in badge and order, independent workshop preview remains unchanged',()=>{
 const src=fs.readFileSync(new URL('../field/later-career/ec/modules/shell-06-10.mjs',import.meta.url),'utf8');
 const expr=src.match(/const missionNumber=([^;]+);/)[1];
 const number=Function('production','missionId','spec','return '+expr);
 for(const id of ['F03','F04','F05','U01','U02']){
   assert.equal(number(true,id,MISSIONS_06_10[id]),FIRST_TWENTY_ORDER.indexOf(id)+1);
   assert.equal(number(false,id,MISSIONS_06_10[id]),MISSIONS_06_10[id].number);
 }
 assert.equal(src.split('№${missionNumber}').length-1,2);
 assert.doesNotMatch(src,/Первые десять заданий приняты/);
});
