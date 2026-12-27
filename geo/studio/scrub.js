// Direct manipulation uses the recorded turntables, independently of MP4 keyframes.
;(()=>{
 const belt=document.getElementById('belt'),video=belt.querySelector('video')
 const canvas=document.createElement('canvas')
 canvas.hidden=true
 let left=0,right=1440
 function resize(){
  const {width,height}=video.getBoundingClientRect()
  const fit=getComputedStyle(video).objectFit==='cover'?Math.max:Math.min
  const scale=fit(width/1440,height/640)
  const rows=Math.min(80,Math.max(40,Math.ceil(80*scale*devicePixelRatio)))
  // Portrait cover crops the sides. Avoid painting hidden instruments and floor pixels.
  const half=Math.min(720,Math.ceil(belt.clientWidth/(2*scale))+3)
  left=720-half;right=720+half
  canvas.width=18*rows;canvas.height=8*rows
  c.setTransform(rows/80,0,0,rows/80,0,0)
  c.beginPath();c.rect(left,0,right-left,640);c.clip()
  if(position!==null&&!raf)raf=requestAnimationFrame(draw)
 }
 canvas.setAttribute('aria-hidden','true')
 belt.append(canvas)
 const c=canvas.getContext('2d',{alpha:false})
 if(!c)return
 const tile=document.createElement('canvas')
 tile.width=tile.height=300
 const mix=tile.getContext('2d')
 mix.globalCompositeOperation='lighter'
 const shadow=document.createElement('canvas')
 shadow.width=256;shadow.height=48
 const sh=shadow.getContext('2d')
 sh.scale(128,24)
 const gradient=sh.createRadialGradient(1,1,0,1,1,1)
 for(let i=0;i<=16;i++)gradient.addColorStop(i/16,'rgba(0,0,0,'+(.87*Math.exp(-6*(i/16)**2))+')')
 sh.fillStyle=gradient;sh.fillRect(0,0,2,2)
 const offsets=[-2,2,-1,1,0],angles=[80,76,84,68]
 const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
 const odd=[]
 let extra=0,images,loading,raf=0,position=null
 // Decode once so reverse motion can reuse every angle without a new WebP decode.
 async function sheetImage(name){
  const img=new Image()
  img.decoding='async';img.fetchPriority='low'
  img.src='geo/studio/'+name+'.webp'
  await img.decode()
  if(window.createImageBitmap){
   try{return await createImageBitmap(img)}catch{}
  }
  return img
 }
 async function prepare(){
  if(loading||!belt.isConnected)return
  loading=true
  try{
   images=await Promise.all(['floor','turn1','turn2','turn3','turn4'].map(sheetImage))
  }catch{loading=false;return}
  // Keep the first pass usable while the interleaved angles decode.
  for(let i=0;i<4;i++){
   try{
    odd[i]=await sheetImage('turn'+(i+1)+'-odd')
    extra+=112
   }catch{/* The even angles still cover the whole rotation. */}
  }
 }
 function draw(){
  raf=0
  const p=position/4.4
  c.globalAlpha=1;c.drawImage(images[0],0,0)
  const center=Math.round(p)
  for(const off of offsets){
   const j=center+off,i=(j+4)%4,q=j-p
   const z=ease(1-Math.abs(q)/.72),cx=720+480*q
   const size=546*(.51+.49*z)*(i===3?.81:1)
   if(cx+size/2<left||cx-size/2>right)continue
   const y=480+65*z,cy=y-size*.454
   const stride=odd[i]?1:2
   const a=(angles[i]+112+224*ease(.5-q/1.44))/stride
   const k=Math.floor(a),fraction=a-k
   const sheet=images[i+1],w=sheet.width/14,h=sheet.height/8
   const dh=size*480/512,dw=dh*w/h
   c.globalAlpha=.38+.62*z
   c.drawImage(shadow,cx-size*.5,y-size*.066,size,size*.132)
   if(fraction<.01||fraction>.99){
    const index=Math.round(a)*stride%224,n=index>>1
    c.drawImage(index&1?odd[i]:sheet,n%14*w,Math.floor(n/14)*h,w,h,cx-dw/2,cy-dh/2,dw,dh)
    continue
   }
   mix.clearRect(0,0,w,h)
   for(let b=0;b<2;b++){
    const index=(k+b)*stride%224,n=index>>1
    mix.globalAlpha=b?fraction:1-fraction
    mix.drawImage(index&1?odd[i]:sheet,n%14*w,Math.floor(n/14)*h,w,h,0,0,w,h)
   }
   c.drawImage(tile,0,0,w,h,cx-dw/2,cy-dh/2,dw,dh)
  }
  if(!canvas.hidden)return
  canvas.hidden=false
  belt.classList.add('scrubbing')
 }
 function hide(){
  cancelAnimationFrame(raf);raf=0;position=null
  canvas.hidden=true;belt.classList.remove('scrubbing')
 }
 window.geoScrub={
  prepare,hide,
  get time(){return position},
  get angles(){return images?448+extra:0},
  paint(t,now=false){
   if(!images)return false
   position=t
   if(now){cancelAnimationFrame(raf);draw()}
   else if(!raf)raf=requestAnimationFrame(draw)
   return true
  }
 }
 resize()
 new ResizeObserver(resize).observe(video)
 if(!video.paused)prepare()
 video.addEventListener('playing',prepare)
})()
