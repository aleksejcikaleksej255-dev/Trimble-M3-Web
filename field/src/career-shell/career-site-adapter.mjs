/* GeoLab · Карьера геодезиста — dedicated scene adapter for career-visible-site@258f096.
   Connects real Blender 3D 5-floor site, full-screen «Обзор стройки» mode with return-to-station,
   verified GLB load inventory, day/evening/night lighting rig, opt-in live construction motion,
   honest 2D SVG fallback diagnostics, and authoritative projectWorld stage projection.
   Strictly read-only wrt window.GeoCareer: never duplicates core logic or mutates saves. */
import { createRenderer } from '../career-final-early-immersive/renderer-final.mjs?v=station-map1-workface-rig1';
import {fromPinnedCore, CORE as OPTIC_CORE} from '../career-optical-live-reference/target-placement.mjs';
const SHARED_F01=true;
const OPTIC_MARKER='src/career-optical-live-reference/f01-prism.glb';
const OPTIC_MARKER_SHA='f967f4dfb4ff071daa93d1e2e42f0d09f65f46d81a14bae1466bcb9e3e89768b';
import {startArrival, PURPOSE} from './career-intro-context.mjs';
import {EARLY_FAR_PROFILE, FAR_ASSETS, DETAIL} from '../career-final-early-immersive/final-config.mjs';
import {compileCollider,poseCollider,firstHit} from './living-collider.mjs';
import {norm,cross as vectorCross,place,mul,trs,point} from '../career-live-viewer/math.mjs';
import { parseGLB,collectMeshes,accessor } from '../career-live-viewer/glb.mjs';
import {visualM3Pose} from './m3-articulation.mjs?v=m3-ground1';
import {installNativeFirstWorld} from '../../dot-props/native-f01/native-first-world.mjs';
import {applyAntigravityCity} from '../../dot-props/native-f01-look/city-antigravity.mjs';
import {installF02World, F02_POINTS, F02_RIG_AXIS_M, F02_VISUAL_ENABLED} from '../../f02-visual/f02-world.mjs';
import { add, sub, scale } from '../career-live-viewer/math.mjs';
import { createVisibleNightRig, packUniforms } from '../career-visible-night-rig/visible-night-rig.mjs?v=workface-rig1';
import { createShiftLighting } from '../career-shift-lighting/shift-lighting.mjs';
import {createEarlyStage5Motion} from '../career-early-live-motion/early-motion.mjs';
import {daylight} from '../career-bright-day-lookdev/bright-config.mjs';
import { projectWorld, diffWorld } from '../career-world-state/world-state.mjs';

const SITE_CFG = typeof window !== 'undefined' && window.GeoCareerSiteConfig ? window.GeoCareerSiteConfig : {};
// Capture the frame contract before the shell can change its mission URL.
const scopedF01=window.parent!==window&&new URLSearchParams(location.search).get('missionScope')==='F01'&&new URLSearchParams(location.search).get('mission')==='F01';
const SITE_ROOT = new URL(SITE_CFG.siteRoot || '../../', import.meta.url);
const MANIFEST_URL = new URL(SITE_CFG.manifestUrl || 'tools/career-early-construction-courtyard/manifest-stage5-early-workface.json', SITE_ROOT);
const VIEWER_FULL_URL = SITE_CFG.viewerUrl
  ? new URL(SITE_CFG.viewerUrl, SITE_ROOT).href
  : new URL('src/career-live-night-viewer/index.html', SITE_ROOT).href;

import {cycle,events,serviceStage} from './earthworks.mjs';
import {attachCity} from './city-visual-traffic.mjs';
let cityLife=null;
const ACTOR_IDS = [...cycle(0).map(r=>r.id),'delivery-01', 'dozer-01', 'crane-main','street-east-optional','street-west-optional'];
let f02World = null;
let f02FlightActive = false;
let f02FlightStation = 'S1';
// F02 geometry: station/arrival
const F02_CAMERAS = [
  { id: 'F02-overview', position: [-88, -66, 29], target: [-27,13,1.3], fov: 48, label: 'Обзор хода F02 (Rp-А → T → Rp-Б)' },
  { id: 'S1',           position: [...F02_POINTS.S1], target: [F02_POINTS.T[0],F02_POINTS.T[1],F02_POINTS.S1[2]], fov: 48, label: 'Установка S1 (SOUTH DL-202)' },
  { id: 'S2',           position: [...F02_POINTS.S2], target: [F02_POINTS.RpB[0],F02_POINTS.RpB[1],F02_POINTS.S2[2]], fov: 48, label: 'Установка S2 (SOUTH DL-202)' },
  { id: 'F02-road',     position: [-54.0, -34.0, 4.2],  target: [-68.0, -22.0, 1.2], fov: 48, label: 'Западный въезд и репер Rp-А' },
];
const PRESET_BUTTONS = [
  ...(new URLSearchParams(location.search).has('district') ? [["city-quarter", "Район и стройка"], ["city-west", "Жилая улица"], ["city-east", "Деловая улица"], ["city-south", "Кафе у остановки"], ["city-north", "Северная площадь"]] : []),
  ['overview', 'Весь комплекс'],
  ['hero', '3/4 вид'],
  ['yard', 'Двор'],
  ['art-rough-eye','У техники'],
  ['K1', 'K1'],
  ['K4', 'K4'],
];
const SHIFT_BUTTONS = [
  ['day', 'День'],
  ['evening', 'Вечер'],
  ['night', 'Ночь'],
];
const FACT_LABELS = {
  'network.k3.hold': 'K3 на удержании',
  'datum.mark.installed': 'репер Rp-А/T защищён',
};

const finite3 = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const emptyAssets = () => ({
  expectedUniqueGLBs: 0,
  loadedUniqueGLBs: 0,
  expectedInstances: 0,
  loadedInstances: 0,
  totalBytes: 0,
  files: [],
});

function checkManifest(m) {
  if (m?.schema !== 'geolab.visible-site/v1' || m.units !== 'm' || m.stage !== 5 ||
      !Array.isArray(m.nodes) || !m.nodes.length || !Array.isArray(m.cameras) || !m.cameras.length) {
    throw new Error('Неподдерживаемая схема манифеста 3D-стройки.');
  }
  return m;
}

function hasWebGL2Support() {
  try {
    const test = document.createElement('canvas');
    return Boolean(test.getContext('webgl2'));
  } catch {
    return false;
  }
}

function shellQualityTier() {
  const q = document.querySelector('#careerApp')?.dataset?.csQuality || 'balanced';
  if (q === 'low') return 'mobile';
  if (q === 'high') return 'detail';
  return 'balanced';
}

function qualityRatio(tier) {
  const base = window.devicePixelRatio || 1;
  const raw = tier === 'mobile' ? Math.min(base, 0.8) : tier === 'detail' ? Math.min(base, 1.6) : Math.min(base, 1.05);
  const cssW = Math.max(1, window.innerWidth || 1280);
  const cssH = Math.max(1, window.innerHeight || 720);
  const budget = Math.sqrt(2073600 / Math.max(1, cssW * cssH));
  return Math.max(0.5, Math.min(raw, budget));
}

function reducedMotionActive() {
  const os = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flag = document.documentElement.dataset.csReduced === 'true';
  return Boolean(os || flag);
}

function formatMB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2).replace('.', ',') + ' МБ';
}

function projectFromCore(projectId) {
  const api = window.GeoCareer;
  if (!api || !projectId) return null;
  let snap;
  try { snap = api.snapshot(projectId); } catch { return null; }
  if (!snap) return null;
  const acceptedMissionIds = [];
  const siteFacts = [];
  if (snap.attempt?.fieldVersion === 1 && snap.attempt.accepted) {
    acceptedMissionIds.push('F01');
    if (snap.attempt.decision?.k3 === 'hold') siteFacts.push('network.k3.hold');
  }
  if (snap.f02?.result) {
    acceptedMissionIds.push('F02');
    siteFacts.push('datum.mark.installed');
  }
  return {
    world: projectWorld({
      projectId: snap.projectId || projectId,
      floorsBuilt: 5,
      acceptedMissionIds,
      siteFacts,
    }),
    siteFacts,
  };
}

let manifestProbe = null;
let cachedAssets = null;
let assetLoadPromise = null;
let currentMount = null;
let fallbackStage = null;

function exposeFallbackApi(reasonInfo) {
  window.GeoCareerSite3D = Object.freeze({
    mode: 'fallback-2d',
    get ready() { return false; },
    fallbackReason: Object.freeze({ ...reasonInfo }),
    assets: Object.freeze(emptyAssets()),
    getCamera: () => null,
    chooseCamera: () => false,
    setShift: () => false,
    getLighting: () => null,
    getLightingLock: () => false,
    getLightingError: () => reasonInfo.message || '',
    setMotionEnabled: () => false,
    getMotion: () => ({ ready: false, enabled: false, reason: 'fallback-2d', seconds: 0, records: [], error: reasonInfo.message }),
    getWorldState: () => null,
    getLastWorldDelta: () => null,
    diagnostics: () => ({ drawCalls: 0, triangles: 0, uniqueGLBs: 0, warnings: [], gpuError: 0, shadowSize: 0 }),
    isWorldOpen: () => false,
    openWorld: () => false,
    closeWorld: () => false,
    setInstrumentLock: () => false,
    isOverviewOpen: () => false,
    openOverview: () => false,
    closeOverview: () => false,
    getReturnLabel: () => '',
    renderNow: () => {},
  });
}

function mountFallbackNotice(stage, reasonInfo) {
  const svg = stage.querySelector('.cs-map-svg');
  if (svg) svg.removeAttribute('hidden');
  stage.classList.remove('has-site3d');
  stage.dataset.csSite3dState = 'fallback-2d';
  document.documentElement.classList.remove('cs-site3d-overview-open', 'cs-site3d-world-open');

  const mapPanel = stage.closest('.cs-map-panel');
  const staleBtn = mapPanel?.querySelector('#openSiteOverview');
  if (staleBtn) staleBtn.remove();
  const subtitle = mapPanel?.querySelector('.cs-map-subtitle');
  if (subtitle) {
    subtitle.textContent = '2D-схема (fallback · 3D-модели не загружены) · 260×200 м';
  }

  let notice = stage.querySelector('.cs-site3d-fallback');
  if (!notice) {
    notice = document.createElement('div');
    notice.className = 'cs-site3d-fallback';
    notice.setAttribute('role', 'status');
    stage.prepend(notice);
  }
  notice.replaceChildren();
  const title = document.createElement('strong');
  title.textContent = 'Показана плоская 2D-схема (fallback, не 3D)';
  const detail = document.createElement('span');
  detail.textContent = reasonInfo.message || '3D-ассеты площадки недоступны.';
  notice.append(title, detail);
  if (reasonInfo.failedFile || reasonInfo.url) {
    const src = document.createElement('small');
    src.textContent = `Причина (${reasonInfo.code}): ${reasonInfo.failedFile || reasonInfo.url}`;
    notice.append(src);
  }
  exposeFallbackApi(reasonInfo);
  window.dispatchEvent(new CustomEvent('career:site3d-ready', { detail: { mode: 'fallback-2d' } }));
}

function probeManifestAvailable() {
  if (manifestProbe !== null) return manifestProbe;
  if (location.protocol === 'file:') {
    manifestProbe = Promise.resolve({
      ok: false,
      code: 'protocol-file',
      message: 'Запуск по file:// блокирует fetch() манифеста и GLB-моделей. Откройте через локальный HTTP-сервер.',
      url: MANIFEST_URL.href,
    });
    return manifestProbe;
  }
  manifestProbe = fetch(MANIFEST_URL, { method: 'GET', cache: 'no-cache' })
    .then(async r => {
      if (!r.ok) {
        return {
          ok: false,
          code: 'manifest-http-error',
          status: r.status,
          message: `Манифест 3D-стройки не найден (HTTP ${r.status}). Проверьте, что пакет GLB подключён к сборке.`,
          url: MANIFEST_URL.href,
        };
      }
      let json;
      try {
        json = await r.json();
      } catch (e) {
        return {
          ok: false,
          code: 'manifest-invalid',
          message: 'Манифест 3D-стройки повреждён (ошибка JSON): ' + String(e?.message || e),
          url: MANIFEST_URL.href,
        };
      }
      try {
        return { ok: true, manifest: checkManifest(json), url: MANIFEST_URL.href };
      } catch (e) {
        return {
          ok: false,
          code: 'manifest-invalid',
          message: String(e?.message || e),
          url: MANIFEST_URL.href,
        };
      }
    })
    .catch(e => ({
      ok: false,
      code: 'manifest-network-error',
      message: 'Сетевая ошибка загрузки манифеста 3D-стройки: ' + String(e?.message || e),
      url: MANIFEST_URL.href,
    }));
  return manifestProbe;
}

function ensureAssetsLoaded(manifest, onProgress) {
  if (cachedAssets) return Promise.resolve(cachedAssets);
  if (assetLoadPromise) return assetLoadPromise;
  assetLoadPromise = (async () => {
    const instanceCounts = new Map();
    for (const n of manifest.nodes) {
      instanceCounts.set(n.file, (instanceCounts.get(n.file) || 0) + 1);
    }
    for(const a of Object.values(manifest.citySkins||{}))if(!instanceCounts.has(a.replacement))instanceCounts.set(a.replacement,0);
    const files = [...instanceCounts.keys()];
    const glbs = new Map();
    const inventory = [];
    let totalBytes = 0;
    let done = 0;
    async function loadFile(file) {
      if (onProgress) onProgress(done, files.length, file.split('/').at(-1));
      const assetUrl = new URL(file, SITE_ROOT);
      let parsed;
      let bytes = 0;
      try {
        const resp = await fetch(assetUrl, { cache: 'default' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const raw = await resp.arrayBuffer();
        bytes = raw.byteLength;
        if (bytes < 20) throw new Error('Файл GLB пуст или усечён.');
        parsed = parseGLB(raw); parsed.sourceBytes=raw;
        parsed.digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)), b=>b.toString(16).padStart(2,'0')).join('');
      } catch (e) {
        const err = new Error(`Не удалось загрузить GLB (${file}): ${String(e?.message || e)}`);
        err.failedFile = file;
        err.url = assetUrl.href;
        throw err;
      }
      glbs.set(file, parsed);
      totalBytes += bytes;
      inventory.push({ file, bytes, instances: instanceCounts.get(file) });
      done++;
      window.fieldModelProgress={done,total:files.length};
    }
    let cursor=0;
    await Promise.all(Array.from({length:6},async()=>{
      while(cursor<files.length)await loadFile(files[cursor++]);
    }));
    inventory.sort((a,b)=>files.indexOf(a.file)-files.indexOf(b.file));
    if (onProgress) onProgress(done, files.length, '');
    cachedAssets = {
      manifest,
      glbs,
      assets: {
        expectedUniqueGLBs: files.length,
        loadedUniqueGLBs: glbs.size,
        expectedInstances: manifest.nodes.length,
        loadedInstances: 0,
        totalBytes,
        files: inventory,
      },
    };
    return cachedAssets;
  })().catch(err => {
    assetLoadPromise = null;
    throw err;
  });
  return assetLoadPromise;
}

function getActiveMissionAndStation() {
  const c = window.__shell?.getWorldContext?.();
  if (c) return { mission: c.mission, station: c.stationId, projectId: c.projectId };
  const app = document.querySelector('#careerApp');
  if (!app) return { mission: 'F01', station: null };
  const f02Visible = Boolean(app.querySelector('#f02:not([hidden])'));
  const activeChip = app.querySelector('.cs-station-chip.is-active strong')?.textContent?.trim() || null;
  return { mission: f02Visible ? 'F02' : 'F01', station: activeChip };
}

function getDesiredStationPreset() {
  const { mission, station } = getActiveMissionAndStation();
  if (mission === 'F02' && F02_VISUAL_ENABLED) {
    return station === 'S2' ? 'S2' : 'S1';
  }
  if (mission === 'F02') {
    return station === 'S2' ? 'hero' : 'yard';
  }
  if (station === 'K1') return 'K1';
  if (station === 'K4') return 'K4';
  return null;
}

function computeReturnLabel() {
  const { mission, station } = getActiveMissionAndStation();
  if (station && (station === 'K1' || station === 'K4' || station === 'S1' || station === 'S2')) {
    return `← Вернуться к станции ${station}`;
  }
  return `← Вернуться к ${mission}`;
}

function createSiteMount(stage, authoredManifest) {
  const oldFallback = stage.querySelector('.cs-site3d-fallback');
  if (oldFallback) oldFallback.remove();

  const svg = stage.querySelector('.cs-map-svg');
  if (svg) svg.setAttribute('hidden', '');
  stage.classList.add('has-site3d');
  stage.dataset.csSite3dState = 'loading-3d';

  const mapPanel = stage.closest('.cs-map-panel');
  const subtitle = mapPanel?.querySelector('.cs-map-subtitle');
  if (subtitle) {
    subtitle.textContent = 'Строительная площадка · начальный этап';
  }

  // Prominent «Обзор стройки» button in the map panel header
  const mapControls = mapPanel?.querySelector('.cs-map-controls');
  let headerOverviewBtn = mapPanel?.querySelector('#openSiteOverview');
  if (!headerOverviewBtn && mapControls) {
    headerOverviewBtn = document.createElement('button');
    headerOverviewBtn.type = 'button';
    headerOverviewBtn.id = 'openSiteOverview';
    headerOverviewBtn.className = 'cs-btn cs-btn-primary cs-btn-compact cs-site3d-overview-btn';
    headerOverviewBtn.textContent = 'Обзор стройки';
    headerOverviewBtn.disabled = true;
    headerOverviewBtn.title = 'Открыть весь 3D-комплекс на полный экран';
    mapControls.prepend(headerOverviewBtn);
  }

  const guided = Boolean(window.__shell?.isGuided?.());
  const dotFirstLabelEnabled=new URLSearchParams(location.search).get('nativefirst')!=='off';
  const dotFirstLabel=(ctx=window.__shell?.getWorldContext?.())=>dotFirstLabelEnabled&&ctx?.mission==='F01';
  const dotFirstAria=(ctx)=>dotFirstLabel(ctx)?'Интерактивная подготовленная 3D-площадка GeoLab (0 этажей)':(F02_VISUAL_ENABLED&&ctx?.mission==='F02'?'Интерактивная площадка F02 GeoLab · Нивелирный ход SOUTH DL-202':'Интерактивная 3D-стройка GeoLab (5 этажей)');
  const wrap = document.createElement('div');
  wrap.className = 'cs-site3d';
  wrap.classList.toggle('is-guided',guided);
  wrap.dataset.qaWorld = '';

  // Full-screen overview header (visible only in .is-overview mode)
  const ovHead = document.createElement('div');
  ovHead.className = 'cs-site3d-ovhead';
  const ovTitles = document.createElement('div');
  ovTitles.className = 'cs-site3d-ovtitles';
  const ovTitle = document.createElement('strong');
  ovTitle.className = 'cs-site3d-ovtitle';
  ovTitle.textContent = 'Обзор стройплощадки';
  const ovMeta = document.createElement('span');
  ovMeta.className = 'cs-site3d-ovmeta';
  ovMeta.textContent = 'Загрузка реальных GLB-моделей…';
  ovTitles.append(ovTitle, ovMeta);

  const returnBtn = document.createElement('button');
  returnBtn.type = 'button';
  returnBtn.id = 'exitSiteOverview';
  returnBtn.dataset.qaOverviewClose = '';
  returnBtn.className = 'cs-btn cs-btn-primary cs-btn-compact cs-site3d-return';
  returnBtn.textContent = '← Вернуться к станции';
  ovHead.append(ovTitles, returnBtn);

  const vp = document.createElement('div');
  vp.className = 'cs-site3d-viewport';

  const canvas = document.createElement('canvas');
  canvas.className = 'cs-site3d-canvas';
  canvas.dataset.qaWorldCanvas = '';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', dotFirstAria());

  const fade = document.createElement('div');
  fade.className = 'cs-site3d-fade';

  const cross = document.createElement('div');
  cross.className = 'cs-site3d-cross';
  cross.hidden = true;

  const badge = document.createElement('div');
  badge.className = 'cs-site3d-badge';
  badge.setAttribute('role', 'status');
  badge.textContent = 'Подготавливаем площадку…';

  const errorBox = document.createElement('div');
  errorBox.className = 'cs-site3d-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;

  vp.append(canvas, fade, cross, badge, errorBox);

  const bar = document.createElement('div');
  bar.className = 'cs-site3d-bar';

  const cams = document.createElement('div');
  cams.className = 'cs-site3d-cams';
  const camButtons = new Map();
  for (const [id, label] of PRESET_BUTTONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cs-site3d-btn';
    b.textContent = label;
    b.dataset.camId = id;
    b.disabled = true;
    b.onclick = () => {
      if (/^K\d+$/.test(id) && !isOverview) window.__shell?.selectWorldStation?.(id);
      else choose(id);
    };
    cams.append(b);
    camButtons.set(id, b);
  }
  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.type = 'button';
  zoomOutBtn.className = 'cs-site3d-btn cs-site3d-zoom';
  zoomOutBtn.dataset.zoom = 'out';
  zoomOutBtn.textContent = '−';
  zoomOutBtn.title = 'Отдалить камеру';
  zoomOutBtn.setAttribute('aria-label', 'Отдалить камеру');
  zoomOutBtn.disabled = true;
  zoomOutBtn.onclick = () => zoom(1.22);

  const zoomInBtn = document.createElement('button');
  zoomInBtn.type = 'button';
  zoomInBtn.className = 'cs-site3d-btn cs-site3d-zoom';
  zoomInBtn.dataset.zoom = 'in';
  zoomInBtn.textContent = '+';
  zoomInBtn.title = 'Приблизить камеру';
  zoomInBtn.setAttribute('aria-label', 'Приблизить камеру');
  zoomInBtn.disabled = true;
  zoomInBtn.onclick = () => zoom(0.82);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'cs-site3d-btn';
  resetBtn.textContent = 'Сброс';
  resetBtn.disabled = true;
  resetBtn.onclick = () => { if (preset) { skipAnim(); commit(preset.id); } };

  cams.append(zoomOutBtn, zoomInBtn, resetBtn);

  const controls = document.createElement('div');
  controls.className = 'cs-site3d-controls';

  const shiftGroup = document.createElement('div');
  shiftGroup.className = 'cs-site3d-shifts';
  shiftGroup.setAttribute('role', 'group');
  shiftGroup.setAttribute('aria-label', 'Освещение смены');
  const shiftButtons = new Map();
  for (const [id, label] of SHIFT_BUTTONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cs-site3d-btn cs-site3d-btn-sm';
    b.textContent = label;
    b.dataset.shiftId = id;
    b.disabled = true;
    b.onclick = () => setShift(id);
    shiftGroup.append(b);
    shiftButtons.set(id, b);
  }

  const rightCtrls = document.createElement('div');
  rightCtrls.className = 'cs-site3d-rightctrls';

  const motionBtn = document.createElement('button');
  motionBtn.type = 'button';
  motionBtn.className = 'cs-site3d-btn cs-site3d-btn-sm';
  motionBtn.textContent = 'Техника: выкл';
  motionBtn.setAttribute('aria-pressed', 'false');
  motionBtn.disabled = true;
  motionBtn.onclick = () => setMotionEnabled(!motionState.enabled);

  const barOverviewBtn = document.createElement('button');
  barOverviewBtn.type = 'button';
  barOverviewBtn.className = 'cs-site3d-btn cs-site3d-btn-sm cs-site3d-bar-ov';
  barOverviewBtn.textContent = 'Обзор стройки';
  barOverviewBtn.disabled = true;
  barOverviewBtn.onclick = () => openOverview();

  rightCtrls.append(motionBtn, barOverviewBtn);
  controls.append(shiftGroup, rightCtrls);

  const statusRow = document.createElement('div');
  statusRow.className = 'cs-site3d-statusrow';

  const stagePill = document.createElement('span');
  stagePill.className = 'cs-site3d-stage';
  stagePill.textContent = dotFirstLabel()?'Подготовленная площадка · 0 этажей':'Акт I · 5 эт.';

  const info = document.createElement('span');
  info.className = 'cs-site3d-info';
  const meta = document.createElement('span');
  meta.className = 'cs-site3d-meta';
  meta.textContent = 'WebGL2';
  const fullLink = document.createElement('a');
  fullLink.className = 'cs-site3d-full';
  fullLink.href = VIEWER_FULL_URL;
  fullLink.target = '_blank';
  fullLink.rel = 'noopener';
  fullLink.textContent = '3D ↗';
  fullLink.title = 'Открыть полноэкранный живой просмотр';
  info.append(meta, fullLink);

  statusRow.append(stagePill, info);
  bar.append(cams, controls, statusRow);
  const worldHud = document.createElement('section');
  worldHud.className = 'cs-world-hud';
  worldHud.dataset.qaWorldHud = '';
  worldHud.hidden = true;
  const worldLabel = document.createElement('strong');
  worldLabel.className = 'cs-world-label';
  const worldActions = document.createElement('div');
  worldActions.className = 'cs-world-actions';
  const button = (text, action) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cs-site3d-btn';
    b.textContent = text; b.onclick = action; return b;
  };
  const worldBegin = button('Начать контроль', () => window.__shell?.beginWorldControl?.());
  worldBegin.dataset.qaBegin = '';
  const pick = i => {
    const context = window.__shell?.getWorldContext?.();
    const ids = context?.mission === 'F02' ? ['S1', 'S2'] : ['K1', 'K4'];
    window.__shell?.selectWorldStation?.(ids[i]);
  };
  const worldStationA = button('K1', () => pick(0));
  const worldStationB = button('K4', () => pick(1));
  const worldInstrument = button('Прибор', e => window.__shell?.openActualInstrument?.(e.currentTarget));
  worldInstrument.dataset.qaOpenInstrument = '';
  worldInstrument.classList.add('cs-world-primary');
  const worldOverview = button('Обзор', () => openOverview());
  worldOverview.dataset.qaOverviewOpen = '';
  const worldReport = button('Задание / отчёт', () => window.__shell?.openWorldReport?.());
  const worldReset = button('Сброс вида', () => { if (!instrumentLocked && preset) { skipAnim(); commit(preset.id); requestDraw(); } });
  const worldSkip = button('Пропустить', () => { window.__shell?.skipWorldFlight?.(); skipAnim(); requestDraw(); });
  worldSkip.dataset.qaSkipFlight = '';
  worldActions.append(worldBegin, worldStationA, worldStationB, worldInstrument, worldOverview, worldReport, worldReset, worldSkip);
  worldHud.append(worldLabel, worldActions);
  const worldRadio = document.createElement('p');
  worldRadio.className = 'cs-world-radio';
  worldRadio.dataset.qaWorldHud = '';
  worldRadio.setAttribute('role','status');
  worldRadio.setAttribute('aria-live','polite');
  worldRadio.hidden = true;
  const guideFooter=document.createElement('section');
  guideFooter.className='cs-guided-footer';guideFooter.dataset.qaWorldHud='';guideFooter.hidden=true;
  const guideWho=document.createElement('div');guideWho.className='cs-guided-who';guideWho.textContent='●  ПРОРАБ';
  const guideText=document.createElement('p');guideText.className='cs-guided-task';guideText.setAttribute('role','status');guideText.setAttribute('aria-live','polite');
  const guideDetail=document.createElement('p');guideDetail.className='cs-guided-detail';
  const guideRow=document.createElement('div');guideRow.className='cs-guided-row';
  const guideProgress=document.createElement('span');guideProgress.className='cs-guided-progress';
  const guidePrimary=button('К прибору',e=>window.__shell?.runGuidedAction?.(e.currentTarget));guidePrimary.className='cs-guided-action';
  const guideSkip=button('Пропустить облёт',()=>guideSequence?.skipFlight());guideSkip.className='cs-guided-skip';guideSkip.hidden=true;
  guideRow.append(guideProgress,guidePrimary,guideSkip);guideFooter.append(guideWho,guideText,guideDetail,guideRow);
  wrap.append(ovHead, vp, bar, worldHud, worldRadio,guideFooter);
  stage.prepend(wrap);

  let disposed = false;
  let ready = false;let cityInitComplete=false;
  let isOverview = false;
  let isWorld = false;
  let instrumentLocked = false; let opticEpoch=0,opticStateKey="",opticMarkerReady=false,opticTargets=[];
  let guideSequence=null;
  let guidePhase='idle';
  let guideMessage='';
  let savedInert = [];
  let outsideFocus = null;
  let returnState = null;
  let renderer = null;
  let scene = null;
  let nativeFirstWorld=null;
  let preset = null;
  let camera = null;
  let anim = null;
  let raf = 0;
  let drag = null;
  let lastDist = 0;
  let lastStamp = null;
  let lastSyncedPreset = null;
  const activePointers = new Map();

  let nightRig = null;
  let lightingFrame = null;
  let lightingError = null;
  let skyKey = null, skyJob = null;
  let motion = null;
  const motionState = { enabled: true, seconds: 0, records: [], error: null };
  let worldState = null;
  let lastDelta = null;
  let assetInventory = emptyAssets();

  const isStation = () => preset && (/^K\d+$/.test(preset.id) || (F02_VISUAL_ENABLED && /^S[12]$/.test(preset.id)));
  const lightLocked = () => Boolean(instrumentLocked || isStation() || anim);
  const contextKey = () => {
    const c = getActiveMissionAndStation();
    return [c.projectId || window.__shell?.getActiveProjectId?.(), c.mission, c.station].join('/');
  };

  let worldContext=null;
  function updateWorldHud() {
    const c = window.__shell?.getWorldContext?.();
    worldContext=c;
    nativeFirstWorld?.sync(c);
    f02World?.sync(c, { flyover: f02FlightActive });
    const dotAria=dotFirstAria(c);
    if(canvas.getAttribute('aria-label')!==dotAria)canvas.setAttribute('aria-label',dotAria);
    worldHud.hidden = !isWorld || isOverview;
    worldRadio.hidden = guided || !isWorld || isOverview || (!c?.message && !c?.flying);
    if (guided) {
      const g=c?.guided;
      worldHud.hidden=true; // No legacy menu in guided play; bottom task is the only next action.
      worldLabel.textContent='ГЕОЛАБ · '+(c?.mission==='F02'?'Высоты':'Проверка опор');
      guideFooter.hidden=!isWorld||isOverview||guidePhase==='quiet';
      guideWho.textContent='●  ПРОРАБ';
      const announcing=guidePhase!=='idle';
      guideText.textContent=announcing?guideMessage:(g?.title||'Подготавливаем площадку…');
      guideDetail.textContent=announcing?'':(g?.body||'');
      if(!announcing&&g?.feedback)guideDetail.textContent=g.feedback;
      guideProgress.textContent=announcing?'':(g?.progress?g.progress+' замеров':'');
      guidePrimary.hidden=announcing||!g||!ready;
      guidePrimary.textContent=g?.label||'Дальше';
      guidePrimary.disabled=instrumentLocked||Boolean(anim)||Boolean(c?.flying)||(g?.action==='instrument'&&!c?.canInstrument);
      if(g?.action==='instrument')guidePrimary.dataset.qaOpenInstrument='';else delete guidePrimary.dataset.qaOpenInstrument;
      guideSkip.hidden=guidePhase!=='flight';
      if(guidePhase==='loading')guideWho.textContent='ПОДГОТОВКА';
      guideFooter.classList.toggle('is-announcing',announcing);
      return;
    }
    if (!c) return;
    const ids = c.mission === 'F02' ? ['S1', 'S2'] : ['K1', 'K4'];
    const label = c.mission === 'F02'
      ? ['F02', c.stationId ? 'Установка ' + c.stationId : 'Площадка', F02_VISUAL_ENABLED ? 'Нивелирный ход SOUTH DL-202' : 'Обзор места, не точная ENU-привязка'].join(' · ')
      : ['F01', c.stationId ? 'Станция ' + c.stationId : (dotFirstLabel(c)?'Подготовленная площадка':'Стройка'), dotFirstLabel(c)?'0 этажей':'5 этажей'].join(' · ');
    if (worldLabel.textContent !== label) worldLabel.textContent = label;
    worldBegin.hidden = c.mission !== 'F01' || c.started || c.accepted;
    for (const [b,id] of [[worldStationA,ids[0]], [worldStationB,ids[1]]]) {
      b.textContent = id;
      b.dataset.qaStation = id;
      b.disabled = !c.started || c.accepted || instrumentLocked || c.flying;
      b.setAttribute('aria-pressed',String(c.stationId === id));
      b.classList.toggle('is-active',c.stationId === id);
    }
    const action=c.mission==='F02'?'Смотреть в нивелир':'Смотреть в тахеометр';
    if(worldInstrument.textContent!==action)worldInstrument.textContent=action;
    worldInstrument.disabled = !c.canInstrument || instrumentLocked || Boolean(anim);
    worldReport.disabled = instrumentLocked;
    worldOverview.disabled = instrumentLocked;
    worldReset.disabled = instrumentLocked || Boolean(anim);
    worldSkip.hidden = !c.flying && !anim;
    const message = c.flying ? 'Переход между станциями…' : String(c.message || '');
    const hint=c.canInstrument && !c.flying && c.mode!=='pro' && !/Сначала|ошиб|нельзя/i.test(message)
      ? c.mission==='F02'?'Нажмите на нивелир и наведите трубу на штрихкодовую рейку.'
        : c.stationId==='K4'?'Нажмите на тахеометр. Повторите измерения на K2 и K3.':'Нажмите на тахеометр. Наведите перекрестие на призму K2, затем измерьте K3 и K4.'
      :message;
    if (worldRadio.textContent !== hint) worldRadio.textContent = hint;
  }

  function inertOutside() {
    if (savedInert.length) return;
    // Keep the existing renderer in its DOM; mark only siblings outside the world.
    // The persistent native instrument dialogs are top-layer siblings, not moved.
    for (let n = wrap; n?.parentElement && n.id !== 'careerApp'; n = n.parentElement) {
      for (const sibling of n.parentElement.children) {
        if (sibling === n || sibling.matches('dialog[data-qa-instrument-dialog]')) continue;
        savedInert.push([sibling,sibling.inert]);
        sibling.inert = true;
      }
    }
  }

  function releaseOutside() {
    for (const [node,prior] of savedInert) node.inert = prior;
    savedInert = [];
  }

  function copyCam(n) {
    const pos = n.position.slice();
    const tgt = n.target.slice();
    if (n.id === 'overview') {
      const w = canvas.clientWidth || (isOverview ? window.innerWidth : 0);
      const h = canvas.clientHeight || (isWorld ? window.innerHeight : 0);
      const aspect = w > 0 && h > 0 ? w / h : 1.5;
      if (aspect < 1) {
        const pullback = Math.min(1.42, 1 / Math.max(0.68, aspect));
        const v = sub(pos, tgt);
        return { position: add(tgt, scale(v, pullback)), target: tgt, fov: 54 };
      }
      return { position: pos, target: tgt, fov: 48 };
    }
    return { position: pos, target: tgt, fov: 53 };
  }

  function lockReason() {
    if (instrumentLocked) return 'measuring';
    if (guideSequence && guidePhase !== 'flight') return 'camera-transition';
    if (!motionState.enabled) return 'disabled';
    if (document.hidden) return 'hidden';
    if (reducedMotionActive()) return 'reduced';

    if (anim) return 'camera-transition';
    if (window.__shell?.getBudgetDiagnostics?.()?.governor?.context === 'measuring') return 'measuring';
    return null;
  }

  function fallbackToSvg(err) {
    window.fieldModelFailed=true;
    closeWorld({ restoreFocus: false, force: true });
    disposed = true;
    renderer?.disableEnvironment(); renderer?.disposeStationBackdrop();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (anim) { clearTimeout(anim.mid); clearTimeout(anim.end); anim = null; }
    motion?.dispose?.();
    ro.disconnect();
    qObs.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('career:change', onCoreEvent);
    window.removeEventListener('career:selected', onCoreEvent);
    window.removeEventListener('career:world-ui', onWorldUi);
    window.removeEventListener('keydown', onOverviewKey);
    document.removeEventListener('click', onUiClick);
    wrap.remove();
    fallbackStage = stage;
    mountFallbackNotice(stage, {
      code: err?.failedFile ? 'glb-load-failed' : 'webgl2-init-failed',
      message: String(err?.message || err),
      failedFile: err?.failedFile || null,
      url: err?.url || MANIFEST_URL.href,
    });
  }

  function updateStagePill() {
    if (dotFirstLabel()) {
      // Only the visual P01 startup presentation is zero-storey. The native
      // worldState and accepted-mission data remain untouched.
      stagePill.textContent='Подготовленная площадка · 0 этажей';
      stagePill.title='Начальная визуальная площадка F01; контрольные точки и измерения — из штатного проекта.';
      return;
    }
    if (F02_VISUAL_ENABLED && window.__shell?.getWorldContext?.()?.mission === 'F02') {
      stagePill.textContent='Площадка F02 · Нивелирный ход';
      stagePill.title='Репер Rp-А → S1 → T → S2 → Rp-Б (SOUTH DL-202).';
      return;
    }
    if (!worldState) {
      stagePill.textContent = 'Акт I · 5 эт.';
      return;
    }
    const facts = projectFromCore(window.__shell?.getActiveProjectId?.())?.siteFacts || [];
    const factText = facts.map(f => FACT_LABELS[f] || f).join(', ');
    stagePill.textContent = `Акт ${worldState.act} · ${worldState.floorsBuilt} эт. · F01–F02: ${worldState.learning.accepted}/2` + (factText ? ` · ${factText}` : '');
    stagePill.title = `${worldState.title} (доступны F01 и F02; F03+ в разработке)`;
  }

  function syncOpticMarkers(){
    if(!SHARED_F01||!renderer||!opticMarkerReady)return;
    const c=window.__shell?.getWorldContext?.();
    const st=c?.projectId&&c.mission==='F01'&&c.started&&!c.accepted?c.stationId:null,key=st||'off';
    if(key===opticStateKey)return;
    opticStateKey=key;
    const next=st?fromPinnedCore(window.CareerF01,st,{mission:'F01',coreCommit:OPTIC_CORE,assetUrl:OPTIC_MARKER}):[];
    for(const a of opticTargets){
      const p=next.find(q=>q.node.targetId===a.targetId);
      if(p)renderer.updateAssetTransform(a.id,{position:p.node.position,rotation:p.node.rotation,scale:p.node.scale});
      renderer.setAssetVisible(a.id,Boolean(p));
    }
  }
  function frozenOptics(){
    if(!SHARED_F01||!instrumentLocked||!ready||!opticMarkerReady)return null;
    const c=window.__shell?.getWorldContext?.();
    if(c?.mission!=='F01'||!c.stationId||c.accepted)return null;
    nativeFirstWorld?.sync(c);
    syncOpticMarkers();
    return {core:OPTIC_CORE,stationId:c.stationId,epoch:opticEpoch,freeze:true,...renderer.frozenF01Geometry()};
  }
  // F02 shared parent world optics v1
  function frozenF02Optics(){
    if(!F02_VISUAL_ENABLED||!instrumentLocked||!ready||!f02World?.loaded)return null;
    const c=window.__shell?.getWorldContext?.();
    if(c?.mission!=='F02'||!['S1','S2'].includes(c.stationId)||!c.started||c.accepted||f02FlightActive)return null;
    nativeFirstWorld?.sync(c);f02World.sync(c,{flyover:false});syncOpticMarkers();
    const snapshot=renderer.frozenF01Geometry();
    const ids=c.stationId==='S1'?{'f02-staff-rpa':'A','f02-staff-t':'B'}:{'f02-staff-t':'B','f02-staff-rpb':'C'};
    const visible=new Set(snapshot.draws.map(d=>d.id));
    const placements=Object.entries(ids).map(([id,targetId])=>{
      const pose=renderer.getAssetTransform(id);
      if(!pose||!visible.has(id))return null;
      const draw=snapshot.draws.find(d=>d.id===id);
      return {id,targetId,file:draw.file,sha:draw.sha,position:pose.position.slice(),rotation:pose.rotation.slice()};
    });
    if(placements.some(p=>!p))return null;
    const draws=snapshot.draws.map(d=>({...d,targetId:ids[d.id]||null}));
    return {...snapshot,draws,targetPlacements:placements,mission:'F02',stationId:c.stationId,epoch:opticEpoch+'/'+c.stationId,freeze:true};
  }
  function syncWorldFromCore() {
    nativeFirstWorld?.sync(window.__shell?.getWorldContext?.());
    syncOpticMarkers();
    const pid = window.__shell?.getActiveProjectId?.();
    const res = projectFromCore(pid);
    if (!res) return;
    lastDelta = worldState && worldState.projectId === res.world.projectId
      ? diffWorld(worldState, res.world, { cause: 'sync' })
      : null;
    worldState = res.world;
    if (ready && renderer) syncUtility();
    updateStagePill();
  }

  function syncZoomButtons() {
    const disabled = !ready || isStation();
    zoomOutBtn.disabled = disabled;
    zoomInBtn.disabled = disabled;
  }

  function syncLightControls() {
    const lock = lightLocked();
    const activeShift = lightingFrame?.shift || 'day';
    for (const [id, b] of shiftButtons) {
      b.disabled = !nightRig || lock;
      b.classList.toggle('is-active', activeShift === id);
      b.setAttribute('aria-pressed', String(activeShift === id));
      b.title = lock ? 'На станции K1/K4 освещение закреплено' : '';
    }
    syncZoomButtons();
  }

  function refreshMeta() {
    if (!renderer || !scene) return;
    const d = renderer.diagnostics();
    const shadowTxt = d.shadowSize ? `${d.shadowSize}px` : 'без тени';
    meta.textContent = `${assetInventory.loadedUniqueGLBs} GLB · ${assetInventory.loadedInstances} экз. · ${shadowTxt}`;
    ovMeta.textContent = `${assetInventory.loadedUniqueGLBs}/${assetInventory.expectedUniqueGLBs} GLB · ${assetInventory.loadedInstances} экз. · ${d.triangles.toLocaleString('ru')} треуг. · ${formatMB(assetInventory.totalBytes)}`;
  }

  // The wrapper has two authored HDR skies. True night uses the rig's own
  // moon/gradient. Apply scalar lighting immediately so a quick entry into an
  // instrument never freezes the previous shift. Only one sky may load at once.
  function syncSky(shift) {
    const key = shellQualityTier()==='mobile' || shift==='night' ? null : shift==='evening' ? 'blue-hour' : 'day';
    if (key===skyKey) return skyJob;
    renderer.disableEnvironment();
    skyKey=key; skyJob=null;
    if (!key) return;
    const job=renderer.setEnvironment(new URL('tools/career-sky-ibl/assets/manifest.json',SITE_ROOT),key,{gain:key==='blue-hour'?.85:.38});
    skyJob=job;
    job.then(ok=>{
      if (disposed || skyJob!==job) return;
      skyJob=null;
      if (!ok) skyKey=null; // scalar fallback remains correct; allow retry
      requestDraw();
    });
    return job;
  }

  function applyLighting() {
    if (!nightRig || !renderer) return;
    lightingFrame = nightRig.frame();
    const {shift,budget}=lightingFrame;
    renderer.setLighting(shift==='day' ? daylight(shellQualityTier()!=='mobile') :
      {...packUniforms(lightingFrame),shadowSize:budget.shadowSize,shadowEnabled:budget.shadowSize>0});
    syncSky(shift);
    syncLightControls();
    refreshMeta();
    requestDraw();
  }

  function setShift(next) {
    if (!nightRig || lightLocked()) {
      syncLightControls();
      return false;
    }
    if (!['day', 'evening', 'night'].includes(next)) return false;
    nightRig.setShift(next, { durationMs: 0 });
    applyLighting();
    if (typeof window.__shell?.setShift === 'function') window.__shell.setShift(next);
    return true;
  }

  // Read only. The future host supplies an authoritative per-project list.
  function syncUtility(){
    const project=window.__shell?.getActiveProjectId?.();
    const accepted=project && window.GeoCareer?.acceptedMissionIds?.(project);
    const stage=serviceStage(Array.isArray(accepted)?accepted:[]);
    renderer.setAssetVisible('utility-fill',['filled','paved'].includes(stage));
    renderer.setAssetVisible('utility-finish',stage==='paved');
  }

  function applyMotionRecords(records) {
    if (!Array.isArray(records) || !renderer) return;
    records=[...records,...cycle(motion.timeSeconds)];
    for (const r of records) {
      if (!ACTOR_IDS.includes(r.id)) continue;
      renderer.updateAssetTransform(r.id, r);
      renderer.setAssetVisible(r.id, r.visible !== false);
    }
    motionState.records = records;
  }

  function syncMotionUi() {
    const reason = lockReason();
    lastStamp = null;
    if (motion) {
      motion.setEnabled?.(motionState.enabled);
      motion.setPaused(Boolean(reason));
      motion.setMeasurement?.(Boolean(instrumentLocked));
      motion.setReducedMotion(reducedMotionActive());
    }
    motionBtn.disabled = !motion;
    motionBtn.classList.toggle('is-active', motionState.enabled && !reason);
    motionBtn.setAttribute('aria-pressed', String(motionState.enabled));
    motionBtn.textContent = !motionState.enabled
      ? 'Техника: выкл'
      : reason
        ? 'Техника: пауза'
        : 'Техника: вкл';
    motionBtn.title = reason && motionState.enabled ? `Пауза (${reason})` : 'Включить движение техники на стройке';
    syncLightControls();
    updateWorldHud();
    requestDraw();
  }

  function setMotionEnabled(enabled) {
    motionState.enabled = Boolean(enabled);
    syncMotionUi();
  }

  function advanceMotion(dt) {
    if (!motion || lockReason()) return false;
    try {
      const sec = Math.max(0, Math.min(0.2, dt));
      if (!sec) return false;
      applyMotionRecords(motion.advance(sec));
      motionState.seconds += sec;cityLife?.update(motionState.seconds);
      return true;
    } catch (e) {
      motionState.error = String(e?.message || e);
      motionState.enabled = false;
      syncMotionUi();
      return false;
    }
  }

  let stationBackdropRequested=false;
  function stationBackdropVisible(view){
    const id=preset?.id,frame=window.frameElement?.getBoundingClientRect();
    return !disposed&&ready&&isWorld&&!isOverview&&!instrumentLocked&&!guideSequence&&!f02FlightActive&&!anim&&!document.hidden&&
      ['K1','K4','S1','S2'].includes(id)&&worldContext?.stationId===id&&worldContext.started&&!worldContext.accepted&&
      view?.position[2]>=0&&view.position[2]<4&&canvas.clientWidth>0&&canvas.clientHeight>0&&
      (!frame||(frame.width>0&&frame.height>0));
  }
  function requestStationBackdrop(view){
    const visible=stationBackdropVisible(view);
    if(visible&&!stationBackdropRequested){
      stationBackdropRequested=true;
      renderer.loadStationBackdrop().then(ok=>{if(ok&&!disposed)requestDraw();});
    }
    return visible;
  }
  function render(stamp = performance.now()) {
    raf = 0;
    if (disposed || !ready || !renderer || document.hidden || instrumentLocked || canvas.clientWidth === 0 || canvas.clientHeight === 0) return;
    const reason = lockReason();
    if (!reason) {
      if (lastStamp !== null) advanceMotion((stamp - lastStamp) / 1000);
      lastStamp = stamp;
    }
    const far = ['K1','K4'].includes(preset?.id);
    const fieldView=stationView(far); observer=fieldView; cityLife?.cull(fieldView,Math.max(.25,canvas.clientWidth/Math.max(1,canvas.clientHeight)));
    renderer.render(far && !guideSequence ? {...fieldView,id:preset.id,visualOnly:true,notInstrumentOcular:true} : fieldView,
      {forceShadow:Boolean(reason)&&!guideSequence,macroProfile:far&&!guideSequence ? EARLY_FAR_PROFILE : null,stationBackdrop:requestStationBackdrop(fieldView)});
    if (anim || (!reason && motion)) {
      raf = requestAnimationFrame(render);
    }
  }

  function requestDraw() {
    if (cityInitComplete && !disposed && !raf && !document.hidden && !instrumentLocked && canvas.clientWidth > 0 && canvas.clientHeight > 0) raf = requestAnimationFrame(render);
  }

  // Keep the survey axis untouched. Only the observer stands behind the tripod.
  let activeSetup=null, rigMesh, rigPose, observer, tap, lastVisualRig='';
  let deferredSouth=null, deferredSouthPending=false;
  // A scoped F01 iframe normally hands off to a separate F02 iframe on acceptance.
  // If that handoff fails and the F02 station remains visible, load its rig on demand.
  function visibleF02Frame(){
    const rect=window.frameElement?.getBoundingClientRect();
    return !disposed&&rect?.width>0&&rect?.height>0&&window.__shell?.getWorldContext?.()?.mission==='F02';
  }
  function loadDeferredSouth(){
    if(!deferredSouth||deferredSouthPending||!visibleF02Frame())return;
    deferredSouthPending=true;
    // Allow the unified host to hide the accepted F01 panel before fetching F02 assets.
    setTimeout(async()=>{
      if(!visibleF02Frame()){deferredSouthPending=false;return;}
      const n=deferredSouth;
      try{
        const resp=await fetch(new URL(n.file,SITE_ROOT),{cache:'no-cache'});
        if(!resp.ok)throw Error('HTTP '+resp.status);
        const raw=await resp.arrayBuffer();
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)), b=>b.toString(16).padStart(2,'0')).join('');
        if(digest!==n.assetSHA256)throw Error('SOUTH asset pin mismatch');
        if(disposed)return;
        const parsed=parseGLB(raw);parsed.sourceBytes=raw;parsed.digest=digest;
        const data=await renderer.prepare(n.file,parsed,{sourceSHA256:digest});
        if(disposed)return;
        renderer.instance(n,data);renderer.setAssetVisible(n.id,false);
        rigMesh.set(n.id,{data:parsed});
        scene.nodes.push(n);
        assetInventory.expectedUniqueGLBs++;assetInventory.loadedUniqueGLBs++;
        assetInventory.expectedInstances++;assetInventory.loadedInstances++;
        assetInventory.totalBytes+=raw.byteLength;
        assetInventory.files.push({file:n.file,bytes:raw.byteLength,instances:1});
        deferredSouth=null;activeSetup=null;lastVisualRig='';requestDraw();
      }catch(e){
        if(visibleF02Frame())fallbackToSvg(Object.assign(Error('Не удалось загрузить GLB ('+n.file+'): '+String(e?.message||e)),{failedFile:n.file,url:new URL(n.file,SITE_ROOT).href}));
      }finally{deferredSouthPending=false;}
    },1000);
  }
  function pickInstrument(e) {
    if(!rigPose || !observer || !activeSetup || !worldContext?.canInstrument || anim || instrumentLocked || guideSequence || isOverview)return;
    const rect=canvas.getBoundingClientRect(),aspect=canvas.width/canvas.height;
    const f=norm(sub(observer.target,observer.position)),r=norm(vectorCross(f,[0,0,1])),u=vectorCross(r,f);
    const half=Math.min(Math.tan(105*Math.PI/360),Math.max(Math.tan(observer.fov*Math.PI/360),Math.tan(49*Math.PI/360)/aspect));
    const dx=((e.clientX-rect.left)/rect.width*2-1)*half*aspect;
    const dy=(1-2*(e.clientY-rect.top)/rect.height)*half;
    const ray=add(f,add(scale(r,dx),scale(u,dy)));
    const shape=rigMesh.get(rigPose.id);
    if(!shape)return;
    // Compile native topology once. Pose exact visible head/trunnion triangles on
    // click in world space; the exterior hit-test must follow the rendered model.
    shape.compiled??=compileCollider(shape.data,{collectMeshes,accessor});
    const posed=poseCollider(shape.compiled,rigPose,{place,mul,trs,point});
    if(firstHit(observer.position,add(observer.position,scale(ray,4)),[posed]).blocked)window.__shell?.openActualInstrument?.(guided?guidePrimary:worldInstrument);
  }
  function stationView(far){
    const c=worldContext;
    const isF02Mode=F02_VISUAL_ENABLED&&c?.mission==='F02';
    const st=f02FlightActive?f02FlightStation:(!isOverview&&isWorld&&c?.started&&!c.accepted?c.stationId:null);
    const m3=!f02FlightActive && far && st===preset?.id && c?.mission==='F01';
    const wantsDl=st==='S1'||st==='S2';
    if(wantsDl&&deferredSouth)loadDeferredSouth();
    const dl=wantsDl&&rigMesh.has('dl-site');
    const key=(m3||dl)?st:'';
    if(key!==activeSetup){
      activeSetup=key;
      renderer.setAssetVisible('m3-site',!!m3);
      renderer.setAssetVisible('dl-site',dl);
      for(const id of ['K2','K3','K4'])renderer.setAssetVisible('sight-'+id,!SHARED_F01 && !!m3 && id!==st);
    }
    cross.hidden=true;
    if(!key){rigPose=null;lastVisualRig='';return camera;}
    if(dl && isF02Mode){
      const sp=st==='S2'?F02_POINTS.S2:F02_POINTS.S1;
      const aim=st==='S2'?F02_POINTS.RpB:F02_POINTS.T;
      const yaw=Math.atan2(aim[1]-sp[1],aim[0]-sp[0]);
      rigPose={id:'dl-site',position:[sp[0],sp[1],sp[2]-F02_RIG_AXIS_M],rotation:[0,0,yaw-Math.PI/2]};
      const signature=JSON.stringify(rigPose);
      if(signature!==lastVisualRig){renderer.updateAssetTransform(rigPose.id,rigPose);lastVisualRig=signature;}
      if(f02FlightActive || isOverview || (preset && !/^S[12]$/.test(preset.id))) return camera;
      const a=Math.cos(yaw),b=Math.sin(yaw);
      const portrait=canvas.clientWidth<canvas.clientHeight;
      const back=portrait?1.86:1.56,side=portrait?.24:.54;
      return {position:[sp[0]-a*back+b*side,sp[1]-b*back-a*side,sp[2]+.18],
        target:[aim[0],aim[1],sp[2]-.32],fov:portrait?60:46};
    }
    const [x,y]=m3?camera.position:st==='S1'?[30,-19]:[6,-15];
    const yaw=Math.atan2(camera.target[1]-y,camera.target[0]-x);
    const a=Math.cos(yaw),b=Math.sin(yaw);
    rigPose=m3?visualM3Pose(camera,preset):{id:'dl-site',position:[x,y,0],rotation:[0,0,yaw-Math.PI/2]};
    const signature=JSON.stringify(rigPose);
    if(signature!==lastVisualRig){renderer.updateAssetTransform(rigPose.id,rigPose);lastVisualRig=signature;}
    const portrait=canvas.clientWidth<canvas.clientHeight;
    const back=portrait?1.86:1.55,side=portrait?.24:.58;
    return {position:[x-a*back+b*side,y-b*back-a*side,1.76],
      target:[x+3*a,y+3*b,1.12],fov:portrait?62:48};
  }
  function syncCamButtons() {
    for (const [id, b] of camButtons) {
      b.classList.toggle('is-active', preset?.id === id);
      b.setAttribute('aria-pressed', String(preset?.id === id));
    }
  }

  function commit(id) {
    if (!scene) return;
    const found = scene.cameras.find(x => x.id === id);
    if (!found) return;
    preset = found;
    camera = copyCam(preset);
    cross.hidden = !isStation();
    badge.textContent = preset.label || preset.id;
    syncCamButtons();
    syncMotionUi();
    requestDraw();
  }

  function skipAnim() {
    if (!anim) return;
    clearTimeout(anim.mid);
    clearTimeout(anim.end);
    const id = anim.id;
    anim = null;
    fade.style.transition = 'none';
    fade.style.opacity = '0';
    commit(id);
  }

  function choose(id) {
    if (!ready || !scene || instrumentLocked || guideSequence) return;
    if (anim) skipAnim();
    if (reducedMotionActive() || id === preset?.id) {
      commit(id);
      return;
    }
    anim = { id, mid: null, end: null };
    syncMotionUi();
    fade.style.transition = 'opacity 170ms ease';
    fade.style.opacity = '1';
    anim.mid = setTimeout(() => {
      if (!anim || disposed) return;
      commit(id);
      fade.style.opacity = '0';
    }, 180);
    anim.end = setTimeout(() => {
      if (anim && !disposed) {
        anim = null;
        fade.style.transition = 'none';
        fade.style.opacity = '0';
        syncMotionUi();
      }
    }, 380);
  }

  function cancelGuidedArrival() {
    guideSequence?.cancel();guideSequence=null;f02FlightActive=false;guidePhase='idle';guideMessage='';
    f02World?.sync(window.__shell?.getWorldContext?.(),{flyover:false});
    updateWorldHud();
  }
  function evalCatmullRom(pts, t) {
    const n = pts.length - 1;
    const s = Math.max(0, Math.min(1, t)) * n;
    const i = Math.min(n - 1, Math.floor(s));
    const u = s - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    const u2 = u * u, u3 = u2 * u;
    return p0.map((_, k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3));
  }
  function f02ObserverPose(stId) {
    const sp = stId === 'S2' ? F02_POINTS.S2 : F02_POINTS.S1;
    const aim = stId === 'S2' ? F02_POINTS.RpB : F02_POINTS.T;
    const yaw = Math.atan2(aim[1] - sp[1], aim[0] - sp[0]);
    const a = Math.cos(yaw), b = Math.sin(yaw);
    const portrait = canvas.clientWidth < canvas.clientHeight;
    const back = portrait ? 1.86 : 1.56, side = portrait ? 0.24 : 0.54;
    return { position: [sp[0] - a * back + b * side, sp[1] - b * back - a * side, sp[2]+.18], target: [aim[0], aim[1], sp[2]-.32], fov: portrait ? 60 : 46 };
  }
  function startF02Arrival(id = 'S1', samePlace = false, opts = {}) {
    if (!F02_VISUAL_ENABLED || !ready || disposed || instrumentLocked) return false;
    if (guideSequence) cancelGuidedArrival();
    if (!['S1', 'S2'].includes(id)) id = 'S1';
    activateWorld();
    f02FlightStation = id;
    const end = f02ObserverPose(id);
    const durationMs = id === 'S2' ? 3800 : 8600;
    const posKeys = id === 'S2'
      ? [[-40,-27,3.8],[-31,-14,5.2],[-32,10,6.2],[-31,17,3.8],end.position]
      : [[-88,-66,29],[-65,-36,9],[-53,-13,4.2],[-34,-13,5.2],[-40,-31,3.8],end.position];
    const tgtKeys = id === 'S2'
      ? [[F02_POINTS.T[0],F02_POINTS.T[1],F02_POINTS.T[2]+1.5],[F02_POINTS.T[0],F02_POINTS.T[1],F02_POINTS.T[2]+1.5],[...F02_POINTS.S2],[F02_POINTS.RpB[0],F02_POINTS.RpB[1],F02_POINTS.RpB[2]+1.5],end.target]
      : [[-27,13,1.3],[-54,-18,1.4],[F02_POINTS.RpA[0],F02_POINTS.RpA[1],F02_POINTS.RpA[2]+1.5],[F02_POINTS.T[0],F02_POINTS.T[1],F02_POINTS.T[2]+1.5],[...F02_POINTS.S1],end.target];
    const captions = id === 'S2'
      ? [[0.0, 'Переносим нивелир SOUTH DL-202 к установке S2.'], [0.45, 'Рейка на поворотном знаке T остаётся на месте — поворачиваем её к S2.'], [0.80, 'Подходим к S2. Наведите на T и контрольный репер Rp-Б.']]
      : [[0.0, 'Опорная сеть проверена. Передадим высотную отметку по площадке цифровым нивелиром SOUTH DL-202.'],
         [0.24, 'Новый западный въезд и исходный репер Rp-А (101,250 м) — отсюда начинаем нивелирный ход.'],
         [0.52, 'На установке S1 снимаем задний отсчёт по Rp-А и передний по поворотному знаку T.'],
         [0.78, 'Затем перенесём прибор на S2 к реперу Rp-Б. Подходим к установке S1…']];
    const sample = (rawK) => {
      const k = Math.max(0, Math.min(1, rawK));
      const e = k * k * (3 - 2 * k);
      return { position: evalCatmullRom(posKeys, e), target: evalCatmullRom(tgtKeys, e), fov: (id === 'S2' ? 47 : 48) - 2 * e };
    };
    let rafId = null, t0 = performance.now(), done = false, timer = null;
    const finish = (instant = false) => {
      if (done) return; done = true;
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      if (timer !== null) { clearTimeout(timer); timer = null; }
      f02FlightActive = false;
      guideSequence = null;
      guidePhase = 'idle'; guideMessage = '';
      commit(id);
      camera = end;
      lastSyncedPreset = id;
      f02World?.sync(window.__shell?.getWorldContext?.(), { flyover: false });
      syncMotionUi(); updateWorldHud(); requestDraw();
      opts.onComplete?.();
    };
    const handle = {
      cancel() { done = true; if (rafId !== null) cancelAnimationFrame(rafId); if (timer !== null) clearTimeout(timer); f02FlightActive = false; f02World?.sync(window.__shell?.getWorldContext?.(), { flyover: false }); },
      skipFlight() { finish(true); },
      setProgress(k) { f02FlightActive = true; guidePhase = 'flight'; camera = sample(k); const cap = captions.filter(x => k >= x[0]).at(-1); guideMessage = cap ? cap[1] : ''; updateWorldHud(); requestDraw(); },
      get phase() { return done ? 'end' : 'flight'; }
    };
    guideSequence = handle;
    if (samePlace || reducedMotionActive()) { finish(true); return true; }
    f02FlightActive = true;
    guidePhase = 'flight';
    guideMessage = captions[0][1];
    preset = scene.cameras.find(x => x.id === 'F02-overview') || preset;
    camera = sample(0);
    f02World?.sync(window.__shell?.getWorldContext?.(), { flyover: true });
    const tick = (now) => {
      if (done) return;
      const k = Math.max(0, Math.min(1, (now - t0) / durationMs));
      camera = sample(k);
      const cap = captions.filter(x => k >= x[0]).at(-1);
      if (cap && guideMessage !== cap[1]) guideMessage = cap[1];
      updateWorldHud();
      requestDraw();
      if (k >= 1) { finish(false); return; }
      rafId = requestAnimationFrame(tick);
    };
    syncMotionUi(); updateWorldHud(); requestDraw();
    if (opts.manual) return true;
    rafId = requestAnimationFrame(tick);
    return true;
  }
  function startGuidedArrival(id, samePlace=false) {
    if(!guided||!ready||disposed||instrumentLocked||guideSequence||!['K1','K4'].includes(id))return false;
    const final=scene.cameras.find(x=>x.id===id);
    const overview=scene.cameras.find(x=>x.id==='overview');
    if(!final||!overview)return false;
    activateWorld();
    const end=copyCam(final),start=samePlace?end:id==='K1'?copyCam(overview):{position:camera.position.slice(),target:camera.target.slice(),fov:camera.fov};
    // Presentation cameras only, never passed to an instrument. Overview and local high approach.
    const via=id==='K1'?{position:[-13,-22,13],target:[42,55,10],fov:54}:
      {position:[-18,12,11],target:[28,55,7],fov:54};
    const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    const blend=(a,b,t)=>{const u=t*t*(3-2*t);return {position:mix(a.position,b.position,u),target:mix(a.target,b.target,u),fov:a.fov+(b.fov-a.fov)*u}};
    guidePhase='flight';guideMessage=PURPOSE;
    // Do not change project/station or write observations while the cinematic is running.
    guideSequence=startArrival({
      getProject:()=>window.__shell?.getGuidedProject?.(),
      reducedMotion:reducedMotionActive()||samePlace,
      onFly(k){
        guidePhase='flight';guideMessage=k<.25?PURPOSE:'Переносим взгляд к месту работы…';
        preset=overview;
        if(samePlace)camera=end;
        else if(k<.22)camera=start;
        else if(k<.63)camera=blend(start,via,(k-.22)/.41);
        else camera=blend(via,end,(k-.63)/.37);
        updateWorldHud();requestDraw();
      },
      onLand(){
        guidePhase='quiet';guideMessage='';commit(id);
        if(!window.__shell?.landGuidedStation?.(id))throw Error('Не удалось выбрать установку.');
        lastSyncedPreset=id;updateWorldHud();requestDraw();
      },
      onReady(){
        guideSequence=null;guidePhase='idle';guideMessage='';
        syncMotionUi();updateWorldHud();requestDraw();
        // Keep the genuine station visible. The bottom button or the rig's triangle hit opens the real instrument.
      },
      onOther(){cancelGuidedArrival();syncFromShell()},
      onError(){cancelGuidedArrival();syncFromShell()}
    });
    // Only the visual cinematic advances traffic; landing still freezes the real measuring workflow.
    syncMotionUi();updateWorldHud();requestDraw();return true;
  }

  function activateWorld() {
    if (isWorld) return;
    outsideFocus = document.activeElement;
    isWorld = true;
    wrap.classList.add('is-world');
    wrap.setAttribute('role','dialog');
    wrap.setAttribute('aria-modal','true');
    wrap.setAttribute('aria-label','Стройка GeoLab');
    document.documentElement.classList.add('cs-site3d-world-open');
    inertOutside();
  }

  function openWorld() {
    if (!ready || disposed || !scene || instrumentLocked) return false;
    if (isOverview) return closeOverview({ restoreCamera: true });
    const wasOpen = isWorld;
    activateWorld();
    syncFromShell(false);
    updateWorldHud();
    requestDraw();
    if (!wasOpen) canvas.focus({ preventScroll: true });
    return true;
  }

  function restoreStationCamera() {
    if (!ready || !scene) return;
    if (anim) skipAnim();
    const desired = getDesiredStationPreset() || returnState?.presetId || 'hero';
    const old = returnState;
    lastSyncedPreset = desired;
    commit(desired);
    if (old?.key === contextKey() && old.presetId === desired && old.pose) {
      camera = { position: old.pose.position.slice(), target: old.pose.target.slice(), fov: old.pose.fov };
    }
    requestDraw();
  }

  function openOverview() {
    if (!ready || disposed || !scene || instrumentLocked) return false;
    if (!isOverview) {
      if (anim) skipAnim();
      returnState = {
        key: contextKey(), presetId: preset?.id || getDesiredStationPreset() || 'hero',
        stationLabel: computeReturnLabel(),
        pose: camera && { position: camera.position.slice(), target: camera.target.slice(), fov: camera.fov }
      };
      activateWorld();
      isOverview = true;
      wrap.classList.add('is-overview');
      wrap.setAttribute('aria-label','Обзор 3D-стройки GeoLab');
      document.documentElement.classList.add('cs-site3d-overview-open');
    }
    returnBtn.textContent = returnState.stationLabel;
    commit(F02_VISUAL_ENABLED && window.__shell?.getWorldContext?.()?.mission === 'F02' ? 'F02-overview' : 'overview');
    updateWorldHud();
    refreshMeta();
    requestDraw();
    returnBtn.focus({ preventScroll: true });
    return true;
  }

  function closeOverview({ restoreCamera = true } = {}) {
    if (!isOverview || instrumentLocked) return false;
    isOverview = false;
    wrap.classList.remove('is-overview');
    wrap.setAttribute('aria-label','Стройка GeoLab');
    document.documentElement.classList.remove('cs-site3d-overview-open');
    if (restoreCamera) restoreStationCamera();
    updateWorldHud();
    worldOverview.focus({ preventScroll: true });
    return true;
  }

  function closeWorld({ restoreFocus = true, force = false } = {}) {
    if (!isWorld || (instrumentLocked && !force)) return false;
    if(guideSequence)cancelGuidedArrival();
    if (isOverview && !instrumentLocked) restoreStationCamera();
    isOverview = false;
    isWorld = false;
    wrap.classList.remove('is-world','is-overview');
    wrap.removeAttribute('role');
    wrap.removeAttribute('aria-modal');
    wrap.removeAttribute('aria-label');
    document.documentElement.classList.remove('cs-site3d-world-open','cs-site3d-overview-open');
    releaseOutside();
    updateWorldHud();
    if (restoreFocus && outsideFocus?.isConnected && outsideFocus.getClientRects().length) {
      outsideFocus.focus({ preventScroll: true });
    }
    outsideFocus = null;
    requestDraw();
    return true;
  }

  function setInstrumentLock(value) {
    const next = Boolean(value);
    if (next === instrumentLocked) return;
    if (next && anim) skipAnim();
    instrumentLocked = next;
    if(window.__shell?.getWorldContext?.()?.mission==='F02'){
      const f=document.getElementById('f02Field');
      f?.contentWindow?.postMessage({type:next?'career:f02-world-refresh':'career:f02-world-close'},location.origin);
    }
    if(next)opticEpoch++;
    else if(SHARED_F01)window.dispatchEvent(new CustomEvent("career:optical-unfreeze"));
    activePointers.clear(); drag = null; lastDist = 0;
    if (next && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!next) syncFromShell(false);
    syncMotionUi();
  }

  if (headerOverviewBtn) {
    headerOverviewBtn.onclick = () => openOverview();
  }
  returnBtn.onclick = () => closeOverview({ restoreCamera: true });

  const onOverviewKey = e => {
    // The native instrument dialog owns its own Escape; do not close its world.
    if (!isWorld || instrumentLocked || e.defaultPrevented || e.key !== 'Escape') return;
    if(guideSequence){e.preventDefault();guideSequence.skipFlight();return;}
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopPropagation();
    if (isOverview) closeOverview({ restoreCamera: true });
    else closeWorld();
  };
  window.addEventListener('keydown', onOverviewKey);

  function dragCamera(dx, dy) {
    if (!camera || !ready || instrumentLocked || anim || guideSequence) return;
    const v = isStation() ? sub(camera.target, camera.position) : sub(camera.position, camera.target);
    const dist = Math.hypot(...v);
    const yaw = Math.atan2(v[1], v[0]) - dx * 0.006;
    const pitch = Math.max(-1.3, Math.min(1.38, Math.asin(v[2] / dist) + (isStation() ? -dy : dy) * 0.005));
    const next = [Math.cos(yaw) * Math.cos(pitch) * dist, Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist];
    if (isStation()) camera.target = add(camera.position, next);
    else {
      camera.position = add(camera.target, next);
      camera.position[2] = Math.max(1.4, camera.position[2]);
    }
    requestDraw();
  }

  function zoom(factor) {
    if (instrumentLocked || isStation() || !ready || anim || guideSequence || !camera) return;
    const v = sub(camera.position, camera.target);
    const dist = Math.hypot(...v);
    const n = Math.max(9, Math.min(550, dist * factor));
    camera.position = add(camera.target, scale(v, n / dist));
    camera.position[2] = Math.max(1.4, camera.position[2]);
    requestDraw();
  }

  canvas.addEventListener('pointerdown', e => {
    if (!ready || anim || instrumentLocked || guideSequence) return;
    tap=!activePointers.size && e.button===0 && activeSetup ? e : null;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    activePointers.set(e.pointerId, [e.clientX, e.clientY]);
    drag = [e.clientX, e.clientY];
    lastDist = 0;
  });
  canvas.addEventListener('pointermove', e => {
    if (!activePointers.has(e.pointerId) || !drag) return;
    activePointers.set(e.pointerId, [e.clientX, e.clientY]);
    if(tap && Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<=6)return;
    tap=null;
    if (activePointers.size === 2) {
      const [a, b] = activePointers.values();
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastDist > 0) zoom(lastDist / d);
      lastDist = d;
    } else if (activePointers.size === 1) {
      dragCamera(e.clientX - drag[0], e.clientY - drag[1]);
    }
    drag = [e.clientX, e.clientY];
  });
  const onUp = e => {
    const hit=tap?.pointerId===e.pointerId && e.type==='pointerup' && Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<=6;
    tap=null;
    activePointers.delete(e.pointerId);
    if(hit)pickInstrument(e);
    lastDist = 0;
    drag = activePointers.values().next().value || null;
  };
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', e => {
    if (ready && !isStation()) {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.001));
    }
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    if (!ready || instrumentLocked) return;
    const m = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key];
    if (m) { e.preventDefault(); dragCamera(...m); }
    else if (e.key === '+' || e.key === '=') zoom(0.88);
    else if (e.key === '-') zoom(1.12);
  });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    ready = false;
    fallbackToSvg(new Error('WebGL2 потерял контекст. Обновите страницу.'));
  });

  function applyQuality(initial = false) {
    if (!renderer || instrumentLocked || (!initial && lightLocked())) return;
    const tier = shellQualityTier();
    if (nightRig) {
      nightRig.setQuality(tier);
      applyLighting();
    }
    if (!nightRig) renderer.setLighting(daylight(tier !== 'mobile'));
    renderer.setPixelRatio(Math.min(qualityRatio(tier), lightingFrame?.budget?.pixelRatioCap ?? 1.6));
    renderer.setDynamicShadows(tier !== 'mobile');
    requestDraw();
  }

  const ro = new ResizeObserver(() => {
    if (renderer && !instrumentLocked) renderer.setPixelRatio(qualityRatio(shellQualityTier()));
    if (ready && !instrumentLocked && isOverview && preset?.id === 'overview') {
      camera = copyCam(preset);
    }
    requestDraw();
  });
  ro.observe(canvas);

  const onVis = () => {
    if (document.hidden && anim) skipAnim();
    if(document.hidden&&guideSequence)cancelGuidedArrival();
    syncMotionUi();
  };
  document.addEventListener('visibilitychange', onVis);

  const appEl = document.querySelector('#careerApp');
  const qObs = new MutationObserver(() => applyQuality(false));
  if (appEl) qObs.observe(appEl, { attributes: true, attributeFilter: ['data-cs-quality'] });

  function syncFromShell() {
    syncWorldFromCore();
    updateWorldHud();
    if (!ready || isOverview || instrumentLocked || guideSequence) return;
    const desired = getDesiredStationPreset() || 'hero';
    if (desired === lastSyncedPreset && preset?.id === desired) return;
    if (anim?.id === desired) return;
    lastSyncedPreset = desired;
    choose(desired);
  }

  const onCoreEvent = () => setTimeout(() => syncFromShell(), 60);
  const onWorldUi = () => syncFromShell();
  window.addEventListener('career:change', onCoreEvent);
  window.addEventListener('career:selected', onCoreEvent);
  window.addEventListener('career:world-ui', onWorldUi);
  const onUiClick = e => {
    if (e.target.closest?.('.cs-station-chip, #k1, #k4, #openF02, #tabF01, .cs-map-flyhud button')) {
      setTimeout(() => syncFromShell(true), 80);
    }
  };
  document.addEventListener('click', onUiClick);

  async function init() {
    try {
      renderer = createRenderer(canvas);
      const query=new URLSearchParams(location.search);
      let lookManifest=query.get('nativefirst')==='off'?authoredManifest:applyAntigravityCity(authoredManifest);
      // The unified host gives each mission its own instrument iframe. Keep
      // complete assets for standalone/legacy views and explicit F02 entry.
      if(scopedF01){
        deferredSouth=lookManifest.nodes.find(n=>n.id==='dl-site')||null;
        if(deferredSouth)lookManifest={...lookManifest,nodes:lookManifest.nodes.filter(n=>n!==deferredSouth)};
      }
      const { manifest, glbs, assets } = await ensureAssetsLoaded(lookManifest, (done, total) => {
        if (!disposed) {
          const phrase = done < total ? 'Подготавливаем площадку…' : 'Выставляем прибор…';
          badge.textContent = phrase;
          if(guided){guidePhase='loading';guideMessage=phrase;updateWorldHud()}
        }
      });
      if (disposed) return;
      scene = { ...manifest, nodes: [...manifest.nodes], cameras: [...manifest.cameras.slice(), ...(F02_VISUAL_ENABLED ? F02_CAMERAS : [])] };
      const groups = new Map();
      for (const n of scene.nodes) {
        if (!groups.has(n.file)) groups.set(n.file, []);
        groups.get(n.file).push(n);
      }
      let loadedInstances = 0;
      async function prepareGroup([file, nodes]) {
        try {
          return await renderer.prepare(file, glbs.get(file), {
            transientMacro:nodes.length===1 && Object.hasOwn(FAR_ASSETS,nodes[0].id),
            sourceSHA256:glbs.get(file).digest
          });
        } catch (e) {
          const err = new Error(`Ошибка разбора GLB (${file}): ${String(e?.message || e)}`);
          err.failedFile = file;
          err.url = new URL(file, SITE_ROOT).href;
          throw err;
        }
      }
      // Bound concurrent texture decoding and preserve manifest draw order.
      const entries = [...groups];
      const batchSize = navigator.deviceMemory <= 2 ? 2 : 4;
      for (let i = 0; i < entries.length; i += batchSize) {
        const batch = entries.slice(i, i + batchSize);
        const prepared = await Promise.all(batch.map(prepareGroup));
        if (disposed) return;
        for (const [j, [, nodes]] of batch.entries()) {
          const data = prepared[j];
          for (const n of nodes) {
            const skin=manifest.citySkins?.[n.id];let visual=data;
            if(skin){const alt=glbs.get(skin.replacement);if(n.file!==skin.source||glbs.get(n.file).digest!==skin.sourceSHA256||alt?.digest!==skin.sha256)throw Error('City facade pin mismatch');visual=await renderer.prepare(skin.replacement,alt,{sourceSHA256:alt.digest});if(disposed)return;}
            renderer.instance(n, visual);
            loadedInstances++;
          }
        }
      }
      nativeFirstWorld=await installNativeFirstWorld({renderer,manifest:authoredManifest,root:SITE_ROOT,parseGLB});
      if(disposed)return;
      const onlyM3=window.parent!==window&&new URLSearchParams(location.search).get('mission')==='F01';
      if(!onlyM3)f02World=await installF02World({renderer,root:SITE_ROOT,parseGLB});
      if(disposed)return;
      nativeFirstWorld.sync(window.__shell?.getWorldContext?.());
      f02World?.sync(window.__shell?.getWorldContext?.());
      if (disposed) return;
      rigMesh=new Map(scene.nodes.filter(n=>['m3-site','dl-site'].includes(n.id)).map(n=>[n.id,{data:glbs.get(n.file)}]));
      if(SHARED_F01){
        const raw=await (await fetch(new URL(OPTIC_MARKER,SITE_ROOT))).arrayBuffer();
        if(disposed)return;
        const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
        if(disposed)return;
        if(digest!==OPTIC_MARKER_SHA)throw Error('Marker asset hash mismatch');
        const pdata=await renderer.prepare(OPTIC_MARKER,parseGLB(raw),{sourceSHA256:digest});
        if(disposed)return;
        opticTargets=fromPinnedCore(window.CareerF01,'K1',{mission:'F01',coreCommit:OPTIC_CORE,assetUrl:OPTIC_MARKER}).map((p,i)=>({...p.node,id:'physical-f01-'+i}));
        for(const n of opticTargets){renderer.instance(n,pdata);renderer.setAssetVisible(n.id,false);}
        for(const id of ['K2','K3','K4'])renderer.setAssetVisible('sight-'+id,false);
        opticMarkerReady=true;syncOpticMarkers();
      }
      renderer.setDynamicAssets([...ACTOR_IDS,...(manifest.cityTraffic||[]).map(x=>x.id)]);
      cityLife=attachCity(renderer,manifest,stage);
      syncUtility();

      assetInventory = {
        ...assets,
        loadedInstances,
        files: assets.files.map(f => ({ ...f })),
      };

      ready = true;
      stage.dataset.csSite3dState = 'live-3d';
      for (const b of camButtons.values()) b.disabled = false;
      resetBtn.disabled = false;
      barOverviewBtn.disabled = false;
      if (headerOverviewBtn) headerOverviewBtn.disabled = false;

      // Real day/evening/night rig from career-visible-site@258f096
      try {
        nightRig = createVisibleNightRig(authoredManifest, {
          createShiftLighting,
          shift: 'day',
          quality: shellQualityTier(),
          reducedMotion: reducedMotionActive(),
        });
      } catch (e) {
        nightRig = null;
        lightingError = String(e?.message || e);
      }

      // Retain original motion proof and verify every reviewed source, including the flat base.
      try {
        const base=await (await fetch(new URL('motion-base.json',SITE_ROOT))).json();
        if(disposed)return;
        const buffers=new Map([...glbs].map(([file,g])=>[file,g.sourceBytes]));
        const extra=[...new Set(base.nodes.map(n=>n.file))].filter(file=>!buffers.has(file));
        for(let i=0;i<extra.length;i+=6){
          await Promise.all(extra.slice(i,i+6).map(async file=>{
            buffers.set(file,await (await fetch(new URL(file,SITE_ROOT))).arrayBuffer());
          }));
          if(disposed)return;
        }
        motion=await createEarlyStage5Motion({manifest:base,assetBuffers:buffers,enabled:true});
        if(disposed){motion?.dispose?.();motion=null;return;}
        if(!motion.ready)throw Error(motion.reason);
        motion.setPaused(true);
        applyMotionRecords(motion.snapshots());
      } catch (e) {
        if(disposed)return;
        motion?.dispose?.();
        motion = null;
        motionState.error = String(e?.message || e);
      }

      if(disposed)return;
      const initialPreset = getDesiredStationPreset() || 'hero';
      lastSyncedPreset = initialPreset;
      commit(initialPreset);
      applyQuality(true);
      if (nightRig && !lightingFrame) applyLighting();
      if (shellQualityTier() !== 'mobile') {
        await (skyJob || syncSky(lightingFrame?.shift || 'day'));
        if(disposed)return;
        await renderer.setGroundDetail(new URL(DETAIL,SITE_ROOT));
        if(disposed)return;
      }
      syncWorldFromCore();
      syncMotionUi();
      refreshMeta();

      cityInitComplete=true;requestDraw();
      window.GeoCareerSite3D = Object.freeze({
        mode: 'live-3d',
        fallbackReason: null,
        get ready() { return ready && !disposed; },
        copyModelBytes(file, hash) {
          const model = glbs.get(file);
          return !disposed && hash && model?.digest === hash ? model.sourceBytes.slice(0) : null;
        },
        get assets() {
          return JSON.parse(JSON.stringify(assetInventory));
        },
        getObserverCamera: () => observer ? JSON.parse(JSON.stringify(observer)) : null,
        getCamera: () => (camera && preset ? { preset: preset.id, position: camera.position.slice(), target: camera.target.slice(), fov: camera.fov } : null),
        // Read-only exterior diagnostic; never exposes or writes instrument state.
        getVisualRig: () => rigPose&&observer?{pose:JSON.parse(JSON.stringify(rigPose)),observer:JSON.parse(JSON.stringify(observer)),matrices:renderer.getAssetTransform(rigPose.id)}:null,
        chooseCamera: (id) => choose(id),
        isWorldOpen: () => isWorld,
        openWorld,
        closeWorld,
        startGuidedArrival,
        startF02Arrival,
        cancelGuidedArrival,
        getF02Info: () => ({ enabled: F02_VISUAL_ENABLED, loaded: Boolean(f02World?.loaded), active: Boolean(f02World?.active), assets: f02World?.assetCount || 0, instances: f02World?.instanceCount || 0, flightActive: f02FlightActive }),
        setFlightProgress: (k) => guideSequence?.setProgress?.(k),
        setViewPose: (pos, target, fov = 46) => { camera = { position: pos.slice(), target: target.slice(), fov }; if (preset) preset = { ...preset, id: 'F02-overview' }; requestDraw(); },
        setInstrumentLock,
        isOverviewOpen: () => isOverview,
        openOverview,
        closeOverview,
        getReturnLabel: () => returnState?.stationLabel || computeReturnLabel(),
        setShift,
        getLighting: () => (lightingFrame ? JSON.parse(JSON.stringify(lightingFrame)) : null),
        getLightingLock: lightLocked,
        getLightingError: () => lightingError,
        setMotionEnabled,
        getWorkEvents: () => {
          const s=window.GeoCareer.snapshot(window.__shell.getActiveProjectId());
          return events([...(s.attempt?.accepted?['F01']:[]),...(s.f02?.result?['F02']:[])]);
        },
        getFrozenF01Optics: frozenOptics,
        getFrozenF02Optics: frozenF02Optics,
        getMotion: () => ({
          ready: Boolean(motion),
          enabled: motionState.enabled,
          reason: lockReason(),
          seconds: motionState.seconds,
          records: JSON.parse(JSON.stringify(motionState.records)),
          error: motionState.error,
        }),
        getWorldState: () => (worldState ? JSON.parse(JSON.stringify(worldState)) : null),
        getLastWorldDelta: () => (lastDelta ? JSON.parse(JSON.stringify(lastDelta)) : null),
        diagnostics: () => renderer.diagnostics(),
        renderNow: () => {
          const stationMacro=['K1','K4'].includes(preset?.id),view=stationView(stationMacro); observer=view;
          f02World?.sync(worldContext,{flyover:f02FlightActive});
          renderer.render(stationMacro&&!guideSequence?{...view,id:preset.id,visualOnly:true,notInstrumentOcular:true}:view,
            {forceShadow:true,macroProfile:stationMacro&&!guideSequence?EARLY_FAR_PROFILE:null,stationBackdrop:requestStationBackdrop(view)});
        },
      });
      guidePhase='idle';guideMessage='';
      openWorld();
      if(guided){
        const c=window.__shell?.getWorldContext?.();
        if(c?.mission==='F01'&&!c.accepted&&(!c.started||!c.stationId))startGuidedArrival('K1');
        else if(c?.mission==='F01'&&c.guided?.action==='instrument')startGuidedArrival(c.stationId,true);
        else if(c?.mission==='F01'&&c.guided?.action==='travel')startGuidedArrival('K4');
        else if(c?.mission==='F02'&&F02_VISUAL_ENABLED)startF02Arrival(c.stationId==='S2'?'S2':'S1');
      }
      window.dispatchEvent(new CustomEvent('career:site3d-ready', { detail: { mode: 'live-3d' } }));
    } catch (err) {
      if (!disposed) fallbackToSvg(err);
    }
  }

  if(guided){guidePhase='loading';guideMessage='Готовим площадку…';activateWorld();updateWorldHud();}
  init();

  return {
    stage,
    dispose() {
      closeWorld({ restoreFocus: false, force: true });
      disposed = true;
      renderer?.disableEnvironment(); renderer?.disposeStationBackdrop();
      if (raf) cancelAnimationFrame(raf);
      if (anim) { clearTimeout(anim.mid); clearTimeout(anim.end); }
      motion?.dispose?.();
      ro.disconnect();
      qObs.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('career:change', onCoreEvent);
      window.removeEventListener('career:selected', onCoreEvent);
      window.removeEventListener('career:world-ui', onWorldUi);
      window.removeEventListener('keydown', onOverviewKey);
      document.removeEventListener('click', onUiClick);
      headerOverviewBtn?.remove();
    },
  };
}

let scanning = false;
async function scan() {
  if (scanning) return;
  const stage = document.querySelector('#careerApp .cs-map-stage');
  if (!stage) {
    fallbackStage = null;
    if (currentMount) {
      currentMount.dispose();
      currentMount = null;
    }
    return;
  }
  if (fallbackStage === stage && stage.isConnected) return;
  if (currentMount && currentMount.stage === stage && stage.isConnected) return;
  scanning = true;
  try {
    const probe = await probeManifestAvailable();
    const stillStage = document.querySelector('#careerApp .cs-map-stage');
    if (!stillStage || !stillStage.isConnected) return;
    if (fallbackStage === stillStage) return;
    if (currentMount && currentMount.stage === stillStage) return;
    if (!probe.ok) {
      fallbackStage = stillStage;
      mountFallbackNotice(stillStage, probe);
      return;
    }
    if (!hasWebGL2Support()) {
      fallbackStage = stillStage;
      mountFallbackNotice(stillStage, {
        code: 'webgl2-unavailable',
        message: 'Браузер не поддерживает WebGL2, необходимый для отрисовки реальных GLB-моделей.',
        url: probe.url,
      });
      return;
    }
    fallbackStage = null;
    if (currentMount) currentMount.dispose();
    currentMount = createSiteMount(stillStage, probe.manifest);
  } finally {
    scanning = false;
  }
}

const appRoot = document.querySelector('#careerApp');
if (appRoot) {
  new MutationObserver(() => scan()).observe(appRoot, { childList: true, subtree: true });
  scan();
}
