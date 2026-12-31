// E03 scoped fence and Focus optics quality v1
// GeoLab E03 ground quality scope
import {observeE03GroundMission,E03_GROUND_CONTEXT_ROWS} from '../quality/e03-ground-context.mjs';
// E02 scoped gallery and Nikon optical quality v1
import {usesFullCityRing,cityRingFile,cityRingRows} from './authored-city-ring.mjs';
// GeoLab E02 ground quality scope
import {observeE02GroundMission,E02_GROUND_CONTEXT_ROWS} from '../quality/e02-ground-context.mjs';
// E01 scoped material and contact quality v1
// GeoLab E01 ground quality scope
import {observeE01GroundMission,E01_GROUND_CONTEXT_ROWS} from '../quality/e01-ground-context.mjs';
/* Standalone playable mission shell for GeoLab №3 E01, №4 E02, №5 E03.
 *
 * Hosts:
 *   - Exterior WebGL2 view reusing renderer-final.mjs + exported real Focus 6+ / Nikon Nivo
 *     articulated GLBs synced live with telescope angles.
 *   - Live iframe of genuine production focus-6plus-ec.html / nikon-nivo-ec.html with shared
 *     3D optical world (zero flat backdrop, zero auto-aim, zero focus cheat).
 *   - Foreman SMS + «Задание» modal with station/landmark diagram (no answer spoilers!).
 *   - Field journal, E03 live partner controller + calculator helper, and strict grader.
 *   - Never writes to career-core or active career progress!
 */
import { createPreviewViewer } from '../../early-career/modules/viewer-core.mjs';
import { mountE01Field } from './e01-field.mjs';
import { mountE02Field } from './e02-field.mjs';
import { mountE03Field } from './e03-field.mjs';
import { MISSION_SPECS, INSTRUMENT_HI } from './mission-specs.mjs';
import {
  createMissionState,
  recordObservation,
  recordRejection,
  movePartner,
  setPartnerLocal,
  placeWitnessStake,
  e03LineCoords,
  gradeE01,
  gradeE02,
  gradeE03,
  parseRuNum,
} from './mission-engine.mjs';

// E01_EPOCH_SHELL_V2
import {E01_BEFORE_ASSET,E01_AFTER_ASSET,E01_BEFORE_PIN,E01_AFTER_PIN,
  E01_NODES,E01PhysicalAssets,activeE01Asset,beginE01Repeat,serializeE01,validateCompletedE01,recordE01Transfer} from './e01-epoch.mjs';
import {openE01Store} from './e01-epoch-store.mjs';

// E02_MEASURED_SHELL_V1
import {openE02Store} from './e02-store.mjs';
import {mountE02Flow} from './e02-flow.mjs';
// E03_MEASURED_SHELL_V1
import {openE03Store} from './e03-store.mjs';
import {mountE03Flow,readPartnerMove} from './e03-flow.mjs';
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildDiagramSvg(spec) {
  const d = spec.diagram;
  const pts = d.points.map(p =>
    `<g><circle cx="${p.x}" cy="${p.y}" r="6" fill="${p.color}"/><text x="${p.x + 10}" y="${p.y + 4}" fill="#dbe6ee" font-size="11" font-family="Segoe UI,system-ui">${esc(p.id)}</text></g>`
  ).join('');
  const st = d.station;
  return `<svg viewBox="0 0 320 190" role="img" aria-label="${esc(d.label)}">
    <rect width="320" height="190" fill="#091119"/>
    <text x="12" y="18" fill="#8fa7b8" font-size="10">${esc(d.label)}</text>
    <g><circle cx="${st.x}" cy="${st.y}" r="8" fill="none" stroke="#63e3cd" stroke-width="2"/>
    <circle cx="${st.x}" cy="${st.y}" r="3" fill="#63e3cd"/>
    <text x="${st.x + 11}" y="${st.y + 4}" fill="#63e3cd" font-size="11" font-weight="700">${esc(st.id)}</text></g>
    ${pts}
  </svg>`;
}

export async function mountPlayableMission(host, missionId, { root = new URL('../', location.href), careerProject = null, onAccepted = null, mode = null } = {}) {
  const spec = MISSION_SPECS[missionId];
  if (!spec) throw new Error(`Unknown mission ${missionId}`);

  // Fetch exact exported optical axis height from instrument-export-audit.json (if present)
  let hi = INSTRUMENT_HI[spec.instrumentPrefix] || 1.50;
  try {
    const audit = await (await fetch(new URL('ec/instrument-export-audit.json', root))).json();
    const entry = audit?.instruments?.[spec.instrumentPrefix];
    if (entry?.opticalAxisHi_m) hi = entry.opticalAxisHi_m;
  } catch {}

  const state = createMissionState(missionId);
  const e03Project=missionId==='E03'?(careerProject??new URLSearchParams(location.search).get('careerProject')):null;
  const e03Store=missionId==='E03'?openE03Store(localStorage,e03Project):null;
  if(e03Store){const saved=e03Store.load();if(saved)Object.assign(state,saved)}
  let e03Flow=null;
  const e02Project=missionId==='E02'?(careerProject??new URLSearchParams(location.search).get('careerProject')):null;
  const e02Store=missionId==='E02'?openE02Store(localStorage,e02Project):null;
  if(e02Store){const saved=e02Store.load();if(saved)Object.assign(state,saved)}
  let e02Flow=null;
  const e01Project = missionId === 'E01' ? (careerProject ?? new URLSearchParams(location.search).get('careerProject')) : null;
  const e01Store = missionId === 'E01' ? openE01Store(localStorage,e01Project) : null;
  if (e01Store) {
    const saved=e01Store.load();
    if(saved) Object.assign(state,saved);
  }
  // E01_TRANSFER_SHELL_V1
  let linkedJobReady=false;
  // E01_CAREER_ACK_V1
  let epochToken = null, epochAck = false, tokenSequence = 0, acceptedEventSent = false;
  let careerConfirmed = false, careerCommitInFlight = null;
  const physicalAssets = () => e01Store ? E01PhysicalAssets(state,spec.assets) : spec.assets;
  const snapshot = () => e01Store ? serializeE01(state) : null;
  const persist = old => {
    if(!e01Store)return true;
    try{e01Store.save(state);return true;}
    catch(error){if(old)Object.assign(state,old);throw error;}
  };
  const showCareerCommit = (status,error=null) => {
    if(!e01Project)return;
    const out=host.querySelector('#ecmGradeOut');
    const epochStatus=host.querySelector('#ecmEpochStatus');
    if(!out)return;
    const local='<b>Обе серии E01 проверены и сохранены в журнале.</b><br>';
    if(status==='confirmed'){
      out.innerHTML='<div class="ecm-pass-banner">'+local+'Карьера подтвердила приёмку.</div>';
      if(epochStatus)epochStatus.textContent='Две серии приняты, журнал и карьера сохранены.';
    }else if(status==='pending'){
      out.innerHTML='<div class="ecm-pass-banner">'+local+'Подтверждаем запись в карьере…</div>';
      if(epochStatus)epochStatus.textContent='Локальный отчёт сохранён. Ожидается подтверждение карьеры.';
    }else{
      out.innerHTML='<div class="ecm-reject-banner">'+local+'Карьера пока не подтвердила запись.'+
        (error?'<br>'+esc(error.message||String(error)):'')+'<br><button class="ecm-btn primary" id="ecmCareerRetry">Повторить сохранение в карьере</button></div>';
      host.querySelector('#ecmCareerRetry').onclick=()=>publishAccepted();
      if(epochStatus)epochStatus.textContent='Локальный отчёт сохранён. Запись в карьере ещё не подтверждена.';
    }
  };
  const publishAccepted = () => {
    if(!e01Store||!validateCompletedE01(snapshot()))return Promise.resolve(false);
    if(careerConfirmed)return Promise.resolve(true);
    if(careerCommitInFlight)return careerCommitInFlight;
    const detail={projectId:e01Project,missionId:'E01',state:snapshot()};
    const sendEvent=()=>{
      if(acceptedEventSent)return;
      acceptedEventSent=true;
      window.dispatchEvent(new CustomEvent('ec:career-accepted',{detail}));
      if(window.parent!==window&&e01Project)window.parent.postMessage({type:'ec:career-accepted',...detail},location.origin);
    };
    careerCommitInFlight=Promise.resolve().then(async()=>{
      if(e01Project)showCareerCommit('pending');
      try{
        if(e01Project&&typeof onAccepted!=='function'){
          sendEvent();showCareerCommit('failed',Error('Не подключён обработчик подтверждения карьеры.'));return false;
        }
        if(typeof onAccepted==='function'){
          const ack=await onAccepted(detail);
          // The production adapter's Promise<void> means success if it resolves.
          // Explicit failure or rejected Promise is not confirmation.
          if(ack===false||ack?.ok===false||ack?.accepted===false||ack?.passed===false)
            throw Error(ack?.reason||ack?.error||'Карьера не приняла завершённый отчёт.');
        }
        careerConfirmed=true;
        sendEvent();
        if(e01Project)showCareerCommit('confirmed');
        return true;
      }catch(error){showCareerCommit('failed',error);return false;}
    }).finally(()=>{careerCommitInFlight=null;});
    return careerCommitInFlight;
  };
  let activeMode = 'overview'; // 'overview' | 'instrument'
  let occluderOn = Boolean(state.e02?.occlusion.on);
  let lastRejection = null;
  let lastGrade = null;
  let iframeReady = false;
  let lastPartnerObsId = null;

  host.innerHTML = `
  <div class="ecm-root" aria-busy="true">
    <header class="ecm-topbar">
      <div class="ecm-group">
        ${(e01Project||e02Project||e03Project) ? '' : '<a class="ecm-btn" href="index.html">← №3–5</a>'}
        <span class="ecm-badge">№${spec.number} · ${spec.code}</span>
        <span class="ecm-title">${esc(spec.shortTitle)} · ${esc(spec.instrument)}</span>
      </div>
      <div class="ecm-group">
        <div id="ecmStationBtns" class="ecm-group"></div>
        ${missionId === 'E02' ? '<button class="ecm-btn warn" id="ecmBtnOcc" disabled>Помеха на полосе: выкл</button>' : ''}
        <button class="ecm-btn active" id="ecmBtnOverview" disabled>Обзор 3D</button>
        <button class="ecm-btn" id="ecmBtnInst" disabled>Прибор</button>
        <button class="ecm-btn" id="ecmBtnOrder" disabled>Задание от прораба</button>
      </div>
    </header>
    <div class="ecm-step-bar" id="ecmStepBar" role="status" aria-live="polite" hidden>
      <span class="ecm-step-pill" id="ecmStepPill"></span>
      <span id="ecmStepText"></span>
    </div>
    <div class="ecm-main">
      <div class="ecm-stage mode-overview" id="ecmStage">
        <canvas id="ecmWorldCanvas"></canvas>
        <div class="ecm-stats-chip" id="ecmStats" role="status">Загрузка площадки…</div>
        <div class="ecm-sms-float" id="ecmSms">
          <div class="ecm-sms-head"><span>● ${esc(spec.sms.sender)} · SMS</span><span>${esc(spec.sms.time)}</span></div>
          <div class="ecm-sms-text">${esc(spec.sms.text)}</div>
          <div class="ecm-group">
            <button class="ecm-btn active" id="ecmSmsOrder">Задание от прораба</button>
            <button class="ecm-btn primary" id="ecmSmsGoInst">Открыть ${esc(spec.instrument)}</button>
            <button class="ecm-btn" id="ecmSmsCloseInst">Крупно прибор</button>
          </div>
        </div>
        <iframe id="ecmInstFrame" title="${esc(spec.instrument)}"></iframe>
      </div>
      <aside class="ecm-sidebar">
        <nav class="ecm-tabs">
          <button class="active" data-tab="journal">Измерения (<span id="ecmObsCount">0</span>)</button>
          ${missionId === 'E03' ? '<button data-tab="partner">Напарник</button>' : ''}
          <button data-tab="submit">Сдача</button>
        </nav>
        <section class="ecm-panel active" id="tab-journal">
          <div id="ecmRejectBox"></div>
          ${missionId === 'E01' ? '<div class="ecm-card" id="ecmEpochStatus" role="status"></div><button class="ecm-btn primary" id="ecmNextEpoch" hidden>Следующая смена · контроль после перестановки</button><div class="ecm-card" id="ecmTransferStatus" hidden role="status"></div><button class="ecm-btn primary" id="ecmTransferOpen" hidden>Открыть FOCUS · обмен данными</button>' : ''}
          <div class="ecm-card">
            <h4>Зафиксированные измерения · ${spec.code}</h4>
            <div style="font-size:11.5px;color:#9db2c2;margin-bottom:6px">
              Режим ЭДМ: <b>${spec.edmRequired === 'NP' ? 'MSR2 (безотраж.)' : 'MSR1 (призма)'}</b> ·
              hi = ${hi.toFixed(3)} м ·
              Станция: <b id="ecmActiveStLabel">ST1</b>
            </div>
            <div class="ecm-log-list" id="ecmLogList"><div class="ecm-empty">Измерений пока нет. Откройте прибор, настройте резкость и нажмите ${spec.edmRequired === 'NP' ? 'MSR2' : 'MSR1'}.</div></div>
          </div>
        </section>
        ${missionId === 'E03' ? `
        <section class="ecm-panel" id="tab-partner">
          <div class="ecm-card">
            <h4>Калькулятор параллельной линии (A→B)</h4>
            <p style="font-size:11px;color:#9db2c2;margin:0 0 6px">Введите пикет и подписанное смещение (плюс = влево от A→B, минус = вправо). Ответы не подставляются.</p>
            <div class="ecm-grid2">
              <div class="ecm-field"><label>Пикет s (м)</label><input id="calcPk" placeholder="например 10"></div>
              <div class="ecm-field"><label>Смещение (м)</label><input id="calcOff" placeholder="например 2"></div>
            </div>
            <button class="ecm-btn" id="btnCalc">Вычислить (u, v)</button>
            <div id="calcOut" style="font-size:12px;color:#63e3cd;margin-top:6px;font-variant-numeric:tabular-nums"></div>
          </div>
          <div class="ecm-card">
            <h4>Команды напарнику с вехой</h4>
            <div style="font-size:12px;margin-bottom:6px;font-variant-numeric:tabular-nums">Веха (u, v): <b id="ecmPartnerPos">2,000; 8,000</b></div>
            <div class="ecm-grid3" style="margin-bottom:6px">
              <button class="ecm-btn" data-mv="-1,0">← u−1</button>
              <button class="ecm-btn" data-mv="0,1">↑ v+1</button>
              <button class="ecm-btn" data-mv="1,0">→ u+1</button>
              <button class="ecm-btn" data-mv="-0.2,0">u−0,2</button>
              <button class="ecm-btn" data-mv="0,-1">↓ v−1</button>
              <button class="ecm-btn" data-mv="0.2,0">u+0,2</button>
            </div>
            <div class="ecm-grid2">
              <div class="ecm-field"><label>Δu (м)</label><input id="mvDu" placeholder="0"></div>
              <div class="ecm-field"><label>Δv (м)</label><input id="mvDv" placeholder="0"></div>
            </div>
            <button class="ecm-btn" id="btnMoveRel">Сместить веху</button>
            <div id="ecmMoveStatus" role="status" aria-live="polite"></div>
          </div>
          <div class="ecm-card">
            <h4>Закрепить выносную риску</h4>
            <div class="ecm-field"><label>Слот выноски</label>
              <select id="stkSlot"><option value="W1">W1 (PK10)</option><option value="W2">W2 (PK15)</option></select>
            </div>
            <div class="ecm-field"><label>Подпись направления и расстояния</label>
              <input id="stkMark" placeholder="пример: 1,000 м вправо к линии ограды">
            </div>
            <button class="ecm-btn primary" id="btnPlaceStake">Закрепить по последнему MSR1 вехи</button>
            <div id="stkStatus" style="font-size:11.5px;margin-top:6px;color:#a9bfce"></div>
          </div>
        </section>` : ''}
        <section class="ecm-panel" id="tab-submit">
          <div class="ecm-card">
            <h4>Сдача результата · ${spec.code}</h4>
            <div id="ecmSubmitFields"></div>
            <button class="ecm-btn primary" id="ecmBtnSubmit" style="width:100%;margin-top:4px">Проверить и сдать</button>
            <div id="ecmGradeOut"></div>
          </div>
        </section>
      </aside>
    </div>
  </div>
  <dialog class="ecm-dialog" id="ecmOrderDlg" aria-label="Задание от прораба">
    <header><b>${esc(spec.sms.sender)} · Задание №${spec.number} ${spec.code}</b><button class="ecm-btn" id="ecmCloseOrder">Закрыть</button></header>
    <h2>${esc(spec.title)}</h2>
    <p>${esc(spec.brief.why)}</p>
    ${buildDiagramSvg(spec)}
    <h3>Порядок работы</h3>
    <ol>${spec.brief.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <h3>Приёмка</h3>
    <p>${esc(spec.brief.rule)}</p>
  </dialog>
  `;

  // Populate submission fields (STRICTLY EMPTY — never pre-filled!)
  const subEl = host.querySelector('#ecmSubmitFields');
  if (missionId === 'E01') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Чистая ширина на u = 0 м (м)</label><input id="subW0" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Чистая ширина на u = 2 м (м)</label><input id="subW2" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Минимальная ширина (м)</label><input id="subMin" placeholder="минимум"></div>
      <div class="ecm-field"><label>Дефицит относительно 7,000 м (мм)</label><input id="subDef" placeholder="мм"></div>
      <div class="ecm-field"><label>Заключение по 7,000 м</label><select id="subVerdict"><option value="">— выберите —</option><option>Проходит</option><option>Не проходит</option></select></div>`;
  } else if (missionId === 'E02') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Просвет левой полосы (м)</label><input id="subL" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Просвет правой полосы (м)</label><input id="subR" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Минимальный просвет (м)</label><input id="subMin" placeholder="минимум"></div>
      <div class="ecm-field"><label>Дефицит относительно 4,450 м (мм)</label><input id="subDef" placeholder="мм"></div>
      <div class="ecm-field"><label>Заключение по 4,450 м</label><select id="subVerdict"><option value="">— выберите —</option><option>Проходит</option><option>Не проходит</option></select></div>`;
  } else {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Контрольное расстояние W1–W2 с ST2 (м)</label><input id="subSpan" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Суммарное отстояние от базы A→B (м)</label><input id="subOff" placeholder="м"></div>
      <div class="ecm-field"><label>Сторона выноски от хода A→B</label><select id="subSide"><option value="">— выберите —</option><option>влево</option><option>вправо</option></select></div>`;
  }

  // ---- Exterior WebGL2 Scene ----
  const canvas = host.querySelector('#ecmWorldCanvas');
  const viewer = await createPreviewViewer(canvas, { root, shift: 'day' });
  observeE01GroundMission(missionId);
  observeE02GroundMission(missionId);
  observeE03GroundMission(missionId);
  await viewer.initEnvironment();
  if(missionId==="E01")viewer.renderer.setLocalShadowFocus([-64.5,-26,1]);
  if(missionId==="E02")viewer.renderer.setLocalShadowFocus([-64,-10.5,2.4]);
  if(missionId==="E03")viewer.renderer.setLocalShadowFocus([-50,6,1.2]);
  await viewer.addInstance({ id: 'ground-bare', file: 'early-career/terrain-bare-stage5-material.glb', position: [0, 0, 0] });
  await viewer.addInstance({ id: 'ground-detail', file: 'early-career/native-stage5-water-grass-organic.glb', position: [0, 0, 0] });
  if(missionId==='E01')for(const row of E01_GROUND_CONTEXT_ROWS)await viewer.addInstance(row);
  if(missionId==='E02')for(const row of E02_GROUND_CONTEXT_ROWS)await viewer.addInstance(row);
  if(missionId==='E03')for(const row of E03_GROUND_CONTEXT_ROWS)await viewer.addInstance(row);
  // Both frozen physical variants must be present and match the original/revised mesh pins.
  // Never award a relocation against a decorative-only update or a missing asset.
  if(e01Store){
    for(const [id,pin] of [[E01_BEFORE_ASSET,E01_BEFORE_PIN],[E01_AFTER_ASSET,E01_AFTER_PIN]]){
      const asset=spec.assets.find(a=>a.id===id);
      if(!asset||!asset.raycastable)throw Error('Не найдена физическая геометрия E01: '+id);
      const response=await fetch(new URL(asset.file,root));
      if(!response.ok)throw Error('Ошибка загрузки геометрии E01: '+id);
      if(!crypto.subtle)throw Error('Для проверки геометрии E01 откройте защищённый или локальный адрес.');
      const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
      if(digest!==pin)throw Error('Не совпадает проверенная геометрия E01: '+id);
    }
  }
  if(e03Store){
    const pins={
      'kits/kit-e03-playable-optical.glb':'6733cda2dd2d67c4ed98e904810d140aec361275e52ff3fd64e87220389a1747',
      'kits/kit-e03-prism-optical.glb':'fef227a917a30eb6d8a1e460e6acd2d7efcba1bfdc005721a7fb25d53c43fffd',
      'kits/kit-e03-stake-optical.glb':'188f21046eefb97cc3496427d87cf9565e8c731d383d2aa167263ad9cb1c3305'};
    for(const [f,pin] of Object.entries(pins)){
      const rsp=await fetch(new URL(f,root));if(!rsp.ok||!crypto.subtle)throw Error('Не найдена проверенная физическая геометрия E03: '+f);
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await rsp.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
      if(hash!==pin)throw Error('Не совпадает оптическая геометрия E03: '+f);
    }
  }
  for (const a of physicalAssets()) {
    await viewer.addInstance({
      id: a.id,
      file: a.file,
      position: a.positionENU || [0, 0, 0],
      visible: a.visible !== false,
      visualOnly: !a.raycastable,
    });
  }
  const st0 = spec.stations.ST1;
  await viewer.addInstance({
    id: 'ext-instrument',
    file: spec.instrumentGlb,
    position: st0.enu,
    rotation: [0, 0, 0],
    visualOnly: true,
  });
  // E02_FULL_AUTHORED_CITY_V1: full author placements and original per-object culling.
  // E01_FULL_AUTHORED_CITY v2 preserved; no arbitrary horizon-sector truncation.
  try {
    const city = await (await fetch(new URL(cityRingFile(missionId),root))).json();
    for (const cn of cityRingRows(city,missionId,72)) {
      try {
        await viewer.addInstance({ id: cn.id, file: cn.file, position: cn.position, rotation: cn.rotation, scale: cn.scale, macroOnly: Boolean(cn.macroOnly), cityKind: cn.cityKind || 'building' });
      } catch(e) {if(usesFullCityRing(missionId))throw e;}
    }
  } catch(e) {if(usesFullCityRing(missionId))throw e;}
  viewer.setCamera(spec.overviewCam.position, spec.overviewCam.target, spec.overviewCam.fov);
  // E01_ORBIT_COALESCE_V1
  viewer.attachOrbitControls({coalesce:usesFullCityRing(missionId)});
  viewer.renderNow({ forceShadow: true });

  const updateStatsChip = () => {
    const s = viewer.getStats();
    host.querySelector('#ecmStats').textContent = `${s.triangles.toLocaleString('ru')} треуг. · ${s.drawCalls} dc · p50 ${s.p50Ms} мс`;
  };
  updateStatsChip();

  // ---- Iframe Bridge ----
  const frame = host.querySelector('#ecmInstFrame');
  const stage = host.querySelector('#ecmStage');
  const orderDlg = host.querySelector('#ecmOrderDlg');

  const postToInst = (msg) => {
    if (frame.contentWindow) frame.contentWindow.postMessage(msg, location.origin);
  };

  const sendNativeJob = () => {
    if(!e01Store||!epochAck)return;
    linkedJobReady=false;
    postToInst({type:'ec:e01-job-sync',epoch:state.e01.epoch,epochToken,state:snapshot()});
  };
  const syncDynamicObjects = () => {
    if (missionId === 'E02') {
      if(e02Flow)occluderOn=e02Flow.occlusion(occluderOn);
      viewer.setVisible('e02-occluder', occluderOn);
    }
    if (missionId === 'E03') {
      const pENU = [spec.originENU[0] + state.partnerLocal[0], spec.originENU[1] + state.partnerLocal[1], 0];
      viewer.updateTransform('e03-prism', { position: pENU });
      // E03 optical transforms are acknowledged together by the strict flow snapshot.
      const pLbl = host.querySelector('#ecmPartnerPos');
      if (pLbl) pLbl.textContent = `${state.partnerLocal[0].toFixed(3).replace('.', ',')}; ${state.partnerLocal[1].toFixed(3).replace('.', ',')}`;
      for (const slot of ['W1', 'W2']) {
        const s = state.stakes[slot];
        const aid = `e03-stake-${slot.toLowerCase()}`;
        if (s) {
          const enu = [spec.originENU[0] + s.u, spec.originENU[1] + s.v, 0];
          viewer.updateTransform(aid, { position: enu });
          viewer.setVisible(aid, true);
        }else viewer.setVisible(aid,false);
      }
    }
    viewer.renderNow({ forceShadow: true });
  };

  const sendInit = () => {
    const st = spec.stations[state.stationId];
    if(e01Store){epochAck=false;linkedJobReady=false;epochToken=Date.now().toString(36)+'-'+(++tokenSequence)+'-'+Math.random().toString(36).slice(2);}
    postToInst({
      type: 'ec:init',
      missionId,
      originENU: spec.originENU,
      stationId: state.stationId,
      stationENU: [st.enu[0], st.enu[1], hi],
      defaultAz: st.defaultAz,
      defaultElev: st.defaultElev,
      datumH0: spec.datumH0,
      edmRequired: spec.edmRequired,
      assets: e02Store?spec.assets.map(a=>a.id==='e02-occluder'?{...a,visible:state.e02.occlusion.on}:a):physicalAssets(),
      ...(e02Flow?e02Flow.initMeta():{}),
      ...(e03Flow?e03Flow.initMeta():{}),
      ...(e01Store?{epoch:state.e01.epoch,epochToken,activeAssetId:activeE01Asset(state)}:{}),
    });
    syncDynamicObjects();
  };

  const renderEpochPhase = () => {
    if(!e01Store)return;
    const e=state.e01, n=state.observations.filter(o=>o.epoch===e.epoch).length;
    const btn=host.querySelector('#ecmNextEpoch');
    btn.hidden=e.phase!=='await-logistics';
    btn.style.display=btn.hidden?'none':'';
    host.querySelector('#ecmBtnSubmit').disabled=['await-logistics','await-transfer','accepted'].includes(e.phase);
    const transferBox=host.querySelector('#ecmTransferStatus'),transferOpen=host.querySelector('#ecmTransferOpen');
    transferBox.hidden=transferOpen.hidden=e.phase!=='await-transfer';
    transferBox.style.display=transferOpen.style.display=transferBox.hidden?'none':'';
    if(e.phase==='await-transfer'){
      transferBox.innerHTML='<b>Передача данных FOCUS (учебный формат nf1)</b><br>'+
        (linkedJobReady?'Связанный рабочий проект E01_FIELD сохранён.':'Проверяем связанный рабочий проект…')+
        '<br>Откройте FOCUS: «К прибору» → «Изучить прибор» → ракурс USB. Откройте крышку и вставьте флешку. Снова «Измерения»: МЕНЮ → USB пам → Эксп.проект. Затем Имп.проект, выберите тот же сохранённый E01_FIELD.json и подтвердите отдельный тестовый проект.'+
        '<br>Выгрузка: '+(e.transfer.export?'проверена ✓':'ожидается')+' · Обратный импорт: '+(e.transfer.import?'проверен ✓':'ожидается')+'.';
    }
    const phaseText=e.phase==='before'?'Серия ДО · исходные ограничения':
      e.phase==='await-logistics'?'Исходный отчёт принят. Проезд закрыт, логист устраняет выступ.':
      e.phase==='after'?'Серия ПОСЛЕ · ограждение переставлено. Все четыре кромки снять заново.':
      e.phase==='await-transfer'?'Обе серии приняты локально. Требуется передача данных FOCUS.':
      (e01Project&&!careerConfirmed?'Две серии проверены, обе сохранены локально.':'Две серии проверены, обе сохранены. Задание принято.');
    host.querySelector('#ecmEpochStatus').textContent=phaseText+' · наблюдений в текущей серии: '+n;
    if(['await-logistics','after','await-transfer','accepted'].includes(e.phase)){
      host.querySelector('.ecm-sms-text').textContent=e.phase==='await-logistics'?
        'Логисту передано подтверждение. До повторного контроля подход закрыт. Начните следующую смену после перестановки планки.':
        e.phase==='after'?'Логист: планку переставили. Повторите обе пары внутренних кромок; исходные замеры не использовать вместо новых.':
        e.phase==='await-transfer'?'Прораб: измерения приняты. Сохраните рабочий проект FOCUS, выгрузите и восстановите в отдельный тестовый проект.':
        (e01Project&&!careerConfirmed?'Оба журнала сохранены. Ожидается подтверждение записи в карьере.':'Прораб: оба журнала и повторный контроль приняты. Работу по заданию завершили.');
    }
  };
  const renderJournal = () => {
    renderEpochPhase();
    host.querySelector('#ecmObsCount').textContent = String(state.observations.length);
    host.querySelector('#ecmActiveStLabel').textContent = state.stationId;
    const stepBar = host.querySelector('#ecmStepBar');
    if (stepBar) {
      const lvl = mode || window.guideMode || 'training';
      const cnt = state.observations.length;
      const edm = spec.edmRequired === 'NP' ? 'MSR2 (безотраж.)' : 'MSR1 (призма)';
      let pill = `${spec.code} · ${state.stationId}`;
      let txt = '';
      if (lvl === 'pro') {
        txt = `${spec.shortTitle} · ${spec.instrument}`;
      } else if (lvl === 'practice') {
        txt = `Станция ${state.stationId} · замеров: ${cnt} · режим ${edm}.`;
      } else if (missionId === 'E01' && state.e01) {
        const {epoch,phase}=state.e01;
        const seen=new Set(state.observations.filter(o=>o.epoch===epoch).map(o=>o.nodeName));
        const todo=E01_NODES.filter(node=>!seen.has(node));
        pill = 'Серия '+(epoch==='after'?'ПОСЛЕ':'ДО')+' · '+(4-todo.length)+'/4';
        if(phase==='await-logistics')txt='Первая серия принята. Начните следующую смену и заново снимите кромки после переноса ограждения.';
        else if(phase==='await-transfer')txt='Обе серии приняты. Подключите USB к FOCUS. В меню USB выберите «Эксп.проект», затем «Имп.проект» для проверки файла.';
        else if(phase==='accepted')txt='Проект проверен и принят.';
        else if(!todo.length)txt='В «Сдаче» укажите ширину каждого сечения (v справа минус v слева), минимум и дефицит до 7 м в миллиметрах.';
        else txt=(cnt===0?'Если проект не открыт, MENU → Проекты. ':'')+(spec.nodeLabels[todo[0]]||'Кромка ворот')+' · наведитесь, подстройте резкость и нажмите MSR2. После отказа нажмите ESC.';
      } else if (missionId==='E02'&&state.e02?.phase==='await-transfer') {
        txt='Расчёт принят. Подключите USB к Nikon и выгрузите проект. Затем импортируйте этот же файл для проверки.';
      } else if (missionId==='E03'&&state.e03?.phase==='place-w1-w2') {
        txt='Вкладка «Напарник» → выберите риску и задайте смещение вехи. После перемещения нужен новый замер MSR1.';
      } else if (missionId==='E03'&&state.e03?.phase==='st2-check') {
        txt='На ST2 заново измерьте обе закреплённые риски. Уточняйте наведение прямо в окуляре.';
      } else if (missionId==='E03'&&state.e03?.phase==='report-ready') {
        txt='Во вкладке «Сдача» укажите расстояние по свежим наблюдениям ST2 и суммарное смещение от базы.';
      } else if (cnt === 0) {
        pill = `Шаг 1 · ${state.stationId}`;
        txt = `Если проект ещё не открыт, MENU → Проекты. Наведитесь на первую цель, подстройте резкость и нажмите ${spec.edmRequired === 'NP' ? 'MSR2' : 'MSR1'}.`;
      } else {
        pill = `${state.stationId} · замеров: ${cnt}`;
        txt = `Продолжите съёмку точек задания (${edm}). После завершения перейдите во вкладку «Сдача».`;
      }
      stepBar.classList.toggle('is-mode-practice', lvl === 'practice');
      stepBar.classList.toggle('is-mode-pro', lvl === 'pro');
      host.querySelector('#ecmStepPill').textContent = pill;
      host.querySelector('#ecmStepText').textContent = txt;
      stepBar.hidden = false;
    }
    const rej = host.querySelector('#ecmRejectBox');
    rej.innerHTML = lastRejection
      ? `<div class="ecm-reject-banner"><b>Отклонено:</b> ${esc(lastRejection.reason)}</div>`
      : '';
    if(e01Store&&state.rejected.length)rej.innerHTML += '<details><summary>Отклонённых попыток: '+state.rejected.length+'</summary>'+
      state.rejected.slice().reverse().map(x=>'<div>'+esc(x.epoch==='after'?'ПОСЛЕ':'ДО')+' · '+esc(x.reason)+(x.rawObservation?.nodeName?' · '+esc(x.rawObservation.nodeName):'')+'</div>').join('')+'</details>';
    const list = host.querySelector('#ecmLogList');
    if (!state.observations.length) {
      list.innerHTML = `<div class="ecm-empty">Измерений пока нет.</div>`;
      return;
    }
    list.innerHTML = [...state.observations].reverse().map(o => {
      const lbl = spec.nodeLabels[o.nodeName] || o.nodeName || 'Поверхность';
      const cls = o.kind === 'wrong' || o.kind === 'occluder' ? 'ecm-obs wrong' : 'ecm-obs';
      const hAbs = o.enu ? (spec.datumH0 + o.enu[2]).toFixed(3) : '—';
      const loc = o.local ? `u=${o.local[0].toFixed(3)} · v=${o.local[1].toFixed(3)} · H=${hAbs}` : '';
      return `<div class="${cls}">
        <strong>${esc(o.id)} [${e01Store?(o.epoch==='after'?'ПОСЛЕ':'ДО')+' · ':''}${esc(o.stationId)}] · ${esc(lbl)}</strong>
        <small>${loc}</small>
        <small>SD=${o.distance?.toFixed(3) ?? '—'} м · ГК=${o.haDeg?.toFixed(2) ?? '—'}° · ${esc(o.edmMode)} · ${o.focused ? 'резкость ОК' : 'размыто'}</small>
      </div>`;
    }).join('');
  };

  const setMode = (mode) => {
    activeMode = mode;
    stage.classList.toggle('mode-overview', mode === 'overview');
    stage.classList.toggle('mode-instrument', mode === 'instrument');
    host.querySelector('#ecmBtnOverview').classList.toggle('active', mode === 'overview');
    host.querySelector('#ecmBtnInst').classList.toggle('active', mode === 'instrument');
    if (mode === 'instrument' && !frame.src) {
      const instrumentURL=new URL(spec.instrumentPage,root);
      if(e01Store)instrumentURL.searchParams.set('ecCareerProject',e01Project||'standalone');
      if(e02Store)instrumentURL.searchParams.set('ecCareerProject',e02Project||'standalone');
      if(e03Store)instrumentURL.searchParams.set('ecCareerProject',e03Project||'standalone');
      frame.src=instrumentURL.href;
    }
    if (mode === 'overview') {
      viewer.renderNow({ forceShadow: true });
      updateStatsChip();
    }
  };

  const setStation = (stId) => {
    if(e03Flow)return e03Flow.station(stId);
    if (!spec.stations[stId]) return;
    state.stationId = stId;
    if (missionId === 'E03' && stId === 'ST2') {
      // Move partner off the hammered W2 stake so ST2 has an unobstructed sightline to W1 & W2
      setPartnerLocal(state, 2.0, 3.0);
    }
    const st = spec.stations[stId];
    viewer.updateTransform('ext-instrument', { position: st.enu });
    syncDynamicObjects();
    for (const b of host.querySelectorAll('[data-station]')) {
      b.classList.toggle('active', b.dataset.station === stId);
    }
    if (iframeReady) sendInit();
    renderJournal();
  };

  // Station selector buttons (for E03 ST1/ST2)
  const stBar = host.querySelector('#ecmStationBtns');
  if (Object.keys(spec.stations).length > 1) {
    for (const s of Object.values(spec.stations)) {
      const b = document.createElement('button');
      b.className = 'ecm-btn' + (s.id === 'ST1' ? ' active' : '');
      b.dataset.station = s.id;
      b.textContent = s.id;
      b.title = s.label;
      b.onclick = () => setStation(s.id);
      stBar.append(b);
    }
  }

  if(e02Store){
    e02Flow=mountE02Flow({host,state,store:e02Store,projectId:e02Project,onAccepted,frame,postToInst,renderJournal,setMode,
      onReady:()=>{iframeReady=true;sendInit()},spec});
    viewer.setVisible('e02-occluder',occluderOn);
    viewer.renderNow({forceShadow:true});
  }
  if(e03Store){
    e03Flow=mountE03Flow({host,state,store:e03Store,projectId:e03Project,onAccepted,frame,postToInst,renderJournal,setMode,
      onReady:()=>{iframeReady=true;sendInit()},spec,hi,
      applyExterior:()=>{
        const station=spec.stations[state.stationId];
        viewer.updateTransform('ext-instrument',{position:station.enu});
        syncDynamicObjects();
      }});
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('ec:')) return;
    if(e03Flow){e03Flow.handle(e);return}
    if(e02Flow){e02Flow.handle(e);return}
    if(e01Store){
      if(e.source!==frame.contentWindow)return;
      if(e.data.type==='ec:ready'){
        if(e.data.missionId!=='E01')return;
        iframeReady=true;sendInit();return;
      }
      if(e.data.type==='ec:e01-ready'){
        if(e.data.epochToken===epochToken&&e.data.epoch===state.e01.epoch&&e.data.assetId===activeE01Asset(state)){epochAck=true;sendNativeJob();}
        return;
      }
      // Never accept a stale physical observation from the previous geometry or another iframe.
      if(!epochAck||e.data.epochToken!==epochToken||e.data.epoch!==state.e01.epoch)return;
      const old=snapshot();
      try{
        if(e.data.type==='ec:e01-job-ready'){
          linkedJobReady=e.data.ok===true;
          if(!linkedJobReady)lastRejection={reason:e.data.error||'Рабочий проект не подтверждён.'};
          renderJournal();return;
        }
        if(e.data.type==='ec:e01-transfer'){
          if(!linkedJobReady){lastRejection={reason:'Дождитесь сохранения связанного рабочего проекта.'};renderJournal();return;}
          const outcome=recordE01Transfer(state,e.data.kind,e.data.evidence);
          if(!outcome.ok){lastRejection={reason:outcome.reason};renderJournal();return;}
          persist(old);lastRejection=null;renderJournal();
          if(outcome.complete){
            lastGrade={passed:true,progressAwarded:1,errors:[],summary:'Обе серии и восстановленный рабочий проект проверены.'};
            host.querySelector('[data-tab="submit"]').click();
            if(e01Project)showCareerCommit('pending');
            else host.querySelector('#ecmGradeOut').innerHTML='<div class="ecm-pass-banner">Обе серии и обратный импорт приняты. <a class="ecm-btn" href="'+spec.brief.nextRoute+'">Далее</a></div>';
            void publishAccepted();
          }
          return;
        }
        if(e.data.type==='ec:observation'){
          const rec=recordObservation(state,e.data.obs);
          lastRejection=rec?null:state.rejected.at(-1);
        }else if(e.data.type==='ec:shot-rejected'){
          lastRejection=recordRejection(state,e.data.reason,{...e.data.detail,epoch:state.e01.epoch});
        }else return;
        persist(old);
        if(e.data.type==='ec:observation'&&!lastRejection)sendNativeJob();
      }catch(error){lastRejection={reason:error.message};}
      renderJournal();return;
    }
    if (e.data.type === 'ec:ready') {
      iframeReady = true;
      sendInit();
    } else if (e.data.type === 'ec:observation') {
      lastRejection = null;
      const rec = recordObservation(state, e.data.obs);
      if (e.data.obs.nodeName === 'MEAS_PARTNER_PRISM') lastPartnerObsId = rec.id;
      renderJournal();
    } else if (e.data.type === 'ec:shot-rejected') {
      lastRejection = recordRejection(state, e.data.reason, e.data.detail || {});
      renderJournal();
    }
  });

  // E01 presentation only. Mode comes from verified career mount options.
  mountE01Field({host,missionId,spec,state,viewer,hi,root,mode:arguments[2]?.mode});
  mountE02Field({host,missionId,spec,state,viewer,root,mode:arguments[2]?.mode,isOccluded:()=>occluderOn});
  mountE03Field({host,missionId,spec,state,viewer,root,mode:arguments[2]?.mode});
  // UI event wiring
  host.querySelector('#ecmBtnOverview').onclick = () => setMode('overview');
  host.querySelector('#ecmBtnInst').onclick = () => setMode('instrument');
  host.querySelector('#ecmSmsGoInst').onclick = () => setMode('instrument');
  host.querySelector('#ecmSmsCloseInst').onclick = () => {
    viewer.setCamera(spec.closeCam.position, spec.closeCam.target, spec.closeCam.fov);
    viewer.renderNow({ forceShadow: true });
    updateStatsChip();
  };
  host.querySelector('#ecmBtnOrder').onclick = () => orderDlg.showModal();
  host.querySelector('#ecmSmsOrder').onclick = () => orderDlg.showModal();
  host.querySelector('#ecmCloseOrder').onclick = () => orderDlg.close();

  const occBtn = host.querySelector('#ecmBtnOcc');
  if (occBtn) {
    occBtn.textContent=`Помеха на полосе: ${occluderOn ? 'ВКЛ' : 'выкл'}`;occBtn.classList.toggle('active',occluderOn);
    occBtn.onclick = () => {
      occluderOn = !occluderOn;
      occBtn.textContent = `Помеха на полосе: ${occluderOn ? 'ВКЛ' : 'выкл'}`;
      occBtn.classList.toggle('active', occluderOn);
      syncDynamicObjects();
    };
  }

  // Tabs
  for (const tb of host.querySelectorAll('.ecm-tabs button')) {
    tb.onclick = () => {
      for (const b of host.querySelectorAll('.ecm-tabs button')) b.classList.toggle('active', b === tb);
      for (const p of host.querySelectorAll('.ecm-panel')) p.classList.toggle('active', p.id === `tab-${tb.dataset.tab}`);
    };
  }

  // E03 Partner & calculator controls
  if (missionId === 'E03') {
    host.querySelector('#btnCalc').onclick = () => {
      const s = parseRuNum(host.querySelector('#calcPk').value);
      const off = parseRuNum(host.querySelector('#calcOff').value);
      const out = host.querySelector('#calcOut');
      if (!Number.isFinite(s) || !Number.isFinite(off)) {
        out.textContent = 'Введите числовые значения пикета и смещения.';
        return;
      }
      const u = 0.6 * s - 0.8 * off;
      const v = 0.8 * s + 0.6 * off;
      out.textContent = `u = ${u.toFixed(3).replace('.', ',')} м;  v = ${v.toFixed(3).replace('.', ',')} м`;
    };
    for (const b of host.querySelectorAll('[data-mv]')) {
      b.onclick = () => {
        const [du, dv] = b.dataset.mv.split(',').map(Number);
        e03Flow.moveRelative(du,dv);
      };
    }
    host.querySelector('#btnMoveRel').onclick = () => {
      const status = host.querySelector('#ecmMoveStatus');
      const delta = readPartnerMove(host.querySelector('#mvDu').value,host.querySelector('#mvDv').value);
      if (!delta) {status.textContent='Веха не перемещена. Введите числовые Δu или Δv в метрах; пустая ось означает 0.';return;}
      const result=e03Flow.moveRelative(...delta);
      status.textContent=result.ok?'Веха: u = '+state.partnerLocal[0].toLocaleString('ru')+' м; v = '+state.partnerLocal[1].toLocaleString('ru')+' м.':result.reason;
    };
    host.querySelector('#btnPlaceStake').onclick = () => {
      const slot = host.querySelector('#stkSlot').value;
      const mark = host.querySelector('#stkMark').value;
      const status = host.querySelector('#stkStatus');
      const res = e03Flow.place(slot,mark);
      if (!res.ok) {
        status.textContent = res.reason;
        status.style.color = '#ffaba4';
        return;
      }
      status.textContent = `${slot} закреплена: (${res.stake.u.toFixed(3)}; ${res.stake.v.toFixed(3)}), слева +${res.stake.offsetLeft.toFixed(3)} м.`;
      status.style.color = '#63e3cd';
    };
  }

  const enterE01Repeat = () => {
    if(!e01Store||state.e01.phase!=='await-logistics')return;
    const old=snapshot();
    try{
      // Exterior and optical engine share the same actual two GLBs. Confirm both exterior
      // instances exist, switch visibility and commit the relocation; incoming new shots
      // are still blocked until the true optics world acknowledges the matching active asset.
      if(!viewer.renderer.getAssetTransform(E01_BEFORE_ASSET)||!viewer.renderer.getAssetTransform(E01_AFTER_ASSET))
        throw Error('Не загружены исходное и переставленное ограждения.');
      viewer.setVisible(E01_BEFORE_ASSET,false);
      viewer.setVisible(E01_AFTER_ASSET,true);
      viewer.renderNow({forceShadow:true});
      const repeat=beginE01Repeat(state,{actualAssetId:E01_AFTER_ASSET,actualAssetSHA256:E01_AFTER_PIN,beforeHidden:true,afterVisible:true});
      if(!repeat.ok)throw Error(repeat.reason);
      persist(old);
    }catch(error){
      Object.assign(state,old);viewer.setVisible(E01_BEFORE_ASSET,true);viewer.setVisible(E01_AFTER_ASSET,false);
      lastRejection={reason:error.message};renderJournal();return;
    }
    epochAck=false;
    for(const id of ['subW0','subW2','subMin','subDef','subVerdict'])host.querySelector('#'+id).value='';
    host.querySelector('#ecmGradeOut').textContent='';
    if(iframeReady)sendInit();
    setMode('overview');
    host.querySelector('[data-tab="journal"]').click();
    lastRejection=null;lastGrade=null;renderJournal();
  };
  if(e01Store){
    host.querySelector('#ecmNextEpoch').onclick=enterE01Repeat;
    host.querySelector('#ecmTransferOpen').onclick=()=>{setMode('instrument');if(epochAck)sendNativeJob();};
  }

  // Strict submission handler
  const submitSubmission = () => {
    const old=snapshot();
    let grade;
    if (missionId === 'E01') {
      grade = gradeE01(state, {
        widthU0: host.querySelector('#subW0').value,
        widthU2: host.querySelector('#subW2').value,
        minWidth: host.querySelector('#subMin').value,
        deficitMm: host.querySelector('#subDef').value,
        verdict: host.querySelector('#subVerdict').value,
      });
    } else if (missionId === 'E02') {
      return e02Flow.submitForm({
        leftClearance: host.querySelector('#subL').value,
        rightClearance: host.querySelector('#subR').value,
        minClearance: host.querySelector('#subMin').value,
        deficitMm: host.querySelector('#subDef').value,
        verdict: host.querySelector('#subVerdict').value,
      });
    } else {
      return e03Flow.submitForm({
        spanM: host.querySelector('#subSpan').value,
        offsetFromAB: host.querySelector('#subOff').value,
        side: host.querySelector('#subSide').value,
      });
    }
    if(e01Store){
      try{persist(old)}catch(error){grade={passed:false,errors:[error.message],summary:'Отчёт не сохранён; прогресс не начислен.'};}
      renderJournal();
    }
    lastGrade = grade;
    const out = host.querySelector('#ecmGradeOut');
    if(e01Store&&grade.initialAccepted&&!grade.passed){
      out.innerHTML='<div class="ecm-pass-banner"><b>Первичная серия принята. Задание продолжается.</b><br>'+esc(grade.summary)+'<br><button class="ecm-btn primary" id="ecmSubmitNextEpoch">Следующая смена · начать повторный контроль</button></div>';
      requestAnimationFrame(()=>out.scrollIntoView({block:'nearest'}));
      host.querySelector('#ecmSubmitNextEpoch').onclick=enterE01Repeat;
    }else if(e01Store&&grade.measurementsAccepted){
      out.innerHTML='<div class="ecm-pass-banner"><b>Обе серии измерений приняты. Остался обмен данными.</b><br>'+esc(grade.summary)+'<br><button class="ecm-btn primary" id="ecmSubmitTransfer">Рабочий проект и обратный импорт</button></div>';
      requestAnimationFrame(()=>out.scrollIntoView({block:'nearest'}));
      host.querySelector('#ecmSubmitTransfer').onclick=()=>{host.querySelector('[data-tab="journal"]').click();setMode('instrument');if(epochAck)sendNativeJob();};
      if(epochAck)sendNativeJob();
    }else if(e01Store&&e01Project&&grade.passed){
      // A valid local grade is not yet a career receipt. Wait for callback acknowledgement.
      showCareerCommit('pending');
      void publishAccepted();
    }else if (grade.passed) {
      out.innerHTML = `<div class="ecm-pass-banner"><b>✓ ЗАДАНИЕ ПРИНЯТО</b><br>${esc(grade.summary)}${e01Project?'':`<div style="margin-top:8px"><a class="ecm-btn active" href="${spec.brief.nextRoute}">${esc(spec.brief.nextLabel)}</a></div>`}</div>`;
      if(e01Store)publishAccepted();
    } else {
      out.innerHTML = `<div class="ecm-reject-banner" style="margin-top:10px"><b>✕ ОТКЛОНЕНО</b><br>${esc(grade.summary)}<ul style="margin:6px 0 0;padding-left:18px">${grade.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    }
    return grade;
  };
  host.querySelector('#ecmBtnSubmit').onclick = submitSubmission;
  if(e02Flow)e02Flow.resume();
  if(e03Flow)e03Flow.resume();
  if(e01Store){
    renderJournal();
    // Recover a final event even if the outer career adapter was interrupted after local commit.
    if(state.e01.phase==='accepted'){
      host.querySelector('#ecmGradeOut').textContent='Обе серии приняты и сохранены.';
      setTimeout(()=>{void publishAccepted();},0);
    }
  }

  // The initial HTML arrives before asynchronous scene assets and click handlers.
  // Never present a seemingly clickable instrument control during that interval.
  host.querySelector('.ecm-root').setAttribute('aria-busy','false');
  for(const id of ['ecmBtnOverview','ecmBtnInst','ecmBtnOrder','ecmBtnOcc']){
    const control=host.querySelector('#'+id);if(control)control.disabled=false;
  }
  return {
    spec,
    state,
    mode,
    viewer,
    setMode,
    setStation,
    setOccluder: (on) => { occluderOn = Boolean(on); if (occBtn) occBtn.classList.toggle('active', occluderOn); syncDynamicObjects(); },
    movePartner: (du,dv)=>e03Flow?e03Flow.moveRelative(du,dv):undefined,
    setPartnerLocal: (u,v)=>e03Flow?e03Flow.moveAbs(u,v):undefined,
    placeWitnessStake: (slot,obsId,mark)=>e03Flow?e03Flow.place(slot,mark,obsId||state.e03.lastPartnerObsId):undefined,
    submitSubmission,
    openOrder: () => orderDlg.showModal(),
    closeOrder: () => orderDlg.close(),
    getLastGrade: () => e03Flow?e03Flow.getLastGrade():e02Flow?e02Flow.getLastGrade():lastGrade,
    getHi: () => hi,
    getLineCoords: e03LineCoords,
    isIframeReady: () => iframeReady,
    getStats: () => viewer.getStats(),
    ...(e03Flow?{getSerializedState:e03Flow.getSerializedState,getE03Diagnostics:e03Flow.getDiagnostics}:{}),
    ...(e02Flow?{getSerializedState:e02Flow.getSerializedState,getE02Diagnostics:e02Flow.getDiagnostics}:{}),
    ...(e01Store?{getSerializedState:snapshot,getEpochDiagnostics:()=>({phase:state.e01.phase,epoch:state.e01.epoch,activeAsset:activeE01Asset(state),opticsReady:epochAck,linkedJobReady,transferReady:Boolean(state.e01.transfer.export),careerConfirmed,careerCommitPending:Boolean(careerCommitInFlight),storageKey:e01Store.key})}:{}),
  };
}
