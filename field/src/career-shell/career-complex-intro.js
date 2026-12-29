(function(){
  'use strict';
  // Route owns the save; this isolated presentation controller has no core/storage API.
  const base=new URL('../../',document.currentScript.src);
  function mount(host,{onDone,reducedMotion=false,replay=false}={}){
    const nonce=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;
    if(reducedMotion&&!replay){queueMicrotask(()=>onDone?.('reduced-motion'));return {dispose(){}};}
    const layer=document.createElement('section');layer.className='gc-complex-intro';layer.setAttribute('aria-label','Вступление. Будущий комплекс');
    const frame=document.createElement('iframe');frame.title='Пролёт над будущим комплексом';frame.className='gc-complex-intro-frame';frame.allow='fullscreen';
    const panel=document.createElement('div');panel.className='gc-complex-intro-controls';
    const status=document.createElement('span');status.className='gc-complex-intro-status';status.textContent='Подготовка будущего комплекса…';status.setAttribute('role','status');
    const again=document.createElement('button');again.type='button';again.textContent='С начала';again.disabled=true;
    const skip=document.createElement('button');skip.type='button';skip.className='gc-complex-intro-skip';skip.textContent=replay?'Вернуться к работе':'Пропустить';
    panel.append(status,again,skip);layer.append(frame,panel);host.append(layer);
    let closed=false,ready=false;
    const finish=(reason)=>{if(closed)return;dispose();onDone?.(reason);};
    const url=new URL('intro-cinematic/index.html',base);url.searchParams.set('nonce',nonce);
    if(replay)url.searchParams.set('replay','1');
    // Any failure is recoverable: the return/skip button works even before JS/GLB loads.
    function dispose(){if(closed)return;closed=true;clearTimeout(timer);window.removeEventListener('message',onMessage);window.removeEventListener('keydown',onKey);layer.remove();}
    function onKey(e){if(e.key==='Escape'){e.preventDefault();finish('skip');}}
    function onMessage(e){
      if(closed||e.origin!==base.origin||e.source!==frame.contentWindow||e.data?.nonce!==nonce||e.data?.kind!=='geo-intro-status')return;
      if(e.data.state==='ready'){ready=true;again.disabled=false;status.textContent='';clearTimeout(timer);}
      if(e.data.state==='ended')finish('completed');
      if(e.data.state==='error'){clearTimeout(timer);status.textContent='Пролёт недоступен. Можно сразу перейти на площадку.';again.disabled=false;}
    }
    const timer=setTimeout(()=>{if(!ready&&!closed){status.textContent='Загрузка занимает больше времени. Можно пропустить.';again.disabled=false;}},20000);
    again.onclick=()=>{if(closed)return;if(ready)frame.contentWindow.postMessage({kind:'geo-intro-command',nonce,command:'replay'},base.origin);else{status.textContent='Повторная загрузка…';frame.src=url.href;}};
    skip.onclick=()=>finish('skip');window.addEventListener('message',onMessage);window.addEventListener('keydown',onKey);frame.src=url.href;
    return {dispose};
  }
  window.GeoComplexIntro={mount};
})();