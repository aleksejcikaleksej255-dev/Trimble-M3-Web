import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {MISSIONS_06_10 as missions,INSTRUMENT_HI} from '../field/later-career/ec/modules/specs-06-10.mjs';
import {F03_MESH_SHA} from '../field/later-career/ec/modules/f03-physical-data.mjs';
import {verifyF05OpticalAsset} from '../field/later-career/ec/modules/f05-optics-repair.mjs';
import {createHash} from 'node:crypto';

// Exercise the production Pages alias map, including the shared/deduplicated binaries.
const field=new URL('../field/',import.meta.url), mount='/Trimble-M3-Web/field/';
const location=new URL('https://example.test'+mount+'later-career/production/f03.html');
const context={URL,Request,location,document:{baseURI:location.href},window:{},XMLHttpRequest:class{},Element:class{}};
for(const name of ['Image','Script','IFrame','Link','Media','Video','Source','Anchor'])context['HTML'+name+'Element']=class{};
vm.runInNewContext(fs.readFileSync(new URL('pages-bridge.js',field),'utf8'),context);
function resource(rel) {
  const request=new URL('../'+rel,location).href;
  const resolved=new URL(context.window.__geoPagesTransport(request));
  assert.ok(resolved.pathname.startsWith(mount),rel);
  return new URL(decodeURIComponent(resolved.pathname.slice(mount.length)),field);
}
for (const id of ['F03','F04','F05']) test(id+': published FOCUS, native HTML and playable assets resolve via the real Pages transport',async()=>{
 const spec=missions[id];
 assert.match(spec.instrument,/FOCUS/);
 for(const rel of [spec.instrumentPage.split('?')[0],spec.instrumentGlb,...new Set(spec.assets.map(a=>a.file))]){
  const buf=fs.readFileSync(resource(rel));
  if(rel.endsWith('.html')){assert.match(buf.toString(),/id="nf"/);continue;}
  assert.equal(buf.toString('ascii',0,4),'glTF',rel);
  assert.equal(buf.readUInt32LE(8),buf.byteLength,rel);
  if(id==='F05')await verifyF05OpticalAsset(rel,buf);
  if(id==='F03'&&rel.includes('playable'))assert.equal(createHash('sha256').update(buf).digest('hex'),F03_MESH_SHA);
 }
});

const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Distances below come from the deployed site mesh, never from authored fake journal rows.
function loadMesh(bytes){
 const len=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+len));
 const start=28+len;const triangles=[];
 const acc=i=>{
  const a=doc.accessors[i],b=doc.bufferViews[a.bufferView],type=a.componentType;
  const width={5126:4,5125:4,5123:2}[type],components={VEC3:3,SCALAR:1}[a.type];
  assert.ok(width&&components);
  return Array.from({length:a.count},(_,j)=>{
   const at=start+(a.byteOffset||0)+(b.byteOffset||0)+j*(b.byteStride||components*width);
   return Array.from({length:components},(_,k)=>type===5126?bytes.readFloatLE(at+k*width):bytes.readUIntLE(at+k*width,width));
  });
 };
 for(const n of doc.nodes.filter(x=>x.mesh!==undefined)){
  assert.ok(!n.matrix&&!n.translation&&!n.rotation&&!n.scale,'Fixture requires handling a nonidentity node transform: '+n.name);
  for(const p of doc.meshes[n.mesh].primitives){
   const verts=acc(p.attributes.POSITION).map(([x,y,z])=>[x,-z,y]);
   const indices=p.indices===undefined?verts.map((_,i)=>i):acc(p.indices).flat();
   for(let i=0;i<indices.length;i+=3)triangles.push([n.name,verts[indices[i]],verts[indices[i+1]],verts[indices[i+2]]]);
  }
 }
 return triangles;
}
test('F03: from the real S1/S2 eye heights all 11 displayed landmark centers meet the correct first physical surface',()=>{
 const spec=missions.F03, tris=loadMesh(fs.readFileSync(resource(spec.assets.find(x=>x.id==='f03-playable').file)));assert.equal(spec.guidanceTargets.length,11);
 for(const t of spec.guidanceTargets){
  const origin=spec.stations[t.station].enu.slice();origin[2]+=INSTRUMENT_HI.focus;
  const delta=sub(t.enu,origin),length=Math.hypot(...delta),dir=delta.map(x=>x/length);
  let nearest=Infinity,first=null;
  for(const [name,v0,v1,v2] of tris){
   const a=sub(v1,v0),b=sub(v2,v0),h=cross(dir,b),det=dot(a,h);
   if(Math.abs(det)<1e-10)continue;
   const o=sub(origin,v0),u=dot(o,h)/det,q=cross(o,a),v=dot(dir,q)/det;
   if(u < -1e-7||u > 1+1e-7||v < -1e-7||u+v > 1+1e-7)continue;
   const distance=dot(b,q)/det;if(distance>.0001&&distance<nearest){nearest=distance;first=name;}
  }
  assert.equal(first,t.node,t.label);assert.ok(Math.abs(nearest-length)<.0002,t.label+' shifted from the measured surface');
 }
});
