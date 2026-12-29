import {identity,mul,trs} from './math.mjs';
const types={5120:[Int8Array,1,127],5121:[Uint8Array,1,255],5122:[Int16Array,2,32767],5123:[Uint16Array,2,65535],5125:[Uint32Array,4,4294967295],5126:[Float32Array,4,1]};
const dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
export function parseGLB(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<20)throw Error('short GLB');
 const h=new DataView(buffer);if(h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||h.getUint32(8,true)!==buffer.byteLength)throw Error('invalid GLB 2 header');
 let json=null,bin=null,i=12;
 while(i<buffer.byteLength){if(i+8>buffer.byteLength)throw Error('short GLB chunk');const len=h.getUint32(i,true),type=h.getUint32(i+4,true);i+=8;if(i+len>buffer.byteLength)throw Error('truncated chunk');
  if(type===0x4e4f534a){if(json)throw Error('duplicate JSON');json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,i,len)).trim());}
  else if(type===0x004e4942){if(bin)throw Error('duplicate BIN');bin=buffer.slice(i,i+len);}i+=len;
 }
 if(!json||json.asset?.version?.split('.')[0]!=='2'||!bin)throw Error('missing glTF 2 JSON/BIN');
 const unsupported=(json.extensionsRequired||[]).filter(x=>!['KHR_materials_unlit','KHR_texture_transform'].includes(x));
 if(unsupported.length)throw Error('unsupported required extensions: '+unsupported.join(','));
 if(json.buffers?.length!==1||json.buffers[0].uri||json.buffers[0].byteLength>bin.byteLength)throw Error('embedded BIN required');
 return {json,bin};
}
export function accessor(glb,index,{asFloat=true}={}){
 const {json,bin}=glb,a=json.accessors[index];if(!a||a.sparse)throw Error('missing/sparse accessor');
 const comp=types[a.componentType],n=dims[a.type],v=json.bufferViews[a.bufferView];if(!comp||!n||!v||v.buffer!==0||!Number.isSafeInteger(a.count)||a.count<1)throw Error('unsupported accessor');
 const [Ctor,size,normMax]=comp,offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*size,end=offset+(a.count-1)*stride+n*size;
 if(stride<n*size||offset<0||end>bin.byteLength||end>(v.byteOffset||0)+v.byteLength)throw Error('accessor out of bounds');
 const out=asFloat?new Float32Array(a.count*n):new Uint32Array(a.count*n),src=new DataView(bin);
 if(!asFloat&&(![5121,5123,5125].includes(a.componentType)||n!==1))throw Error('unsigned indices required');
 const get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];
 for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){let t=src[get](offset+k*stride+c*size,true);if(asFloat&&a.normalized&&a.componentType!==5126)t=Math.max(-1,t/normMax);out[k*n+c]=t;}
 return {values:out,count:a.count,n};
}
export function collectMeshes({json}){
 const result=[],path=new Set();
 const walk=(idx,m,ancestry)=>{if(path.has(idx))throw Error('cyclic node');const n=json.nodes[idx];if(!n)throw Error('missing node');path.add(idx);const local=trs(n),name=n.name||String(idx),chain=[...ancestry,{name,local,raw:n}];const matrix=mul(m,local);if(n.mesh!==undefined)result.push({mesh:n.mesh,matrix,node:name,chain});for(const child of n.children||[])walk(child,matrix,chain);path.delete(idx);};
 const s=json.scenes?.[json.scene||0];if(!s)throw Error('missing scene');for(const n of s.nodes||[])walk(n,identity(),[]);return result;
}
export async function fetchGLB(url,signal){
 const r=await fetch(url,{signal});if(!r.ok)throw Error('HTTP '+r.status);return parseGLB(await r.arrayBuffer());
}
