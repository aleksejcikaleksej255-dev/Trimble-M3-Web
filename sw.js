// Explicit downloads only. Never populate a cache from ordinary browsing.
const base=new URL(self.registration.scope)
const prefix='geolab-pack:'+base.pathname+':'
const marker=new URL('.geo-ready',base).href
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))

async function fallback(url,navigation){
 // The query identifies the lesson or the variant. The HTML for each
 // instrument is identical, and reads those parameters from location.
 if(url.pathname===base.pathname)url.pathname+='index.html'
 url.search=''
 const names=(await caches.keys()).filter(name=>name.startsWith(prefix))
 for(const cacheName of names.reverse()){
  if(!await caches.match(marker,{cacheName}))continue
  const response=await caches.match(url.href,{cacheName})
  if(response)return response
 }
 if(!navigation)return Response.error()
 return new Response('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GeoLab</title><h1>Нет подключения</h1><p>Этот прибор не скачан. Подключитесь к сети и откройте раздел офлайн-пакетов.</p><a href="./index.html">Вернуться в каталог</a></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 if(request.method!=='GET'||!url.href.startsWith(base.href)||request.cache==='no-store')return
 const file=url.pathname.slice(base.pathname.length)
 if(!/^(?:index\.html|trimble-m3\.html|south-dl-202\.html|focus-6plus\.html|nikon-nivo-5mplus\.html|offline\.js|geo-qr\.js|app\.webmanifest|focus-6plus\.webp|nikon-nivo-5mplus\.webp|geo\/.+\.webp)?$/.test(file))return
 event.respondWith((async()=>{
  let response
  try{
   response=await fetch(request)
   if(response.status<500)return response
  }catch{}
  const saved=await fallback(url,request.mode==='navigate')
  return saved.ok?saved:response||saved
 })())
})

