// Per-instrument caches include a small static catalog so deleting any one
// package never removes a dependency of another. Only the button writes data.
;(()=>{
 const root=new URL('./',location.href)
 const prefix='geolab-pack:'+root.pathname+':'
 const revision='audit09-1'
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(prefix):null
 const sizes={m3:19.6,south:14.1,focus:8.4,nikon:8.5}
 const mb=n=>(n/1e6).toFixed(1).replace('.',',')+' МБ'
 const pending=new Map()
 const absolute=file=>new URL(file,root).href
 const marker=absolute('.geo-ready')
 async function saved(name){
  if(!await caches.has(name))return null
  const meta=await caches.match(marker,{cacheName:name})
  return meta?meta.json():null
 }
 async function install(item,name,notify){
  await navigator.serviceWorker.register(absolute('sw.js'))
  await navigator.serviceWorker.ready
  const page=item.link.split('?')[0]
  const terrain={"trimble-m3.html": ["geo/terrain/aerial_grass_rock.jpg", "geo/terrain/asphalt_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/grass_path_2.jpg", "geo/terrain/kloofendal_48d_partly_cloudy.jpg", "geo/terrain/metal_plate.jpg"], "south-dl-202.html": ["geo/terrain/asphalt_02.jpg", "geo/terrain/bark_brown_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/grass_path_2.jpg", "geo/terrain/kloofendal_48d_partly_cloudy.jpg", "geo/terrain/leafy_grass.jpg", "geo/terrain/red_brick_03.jpg"], "focus-6plus.html": ["dl-terrain/01.webp", "geo/terrain/aerial_grass_rock.jpg", "geo/terrain/asphalt_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/metal_plate.jpg"], "nikon-nivo-5mplus.html": ["dl-terrain/01.webp", "geo/terrain/aerial_grass_rock.jpg", "geo/terrain/asphalt_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/metal_plate.jpg"]}
  const files=[...(terrain[page]||[]),'index.html','app.webmanifest','offline.js','geo/meadow.mp3','geo-qr.js','geo/m3.webp',
   ...[0,1,2,3].map(n=>'geo/studio/'+n+'.webp'),
   ...Object.keys(sizes).map(id=>'geo/'+id+'-stage-a.webp'),
   ...Object.keys(sizes).map(id=>'geo/'+id+'-stage-b.webp'),page]
  if(item.id==='focus'||item.id==='nikon')files.push(page.replace('.html','.webp'))
  const cache=await caches.open(name)
  let bytes=0
  try{
   const queue=files.values()
   const controller=new AbortController()
   async function download(){
    for(const file of queue){
     const url=absolute(file)
     const res=await fetch(url,{signal:controller.signal,cache:'no-store',redirect:'error'})
     if(!res.ok||res.status!==200)throw Error(file)
     const headers=new Headers(res.headers)
     // The browser decodes compressed responses before exposing the stream.
     headers.delete('content-encoding');headers.delete('content-length')
     const reader=res.body.getReader(),pieces=[]
     for(;;){
      const {done,value}=await reader.read()
      if(done)break
      pieces.push(value);bytes+=value.byteLength;notify(bytes)
     }
     const body=new Blob(pieces)
     if(!body.size)throw Error(file)
     if(file.endsWith('.html')){
      const head=await body.slice(0,262144).text()
      if(file===page?!head.includes('data-instrument="'+item.id+'"'):!head.includes('<title>GeoLab'))throw Error(file)
     }
     await cache.put(url,new Response(body,{headers}))
    }
   }
   // Stop the other workers before removing a partial package.
   const workers=Array.from({length:3},download)
   try{await Promise.all(workers)}
   catch(error){
    controller.abort()
    await Promise.allSettled(workers)
    throw error
   }
   await cache.put(marker,new Response(JSON.stringify({bytes})))
  }catch(e){await caches.delete(name);throw e}
 }
 function emit(name,bytes){
  pending.set(name,bytes)
  window.dispatchEvent(new CustomEvent('geo:download',{detail:{name}}))
 }
 window.geoOffline=container=>{
  container.replaceChildren()
  if(!isSecureContext||location.protocol==='file:'||!('serviceWorker' in navigator)||!('caches' in window)){
   container.textContent='Для скачивания откройте GeoLab по HTTPS или на localhost в браузере с поддержкой офлайн-хранилища.'
   return
  }
  const controller=new AbortController(),first=document.createElement('div')
  const watch=new MutationObserver(()=>{
   if(!first.isConnected||first.parentNode!==container){controller.abort();watch.disconnect()}
  })
  watch.observe(document.body,{childList:true,subtree:true})
  for(const item of window.GEO_CONFIG.instruments){
   const legacy=prefix+item.id,name=legacy+':'+revision,label=item.brand+' '+item.model
   const row=container.childElementCount?document.createElement('div'):first,action=document.createElement('button')
   const progress=document.createElement('progress'),status=document.createElement('small')
   row.className='geoPack';row.dataset.id=item.id
   action.type='button';action.disabled=true;action.textContent=label
   progress.max=sizes[item.id]*1e6;progress.hidden=true
   progress.setAttribute('aria-label','Загрузка '+label)
   status.setAttribute('role','status')
   row.append(action,progress,status);container.append(row)
   let installed=false
   async function render(error=''){
    const busy=pending.has(name)
    progress.hidden=!busy
    if(busy){
     action.disabled=true
     const bytes=pending.get(name)
     progress.value=Math.min(progress.max*.99,bytes)
     action.textContent='Загрузка · '+label
     status.textContent=mb(bytes)
     return
    }
    try{
     const info=await saved(name)
     const outdated=!info&&await saved(legacy)
     installed=!!info
     action.textContent=(installed?'Удалить · ':outdated?'Обновить · ':'Скачать · ')+label
     status.textContent=error||(installed?'Доступно без сети · '+mb(info.bytes):outdated?'Доступна новая версия. Текущая копия сохранится до конца загрузки.':'Около '+mb(progress.max))
     action.disabled=false
    }catch{status.textContent='Браузер заблокировал доступ к хранилищу.';action.disabled=true}
   }
   window.addEventListener('geo:download',e=>{if(e.detail.name===name)render(e.detail.reason)},{signal:controller.signal})
   channel?.addEventListener('message',e=>{if(e.data===name)render()},{signal:controller.signal})
   action.onclick=async()=>{
    const remove=installed
    const change=async()=>{
    if(pending.has(name))return
    action.disabled=true
    let reason=''
    try{
     if(remove){await caches.delete(legacy);await caches.delete(name)}
     else if(await saved(name))return
     else{
      emit(name,0)
      await install(item,name,n=>emit(name,n))
      await caches.delete(legacy)
     }
    }catch(e){
     reason=installed?'Не удалось удалить пакет.':e.name==='QuotaExceededError'?'Недостаточно места для пакета.':'Не удалось скачать пакет. Проверьте подключение и доступ к хранилищу.'
    }finally{
     channel?.postMessage(name)
     pending.delete(name)
     window.dispatchEvent(new CustomEvent('geo:download',{detail:{name,reason}}))
    }
    }
    if(navigator.locks)await navigator.locks.request(name,change)
    else await change()
   }
   render()
  }
 }
})()
