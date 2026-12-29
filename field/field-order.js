// The plan reads the same horizontal coordinates as the physical F01 markers.
// It has no reference to the camera, measurement API or instrument controls.
window.fieldOrder=(()=>{
 const orders={
  F01:{
   title:'Проверка опор перед разбивкой',
   why:'Перед разбивкой нужно понять, каким опорам можно доверять.',
   landmarks:{
    K2:'Настоящая призма на стойке. Нажми «Показать K2» на площадке; в приборе ориентируйся по широкому визиру.',
    K3:'Выбери K3. Рядом есть другая метка без номера — проверь, что визируешь нужную физическую призму.',
    K4:'Выбери K4. В широком визире найди именно эту физическую призму.'
   },
   steps:['Перейди к прибору. Первая цель — K2. После записи каждого измерения следующая цель выбирается автоматически.',
    'В широком «Визире» найди настоящую призму. Стрелка показывает сторону, если цель вне кадра. Поворачивай вручную; в окуляре настрой резкость, совмести перекрестие с центром призмы, затем MEAS / ENT.',
    'Если нет сигнала, проверь название точки, фокус и совпадение перекрестия с физической призмой. С K1 нужно снять K2, K3 и K4 по очереди.',
    'После проверки K4 перейди на неё. Повтори K2 и K3 с новой станции.',
    'Сверь журнал с каталогом опор. Выбери рабочий лист и опоры, обоснуй решение по K3.'],
   rule:'Нужны пять записей с двух станций. Допуск в плане — 15 мм. Проверь опоры и сходимость двух определений K3. При расхождении повтори наблюдения.'
  }
 }
 function diagram(station,target,mini=false){
  const api=window.CareerF01
  const pts=Object.fromEntries(['K1','K2','K3','K4'].map(id=>[id,api.catalog[id]]))
  for(const p of api.scene(station))if(Object.hasOwn(pts,p.name))pts[p.name]=p
  const points=Object.values(pts), east=points.map(p=>p.e), north=points.map(p=>p.n)
  const left=Math.min(...east),top=Math.max(...north)
  const scale=Math.min(192/(Math.max(...east)-left),126/(top-Math.min(...north)))
  const xy=id=>[148+(pts[id].e-(left+Math.max(...east))/2)*scale,32+(top-pts[id].n)*scale]
  const [x,y]=xy(station)
  let marks=''
  if(target&&Object.hasOwn(pts,target)){
   const [u,v]=xy(target),a=Math.atan2(v-y,u-x)
   marks='<path d="M'+x+' '+y+' L'+(u-14*Math.cos(a))+' '+(v-14*Math.sin(a))+'" stroke="#f8c46a" stroke-width="2.5" stroke-dasharray="6 3" marker-end="url(#orderTip)"/>'
  }
  for(const id of Object.keys(pts)){
   const [u,v]=xy(id),c=id===station?'#62e3cd':id===target?'#f8c46a':'#d4e4e6'
   if(mini){marks+='<circle cx="'+u+'" cy="'+v+'" r="'+(id===station||id===target?19:11)+'" fill="'+c+'"/>';continue}
   marks+='<g transform="translate('+u+' '+v+')" fill="'+c+'"><circle r="7"/><text x="13" y="5">'+id+'</text></g>'
  }
  if(mini)return '<svg aria-hidden="true" viewBox="55 0 190 190">'+marks.replace('stroke-width="2.5" stroke-dasharray="6 3" marker-end="url(#orderTip)"','stroke-width="10"')+'</svg>'
  return '<svg viewBox="0 0 300 185" role="img" aria-label="Абрис опор. Север вверху"><defs><marker id="orderTip" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#f8c46a"/></marker></defs><text x="15" y="22" fill="#ccdcdd">↑ С</text>'+marks+'</svg>'
 }
 function update(context,head,footer){
  const info=orders[context.mission],guide=context.guided
  if(!info||!guide){
   footer?.querySelector('.fo-link')?.remove()
   return
  }
  const station=context.stationId||'K1',pro=context.mode==='pro'
  const id=pro?null:guide.targetId
  const clue=info.landmarks[id]
  function show(){
   const dlg=document.createElement('dialog')
   dlg.className='fo-sheet'
   dlg.setAttribute('aria-label','Задание от прораба')
   dlg.innerHTML='<header><b>Прораб · F01</b><button type="button">Закрыть</button></header>'+
    '<h2>'+info.title+'</h2><p>'+info.why+'</p><strong>Станция '+station+(id?' → '+id:'')+'</strong>'+
    (pro?'':diagram(station,id))+(clue?'<p>'+clue+'</p>':'')+
    '<h3>Порядок работы</h3><ol>'+info.steps.map(s=>'<li>'+s+'</li>').join('')+'</ol><h3>Условия сдачи</h3><p>'+info.rule+'</p>'
   dlg.querySelector('button').onclick=()=>dlg.close()
   dlg.onclose=()=>dlg.remove()
   document.body.append(dlg);dlg.showModal()
  }
  for(const el of [head,footer]){
   if(!el)continue
   let link=el.querySelector('.fo-link')
   if(!link){
    link=document.createElement('button');link.type='button';link.className='fo-link'
    if(el===head)el.append(link)
    else el.prepend(link)
   }
   link.textContent=el===head&&id?station+' → '+id+' · Задача':'Задача'
   if(!pro&&id)link.insertAdjacentHTML('afterbegin',diagram(station,id,true))
   link.onclick=show
  }
  const objective=head?.querySelector('.cs-guided-instrument-objective')
  if(objective&&clue)objective.textContent='Цель: '+id+' · наведите перекрестие на призму, настройте фокус и нажмите MEAS / ENT.'
 }
 return {orders,update}
})()
