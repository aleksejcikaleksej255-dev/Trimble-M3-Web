// Per-instrument caches include a small static catalog so deleting any one
// package never removes a dependency of another. Only the button writes data.
;(()=>{
 const root=new URL('./',location.href)
 const prefix='geolab-pack:'+root.pathname+':'
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(prefix):null
 const sizes={m3:19.6,south:14.1,focus:8.4,nikon:8.5}
 const mb=n=>(n/1e6).toFixed(1).replace('.',',')+' МБ'
 const pending=new Map()
 const absolute=file=>new URL(file,root).href
 const marker=absolute('.geo-ready')
 const belongs=(name,key)=>name===key||name.startsWith(key+':')
 async function copies(key){
  const found=[]
  for(const name of (await caches.keys()).reverse()){
   if(!belongs(name,key))continue
   const response=await caches.match(marker,{cacheName:name})
   if(!response)continue
   try{
    const meta=await response.json()
    if(Number.isFinite(meta.bytes)&&meta.bytes>0)found.push({name,meta})
   }catch{/* An incomplete or damaged marker is not a saved package. */}
  }
  return found.sort((a,b)=>(b.meta.completedAt||0)-(a.meta.completedAt||0))
 }
 function packageFiles(item){
  const page=item.link.split('?')[0]
  const terrain={"trimble-m3.html": ["geo/terrain/aerial_grass_rock.jpg", "geo/terrain/asphalt_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/grass_path_2.jpg", "geo/terrain/kloofendal_48d_partly_cloudy.jpg", "geo/terrain/metal_plate.jpg"], "south-dl-202.html": ["geo/terrain/asphalt_02.jpg", "geo/terrain/bark_brown_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/grass_path_2.jpg", "geo/terrain/kloofendal_48d_partly_cloudy.jpg", "geo/terrain/leafy_grass.jpg", "geo/terrain/red_brick_03.jpg"], "focus-6plus.html": ["dl-terrain/01.webp", "geo/terrain/aerial_grass_rock.jpg", "geo/terrain/asphalt_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/metal_plate.jpg"], "nikon-nivo-5mplus.html": ["dl-terrain/01.webp", "geo/terrain/aerial_grass_rock.jpg", "geo/terrain/asphalt_02.jpg", "geo/terrain/concrete_wall_004.jpg", "geo/terrain/metal_plate.jpg"]}
  const files=[...(terrain[page]||[]),'index.html','app.webmanifest','offline.js','geo/meadow.mp3','geo-qr.js','geo/m3.webp',
   ...[0,1,2,3].map(n=>'geo/studio/'+n+'.webp'),
   ...Object.keys(sizes).map(id=>'geo/'+id+'-stage-a.webp'),
   ...Object.keys(sizes).map(id=>'geo/'+id+'-stage-b.webp'),page]
  if(item.id==='focus'||item.id==='nikon')files.push(page.replace('.html','.webp'))
  if(item.id==='south')files.push('dl202.webp')
  return {page,files}
 }
 // Compute a per-package version from the deployed resources, not a manually
 // incremented constant. HEAD does not download the package bodies.
 function validator(response){
  const etag=response.headers.get('etag')
  // An HTTP server may weaken the ETag when compressing the same body.
  if(etag)return 'etag:'+etag.replace(/^W\//,'')
  const modified=response.headers.get('last-modified')
  return modified?'modified:'+modified+';length:'+(response.headers.get('content-length')||''):null
 }
 function probePool(){
  const control=new AbortController()
  return {values:new Map(),queue:[],active:0,control,timer:null}
 }
 function probe(file,pool){
  if(!pool.values.has(file)){
   if(pool.timer===null)pool.timer=setTimeout(()=>pool.control.abort(),8000)
   pool.values.set(file,new Promise(resolve=>{
    pool.queue.push({file,resolve})
    drain()
   }))
  }
  return pool.values.get(file)
  function drain(){
   while(pool.active<6&&pool.queue.length){
    const job=pool.queue.shift()
    if(pool.control.signal.aborted){job.resolve(null);continue}
    pool.active++
    fetch(absolute(job.file),{method:'HEAD',signal:pool.control.signal,cache:'no-store',redirect:'error'})
     .then(response=>job.resolve(response.ok?validator(response):null),()=>job.resolve(null))
     .finally(()=>{
      pool.active--;drain()
      if(!pool.active&&!pool.queue.length){clearTimeout(pool.timer);pool.timer=null}
     })
   }
  }
 }
 async function versionOf(item,probes){
  if(navigator.onLine===false)return null
  const {files}=packageFiles(item)
  const values=await Promise.all(files.map(async file=>[file,await probe(file,probes)]))
  if(values.some(([,value])=>!value))return null
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(values)))
  return {revision:'pack2-'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''),validators:new Map(values)}
 }
 // A ready registration may still control this page with an older worker.
 // Require the current worker to confirm support of the new SOUTH photo.
 function southPhotoGuard(registration){
  const service=navigator.serviceWorker
  let updated=false
  function probe(deadline){
   const worker=service.controller
   if(!worker||worker.state!=='activated'||registration.active!==worker||Date.now()>=deadline)return Promise.resolve(false)
   return new Promise(resolve=>{
    const channel=new MessageChannel()
    let finished=false
    const finish=ok=>{
     if(finished)return
     finished=true
     clearTimeout(timer)
     channel.port1.onmessage=null
     channel.port1.close()
     try{channel.port2.close()}catch{}
     resolve(ok&&service.controller===worker&&registration.active===worker&&worker.state==='activated')
    }
    const timer=setTimeout(()=>finish(false),Math.min(500,Math.max(0,deadline-Date.now())))
    channel.port1.onmessage=e=>finish(e.data==='geolab:offline:south-photo-ready')
    try{worker.postMessage('geolab:offline:probe-south-photo',[channel.port2])}catch{finish(false)}
   })
  }
  return async()=>{
   const deadline=Date.now()+15000
   if(await probe(deadline))return
   if(!updated){
    updated=true
    let timeout
    try{
     await Promise.race([registration.update(),new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(Error('offline worker update timeout')),Math.max(0,deadline-Date.now()))
     })])
    }catch{/* An in-flight worker may still activate. Check the controller below. */}
    finally{clearTimeout(timeout)}
   }
   while(Date.now()<deadline){
    if(await probe(deadline))return
    await new Promise(resolve=>setTimeout(resolve,150))
   }
   throw Error('SOUTH offline worker not active')
  }
 }
 async function install(item,name,version,notify){
  const registration=await navigator.serviceWorker.register(absolute('sw.js'))
  await navigator.serviceWorker.ready
  const verifyWorker=item.id==='south'?southPhotoGuard(registration):null
  if(verifyWorker)await verifyWorker()
  const {page,files}=packageFiles(item)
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
     // Do not publish a mixture if a deployment changes during the download.
     if(version&&validator(res)!==version.validators.get(file))throw Error(file)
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
   if(verifyWorker)await verifyWorker()
   await cache.put(marker,new Response(JSON.stringify({bytes,revision:version?.revision||null,completedAt:Date.now()})))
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
   if(!first.isConnected||first.parentNode!==container){controller.abort();probes.control.abort();watch.disconnect()}
  })
  watch.observe(document.body,{childList:true,subtree:true})
  const probes=probePool()
  for(const item of window.GEO_CONFIG.instruments){
   const key=prefix+item.id,label=item.brand+' '+item.model
   const row=container.childElementCount?document.createElement('div'):first,action=document.createElement('button')
   const progress=document.createElement('progress'),status=document.createElement('small')
   row.className='geoPack';row.dataset.id=item.id
   action.type='button';action.disabled=true;action.textContent=label
   progress.max=sizes[item.id]*1e6;progress.hidden=true
   progress.setAttribute('aria-label','Загрузка '+label)
   status.setAttribute('role','status')
   row.append(action,progress,status);container.append(row)
   let installed=false,version=null,checking=true
   versionOf(item,probes).then(value=>{version=value}).catch(()=>{}).finally(()=>{
    checking=false;render()
   })
   async function render(error=''){
    const busy=pending.has(key)
    progress.hidden=!busy
    if(busy){
     action.disabled=true
     const bytes=pending.get(key)
     progress.value=Math.min(progress.max*.99,bytes)
     action.textContent='Загрузка · '+label
     status.textContent=mb(bytes)
     return
    }
    try{
     const ready=await copies(key)
     const current=version&&ready.find(entry=>entry.meta.revision===version.revision)
     const info=current||ready[0]
     const outdated=!!info&&!current&&(!!version||(!info.meta.completedAt&&navigator.onLine!==false&&!checking))
     installed=!!info&&!outdated
     if(checking){
      action.disabled=true
      status.textContent='Проверяем версию пакета…'
      return
     }
     action.textContent=(installed?'Удалить · ':outdated?'Обновить · ':'Скачать · ')+label
     status.textContent=error||(installed?'Доступно без сети · '+mb(info.meta.bytes)+(version?'':' · версия не проверена'):outdated?'Доступна новая версия. Текущая копия сохранится до конца загрузки.':'Около '+mb(progress.max))
     action.disabled=false
    }catch{status.textContent='Браузер заблокировал доступ к хранилищу.';action.disabled=true}
   }
   window.addEventListener('geo:download',e=>{if(e.detail.name===key)render(e.detail.reason)},{signal:controller.signal})
   channel?.addEventListener('message',e=>{if(e.data===key)render()},{signal:controller.signal})
   action.onclick=async()=>{
    const remove=installed
    const change=async()=>{
    if(pending.has(key))return
    action.disabled=true
    let reason=''
    try{
     if(remove){
      for(const name of await caches.keys())if(belongs(name,key))await caches.delete(name)
     }else{
      emit(key,0)
      // Recheck on click: a release may have happened since the dialog opened.
      const latest=await versionOf(item,probePool()).catch(()=>null)
      if(!latest&&version)throw Error('version check failed')
      if(latest)version=latest
      const ready=await copies(key)
      if(latest&&ready.some(entry=>entry.meta.revision===latest.revision))return
      // Every attempt has its own cache; a failed/parallel attempt never
      // overwrites or removes a previously confirmed copy.
      const name=key+':'+(latest?.revision||'pack2-unverified')+':'+crypto.randomUUID()
      await install(item,name,latest,n=>emit(key,n))
      // Commit is the ready marker written by install(). Only after that
      // may old revisions be deleted. Keep a concurrent same-release copy.
      for(const entry of ready)if(!latest||entry.meta.revision!==latest.revision){
       try{await caches.delete(entry.name)}catch{/* The confirmed new copy remains available. */}
      }
     }
    }catch(e){
     reason=remove?'Не удалось удалить пакет.':e.name==='QuotaExceededError'?'Недостаточно места для пакета. Прежняя копия сохранена.':'Не удалось скачать пакет. Проверьте подключение и доступ к хранилищу. Прежняя копия не изменена.'
    }finally{
     channel?.postMessage(key)
     pending.delete(key)
     window.dispatchEvent(new CustomEvent('geo:download',{detail:{name:key,reason}}))
    }
    }
    if(navigator.locks)await navigator.locks.request(key,change)
    else await change()
   }
   render()
  }
 }
})()
