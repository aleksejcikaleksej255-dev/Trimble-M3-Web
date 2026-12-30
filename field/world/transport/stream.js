// Only the cinematic renderer uses this delivery cache. No device requests.
(()=>{
 if(parent===window||new URLSearchParams(location.search).get('cityArt')!=='latest')return;
 const list=[["tools/career-unified-ground-lookdev/assets/earth-detail.png","aa8f00d964904c5e","world/transport/earth-detail-eb4855c7f2a8.webp"],["tools/career-second-dot-visual-reference/05/textures/clay_loam_basecolor.png","619df52076b012a3","world/transport/clay_loam_basecolor-a304c27e3ccf.webp"],["tools/career-unified-ground-lookdev/assets/mud-detail.png","cd9cba9261b772e9","world/transport/mud-detail-a9b4afa0d6a5.webp"],["tools/career-unified-ground-lookdev/assets/concrete-detail.png","8c6b972d9718cb42","world/transport/concrete-detail-a8b2b67a618f.webp"],["tools/career-second-dot-visual-reference/05/textures/clay_loam_normal_gl.png","b068f973ef1a319e","world/transport/clay_loam_normal_gl-49e7a402aff6.webp"],["tools/career-unified-ground-lookdev/assets/asphalt-detail.png","89c54e536069f111","world/transport/asphalt-detail-db65bc9a07fa.webp"],["tools/career-second-dot-visual-reference/05/textures/clay_loam_orm.png","c066c0a18ced1e1b","world/transport/clay_loam_orm-aab3f8a4de3f.webp"],["tools/career-second-dot-visual-reference/05/textures/crushed_granite_basecolor.png","c1ac17b19057c2c9","world/transport/crushed_granite_basecolor-a1e11fd5e217.webp"],["tools/career-second-dot-visual-reference/05/textures/crushed_granite_normal_gl.png","3df6b8038596b374","world/transport/crushed_granite_normal_gl-d8f3b490452e.webp"],["tools/career-second-dot-visual-reference/05/textures/crushed_granite_orm.png","7a945ab0bcd8dc1e","world/transport/crushed_granite_orm-3d89d5e23d78.webp"],["tools/career-second-dot-visual-reference/05/textures/aged_asphalt_basecolor.png","931bce9d92db375b","world/transport/aged_asphalt_basecolor-38ab81f4011e.webp"],["tools/career-second-dot-visual-reference/05/textures/aged_asphalt_normal_gl.png","a4baa62e80a79759","world/transport/aged_asphalt_normal_gl-9e2411a2ac07.webp"],["tools/career-second-dot-visual-reference/05/textures/aged_asphalt_orm.png","bdb4264c89831d8f","world/transport/aged_asphalt_orm-0172c9c273fc.webp"],["geo/terrain/concrete_wall_004.jpg","446261c8d9ae49e5","world/transport/concrete_wall_004-e29e12bff73f.webp"],["geo/terrain/metal_plate.jpg","c6b6739eac2c75cc","world/transport/metal_plate-e1039faaa9a7.webp"],["geo/terrain/leafy_grass.jpg","cfa40bc9d9417d18","world/transport/leafy_grass-6de01805ae96.webp"],["geo/terrain/bark_brown_02.jpg","920fa0bed0c9d78c","world/transport/bark_brown_02-6a0c796ad934.webp"],["geo/terrain/kloofendal_48d_partly_cloudy.jpg","e61c9123f1393c1c","world/transport/kloofendal_48d_partly_cloudy-007125ab85f0.webp"],["tools/career-city-architecture-reference/models/P09_near.glb","1f6872c34cb6daf1",null],["tools/career-second-dot-visual-reference/01/models/near/S03_LOD0.glb","c2a1cb9c0beb5655",null],["tools/career-city-architecture-reference/models/B04_near.glb","1d35dcca55051d02",null],["tools/career-city-architecture-reference/models/M01_near.glb","8232dc507dc82864",null],["tools/career-second-dot-visual-reference/01/models/near/D01_LOD0.glb","e6502cbc3e85c76b",null],["tools/career-city-architecture-reference/models/O05_near.glb","ce8a7664a4983bf0",null],["tools/career-second-dot-visual-reference/01/models/near/R11_LOD0.glb","e173a7ad594770fa",null],["tools/career-second-dot-visual-reference/01/models/near/H01_LOD0.glb","9855b7928b62e930",null],["tools/career-city-architecture-reference/models/B04_far.glb","f5b0cdc0b38b498f",null],["tools/career-city-architecture-reference/models/M01_far.glb","41896a83b1376ad5",null],["tools/career-city-architecture-reference/models/O05_far.glb","989716e5ecd7280d",null],["tools/career-city-architecture-reference/models/P09_far.glb","63155350a8466eb9",null],["world/modules/city-art/B04-facade.png","58cb904dd4986460","world/transport/B04-facade-695ba373c3c4.webp"],["world/modules/city-art/M01-facade.png","feb805f6c590ea4c","world/transport/M01-facade-f257fe183423.webp"],["world/modules/city-art/O05-facade.png","be4e9849418a95f6","world/transport/O05-facade-b5adc69a52ef.webp"],["world/modules/city-art/P09-facade.png","6c94bd20f5b76b63","world/transport/P09-facade-ff7fdf54f3ad.webp"],["tools/career-second-dot-visual-reference/01/models/far/S03_LOD1.glb","cd8f8d87cd3cfb18",null],["tools/career-second-dot-visual-reference/01/models/far/R11_LOD1.glb","1d67088aa07932f6",null],["tools/career-city-street-life-reference/models/streetlight-far.glb","5298034bc3b63cb6",null],["tools/career-city-street-life-reference/models/parked-bicycle-far.glb","1094860f55546592",null],["tools/career-city-street-life-reference/models/transit-stop-near.glb","e8c91e286c9066c4",null],["tools/career-city-street-life-reference/models/transit-stop-far.glb","0bbe37b9533ed7ea",null],["tools/career-city-street-life-reference/models/cafe-awning-near.glb","f732c0a84021d595",null],["tools/career-city-street-life-reference/models/cafe-seating-near.glb","fd2877c80daa8def",null],["tools/career-city-greenery-reference/assets/poplar-far.glb","723c3c574ebb436f",null],["tools/career-city-greenery-reference/assets/linden-far.glb","a52bafbc023c0e2c",null],["tools/career-city-greenery-reference/assets/spruce-far.glb","b071912e01eb9c35",null],["tools/career-city-greenery-reference/assets/birch-far.glb","3aa6485e385992b9",null],["tools/career-second-dot-visual-reference/02/vehicles/far/01_sedan.glb","b038fe6d9e9d912d",null],["tools/career-city-greenery-reference/assets/hedge-far.glb","2f7690e39de99f1d",null],["tools/career-second-dot-visual-reference/02/vehicles/far/03_panel_van.glb","9d55dd853d10c604",null],["tools/career-city-road-reference/crossing-east-edge-mobile.glb","eda92b1df1f28606",null],["tools/career-city-road-reference/straight-east-edge-mobile.glb","3bf126b402bb3f8d",null],["tools/career-city-road-reference/repair-mobile.glb","02050e00d0cc1291",null],["tools/career-city-road-reference/crossing-mobile.glb","d2eaf0c4d66ec00d",null],["tools/career-city-road-reference/straight-mobile.glb","6ab218bac903cec8",null],["world/career_unified_17_v2/assets/city-quarter-ground.glb","49580ace24eecb6b",null],["world/modules/rim.glb","95e556b078569a9d",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-01-05.glb","113073f8d7f669d6",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-06-10.glb","a5c7d036e6c127dc",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-11-15.glb","f90093940e7ccd61",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-16-20.glb","5ce5aa57ddd0f76f",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-21-25.glb","48a7f6d3e386163e",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-26-27.glb","839488c6f90d78b8",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-28-29.glb","888d5a473c5a2a00",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-30-31.glb","58de7fdf119b3a4b",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-32-33.glb","178f4d1e0a581fed",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-34-35.glb","5c26bd2a054c6581",null],["world/tools/career-needle-b-wide-staggered-glazing/chunks/floors-36-36.glb","8f6401fa2341bf18",null],["world/tools/career-needle-b-wide-crown-strict/chunks/crown.glb","326c373594cfa1f1",null],["world/tools/career-amber-blocks/generated-static/amber-office-07.glb","908d76a59e95f5a2",null],["world/tools/career-amber-blocks/generated-static/amber-office-09.glb","15ccd91c3348ebd9",null],["world/tools/career-amber-blocks/generated-static/amber-office-11.glb","ffc0cb645a9032d2",null],["tools/career-amber-blocks/generated-static/amber-link-plinth.glb","aa85fe58afb20e15",null],["world/career_unified_17_v2/assets/hero-rooftops.glb","9e37d83954c5a4d4",null],["world/career_unified_17_v2/assets/landscape-masterplan-final.glb","b5c1b6b5fe590375",null]], prefix='/Trimble-M3-Web/field/', original=window.fetch.bind(window);
 const records=new Map(list.map(([name,version,path])=>[prefix+name,{name,url:prefix+(path||name+'?v='+version),image:!!path}]));
 const missionOnly=new URLSearchParams(location.search).get('missionOnly')==='1';
 let completed=0,stopped=false;
 const report=(type,message)=>parent.postMessage({type,message,completed,missionOnly,total:list.length},location.origin);
 function load(r){
  if(!r.pending)r.pending=(async()=>{
   try{
    const res=await original(r.url,{cache:'force-cache',signal:AbortSignal.timeout(60000)});
    if(!res.ok)throw Error(res.status);
    const blob=await res.blob();if(stopped)return blob;
    completed++;report('field:progress','Загрузка стройплощадки');
    return blob;
   }catch{r.pending=null;return null}
  })();
  return r.pending;
 }
 const get=v=>{
  const u=new URL(window.__geoPagesTransport(v),document.baseURI);
  return u.origin===location.origin&&!u.search?records.get(u.pathname):null;
 };
 window.fetch=async (v,init)=>{
  const r=v instanceof Request||init?.method&&init.method!=='GET'?null:get(v);
  if(!r)return original(v,init);
  const blob=await load(r);
  if(init?.signal?.aborted)throw init.signal.reason;
  return blob?new Response(blob):original(v,init);
 };
 window.loadFlightImage=async (img,url)=>{
  const r=get(url),blob=r&&await load(r);
  if(!blob){img.src=url;return img.decode()}
  const tmp=URL.createObjectURL(blob);
  try{img.src=tmp;await img.decode()}finally{URL.revokeObjectURL(tmp)}
 };
 const queue=missionOnly?[]:[...records.values()].filter(r=>r.image);
 let warmed=false;
 function prime(){
  if(warmed||stopped)return;warmed=true;
  queue.push(...[...records.values()].filter(r=>!r.image));
  for(let i=0;i<4;i++)start();
 }
 addEventListener('message',e=>{if(e.source===parent&&e.origin===location.origin&&['field:prime','geolab:scene:play-intro'].includes(e.data?.type))prime()});
 report('field:ready','');
 async function start(){while(queue.length&&!stopped)await load(queue.shift())}
 function release(){stopped=true;records.clear();queue.length=0;window.fetch=original}
 addEventListener('field:first-draw',release,{once:true});
 addEventListener('unhandledrejection',e=>report('field:failure',String(e.reason?.message||e.reason).slice(0,120)));
 addEventListener('error',e=>{if(e.message)report('field:failure',e.message.slice(0,120))});
 for(let i=0;i<4;i++)start();
})();
