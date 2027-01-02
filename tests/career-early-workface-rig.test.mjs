import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {manifestToVisibleRig,createVisibleNightRig,packUniforms} from '../field/src/career-visible-night-rig/visible-night-rig.mjs';
import {createShiftLighting} from '../field/src/career-shift-lighting/shift-lighting.mjs';
const read=f=>JSON.parse(fs.readFileSync(new URL('../field/tools/'+f,import.meta.url)));
const workface=read('career-early-construction-courtyard/manifest-stage5-early-workface.json');
const legacy=read('career-visible-assembly/manifest.json');

test('both authored early rigs accepted; decorative views remain outside survey camera set',()=>{
 const original=JSON.stringify(workface),site=manifestToVisibleRig(workface);
 assert.equal(JSON.stringify(workface),original);
 assert.equal(manifestToVisibleRig(legacy).revision,'vis5-9f6591de');
 assert.deepEqual(site.cameras.map(x=>x.id),['hero','overview','K1','K4','yard']);
 assert.deepEqual(site.source.map(x=>[x.id,x.propId]),[
  ['warm-east-work','floodlight-00'],['warm-east-two','floodlight-01'],
  ['crane-work','floodlight-02'],['west-edge','floodlight-03'],['service-work','floodlight-04']
 ]);
});

test('reject incomplete, hybrid or duplicate rigs, invalid camera roles and displaced or malformed lamp geometry',()=>{
 for(const change of [
  m=>m.lights.pop(),m=>m.lights[1]=m.lights[0],m=>m.lights[1].id='work-cabin',
  m=>m.cameras.pop(),m=>m.cameras[1]=m.cameras[0],m=>m.cameras[6].id='unknown',
  m=>m.cameras[6].visualOnly=false,m=>m.cameras[6].notSurveyStation=false,
  m=>m.cameras[6].notInstrumentOcular=false,m=>m.cameras[6].lensMM=0,
  m=>m.cameras[6].target=m.cameras[6].position,m=>m.lights[1].position=m.lights[0].position,
  m=>m.lights[3].position[2]+=.4,m=>m.lights[0].target=m.lights[0].position,
  m=>m.lights[1].powerW=0,m=>m.nodes.find(n=>n.id==='floodlight-01').scale[0]=1.7
 ]){const m=structuredClone(workface);change(m);assert.throws(()=>manifestToVisibleRig(m))}
});

test('five render-only lamps at every quality; original attempt lock and revision guards remain authoritative',()=>{
 for(const quality of ['mobile','balanced','detail'])for(const shift of ['day','evening','night']){
  const f=createVisibleNightRig(workface,{createShiftLighting,quality,shift}).frame();
  assert.equal(f.shift,shift);assert.equal(f.renderOnly,true);assert.equal(packUniforms(f).spotCount,5);
  assert.equal(f.budget.spotShadowCount,0);assert.ok(f.spots.every(s=>Number.isFinite(s.gain)));
  if(shift!=='day')assert.ok(f.spots.some(s=>s.gain>0));
 }
 const c=createVisibleNightRig(workface,{createShiftLighting});
 const b={attemptId:'test',stageRevision:'5',geometryRevision:'geometry',visibilityRevision:'visibility',
  weatherRevision:'weather',rigId:c.site.rig.id,rigRevision:c.site.revision,shift:'evening'};
 assert.throws(()=>c.beginAttempt({...b,rigRevision:'wrong'}),/revision/);
 const saved=c.beginAttempt(b);assert.equal(c.frame().locked,true);assert.equal(c.frame().shift,'evening');
 assert.throws(()=>c.setShift('night'),/locked/);c.endAttempt('test');
 c.restoreAttempt(saved,b);assert.equal(c.frame().locked,true);c.endAttempt('test');
 assert.ok(c.setShift('night',{durationMs:0}));assert.equal(c.frame().shift,'night');
});
