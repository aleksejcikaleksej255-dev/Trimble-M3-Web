/** Exact visual mesh triangles, conservative broad phase. Synthetic educational LOS
 * prototype only. No physical optics, range/CRM, geodesy, grade or mission authority. */
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function compileCollider(glb,{collectMeshes,accessor}){
 const chunks=[];
 for(const n of collectMeshes(glb))for(const p of glb.json.meshes[n.mesh].primitives){
  if((p.mode??4)!==4)throw Error('triangle mesh required');
  const v=accessor(glb,p.attributes.POSITION);
  const i=p.indices===undefined?Uint32Array.from({length:v.count},(_,i)=>i):accessor(glb,p.indices,{asFloat:false}).values;
  if(v.n!==3||i.length%3||i.some(x=>x>=v.count)||!Array.from(v.values).every(Number.isFinite))throw Error('invalid collider triangle data');
  chunks.push({node:n.node,chain:n.chain,positions:v.values,indices:i});
 }
 if(!chunks.length)throw Error('empty collider');
 return {chunks,triangles:chunks.reduce((a,x)=>a+x.indices.length/3,0)};
}
function bound(points){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<points.length;i+=3)for(let k=0;k<3;k++){const x=points[i+k];min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)}
 return [min,max];
}
export function poseCollider(compiled,actor,{place,mul,trs,point}){
 const out=[],outer=place(actor),patches=actor.nodePatches??{},cache=new Map();
 for(const c of compiled.chunks){
  let mat=cache.get(c.chain);
  if(!mat){mat=outer;for(const n of c.chain)mat=mul(mat,patches[n.name]?trs({...n.raw,...patches[n.name]}):n.local);cache.set(c.chain,mat)}
  const v=new Float64Array(c.positions.length);
  for(let i=0;i<v.length;i+=3){const q=point(mat,[c.positions[i],c.positions[i+1],c.positions[i+2]]);v.set(q,i);}
  out.push({node:c.node,positions:v,indices:c.indices,bounds:bound(v)});
 }
 const whole=[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
 for(const c of out)for(let k=0;k<3;k++){whole[0][k]=Math.min(whole[0][k],c.bounds[0][k]);whole[1][k]=Math.max(whole[1][k],c.bounds[1][k]);}
 return {id:actor.id,type:actor.type,triangles:compiled.triangles,bounds:whole,chunks:out};
}
export function segmentBox(a,b,box){
 if(!finite3(a)||!finite3(b))throw TypeError('finite segment points required');
 let lo=0,hi=1;const d=sub(b,a);
 for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-12){if(a[k]<box[0][k]-1e-8||a[k]>box[1][k]+1e-8)return false;continue}
 let u=(box[0][k]-a[k])/d[k],v=(box[1][k]-a[k])/d[k];if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>hi)return false;}
 return true;
}
function triangleHit(a,d,p,q,r){
 const e1=sub(q,p),e2=sub(r,p),h=cross(d,e2),det=dot(e1,h);
 if(Math.abs(det)<1e-10)return null;
 const inv=1/det,s=sub(a,p),u=dot(s,h)*inv;
 if(u< -1e-8||u>1+1e-8)return null;
 const v=cross(s,e1),w=dot(d,v)*inv;
 if(w< -1e-8||u+w>1+1e-8)return null;
 const t=dot(e2,v)*inv;
 // Exclude the origin and terminal target's exact surface only.
 return t>1e-6&&t<1-1e-6?t:null;
}
export function firstHit(a,b,colliders){
 if(!finite3(a)||!finite3(b)||Math.hypot(...sub(b,a))<1e-6)throw TypeError('nonzero finite segment required');
 let best=null,checks=0,aabbChecks=0;const d=sub(b,a);
 for(const actor of colliders){
  aabbChecks++;if(!segmentBox(a,b,actor.bounds))continue;
  for(const c of actor.chunks){
   aabbChecks++;if(!segmentBox(a,b,c.bounds))continue;
   const v=c.positions,xyz=i=>[v[3*i],v[3*i+1],v[3*i+2]];
   for(let f=0;f<c.indices.length;f+=3){checks++;const t=triangleHit(a,d,xyz(c.indices[f]),xyz(c.indices[f+1]),xyz(c.indices[f+2]));
    if(t!==null&&(!best||t<best.t))best={actorId:actor.id,type:actor.type,node:c.node,t,point:a.map((x,i)=>x+d[i]*t)};
   }
  }
 }
 return {blocked:!!best,hit:best,triangleChecks:checks,aabbChecks};
}
