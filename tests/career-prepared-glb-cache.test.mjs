import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createGlbLoader} from '../field/later-career/early-career/modules/prepared-glb-loader.mjs';
const field=new URL('../field/',import.meta.url), root=new URL('later-career/',field);
const routes=JSON.parse((await readFile(new URL('pages-bridge.js',field),'utf8')).match(/,aliases=(\{[^\n]+?\}),base=/)[1]);
async function localFetch(url){
 const key=decodeURI(url.href.slice(field.href.length));return new Response(await readFile(new URL(routes[key]||key,field)));
}
test('all 645 real district placements request actual blocks of 12; one read/parse/prepare callback per unique GLB',async()=>{
 const doc=await (await localFetch(new URL('approved-u02/district.json',root))).json();let fetches=0,prepares=0;
 const loader=createGlbLoader(root,{async prepare(key,parsed){prepares++;assert.ok(parsed.json.meshes.length);return {key};}},async u=>{fetches++;return localFetch(u)});
 const distinct=new Set(doc.nodes.map(n=>n.file));let requestsBefore=0;const loadedBefore=new Set(),counts=new Map();
 for(let i=0;i<doc.nodes.length;i+=12){const group=doc.nodes.slice(i,i+12);
  requestsBefore+=group.filter(n=>!loadedBefore.has(n.file)).length;for(const n of group)loadedBefore.add(n.file);
  const results=await Promise.all(group.map(n=>loader.load('approved-u02/'+n.file,{macroOnly:n.macroOnly})));
  for(const [j,out] of results.entries()){const f=group[j].file;if(counts.has(f))assert.equal(counts.get(f),out);else counts.set(f,out)}
 }
 assert.equal(doc.nodes.length,645);assert.equal(requestsBefore,166);assert.equal(distinct.size,95);assert.equal(fetches,95);assert.equal(prepares,95);assert.equal(loader.loadedCount,95);
});
test('HTTP and prepare failures evict pending entries, and a later successful preparation is cached',async()=>{
 let reads=0,prepares=0;
 const loader=createGlbLoader(root,{prepare(){if(++prepares===1)throw Error('prepare failed');return {ok:true};}},async()=>++reads===1?new Response(null,{status:503}):localFetch(new URL('u03/g06-control-marks.glb',root)));
 for(const expected of ['HTTP 503','prepare failed']){const attempts=await Promise.allSettled([loader.load('probe'),loader.load('probe')]);assert.ok(attempts.every(r=>r.status==='rejected'&&r.reason.message.includes(expected)));assert.equal(loader.loadedCount,0)}
 const [a,b]=await Promise.all([loader.load('probe'),loader.load('probe')]);assert.equal(a,b);assert.equal(await loader.load('probe'),a);assert.equal(reads,3);assert.equal(prepares,2);
 await assert.rejects(loader.load('probe',{macroOnly:true}),/incompatible/);
});
