export const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
export const mul=(a,b)=>{let r=new Array(16);for(let c=0;c<4;c++)for(let row=0;row<4;row++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+row]*b[c*4+k];r[c*4+row]=s;}return r;};
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);export const add=(a,b)=>a.map((v,i)=>v+b[i]);export const dot=(a,b)=>a.reduce((r,v,i)=>r+v*b[i],0);
export const scale=(v,s)=>v.map(x=>x*s);export const norm=v=>{const d=Math.hypot(...v);return d>1e-9?v.map(x=>x/d):[0,0,0];};
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const translation=v=>{let m=identity();m[12]=v[0];m[13]=v[1];m[14]=v[2];return m;};
export const scaling=v=>[v[0],0,0,0,0,v[1],0,0,0,0,v[2],0,0,0,0,1];
export const quat=([x,y,z,w])=>[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,0,0,0,1];
export const euler=([x,y,z])=>mul(quat([0,0,Math.sin(z/2),Math.cos(z/2)]),mul(quat([0,Math.sin(y/2),0,Math.cos(y/2)]),quat([Math.sin(x/2),0,0,Math.cos(x/2)])));
export const gltfToENU=[1,0,0,0,0,0,1,0,0,-1,0,0,0,0,0,1];
export const trs=n=>n.matrix?n.matrix:mul(translation(n.translation||[0,0,0]),mul(quat(n.rotation||[0,0,0,1]),scaling(n.scale||[1,1,1])));
export const place=n=>mul(translation(n.position||[0,0,0]),mul(euler(n.rotation||[0,0,0]),mul(scaling(n.scale||[1,1,1]),gltfToENU)));
export const point=(m,v)=>[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]];
export function normalMatrix(m){const a=[m[0],m[1],m[2]],b=[m[4],m[5],m[6]],c=[m[8],m[9],m[10]],u=cross(b,c),v=cross(c,a),w=cross(a,b),d=dot(a,u);if(Math.abs(d)<1e-12)throw Error('singular model transform');return [...u,...v,...w].map(x=>x/d);}
export function lookAt(eye,target,up=[0,0,1]){const z=norm(sub(eye,target));let x=norm(cross(up,z));if(Math.hypot(...x)<.1)x=norm(cross([0,1,0],z));const y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];}
export function perspective(fov,a,n,f){const s=1/Math.tan(fov/2);return [s/a,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];}
export const ortho=(l,r,b,t,n,f)=>[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1];
