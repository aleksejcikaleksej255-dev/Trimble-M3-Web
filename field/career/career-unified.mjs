import {createIntroAudio} from '/Trimble-M3-Web/field/media/intro-audio.mjs';
const introAudio=createIntroAudio();
window.addEventListener('pagehide',()=>introAudio.stop());
import {markers} from '/Trimble-M3-Web/field/world/modules/targets.mjs';
import {lines,jobs} from '/Trimble-M3-Web/field/world/modules/cinema.mjs';
/* Unified GeoLab Career 1–20 host controller.
 *
 * Single origin, ONE persistent continuous-world-v2 3D scene (`worldFrame`),
 * ONE mission/instrument viewport (`missionFrame`), ONE GeoCareer core.
 * Strictly communicates via ASTRA-CONTRACT v2.0 on a single origin (no dev proxy ports).
 */
import { VARIANT_B_ORDER as ORDER, getMissionBrief, getE06AcceptedNote } from './mission-briefs-17.mjs';
import { lateNativePanelReady } from './late-panel-ready.mjs';
import { u02PanelReady } from './u02-panel-ready.mjs';

const VARIANT_B_ORDER=ORDER;
const MODE_LABELS = Object.freeze({
  training: 'Лёгкий',
  practice: 'Средний',
  pro: 'Сложный',
});

const $ = (id) => document.getElementById(id);
const worldFrame = $('cuWorldFrame');
const missionFrame=$('cuMissionFrame');
const worldLayer = $('cuWorldLayer');
const missionLayer = $('cuMissionLayer');
const loader = $('cuLoader');
const loaderText = $('cuLoaderText');
const flyHud = $('cuFlyHud');
const dispatchCard = $('cuDispatchCard');
const startDlg = $('cuStartDlg');
const briefDlg = $('cuBriefDlg');
const doneDlg = $('cuDoneDlg');

const params = new URLSearchParams(location.search);
let awaiting=null, noticeTimer, pendingKey='', generation=0;
let projectId = params.get('careerProject') || null;
let mode = params.get('level') || sessionStorage.getItem('guideMode') || 'training';
if (!['training', 'practice', 'pro'].includes(mode)) mode = 'training';

let curOrdinal = 1;
let curMissionId = 'F01';
let worldReady = false;
let worldQueue = [];
let pendingDispatch = null;
let expectedDispatch = null; // { missionId, stationId, requestId }
const dispatchedRequestIds = new Set();
let arrivedAt = null;
let dispatchShownAt = null;
let dispatchCount = 0;
let reqCounter = 0;
const readyWaiters = new Map(); // requestId -> resolve()
let activeInstrumentView = false;
let advancing = false;

function markRequestDispatched(requestId) {
  if (!requestId) return true;
  if (dispatchedRequestIds.has(requestId)) return false;
  dispatchedRequestIds.add(requestId);
  if (dispatchedRequestIds.size > 64) {
    const oldest = dispatchedRequestIds.values().next().value;
    dispatchedRequestIds.delete(oldest);
  }
  return true;
}

const afterBanner = $('cuAfterBanner');
const EXPECTED_WORLD_ID = 'geolab-main-site-v1';
const EXPECTED_CONTRACT = '2.0';

function nextRequestId(tag) {
  reqCounter += 1;
  return `${tag}-${reqCounter}-${Date.now()}`;
}

function waitForWorldReady(requestId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      readyWaiters.delete(requestId);
      resolve(false);
    }, timeoutMs);
    readyWaiters.set(requestId, (payload) => {
      clearTimeout(timer);
      readyWaiters.delete(requestId);
      resolve(Boolean(payload));
    });
  });
}

function showAfterFeedback(text, ms = 1500) {
  if (!afterBanner || !text) return Promise.resolve();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  afterBanner.textContent = text;
  afterBanner.hidden = false;
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      afterBanner.hidden = true;
      afterBanner.onclick = null;
      resolve();
    };
    afterBanner.onclick = finish;
    setTimeout(finish, ms);
  });
}

function missionUrl(mid, pid, lvl) {
  const q = `careerProject=${encodeURIComponent(pid)}&level=${encodeURIComponent(lvl)}`;
  if (mid === 'F01') return `../play.html?rev=station3&mission=F01&project=${encodeURIComponent(pid)}&${q}`;
  if (mid === 'F02') return `../play.html?rev=station3&mission=F02&project=${encodeURIComponent(pid)}&${q}`;
  if (['E01', 'E02', 'E03'].includes(mid)) return `../early-career/preview/${mid.toLowerCase()}.html?${q}`;
  if (['F09','F10','F11'].includes(mid)) return `../native1821/${mid.toLowerCase()}.html?${q}`;
  return `../later-career/production/${mid.toLowerCase()}.html?${q}`;
}

function sendWorld(msg) {
  if (!worldReady) {
    worldQueue.push(msg);
    return;
  }
  worldFrame.contentWindow?.postMessage(msg, location.origin);
}

function flushWorldQueue() {
  worldReady = true;
  while (worldQueue.length) {
    const m = worldQueue.shift();
    worldFrame.contentWindow?.postMessage(m, location.origin);
  }
}

let skippedId=null;
let bootLabel='Подготовка площадки…',bootFailure=false;
let bootTimeout;
const bootRetry=document.createElement('button');
bootRetry.type='button';
bootRetry.id='retryScene';
bootRetry.textContent='Повторить загрузку';bootRetry.hidden=true;
bootRetry.onclick=()=>{
 if(skippedId&&expectedDispatch?.requestId===skippedId){bootRetry.hidden=true;flyTo(curMissionId,false);return}
 const u=new URL(location.href);if(projectId){u.searchParams.set('careerProject',projectId);u.searchParams.set('autostart','1');if(curOrdinal===1)u.searchParams.set('intro','1')}location.replace(u.href)};
loader.append(bootRetry);
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==worldFrame.contentWindow)return;
 const d=e.data;
 if(d?.type==='field:ready'&&expectedDispatch?.requestId?.startsWith('intro-')){worldFrame.contentWindow.postMessage({type:'field:prime'},location.origin);return}
 if(d?.type==='field:failure'){
  console.error('World loading',d.message);
  bootFailure=true;
  bootLabel=/WebGL2/i.test(String(d.message))?'Не удалось запустить 3D: требуется WebGL 2 и аппаратное ускорение.':'Не удалось загрузить площадку';
 }else if(d?.type==='field:progress'){
  // Assets may still finish after a terminal renderer failure. Keep the error and retry visible.
  if(bootFailure)return;
  bootLabel=d.completed<d.total?'Загрузка площадки · '+d.completed+' из '+d.total:'Подготовка первого кадра…';
 }else return;
 if(document.body.classList.contains('waiting-flight')||!loader.hidden){
  if(expectedDispatch?.requestId?.startsWith('intro-')||bootFailure){setLoader(true,bootLabel);bootRetry.hidden=!bootFailure;}
 }
});
function setLoader(visible, text = '') {
  clearTimeout(bootTimeout);
  bootRetry.hidden = !visible || !bootFailure;
  if (visible && !bootFailure) {
    bootTimeout = setTimeout(() => {
      loaderText.textContent = 'Подготовка занимает больше времени, чем обычно. Можно подождать или повторить загрузку.';
      bootRetry.hidden = false;
    }, 60000);
  }
  loader.hidden = !visible;
  if (visible && bootFailure) loaderText.textContent = bootLabel;
  else if (text) loaderText.textContent = text;
}

function updateTopbar() {
  const brief = getMissionBrief(curOrdinal);
  $('cuMissionBadge').textContent = `№ ${brief.ordinal} · ${brief.id}`;
  $('cuModeBadge').textContent = MODE_LABELS[mode] || mode;
  $('cuBtnWorld').hidden = !activeInstrumentView;
  $('messages').hidden = !projectId;
  $('cuBtnEnterInstrument').hidden=activeInstrumentView||!!awaiting||!projectId||!pendingDispatch;
  $('cuMissionBadge').textContent=curOrdinal+' / 20';
  $('cuModeBadge').textContent=MODE_LABELS[mode];
  $('cuBtnReset').hidden = !projectId;
}

const text=[
 'До разбивки проверьте опорные знаки. Сначала работайте с K1, затем повторите контроль с K4.',
 'Нужна высота второго репера. Передайте её с Rp-А через связующую точку и проверьте невязку.',
 'Перед въездом машин проверьте ширину ворот в свету.',
 'Проверьте, достаточно ли места под перекрытием для пешеходов.',
 'При переносе забора нельзя сузить проход. Проверьте проектное положение ограждения.',
 'Зафиксируйте рельеф, пока ковш не снял первый слой грунта.',
 'Закрепите оси за пределами котлована. Они понадобятся после выемки.',
 'Вынесите линию ограждения с отступом от осей.',
 'Проверьте границы и полезную площадь склада перед завозом материалов.',
 'Проверьте уклон каждого участка пандуса. Одного среднего значения недостаточно.'
];
for(const mid of ORDER.slice(10))text.push(getMissionBrief(mid).task);
const nextBtn=$('startNext'),film=$('filmText');
function hideFilm(){introAudio.stop();markers(null);$("panelWait").hidden=true;film.hidden=true;document.body.classList.remove('flying');flyHud.hidden=true}
function message(title,body,detail=''){
 $('cuDispatchEyebrow').textContent='Сообщения · '+new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
 $('cuDispatchTitle').textContent=title;
 $('cuDispatchTask').textContent=body;
 $('cuDispatchMeta').textContent=detail;
 $('incoming').hidden=true;nextBtn.hidden=true;
 $('cuBtnOpenBrief').hidden=!!awaiting;
 dispatchCard.hidden=false;
}
async function showDispatchFor(mid,stationId,settledHoldMs=0){
 // The intro director may already have held the real arrival for a second.
 const remainingHoldMs=1000-(Number.isFinite(settledHoldMs)?Math.max(0,Math.min(1000,settledHoldMs)):0);
 const b=getMissionBrief(mid);
 hideFilm();setLoader(false);curOrdinal=b.ordinal;curMissionId=mid;
 pendingDispatch=null;
 activeInstrumentView=false;
 dispatchCard.hidden=true;
 if(arrivedAt===null)arrivedAt=performance.now();
 const id=++generation;
 document.body.classList.remove('waiting-flight');
 missionLayer.hidden=true;worldLayer.hidden=false;
 updateTopbar();
 clearTimeout(noticeTimer);
 noticeTimer=setTimeout(()=>{
   if(id!==generation||awaiting||advancing)return;
   pendingDispatch={missionId:mid,stationId:stationId||b.stationId};
   dispatchShownAt=performance.now();
   dispatchCount+=1;
   updateTopbar();
   message('№'+curOrdinal+' · '+b.title,text[curOrdinal-1],b.instrument+' · '+(stationId||b.stationId));
   window.dispatchEvent(new CustomEvent('career:unified:dispatch',{detail:{...pendingDispatch,ordinal:b.ordinal,mode,preview:false}}));
 },remainingHoldMs);
}
function flyTo(mid,fly=true){
 introAudio.stop();
 if(!VARIANT_B_ORDER.includes(mid))return;
 if(fly)document.body.classList.add('waiting-flight');
 generation++;clearTimeout(noticeTimer);
 arrivedAt=null;dispatchShownAt=null;
 const b=getMissionBrief(mid);
 curOrdinal=b.ordinal;curMissionId=mid;pendingDispatch=null;activeInstrumentView=false;
 dispatchCard.hidden=true;missionLayer.hidden=true;worldLayer.hidden=false;
 updateTopbar();$('cuBtnEnterInstrument').hidden=true;
 const requestId=nextRequestId('arrival-'+mid);
 expectedDispatch={missionId:mid,stationId:b.stationId,requestId,fly};
 setLoader(true,'Подготовка площадки…');
 sendWorld({type:'geolab:scene:load-mission',missionId:mid,phase:'before',playFlyover:fly,requestId});
}
async function verifiedEnd(pid){
 const p=window.GeoCareer.snapshot(pid),receipt=p.lateReceipts?.F11;
 if(!receipt||receipt.projectId!==pid||!await window.GeoCareer.canEnterLate(pid,'F11'))return false;
 const {verifiedPileChain}=await import('/Trimble-M3-Web/field/later-career/u03/registry.mjs');
 return verifiedPileChain(p,receipt)===true;
}
async function offer(mid,next,restore=false){
 const id=++generation;
 clearTimeout(noticeTimer);awaiting=next;expectedDispatch=null;pendingDispatch=null;
 const b=getMissionBrief(mid);
 curOrdinal=b.ordinal;curMissionId=b.id;activeInstrumentView=false;
 missionLayer.hidden=true;worldLayer.hidden=false;dispatchCard.hidden=true;
 hideFilm();updateTopbar();setLoader(false);
 const requestId=nextRequestId('accepted-'+mid);
 const ready=waitForWorldReady(requestId);
 sendWorld({type:'geolab:scene:load-mission',missionId:mid,phase:'after',playFlyover:false,requestId});
 await ready;
 if(id!==generation)return;
 const note = mid === 'E06' ? getE06AcceptedNote(window.GeoCareer.snapshot(projectId)) : b.acceptedNote;
 message('№'+b.ordinal+' принято','Спасибо, данные получил. '+note,'Записано в проект');
 noticeTimer=setTimeout(()=>{
   if(id!==generation)return;
   const done=next==='DONE';
   $('incoming').textContent=done?'Все двадцать заданий приняты. Работа на этом участке завершена.':'Новое задание №'+(b.ordinal+1)+' · '+text[b.ordinal];
   $('incoming').hidden=false;
   nextBtn.textContent=done?'Завершить смену':'Перейти к заданию →';
   nextBtn.hidden=false;dispatchCard.hidden=false;
 },restore?0:2800);
}
nextBtn.onclick=async()=>{
 const next=awaiting;if(!next||advancing||nextBtn.disabled)return;
 nextBtn.disabled=true;
 try{
  if(await resolveNextUnaccepted(projectId)!==next)return;
  localStorage.removeItem(pendingKey);dispatchCard.hidden=true;
  if(next==='DONE'){doneDlg.showModal();return}
  awaiting=null;flyTo(next);
 }finally{nextBtn.disabled=false}
};
$('dismiss').onclick=()=>dispatchCard.hidden=true;
$('messages').onclick=()=>{if(!expectedDispatch&&(pendingDispatch||awaiting))dispatchCard.hidden=!dispatchCard.hidden};
window.addEventListener('message',e=>{
 const d=e.data;
 if(e.origin!==location.origin||e.source!==worldFrame.contentWindow||!expectedDispatch||expectedDispatch.requestId!==d?.requestId)return;
 if(d.type==='geolab:scene:ready' && !flyHud.hidden && !expectedDispatch?.fly && !expectedDispatch?.requestId?.startsWith('intro-'))setLoader(false);
 if(d.type!=='cinema-frame'||skippedId===d.requestId)return;
 bootFailure=false;
 introAudio.frame(d);
 document.body.classList.remove('waiting-flight');setLoader(false);document.body.classList.add('flying');
 dispatchCard.hidden=true;pendingDispatch=null;$('cuBtnEnterInstrument').hidden=true;
 const intro=d.kind==='intro',k=d.k;
 if(!intro)markers(d.vp,curOrdinal,k);else if(k>.87)markers(d.vp,1,(k-.87)/.13);
 if(k>0)warmPanel(getMissionBrief(curMissionId));
 const brief=getMissionBrief(curOrdinal);
 const line=intro?lines.findLast(x=>x[0]<=k).slice(1):jobs[curOrdinal-1]||[brief.title,brief.task];
 if(film.children[1].textContent!==line[0]){
  film.children[0].textContent=intro?'Карьера геодезиста':'Задание '+curOrdinal+' из 20';
  film.children[1].textContent=line[0];film.children[2].textContent=line[1];
  film.hidden=false;film.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:420});
 }
 film.hidden=k>.978;
});

function openBriefModal() {
  const brief = getMissionBrief(curOrdinal);
  $('cuBriefTitle').textContent = `№${brief.ordinal} ${brief.id} · ${brief.title}`;
  $('cuBriefDiagram').innerHTML = brief.diagram;
  $('cuBriefTask').textContent = brief.landmark ? `${brief.task}\n\nГде цель: ${brief.landmark}` : brief.task;
  $('cuBriefDims').textContent = `${brief.instrument} · ${brief.dimensions}`;
  const hintEl = $('cuBriefHint');
  if (mode === 'pro') {
    hintEl.textContent = '';
    hintEl.hidden = true;
  } else {
    hintEl.hidden = false;
    hintEl.textContent = mode === 'training' ? `${brief.practiceHint} ${brief.jobHint}` : brief.practiceHint;
  }
  if (!briefDlg.open) briefDlg.showModal();
}

// Fetch documents without starting another WebGL context behind the flight.
const warmed=new Set();
function warmPanel(b){
 const url=missionUrl(b.id,projectId,mode);
 if(warmed.has(url))return;
 warmed.add(url);
 const nativePage={F01:'trimble-m3-shared-review.html?career=F01&sharedOptics=1',F02:'south-dl-202.html?career=F02'}[b.id];
 if(nativePage){
   const hint=document.createElement('link');
   hint.rel='prefetch';hint.as='document';hint.href='../'+nativePage;document.head.append(hint);
 }
 const link=document.createElement('link');
 link.rel='prefetch';link.as='document';link.href=url;
 link.onerror=()=>warmed.delete(url);document.head.append(link);
}
function loadPanel(b){
  const next=missionUrl(b.id,projectId,mode);
  if(missionFrame.getAttribute('data-src')===next)return;
  missionFrame.setAttribute('data-src',next);
  missionFrame.src=next;
}
function readyPanel(b){
  try{
    const child=missionFrame.contentWindow,doc=child.document;
    if(child.location.href!==new URL(missionFrame.getAttribute('data-src'),location.href).href && b.ordinal<9)return false;
    if(b.ordinal>10){
      if(child.location.href==='about:blank'||doc.readyState!=='complete')return false;
      const path=child.location.pathname.toLowerCase();
      if(!(path.includes('/'+b.id.toLowerCase()+'/')||path.endsWith('/'+b.id.toLowerCase()+'.html')))return false;
      // A loaded route can contain only a prerequisite error or an empty instrument frame.
      // F09/F10/F11 intentionally open with an actionable station/catalogue step, not an already loaded instrument.
      if(b.id==='F09'||b.id==='F10')return lateNativePanelReady(doc,b.id);
      if(b.id==='F11')return !!doc.querySelector('header button,header form');
      if(b.id==='U02')return u02PanelReady(doc,child.__mission);
      if(b.id==='U01'){
        if(!child.__mission?.setMode)return false;
        if(!doc.getElementById('ecmBtnInst')?.classList.contains('active'))child.__mission.setMode('instrument');
        const f=doc.querySelector('#ecmInstFrame');
        return !!child.__mission.isIframeReady?.() && !!f?.clientWidth && !!f.contentDocument?.body && f.contentDocument.readyState==='complete' && f.contentWindow.location.href!=='about:blank';
      }
      if(doc.querySelector('#work')?.childElementCount)return true;
      const f=doc.querySelector('iframe[src]');
      return !!f?.clientWidth && !!f.contentDocument?.body && f.contentDocument.readyState==='complete' && f.contentWindow.location.href!=='about:blank';
    }
    if(b.ordinal>=3&&b.ordinal<=8){
      if(!child.__mission?.setMode)return false;
      const button=doc.getElementById('ecmBtnInst');
      if(!button?.classList.contains('active'))child.__mission.setMode('instrument');
      if(!doc.querySelector('#ecmInstFrame')?.clientWidth)return false;
    }
    for(const f of doc.querySelectorAll('iframe[src]')){
      if(f.clientWidth<50||!f.contentDocument?.body||f.contentDocument.readyState!=='complete'||f.contentWindow.location.href==='about:blank')continue;
      if(b.id==='E06')return !!f.contentDocument.querySelector('#dlPanel[open]');
      if(b.id==='F01')return !!f.contentDocument.querySelector('#copy24')?.clientWidth && !doc.querySelector('.cs-field-booting');
      if(b.id==='F02')return !!f.contentDocument.querySelector('#dlPanel.career-dl[open] #careerSouthAim, #careerSouthAim')&&!!f.contentDocument.querySelector('#dlPanel.career-dl[open]');
      if(['F03','F04','F05'].includes(b.id))return !!child.__mission?.isIframeReady?.() && !!f.contentDocument.querySelector('#nf[open]');
      return true;
    }
  }catch{}
  return false;
}
async function enterInstrument(){
 if(!projectId||!pendingDispatch||awaiting||advancing||activeInstrumentView)return;
 const b=getMissionBrief(curOrdinal),id=generation;
 dispatchCard.hidden=true;flyHud.hidden=true;
 worldLayer.hidden=true;
 missionLayer.classList.add('starting');missionLayer.hidden=false;
 $('cuBtnEnterInstrument').hidden=true;
 $('cuBtnWorld').hidden=true;
 loadPanel(b);
 const start=performance.now();
 const wait=$('panelWait');
 const label=document.createElement('span'),cancel=document.createElement('button');
 label.textContent='Подготовка прибора…';cancel.textContent='К площадке';cancel.type='button';
 wait.replaceChildren(label,cancel);
 let cancelled=false,retrying=false;
 cancel.onclick=()=>{cancelled=true};
 while(!cancelled&&!readyPanel(b)){
   if(id!==generation||awaiting)return;
   if(performance.now()-start>700){
    wait.hidden=false;
    const secs=Math.floor((performance.now()-start)/1000);
    const win=missionFrame.contentWindow, p=win?.fieldModelProgress;
    label.textContent=p&&p.done<p.total?'Загрузка площадки прибора · '+p.done+' из '+p.total:'Подготовка прибора · '+secs+' с';
    if(win?.fieldModelFailed||secs>=35){
      if(win?.fieldModelFailed)label.textContent='Не удалось загрузить сцену прибора';
      if(!wait.querySelector('[data-retry]')){
        const retry=document.createElement('button');
        retry.type='button';retry.dataset.retry='1';retry.textContent='Повторить';
        retry.onclick=()=>{if(generation!==id)return;cancelled=true;missionFrame.removeAttribute('data-src');retry.disabled=true;retrying=true};
        wait.append(retry);
      }
    }
   }
   await new Promise(resolve=>setTimeout(resolve,130));
 }
 if(id!==generation||awaiting)return;
 $('panelWait').hidden=true;
 if(cancelled||!readyPanel(b)){
   missionLayer.classList.remove('starting');missionLayer.hidden=true;worldLayer.hidden=false;
   missionFrame.removeAttribute('data-src');missionFrame.src='about:blank';
   updateTopbar();if(retrying)void enterInstrument();return;
 }
 activeInstrumentView=true;worldLayer.hidden=true;
 missionLayer.classList.remove('starting');updateTopbar();
 await handleMissionAccepted(b.id);
}

function showWorldOverview() {
  activeInstrumentView = false;
  missionLayer.hidden = true;
  worldLayer.hidden = false;
  updateTopbar();
  sendWorld({ type: 'geolab:scene:set-camera-mode', mode: 'station' });
  if (pendingDispatch) dispatchCard.hidden = false;
}

async function resolveNextUnaccepted(pid) {
  const api = window.GeoCareer;
  if (!await verifyAcceptedOnCore(pid,'F01')) return 'F01';
  if (!api.canEnterE01(pid)) return 'F02';
  if (!(await api.canEnterE02(pid))) return 'E01';
  if (!(await api.canEnterE03(pid))) return 'E02';
  if (!(await api.canEnterLate(pid, 'F03'))) return 'E03';
  const lateNext = await api.lateEntry(pid);
  if (!lateNext) return 'F03';

  if(lateNext==='F11' && await verifiedEnd(pid))return 'DONE';
  return lateNext;
}

async function verifyAcceptedOnCore(pid, mid) {
  const api = window.GeoCareer;
  const p = api.snapshot(pid);
  if (mid === 'F01') return Boolean(p?.attempt?.accepted && p.checkCompleted && !window.CareerF01.evaluate(p.attempt,p.attempt.decision));
  if (mid === 'F02') return api.canEnterE01(pid);
  if (mid === 'E01') return await api.canEnterE02(pid);
  if (mid === 'E02') return await api.canEnterE03(pid);
  if (mid === 'E03') return await api.canEnterLate(pid, 'F03');
  const idx=VARIANT_B_ORDER.indexOf(mid);
  if(idx<5)return false;
  return mid==='F11'?await verifiedEnd(pid):await api.canEnterLate(pid,VARIANT_B_ORDER[idx+1]);
}

async function handleMissionAccepted(mid) {
  if (awaiting || !activeInstrumentView || advancing || !projectId || mid !== curMissionId) return;
  advancing = true;
  try {
    const ok = await verifyAcceptedOnCore(projectId, mid);
    if (!ok) return;
    const next=await resolveNextUnaccepted(projectId);
    if(next!==(VARIANT_B_ORDER[curOrdinal]||'DONE'))return;
    localStorage.setItem(pendingKey,JSON.stringify({mid,next}));
    await offer(mid,next);
  } finally {
    advancing = false;
  }
}

function startWithProject(pid, chosenMode, { freshIntro = false, audioGesture = false } = {}) {
  if (!worldFrame.getAttribute('src')) worldFrame.src = worldUrl;
  introAudio.stop();
  generation++;clearTimeout(noticeTimer);awaiting=null;
  pendingKey='ten.pending.'+pid;
  if(freshIntro)localStorage.removeItem(pendingKey);
  projectId = pid;
  mode = chosenMode;
  sessionStorage.setItem('guideMode', mode);
  sessionStorage.setItem('geolab.activeProjectId', pid);
  const url = new URL(location.href);
  url.searchParams.set('careerProject', pid);
  url.searchParams.set('level', mode);
  history.replaceState(null, '', url.href);
  updateTopbar();

  if (freshIntro) {
    arrivedAt=null;dispatchShownAt=null;
    pendingDispatch=null;activeInstrumentView=false;missionLayer.hidden=true;worldLayer.hidden=false;updateTopbar();
    curOrdinal = 1;
    curMissionId = 'F01';
    document.body.classList.add('waiting-flight');
    const introReqId = nextRequestId('intro-F01');
    introAudio.arm(introReqId,audioGesture);
    expectedDispatch = { missionId: 'F01', stationId: 'K1', requestId: introReqId };
    flyHud.hidden = false;
    dispatchCard.hidden = true;
    worldFrame.contentWindow?.postMessage({type:'field:prime'},location.origin);
    setLoader(true,bootLabel);bootRetry.hidden=!bootFailure;
    sendWorld({ type: 'geolab:scene:play-intro', instant: false, requestId: introReqId });
  } else {
    resolveNextUnaccepted(pid).then(next=>{
      let saved;
      try{saved=JSON.parse(localStorage.getItem(pendingKey))}catch{}
      const idx=next==='DONE'?ORDER.length:VARIANT_B_ORDER.indexOf(next);
      if(idx>0 && saved?.next===next && saved.mid===VARIANT_B_ORDER[idx-1])return offer(saved.mid,next,true);
      if(next==='DONE')return offer('F11',next,true);
      flyTo(next);
    });
  }
}

// Listen strictly on same origin; validate source iframe, contractVersion, worldId & expectedDispatch!
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || typeof e.data?.type!=='string') return;
  const d = e.data;
  if (d.type.startsWith('geolab:scene:')) {
    if (e.source !== worldFrame.contentWindow) return;
    if (d.contractVersion !== EXPECTED_CONTRACT || d.worldId !== EXPECTED_WORLD_ID) return;
  }
  if (d.type === 'geolab:scene:ready') {
    bootFailure=false;
    flushWorldQueue();
    if(expectedDispatch && expectedDispatch.fly===false && d.requestId===expectedDispatch.requestId && d.missionId===expectedDispatch.missionId && d.stationId===expectedDispatch.stationId){
      if(!markRequestDispatched(d.requestId))return;
      if(arrivedAt===null)arrivedAt=performance.now();
      expectedDispatch=null;showDispatchFor(d.missionId,d.stationId);
    }
    if(!document.body.classList.contains('waiting-flight'))setLoader(false);
    if (d.requestId && readyWaiters.has(d.requestId)) {
      readyWaiters.get(d.requestId)(d);
    }
    return;
  }
  if (d.type === 'geolab:scene:flyover-started') {
    if(!expectedDispatch||expectedDispatch.requestId===skippedId)return;
    if (expectedDispatch?.requestId && d.requestId && d.requestId !== expectedDispatch.requestId) return;
    pendingDispatch = null;
    flyHud.hidden = false;
    dispatchCard.hidden = true;
    $('cuBtnEnterInstrument').hidden = true;
    return;
  }
  if (d.type === 'geolab:scene:station-arrived') {
    if (!expectedDispatch) return;
    if (d.missionId !== expectedDispatch.missionId || d.stationId !== expectedDispatch.stationId) return;
    if (d.requestId !== expectedDispatch.requestId) return;
    hideFilm();
    setLoader(false);
    document.body.classList.remove('waiting-flight');
    if (arrivedAt === null) arrivedAt = performance.now();
    pendingDispatch = null;
    dispatchCard.hidden = true;
    updateTopbar();
    return;
  }
  if (d.type === 'geolab:scene:ready-for-dispatch') {
    if (!expectedDispatch) return;
    if (d.missionId !== expectedDispatch.missionId || d.stationId !== expectedDispatch.stationId) return;
    if (d.requestId !== expectedDispatch.requestId) return;
    if (!markRequestDispatched(d.requestId)) return;
    const held = d.fromIntro===true && expectedDispatch.fly===undefined ? d.settledHoldMs : 0;
    expectedDispatch=null; showDispatchFor(d.missionId, d.stationId, held);
    return;
  }
  if (d.type === 'geolab:mission:accepted') {
    if (e.source !== missionFrame.contentWindow || (d.projectId && d.projectId!==projectId)) return;
    handleMissionAccepted(d.missionId);
    return;
  }
});

// Also watch local GeoCareer changes (handles F01 & F02 saved directly by /play.html)
window.addEventListener('storage', (e) => {
  if (!activeInstrumentView || !projectId || !e.key?.startsWith('geo.career.v1.project.')) return;
  const id = e.key.slice('geo.career.v1.project.'.length);
  if (id !== projectId) return;
  verifyAcceptedOnCore(projectId, curMissionId).then((ok) => {
    if (ok && activeInstrumentView) handleMissionAccepted(curMissionId);
  });
});

// Controls
const skipFlyover=()=>{
 const id=expectedDispatch?.requestId;
 if(!id||skippedId===id||flyHud.hidden)return;
 skippedId=id;
 warmPanel(getMissionBrief(curMissionId));
 hideFilm();
 bootRetry.hidden=true;
 setLoader(true,'Подготовка станции…');
 sendWorld({type:'geolab:scene:skip-flyover',requestId:id});
 const started=performance.now();
 const tick=setInterval(()=>{
   if(expectedDispatch?.requestId!==id||loader.hidden||bootFailure){clearInterval(tick);return}
   const sec=Math.floor((performance.now()-started)/1000);
   setLoader(true,'Подготовка станции · '+sec+' с');
   if(sec>=25)bootRetry.hidden=false;
 },1000);
};
$('cuBtnSkipFly').onclick = skipFlyover;
$('cuBtnEnterInstrument').onclick = () => enterInstrument();
$('cuBtnOpenBrief').onclick = () => openBriefModal();
$('cuBtnHelp').onclick = () => openBriefModal();
$('cuBtnWorld').onclick = () => showWorldOverview();
$('cuBtnCloseBrief').onclick = () => briefDlg.close();
$('cuBtnBriefBack').onclick = () => briefDlg.close();
$('cuBtnDoneClose').onclick = () => doneDlg.close();

$('cuBtnReset').onclick = () => {
  if (!projectId) return;
  if (advancing) return;
  if (!confirm('Сбросить прогресс текущего проекта? Все измерения этого проекта будут удалены.')) return;
  const exp = window.GeoCareer.exportProject(projectId);
  window.GeoCareer.resetProject(projectId, { expectedExport: exp });
  missionFrame.src = 'about:blank';
  missionFrame.removeAttribute('data-src');
  startWithProject(projectId, mode, { freshIntro: true, audioGesture: true });
};

// Wait for a project before starting WebGL so the mode dialog stays responsive.
const isLite = matchMedia('(max-width: 620px)').matches || params.get('lite') === '1';
const wantStandby = !(projectId && params.get('autostart') === '1' && params.get('intro') !== '1');
const lookdev = `&lookdev=warm&cityArt=latest${wantStandby ? '&standby=1' : ''}`;
const worldUrl = `../world/preview/index.html?sequential=3&stage=1&embed=1${isLite ? '&lite=1' : ''}${lookdev}`;

// Check existing projects for Resume vs New Project
const existingProjects = window.GeoCareer?.list?.() || [];
const savedPid = projectId || sessionStorage.getItem('geolab.activeProjectId');
const resumeProj = existingProjects.find((p) => p.projectId === savedPid) || existingProjects[0] || null;
if (resumeProj && params.get('fresh') !== '1') {
  $('cuResumeBox').hidden = false;
  $('cuResumeText').textContent = `Найден проект «${resumeProj.name}» (${MODE_LABELS[resumeProj.mode] || resumeProj.mode}).`;
  $('cuBtnResume').onclick = () => {
    startDlg.close();
    startWithProject(resumeProj.projectId, resumeProj.mode, { freshIntro: false });
  };
}

startDlg.oncancel = (e) => e.preventDefault();
for (const btn of startDlg.querySelectorAll('[data-mode]')) {
  btn.onclick = () => {
    const chosen = btn.getAttribute('data-mode');
    const created = window.GeoCareer.create({ name: `Стройка (${MODE_LABELS[chosen]})`, mode: chosen });
    startDlg.close();
    startWithProject(created.projectId, chosen, { freshIntro: true, audioGesture: true });
  };
}

// Auto-launch if explicitly specified via URL
if (projectId && params.get('autostart') === '1') {
  try {
    const p = window.GeoCareer.snapshot(projectId);
    startWithProject(p.projectId, p.mode, { freshIntro: params.get('intro') === '1' });
  } catch {
    startDlg.showModal();
  }
} else {
  startDlg.showModal();
}

window.__GeoLabUnified = {
  getState: () => ({ projectId, mode, curOrdinal, curMissionId, worldReady, activeInstrumentView, pendingDispatch, arrivedAt, dispatchShownAt, dispatchCount }),
  openBriefModal,
  enterInstrument,
  showWorldOverview,
  skipFlyover,
  variantBOrder: VARIANT_B_ORDER,
};

