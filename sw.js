// Explicit downloads only. Never populate a cache from ordinary browsing.
const base=new URL(self.registration.scope)
const prefix='geolab-pack:'+base.pathname+':'
const marker=new URL('.geo-ready',base).href
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
// Keep installed packages intact; only a completed explicit download replaces them.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('message',event=>{
 if(event.data==='geolab:offline:probe-south-photo'&&event.ports?.[0]){
  const port=event.ports[0]
  port.postMessage('geolab:offline:south-photo-ready')
  port.close()
 }
})

async function fallback(url,navigation){
 // The query identifies the lesson or the variant. The HTML for each
 // instrument is identical, and reads those parameters from location.
 if(url.pathname===base.pathname)url.pathname+='index.html'
 url.search=''
 const names=(await caches.keys()).filter(name=>name.startsWith(prefix)).reverse()
 const ready=[]
 for(const name of names){
  const response=await caches.match(marker,{cacheName:name})
  if(!response)continue
  try{
   const meta=await response.json()
   if(Number.isFinite(meta.bytes)&&meta.bytes>0)ready.push({name,completedAt:meta.completedAt||0})
  }catch{/* A partial or damaged package is never an offline fallback. */}
 }
 ready.sort((a,b)=>b.completedAt-a.completedAt)
 for(const {name} of ready){
  const response=await caches.match(url.href,{cacheName:name})
  if(response)return response
 }
 if(!navigation)return Response.error()
 return new Response('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GeoLab</title><h1>Нет подключения</h1><p>Этот прибор не скачан. Подключитесь к сети и откройте раздел офлайн-пакетов.</p><a href="./index.html">Вернуться в каталог</a></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 if(request.method!=='GET'||!url.href.startsWith(base.href)||request.cache==='no-store')return
 const file=url.pathname.slice(base.pathname.length)
 if(!/^(?:index\.html|trimble-m3\.html|south-dl-202\.html|focus-6plus\.html|nikon-nivo-5mplus\.html|offline\.js|geo-qr\.js|app\.webmanifest|focus-6plus\.webp|nikon-nivo-5mplus\.webp|dl202\.webp|dl-terrain\/01\.webp|geo\/terrain\/[\w-]+\.jpg|geo\/meadow\.mp3|geo\/.+\.webp)?$/.test(file))return
 event.respondWith((async()=>{
  let response
  try{
   const catalog=request.mode==='navigate'&&(!file||file==='index.html')
   response=catalog||file==='offline.js'?await fetch(request,{cache:'no-cache'}):await fetch(request)
   if(response.status<500)return response
  }catch{}
  const saved=await fallback(url,request.mode==='navigate')
  return saved.ok?saved:response||saved
 })())
})
