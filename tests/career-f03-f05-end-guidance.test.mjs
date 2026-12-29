import test from 'node:test';
import assert from 'node:assert/strict';
import {MISSIONS_06_10 as m,F04_BATTERBOARDS as B} from '../field/later-career/ec/modules/specs-06-10.mjs';
import {f03GuidanceFor,f04GuidanceFor} from '../field/later-career/ec/modules/f03-f04-guidance.mjs';
// UI selector data only. These rows deliberately have NO optical readings and
// cannot be credited/persisted as completed surveys by either mission engine.
test('F03: after all eleven targets the guide stops; latest wrong break code points back to its own edge',()=>{
 const rows=m.F03.guidanceTargets.map(t=>({stationId:t.station,nodeName:t.node,breakCode:t.node.includes('BOT')?'низ уступа':t.node.includes('TOP')?'верх уступа':'обычная'}));
 assert.equal(f03GuidanceFor([]).node,'MEAS_TRI_P0');assert.equal(f03GuidanceFor(rows),null);
 assert.equal(f03GuidanceFor(rows.slice(0,-1)).node,'MEAS_BACKSLOPE');
 const mis={...rows[4],breakCode:'обычная'};
 assert.equal(f03GuidanceFor([...rows,mis]).node,mis.nodeName);assert.match(f03GuidanceFor([...rows,mis]).hint,/низ уступа/);assert.equal(f03GuidanceFor([...rows,mis,rows[4]]),null);
});
const st=()=>({stationId:'K4',partnerENU:[20,20,0],f04Repair:{stationRev:1,boardRev:5},batterboards:Object.fromEntries(B.map((b,i)=>[b.id,{enu:b.enu,f04Generation:i+1,f04PlacedOrdinal:4+i}]))});
const row=(s,n,i,b=5)=>({stationId:s,nodeName:n,f04Meta:{stationRev:s==='K1'?0:1,boardRev:b,ordinal:i}});
const crew=[row('K1','MEAS_REF_K2_PRISM',1,0),row('K1','WRONG_CREW_A1',2,0)];
const bs=row('K4','MEAS_REF_K1_PRISM',20),aw=row('K4','MEAS_BB_AW',21),dw=row('K4','MEAS_BB_DW',22);
test('F04: early K4 with no crew or incomplete boards cannot claim completed control',()=>{
 const s=st();assert.equal(f04GuidanceFor(s,[bs]).station,'K1');delete s.batterboards[B[2].id];
 assert.match(f04GuidanceFor(s,[...crew,bs]).hint,/пять/);
 assert.equal(f04GuidanceFor(st(),[row('K1','WRONG_CREW_A1',1),row('K1','MEAS_REF_K2_PRISM',2),bs]).station,'K1');
});
test('F04: independent control requires two real targets after a common current backsight, not a stale board or midpair reorientation',()=>{
 const s=st();assert.equal(f04GuidanceFor(s,crew).node,'MEAS_REF_K1_PRISM');
 assert.equal(f04GuidanceFor(s,[...crew,row('K4','MEAS_REF_K1_PRISM',18,3),row('K4','MEAS_BB_AW',19,3),bs]).node,'MEAS_BB_AW');
 assert.equal(f04GuidanceFor(s,[...crew,bs,aw]).node,'MEAS_BB_DW');
 assert.equal(f04GuidanceFor(s,[...crew,bs,aw,row('K4','MEAS_REF_K2_PRISM',21.5),dw]).node,'MEAS_BB_AW');
 assert.equal(f04GuidanceFor(s,[...crew,bs,aw,dw]),null);
 assert.equal(f04GuidanceFor(s,[...crew,bs,aw,dw,row('K4','MEAS_REF_K2_PRISM',23)]),null);
});
