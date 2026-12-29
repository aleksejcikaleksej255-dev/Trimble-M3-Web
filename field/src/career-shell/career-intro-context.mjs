// Display-only F01 module. Never creates/updates a project, observes, aims or grades.
export const PURPOSE = 'Здесь вырастет здание. Сначала проверим опорные точки, от которых его будут размечать.';
const pointNames = { K2:'марку K2 на восточной стороне участка', K3:'номерной болт у северного ограждения', K4:'болт у западного ограждения' };
const feature = (action,prompt,more={}) => ({action, prompt, stationId:null,targetId:null,hint:'',radio:prompt,...more});

export function deriveF01(project, {help=false, error=''}={}) {
  if (!project?.projectId) return feature('unavailable','Не удалось открыть проект. Вернитесь к его выбору.');
  const a=project.attempt;
  if (!a) return feature('begin','Начинаем у южного въезда.');
  if (a.fieldVersion!==1 || !Array.isArray(a.observations)) return feature('unavailable','Эту серию открыть не удалось. Сохранённые измерения не изменены.');
  if (a.accepted) return feature('complete','Опорные точки проверены. Дальше перенесём высоту нивелиром.');
  const rows=a.observations, at=(s,t)=>rows.find(r=>r.stationId===s&&r.pointId===t);
  const has=(s,t)=>!!at(s,t), place=a.stationId;
  const mode=['training','practice','pro'].includes(project.mode)?project.mode:'pro';
  const hints=mode==='training'||(mode==='practice'&&help);
  const show=(action,prompt,more={})=>feature(action,prompt,{stationId:place,...more});
  const tol=a.toleranceMm;
  const off=(s,t)=>{const r=at(s,t);return r&&Number.isFinite(tol)&&Number.isFinite(r.deviationMm)&&r.deviationMm>tol};
  const move=s=>show('relocate',s==='K1'?'Вернитесь к прибору у южного въезда.':'Перенесите прибор к проверенному болту у западного ограждения.',{nextStationId:s});
  if (!place) return move('K1');
  if (!['K1','K4'].includes(place)) return show('unavailable','Текущая установка неизвестна. Перепроверьте выбранный проект.');
  const restart=(prompt)=>show('review-series',prompt,{hint:hints?'Проверьте ориентирование и начните новую серию, когда будете готовы. Предыдущие наблюдения останутся в истории.':''});
  if (off('K1','K2')||off('K1','K4')||off('K4','K2')) return restart('Контроль не сошёлся. Проверьте серию перед продолжением.');
  const target=(s,t)=>{
    if (place!==s) return move(s);
    const first=s==='K1'&&t==='K2', repeat=s==='K4'&&t==='K3';
    const prompt=first?(hints?'Совместите крест в окуляре с центром марки K2. Нажмите «MEAS / ENT» (измерить).':'Измерьте марку K2 на восточной стороне участка.'):t==='K2'?'С нового места измерьте ту же восточную марку K2.':repeat?'Ещё раз измерьте болт K3, теперь с западной стороны.':t==='K3'?'Измерьте болт с номером K3 у северного ограждения.':'Измерьте болт K4 у западного ограждения.';
    const hint=hints?'Ищите '+pointNames[t]+'. Если цель размыта, настройте резкость. Крест в центре цели? Нажмите «MEAS / ENT».':'';
    const radio=first?(hints?'Это тахеометр. Он измеряет углы и расстояния. Сначала зададим ему направление по известной точке.':'Начни с марки K2 на восточной стороне участка. Это наша известная точка.'):repeat?'Теперь посмотри на тот же северный болт отсюда. Нам нужна независимая проверка.':prompt;
    const revealText=first?'На восточной стороне участка найди марку с подписью K2.':prompt;
    const saved=rows.at(-1),lastLabel=saved&&pointNames[saved.pointId]&&['K1','K4'].includes(saved.stationId)?saved.pointId:null;
    const feedback=error?String(error).slice(0,240):lastLabel?(saved.pointId==='K2'?'Направление записано.':'Замер '+lastLabel+' записан.'):'';
    return show('measure',prompt,{targetId:t,hint,radio,revealText,feedback,key:s+':'+t});
  };
  if (!has('K1','K2')) return target('K1','K2');
  if (!has('K1','K3')) return target('K1','K3');
  if (!has('K1','K4')) return target('K1','K4');
  if (!has('K4','K2')) return target('K4','K2');
  if (!has('K4','K3')) return target('K4','K3');
  const feedback=String(a.rejected?.at(-1)?.error||'');
  // The actual core, not this guide, makes the decision on submission. No solution is filled in.
  return show('decide','Сравните замеры с каталогом и укажите, какие точки можно брать для разбивки.',{hint:hints?'Сверьте повторный замер с первым, а оба результата — с каталогом.':'',feedback});
}

// One controllable presentation timeline. Reads fresh state per stage. Hash/nav/project switches
// should cancel it; project/attempt/station/step changes also invalidate stale pending cues.
export function startArrival({
  getProject, onFly=()=>{}, onLand=()=>{}, onReady=()=>{},
  onOther=()=>{}, onError=()=>{}, reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false,
  clock=globalThis.performance, frame=globalThis.requestAnimationFrame?.bind(globalThis),
  unframe=globalThis.cancelAnimationFrame?.bind(globalThis),
  setTimer=globalThis.setTimeout.bind(globalThis),clearTimer=globalThis.clearTimeout.bind(globalThis)
}={}) {
  let phase='init', raf=null, timer=null, anchor=null;
  const current=()=>{const p=getProject?.(),c=deriveF01(p);return {p,c,key:[p?.projectId,p?.attempt?.attemptId,c.stationId,c.action,c.targetId].join('/')}};
  const cancel=()=>{phase='end';if(raf!==null)unframe?.(raf);if(timer!==null)clearTimer(timer);raf=timer=null};
  const wait=(ms,fn)=>{timer=setTimer(()=>{timer=null;if(phase==='end')return;try{fn()}catch(e){cancel();onError(e)}},ms)};
  const live=()=>{const x=current();if(x.key!==anchor){cancel();return null}return x.c};
  const land=()=>{
    if(!['init','flight'].includes(phase))return;
    if(raf!==null)unframe?.(raf);raf=null;phase='quiet';
    try{onFly(1);onLand();if(phase==='end')return;const x=current();anchor=x.key;
      if(x.c.action!=='measure'){cancel();onOther(x.c);return}
      // The visitor retains control. After a quiet two-second arrival, publish one task
      // and its contextual action; opening the genuine device always requires their click.
      wait(1000,()=>{const c=live();if(!c)return;cancel();onReady(c)});
    }catch(e){cancel();onError(e)}
  };
  // Defer all callbacks until the handle can be assigned (also when reduced motion is enabled).
  wait(0,()=>{if(phase!=='init')return;if(reducedMotion||!frame){land();return}
    phase='flight';const t0=clock.now();onFly(0);
    const tick=()=>{raf=null;if(phase!=='flight')return;try{
      const k=Math.max(0,Math.min(1,(clock.now()-t0)/4200));
      if(k===1){land();return}onFly(k);if(phase==='flight')raf=frame(tick)
    }catch(e){cancel();onError(e)}};
    if(phase==='flight')raf=frame(tick)
  });
  return {cancel,skipFlight:()=>{if(phase==='init'&&timer!==null){clearTimer(timer);timer=null}land()},get phase(){return phase}};
}

// Attach to the shell's lower safe-area. No buttons, focus stealing or reads from the instrument.
export function createCaption(host) {
  const box=host.ownerDocument.createElement('aside'),who=host.ownerDocument.createElement('strong'),text=host.ownerDocument.createElement('span');
  box.className='gc-context-caption'; box.hidden=true;box.setAttribute('role','status');box.setAttribute('aria-live','polite');box.setAttribute('aria-atomic','true');
  box.append(who,text);host.append(box);
  return {node:box,show(message,speaker='Прораб'){if(!message){box.hidden=true;who.textContent='';text.textContent='';return}box.hidden=false;who.textContent=speaker?speaker+': ':'';text.textContent=String(message)},hide(){box.hidden=true;who.textContent='';text.textContent=''},destroy(){box.remove()}};
}
