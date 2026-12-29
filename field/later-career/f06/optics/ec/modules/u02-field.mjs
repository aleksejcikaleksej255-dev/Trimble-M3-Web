import {POINTS,SETUPS,sight} from './u02-layout.mjs';
import {ensureU02,nextU02,eventU02,deriveU02,journalTsv} from './u02-state.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const c=(v,n=3)=>v==null?'—':Number(v).toFixed(n).replace('.',',');
export const U02_ASSETS=[{id:'u02-survey-stair',file:'kits/u02-survey-stair.glb',positionENU:[0,0,0],raycastable:true},{id:'u02-wall-marks',file:'kits/u02-wall-marks-scoped.glb',positionENU:[0,0,0],raycastable:true},
 {id:'u02-rodA',file:'kits/u02-rod.glb',positionENU:[0,0,0],visible:false,raycastable:false},{id:'u02-rodB',file:'kits/u02-rod.glb',positionENU:[0,0,0],visible:false,raycastable:false},{id:'u02-instrument',file:'kits/u02-south-dl202-native.glb',positionENU:[0,0,0],visible:false,raycastable:false},{id:'u02-moved-pad',file:'kits/u02-moved-pad.glb',positionENU:POINTS.TP4.enu,visible:false,raycastable:false}];
export function patchU02Spec(spec){
 // The approved #10 hero camera, 645 district nodes and 95 GLBs are deliberately untouched.
 spec.instrumentGlb='kits/u02-south-dl202-native.glb';spec.assets=U02_ASSETS;
 spec.sms.text='Нужно передать высоту на РП-6. Уличный ход рядом с подъёмником непригоден. Проведи независимые прямой и обратный ходы по безопасным лестничным площадкам, проверь невязку. Раздельно подпиши стеновой репер и горизонт Г06.';
 spec.brief.why='РП-Н: H = 120,250 м; проект Г06: H = 124,000 м. Прямой и обратный ходы по устойчивым точкам, равное число установок, допустимая невязка 4 мм. До проверки не усредняйте и не называйте стеновой репер проектной плоскостью.';
 spec.brief.steps=['Выберите безопасный маршрут и перенесите прибор на следующую физическую лестничную площадку.','С каждой установки сначала задняя рейка BS, затем передняя FS. В настоящем SOUTH DL-202 поверните прибор, вручную наведите перекрестие и настройте резкость. Нажмите MEAS и дождитесь фактического чтения.','Пройдите три установки прямого хода, затем три независимые установки обратного. При недопустимой невязке зафиксируйте отказ и повторите обратный ход; его прежний журнал сохраняется.','Запишите в двух ведомостях отсчёты и подписанные превышения, проверьте замыкание. Абрис показывает общий маршрут, но не отметки промежуточных точек.','Сдайте знаковую невязку, обоснование весов, отметку РП-6, проектную отметку Г06 и их знаковую разницу.'];
 spec.brief.rule='Приёмка: два подлинных независимых журнала с BS/FS и устойчивыми точками, |fₕ| ≤ 4 мм, корректный знак и раздельные подписи. Никакой обязательной подмены нивелирного ведомостью TSV.';
 spec.guidanceTargets=[];
 spec.stations=Object.fromEntries(Object.values(SETUPS).map(s=>[s.id,{id:s.id,label:s.id,enu:s.stationENU,hideNodes:[]}])) ;
 return spec;
}
export function currentTargetU02(state){
 const u=state.u02,n=nextU02(u);
 if(u?.phase!=='observe'||!n)return null;
 const s=sight(n.setupId,n.role);
 return {node:`ROD_${s.pointId}`,label:`${n.role} · ${s.pointName}`,enu:[s.footENU[0],s.footENU[1],s.footENU[2]+1.5],station:n.setupId,hint:'Физическая штрихкодовая рейка. В приборе поверните вручную, настройте фокус и MEAS.'};
}
export function showU02Visuals(state,viewer){
 const u=state.u02,n=nextU02(u),active=u?.phase==='observe'&&u.stationId&&n;
 for(const id of ['u02-rodA','u02-rodB','u02-instrument'])viewer.setVisible(id,!!active);
 viewer.setVisible('u02-moved-pad',!!active&&u.stationId==='TRAP-MOVED');
 if(!active)return;
 const s=SETUPS[u.stationId],a=sight(s.id,'BS'),b=sight(s.id,'FS');
 viewer.updateTransform('u02-instrument',{position:[s.stationENU[0],s.stationENU[1],s.axisZ-1.54]});
 viewer.updateTransform('u02-rodA',{position:a.footENU,rotation:[0,0,Math.atan2(s.axisENU[0]-a.footENU[0],s.axisENU[1]-a.footENU[1]) ]});
 viewer.updateTransform('u02-rodB',{position:b.footENU,rotation:[0,0,Math.atan2(s.axisENU[0]-b.footENU[0],s.axisENU[1]-b.footENU[1]) ]});
}
export function nativeU02Message(state){
 const u=state.u02,n=nextU02(u);
 return u?.phase==='observe'&&n?{type:'dl:set-setup',setupId:n.setupId,role:n.role,revision:u.revision,mode:state.mode}:{type:'dl:set-setup',setupId:null};
}
function abris(){
 const project=([e,n])=>[14+(e-46)*7.4,18+(38-n)*6.8];
 const route=ids=>ids.map(id=>project(POINTS[id].enu).join(',')).join(' ');
 return `<svg viewBox="0 0 280 185" role="img" aria-label="Абрис независимых лестничных маршрутов, без высот" style="width:100%;max-height:190px;background:#1a2934;border-radius:4px"><polyline points="${route(['RP-N','TP1','TP2','RP-6'])}" fill="none" stroke="#e7b74b" stroke-width="2.5"/><polyline points="${route(['RP-6','TP3','TP4','RP-N'])}" fill="none" stroke="#5bd0b6" stroke-width="2.5"/>${Object.entries(POINTS).filter(([id])=>id!=='TP_MOVED').map(([id,p])=>{const [x,y]=project(p.enu);return `<circle cx="${x}" cy="${y}" r="4" fill="#edf4f3"/><text x="${x+5}" y="${y+12}" font-size="10" fill="#edf4f3">${esc(p.label)}</text>`}).join('')}</svg><small style="color:#e7b74b">Прямой</small> · <small style="color:#5bd0b6">Обратный</small>`;
}
function observations(rows,title){return `<h4 style="margin:8px 0 5px">${esc(title)}</h4>${rows.length?rows.map(r=>`<div class="ecm-obs"><strong>${esc(r.id)} · ${esc(r.setupId)} · ${esc(r.role)} · ${esc(r.pointName)}</strong><small>Отсчёт ${c(r.rod,4)} м · D=${c(r.dist,2)} м</small></div>`).join(''):'<div class="ecm-empty">Нет отсчётов</div>'}`}
export function renderU02Field({host,state,commit,showInstrument,setOverview,send}){
 const u=ensureU02(state),n=nextU02(u),m=deriveU02(u),panel=host.querySelector('#u02SumsBox'),log=host.querySelector('#ecmLogList');
 if(!panel||!log)return;
 let content='';
 if(u.phase==='route')content=`<b>Выберите безопасный ход.</b><div style="font-size:11px;margin:6px 0">Для уличного визира мешает подъёмник; безопасный маршрут идёт по существующим площадкам лестниц.</div><button class="ecm-btn" data-u02="street" ${u.streetRejected?'disabled':''}>Проверить улицу</button> <button class="ecm-btn primary" data-u02="stairs">Лестницы</button>${u.streetRejected?'<p style="color:#e9a5a0">Улица исключена: нет безопасного прямого визира.</p>':''}`;
 else if(u.phase==='branch')content=`<b>Прямой ход завершён.</b><p>Обратный ход независимый. Напарник предлагает либо устойчивые TP3/TP4, либо проверить перенос промежуточной точки после смещения.</p><button class="ecm-btn primary" data-u02="clean">Устойчивые точки</button> <button class="ecm-btn" data-u02="suspect">Проверить спорную точку</button>`;
 else if(u.phase==='setup')content=`<b>Следующая установка: ${esc(n.setupId)}</b><p>Перенесите прибор на площадку ${esc(n.setupId)}. Проверьте опоры штатива, затем снимите BS и FS.</p><button class="ecm-btn primary" data-u02="setup">Перейти на установку</button>`;
 else if(u.phase==='observe'){const s=sight(n.setupId,n.role);content=`<b>${esc(n.setupId)} · ${esc(n.role)} · ${esc(s.pointName)}</b><p>${n.role==='BS'?'Задняя':'Передняя'} рейка. В SOUTH поверните корпус, наведите вертикальную нить на штрихкод, вручную настройте Focus, затем MEAS. Дождитесь записи.</p><button class="ecm-btn primary" data-u02="open">Открыть SOUTH DL-202</button> <button class="ecm-btn" data-u02="overview">На площадку</button>`;}
 else if(u.phase==='repeat')content=`<b style="color:#f5ae9f">Замыкание вне допуска: ${c(m.misclosureMm,2)} мм.</b><p>Подгонять или усреднять запрещено. Прежняя обратная ведомость будет сохранена как отказанная. Повторите обратный ход по устойчивым точкам.</p><button class="ecm-btn primary" data-u02="repeat">Отказ · повторить обратный ход</button>`;
 else if(u.phase==='report-ready')content='<b>Оба журнала готовы.</b><p>Проверьте знаковую невязку и веса; заполните сдачу. Не выдавайте репер за проектный горизонт.</p><button class="ecm-btn primary" data-u02="report">К отчёту</button>';
 else content='<b>Закрытая принятая серия.</b><p>Оба исходных журнала и абрис сохранены.</p>';
 const sums=`<div style="border-top:1px solid #52636f;margin-top:8px;padding-top:6px">Прямой: ${m.fwdComplete?`ΣBS=${c(m.sumBSFwd)} · ΣFS=${c(m.sumFSFwd)} · ΔH=${c(m.dhFwd)}`:'суммы после шести отсчётов'}<br>Обратный: ${m.bwdComplete?`ΣBS=${c(m.sumBSBwd)} · ΣFS=${c(m.sumFSBwd)} · ΔH=${c(m.dhBwd)}`:'суммы после шести отсчётов'}</div>`;
 panel.innerHTML=content+sums+abris();
 log.innerHTML=observations(u.rows.filter(r=>r.leg==='FWD'),'Ведомость 1 · прямой')+observations(u.rows.filter(r=>r.leg!=='FWD'),'Ведомость 2 · обратный')+u.archive.map((a,i)=>`<details><summary style="color:#f0a99b">Отказанная ветвь ${i+1} · ${c(a.misclosureMm,2)} мм</summary>${observations(a.rows,'Первичные отсчёты (архив)')}</details>`).join('');
 const btn=host.querySelector('#ecmBtnSubmit');if(btn)btn.disabled=!['report-ready','accepted'].includes(u.phase);
 const inst=host.querySelector('#ecmBtnInst');if(inst)inst.disabled=u.phase!=='observe';
 const sms=host.querySelector('#ecmSmsGoInst');if(sms)sms.disabled=u.phase!=='observe';
 panel.querySelectorAll('[data-u02]').forEach(b=>b.onclick=()=>{
  const a=b.dataset.u02;let e=null;if(a==='street'||a==='stairs')e={type:'route',route:a};if(a==='clean'||a==='suspect')e={type:'branch',branch:a};if(a==='setup')e={type:'setup',setupId:n.setupId,revision:u.revision+1};if(a==='repeat')e={type:'repeat',decision:'reject-and-repeat'};
  if(e){const result=eventU02(state,e);if(!result.ok)return;commit();if(a==='setup'){setOverview();}if(a==='street'){setOverview('street')}return}
  if(a==='open')showInstrument();if(a==='overview')setOverview();if(a==='report')host.querySelector('[data-tab="submit"]')?.click();
 });
 // Report is a journal export, explicitly not a fabricated transfer/import receipt.
 const out=host.querySelector('#exPayload'),ex=host.querySelector('#exStatus');if(ex)ex.textContent=`Исходных отсчётов: ${u.rows.length}; архив отказов: ${u.archive.length}. Сверка по двум ведомостям.`;
 const exportBtn=host.querySelector('#btnDoExport'),importBtn=host.querySelector('#btnDoImport');
 if(exportBtn){exportBtn.textContent='Сохранить две ведомости TSV';exportBtn.onclick=()=>{const t=journalTsv(state.u02);if(out)out.value=t;const url=URL.createObjectURL(new Blob([t],{type:'text/tab-separated-values;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='U02-G06-raw-journals.tsv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200)}}
 if(importBtn){importBtn.hidden=true;importBtn.disabled=true;importBtn.onclick=null}
}
