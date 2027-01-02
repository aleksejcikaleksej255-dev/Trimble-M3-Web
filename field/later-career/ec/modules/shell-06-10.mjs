import {f04OrientationRisk} from './f04-engine-repair.mjs?v=axis3';
import {LATE_VISUAL_GROUND_ROWS} from '../quality/late-visual-context.mjs';
/* U02-physical-v2 */
import {ensureU02,eventU02,recordU02} from './u02-state.mjs';
import {renderU02Field,currentTargetU02,showU02Visuals,nativeU02Message} from './u02-field.mjs';
// F05_PHYSICAL_SIGNED_REPAIR_V1
import {bindOverviewLandmark} from './overview-landmark.mjs';
import {f03Guidance,f04Guidance} from './f03-f04-guidance.mjs?v=pre8';
import {f05Guidance} from './f05-guidance.mjs';
import {f05SetStation,startF05Export,acceptF05Export,startF05Import,acceptF05Import,validateCompletedF05} from './f05-repair.mjs';
// F04_OPTICS_REPAIR_V2
import {f04SwitchStation,f04MarkVerifiedTransfer,f04ExpectedTransfer} from './f04-engine-repair.mjs';
// F04_ENGINE_REPAIR_SHELL
import { activeU01, switchU01Epoch, u01CanStation, u01Guidance, u01Protocol } from './u01-measurement.mjs';
import {readPartnerMove} from '../../../early-career/ec/modules/e03-flow.mjs';
import {showU01ReportDraft} from './u01-report-view.mjs';
// GeoLab F03 physical PRE repair v2
import {validateCompletedF03} from './f03-repair.mjs';
/* Unified persistent mission shell for GeoLab №6–10 (F03, F04, F05, U01, U02).
 *
 * - F03–F05: loads ALL 485 Antigravity PBR city placements (ZERO dropped buildings/sectors!).
 * - U01–U02: loads EXACT approved №10 construction yard (approved-u02/district.json, 645 nodes,
 *   preserving every approved building, crane, truck, material, m3-site/dl-site)!
 * - Real FOCUS 6+ 5″ (F03/F04/F05/U01) and original SOUTH DL-202 (U02) with mandatory
 *   export/import round-trip verification (01a-UX-UPDATE.md §5).
 * - Обучение vs Контроль toggle (camera-relative arrows & 'Показать точку' hidden in Контроль).
 * - Isolated localStorage (geolab.ec0610.preview.<id>) + cancellable 4s auto-advance on PASS.
 */
import { createPreviewViewer } from '../../early-career/modules/viewer-core.mjs';
import {
  MISSIONS_06_10,
  INSTRUMENT_HI,
  bldToEnu,
  enuToBld,
  F04_BATTERBOARDS,
  F05_OFFSETS,
  U02_SETUPS,
} from './specs-06-10.mjs?v=pre7';
import {
  STORAGE_PREFIX,
  createState0610,
  saveState0610,
  clearState0610,
  recordObs,
  recordRej,
  setObsBreakCode,
  setRawDeletedFlag,
  movePartnerBld,
  setPartnerEnu,
  buildF03Model,
  placeBatterboard,
  placeOffsetStake,
  gradeF03,
  gradeF04,
  gradeF05,
  gradeU01,
  recordDlReading,
  computeU02Run,
  gradeU02,
  parseRuNum,
} from './engine-06-10.mjs';
import {
  DEV_API_VERSION,
  DEV_STATE_PREFIX,
  getDevStorageKeys,
  getDevMissionRoutes,
  parseDevRouteOptions,
  listDevStorageKeys,
  writeDevJournal,
  getDevMissionStatus,
  resetDevMission,
  resetAllDevMissions,
} from './dev-mode-06-10.mjs';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildDiagramSvg(spec) {
  const d = spec.diagram;
  const pts = d.points.map(p =>
    `<g><circle cx="${p.x}" cy="${p.y}" r="6" fill="${p.color}"/><text x="${p.x + 9}" y="${p.y + 4}" fill="#dbe6ee" font-size="10.5" font-family="Segoe UI,system-ui">${esc(p.id)}</text></g>`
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

function buildF03TinSvg(model) {
  const { tin } = model;
  if (!tin?.pts?.length) {
    return `<svg class="ecm-profile-svg" viewBox="0 0 320 115"><text x="160" y="60" text-anchor="middle" fill="#8499aa" font-size="11">TIN появится после измерений P0, P1, P2</text></svg>`;
  }
  const uMin = Math.min(...tin.pts.map(p => p.u)) - 1;
  const uMax = Math.max(...tin.pts.map(p => p.u)) + 1;
  const vMin = Math.min(...tin.pts.map(p => p.v)) - 1;
  const vMax = Math.max(...tin.pts.map(p => p.v)) + 1;
  const tx = (u) => 18 + ((u - uMin) / Math.max(1e-3, uMax - uMin)) * 284;
  const ty = (v) => 100 - ((v - vMin) / Math.max(1e-3, vMax - vMin)) * 84;
  const hullPoly = tin.hull.map(p => `${tx(p.u).toFixed(1)},${ty(p.v).toFixed(1)}`).join(' ');
  const coverageSvg=(tin.coveragePolygons||[]).map(poly=>`<polygon points="${poly.map(i=>`${tx(tin.pts[i].u).toFixed(1)},${ty(tin.pts[i].v).toFixed(1)}`).join(' ')}" fill="none" stroke="#f4c24d" stroke-width="1.2" stroke-dasharray="4 3"/>`).join('');
  const tris = tin.triangles.map(t => {
    const a = tin.pts[t[0]], b = tin.pts[t[1]], c = tin.pts[t[2]];
    return `<polygon points="${tx(a.u).toFixed(1)},${ty(a.v).toFixed(1)} ${tx(b.u).toFixed(1)},${ty(b.v).toFixed(1)} ${tx(c.u).toFixed(1)},${ty(c.v).toFixed(1)}" fill="rgba(38,169,138,0.12)" stroke="rgba(99,227,205,0.45)" stroke-width="0.9"/>`;
  }).join('');
  const brks = tin.breakSegments.map(([i, j]) => {
    const a = tin.pts[i], b = tin.pts[j];
    const col = a.code === 'верх уступа' ? '#f4a234' : '#2ec4ad';
    return `<line x1="${tx(a.u).toFixed(1)}" y1="${ty(a.v).toFixed(1)}" x2="${tx(b.u).toFixed(1)}" y2="${ty(b.v).toFixed(1)}" stroke="${col}" stroke-width="2.4"/>`;
  }).join('');
  const secY = ty(3.5);
  return `<svg class="ecm-profile-svg" viewBox="0 0 320 115" aria-label="TIN и зона покрытия">
    ${tin.coveragePolygons?coverageSvg:`<polygon points="${hullPoly}" fill="none" stroke="#f4c24d" stroke-width="1" stroke-dasharray="4 3"/>`}
    ${tris}
    ${brks}
    ${tin.pts.map(p=>`<circle cx="${tx(p.u).toFixed(1)}" cy="${ty(p.v).toFixed(1)}" r="1.7" fill="${p.feature?'#8499aa':'#f4f2e8'}"/>`).join('')}
    <line x1="12" y1="${secY.toFixed(1)}" x2="308" y2="${secY.toFixed(1)}" stroke="#ff9f95" stroke-width="1" stroke-dasharray="3 2"/>
    <text x="14" y="12" fill="#8fa7b8" font-size="9">TIN (${tin.triangles.length} треуг.) · жёлтый = граница покрытия · красный = сечение v=3,5 м</text>
  </svg>`;
}

function buildF03SectionSvg(section) {
  const valid = section.filter(s => s.h !== null);
  if (!valid.length) {
    return `<svg class="ecm-profile-svg" viewBox="0 0 320 105"><text x="160" y="55" text-anchor="middle" fill="#8499aa" font-size="11">Поперечник v = 3,5 м (пересечение граней TIN)</text></svg>`;
  }
  const uMin = Math.min(...section.map(s => s.u));
  const uMax = Math.max(...section.map(s => s.u));
  const hMin = Math.min(...valid.map(s => s.h)) - 0.15;
  const hMax = Math.max(...valid.map(s => s.h)) + 0.25;
  const tx = (u) => 34 + ((u - uMin) / Math.max(1e-3, uMax - uMin)) * 274;
  const ty = (h) => 84 - ((h - hMin) / Math.max(1e-3, hMax - hMin)) * 64;
  let path = '', pen = false;
  for (const s of section) {
    if (s.h === null) { pen = false; continue; }
    path += `${pen ? 'L' : 'M'}${tx(s.u).toFixed(1)},${ty(s.h).toFixed(1)} `;
    pen = true;
  }
  return `<svg class="ecm-profile-svg" viewBox="0 0 320 105" aria-label="Поперечник по граням TIN">
    <line x1="34" y1="84" x2="308" y2="84" stroke="#2c3f50"/>
    <line x1="34" y1="20" x2="34" y2="84" stroke="#2c3f50"/>
    <text x="30" y="24" text-anchor="end" fill="#8fa7b8" font-size="8.5">${hMax.toFixed(2)}</text>
    <text x="30" y="86" text-anchor="end" fill="#8fa7b8" font-size="8.5">${hMin.toFixed(2)}</text>
    <text x="34" y="98" fill="#8fa7b8" font-size="8.5">v=3,5 м · u=${uMin.toFixed(0)}..${uMax.toFixed(0)} м (пропуски = нет данных)</text>
    <path d="${path}" fill="none" stroke="#63e3cd" stroke-width="2"/>
  </svg>`;
}

function cross3(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l]; }
function dot3(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }

function projectEnu(cam, p, w, h) {
  const fwd = norm3([cam.target[0]-cam.position[0], cam.target[1]-cam.position[1], cam.target[2]-cam.position[2]]);
  const right = norm3(cross3(fwd, [0, 0, 1]));
  const up = cross3(right, fwd);
  const d = [p[0]-cam.position[0], p[1]-cam.position[1], p[2]-cam.position[2]];
  const xc = dot3(d, right), yc = dot3(d, up), zc = dot3(d, fwd);
  const halfH = Math.tan((cam.fov || 48) * Math.PI / 360);
  const halfW = halfH * (w / Math.max(1, h));
  if (zc <= 0.1) return { x: w*0.5, y: h*0.5, offscreen: true, dx: xc, dy: -yc };
  const x = (0.5 + (xc / zc) / (2 * halfW)) * w;
  const y = (0.5 - (yc / zc) / (2 * halfH)) * h;
  const margin = 30;
  return { x, y, offscreen: x < margin || x > w - margin || y < margin || y > h - margin, dx: x - w*0.5, dy: y - h*0.5 };
}

export async function mountMission0610(host, missionId, { root = new URL('../', location.href), devMode = true, careerProject = null, careerMode = null, onAccepted = null } = {}) {
  const spec = MISSIONS_06_10[missionId];
  if (!spec) throw new Error(`Unknown mission ${missionId}`);

  const production=typeof careerProject==='string' && careerProject.length>0;
  const missionNumber=production ? ({U01:14,U02:15}[missionId] ?? spec.number) : spec.number;
  if(production && typeof onAccepted!=='function')throw new Error('Production receipt callback missing.');
  const routeOpts = production ? {devMode:false,resetOnLoad:false,initialMode:careerMode==='pro'?'control':'training',autoAdvance:false,embed:true} : parseDevRouteOptions(location.search, { devMode });
  const storagePrefix = production ? 'geolab.ec0610.career.'+encodeURIComponent(careerProject)+'.' : routeOpts.devMode ? DEV_STATE_PREFIX : STORAGE_PREFIX;
  const storageScope = production ? 'career' : routeOpts.devMode ? 'dev' : 'preview';
  const storageKeys = routeOpts.devMode
    ? getDevStorageKeys(missionId)
    : { stateKey: storagePrefix + missionId, journalKey: null, instrumentPrefix: production ? storagePrefix+'inst.'+missionId+'.' : 'geolab.ec0610.preview.inst.'+missionId+'.' };

  const notifyHost = (msg) => {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(msg, location.origin);
      else if (window.opener && !window.opener.closed) window.opener.postMessage(msg, location.origin);
    } catch {}
  };

  let bootRunNumber = 1;
  if (routeOpts.devMode && routeOpts.resetOnLoad) {
    const bootReset = resetDevMission(missionId, { storage: localStorage });
    bootRunNumber = bootReset.nextRunNumber;
    try {
      const cleanUrl = new URL(location.href);
      cleanUrl.searchParams.delete('reset');
      history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    } catch {}
  }

  const isU02 = missionId === 'U02';
  const hi = INSTRUMENT_HI[spec.instrumentPrefix] || 1.50683;
  const state = createState0610(missionId, {
    storage: localStorage,
    storagePrefix,
    storageScope,
    devRunNumber: bootRunNumber,
  });
  if (routeOpts.initialMode) state.mode = routeOpts.initialMode;
  if(isU02)ensureU02(state);

  const persist = () => {
    saveState0610(state, localStorage, { storagePrefix });
    if (routeOpts.devMode) {
      writeDevJournal(missionId, state, localStorage);
      notifyHost({
        type: 'geolab:dev:journal-updated',
        missionId,
        storageScope: 'dev',
        affectsCareer: false,
        runNumber: state.devRunNumber,
        stationId: state.stationId,
        observationsCount: isU02 ? Object.keys(state.dlReadings).length : state.observations.length,
        passed: Boolean(state.passed),
      });
    }
  };
  if (routeOpts.devMode && (routeOpts.resetOnLoad || !localStorage.getItem(storageKeys.journalKey))) {
    persist();
  }

  const buildInstrumentUrl = () => {
    const url = new URL(spec.instrumentPage, root);
    if (isU02) url.searchParams.set('rev','u02-native-cull1');
    if (production || !routeOpts.devMode) {
      url.searchParams.set('ecStoragePrefix', storageKeys.instrumentPrefix);
    }
    if (routeOpts.devMode) {
      url.searchParams.set('dev', '1');
      url.searchParams.set('ecStoragePrefix', storageKeys.instrumentPrefix);
      url.searchParams.set('run', String(state.devRunNumber || 1));
    }
    return url.href;
  };

  let activeMode = 'overview';
  let iframeReady = false;
  let f05PendingTransfer=null;
  let lastRejection = state.rejections.at(-1) ?? null;
  if (['F03','F04','F05'].includes(missionId) && lastRejection?.ts <= state.observations.at(-1)?.ts) lastRejection=null;
  let lastPartnerObsId = [...state.observations].reverse().find(o => o.nodeName === 'MEAS_PARTNER_PRISM' && o.focused)?.id || null;
  let advanceTimer = null;
  const f03SessionToken=missionId==='F03'?crypto.randomUUID():null;let f03SetupToken=null,f03SetupAck=false,f03SetupSeq=0;
  let cityBuildingCount = 0;

  host.innerHTML = `
  <div class="ecm-root">
    <header class="ecm-topbar">
      <div class="ecm-group">
        <a class="ecm-btn" id="ecmBackIdx" href="index.html"${routeOpts.embed ? ' hidden' : ''}>← №6–10</a>
        <span class="ecm-badge">№${missionNumber} · ${spec.code}</span>
        ${routeOpts.devMode ? `<span class="ecm-badge dev" id="ecmDevBadge" title="Режим разработчика: отдельный журнал и сохранения, прогресс карьеры не изменяется">DEV · #${state.devRunNumber || 1}</span>` : ''}
        <span class="ecm-badge epoch" id="ecmEpochBadge" hidden></span>
        <span class="ecm-title">${esc(spec.shortTitle)} · ${esc(spec.instrument)}</span>
      </div>
      <div class="ecm-group">
        <div id="ecmStationBtns" class="ecm-group"></div>
        ${missionId === 'U01' ? '<button class="ecm-btn warn" id="u01SwapBtn">Спутанные 90°: выкл</button>' : ''}
        ${isU02 ? '<button class="ecm-btn guide" id="u02WallBtn">Стена РП-6</button>' : ''}
        <button class="ecm-btn active" id="ecmBtnModeToggle">Обучение</button>
        <button class="ecm-btn guide" id="ecmBtnFocusTarget">Показать точку</button>
        <button class="ecm-btn active" id="ecmBtnOverview">Обзор 3D</button>
        <button class="ecm-btn" id="ecmBtnInst">Прибор</button>
        <button class="ecm-btn" id="ecmBtnOrder">Задание от прораба</button>
        <button class="ecm-btn warn" id="ecmBtnReset">Начать заново</button>
      </div>
    </header>
    <div class="ecm-main">
      <div class="ecm-stage mode-overview ${state.mode === 'control' ? 'mode-control' : ''}" id="ecmStage">
        <canvas id="ecmWorldCanvas"></canvas>
        <svg id="ecmArrowOverlay" aria-hidden="true"></svg>
        <div class="ecm-stats-chip" id="ecmStats">Загрузка…</div>
        <div class="ecm-guide-chip" id="ecmGuideChip">Загрузка…</div>
        <div class="ecm-sms-float" id="ecmSms">
          <div class="ecm-sms-head"><span>● ${esc(spec.sms.sender)} · SMS</span><span>${esc(spec.sms.time)}</span></div>
          <div class="ecm-sms-text">${esc(spec.sms.text)}</div>
          <div class="ecm-group">
            <button class="ecm-btn active" id="ecmSmsOrder">Задание от прораба</button>
            <button class="ecm-btn primary" id="ecmSmsGoInst">Открыть ${esc(spec.instrument)}</button>
            <button class="ecm-btn" id="ecmSmsCloseInst">${isU02 ? 'Стена РП-6' : 'Крупно прибор'}</button>
          </div>
        </div>
        <iframe id="ecmInstFrame" title="${esc(spec.instrument)}"></iframe>
      </div>
      <aside class="ecm-sidebar">
        <nav class="ecm-tabs">
          <button class="active" data-tab="journal">Измерения (<span id="ecmObsCount">0</span>)</button>
          ${missionId === 'F04' || missionId === 'F05' ? '<button data-tab="partner">Напарник</button>' : ''}
          <button data-tab="exchange">Обмен</button>
          <button data-tab="submit">Сдача</button>
        </nav>
        <section class="ecm-panel active" id="tab-journal">
          <div id="f03Guide" class="ecm-card" role="status" hidden></div><div id="ecmRejectBox"></div>
          <div id="ecmInvalidBox"></div>
          ${missionId === 'F03' ? `
          <div class="ecm-card">
            <h4>Код структурной линии</h4>
            <div class="ecm-field" style="margin-bottom:4px">
              <select id="f03BreakCode">
                <option value="обычная">обычная (плоскость / плита / люк / склон)</option>
                <option value="низ уступа">низ уступа (подошва BOT_1/BOT_2)</option>
                <option value="верх уступа">верх уступа (бровка TOP_1/TOP_2)</option>
              </select>
              <button type="button" class="ecm-btn" id="f03Correct" style="display:none;width:100%;min-height:44px">Исправить код записи</button>
            </div>
            <label style="display:block;font-size:12px;margin:6px 0"><input type="checkbox" id="f03FreeSurface"> Свободная съёмка видимой земли</label>
            <button class="ecm-btn warn" id="f03RawDelBtn" style="width:100%">Удалить сырые (тест отказа)</button>
          </div>
          <div class="ecm-card">
            <h4>TIN, покрытие и поперечник v = 3,5 м</h4>
            <div id="f03TinBox"></div>
            <div id="f03ProfileBox"></div>
          </div>` : ''}
          ${isU02 ? `
          <div class="ecm-card">
            <h4>Установки хода (лестница)</h4>
            <div class="ecm-field">
              <div>Маршрут и установки по порядку</div>
            </div>
            <div class="ecm-kv" id="u02SumsBox"></div>
            <p style="font-size:10.5px;color:#9db2c2;margin:6px 0 0">Равные веса: n(прям.) = n(обр.) = 3 установки. Суммы открываются после завершения соответствующей ветви.</p>
          </div>` : ''}
          <div class="ecm-card">
            <h4>Зафиксированные измерения · ${spec.code}</h4>
            <div style="font-size:11px;color:#9db2c2;margin-bottom:6px">
              ${isU02 ? 'Нивелирование по баркод-рейке' : `ЭДМ: <b>${spec.edmRequired === 'NP' ? 'MSR2 (безотраж.)' : 'MSR1 (призма)'}</b> · hi = ${hi.toFixed(3)} м`} ·
              Станция: <b id="ecmActiveStLabel">${esc(state.stationId)}</b>
            </div>
            <div class="ecm-log-list" id="ecmLogList"></div>
          </div>
        </section>
        ${missionId === 'F04' ? `
        <section class="ecm-panel" id="tab-partner">
          <div class="ecm-card">
            <h4>Калькулятор осей (K1: X=1000, Y=2000)</h4>
            <div class="ecm-grid2">
              <div class="ecm-field"><label>u вдоль 1→7 (м)</label><input id="calcU" placeholder="-4"></div>
              <div class="ecm-field"><label>v вдоль A→D (м)</label><input id="calcV" placeholder="30"></div>
            </div>
            <button class="ecm-btn" id="btnCalc">Вычислить (X, Y / ENU)</button>
            <div id="calcOut" style="font-size:11px;color:#63e3cd;margin-top:6px;font-variant-numeric:tabular-nums"></div>
          </div>
          <div class="ecm-card">
            <h4>Команды напарнику</h4>
            <div id="axisCommand" role="status" hidden></div>
            <div style="font-size:11.5px;margin-bottom:6px;font-variant-numeric:tabular-nums">Веха (u, v): <b id="ecmPartnerPos">—</b></div>
            <div class="ecm-grid3" style="margin-bottom:6px">
              <button class="ecm-btn" data-mv="-1,0">← u−1</button><button class="ecm-btn" data-mv="0,1">↑ v+1</button><button class="ecm-btn" data-mv="1,0">→ u+1</button>
              <button class="ecm-btn" data-mv="-4,0">u−4</button><button class="ecm-btn" data-mv="0,-1">↓ v−1</button><button class="ecm-btn" data-mv="4,0">u+4</button>
            </div>
            <div class="ecm-grid2"><div class="ecm-field"><label>Δu</label><input id="mvDu" placeholder="0"></div><div class="ecm-field"><label>Δv</label><input id="mvDv" placeholder="0"></div></div>
            <div class="ecm-grid2" style="margin-bottom:6px"><button class="ecm-btn" data-mv="-0.25,0">← u−0,25</button><button class="ecm-btn" data-mv="0.25,0">→ u+0,25</button><button class="ecm-btn" data-mv="0,-0.25">↓ v−0,25</button><button class="ecm-btn" data-mv="0,0.25">↑ v+0,25</button></div>
            <button class="ecm-btn" id="btnMoveRel">Передать команду напарнику</button><p style="font-size:11px">После любого перемещения дождитесь остановки и сделайте новый MSR1 по стеклу вехи.</p>
          </div>
          <div class="ecm-card">
            <h4>Забить обноску (уникальный свежий MSR1!)</h4>
            <div class="ecm-field"><select id="bbSlot">${F04_BATTERBOARDS.map(b => `<option value="${b.id}">${esc(b.label)}</option>`).join('')}</select></div>
            <button class="ecm-btn primary" id="btnPlaceBB" style="width:100%">Забить по последнему MSR1</button>
            <div class="ecm-chip-row" id="bbChips"></div>
            <div id="stkStatus" style="font-size:11px;margin-top:6px;color:#a9bfce"></div>
          </div>
        </section>` : ''}
        ${missionId === 'F05' ? `
        <section class="ecm-panel" id="tab-partner">
          <div class="ecm-card">
            <h4>Калькулятор выносок (обе грани угла)</h4>
            <div class="ecm-grid2">
              <div class="ecm-field"><label>u (м)</label><input id="calcU" placeholder="12"></div>
              <div class="ecm-field"><label>v (м)</label><input id="calcV" placeholder="-5"></div>
            </div>
            <button class="ecm-btn" id="btnCalc">Вычислить (X, Y / ENU)</button>
            <div id="calcOut" style="font-size:11px;color:#63e3cd;margin-top:6px;font-variant-numeric:tabular-nums"></div>
          </div>
          <div class="ecm-card">
            <h4>Команды напарнику</h4><div id="fenceCommand" role="status" hidden></div>
            <div style="font-size:11.5px;margin-bottom:6px;font-variant-numeric:tabular-nums">Веха (u, v): <b id="ecmPartnerPos">—</b></div>
            <div class="ecm-grid3" style="margin-bottom:6px">
              <button class="ecm-btn" data-mv="-1,0">← u−1</button><button class="ecm-btn" data-mv="0,1">↑ v+1</button><button class="ecm-btn" data-mv="1,0">→ u+1</button>
              <button class="ecm-btn" data-mv="-4,0">u−4</button><button class="ecm-btn" data-mv="0,-1">↓ v−1</button><button class="ecm-btn" data-mv="4,0">u+4</button>
            </div>
            <div class="ecm-grid2"><div class="ecm-field"><label>Δu</label><input id="mvDu" placeholder="0"></div><div class="ecm-field"><label>Δv</label><input id="mvDv" placeholder="0"></div></div>
            <button class="ecm-btn" id="btnMoveRel">Сместить веху</button>
          </div>
          <div class="ecm-card">
            <h4>Закрепить выноску со стрелкой</h4>
            <div class="ecm-field"><select id="offSlot">${F05_OFFSETS.map(o => `<option value="${o.id}">${esc(o.label)}</option>`).join('')}</select></div>
            <div class="ecm-field"><label>Подпись направления и величины</label><input id="offMark" placeholder="+2,000 м к линии v = −3"></div>
            <button class="ecm-btn primary" id="btnPlaceOff" style="width:100%">Закрепить по свежему MSR1</button>
            <div class="ecm-chip-row" id="offChips"></div>
            <div id="stkStatus" style="font-size:11px;margin-top:6px;color:#a9bfce"></div>
          </div>
        </section>` : ''}
        <section class="ecm-panel" id="tab-exchange">
          <div class="ecm-card">
            <h4>Обмен данными прибора</h4>
            <p style="font-size:11px;color:#9db2c2;margin:0 0 8px">
              ${isU02 ? 'Две исходные нивелирные ведомости (метры). TSV — копия полевого журнала, не обязательный импорт прибора.' : 'Учебный TSV/USB обмен проекта FOCUS 6+ (метры).'}
            </p>
            <div class="ecm-group" style="margin-bottom:8px">
              <button class="ecm-btn active" id="btnDoExport">1. Экспорт из прибора</button>
              <button class="ecm-btn primary" id="btnDoImport">2. Обратный импорт и сверка</button>
            </div>
            <div class="ecm-field">
              <label>Выгруженный файл (можно проверить вручную)</label>
              <textarea id="exPayload" placeholder="Нажмите «Экспорт из прибора» после измерений..."></textarea>
            </div>
            <div id="exStatus" class="ecm-kv">Статус: <b>${state.exportImportVerified ? 'Подтверждён ✓' : 'Ожидает выгрузки и импорта'}</b></div>
          </div>
        </section>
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
    <header><b>${esc(spec.sms.sender)} · Задание №${missionNumber} ${spec.code}</b><button class="ecm-btn" id="ecmCloseOrder">Закрыть</button></header>
    <h2>${esc(spec.title)}</h2>
    <p>${esc(spec.brief.why)}</p>
    ${buildDiagramSvg(spec)}
    <h3>Порядок работы</h3>
    <ol>${spec.brief.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <h3>Приёмка</h3>
    <p>${esc(spec.brief.rule)}</p>
  </dialog>
  `;

  // Populate EMPTY submission forms (zero pre-filled answers!)
  const subEl = host.querySelector('#ecmSubmitFields');
  if (missionId === 'F03') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Измеренная отметка (2;1) (м)</label><input id="subCheckH" placeholder="м"></div>
      <div class="ecm-field"><label>Фактическое ΔH с моделью TIN (мм)</label><input id="subDeltaMm" placeholder="мм (измеренное, не лимит!)"></div>`;
  } else if (missionId === 'F04') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Вердикт по разметке бригады</label><select id="subCrewVerdict"><option value="">— выберите —</option><option>Принять</option><option>Отклонить</option></select></div>
      <div class="ecm-field"><label>Сдвиг угла A/1 бригады по X (мм)</label><input id="subCrewShift" placeholder="мм"></div>
      <div class="ecm-field"><label>Горизонтальное проложение K1–A/1 (м)</label><input id="subHdK1A1" placeholder="м"></div>
      <div class="ecm-field"><label>Диагональ 48×30 м (м)</label><input id="subDiag" placeholder="м"></div>`;
  } else if (missionId === 'F05') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Шаг каждой пары выносок (м)</label><input id="subSpan" placeholder="м"></div>
      <div class="ecm-field"><label>Перпендикулярный отступ (м)</label><input id="subOff" placeholder="м"></div>
      <div class="ecm-field"><label>Направление переноса к линиям ограждения</label>
        <select id="subDir"><option value="">— выберите —</option><option>к линии ограждения (+v / +u)</option><option>наружу от здания (−v / −u)</option></select>
      </div>`;
  } else if (missionId === 'U01') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Независимый контрольный пункт</label>
        <select id="u01Ctrl"><option value="">— выберите —</option><option value="MEAS_U01_P1">P1 (установочная)</option><option value="MEAS_U01_P4">P4 (установочная)</option><option value="MEAS_U01_EXT_CTRL">EXT_CTRL (внешний контроль)</option></select>
      </div>
      <div class="ecm-grid2">
        <div class="ecm-field"><label>Сторона P1–P2 (м)</label><input id="u01S1" placeholder="м"></div>
        <div class="ecm-field"><label>Сторона P2–P3 (м)</label><input id="u01S2" placeholder="м"></div>
      </div>
      <div class="ecm-grid2">
        <div class="ecm-field"><label>Диагональ P1–P3 (м)</label><input id="u01Diag" placeholder="м"></div>
        <div class="ecm-field"><label>Модуль невязки EXT (мм)</label><input id="u01ExtMm" placeholder="мм"></div>
      </div>
      <div class="ecm-field"><label>Ревизия схемы</label><input id="u01Rev" placeholder="Ревизия по заданию"></div>
      <div class="ecm-field"><label>Дата утверждённой опоры</label><input id="u01RevDate" type="date"></div>
      <div class="ecm-field"><label>Решение</label><select id="u01Verdict"><option value="">— выберите —</option><option>Принять</option><option>Отказ (разворот 90°)</option></select></div>`;
  } else {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Подпись первой отметки (стена)</label><input id="u02WallLbl" placeholder="например: Репер на стене РП-6"></div>
      <div class="ecm-field"><label>Отметка репера на стене (м)</label><input id="u02WallH" placeholder="м"></div>
      <div class="ecm-field"><label>Подпись второй отметки (проект)</label><input id="u02PlaneLbl" placeholder="например: Проектный горизонт Г06"></div>
      <div class="ecm-field"><label>Проектный горизонт Г06 (м)</label><input id="u02PlaneH" placeholder="м"></div>
      <div class="ecm-field"><label>Разница репер − Г06 (мм)</label><input id="u02DiffMm" placeholder="мм"></div>
      <div class="ecm-field"><label>Знаковая невязка цикла (мм)</label><input id="u02Misclosure" placeholder="± мм"></div>
       <div class="ecm-field"><label>Вес ходов</label><select id="u02Method"><option value="">— выберите —</option><option value="equal-weights">Равные: по три независимые установки</option><option value="forward-only">Только прямой ход</option></select></div>
       <div class="ecm-field"><label>Заключение</label><select id="u02Verdict"><option value="">— выберите —</option><option>Брак (переделать плиту)</option><option>Не брак (репер ниже Г06)</option></select></div>`;
  }

  // Local draft is not part of the survey journal or its export. Save edits as
  // the user types, scoped to this project and mission. Never populate answers.
  const draftKey=storageKeys.stateKey+'.reportDraft';
  const draftControls=()=>[...subEl.querySelectorAll('input[id],select[id]')];
  function restoreDraft(){
    try {const values=JSON.parse(localStorage.getItem(draftKey)||'{}');
      for(const field of draftControls())if(typeof values?.[field.id]==='string')field.value=values[field.id];
    } catch { /* malformed UI-only draft must not prevent measurement */ }
  }
  function saveDraft(){
    try {localStorage.setItem(draftKey,JSON.stringify(Object.fromEntries(draftControls().map(f=>[f.id,f.value]))));}catch{}
  }
  if(missionId!=='U01'){restoreDraft();subEl.addEventListener('input',saveDraft);subEl.addEventListener('change',saveDraft);}
  // ---- Exterior WebGL2 Scene (FULL city — ZERO dropped buildings!) ----
  const canvas = host.querySelector('#ecmWorldCanvas');
  const stage = host.querySelector('#ecmStage');
  const arrowSvg = host.querySelector('#ecmArrowOverlay');
  const guideChip = host.querySelector('#ecmGuideChip');
  // Practice names the objective without continuously revealing training keys.
  // Optional help never moves or operates the instrument. Keep its open state on redraw.
  const practiceGuide = production && careerMode === 'practice';
  let practiceTarget = null;
  const showGuide = (label, hint='', target=null) => {
    if(!practiceGuide){ guideChip.textContent=hint ? label+' · '+hint : label; return; }
    let title=guideChip.querySelector('[data-guide-title]'), details=guideChip.querySelector('details');
    if(!title){
      title=document.createElement('span');title.dataset.guideTitle='';
      details=document.createElement('details');
      const summary=document.createElement('summary');summary.textContent='Подсказка';
      const text=document.createElement('span');details.append(summary,text);
      guideChip.replaceChildren(title,details);
    }
    if(practiceTarget!==target)details.open=false;
    practiceTarget=target;title.textContent=label;details.hidden=!hint;
    details.lastElementChild.textContent=hint;
  };
  const frame = host.querySelector('#ecmInstFrame');
  const orderDlg = host.querySelector('#ecmOrderDlg');

  // The embedded instrument has its own optical renderer. Initialise the
  // separate orbit view only on request, preserving all placements and pins.
  const direct = production && window.parent!==window && ['F03','F04','F05'].includes(missionId);
  let viewer=null, overviewTask=null, cameraRequest=null;
  async function buildOverview(){
    const scene = await createPreviewViewer(canvas, { root, shift: 'day' });
    await scene.initEnvironment();
    if (spec.useDistrict) {
      // Load EXACT approved №10 construction yard (district.json — all 645 nodes, untouched materials!)
      try {
        const doc = await (await fetch(new URL('approved-u02/district.json', root))).json();
        for (let i = 0; i < doc.nodes.length; i += 12) {
          await Promise.all(doc.nodes.slice(i, i + 12).map(cn =>
            scene.addInstance({
              id: cn.id, file: `approved-u02/${cn.file}`, position: cn.position,
              rotation: cn.rotation, scale: cn.scale, macroOnly: Boolean(cn.macroOnly),
              cityKind: cn.cityKind || undefined,
            }).catch(() => {})
          ));
        }
        cityBuildingCount = doc.nodes.filter(n => n.cityKind).length;
      } catch (e) { console.warn('Approved district load error:', e); }
    } else {
      await scene.addInstance({ id: 'ground-bare', file: 'early-career/terrain-bare-stage5-material.glb', position: [0, 0, 0] });
      await scene.addInstance({ id: 'ground-detail', file: 'early-career/native-stage5-water-grass-organic.glb', position: [0, 0, 0] });
      // LATE_NATIVE_GROUND_VISUAL_V1 — exact original outer landscape and approach, visual context.
      for(const row of LATE_VISUAL_GROUND_ROWS)await scene.addInstance(row);
      // Load ALL 485 Antigravity PBR city placements — ZERO truncation!
      try {
        const city = await (await fetch(new URL('early-career/city-manifest.json', root))).json();
        for (let i = 0; i < city.nodes.length; i += 12) {
          await Promise.all(city.nodes.slice(i, i + 12).map(cn =>
            scene.addInstance({
              id: cn.id, file: cn.file, position: cn.position,
              rotation: cn.rotation, scale: cn.scale, macroOnly: Boolean(cn.macroOnly),
              cityKind: cn.cityKind || 'building',
            }).catch(() => {})
          ));
        }
        cityBuildingCount = city.nodes.length;
      } catch (e) { console.warn('City load error:', e); }
    }
    for (const a of spec.assets) {
      await scene.addInstance({
        id: a.id, file: a.file, position: a.positionENU || [0, 0, 0],
        rotation: [0, 0, a.rotationZ || 0], visible: a.visible !== false, visualOnly: !a.raycastable,
      });
    }
    if (!isU02) {
      const activeSt = spec.stations[state.stationId] || Object.values(spec.stations)[0];
      await scene.addInstance({ id: 'ext-instrument', file: spec.instrumentGlb, position: activeSt.enu, rotation: [0, 0, 0], visualOnly: true });
    }
    scene.setCamera(spec.overviewCam.position, spec.overviewCam.target, spec.overviewCam.fov);
    scene.attachOrbitControls();
    scene.renderNow({ forceShadow: true });
    return scene;
  }
  if(!direct)viewer=await buildOverview();
  function requestOverview(){
    if(overviewTask)return;
    const button=host.querySelector('#ecmBtnOverview');
    button.textContent='Готовим обзор…';
    overviewTask=buildOverview().then(scene=>{
      viewer=scene;
      button.textContent='Обзор 3D';
      viewer.updateTransform('ext-instrument',{position:spec.stations[state.stationId].enu});
      if(cameraRequest)viewer.setCamera(...cameraRequest);
      syncDynamicObjects();
      updateStatsChip();
    }).catch(error=>{
      overviewTask=null;
      button.textContent='Повторить обзор';
      console.error(error);
    });
  }
  const positionOverview=(...args)=>{
    if(viewer)viewer.setCamera(...args);
    else cameraRequest=args;
  };

  const updateStatsChip = () => {
    if(!viewer)return;
    const s = viewer.getStats();
    host.querySelector('#ecmStats').textContent = `${s.triangles.toLocaleString('ru')} треуг. · ${s.drawCalls} dc · зданий ${cityBuildingCount} · p50 ${s.p50Ms} мс`;
  };

  const getNextTarget = () => {
    if(isU02)return currentTargetU02(state);
    if(missionId==='F05')return f05Guidance(state);
    if(missionId==='F04'){
      const t=f04Guidance(state);
      if(careerMode==='training'&&t?.node==='MEAS_PARTNER_PRISM'&&
         f04OrientationRisk(state,F04_BATTERBOARDS.find(b=>!state.batterboards[b.id]?.f04Generation))){
        return {...spec.guidanceTargets.find(g=>g.node==='MEAS_REF_K2_PRISM'),label:'Для дальней вехи уточните ориентирование на K2'};
      }
      return t;
    }
    if(missionId==='F03')return f03Guidance(state);
    return u01Guidance(state);
  };

  function guideFence(){
    if(missionId!=='F05'||careerMode!=='training')return null;
    const t=getNextTarget(),box=host.querySelector('#f03Guide');
    const slot=host.querySelector('#offSlot');
    const stake=F05_OFFSETS.find(x=>x.id===t?.label);
    const placing=stake&&state.stationId==='ST1';
    if(placing&&slot.dataset.suggested!==stake.id){
      slot.value=stake.id;
      slot.dataset.suggested=stake.id;
    }
    const message=!t?'Контроль окончен. Передайте журнал через «Обмен» и откройте «Сдача».':
      t.station!==state.stationId?t.label+'. '+t.hint:
      placing?'«Напарник» · '+t.hint+' Кольцо в визире показывает текущую призму вехи.':
      (stake?stake.label:t.label)+' · Наведитесь на центр призмы в жёлтом кольце, настройте резкость и нажмите MSR1.';
    box.hidden=false;
    box.textContent=message;
    const cmd=host.querySelector('#fenceCommand');
    cmd.hidden=false;
    cmd.textContent=message;
    if(!t||t.station!==state.stationId)return null;
    return placing?[state.partnerENU[0],state.partnerENU[1],1.50]:t.enu;
  }

  function guideAxes(){
    if(missionId!=='F04'||careerMode!=='training')return null;
    const t=getNextTarget(),box=host.querySelector('#f03Guide');
    box.hidden=false;
    const partner=t?.node==='MEAS_PARTNER_PRISM';
    const measured=partner&&state.observations.at(-1)?.id===lastPartnerObsId&&lastPartnerObsId&&!Object.values(state.batterboards).some(b=>b?.obsId===lastPartnerObsId);
    const next=!t?'Контроль окончен. Сверьте журнал во вкладке «Обмен» и откройте «Сдача».':
      !t.node?t.label+'. '+t.hint:
      partner? t.label+'. Откройте «Напарник». '+(measured?'Если веха на месте, закрепите обноску. После перемещения нужен новый MSR1.':'Переместите веху на проектное место, затем наведитесь на призму и нажмите MSR1.'):
      t.label+'. '+(t.node.startsWith('MEAS_REF')?'Для ориентирования ':t.node==='WRONG_CREW_A1'?'Для проверки A/1 ':'Для независимого контроля ')+
      'наведите крест на центр призмы в жёлтом кольце визира, настройте резкость и нажмите MSR1.';
    box.textContent=next;
    const cmd=host.querySelector('#axisCommand');
    cmd.hidden=false;
    cmd.textContent=partner?t.label+'. Укажите смещения в метрах от текущей позиции вехи до проектной. После перемещения измерьте призму кнопкой MSR1 и закрепите обноску.':next;
    if(partner){
      const pending=F04_BATTERBOARDS.find(b=>!state.batterboards[b.id]?.f04Generation);
      const slot=host.querySelector('#bbSlot');
      if(pending&&slot.dataset.suggested!==pending.id){
        slot.value=pending.id;
        slot.dataset.suggested=pending.id;
      }
    }
    return t?.node&&t.station===state.stationId?t.enu:null;
  }

  function guidePRE(){
    if(missionId!=='F03'||careerMode!=='training')return null;
    const t=getNextTarget(), code=t?.node?.includes('_BOT_')?'низ уступа':t?.node?.includes('_TOP_')?'верх уступа':'обычная';
    const box=host.querySelector('#f03Guide');
    box.hidden=false;
    const same=t?.station===state.stationId;
    const fix=host.querySelector('#f03Correct');
    const correcting=t?.correctionId!=null&&!state.passed&&!state.rawDeleted&&!state.f03FreeSurface;
    const wrong=(same||correcting)&&state.activeBreakCode!==code;
    fix.style.display=correcting?'block':'none';
    fix.disabled=wrong;
    fix.onclick=()=>{
      if(!correcting||state.passed||state.activeBreakCode!==code||getNextTarget()?.correctionId!==t.correctionId)return;
      if(setObsBreakCode(state,t.correctionId,state.activeBreakCode)){persist();renderJournal();}
    };
    host.querySelector('#f03BreakCode').style.outline=wrong?'2px solid #ffc657':'';
    box.textContent=state.f03FreeSurface?'Свободная съёмка. Снимите флажок для возврата к точкам задания.':
      !t?'Точки собраны. Проверьте покрытие и профиль, затем откройте «Сдача».':
      correcting?t.label+' уже измерена. '+(wrong?'Выберите «'+code+'» и исправьте код записи.':'Нажмите «Исправить код записи».')+' Повторный замер не нужен.':
      !same?'Перейдите на '+t.station+' для съёмки '+t.label+'.':
      t.label+' · '+(wrong?'Установите код «'+code+'». ':'')+'Совместите крест с центром марки в окуляре. Настройте резкость и нажмите MSR2.';
    return same&&!state.f03FreeSurface?t.enu:null;
  }
  const refreshLandmark=bindOverviewLandmark(host.querySelector('#ecmBtnFocusTarget'),getNextTarget,(enu)=>{
    setMode('overview');
    positionOverview([enu[0]-8,enu[1]-9,enu[2]+4.5],enu,42);
    viewer?.renderNow({forceShadow:true});renderArrows();
  });
  const renderArrows = () => {
    const gt = refreshLandmark();
    if (!viewer || state.mode !== 'training' || activeMode !== 'overview') { arrowSvg.innerHTML = ''; return; }
    if (!gt) {
      arrowSvg.innerHTML='';
      if(['F03','F04','F05'].includes(missionId))showGuide('Измерения выполнены. Откройте приёмку и внесите результаты.');
      else if(isU02)showGuide('Следующий шаг смотрите в задании от прораба.');
      else showGuide('Откройте задание от прораба.');
      return;
    }
    showGuide(`Цель (${gt.station}): ${gt.label}`,gt.hint,`${gt.station}:${gt.node}:${gt.hint}`);
    if(practiceGuide){arrowSvg.innerHTML='';return;}
    const w = arrowSvg.clientWidth || canvas.clientWidth || 800;
    const h = arrowSvg.clientHeight || canvas.clientHeight || 500;
    arrowSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const p = projectEnu(viewer.getCamera(), gt.enu, w, h);
    if (!p.offscreen) {
      arrowSvg.innerHTML = `<g transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
        <circle r="13" fill="rgba(99,227,205,0.18)" stroke="#63e3cd" stroke-width="2"/>
        <polygon points="0,-24 -7,-14 7,-14" fill="#f4c24d"/>
        <rect x="-54" y="-44" width="108" height="17" rx="5" fill="rgba(12,19,26,0.9)" stroke="#63e3cd" stroke-width="1"/>
        <text y="-32" text-anchor="middle" fill="#eef3f7" font-size="10.5" font-weight="700" font-family="Segoe UI,system-ui">${esc(gt.label)}</text></g>`;
    } else {
      const ang = Math.atan2(p.dy, p.dx);
      const cx = Math.max(42, Math.min(w - 42, w*0.5 + Math.cos(ang)*w*0.42));
      const cy = Math.max(42, Math.min(h - 42, h*0.5 + Math.sin(ang)*h*0.42));
      arrowSvg.innerHTML = `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${(ang*180/Math.PI).toFixed(1)})">
        <polygon points="16,0 -8,-10 -4,0 -8,10" fill="#f4c24d" stroke="#0b1117" stroke-width="1.5"/></g>
        <text x="${cx.toFixed(1)}" y="${(cy+22).toFixed(1)}" text-anchor="middle" fill="#f4c24d" font-size="11" font-weight="700">${esc(gt.label)}</text>`;
    }
  };
  canvas.addEventListener('pointermove', () => { if (state.mode === 'training') renderArrows(); });
  canvas.addEventListener('wheel', () => { if (state.mode === 'training') renderArrows(); }, { passive: true });
  window.addEventListener('resize', () => renderArrows());

  let u01Token = null;
  const postToInst = (msg) => { if (frame.contentWindow) frame.contentWindow.postMessage(msg, location.origin); };

  const syncDynamicObjects = () => {
    if(isU02)showU02Visuals(state,viewer);
    if (missionId === 'F04') {
      viewer?.renderer.setNodeVisible('f04-playable','MEAS_REF_K1_PRISM',state.stationId!=='K1');
      viewer?.renderer.setNodeVisible('f04-playable','MEAS_REF_K4_PRISM',state.stationId!=='K4');
      viewer?.setVisible('f04-accepted-axes',Boolean(state.passed));
      postToInst({type:'ec:set-dynamic',id:'f04-accepted-axes',visible:Boolean(state.passed)});
      const pENU = state.partnerENU || bldToEnu(-4.25, 0.12, 0);
      viewer?.updateTransform('f04-prism', { position: pENU });
      postToInst({ type: 'ec:set-dynamic', id: 'f04-prism', visible: true, positionENU: pENU });
      const [u, v] = enuToBld(pENU[0], pENU[1]);
      const pLbl = host.querySelector('#ecmPartnerPos');
      if (pLbl) pLbl.textContent = `${u.toFixed(2).replace('.', ',')}; ${v.toFixed(2).replace('.', ',')}`;
      for (const bb of F04_BATTERBOARDS) {
        const placed = state.batterboards[bb.id];
        viewer?.setVisible(bb.assetId, Boolean(placed));
        if (placed) viewer?.updateTransform(bb.assetId, { position: placed.enu });
        postToInst({ type: 'ec:set-dynamic', id: bb.assetId, visible: Boolean(placed), positionENU: placed ? placed.enu : bb.enu });
      }
      const chips = host.querySelector('#bbChips');
      if (chips) chips.innerHTML = F04_BATTERBOARDS.map(b => `<span class="ecm-chip ${state.batterboards[b.id] ? 'done' : ''}">${b.id} ${state.batterboards[b.id] ? '✓' : '○'}</span>`).join('');
    }
    if (missionId === 'F05') {
      const pENU = state.partnerENU || bldToEnu(0, -5, 0);
      viewer?.updateTransform('f05-prism', { position: pENU });
      postToInst({ type: 'ec:set-dynamic', id: 'f05-prism', visible: true, positionENU: pENU, f05TargetRevision:state.f05.partnerRevision });
      const [u, v] = enuToBld(pENU[0], pENU[1]);
      const pLbl = host.querySelector('#ecmPartnerPos');
      if (pLbl) pLbl.textContent = `${u.toFixed(2).replace('.', ',')}; ${v.toFixed(2).replace('.', ',')}`;
      for (const off of F05_OFFSETS) {
        const placed = state.offsets[off.id];
        viewer?.setVisible(off.assetId, Boolean(placed));
        if (placed) viewer?.updateTransform(off.assetId, { position: placed.enu });
        postToInst({ type: 'ec:set-dynamic', id: off.assetId, visible: Boolean(placed), positionENU: placed ? placed.enu : off.enu, f05TargetRevision:placed?.revision??null });
      }
      const chips = host.querySelector('#offChips');
      if (chips) chips.innerHTML = F05_OFFSETS.map(o => `<span class="ecm-chip ${state.offsets[o.id] ? 'done' : ''}">${o.id} ${state.offsets[o.id] ? '✓' : '○'}</span>`).join('');
    }
    if (missionId === 'U01') {
      viewer?.setVisible('u01-playable', !state.u01SwapTrap);
      viewer?.setVisible('u01-swap', Boolean(state.u01SwapTrap));
      postToInst({ type: 'ec:set-dynamic', id: 'u01-playable', visible: !state.u01SwapTrap });
      postToInst({ type: 'ec:set-dynamic', id: 'u01-swap', visible: Boolean(state.u01SwapTrap) });
      const sb = host.querySelector('#u01SwapBtn');
      if (sb) { sb.textContent = `Спутанные 90°: ${state.u01SwapTrap ? 'ВКЛ' : 'выкл'}`; sb.classList.toggle('active', state.u01SwapTrap); }
    }
    if(activeMode==='overview')viewer?.renderNow({ forceShadow: true });
    renderArrows();
  };

  const sendInit = () => {
    if (isU02) {
      postToInst(nativeU02Message(state));
      return;
    }
    const st = spec.stations[state.stationId] || Object.values(spec.stations)[0];
    if (missionId === 'U01') u01Token = globalThis.crypto?.randomUUID?.() || ('u01-'+Date.now()+'-'+Math.random());
    if(missionId==='F03'){f03SetupAck=false;f03SetupToken=f03SessionToken+':'+(++f03SetupSeq);}
    postToInst({
      ...(missionId==='F03'?{f03Guide:guidePRE(),f03SessionToken,f03SetupToken,f03FreeSurface:Boolean(state.f03FreeSurface)}:{}),
      ...(missionId==='F04'?{axisGuide:guideAxes()}:{}),
      type: 'ec:init', missionId, originENU: spec.originENU, stationId: st.id,
      ...(missionId==='F05'?{axisGuide:guideFence(),f05StationRevision:state.f05.stationRevision}:{}),
      ...(missionId === 'U01' ? {u01Token, u01Epoch:activeU01(state).id, u01Swap:state.u01SwapTrap} : {}),
      stationENU: [st.enu[0], st.enu[1], st.enu[2] + hi],
      defaultAz: st.defaultAz, defaultElev: st.defaultElev,
      datumH0: spec.datumH0, edmRequired: spec.edmRequired,
      hideNodes: st.hideNodes || [], useDistrict: Boolean(spec.useDistrict), assets: spec.assets,
    });
    syncDynamicObjects();
  };

  const renderJournal = () => {
    if(missionId==='F03'&&careerMode==='training'){
      const point=guidePRE();
      if(iframeReady)postToInst({type:'ec:pre-guide',point,f03SetupToken});
    }
    if((missionId==='F04'||missionId==='F05')&&careerMode==='training'){
      const point=missionId==='F04'?guideAxes():guideFence();
      if(iframeReady)postToInst({type:'ec:axis-guide',point,stationId:state.stationId});
    }
    if(missionId==='U01') showU01ReportDraft(host,state);
    const count = isU02 ? Object.keys(state.dlReadings).length : state.observations.length;
    host.querySelector('#ecmObsCount').textContent = String(count);
    host.querySelector('#ecmActiveStLabel').textContent = state.stationId;
    const ep = host.querySelector('#ecmEpochBadge');
    if (ep) {
      ep.className = state.epochInvalidated ? 'ecm-badge inv' : 'ecm-badge epoch';
      ep.hidden = !state.epochLocked && !state.epochInvalidated;
      ep.textContent = state.epochLocked ? `Эпоха ${state.epochLocked} ✓` : state.epochInvalidated ? 'PRE АННУЛИРОВАН' : '';
    }
    host.querySelector('#ecmRejectBox').innerHTML = lastRejection ? `<div class="ecm-reject-banner"><b>Отклонено:</b> ${esc(lastRejection.reason)}</div>` : '';
    host.querySelector('#ecmInvalidBox').innerHTML = state.epochInvalidated ? `<div class="ecm-reject-banner"><b>Внимание:</b> исходные наблюдения изменились после фиксации — прежний статус PRE аннулирован. Пересдайте задачу.</div>` : '';
    const exSt = host.querySelector('#exStatus');
    if (exSt) exSt.innerHTML = `Статус: <b>${state.exportImportVerified ? 'Подтверждён ✓' : 'Ожидает выгрузки и импорта'}</b>`;
    if(missionId==='F05'){if(exSt)exSt.textContent=state.exportImportVerified?'Файл подтверждён.':'Необязательная передача ведомости.';if(!validateCompletedF05(state)){if(advanceTimer){clearInterval(advanceTimer);advanceTimer=null;}const prior=host.querySelector('#ecmGradeOut');if(prior&&(!state.lastGrade||state.lastGrade.passed))prior.innerHTML='';}}

    if (missionId === 'U01') {
      const ep=activeU01(state),n=u01Guidance(state);
      host.querySelector('#ecmInvalidBox').innerHTML='<div class="ecm-card"><b>Серия '+ep.id+' · '+state.stationId+'</b><br>Записано: '+ep.records.length+'/12. '+(state.passed?'Система принята.':ep.refusal?'Измеренный отказ сохранён. Верните исходную схему.':n?'Следующее измерение: '+esc(n.label):state.stationId==='D1'?'Перейдите на D2.':'Оформите результат контроля.')+'</div>';
      if(exSt) exSt.textContent='Необязательное сравнение учебного журнала JSON; нативная передача прибора не требуется.';
    }
    if (missionId === 'F03') {
      const sel = host.querySelector('#f03BreakCode'); if (sel) sel.value = state.activeBreakCode;
      const free=host.querySelector('#f03FreeSurface');if(free)free.checked=Boolean(state.f03FreeSurface);
      if(!validateCompletedF03(state)){if(advanceTimer){clearInterval(advanceTimer);advanceTimer=null;}const old=host.querySelector('#ecmGradeOut');if(old&&(!state.lastGrade||state.lastGrade.passed))old.innerHTML='';}
      const rdb = host.querySelector('#f03RawDelBtn'); if (rdb) rdb.textContent = state.rawDeleted ? 'Восстановить сырые (тест)' : 'Удалить сырые (тест отказа)';
      const model = buildF03Model(state);
      const tb = host.querySelector('#f03TinBox'); if (tb) tb.innerHTML = buildF03TinSvg(model);
      const pb = host.querySelector('#f03ProfileBox'); if (pb) pb.innerHTML = buildF03SectionSvg(model.section);
    }

    if (isU02) {
      renderU02Field({host,state,commit:()=>{persist();syncDynamicObjects();if(iframeReady)sendInit();renderJournal()},
        showInstrument:()=>setMode('instrument'),setOverview:(kind)=>{
          setMode('overview');
          if(kind==='street')positionOverview([46,28,5],[52,36,2],40);
          else if(state.u02.phase==='observe'){const p=spec.stations[state.stationId].enu;positionOverview([p[0]-5,p[1]-7,p[2]+3], [p[0],p[1],p[2]+.8],42)}
          viewer?.renderNow({forceShadow:true});renderArrows();
        }});
      renderArrows();return;
    }

    const list = host.querySelector('#ecmLogList');
    if (!state.observations.length) {
      list.innerHTML = `<div class="ecm-empty">Измерений пока нет. Откройте прибор, настройте фокус и нажмите ${spec.edmRequired === 'NP' ? 'MSR2' : 'MSR1'}.</div>`;
    } else {
      list.innerHTML = [...state.observations].reverse().map(o => {
        const lbl = spec.nodeLabels[o.nodeName] || o.nodeName;
        const cls = o.kind === 'hold' ? 'ecm-obs hold' : (o.kind === 'wrong' || o.kind === 'occluder') ? 'ecm-obs wrong' : 'ecm-obs';
        const codeTag = o.breakCode && o.breakCode !== 'обычная' ? ` · [${o.breakCode}]` : '';
        return `<div class="${cls}">
          <strong>${esc(o.id)} [${esc(o.stationId)}] · ${esc(lbl)}${esc(codeTag)}</strong>
          <small>E=${o.enu?.[0]?.toFixed(3)} · N=${o.enu?.[1]?.toFixed(3)} · H=${Number(o.hAbs ?? 0).toFixed(3)}</small>
          <small>SD=${o.distance?.toFixed(3) ?? '—'} м · ГК=${o.haDeg?.toFixed(2) ?? '—'}° · ${esc(o.edmMode)}</small>
        </div>`;
      }).join('');
    }
    renderArrows();
  };

  const applyGuideModeUI = () => {
    const isCtrl = state.mode === 'control';
    stage.classList.toggle('mode-control', isCtrl);
    const tb = host.querySelector('#ecmBtnModeToggle');
    tb.textContent = isCtrl ? 'Контроль' : 'Обучение';
    tb.classList.toggle('active', !isCtrl);
    renderArrows();
  };

  const setMode = (mode) => {
    activeMode = mode;
    stage.classList.toggle('mode-overview', mode === 'overview');
    stage.classList.toggle('mode-instrument', mode === 'instrument');
    host.querySelector('#ecmBtnOverview').classList.toggle('active', mode === 'overview');
    host.querySelector('#ecmBtnInst').classList.toggle('active', mode === 'instrument');
    if (mode === 'instrument' && !frame.src) frame.src = buildInstrumentUrl();
    if(mode==='overview'&&!viewer){requestOverview();return;}
    if (mode === 'overview') { viewer?.renderNow({ forceShadow: true }); updateStatsChip(); renderArrows(); }
  };

  const setStation = (stId) => {
    if(isU02){const u=ensureU02(state);const r=eventU02(state,{type:'setup',setupId:stId,revision:u.revision+1});if(r.ok){persist();syncDynamicObjects();if(iframeReady)sendInit();renderJournal()}return r;}
    if (missionId === 'U01' && state.passed) return false;
    if (missionId === "U01" && !u01CanStation(state,stId)) { lastRejection=recordRej(state,"Завершите независимую серию D1 перед переходом на D2."); persist(); renderJournal(); return false; }
    if(missionId==='F04'){f04SwitchStation(state,stId);lastPartnerObsId=null;}
    else {if(missionId==='F05')f05SetStation(state,stId);state.stationId = stId;}
    // F04 partner remains at its actual commanded coordinates when switching station.
    if (missionId === 'F05' && stId === 'ST2') setPartnerEnu(state, ...bldToEnu(6.0, -2.0, 0.0));
    persist();
    if (!isU02 && spec.stations[stId]) viewer?.updateTransform('ext-instrument', { position: spec.stations[stId].enu });
    syncDynamicObjects();
    for (const b of host.querySelectorAll('[data-station]')) b.classList.toggle('active', b.dataset.station === stId);
    const u02Sel = host.querySelector('#u02SetupSel'); if (u02Sel && U02_SETUPS.some(s => s.id === stId)) u02Sel.value = stId;
    if (iframeReady) sendInit();
    renderJournal();
  };

  const stBar = host.querySelector('#ecmStationBtns');
  if (!isU02) {
    for (const s of Object.values(spec.stations)) {
      const b = document.createElement('button');
      b.className = 'ecm-btn' + (s.id === state.stationId ? ' active' : '');
      b.dataset.station = s.id; b.textContent = s.id; b.title = s.label;
      b.onclick = () => setStation(s.id);
      stBar.append(b);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if(missionId==='F05'&&e.source!==frame.contentWindow)return;
    const d = e.data;
    if (!d?.type) return;
    if(missionId==='F03'){if(e.source!==frame.contentWindow)return;if(d.type==='ec:f03-station-ready'){f03SetupAck=(d.stationId===state.stationId&&d.f03SessionToken===f03SessionToken&&d.f03SetupToken===f03SetupToken);return;}}
    if (missionId === 'U01' && d.type.startsWith('ec:') && e.source !== frame.contentWindow) return;
    if (missionId === 'U01' && state.passed && ['ec:observation','ec:shot-rejected','ec:export-result','ec:import-result'].includes(d.type)) return;
    if(isU02&&(!d.type.startsWith('dl:')||e.source!==frame.contentWindow))return;
    if (d.type === 'ec:ready' || d.type === 'dl:ready') {
      iframeReady = true; sendInit();
      if(missionId==='F05'&&f05PendingTransfer){postToInst(f05PendingTransfer);f05PendingTransfer=null;}
    } else if (d.type === 'ec:observation') {
      if (missionId === 'U01' && (d.obs?.u01Token!==u01Token || d.obs?.u01Epoch!==activeU01(state).id || d.obs?.stationId!==state.stationId)) return;
      if(missionId==='F03'&&(!f03SetupAck||!d.obs||d.obs.stationId!==state.stationId||d.obs.f03SessionToken!==f03SessionToken||d.obs.f03SetupToken!==f03SetupToken)){lastRejection=recordRej(state,'F03: отсчёт не относится к подтверждённой текущей установке.');persist();renderJournal();return;}
      if (d.obs.kind !== 'hold') lastRejection = null;
      const rec = recordObs(state, d.obs);
      if (missionId === 'U01' && !rec) { lastRejection=recordRej(state,'Измерение не входит в текущую серию: проверьте ориентирование, станцию, отражатель и повтор.'); persist(); renderJournal(); return; }
      if(missionId==='F03'&&!rec){lastRejection=state.rejections.at(-1);persist();renderJournal();return;}
      if (d.obs.nodeName === 'MEAS_PARTNER_PRISM') lastPartnerObsId = rec.id;
      persist(); renderJournal();
    } else if (d.type === 'ec:shot-rejected' || d.type === 'dl:rejected') {
      lastRejection = recordRej(state, d.reason, d.detail || {});
      persist(); renderJournal();
    } else if (d.type === 'dl:reading') {
      if(!isU02)return;
      const r=recordU02(state,d.row);
      lastRejection=r.ok?null:recordRej(state,r.reason);
      postToInst({type:'dl:ack',ok:r.ok,reason:r.reason,row:r.ok?d.row:null});
      persist();syncDynamicObjects();renderJournal();if(r.ok&&iframeReady)sendInit();
    } else if (d.type === 'ec:export-result' || d.type === 'dl:export-result') {
      if(isU02)return;
      if(missionId==='F05'&&!acceptF05Export(state,d)){host.querySelector('#exStatus').textContent='Выгрузка не соответствует текущим измерениям.';persist();return;}
      state.lastExportPayload = d.payload ?? d.tsv ?? '';
      const ta = host.querySelector('#exPayload'); if (ta) ta.value = state.lastExportPayload;
      const st = host.querySelector('#exStatus');
      if (st) st.innerHTML = `Экспортировано: <b>${esc(d.count)} строк</b> · теперь нажмите «Обратный импорт и сверка».`;
      persist();
    } else if (d.type === 'ec:import-result' || d.type === 'dl:import-result') {
      if(isU02)return;
      if(missionId==='F05'){const ok=acceptF05Import(state,d);host.querySelector('#exStatus').textContent=ok?'Импорт полностью совпадает с актуальной выгрузкой.':'Не подтверждён актуальный файл.';persist();renderJournal();return;}
      state.exportImportVerified = Boolean(d.ok);
      const st = host.querySelector('#exStatus');
      if (st) st.innerHTML = d.ok ? `Статус: <b>Подтверждён ✓ (${d.count} строк)</b>` : `Ошибка импорта: <b>${esc(d.reason)}</b>`;
      persist(); renderJournal();
    }
  });

  // UI handlers
  host.querySelector('#ecmBtnOverview').onclick = () => setMode('overview');
  host.querySelector('#ecmBtnInst').onclick = () => setMode('instrument');
  host.querySelector('#ecmSmsGoInst').onclick = () => setMode('instrument');
  host.querySelector('#ecmSmsCloseInst').onclick = () => {
    setMode('overview');
    positionOverview(spec.closeCam.position, spec.closeCam.target, spec.closeCam.fov);
    viewer?.renderNow({ forceShadow: true }); renderArrows();
  };
  const u02WallBtn = host.querySelector('#u02WallBtn');
  if (u02WallBtn) u02WallBtn.onclick = () => {
    setMode('overview');
    positionOverview(spec.closeCam.position, spec.closeCam.target, spec.closeCam.fov);
    viewer?.renderNow({ forceShadow: true }); renderArrows();
  };
  const changeU01Swap = v => {
    if(missionId!=='U01'||state.passed)return false;
    const result=switchU01Epoch(state,v);
    if(!result.ok){lastRejection=recordRej(state,result.reason);persist();renderJournal();return false;}
    if(!result.unchanged){lastRejection=null;host.querySelector('#ecmGradeOut').innerHTML='';setStation('D1');}
    persist();syncDynamicObjects();renderJournal();return true;
  };
  const u01SwapBtn = host.querySelector('#u01SwapBtn');
  if (u01SwapBtn) u01SwapBtn.onclick = () => changeU01Swap(!state.u01SwapTrap);
  const u02Sel = host.querySelector('#u02SetupSel');
  if (u02Sel) u02Sel.onchange = (e) => setStation(e.target.value);

  host.querySelector('#ecmBtnOrder').onclick = () => orderDlg.showModal();
  host.querySelector('#ecmSmsOrder').onclick = () => orderDlg.showModal();
  host.querySelector('#ecmCloseOrder').onclick = () => orderDlg.close();
  host.querySelector('#ecmBtnModeToggle').onclick = () => { state.mode = state.mode === 'training' ? 'control' : 'training'; persist(); applyGuideModeUI(); if(isU02&&iframeReady)sendInit(); };
  const getDevStatus = () => {
    const baseStatus = routeOpts.devMode
      ? getDevMissionStatus(missionId, localStorage)
      : {
          missionId,
          storageScope,
          affectsCareer: false,
          storageKeys,
          hasSave: Boolean(localStorage.getItem(storageKeys.stateKey)),
          runNumber: Number(state.devRunNumber || 1),
          stationId: state.stationId,
          mode: state.mode,
          observationsCount: isU02 ? Object.keys(state.dlReadings).length : state.observations.length,
          rejectionsCount: state.rejections.length,
          passed: Boolean(state.passed),
          updatedAt: Date.now(),
        };
    return {
      ...baseStatus,
      apiVersion: DEV_API_VERSION,
      devMode: routeOpts.devMode,
      activeMode,
      stationId: state.stationId,
      mode: state.mode,
      passed: Boolean(state.passed),
      observationsCount: isU02 ? Object.keys(state.dlReadings).length : state.observations.length,
      rejectionsCount: state.rejections.length,
      runNumber: Number(state.devRunNumber || baseStatus.runNumber || 1),
      iframeReady,
    };
  };

  const resetMission = ({ reload = false, keepMode = false } = {}) => {
    if (advanceTimer) { clearInterval(advanceTimer); advanceTimer = null; }
    const prevMode = state.mode;
    const res = routeOpts.devMode
      ? resetDevMission(missionId, { storage: localStorage })
      : (() => {
          clearState0610(missionId, localStorage, { storagePrefix });
          return {
            ok: true,
            missionId,
            removedKeys: [storageKeys.stateKey],
            nextRunNumber: Number(state.devRunNumber || 1) + 1,
            storageScope,
            affectsCareer: false,
          };
        })();

    if (reload) {
      location.reload();
      return { ...res, reloaded: true };
    }

    const fresh = createState0610(missionId, {
      storage: null,
      storagePrefix,
      storageScope,
      devRunNumber: res.nextRunNumber,
    });
    if (keepMode) fresh.mode = prevMode;
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, fresh);

    lastRejection = null;
    lastPartnerObsId = null;
    try{localStorage.removeItem(draftKey);}catch{}

    // Clear form inputs, exchange textarea, partner helpers, and banners
    for (const el of host.querySelectorAll('#ecmSubmitFields input, #ecmSubmitFields select')) {
      el.value = '';
    }
    for (const sel of ['#exPayload', '#calcU', '#calcV', '#mvDu', '#mvDv', '#offMark']) {
      const el = host.querySelector(sel);
      if (el) el.value = '';
    }
    for (const sel of ['#calcOut', '#stkStatus']) {
      const el = host.querySelector(sel);
      if (el) el.textContent = '';
    }
    const gOut = host.querySelector('#ecmGradeOut');
    if (gOut) gOut.innerHTML = '';

    // Unload iframe cleanly so next Instrument click boots a fresh sandboxed run
    iframeReady = false;
    frame.removeAttribute('src');

    const devBadge = host.querySelector('#ecmDevBadge');
    if (devBadge) devBadge.textContent = `DEV · #${state.devRunNumber}`;

    setMode('overview');
    setStation(state.stationId);
    positionOverview(spec.overviewCam.position, spec.overviewCam.target, spec.overviewCam.fov);
    syncDynamicObjects();
    applyGuideModeUI();
    persist();
    renderJournal();
    updateStatsChip();

    const payload = { ...res, runNumber: state.devRunNumber, reloaded: false };
    notifyHost({ type: 'geolab:dev:mission-reset', ...payload });
    return payload;
  };

  host.querySelector('#ecmBtnReset').onclick = () => resetMission({ reload: false });

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    const d = e.data;
    if (!d?.type?.startsWith('geolab:dev:')) return;
    if (d.type === 'geolab:dev:reset-mission') {
      const targetId = d.missionId || missionId;
      const result = targetId === missionId
        ? resetMission({ reload: Boolean(d.reload), keepMode: Boolean(d.keepMode) })
        : resetDevMission(targetId, { storage: localStorage });
      if (e.source && typeof e.source.postMessage === 'function') {
        e.source.postMessage({ type: 'geolab:dev:reset-result', requestId: d.requestId ?? null, ...result }, location.origin);
      }
    } else if (d.type === 'geolab:dev:get-status') {
      if (e.source && typeof e.source.postMessage === 'function') {
        e.source.postMessage({ type: 'geolab:dev:status', requestId: d.requestId ?? null, status: getDevStatus() }, location.origin);
      }
    }
  });

  for (const tb of host.querySelectorAll('.ecm-tabs button')) {
    tb.onclick = () => {
      for (const b of host.querySelectorAll('.ecm-tabs button')) b.classList.toggle('active', b === tb);
      for (const p of host.querySelectorAll('.ecm-panel')) p.classList.toggle('active', p.id === `tab-${tb.dataset.tab}`);
    };
  }

  // Export / Import round-trip handlers (ensure iframe loaded!)
  const ensureIframeAndSend = (msg) => {
    if(missionId==='F05'&&!iframeReady){f05PendingTransfer=msg;if(!frame.src)frame.src=buildInstrumentUrl();host.querySelector('#exStatus').textContent='Ожидаем настоящий прибор для передачи файла…';return;}
    if (!frame.src) frame.src = buildInstrumentUrl();
    if (iframeReady) postToInst(msg);
    else {
      // Fallback pure-format preview message when iframe hasn't finished booting yet
      if (msg.type === 'ec:export-job') {
        const obsList = msg.observations;
        const header = 'id\tstation\tnode\tkind\tedm\tE_m\tN_m\tH_m\tSD_m\tHA_deg\tVA_deg\tcode';
        const payload = [header, ...obsList.map(o => `${o.id}\t${o.stationId}\t${o.nodeName}\t${o.kind}\t${o.edmMode}\t${o.enu?.[0]??''}\t${o.enu?.[1]??''}\t${o.hAbs??''}\t${o.distance??''}\t${o.haDeg??''}\t${o.vaDeg??''}\t${o.breakCode||''}`)].join('\r\n');
        state.lastExportPayload = payload;
        host.querySelector('#exPayload').value = payload;
        host.querySelector('#exStatus').innerHTML = `Экспортировано: <b>${obsList.length} строк</b> · нажмите «Обратный импорт».`;
        persist();
      } else if (msg.type === 'dl:export-req') {
        const header = 'job\tsetup\tleg\trole\tpoint\trod_m\tdist_m';
        const payload = [header, ...msg.rows.map(r => `U02_G06\t${r.setupId}\t${r.leg}\t${r.role}\t${r.pointName}\t${r.rod.toFixed(4)}\t${r.dist.toFixed(3)}`)].join('\r\n');
        state.lastExportPayload = payload;
        host.querySelector('#exPayload').value = payload;
        host.querySelector('#exStatus').innerHTML = `Экспортировано TSV: <b>${msg.rows.length} строк</b> · нажмите «Обратный импорт».`;
        persist();
      } else {
        const txt = String(msg.payload || msg.tsv || '').trim();
        const lines = txt.split(/\r?\n/).filter(Boolean);
        const ok = lines.length >= 2 && (lines[0].startsWith('id\tstation\tnode') || lines[0].startsWith('job\tsetup\tleg\trole'));
        state.exportImportVerified = ok;
        host.querySelector('#exStatus').innerHTML = ok ? `Статус: <b>Подтверждён ✓ (${lines.length - 1} строк)</b>` : 'Неверный формат импорта.';
        persist(); renderJournal();
      }
    }
  };
  if(missionId==='F05'){const t=host.querySelector('#tab-exchange');if(t){const h=t.querySelector('h4'),p=t.querySelector('p');if(h)h.textContent='Выгрузка ведомости (необязательно)';if(p)p.textContent='Можно перепроверить актуальную ведомость через настоящий прибор. Приёмка F05 зависит от измерений и восстановления линий.';}}
  host.querySelector('#btnDoExport').onclick = () => {
    if(missionId==='F05'){ensureIframeAndSend(startF05Export(state));persist();return;}
    if(missionId==='F04'){const payload=f04ExpectedTransfer(state);state.lastExportPayload=payload;state.exportImportVerified=false;host.querySelector('#exPayload').value=payload;host.querySelector('#exStatus').textContent='Учебный журнал сформирован. Обратная сверка — по желанию.';persist();return;}
    if(missionId==='U01'){const p=u01Protocol(state);if(!state.passed)state.lastExportPayload=p;host.querySelector('#exPayload').value=p;host.querySelector('#exStatus').textContent='Учебный журнал JSON сохранён в поле. Это не файл прибора.';if(!state.passed)persist();return;}
    if (isU02) return; // replaced by U02 authentic worksheet download
    else ensureIframeAndSend({ type: 'ec:export-job', observations: state.observations });
  };
  if(missionId==='U01'){host.querySelector('#tab-exchange h4').textContent='Учебный журнал контроля (необязательно)';host.querySelector('#tab-exchange p').textContent='JSON: полный сырой журнал, ориентирование и заключение. Не является USB-файлом FOCUS.';host.querySelector('#btnDoExport').textContent='Показать журнал JSON';host.querySelector('#btnDoImport').textContent='Сравнить весь журнал';}
  host.querySelector('#btnDoImport').onclick = () => {
    const txt = host.querySelector('#exPayload').value;
    if(missionId==='F05'){const msg=startF05Import(state,txt);if(!msg){host.querySelector('#exStatus').textContent='Файл не совпадает с актуальной выгрузкой.';return;}ensureIframeAndSend(msg);return;}
    if(missionId==='F04'){const ok=f04MarkVerifiedTransfer(state,txt);host.querySelector('#exStatus').textContent=ok?'Журнал точно совпадает с текущими наблюдениями.':'Строки, числа или единицы журнала не совпадают.';persist();renderJournal();return;}
    if(missionId==='U01'){let same=false;try{same=JSON.stringify(JSON.parse(txt))===JSON.stringify(JSON.parse(u01Protocol(state)));}catch{}host.querySelector('#exStatus').textContent=same?'Полное содержимое журнала совпадает. Это не нативный импорт.':'Содержимое журнала не совпадает.';return;}
    if (isU02) return; // no fabricated transfer verification
    else ensureIframeAndSend({ type: 'ec:import-job', payload: txt });
  };

  if (missionId === 'F03') {
    host.querySelector('#f03BreakCode').onchange = (e) => { state.activeBreakCode = e.target.value; persist(); guidePRE(); };
    host.querySelector('#f03FreeSurface').onchange=(e)=>{state.f03FreeSurface=Boolean(e.target.checked);postToInst({type:'ec:f03-free-surface',enabled:state.f03FreeSurface,f03SessionToken,f03SetupToken});persist();};
    const exchangeTab=host.querySelector('[data-tab="exchange"]');if(exchangeTab)exchangeTab.hidden=true;
    host.querySelector('#f03RawDelBtn').onclick = () => { setRawDeletedFlag(state, !state.rawDeleted); persist(); renderJournal(); };
  }

  if (missionId === 'F04' || missionId === 'F05') {
    host.querySelector('#btnCalc').onclick = () => {
      const u = parseRuNum(host.querySelector('#calcU').value);
      const v = parseRuNum(host.querySelector('#calcV').value);
      const out = host.querySelector('#calcOut');
      if (!Number.isFinite(u) || !Number.isFinite(v)) { out.textContent = 'Введите числа u и v.'; return; }
      const [e, n] = bldToEnu(u, v, 0);
      out.textContent = `ENU: E=${e.toFixed(3)}, N=${n.toFixed(3)} · Сеть: X=${(1000+n).toFixed(3)}, Y=${(2000+e).toFixed(3)}`;
    };
    for (const b of host.querySelectorAll('[data-mv]')) {
      b.onclick = () => { const [du, dv] = b.dataset.mv.split(',').map(Number); movePartnerBld(state, du, dv); if(missionId==='F04')lastPartnerObsId=null; persist(); syncDynamicObjects(); renderJournal(); };
    }
    host.querySelector('#btnMoveRel').onclick = () => {
      const delta=readPartnerMove(host.querySelector('#mvDu').value,host.querySelector('#mvDv').value);
      const status=host.querySelector('#stkStatus');
      if(!delta){status.textContent='Веха не перемещена: укажите числовые смещения в метрах; пустая ось означает 0.';return;}
      movePartnerBld(state,...delta);status.textContent='Веха перемещена. Выполните новый замер.';
      if(missionId==='F04')lastPartnerObsId=null;
      persist(); syncDynamicObjects(); renderJournal();
    };
  }
  if (missionId === 'F04') {
    host.querySelector('#btnPlaceBB').onclick = () => {
      const slot = host.querySelector('#bbSlot').value;
      const status = host.querySelector('#stkStatus');
      const r = placeBatterboard(state, slot, lastPartnerObsId);
      if (!r.ok) { lastRejection = recordRej(state, r.reason); status.textContent = r.reason; status.style.color = '#ffaba4'; persist(); renderJournal(); return; }
      status.textContent = `${slot} закреплена по ${r.batterboard.obsId} (ошибка ${r.batterboard.errMm.toFixed(1)} мм).`;
      lastPartnerObsId=null;
      lastRejection=null;
      status.style.color = '#63e3cd'; persist(); syncDynamicObjects(); renderJournal();
    };
  }
  if (missionId === 'F05') {
    host.querySelector('#btnPlaceOff').onclick = () => {
      const slot = host.querySelector('#offSlot').value;
      const mark = host.querySelector('#offMark').value;
      const status = host.querySelector('#stkStatus');
      const r = placeOffsetStake(state, slot, lastPartnerObsId, mark);
      if (!r.ok) { lastRejection = recordRej(state, r.reason); status.textContent = r.reason; status.style.color = '#ffaba4'; persist(); renderJournal(); return; }
      status.textContent = `${slot} закреплена по ${r.stake.obsId} (ошибка ${r.stake.errMm.toFixed(1)} мм).`;
      lastRejection=null;
      status.style.color = '#63e3cd'; persist(); syncDynamicObjects(); renderJournal();
    };
  }

  const renderGradeBanner = (grade, { startCountdown = false } = {}) => {
    const out = host.querySelector('#ecmGradeOut');
    if (!grade) { out.innerHTML = ''; return; }
    if (grade.passed) {
      const nextHref = routeOpts.devMode && spec.brief.nextRoute !== 'index.html'
        ? `${spec.brief.nextRoute}?dev=1`
        : spec.brief.nextRoute;
      const shouldCountdown = startCountdown && (!routeOpts.devMode || routeOpts.autoAdvance) && spec.brief.nextRoute !== 'index.html';
      const titleText = routeOpts.devMode ? '✓ ЗАДАНИЕ ПРИНЯТО (DEV)' : '✓ ЗАДАНИЕ ПРИНЯТО';
      const noteHtml = routeOpts.devMode ? '<div style="font-size:10.5px;color:#9fc8ff;margin-top:4px">Карьерный прогресс не изменён.</div>' : '';
      out.innerHTML = `<div class="ecm-pass-banner"><b>${titleText}</b><br>${esc(grade.summary)}${noteHtml}
        <div class="ecm-group" style="margin-top:8px">
          ${routeOpts.devMode ? '<button class="ecm-btn active" id="ecmPassReplayBtn">Пройти заново</button>' : ''}
          <a class="ecm-btn ${routeOpts.devMode ? '' : 'active'}" href="${nextHref}">${esc(spec.brief.nextLabel)}</a>
          ${shouldCountdown ? '<button class="ecm-btn" id="ecmCancelAdv">Отмена (<span id="ecmAdvSec">4</span>с)</button>' : ''}
        </div></div>`;
      const replayBtn = host.querySelector('#ecmPassReplayBtn');
      if (replayBtn) replayBtn.onclick = () => resetMission({ reload: false });
      if (routeOpts.devMode && startCountdown) {
        notifyHost({
          type: 'geolab:dev:mission-passed',
          missionId,
          storageScope: 'dev',
          affectsCareer: false,
          runNumber: state.devRunNumber,
          summary: grade.summary,
        });
      }
      if (shouldCountdown) {
        let sec = 4;
        if (advanceTimer) clearInterval(advanceTimer);
        advanceTimer = setInterval(() => {
          sec -= 1;
          const el = host.querySelector('#ecmAdvSec'); if (el) el.textContent = String(sec);
          if (sec <= 0) { clearInterval(advanceTimer); advanceTimer = null; if(missionId!=='F03'||validateCompletedF03(state))location.href = nextHref; }
        }, 1000);
        const cb = host.querySelector('#ecmCancelAdv');
        if (cb) cb.onclick = () => { clearInterval(advanceTimer); advanceTimer = null; cb.remove(); };
      }
    } else {
      out.innerHTML = `<div class="ecm-reject-banner" style="margin-top:9px"><b>✕ ОТКЛОНЕНО</b><br>${esc(grade.summary)}<ul style="margin:6px 0 0;padding-left:18px">${grade.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    }
  };

  let acceptingCareerReceipt=false;
  const confirmCareerReceipt=grade=>{
    if(!production||acceptingCareerReceipt)return;
    const receipt=structuredClone(state),btn=host.querySelector('#ecmBtnSubmit');
    acceptingCareerReceipt=true;btn.disabled=true;
    Promise.resolve(onAccepted({projectId:careerProject,missionId,state:receipt})).then(ack=>{
      if(!ack?.accepted)throw Error('Журнал не принят.');
      const out=host.querySelector('#ecmGradeOut');
      if(!out)throw Error('Нет поля результата.');
      out.replaceChildren(document.createTextNode(ack.next?'Задание принято. Следующая площадка загружается…':'Задание принято.'));
      if(!ack.next&&missionId==='U02'){
        const a=document.createElement('a');a.textContent='Главное меню';a.href='../../home/index.html';a.className='ecm-btn';a.style.marginTop='10px';out.append(document.createElement('br'),a);
      }
    }).catch(e=>{
      // Retain every real observation and validated local receipt. Retry same core callback.
      btn.disabled=false;renderGradeBanner({...grade,passed:false,errors:[String(e.message)],summary:'Результат сохранён локально. Повторите подтверждение.'},{startCountdown:false});
    }).finally(()=>{acceptingCareerReceipt=false;});
  };
  const submitSubmission = (extra = {}) => {
    let grade;
    if (missionId === 'F03') grade = gradeF03(state, { checkH: host.querySelector('#subCheckH').value, deltaMm: host.querySelector('#subDeltaMm').value });
    else if (missionId === 'F04') grade = gradeF04(state, { crewVerdict: host.querySelector('#subCrewVerdict').value, crewShiftMm: host.querySelector('#subCrewShift').value, hdK1A1: host.querySelector('#subHdK1A1').value, diagM: host.querySelector('#subDiag').value });
    else if (missionId === 'F05') grade = gradeF05(state, { spanM: host.querySelector('#subSpan').value, offsetM: host.querySelector('#subOff').value, direction: host.querySelector('#subDir').value });
    else if (missionId === 'U01') grade = gradeU01(state, { controlPointId: host.querySelector('#u01Ctrl').value, side1: host.querySelector('#u01S1').value, side2: host.querySelector('#u01S2').value, diag: host.querySelector('#u01Diag').value, extModMm: host.querySelector('#u01ExtMm').value, revision: host.querySelector('#u01Rev').value, revisionDate: host.querySelector('#u01RevDate').value, verdict: host.querySelector('#u01Verdict').value });
    else grade = gradeU02(state, { wallLabel: host.querySelector('#u02WallLbl').value, wallMarkH: host.querySelector('#u02WallH').value, planeLabel: host.querySelector('#u02PlaneLbl').value, designPlaneH: host.querySelector('#u02PlaneH').value, diffMm: host.querySelector('#u02DiffMm').value, misclosureMm:host.querySelector('#u02Misclosure').value, method:host.querySelector('#u02Method').value, verdict: host.querySelector('#u02Verdict').value, ...extra });
    if(missionId==='F04')syncDynamicObjects();
    persist(); renderJournal();
    if(missionId!=='U01'){if(grade.passed){try{localStorage.removeItem(draftKey);}catch{}}else saveDraft();}
    if(production&&grade.passed) confirmCareerReceipt(grade);
    else renderGradeBanner(grade, { startCountdown: grade.passed });
    return grade;
  };
  host.querySelector('#ecmBtnSubmit').onclick = () => submitSubmission();
  if(production){
    for(const id of ['ecmBackIdx','ecmBtnModeToggle','ecmBtnReset']){const el=host.querySelector('#'+id);if(el)el.hidden=true;}
  }

  if(direct)setMode('instrument');
  updateStatsChip(); syncDynamicObjects(); renderJournal(); applyGuideModeUI();
  if (state.lastGrade && !production) renderGradeBanner(state.lastGrade, { startCountdown: false });
  if (production && state.passed && state.lastGrade?.passed) confirmCareerReceipt(state.lastGrade);

  const devApi = {
    apiVersion: DEV_API_VERSION,
    missionId,
    devMode: routeOpts.devMode,
    storageScope,
    storageKeys,
    getRoutes: () => getDevMissionRoutes(new URL('./', root).href),
    getStatus: getDevStatus,
    reset: resetMission,
    resetMission: (id = missionId, opts = {}) => (id === missionId ? resetMission(opts) : resetDevMission(id, { storage: localStorage })),
    resetAll: () => resetAllDevMissions({ storage: localStorage }),
    listStorageKeys: () => listDevStorageKeys(missionId, localStorage),
  };
  if(!production)window.GeoLabDevMission = devApi;
  if (routeOpts.devMode) {
    notifyHost({ type: 'geolab:dev:ready', missionId, apiVersion: DEV_API_VERSION, status: getDevStatus() });
  }

  return {
    spec, state, get viewer(){return viewer;}, setMode, setStation,
    devMode: routeOpts.devMode,
    storageScope,
    storageKeys,
    reset: resetMission,
    getDevStatus,
    setGuideMode: (m) => { state.mode = m; persist(); applyGuideModeUI(); },
    setBreakCode: (c) => { state.activeBreakCode = c; persist(); renderJournal(); },
    setObsBreakCode: (id, c) => { setObsBreakCode(state, id, c); persist(); renderJournal(); },
    setRawDeleted: (v) => { setRawDeletedFlag(state, v); persist(); renderJournal(); },
    setSwapTrap: (v) => missionId==='U01' ? changeU01Swap(Boolean(v)) : false,
    setPartnerEnu: (e, n) => { setPartnerEnu(state, e, n); persist(); syncDynamicObjects(); },
    placeBatterboard: (slot, obsId) => { const r = placeBatterboard(state, slot, obsId || lastPartnerObsId); persist(); syncDynamicObjects(); return r; },
    placeOffsetStake: (slot, obsId, mark) => { const r = placeOffsetStake(state, slot, obsId || lastPartnerObsId, mark); persist(); syncDynamicObjects(); return r; },
    getCityBuildingCount: () => cityBuildingCount,
    submitSubmission,
    isIframeReady: () => iframeReady,
    getStats: () => viewer?.getStats(),
  };
}
