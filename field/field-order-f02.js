/* F02 work order, presentation only. Reads the same horizontal positions as the
   physical scene. No reference to camera, aim control, grade or mutation API. */
(() => {
  const prior = window.fieldOrder;
  if (!prior || typeof prior.update !== 'function') throw Error('Genuine F01 field-order module must load first');
  const ids = ['RpA','S1','T','S2','RpB'];
  const labels = Object.freeze({RpA:'Rp-А',S1:'S1',T:'T',S2:'S2',RpB:'Rp-Б'});
  const info = Object.freeze({
    title:'Откуда считать ноль?',
    sms:'Привет. Перенеси высоту от проверенного исходного репера до контрольного. Найди рабочую отметку поворотной точки T: она нужна для высотной разбивки участка. Сдай весь ход и сверенный журнал.',
    steps:[
      'S1: включи SOUTH DL-202, открой MENU → 1.Measure → 3.Leveling, создай журнал. Введи известную отметку Rp-А из каталога. Сними задний отсчёт BS на рейке Rp-А (код A), затем передний FS на рейке T (код B). На обе рейки наводись и фокусируйся вручную; снимай реальные показания MEAS и подтверждай запись в журнале.',
      'Оставь T на одной и той же неподвижной поворотной опоре. После двух записей прибор предложит Relocate. Нажми ENT, чтобы перенести установку на S2.',
      'S2: сними задний отсчёт BS по той же рейке T (код B), затем передний FS по контрольному реперу Rp-Б (код C). Смысл T — перенести высоту между двумя установками, не меняя исходную точку при переносе прибора.',
      'После четырёх записей выйди в меню прибора: Data Manage → File Output → LvMeasData. Выбери свой нивелирный проект, выгрузи TSV. Вернись на площадку и в проверке хода загрузи тот же файл, не редактируя его.',
      'По сохранённым данным проверь замыкание хода на каталожный Rp-Б, распределение поправки по длинам участков и уравненную отметку T. Введи её с точностью до миллиметра и нажми «Сдать F02».'
    ],
    rule:'Нужны ровно четыре действительных записи: S1: BS Rp-А, FS T; S2: BS T, FS Rp-Б. Допуск невязки ±4 мм. Исходная и контрольная отметки — каталожные данные, а не отсчёты и не ответ. Продолжение карьеры возможно только после принятого результата.',
    landmarks:Object.freeze({
      RpA:'Исходный репер с рейкой Rp-А (A). Ищи рейку именно на закреплённой марке, а не стоящие рядом предметы.',
      T:'Поворотная рейка T (B) на одной и той же опоре («черепашке»). Не меняй её положение между установками.',
      RpB:'Контрольный репер с рейкой Rp-Б (C). Сверь обозначение рейки, не путай её с поворотной.'
    })
  });
  let planPromise = null;
  const pointOK = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  function checkPoints(points) {
    if (!points || !ids.every(id => pointOK(points[id]))) throw Error('Неполная схема F02');
    const es=ids.map(id=>points[id][0]),ns=ids.map(id=>points[id][1]);
    if (new Set(ids.map(id=>points[id].slice(0,2).join('/'))).size!==ids.length) throw Error('Совпали точки схемы F02');
    return {es,ns};
  }
  function loadPlan() {
    if (!planPromise) planPromise=import('./f02-visual/f02-world.mjs').then(mod=>{
      if(!mod.F02_VISUAL_ENABLED)throw Error('Геометрия F02 отключена');
      checkPoints(mod.F02_POINTS);
      return mod.F02_POINTS;
    }).catch(error=>{planPromise=null;throw error;});
    return planPromise;
  }
  function direction(points,station,target) {
    checkPoints(points);
    if(!['S1','S2'].includes(station)||!['RpA','T','RpB'].includes(target)) return null;
    const a=points[station],b=points[target],angle=(Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI+360)%360;
    return ['север','северо-восток','восток','юго-восток','юг','юго-запад','запад','северо-запад'][Math.round(angle/45)%8];
  }
  function projection(points) {
    const {es,ns}=checkPoints(points),e0=Math.min(...es),n0=Math.min(...ns),e1=Math.max(...es),n1=Math.max(...ns);
    const scale=Math.min(232/(e1-e0||1),166/(n1-n0||1));
    return Object.fromEntries(ids.map(id=>[id,[150+(points[id][0]-(e0+e1)/2)*scale,108-(points[id][1]-(n0+n1)/2)*scale].map(v=>Math.round(v*100)/100)]));
  }
  function diagram(points,station,target,phase) {
    const placed=projection(points),xy=id=>placed[id].join(' ');
    const stations=['S1','S2'];
    let paths='<path d="M'+ids.map(xy).join(' L')+'" fill="none" stroke="#90aeb2" stroke-width="2" stroke-dasharray="5 4"/>';
    if(phase==='measure'&&stations.includes(station)&&['RpA','T','RpB'].includes(target)) {
      paths+='<path d="M'+xy(station)+' L'+xy(target)+'" fill="none" stroke="#ffce73" stroke-width="3"/>';
    }
    const marks=ids.map(id=>{
      const [x,y]=placed[id],s=stations.includes(id),active=id===station,aim=phase==='measure'&&id===target;
      const color=active?'#64e5d0':aim?'#ffce73':'#e0e9e9',fill=active?'#64e5d0':aim?'#ffce73':s?'#0c2933':'#e0e9e9';
      return '<g transform="translate('+x+' '+y+')" fill="'+color+'">'+
        (s?'<rect x="-7" y="-7" width="14" height="14" rx="3" fill="'+fill+'" stroke="'+color+'" stroke-width="2"/>':'<circle r="6" fill="'+fill+'"/>')+
        '<text x="0" y="'+(s?'-13':'18')+'" text-anchor="middle" fill="'+color+'">'+labels[id]+'</text></g>';
    }).join('');
    return '<svg viewBox="0 0 300 225" role="img" aria-label="План нивелирного хода Rp-А, S1, T, S2, Rp-Б. Север вверху"><text x="13" y="19" fill="#d0dddd">↑ С</text>'+paths+marks+'</svg>';
  }
  function current(context) {
    const guide=context.guided||{},phase=guide.orderPhase||'measure';
    const station=context.stationId==='S2'?'S2':'S1';
    const pro=context.mode==='pro',id=!pro&&phase==='measure'&&['RpA','T','RpB'].includes(guide.targetId)?guide.targetId:null;
    return {station,phase,id,pro,kind:id&&guide.kind};
  }
  function datum(career) {
    if(!Number.isFinite(career?.base)||!Number.isFinite(career?.end))return null;
    const fmt=v=>v.toFixed(3).replace('.',',')+' м';
    return 'Каталог реперов: Rp-А '+fmt(career.base)+'; Rp-Б '+fmt(career.end)+'. Отметка T подлежит определению.';
  }
  function show(context,invoker) {
    document.querySelector('.fo-sheet[data-f02-order]')?.close();
    const now=window.__shell?.getWorldContext?.();
    if(now?.mission==='F02')context=now;
    const {station,phase,id,pro,kind}=current(context);
    const dlg=document.createElement('dialog');
    dlg.className='fo-sheet f02-order-sheet';
    dlg.dataset.f02Order='';
    dlg.setAttribute('aria-label','Задание от прораба F02');
    const header=document.createElement('header'),who=document.createElement('b'),close=document.createElement('button');
    who.textContent='SMS · Прораб / №2';close.type='button';close.textContent='Закрыть';header.append(who,close);dlg.append(header);
    const add=(tag,text,parent=dlg)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
    add('h2',info.title);
    add('p',info.sms).className='f02-order-sms';
    const coords=datum(window.CareerF02);
    if(coords)add('p',coords);
    const status=id?'Установка '+station+' · '+kind+' '+labels[id]:phase==='relocate'?'Перенос на S2':phase==='export'?'Выгрузка журнала':phase==='restore'?'Сверка TSV':phase==='deliver'?'Сдача результата':phase==='complete'?'Ход принят · следующий E01 пока недоступен':'Установка '+station;
    add('strong',status);
    const plan=add('div','Загружаем схему фактического расположения…');plan.className='f02-order-plan';
    const clue=id?add('p',info.landmarks[id]):null;
    loadPlan().then(points=>{
      if(!dlg.isConnected)return;
      plan.innerHTML=diagram(points,station,id,pro?'static':phase);
      if(clue){
        const d=direction(points,station,id);
        if(d)clue.textContent=info.landmarks[id]+' Направление от '+station+': '+d+'.';
      }
    }).catch(()=>{
      if(dlg.isConnected)plan.textContent='Схема пока недоступна. Сверяйся с физическими обозначениями на площадке; условных координат не подставляем.';
    });
    add('h3','Порядок работы');
    const list=document.createElement('ol');for(const line of info.steps)add('li',line,list);dlg.append(list);
    add('h3','Условия сдачи');add('p',info.rule);
    close.onclick=()=>dlg.close();
    dlg.addEventListener('close',()=>{dlg.remove();if(invoker?.isConnected)invoker.focus({preventScroll:true});},{once:true});
    document.body.append(dlg);dlg.showModal();close.focus({preventScroll:true});
  }
  function update(context,head,footer) {
    if(context?.mission!=='F02'||!context.guided) {
      for(const el of [head,footer])el?.querySelector('.fo-link[data-f02-order]')?.remove();
      return prior.update(context,head,footer);
    }
    const {station,id,kind}=current(context);
    for(const el of [head,footer]) {
      if(!el)continue;
      let link=el.querySelector('.fo-link');
      if(!link){link=document.createElement('button');link.type='button';link.className='fo-link';if(el===head)el.append(link);else el.prepend(link);}
      // Reset the F01 mini diagram if a shared footer is reused.
      link.dataset.f02Order='';
      link.textContent=el===head&&id?station+' · '+kind+' '+labels[id]+' · Задача':'Задача';
      link.setAttribute('aria-label','Открыть задание F02');
      link.onclick=()=>show(context,link);
    }
  }
  window.fieldOrder=Object.freeze({...prior,orders:{...prior.orders,F02:info},update});
  // Read-only contracts for independent tests (no instrument, project or DOM writes).
  window.fieldOrderF02=Object.freeze({direction,projection,diagram,current,datum,info});
})();
