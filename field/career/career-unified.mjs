import {explain,getLesson} from './field-lessons.mjs';
import {markers} from '/Trimble-M3-Web/field/world/modules/targets.mjs?v=steps3';
import {lines,jobs} from '/Trimble-M3-Web/field/world/modules/cinema.mjs';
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
  pro: 'Тяжёлый',
});

const $ = (id) => document.getElementById(id);
const worldFrame = $('cuWorldFrame');
const missionFrame=$('cuMissionFrame');
const worldLayer = $('cuWorldLayer');
const missionLayer = $('cuMissionLayer');
const loader = $('cuLoader');
const worldSteps=$('worldSteps');
function progressTo(bar,done){if(Number.isFinite(done))bar.value=Math.max(bar.value,done)}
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
let activeTrainingTour = null; // { requestId, missionId, auto }
let tourAutoTimer = null;
const missionPhotos = new Map();
const TOUR_SEEN_KEY = 'geolab.trainingTourSeen.v1';
const INSTRUMENT_PHOTO_FALLBACK = {
  M3: '../geo/m3.webp',
  SOUTH: '../geo/south.webp',
  FOCUS: '../geo/focus.webp',
  Nikon: '../geo/nikon.webp',
};
const photoDlg = $('cuPhotoDlg');
function readTourSeen() {
  try { return JSON.parse(localStorage.getItem(TOUR_SEEN_KEY) || '{}') || {}; } catch { return {}; }
}
function hasSeenTrainingTour(pid, mid) {
  if (!pid || !mid) return true;
  return Boolean(readTourSeen()[pid + ':' + mid]);
}
function markTrainingTourSeen(pid, mid) {
  if (!pid || !mid) return;
  try {
    const map = readTourSeen();
    map[pid + ':' + mid] = 1;
    localStorage.setItem(TOUR_SEEN_KEY, JSON.stringify(map));
  } catch {}
}
function clearProjectTourSeen(pid) {
  if (!pid) return;
  try {
    const map = readTourSeen();
    for (const k of Object.keys(map)) if (k.startsWith(pid + ':')) delete map[k];
    localStorage.setItem(TOUR_SEEN_KEY, JSON.stringify(map));
  } catch {}
}
function clearTourTimers() {
  if (tourAutoTimer) { clearTimeout(tourAutoTimer); tourAutoTimer = null; }
}
function resolveDispatchPhoto(b) {
  const real = missionPhotos.get(b.id);
  if (real) return { src: real, caption: `Фото участка · ${b.title}` };
  const fb = INSTRUMENT_PHOTO_FALLBACK[b.instrumentKey] || '../career-cover.webp';
  return { src: fb, caption: `${b.instrument} · ${b.stationId}` };
}
function updateDispatchPhoto(b) {
  const wrap = $('cuDispatchPhotoWrap');
  const img = $('cuDispatchPhoto');
  const cap = $('cuDispatchPhotoCaption');
  if (!wrap || !img || !b || awaiting) { if (wrap) wrap.hidden = true; return; }
  const info = resolveDispatchPhoto(b);
  img.src = info.src;
  img.alt = info.caption;
  cap.textContent = info.caption;
  wrap.hidden = false;
}
function stopTrainingTourUi() {
  $('tourNext').hidden=true;
  clearTourTimers();
  activeTrainingTour = null;
  document.body.classList.remove('training-touring');
  markers(null);
}
function startTrainingTour(mid, { auto = false } = {}) {
  clearTourTimers();
  if (mode !== 'training' || awaiting || advancing || activeInstrumentView || activeTrainingTour) return false;
  if (!worldFrame.hasAttribute('src') || flight.value !== 'short') return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const b = getMissionBrief(mid || curMissionId);
  if (!b) return false;
  $('tourNext').hidden=false;
  const requestId = nextRequestId('tour-' + b.id);
  activeTrainingTour = { requestId, missionId: b.id, auto };
  dispatchCard.hidden = true;
  $('cuBtnEnterInstrument').hidden = true;
  $('cuBtnSkipFly').textContent = 'Пропустить обзор';
  $('cuBtnSkipFly').setAttribute('aria-label', 'Пропустить обучающий обзор');
  flyHud.hidden = false;
  document.body.classList.add('training-touring');
  sendWorld({ type: 'geolab:scene:set-paused', paused: false });
  sendWorld({ type: 'geolab:scene:play-training-tour', missionId: b.id, requestId });
  return true;
}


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
  if (mid === 'F01') return `../play.html?rev=station-map1-ground1-range-gpu1-outer-loss1-leaf-matte1-towerdup1-workface-rig1&mission=F01&missionScope=F01&project=${encodeURIComponent(pid)}&${q}`;
  if (mid === 'F02') return `../play.html?rev=station-map1-ground1-outer-loss1-optical-gpu1-manual-save1-f02-copy1-career-reset1-focus-reuse1-leaf-matte1-towerdup1-workface-rig1&mission=F02&project=${encodeURIComponent(pid)}&${q}`;
  if (['E01', 'E02', 'E03'].includes(mid)) return `../early-career/preview/${mid.toLowerCase()}.html?${q}`;
  if (['F09','F10','F11'].includes(mid)) return `../native1821/${mid.toLowerCase()}.html?${q}`;
  if (mid === 'E06') return `../later-career/production/e06.html?rev=e06-native-cull1&${q}`;
  if (mid === 'U03') return `../later-career/production/u03.html?rev=u03-native-cull1&${q}`;
  if (mid === 'U02') return `../later-career/production/u02.html?rev=u02-native-cull1&${q}`;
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
  progressTo(worldSteps,2);
  worldReady = true;
  while (worldQueue.length) {
    const m = worldQueue.shift();
    worldFrame.contentWindow?.postMessage(m, location.origin);
  }
}

let skippedId=null;
let bootLabel='Подготавливаем площадку…',bootFailure=false;
let bootTimeout;
const bootRetry=document.createElement('button');
bootRetry.type='button';
bootRetry.id='retryScene';
bootRetry.textContent='Повторить загрузку';bootRetry.hidden=true;
bootRetry.onclick=()=>{
 if(expectedDispatch?.intro&&worldReady&&!bootFailure){continueWithoutIntro();return}
 if(!expectedDispatch?.intro&&skippedId&&expectedDispatch?.requestId===skippedId){bootRetry.hidden=true;flyTo(curMissionId,false);return}
 const u=new URL(location.href);u.searchParams.delete('intro');if(projectId){u.searchParams.set('careerProject',projectId);u.searchParams.set('autostart','1')}location.replace(u.href)};
const loaderSkipIntro=document.createElement('button');
loaderSkipIntro.type='button';loaderSkipIntro.id='cuBtnSkipIntro';loaderSkipIntro.textContent='Пропустить';loaderSkipIntro.setAttribute('aria-label','Пропустить вступление');loaderSkipIntro.hidden=true;
loaderSkipIntro.onclick=()=>continueWithoutIntro();
loader.append(bootRetry,loaderSkipIntro);
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==worldFrame.contentWindow)return;
 const d=e.data;
 if(d?.type==='field:ready'){
   progressTo(worldSteps,1);
   if(!loader.hidden&&!bootFailure)loaderText.textContent='Подготавливаем площадку…';
 }
 if(d?.type==='field:assets'){
   if(bootFailure)return;
   const ratio=d.total>0?Math.min(1,Math.max(0,d.done/d.total)):1;
   progressTo(worldSteps,2+ratio*1.85);
   if(!loader.hidden){
     loaderText.textContent=ratio<0.45
       ?'Подготавливаем площадку…'
       :ratio<0.95
         ?'Расставляем знаки и окружение…'
         :'Выходим на площадку…';
   }
   return;
 }
 if(d?.type==='field:ready'&&expectedDispatch?.intro){worldFrame.contentWindow?.postMessage({type:'field:prime'},location.origin);return}
 if(d?.type==='field:mounted'){flushWorldQueue();return}
 if(d?.type==='field:failure'){
  console.error('World loading',d.message);
  bootFailure=true;bootLabel='Не удалось загрузить площадку';
 }else if(d?.type==='field:progress'){
  if(bootFailure||worldSteps.value>2)return;
  const ratio=d.total>0?Math.min(0.95,Math.max(0,(d.completed||0)/d.total)):0;
  progressTo(worldSteps,1+ratio);
  bootLabel=ratio<0.5?'Подготавливаем площадку…':'Расставляем знаки и окружение…';
  bootFailure=false;

 }else return;
 if(!loader.hidden && skippedId!==expectedDispatch?.requestId)setLoader(true,bootLabel);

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
  loaderSkipIntro.hidden=!visible||!expectedDispatch?.intro;
  if(visible && loader.hidden)worldSteps.value=worldReady?2:0;
  if(!visible)progressTo(worldSteps,4);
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
function hideFilm(){$('tourNext').hidden=true;clearTourTimers();activeTrainingTour=null;document.body.classList.remove('live-intro','training-touring');$('cuBtnSkipFly').textContent='Пропустить облёт';$('cuBtnSkipFly').removeAttribute('aria-label');markers(null);$("panelWait").hidden=true;film.hidden=true;document.body.classList.remove('flying');flyHud.hidden=true}
function message(title,body,detail=''){
 $('cuDispatchEyebrow').textContent='Сообщения · '+new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
 $('cuDispatchTitle').textContent=title;
 $('cuDispatchTask').textContent=body;
 $('cuDispatchMeta').textContent=detail;
 $('incoming').hidden=true;nextBtn.hidden=true;
 $('cuBtnOpenBrief').hidden=!!awaiting;
 const replayBtn=$('cuBtnReplayTour');
 if(replayBtn)replayBtn.hidden=!!awaiting||mode!=='training'||!worldFrame.hasAttribute('src')||flight.value!=='short';
 updateDispatchPhoto(awaiting?null:getMissionBrief(curOrdinal));
 dispatchCard.hidden=false;
}
async function showDispatchFor(mid,stationId,settledHoldMs=0){
 document.body.classList.add('settling');
 const remainingHoldMs=arrivedBefore(mid)?0:2000;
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
   document.body.classList.remove('settling');
   try{localStorage.setItem(arrivalKey(mid),'1')}catch{}
   pendingDispatch={missionId:mid,stationId:stationId||b.stationId};
   // Avoid spawning concurrent hidden WebGL2 contexts behind the world / training tour.
   // Keep lightweight zero-GPU document prefetch only; instrument boots on demand.
   warmPanel(b);
   dispatchShownAt=performance.now();
   dispatchCount+=1;
   updateTopbar();
   if(!missionPhotos.has(b.id)&&worldFrame.hasAttribute('src')){
     sendWorld({type:'geolab:scene:capture-photo',missionId:b.id,requestId:'photo-'+b.id});
   }
   const station=mid==='F02'?window.GeoCareer.snapshot(projectId)?.f02?.stationId:null;
   message('№'+curOrdinal+' · '+b.title,station==='S2'?'Продолжайте на S2. Рейка T осталась на прежней опоре. Проверьте ход до Rp-Б.':text[curOrdinal-1],b.instrument+' · '+(station||stationId||b.stationId));
   window.dispatchEvent(new CustomEvent('career:unified:dispatch',{detail:{...pendingDispatch,ordinal:b.ordinal,mode,preview:false}}));
   if(mode==='training'&&!hasSeenTrainingTour(projectId,mid)&&flight.value==='short'&&worldFrame.hasAttribute('src')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     clearTourTimers();
     tourAutoTimer=setTimeout(()=>{
       if(id!==generation||awaiting||advancing||activeInstrumentView||photoDlg?.open||briefDlg?.open)return;
       if(!pendingDispatch||pendingDispatch.missionId!==mid)return;
       startTrainingTour(mid,{auto:true});
     },5200);
   }
 },remainingHoldMs);
}
function flyTo(mid,fly=true){
 document.body.classList.remove('settling');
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
 setLoader(true,'Подготавливаем площадку…');
 sendWorld({type:'geolab:scene:set-paused',paused:false});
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
  sendWorld({type:'geolab:scene:set-paused',paused:false});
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
 if(e.origin!==location.origin||e.source!==worldFrame.contentWindow)return;
 if(d?.type==='cinema-frame'&&activeTrainingTour&&d.kind==='training-tour'&&d.requestId===activeTrainingTour.requestId){
  const k=d.k;
  if(!Number.isFinite(k))return;
  film.hidden=true;
  $('tourNext').textContent=k>=.64?'Завершить':'Далее';
  const brief=getMissionBrief(curOrdinal);
  markers(d.vp,curOrdinal,k,'training',{trainingTour:true,brief,lesson:getLesson(curOrdinal)});
  return;
 }
 if(!expectedDispatch||expectedDispatch.requestId!==d?.requestId)return;
 if(d.type==='geolab:scene:ready' && !flyHud.hidden && !expectedDispatch?.fly && !expectedDispatch.intro)setLoader(false);
 if(d.type!=='cinema-frame'||skippedId===d.requestId)return;
 document.body.classList.remove('waiting-flight');setLoader(false);document.body.classList.add('flying');

 dispatchCard.hidden=true;pendingDispatch=null;$('cuBtnEnterInstrument').hidden=true;
 const intro=d.kind==='intro'&&expectedDispatch.intro===true,k=d.k;
 if(!Number.isFinite(k))return;
 // 1st flyover is strictly cinematic: NO task labels, NO sightlines, NO arrows, NO goal card.
 markers(null);
 if(intro)expectedDispatch.started=true;
 if(k>0&&(!intro||k>.87))warmPanel(getMissionBrief(curMissionId));
 // Show minimal atmospheric story titles only during the initial site intro; keep mission 1st flyovers completely clean.
 if(intro){
  const line=lines.findLast(x=>x[0]<=k)?.slice(1);
  if(line&&k<=0.85&&film.children[1].textContent!==line[0]){
   film.children[0].textContent='Карьера геодезиста';
   film.children[1].textContent=line[0];film.children[2].textContent=line[1];
   film.hidden=false;film.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:420});
  }
  film.hidden=k>0.85;
 }else{
  film.hidden=true;
 }
 if(intro&&k>=1){const id=d.requestId;setTimeout(()=>{if(expectedDispatch?.requestId===id&&!expectedDispatch.sceneReady)setLoader(true,'Выставляем прибор на станции…');},2200);}
});

function openBriefModal() {
  const brief = getMissionBrief(curOrdinal);
  $('cuBriefTitle').textContent = `№${brief.ordinal} ${brief.id} · ${brief.title}`;
  $('cuBriefDiagram').innerHTML = brief.diagram;
  $('cuBriefTask').textContent = brief.landmark ? `${brief.task}\n\nГде цель: ${brief.landmark}` : brief.task;
  $('cuBriefDims').textContent = `${brief.instrument} · ${brief.dimensions}`;
  const hintEl = $('cuBriefHint');
  explain($('fieldLesson'),brief,mode,activeInstrumentView);
  hintEl.hidden=mode!=='practice';
  hintEl.textContent=mode==='practice'?brief.practiceHint:'';
  if (!briefDlg.open) briefDlg.showModal();
  briefDlg.scrollTop=0;
}

// Fetch documents without starting another WebGL context behind the flight.
const warmed=new Set();
function warmPanel(b){
 const url=missionUrl(b.id,projectId,mode);
 if(warmed.has(url))return;
 warmed.add(url);
 // F01's large native HTML is loaded once by its iframe; keep the small wrapper prefetch.
 const nativePage={F01:'trimble-m3-shared-review.html?career=F01&sharedOptics=1&v=range-gpu1-leaf-matte1',F02:'south-dl-202.html?career=F02&v=optical-gpu1-manual-save1-south-step2-focus-reuse1-leaf-matte1'}[b.id];
 if(nativePage&&!navigator.connection?.saveData){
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
      if(b.ordinal>=3&&b.ordinal<=8){
        if(f.id!=='ecmInstFrame')continue;
        const optics=f.contentWindow.__ecInstrument?.state?.();
        return optics?.ready===true&&optics.worldState==='ready';
      }
      if(b.id==='E06')return !!f.contentDocument.querySelector('#dlPanel[open]');
      // A failed exterior must not admit a not-yet-built optical scene. A
      // correctly frozen independent native scene can still measure safely.
      if(b.id==='F02'||(b.id==='F01'&&(child.fieldModelFailed||child.GeoCareerSite3D?.mode==='fallback-2d'))){
        const ctx=child.__shell?.getWorldContext?.(),native=f.contentWindow;
        if(ctx?.mission!==b.id||ctx.projectId!==projectId||ctx.canInstrument!==true||
           !(b.id==='F01'?['K1','K4']:['S1','S2']).includes(ctx.stationId)||
           f.hidden||f.id!==(b.id==='F01'?'m3Field':'f02Field'))return false;
        if(b.id==='F01'){
          const state=native.__geoSharedF01?.diag?.();
          if(state?.state!=='ready'||state.geometry?.station!==ctx.stationId||state.geometry?.freeze!==true||native.__geoF01Gpu?.usable?.()!==true)return false;
        }else{
          const state=native.__geoSharedF02?.diag?.();
          if(state?.state!=='ready'||state.gpu!=='ready'||state.station!==ctx.stationId||state.geometry?.station!==ctx.stationId||state.geometry?.freeze!==true||
             f.contentDocument.documentElement.dataset.southReady!=='true'||f.contentDocument.querySelector('.webglLost'))return false;
        }
      }
      if(b.id==='F01')return !!f.contentDocument.querySelector('#copy24')?.clientWidth && !doc.querySelector('.cs-field-booting');
      if(b.id==='F02')return !!f.contentDocument.querySelector('#dlPanel.career-dl[open] #careerSouthAim, #careerSouthAim')&&!!f.contentDocument.querySelector('#dlPanel.career-dl[open]');
      return true;
    }
  }catch{}
  return false;
}
async function enterInstrument(){
 if(!projectId||!pendingDispatch||awaiting||advancing||activeInstrumentView)return;
 clearTourTimers();stopTrainingTourUi();
 const b=getMissionBrief(curOrdinal),id=generation;
 dispatchCard.hidden=true;flyHud.hidden=true;
 worldLayer.hidden=true;
 missionLayer.classList.add('starting');missionLayer.hidden=false;
 $('cuBtnEnterInstrument').hidden=true;
 $('cuBtnWorld').hidden=true;
 sendWorld({type:'geolab:scene:set-paused',paused:true});
 loadPanel(b);
 const start=performance.now();
 const wait=$('panelWait');
 const label=document.createElement('span'),cancel=document.createElement('button');
 label.textContent='Выставляем прибор…';cancel.textContent='Отменить';cancel.type='button';
 const meter=document.createElement('progress');
 meter.max=4;meter.value=0;meter.className='cu-loader-bar';meter.setAttribute('aria-label','Подготовка прибора');
 wait.replaceChildren(label,meter,cancel);
 let cancelled=false,retrying=false;
 cancel.onclick=()=>{cancelled=true};
 while(!cancelled&&!readyPanel(b)){
   if(id!==generation||awaiting)return;
   if(performance.now()-start>250){
    wait.hidden=false;
    const secs=Math.floor((performance.now()-start)/1000);
    const win=missionFrame.contentWindow, p=win?.fieldModelProgress;
    if(win?.location.href===new URL(missionFrame.getAttribute('data-src'),location.href).href){
      progressTo(meter,win.document.readyState==='loading'?0.6:1.3);
      if(p?.total)progressTo(meter,1.3+(p.done/p.total)*1.7);
      const innerFrame=win.document.querySelector('iframe[src]');
      if(innerFrame?.contentDocument?.readyState==='complete'){
        progressTo(meter,3.2);
        const f01Ready=innerFrame.contentWindow?.__geoSharedF01?.state?.()==='ready';
        const f02Ready=innerFrame.contentDocument?.documentElement?.dataset?.southReady==='true';
        if(f01Ready||f02Ready)progressTo(meter,3.7);
      }
    }
    const south=b.id==='F02'&&win?.document.querySelector('#f02Field');
    const optics=b.ordinal>=3&&b.ordinal<=8?win?.document.querySelector('#ecmInstFrame')?.contentWindow?.__ecInstrument?.state?.():null;
    const failed=optics?.worldState==='error'||win?.fieldModelFailed||win?.GeoCareerSite3D?.mode==='fallback-2d'||
     (south&&(south.contentDocument?.documentElement.dataset.southReady==='error'||south.contentWindow?.__geoSharedF02?.diag?.()?.state==='error'));
    if(failed){
      label.textContent='Не удалось подготовить прибор';
    }else if(secs>=35){
      label.textContent='Подготовка прибора занимает больше времени, чем обычно…';
    }else if(meter.value<1.4){
      label.textContent='Выходим на станцию…';
    }else if(meter.value<2.5){
      label.textContent='Подготавливаем площадку…';
    }else if(meter.value<3.2){
      label.textContent='Выставляем прибор…';
    }else{
      label.textContent='Настраиваем оптику…';
    }
    if(failed||secs>=35){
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
 if(!cancelled)progressTo(meter,4);
 $('panelWait').hidden=true;
 if(cancelled||!readyPanel(b)){
   missionLayer.classList.remove('starting');missionLayer.hidden=true;worldLayer.hidden=false;
   sendWorld({type:'geolab:scene:set-paused',paused:false});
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
    setLoader(true,'Подготавливаем площадку…');
    const requestId=nextRequestId('overview-'+curMissionId);
    if(final){finalSceneRequestId=requestId;finalSceneReady=false;}
    sendWorld({type:'geolab:scene:load-mission',missionId:curMissionId,phase:final?'after':'before',
      playFlyover:false,requestId});
  }else if(final&&!finalSceneReady){
    setLoader(true,bootFailure?bootLabel:'Подготавливаем площадку…');
  }
  activeInstrumentView = false;
  missionLayer.hidden = true;
  worldLayer.hidden = false;
  updateTopbar();
  sendWorld({ type: 'geolab:scene:set-paused', paused: false });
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

// Restore the original live 71-second scene only for an explicitly new project.
// The persistent renderer also supplies the subsequent F01-before world.
function startLiveIntro(){
  arrivedAt=dispatchShownAt=null;curOrdinal=1;curMissionId='F01';
  pendingDispatch=null;activeInstrumentView=false;
  dispatchCard.hidden=true;missionLayer.hidden=true;worldLayer.hidden=false;
  document.body.classList.add('waiting-flight','live-intro');updateTopbar();
  const requestId=nextRequestId('intro-F01');
  expectedDispatch={missionId:'F01',stationId:'K1',requestId,intro:true,started:false,sceneReady:false};
  $('cuBtnSkipFly').textContent='Пропустить';$('cuBtnSkipFly').setAttribute('aria-label','Пропустить вступление');flyHud.hidden=false;
  if(!worldFrame.hasAttribute('src'))mountWorld();
  worldFrame.contentWindow?.postMessage({type:'field:prime'},location.origin);
  setLoader(true,'Подготавливаем площадку…');
  sendWorld({type:'geolab:scene:play-intro',instant:false,requestId});
}

const firstStart=$('startFlight');
const arrivalKey=mid=>'geolab.arrived.v1.'+projectId+'.'+mid;
function arrivedBefore(mid){
 try{return localStorage.getItem(arrivalKey(mid))==='1'||hasSeenTrainingTour(projectId,mid)}catch{return false}
}
function inviteFirstFlight(){
 expectedDispatch=null;
 hideFilm();setLoader(false);
 document.body.classList.remove('waiting-flight','settling');
 firstStart.hidden=false;
 firstStart.focus({preventScroll:true});
}
firstStart.onclick=()=>{
 if(firstStart.hidden||awaiting||curMissionId!=='F01')return;
 firstStart.hidden=true;
 flyTo('F01',true);
};
function continueWithoutIntro(){
  if(!expectedDispatch?.intro)return;
  if(bootFailure){bootRetry.onclick();return;}
  // Cancel a queued intro or supersede an in-flight one with a new request.
  skippedId=expectedDispatch.requestId;
  worldQueue=worldQueue.filter(msg=>msg.requestId!==skippedId);
  bootFailure=false;hideFilm();
  flyTo('F01',false);
  if(expectedDispatch)expectedDispatch.invite=true;
}

function startWithProject(pid, chosenMode, { freshIntro = false, cinematicIntro = false, resolvedNext = null } = {}) {

  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cinematic=freshIntro&&cinematicIntro&&flight.value==='short'&&!reduced;

  if (!worldFrame.hasAttribute('src')) {
    if(!cinematic)mountWorld();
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
    if(cinematic)startLiveIntro();
    else inviteFirstFlight();
  } else {
    Promise.resolve(resolvedNext ?? resolveNextUnaccepted(pid)).then(next=>{
      let saved;
      try{saved=JSON.parse(localStorage.getItem(pendingKey))}catch{}
      const idx=next==='DONE'?ORDER.length:VARIANT_B_ORDER.indexOf(next);
      if(idx>0 && saved?.next===next && saved.mid===VARIANT_B_ORDER[idx-1])return offer(saved.mid,next,true);
      if(next==='DONE')return offer('F11',next,true);
      if(next==='F01'&&!arrivedBefore(next))inviteFirstFlight();
      else flyTo(next,!arrivedBefore(next));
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
    if(expectedDispatch?.intro&&d.requestId===expectedDispatch.requestId){
      if(d.missionId==='F01'&&d.stationId==='K1'&&d.phase==='before'&&d.sceneReady===true){
        expectedDispatch.sceneReady=true;bootFailure=false;
      }
      return;
    }
    if(expectedDispatch && expectedDispatch.fly===false && d.requestId===expectedDispatch.requestId && d.missionId===expectedDispatch.missionId && d.stationId===expectedDispatch.stationId && d.phase==='before' && d.sceneReady===true){
      if(!markRequestDispatched(d.requestId))return;
      if(expectedDispatch.invite)return inviteFirstFlight();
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
  if(d.type==='geolab:scene:error'&&expectedDispatch?.intro&&d.requestId===expectedDispatch.requestId){
    bootFailure=true;bootLabel='Не удалось загрузить вступление';
    hideFilm();setLoader(true,bootLabel);return;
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
    if(expectedDispatch.intro&&!expectedDispatch.sceneReady)return;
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
    if(expectedDispatch.intro&&(!expectedDispatch.sceneReady||d.fromIntro!==true))return;
    if (!markRequestDispatched(d.requestId)) return;
    if(expectedDispatch.intro||expectedDispatch.invite)return inviteFirstFlight();
    const held = d.fromIntro===true && expectedDispatch.intro===true ? d.settledHoldMs : 0;
    expectedDispatch=null; showDispatchFor(d.missionId, d.stationId, held);
    return;
  }
  if (d.type === 'geolab:scene:photo-captured' && d.missionId && d.dataUrl) {
    missionPhotos.set(d.missionId, d.dataUrl);
    if (curMissionId === d.missionId && !dispatchCard.hidden && !awaiting) {
      updateDispatchPhoto(getMissionBrief(curOrdinal));
    }
    return;
  }
  if (d.type === 'geolab:scene:training-tour-completed') {
    if (!activeTrainingTour || (d.requestId && d.requestId !== activeTrainingTour.requestId)) return;
    markTrainingTourSeen(projectId,curMissionId);
    stopTrainingTourUi();
    flyHud.hidden = true;
    if (!activeInstrumentView && !awaiting && pendingDispatch) {
      updateTopbar();
      const b = getMissionBrief(curOrdinal);
      updateDispatchPhoto(b);
      dispatchCard.hidden = false;
    }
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
 if(activeTrainingTour){
  markTrainingTourSeen(projectId,curMissionId);
  const tid=activeTrainingTour.requestId;
  stopTrainingTourUi();
  flyHud.hidden=true;
  sendWorld({type:'geolab:scene:skip-flyover',requestId:tid});
  if(!activeInstrumentView&&!awaiting&&pendingDispatch){updateTopbar();dispatchCard.hidden=false;}
  return;
 }
 const id=expectedDispatch?.requestId;
 if(!id||skippedId===id||flyHud.hidden)return;
 if(expectedDispatch.intro&&!expectedDispatch.started){continueWithoutIntro();return;}
 skippedId=id;
 warmPanel(getMissionBrief(curMissionId));
 hideFilm();
 bootRetry.hidden=true;
 setLoader(true,'Выходим на станцию…');
 sendWorld({type:'geolab:scene:skip-flyover',requestId:id});
 const started=performance.now();
 const tick=setInterval(()=>{
   if(expectedDispatch?.requestId!==id||loader.hidden||bootFailure){clearInterval(tick);return}
   const sec=Math.floor((performance.now()-started)/1000);
   if(sec>=25){
     setLoader(true,'Выход на станцию занимает больше времени, чем обычно…');
     bootRetry.hidden=false;
   }
 },1000);
};
$('tourNext').onclick=()=>{
 if(activeTrainingTour)sendWorld({type:'geolab:scene:next-training-step',requestId:activeTrainingTour.requestId});
};
$('cuBtnSkipFly').onclick = skipFlyover;
$('cuBtnEnterInstrument').onclick = () => { clearTourTimers(); markTrainingTourSeen(projectId, curMissionId); enterInstrument(); };
$('cuBtnOpenBrief').onclick = () => { clearTourTimers(); openBriefModal(); };
const replayTourBtn = $('cuBtnReplayTour');
if (replayTourBtn) replayTourBtn.onclick = () => startTrainingTour(curMissionId, { auto: false });
const photoBtn = $('cuDispatchPhotoBtn');
if (photoBtn && photoDlg) {
  let launchAfterPhoto = false;
  photoBtn.onclick = () => {
    clearTourTimers();
    const b = getMissionBrief(curOrdinal);
    const info = resolveDispatchPhoto(b);
    $('cuPhotoTitle').textContent = `№${b.ordinal} · ${b.title}`;
    $('cuPhotoLarge').src = info.src;
    $('cuPhotoLarge').alt = info.caption;
    $('cuPhotoCaption').textContent = b.landmark ? `${info.caption} — ${b.landmark}` : info.caption;
    launchAfterPhoto = mode === 'training' && !hasSeenTrainingTour(projectId, b.id) && flight.value === 'short' && worldFrame.hasAttribute('src');
    if (!photoDlg.open) photoDlg.showModal();
  };
  const closePhoto = () => {
    if (photoDlg.open) photoDlg.close();
    if (launchAfterPhoto) {
      launchAfterPhoto = false;
      setTimeout(() => startTrainingTour(curMissionId, { auto: false }), 250);
    }
  };
  $('cuBtnClosePhoto').onclick = closePhoto;
  $('cuBtnPhotoContinue').onclick = closePhoto;
  photoDlg.addEventListener('cancel', (ev) => { ev.preventDefault(); closePhoto(); });
}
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
  clearProjectTourSeen(projectId);
  window.GeoCareer.resetProject(projectId, { expectedExport: exp });
  missionFrame.src = 'about:blank';
  missionFrame.removeAttribute('data-src');
  startWithProject(projectId, mode, { freshIntro: true });
};

// Wait for a project before starting WebGL so the mode dialog stays responsive.
const qualityKey = 'geolab.career.worldQuality.v1';
const qualityValues = ['economy','normal','high'];
const validQuality = q => qualityValues.includes(q);
// Explicit test links retain their scene/lighting even after reload; presets change clarity only.
const legacyLite = params.has('lite'), liteScene = params.get('lite')==='1';
let usePreset=!legacyLite, quality = 'normal';
try { const q = localStorage.getItem(qualityKey); if(validQuality(q)) {quality=q;usePreset=true;} } catch {}
const qualityDlg = $('cuQualityDlg');
function openQuality() {
  const q = usePreset ? quality : (liteScene?'economy':'normal');
  $('cuQualityLegacyNote').hidden=!liteScene;
  const input = qualityDlg.querySelector('input[value="'+q+'"]');
  input.checked = true;
  if (!qualityDlg.open) qualityDlg.showModal();
  input.focus();
}
for (const id of ['cuQualityWorld','cuQualityStart']) { const b=$(id); if (b && qualityDlg) b.onclick=openQuality; }
if (qualityDlg) {
  qualityDlg.onchange = event => {
    const q = event.target.value;
    if (!validQuality(q) || !event.target.matches('input[name="cuQuality"]:checked')) return;
    usePreset=true; quality=q;
    try { localStorage.setItem(qualityKey,q); } catch {}
    if(worldFrame.hasAttribute('src')) sendWorld({type:'geolab:scene:world-quality',quality:q});
  };
  $('cuQualityClose').onclick = () => qualityDlg.close();
}
const flight={value:matchMedia('(prefers-reduced-motion: reduce)').matches?'off':'short'};
function worldUrl(){
  const query=new URLSearchParams({sequential:3,embed:1,lookdev:'warm',cityArt:'latest',
    lite:liteScene?1:0,missionOnly:1,rev:'steps3-edges1-towerdup1-puddles1-quality1'});
  if(usePreset) query.set('quality',quality);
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
const mgr=$('cuProjectManager'), checks=$('cuProjectChecks'), delSel=$('cuDeleteSelected'), delOld=$('cuDeleteOld');
let readFailed=false;
function oldProjects(){
  const keep=new Set([resumeProjects[0]?.projectId,resumeSelect.value,rememberedProject()]);
  return resumeProjects.filter(p=>!keep.has(p.projectId));
}
function selectedProjects(){
  const ids=new Set(Array.from(checks?.querySelectorAll('input:checked')||[],e=>e.value));
  return resumeProjects.filter(p=>ids.has(p.projectId));
}
function updateManager(){
  const n=resumeProjects.length, max=window.GeoCareer.projectLimit||5;
  if(mgr){
    mgr.hidden=!n;
    $('cuProjectCount').textContent='Сохранено проектов: '+n+' / '+max+(n>=max?'. Чтобы начать новый, освободите место.':'');
    delSel.disabled=resumeBusy||!selectedProjects().length;
    delOld.disabled=resumeBusy||!oldProjects().length;
  }
  for(const btn of modeButtons)btn.disabled=resumeBusy||readFailed||n>=max;
}
function drawManager(){
  if(!checks)return;
  checks.replaceChildren();
  for(const p of resumeProjects){
    const row=document.createElement('label'), cb=document.createElement('input'), title=document.createElement('span');
    cb.type='checkbox';cb.value=p.projectId;
    title.textContent=p.name+' · '+new Date(p.updatedAt).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})+' · '+p.projectId.slice(0,8);
    row.append(cb,title);checks.append(row);
  }
  updateManager();
}
const withProjectLock=fn=>navigator.locks?.request?navigator.locks.request('geolab.career.project-store',fn):Promise.resolve().then(fn);
async function removeProjects(old){
  if(resumeBusy)return;
  const rows=old?oldProjects():selectedProjects(), keep=resumeSelect.value;
  if(!rows.length)return;
  setResumeBusy(true);
  try{
    const commit=window.GeoCareer.prepareDeletion(rows);
    const chosen=rows.some(p=>p.projectId===keep||p.projectId===rememberedProject());
    const what=rows.map(p=>'• '+p.name+' ('+p.projectId.slice(0,8)+')').join('\n');
    if(!window.confirm('Удалить '+rows.length+' проект(а) вместе с их прогрессом?\n'+what+'\n'+(old?'Самый свежий, выбранный и активный в этой вкладке проекты останутся.':chosen?'В списке есть выбранный или активный проект.':'')+'\nОтменить удаление после подтверждения нельзя.'))return;
    const ids=await withProjectLock(()=>{if(old){const now=window.GeoCareer.list()[0]?.projectId;if(rows.some(p=>p.projectId===now||p.projectId===rememberedProject()))throw Error('Список изменился. Выберите проекты снова.')}return commit()});
    if(ids.includes(rememberedProject()))try{sessionStorage.removeItem('geolab.activeProjectId')}catch{}
    for(const id of ids)try{clearProjectTourSeen(id)}catch{}
    renderResume(keep);setResumeStatus('Удалено проектов: '+ids.length+'.');
  }catch(e){renderResume(keep);setResumeStatus(e.message||'Не удалось удалить проекты.')}
  finally{setResumeBusy(false)}
}
if(mgr){checks.onchange=updateManager;delSel.onclick=()=>removeProjects(false);delOld.onclick=()=>removeProjects(true)}
function renderResume(preferredId=null){
  readFailed=false;
  try{resumeProjects=window.GeoCareer?.list?.()||[]}
  catch{readFailed=true;resumeProjects=[];setResumeStatus('Не удалось прочитать сохранённые проекты.')}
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
  $('cuResumeBox').hidden=!resumeProjects.length||(params.get('fresh')==='1'&&resumeProjects.length<5);
  showSelectedProject();drawManager();
}
function setResumeBusy(value){
  resumeBusy=value;
  resumeSelect.disabled=value;
  updateManager();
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
resumeSelect.onchange=()=>{setResumeStatus();showSelectedProject();updateManager()};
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
  btn.onclick = async () => {
    if(resumeBusy)return;
    setResumeBusy(true);
    const chosen = btn.getAttribute('data-mode');
    let created;
    try{created=await withProjectLock(()=>window.GeoCareer.create({name:`Стройка (${MODE_LABELS[chosen]})`,mode:chosen}))}
    catch(e){renderResume(resumeSelect.value);setResumeStatus(e.message||'Не удалось создать проект.');return}
    finally{setResumeBusy(false)}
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
  startTrainingTour,
  hasSeenTrainingTour: (mid) => hasSeenTrainingTour(projectId, mid || curMissionId),
  isTrainingTourActive: () => Boolean(activeTrainingTour),
  variantBOrder: VARIANT_B_ORDER,
};

