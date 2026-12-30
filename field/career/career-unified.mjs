import {markers} from '/Trimble-M3-Web/field/world/modules/targets.mjs';
import {jobs} from '/Trimble-M3-Web/field/world/modules/cinema.mjs';
/* Unified GeoLab Career 1–20 host controller.
 *
 * Single origin, ONE persistent continuous-world-v2 3D scene (`worldFrame`),
 * ONE mission/instrument viewport (`missionFrame`), ONE GeoCareer core.
 * Strictly communicates via ASTRA-CONTRACT v2.0 on a single origin (no dev proxy ports).
 */
import { VARIANT_B_ORDER as ORDER, getMissionBrief, getE06AcceptedNote } from './mission-briefs-17.mjs';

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
let finalSceneRequestId = null, finalSceneReady = false;
let activeInstrumentView = false;
let advancing = false;
let startupMovie = null;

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
  if (mid === 'F01') return `../play.html?rev=station-map1-ground1&mission=F01&missionScope=F01&project=${encodeURIComponent(pid)}&${q}`;
  if (mid === 'F02') return `../play.html?rev=station-map1-ground1&mission=F02&project=${encodeURIComponent(pid)}&${q}`;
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
 const u=new URL(location.href);u.searchParams.delete('intro');if(projectId){u.searchParams.set('careerProject',projectId);u.searchParams.set('autostart','1')}location.replace(u.href)};
loader.append(bootRetry);
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==worldFrame.contentWindow)return;
 const d=e.data;
 if(d?.type==='field:mounted'){flushWorldQueue();return}
 if(d?.type==='field:failure'){
  console.error('World loading',d.message);
  bootFailure=true;bootLabel='Не удалось загрузить площадку';
 }else if(d?.type==='field:progress'){
  bootLabel='Загрузка площадки · файлов получено: '+d.completed;
  bootFailure=false;
  if(startupMovie?.movieDone&&!startupMovie.disposed)startupMovie.statusText.textContent=bootLabel;
 }else return;
 if(!loader.hidden && skippedId!==expectedDispatch?.requestId)setLoader(true,bootLabel);
 if(d.type==='field:failure'&&startupMovie?.movieDone)maybeLaunchStartupApproach(startupMovie);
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
  if (text) loaderText.textContent = text;
}

function updateTopbar() {
  const brief = getMissionBrief(curOrdinal);
  $('cuMissionBadge').textContent = `№ ${brief.ordinal} · ${brief.id}`;
  $('cuModeBadge').textContent = MODE_LABELS[mode] || mode;
  $('cuBtnWorld').hidden = !activeInstrumentView && !(pendingDispatch && !worldFrame.hasAttribute('src'));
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
 getMissionBrief('E02').task,
 'При переносе забора нельзя сузить проход. Проверьте проектное положение ограждения.',
 'Зафиксируйте рельеф, пока ковш не снял первый слой грунта.',
 'Закрепите оси за пределами котлована. Они понадобятся после выемки.',
 'Вынесите линию ограждения с отступом от осей.',
 'Проверьте границы и полезную площадь склада перед завозом материалов.',
 'Проверьте уклон каждого участка пандуса. Одного среднего значения недостаточно.'
];
for(const mid of ORDER.slice(10))text.push(getMissionBrief(mid).task);
const nextBtn=$('startNext'),film=$('filmText');
function hideFilm(){markers(null);$("panelWait").hidden=true;film.hidden=true;document.body.classList.remove('flying');flyHud.hidden=true}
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
   // Start only after landing. Entry reuses this frame, including an in-flight load.
   if ((mid==='F01'||mid==='F02') && !navigator.connection?.saveData && !(navigator.deviceMemory<=2)) {
     loadPanel(b);
   }
   dispatchShownAt=performance.now();
   dispatchCount+=1;
   updateTopbar();
   message('№'+curOrdinal+' · '+b.title,text[curOrdinal-1],b.instrument+' · '+(stationId||b.stationId));
   window.dispatchEvent(new CustomEvent('career:unified:dispatch',{detail:{...pendingDispatch,ordinal:b.ordinal,mode,preview:false}}));
 },remainingHoldMs);
}
function flyTo(mid,fly=true){
 if(!VARIANT_B_ORDER.includes(mid))return;
 fly=fly&&flight.value==='short';
 document.body.classList.add('waiting-flight');
 flyHud.hidden=!fly;
 generation++;clearTimeout(noticeTimer);
 arrivedAt=null;dispatchShownAt=null;
 const b=getMissionBrief(mid);
 curOrdinal=b.ordinal;curMissionId=mid;pendingDispatch=null;activeInstrumentView=false;
 dispatchCard.hidden=true;missionLayer.hidden=true;worldLayer.hidden=false;
 updateTopbar();$('cuBtnEnterInstrument').hidden=true;
 if(fly || (mid!=='F01' && mid!=='F02'))warmPanel(b);
 // Without a flight, the briefing and instrument do not depend on the 3D overview.
 if(!worldFrame.hasAttribute('src')){
   expectedDispatch=null;
   showDispatchFor(mid,b.stationId,1000);
   return;
 }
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
 finalSceneRequestId=null;finalSceneReady=false;
 const b=getMissionBrief(mid);
 curOrdinal=b.ordinal;curMissionId=b.id;activeInstrumentView=false;
 missionLayer.hidden=true;worldLayer.hidden=false;dispatchCard.hidden=true;
 hideFilm();updateTopbar();setLoader(false);
 if(worldFrame.hasAttribute('src')){
  const requestId=nextRequestId('accepted-'+mid);
  if(next==='DONE')finalSceneRequestId=requestId;
  const ready=waitForWorldReady(requestId);
  sendWorld({type:'geolab:scene:load-mission',missionId:mid,phase:'after',playFlyover:false,requestId});
  await ready;
 }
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
 if(d.type==='geolab:scene:ready' && !flyHud.hidden && !expectedDispatch?.fly)setLoader(false);
 if(d.type!=='cinema-frame'||skippedId===d.requestId)return;
 document.body.classList.remove('waiting-flight');setLoader(false);document.body.classList.add('flying');
 revealStartupApproach(d.requestId,true);
 dispatchCard.hidden=true;pendingDispatch=null;$('cuBtnEnterInstrument').hidden=true;
 const k=d.k;
 markers(d.vp,curOrdinal,k);
 if(k>0)warmPanel(getMissionBrief(curMissionId));
 const brief=getMissionBrief(curOrdinal);
 const line=jobs[curOrdinal-1]||[brief.title,brief.task];
 if(film.children[1].textContent!==line[0]){
  film.children[0].textContent='Задание '+curOrdinal+' из 20';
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
 // F01's large native HTML is loaded once by its iframe; keep the small wrapper prefetch.
 const nativePage={F02:'south-dl-202.html?career=F02'}[b.id];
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
      return (path.includes('/'+b.id.toLowerCase()+'/')||path.endsWith('/'+b.id.toLowerCase()+'.html')) && !!doc.body?.childElementCount;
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

function mountWorld(){
  worldLayer.classList.remove('cu-cover');
  worldFrame.src=worldUrl();
}
function showWorldOverview(phase='before') {
  const final=phase==='after'&&awaiting==='DONE'&&curMissionId==='F11';
  if(!worldFrame.hasAttribute('src')){
    mountWorld();
    setLoader(true,'Подготовка площадки…');
    const requestId=nextRequestId('overview-'+curMissionId);
    if(final){finalSceneRequestId=requestId;finalSceneReady=false;}
    sendWorld({type:'geolab:scene:load-mission',missionId:curMissionId,phase:final?'after':'before',
      playFlyover:false,requestId});
  }else if(final&&!finalSceneReady){
    setLoader(true,bootFailure?bootLabel:'Подготовка площадки…');
  }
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

// Only a new project with short flights selected starts the recorded intro.
// Weak/touch devices play it before loading WebGL. On other devices the normal
// F01 scene can preload after genuine playback begins, never before the movie.
function currentStartup(s) {
  return startupMovie===s && s.projectId===projectId && s.generation===generation;
}
function stopStartupWatch(s) {
  clearInterval(s.watchTimer);s.watchTimer=null;
  if(s.visibilityHandler)document.removeEventListener('visibilitychange',s.visibilityHandler);
}
function disposeStartupMedia(s) {
  stopStartupWatch(s);clearTimeout(s.transitionTimer);clearTimeout(s.fadeTimer);
  if(s.disposed)return;s.disposed=true;
  s.video.pause();s.video.removeAttribute('src');s.video.load();if(s.overlay.open)s.overlay.close();s.overlay.remove();
}
function releaseStartupTransition(s,fade=false) {
  if(!s||s.disposed)return;
  clearTimeout(s.transitionTimer);
  const close=()=>{disposeStartupMedia(s);if(startupMovie===s&&s.approachRequestId)startupMovie=null;};
  if(fade&&s.overlay.open&&!s.fading&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    s.fading=true;s.overlay.classList.add('cu-startup-reveal');s.overlay.style.pointerEvents='none';
    s.overlay.style.transition='opacity 450ms ease-out';s.overlay.style.opacity='0';
    s.fadeTimer=setTimeout(close,470);
  }else if(!s.fading||!fade)close();
}
function revealStartupApproach(requestId,fade=false) {
  const s=startupMovie;
  if(s&&currentStartup(s)&&s.movieDone&&s.approachRequestId===requestId)releaseStartupTransition(s,fade);
}
function startStartupPreload(s) {
  if(!currentStartup(s)||s.movieDone||s.deferWorld||s.preloadStarted)return;
  s.preloadStarted=true;
  if(!worldFrame.hasAttribute('src'))mountWorld();
  setLoader(true,'Подготовка площадки…');
  sendWorld({type:'geolab:scene:load-mission',missionId:'F01',phase:'before',playFlyover:false,requestId:s.requestId});
}
function maybeLaunchStartupApproach(s) {
  if(!currentStartup(s)||!s.movieDone)return;
  if(bootFailure){releaseStartupTransition(s);setLoader(true,bootLabel);return;}
  if(s.approachRequestId)return;
  // Wait for an exact F01-before acknowledgement only if a real preload was
  // started. Otherwise issue the ordinary short approach as the sole request.
  if(s.preloadStarted&&!s.sceneReady){setLoader(true,'Подготовка первой станции…');return;}
  if(!worldFrame.hasAttribute('src'))mountWorld();
  flyTo('F01',true);
  s.generation=generation;s.approachRequestId=expectedDispatch?.requestId;
  if(s.disposed||!s.approachRequestId)startupMovie=null;
}
function finishStartupMovie(s,skipped=false) {
  if(!currentStartup(s))return;
  if(s.movieDone){releaseStartupTransition(s);return;}
  s.movieDone=true;stopStartupWatch(s);s.video.pause();
  if(skipped)releaseStartupTransition(s);
  else{
    // Keep the actual last frame visible until the first live cinema frame.
    // On a slow cold load, yield to the normal progress/retry loader instead.
    s.caption.hidden=true;s.retry.hidden=true;s.retry.style.display='none';s.status.hidden=false;
    s.statusText.textContent='Подготовка первой станции…';s.skip.textContent='К станции';s.skip.setAttribute('aria-label','Продолжить к станции');
    s.transitionTimer=setTimeout(()=>releaseStartupTransition(s),60000);
  }
  maybeLaunchStartupApproach(s);
}
function startStartupMovie(deferWorld) {
  const requestId=nextRequestId('startup-preload-F01');
  arrivedAt=dispatchShownAt=null;curOrdinal=1;curMissionId='F01';
  expectedDispatch=null;pendingDispatch=null;activeInstrumentView=false;
  dispatchCard.hidden=true;missionLayer.hidden=true;worldLayer.hidden=false;
  flyHud.hidden=true;document.body.classList.add('waiting-flight');updateTopbar();
  const overlay=document.createElement('dialog');
  overlay.id='cuStartupMovie';overlay.className='cu-startup-movie';
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','Вступление в карьеру');
  const portrait=matchMedia('(orientation: portrait)').matches;
  const video=document.createElement('video');video.id='cuStartupVideo';
  if(portrait)overlay.classList.add('portrait-media');
  video.preload='auto';video.autoplay=true;video.muted=true;video.defaultMuted=true;video.playsInline=true;
  video.setAttribute('aria-hidden','true');
  const skip=document.createElement('button');skip.id='cuBtnSkipIntro';skip.type='button';
  skip.textContent='Пропустить';skip.setAttribute('aria-label','Пропустить вступление');
  const status=document.createElement('div');status.className='cu-startup-status';status.setAttribute('role','status');
  const statusText=document.createElement('span');statusText.textContent='Подготовка вступления…';
  const retry=document.createElement('button');retry.id='cuBtnRetryIntro';retry.type='button';retry.hidden=true;retry.textContent='Повторить воспроизведение';
  status.append(statusText,retry);
  const caption=document.createElement('div');caption.className='cu-startup-caption';caption.hidden=true;
  const title=document.createElement('strong');title.textContent='Будущий объект';
  const detail=document.createElement('span');detail.textContent='Каждая стройка начинается с измерений.';
  caption.append(title,detail);overlay.append(video,caption,status,skip);document.body.append(overlay);
  // Keep old cached CSS usable, including recovery actions.
  if(getComputedStyle(overlay).position!=='fixed'){
    Object.assign(overlay.style,{position:'fixed',inset:'0',width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',margin:'0',padding:'0',border:'0',zIndex:'1000',background:'#0b1821',color:'#fff',overflow:'hidden'});
    Object.assign(video.style,{width:'100%',height:'100%',objectFit:'contain',display:'block'});
    Object.assign(skip.style,{position:'absolute',top:'12px',right:'12px',minHeight:'44px',zIndex:'2'});
    Object.assign(status.style,{position:'absolute',top:'50%',left:'50%',transform:'translate(-50%,-50%)',textAlign:'center',maxWidth:'90%'});
    Object.assign(caption.style,{position:'absolute',bottom:'24px',left:'16px',right:'16px',textAlign:'center'});
    title.style.display='block';detail.style.display='block';
  }
  // The old cinematic CSS positions every button at the top-right. Override
  // explicitly so recovery remains usable during a mixed-cache upgrade.
  Object.assign(retry.style,{position:'static',display:'block',margin:'12px auto 0',minHeight:'44px',maxWidth:'100%',width:'auto'});
  const state={projectId,generation,requestId,overlay,video,skip,status,statusText,retry,caption,deferWorld,sceneReady:false,preloadStarted:false,movieDone:false,attempt:0,seenProgress:false,lastTime:0};
  startupMovie=state;
  const active=()=>currentStartup(state)&&!state.movieDone&&!state.disposed;
  const now=()=>performance.now();
  const resetClock=()=>{state.started=state.lastProgress=now();state.lastTime=video.currentTime||0;};
  const showStatus=text=>{statusText.textContent=text;status.hidden=false;};
  const setRetry=visible=>{retry.hidden=!visible;retry.style.display=visible?'block':'none';};
  const recovery=(text,reload=false)=>{
    if(!active()||document.hidden)return;
    state.recovering=true;state.reload=reload;state.attempt++;video.pause();
    showStatus(text);setRetry(true);
  };
  const play=()=>{
    if(!active()||document.hidden)return;
    const attempt=++state.attempt;
    try{video.play()?.catch(()=>{if(active()&&attempt===state.attempt&&!document.hidden)recovery('Нажмите, чтобы воспроизвести вступление.');});}
    catch{if(active()&&attempt===state.attempt)recovery('Нажмите, чтобы воспроизвести вступление.');}
  };
  const progress=()=>{
    if(!active()||state.recovering||document.hidden)return;
    const t=video.currentTime;
    if(t>state.lastTime+.04){
      state.lastTime=t;state.lastProgress=now();state.seenProgress=true;status.hidden=true;caption.hidden=false;
      if(t>=.75)startStartupPreload(state);
    }
    if(Number.isFinite(video.duration)&&video.duration>0&&t/video.duration>=.48){
      title.textContent='Начало строительства';detail.textContent='Закрепите первые опорные точки.';
    }
  };
  setRetry(false);resetClock();
  skip.onclick=()=>finishStartupMovie(state,true);overlay.oncancel=e=>{e.preventDefault();finishStartupMovie(state,true);};
  retry.onclick=()=>{
    if(!active())return;
    const reload=state.reload||!!video.error;state.recovering=false;state.reload=false;setRetry(false);resetClock();
    showStatus('Подготовка вступления…');
    if(reload){video.load();state.lastTime=0;state.seenProgress=false;}
    play();
  };
  video.addEventListener('playing',()=>{if(active()&&!state.recovering){status.hidden=true;caption.hidden=false;}});
  video.addEventListener('timeupdate',progress);
  video.addEventListener('ended',()=>finishStartupMovie(state));
  video.addEventListener('error',()=>recovery('Не удалось загрузить вступление. Попробуйте ещё раз или пропустите его.',true));
  state.visibilityHandler=()=>{
    if(!active())return;
    if(document.hidden){state.attempt++;video.pause();return;}
    resetClock();if(!state.recovering)play();
  };
  document.addEventListener('visibilitychange',state.visibilityHandler);
  // Genuine playback progress, not repeated media events or total wall time,
  // controls the watchdog. A slow connection can still finish the whole clip.
  state.watchTimer=setInterval(()=>{
    if(!active()||state.recovering||document.hidden)return;
    progress();const idle=now()-state.lastProgress;
    if(idle>=(state.seenProgress?12000:18000)){
      recovery('Воспроизведение остановилось. Можно повторить или пропустить вступление.');
    }else if(idle>=1500)showStatus(state.seenProgress?'Загрузка видео…':'Подготовка вступления…');
  },500);
  setLoader(true,'Подготовка площадки…');
  try{
    overlay.showModal();video.src=portrait?'../media/career-startup-intro-portrait.mp4?v=career-intro3':'../media/career-startup-intro.mp4?v=career-intro3';
    skip.focus({preventScroll:true});play();
  }catch{if(overlay.open)recovery('Не удалось открыть вступление. Попробуйте повторить или пропустить его.',true);else finishStartupMovie(state,true);}
}

function startWithProject(pid, chosenMode, { freshIntro = false, cinematicIntro = false, resolvedNext = null } = {}) {
  if(startupMovie){const previous=startupMovie;startupMovie=null;disposeStartupMedia(previous);}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cinematic=freshIntro&&cinematicIntro&&flight.value==='short'&&!reduced;
  const deferWorld=matchMedia('(pointer: coarse), (max-width: 760px)').matches||navigator.connection?.saveData||/^(slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType||'');
  if (!worldFrame.hasAttribute('src')) {
    if(flight.value==='off')worldLayer.classList.add('cu-cover');
    else if(!cinematic)mountWorld();
  }
  generation++;clearTimeout(noticeTimer);awaiting=null;
  finalSceneRequestId=null;finalSceneReady=false;
  pendingKey='ten.pending.'+pid;
  if(freshIntro)localStorage.removeItem(pendingKey);
  projectId = pid;
  mode = chosenMode;
  sessionStorage.setItem('guideMode', mode);
  sessionStorage.setItem('geolab.activeProjectId', pid);
  const url = new URL(location.href);
  url.searchParams.set('careerProject', pid);
  url.searchParams.set('level', mode);
  url.searchParams.delete('intro');
  history.replaceState(null, '', url.href);
  updateTopbar();

  if (freshIntro) {
    if(cinematic)startStartupMovie(deferWorld);
    else flyTo('F01',!reduced);
  } else {
    Promise.resolve(resolvedNext ?? resolveNextUnaccepted(pid)).then(next=>{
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
    flushWorldQueue();
    const startup=startupMovie;
    if(startup&&currentStartup(startup)&&d.requestId===startup.requestId){
      if(d.missionId==='F01'&&d.stationId==='K1'&&d.phase==='before'&&d.sceneReady===true){
        startup.sceneReady=true;bootFailure=false;maybeLaunchStartupApproach(startup);
      }
      return;
    }
    if(expectedDispatch && expectedDispatch.fly===false && d.requestId===expectedDispatch.requestId && d.missionId===expectedDispatch.missionId && d.stationId===expectedDispatch.stationId && d.phase==='before' && d.sceneReady===true){
      if(!markRequestDispatched(d.requestId))return;
      if(arrivedAt===null)arrivedAt=performance.now();
      expectedDispatch=null;showDispatchFor(d.missionId,d.stationId);
    }
    if(awaiting==='DONE'&&finalSceneRequestId&&d.requestId===finalSceneRequestId&&d.missionId==='F11'&&d.phase==='after'&&d.sceneReady===true)finalSceneReady=true;
    if(!document.body.classList.contains('waiting-flight')&&(awaiting!=='DONE'||finalSceneReady))setLoader(false);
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
    revealStartupApproach(d.requestId);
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
    revealStartupApproach(d.requestId);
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
$('cuBtnDoneClose').onclick = () => { doneDlg.close(); showWorldOverview('after'); };

$('cuBtnReset').onclick = () => {
  if (!projectId) return;
  if (advancing) return;
  if (!confirm('Сбросить прогресс текущего проекта? Все измерения этого проекта будут удалены.')) return;
  const exp = window.GeoCareer.exportProject(projectId);
  window.GeoCareer.resetProject(projectId, { expectedExport: exp });
  missionFrame.src = 'about:blank';
  missionFrame.removeAttribute('data-src');
  startWithProject(projectId, mode, { freshIntro: true });
};

// Wait for a project before starting WebGL so the mode dialog stays responsive.
const quality=$('cuQuality'), flight=$('cuFlight');
for(const select of [quality,flight]){
  const key='geolab.career.'+select.id;
  const saved=localStorage.getItem(key);
  if([...select.options].some(option=>option.value===saved))select.value=saved;
  select.onchange=()=>localStorage.setItem(key,select.value);
}
if(params.has('lite'))quality.value=params.get('lite')==='1'?'lite':'high';
function worldUrl(){
  const query=new URLSearchParams({sequential:3,embed:1,lookdev:'warm',cityArt:'latest',
    lite:quality.value==='lite'?1:0,missionOnly:1});
  return '../world/preview/index.html?'+query;
}

// Choose any saved project without writing state until Resume is confirmed.
const resumeText=$('cuResumeText');
let resumeSelect=$('cuResumeSelect'), resumeStatus=$('cuResumeStatus');
// Old cached entry markup remains compatible during a deployment.
if(!resumeSelect){
  const label=document.createElement('label');
  label.htmlFor='cuResumeSelect';label.textContent='Сохранённые проекты';
  resumeSelect=document.createElement('select');resumeSelect.id='cuResumeSelect';
  resumeSelect.setAttribute('aria-describedby','cuResumeText');
  const box=$('cuResumeBox');
  box.insertBefore(label,resumeText);
  box.insertBefore(resumeSelect,resumeText);
  Object.assign(box.style,{minWidth:'0',gridTemplateColumns:'minmax(0, 1fr)'});
  Object.assign(resumeText.style,{minWidth:'0',overflowWrap:'anywhere'});
  Object.assign(resumeSelect.style,{display:'block',width:'100%',minWidth:'0',maxWidth:'100%',minHeight:'44px',font:'inherit',fontSize:'16px',padding:'10px 6px',border:'1px solid #637385',borderRadius:'9px',background:'#162231',color:'#fff'});
}
if(!resumeStatus){
  resumeStatus=document.createElement('div');resumeStatus.id='cuResumeStatus';
  resumeStatus.setAttribute('role','status');resumeStatus.hidden=true;
  Object.assign(resumeStatus.style,{minWidth:'0',overflowWrap:'anywhere',margin:'0 0 14px',color:'#ffd693',fontSize:'13px'});
  $('cuResumeBox').after(resumeStatus);
}
const resumeBtn=$('cuBtnResume'), modeButtons=[...startDlg.querySelectorAll('[data-mode]')];
const requestedPid=projectId;
let resumeProjects=[], resumeBusy=false, resumeRefreshTimer;
function rememberedProject(){
  try{return sessionStorage.getItem('geolab.activeProjectId')}catch{return null}
}
function setResumeStatus(message=''){
  resumeStatus.textContent=message;
  resumeStatus.hidden=!message;
}
function showSelectedProject(){
  const p=resumeProjects.find(p=>p.projectId===resumeSelect.value);
  resumeText.textContent=p?`Выбран проект «${p.name}» (${MODE_LABELS[p.mode]}).`:'';
  resumeBtn.disabled=resumeBusy||!p;
}
function renderResume(preferredId=null){
  try{resumeProjects=window.GeoCareer?.list?.()||[]}
  catch{resumeProjects=[];setResumeStatus('Не удалось прочитать сохранённые проекты.')}
  resumeSelect.replaceChildren();
  for(const p of resumeProjects){
    const option=document.createElement('option');
    option.value=p.projectId;
    const date=new Date(p.updatedAt).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
    option.textContent=`${p.name} · ${MODE_LABELS[p.mode]} · ${date} · ${p.projectId.slice(0,8)}`;
    resumeSelect.append(option);
  }
  const preferred=[preferredId,requestedPid,rememberedProject()].find(id=>resumeProjects.some(p=>p.projectId===id));
  resumeSelect.value=preferred||resumeProjects[0]?.projectId||'';
  $('cuResumeBox').hidden=!resumeProjects.length||params.get('fresh')==='1';
  showSelectedProject();
}
function setResumeBusy(value){
  resumeBusy=value;
  resumeSelect.disabled=value;
  for(const btn of modeButtons)btn.disabled=value;
  showSelectedProject();
}
async function resumeSavedProject(id){
  if(resumeBusy)return;
  setResumeBusy(true);
  setResumeStatus('Проверяем сохранение…');
  let error='Не удалось открыть сохранение. Исходные данные не изменены.';
  try{
    const p=window.GeoCareer.list().find(p=>p.projectId===id);
    if(!p){
      error='Проект недоступен. Выберите другое сохранение или начните новый проект.';
      throw Error(error);
    }
    const next=await resolveNextUnaccepted(p.projectId);
    if(next!=='DONE'&&!VARIANT_B_ORDER.includes(next))throw Error(error);
    const current=window.GeoCareer.snapshot(p.projectId);
    if(JSON.stringify(current)!==JSON.stringify(p)){
      error='Проект изменился в другой вкладке. Попробуйте продолжить снова.';
      throw Error(error);
    }
    setResumeStatus();
    startDlg.close();
    startWithProject(p.projectId,p.mode,{resolvedNext:next});
  }catch{
    renderResume(id);
    setResumeStatus(error);
    if(!startDlg.open)startDlg.showModal();
  }finally{setResumeBusy(false)}
}
resumeSelect.onchange=()=>{setResumeStatus();showSelectedProject()};
resumeBtn.onclick=()=>resumeSavedProject(resumeSelect.value);
window.addEventListener('storage',e=>{
  if(!startDlg.open||resumeBusy||(e.key!==null&&!e.key?.startsWith('geo.career.v1.project.')))return;
  clearTimeout(resumeRefreshTimer);
  resumeRefreshTimer=setTimeout(()=>{
    if(startDlg.open&&!resumeBusy)renderResume(resumeSelect.value);
  },50);
});

renderResume(requestedPid);
if(requestedPid&&!resumeProjects.some(p=>p.projectId===requestedPid)&&params.get('fresh')!=='1'){
  setResumeStatus('Проект из ссылки недоступен. Выберите сохранение или начните новый проект.');
}
startDlg.oncancel = (e) => e.preventDefault();
for (const btn of modeButtons) {
  btn.onclick = () => {
    const chosen = btn.getAttribute('data-mode');
    const created = window.GeoCareer.create({ name: `Стройка (${MODE_LABELS[chosen]})`, mode: chosen });
    startDlg.close();
    startWithProject(created.projectId, chosen, { freshIntro: true, cinematicIntro: true });
  };
}

// An explicit autostart opens only the requested project, never a fallback.
if (requestedPid && params.get('autostart') === '1') {
  void resumeSavedProject(requestedPid);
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

