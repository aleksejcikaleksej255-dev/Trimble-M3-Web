// Explicit downloads only. Never populate a cache from ordinary browsing.
const base=new URL(self.registration.scope)
const prefix='geolab-pack:'+base.pathname+':'
const marker=new URL('.geo-ready',base).href
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
// Replace the obsolete catalog only in previously installed offline packages.
async function updateCatalog(){
 const page=new URL('index.html',base).href
 let fresh
 for(const name of await caches.keys()){
  if(!name.startsWith(prefix)||!await caches.match(marker,{cacheName:name}))continue
  const saved=await caches.match(page,{cacheName:name})
  if(!saved||!(await saved.text()).includes('cat-overview'))continue
  if(!fresh){
   fresh=await fetch(page,{cache:'no-cache',redirect:'error'})
   if(fresh.status!==200)return
   const html=await fresh.clone().text()
   if(!html.includes('<title>GeoLab')||!html.includes('cat-card-launch')||html.includes('cat-overview'))return
  }
  if(await caches.has(name))await (await caches.open(name)).put(page,fresh.clone())
 }
}
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
 self.clients.claim(),updateCatalog().catch(()=>{})
])))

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
 if(!/^(?:index\.html|trimble-m3\.html|south-dl-202\.html|focus-6plus\.html|nikon-nivo-5mplus\.html|offline\.js|geo-qr\.js|app\.webmanifest|focus-6plus\.webp|nikon-nivo-5mplus\.webp|dl-terrain\/01\.webp|geo\/terrain\/[\w-]+\.jpg|geo\/meadow\.mp3|geo\/.+\.webp)?$/.test(file))return
 event.respondWith((async()=>{
  let response
  try{
   const catalog=request.mode==='navigate'&&(!file||file==='index.html')
   response=catalog?await fetch(request,{cache:'no-cache'}):await fetch(request)
   if(response.status<500)return response
  }catch{}
  const saved=await fallback(url,request.mode==='navigate')
  return saved.ok?saved:response||saved
 })())
})
