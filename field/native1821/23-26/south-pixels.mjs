// Exact native SOUTH decoder source, only input sampling indexing changed to compact G strips.
export const DECODER_SOURCE_SHA='1ed6773636941b4a1a631d846b5e0d63c41ec1b42a34fef2517b3308801b95c8';
export const EDGE_SOURCE_SHA='0e2623d4d621ed7142a6107106c9fcb73b03c8ff1c89bd4fcedad6c84d8c883c';
const edges=[];for(let y=0,state=7347;y<4096;){edges.push(y);state=(state*16807)%2147483647;y+=2*(2+state%6)}
export const barcodeEdges=Object.freeze(edges.slice());
function decode({width:w,height:h,data}){
   const matches=[]
   for(const [column,offset] of [-.045,0,.045].entries()){
    const v=new Float32Array(h),cross=[]
    let lo=255,hi=0,slope=0
    for(let i=0;i<h;i++){
     for(let dx=-2;dx<=2;dx++)v[i]+=data[(column*h+i)*5+dx+2]/5
     lo=Math.min(lo,v[i]);hi=Math.max(hi,v[i])
    }
    if(hi-lo<153)continue
    const mid=(lo+hi)/2
    for(let i=Math.floor(h*.07);i<h*.93;i++){
     const a=v[i-1],b=v[i]
     if((a<mid)!==(b<mid)){cross.push(i-.5+(mid-a)/(b-a));slope+=Math.abs(b-a)}
    }
    const n=cross.length
    if(n<12||slope/n<48)continue
    let best=null,second=Infinity
    for(const dir of [1,-1]){
     const e=dir===1?cross:cross.map(x=>h-x).reverse()
     for(let start=1;start+n<=edges.length;start++){
      const rough=(e[n-1]-e[0])/(edges[start+n-1]-edges[start])
      if(Math.abs(e[1]-e[0]-rough*(edges[start+1]-edges[start]))>1.8)continue
      let x=0,y=0,xx=0,xy=0,err=0,max=0
      for(let j=0;j<n;j++){const u=edges[start+j],p=e[j];x+=u;y+=p;xx+=u*u;xy+=u*p}
      const scale=(n*xy-x*y)/(n*xx-x*x),origin=(y-scale*x)/n
      for(let j=0;j<n;j++){
       const diff=Math.abs(e[j]-origin-scale*edges[start+j])
       err+=diff*diff;max=Math.max(max,diff)
      }
      const rms=Math.sqrt(err/n)
      if(!best||rms<best.rms){
       second=best?.rms??Infinity
       best={dir,rms,max,count:n,r:3-3*(h/2-origin)/scale/4096,d:h*3/(4096*scale*2*Math.tan(Math.PI/270))}
      }else second=Math.min(second,rms)
     }
    }
    if(best&&best.rms<.68&&best.max<1.6&&second>best.rms*2+.1&&best.r>0&&best.r<3)matches.push(best)
   }
   const ref=matches[0]
   if(!ref||matches.some(a=>a.dir!==ref.dir||Math.abs(a.r-ref.r)>.001||Math.abs(a.d-ref.d)>.06))return null
   const mean=k=>matches.reduce((s,p)=>s+p[k],0)/matches.length
   return {...ref,r:mean('r'),d:mean('d')}
  }
// Small deterministic synchronous SHA-256 for pixel evidence. Native browser performs no fake capture.
const SHA_K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rr=(x,n)=>(x>>>n)|(x<<(32-n));
export function sha256(bytes){
 const n=bytes.length,L=Math.ceil((n+9)/64)*64,b=new Uint8Array(L);b.set(bytes);b[n]=128;const v=new DataView(b.buffer);v.setUint32(L-8,Math.floor(n*8/4294967296));v.setUint32(L-4,n*8>>>0);
 const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Uint32Array(64);
 for(let o=0;o<L;o+=64){
  for(let i=0;i<16;i++)w[i]=v.getUint32(o+4*i);
  for(let i=16;i<64;i++){const a=w[i-15],z=w[i-2];w[i]=(w[i-16]+(rr(a,7)^rr(a,18)^(a>>>3))+w[i-7]+(rr(z,17)^rr(z,19)^(z>>>10)))>>>0;}
  let [a,c,d,e,f,g,h,j]=H;
  for(let i=0;i<64;i++){const s1=rr(f,6)^rr(f,11)^rr(f,25),ch=(f&g)^(~f&h),t=(j+s1+ch+SHA_K[i]+w[i])>>>0,s0=rr(a,2)^rr(a,13)^rr(a,22),maj=(a&c)^(a&d)^(c&d),t2=(s0+maj)>>>0;j=h;h=g;g=f;f=(e+t)>>>0;e=d;d=c;c=a;a=(t+t2)>>>0;}
  const q=[a,c,d,e,f,g,h,j];for(let i=0;i<8;i++)H[i]=(H[i]+q[i])>>>0;
 }
 return H.map(x=>x.toString(16).padStart(8,'0')).join('');
}
const dims=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>=128&&w<=2048&&h>=128&&h<=2048;
function rawHash(w,h,g){const bytes=new Uint8Array(g.length+8),dv=new DataView(bytes.buffer);dv.setUint32(0,w);dv.setUint32(4,h);bytes.set(g,8);return sha256(bytes);}
const to64=a=>btoa(String.fromCharCode(...a)),from64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
export function stripFromImage(image){
 const {width:w,height:h,data}=image;if(!dims(w,h)||!data||data.length!==4*w*h)throw Error('Invalid actual native Zoom canvas');
 const strip=new Uint8Array(15*h);
 for(const [column,offset] of [-.045,0,.045].entries())for(let y=0;y<h;y++)for(let dx=-2;dx<=2;dx++)strip[(column*h+y)*5+dx+2]=data[4*(y*w+Math.floor(w*(.5+offset))+dx)+1];
 const decoded=decode({width:w,height:h,data:strip});
 return {scanStrip:{width:w,height:h,b64:to64(strip)},pixelHash:rawHash(w,h,strip),decoded};
}
export function decodeStripEvidence(scanStrip,pixelHash){
 try{const {width:w,height:h,b64}=scanStrip;if(!dims(w,h)||typeof b64!=='string'||b64.length>41000||!/^([A-Za-z0-9+/]+={0,2})$/.test(b64))return null;
 const strip=from64(b64);if(strip.length!==15*h||rawHash(w,h,strip)!==pixelHash)return null;
 return decode({width:w,height:h,data:strip});
 }catch{return null;}
}
