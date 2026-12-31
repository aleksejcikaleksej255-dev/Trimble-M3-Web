import {previousEntry} from './report-retry.mjs';
import {openField} from './session.mjs';
import {connectTS} from './route_ts.mjs';
import {connectSouth11} from './route11_south.mjs';
import {verifyFieldReceipt} from './common/receipt-registry.mjs';
import {derive} from './19-22/field-engine.mjs';
import {F11} from './19-22/survey-data.mjs';
import {f11ConcreteAim,guidedF11} from './f06/optics/ec/modules/f11-edge-guidance.mjs';
import {step,CARD,PREV,memoryMatches,localEnvelope} from './route11_plan.mjs';
const names={W2:'опорная призма W2',W3:'опорная призма W3',W4:'опорная призма W4',
 P01_Xplus:'северная кромка P01',P01_Xminus:'южная кромка P01',P01_Yplus:'восточная кромка P01',P01_Yminus:'западная кромка P01',
 'P02-CENTRE':'центр второй сваи (P02)','RB-L':'высотная марка РБ-Л',P01:'верх первой сваи (P01)',P02:'верх второй сваи (P02)'};
export function start11({prior,projectId,jobId,frame,mode,receiptReady=()=>{}}){
 if(!['training','practice','professional','control','exam'].includes(mode))throw Error('Неизвестный режим прохождения');
 function valid(r,c){
  const local=localEnvelope(c.id,projectId,jobId,localStorage);
  return !!local&&r?.jobId===jobId&&r.missionId===c.id&&JSON.stringify(r.journal)===JSON.stringify(local.journal)&&
    verifyFieldReceipt(r,{projectId,sourceCardSHA256:c.sha256,verifyNativeSession:x=>memoryMatches(x,localStorage)});
 }
 const field=openField({missionId:'F11',projectId,jobId,prior,catalog:{order:[CARD]},frameWindow:frame.contentWindow,verifyPrior:r=>valid(r,PREV)});
 const header=document.querySelector('header'),title=header.querySelector('span'),out=header.querySelector('output');
 header.querySelector('strong').textContent='20 · Свая на месте?';
 const text=t=>out.textContent=t;
 function control(t,handler){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=handler;header.append(b);return b}
 const action=a=>{const r=field.controls(a);if(!r.ok)return text(r.reason);draw()};
 let active,receipt;
 function draw(){
  active?.abort();active=new AbortController();frame.inert=true;frame.src='about:blank';text('');
  header.querySelectorAll('button,form,details').forEach(n=>n.remove());
  const s=field.state;
  if(!memoryMatches({journal:s,missionId:'F11',projectId,jobId},localStorage))return text('Не хватает подлинной записи прибора. Проект сохранён без изменений.');
  if(!s.revision){title.textContent='Прораб: проверь обе сваи, прежде чем бригада продолжит работу. Сравни положение и высоту с проектом.';
   control('Открыть чертёж '+F11.revision,()=>action({type:'revision',revision:F11.revision}));return}
  if(s.passed){receipt=field.receipt(r=>valid(r,CARD));if(!receipt)return text('Не удалось подтвердить квитанцию приборами');
   title.textContent='Свая P01: стоп по плану; высота в допуске. Свая P02 принята.';text('Проверяем записи в памяти приборов…');receiptReady(receipt);return}
  const job=step(s.rows);
  if(!job){
   const q=derive(s);if(!q)return text('Измерения не согласуются. Приёмка недоступна.');
   title.textContent='Передай прорабу решение по каждой свае. Плановый допуск 25 мм, высотный ±10 мм.';
   const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Что показали мои измерения';details.append(summary);
   const p=document.createElement('p');p.textContent='P01: ΔX '+q.deltaXmm.toFixed(1)+' мм, ΔY '+q.deltaYmm.toFixed(1)+' мм, отклонение от центра '+q.radialMm.toFixed(1)+' мм; верх '+q.H.toFixed(3)+' м, от проекта '+q.deltaHmm.toFixed(1)+' мм. P02: в плане '+q.p02PlanMm.toFixed(1)+' мм, по высоте '+q.p02HeightMm.toFixed(1)+' мм.';details.append(p);header.append(details);
   const form=document.createElement('form');header.append(form);const choices={};
   for(const [key,label,values] of [['plan','P01 в плане',[['ACCEPT','Принять'],['HOLD','Остановить работы']]],['height','P01 по высоте',[['IN','В допуске'],['OUT','Вне допуска']]],['p02','P02 в целом',[['HOLD','Остановить работы'],['ACCEPT','Принять']]]]){
    const l=document.createElement('label'),select=document.createElement('select');select.name=key;l.textContent=label;select.add(new Option('Выбери решение',''));for(const [v,t] of values)select.add(new Option(t,v));
    select.value=previousEntry(s,key);
    l.append(select);form.append(l);choices[key]=select;
   }
   control('Передать прорабу',()=>{if(Object.values(choices).some(x=>!x.value))return text('Выберите все три решения.');
    action({type:'grade',submission:{deltaXmm:q.deltaXmm,deltaYmm:q.deltaYmm,radialMm:q.radialMm,H:q.H,deltaHmm:q.deltaHmm,plan:choices.plan.value,height:choices.height.value,p02:choices.p02.value,action:'report-not-move-pile'}})});
   if(s.grade&&!s.grade.passed)text(s.grade.errors.join(' '));return;
  }
  title.textContent=(job.tool==='south'?'Нивелир ':'Тахеометр ')+job.station+' · '+names[job.target];
  const concreteAim=f11ConcreteAim({missionId:'F11',stationId:job.station,target:job.target});
  const aim=job.tool==='south'?'Совмести нить со штрихкодом, настрой фокус и нажми POW/MEAS.':
   job.role==='PR'?'Наведи на центр стекла опорной призмы и нажми MSR1.':concreteAim??'Наведи точно на кромку или знак на бетоне. Для измерения без отражателя нажми MSR2.';
  const group=job.tool==='south'?(job.role==='CLOSE'?'Повтори отсчёт по высотной марке: проверяем, не сбилась ли установка.':job.role==='BS'?'Начни от известной высоты марки.':'Поставь рейку вертикально на верх сваи.'):(job.role==='PR'?'Задай прибору известное направление.':'Измерь сам бетон, не отражатель.');
  function launch(){
   frame.inert=false;b.disabled=true;
   const args={field,frame,signal:active.signal,complete:draw,status:t=>text(t==='Прибор готов'?(mode==='training'?aim:'Прибор готов'):
     concreteAim&&guidedF11(mode)&&t==='Проверьте цель и режим измерения'?t+'. '+concreteAim:t)};
   const run=job.tool==='south'?connectSouth11({...args,step:job,mode}):connectTS({...args,stationId:job.station,target:job.target,guideMode:mode});
   run.catch(e=>{text(e.message);b.disabled=false});
  }
  text(group);const b=control(job.tool==='south'?'Установить рейку и открыть нивелир':'Подойти к тахеометру',launch);
  if(mode==='practice')control('Подсказка',()=>text(aim));
 }
 draw();return {getReceipt:()=>receipt,dispose:()=>active?.abort()};
}
