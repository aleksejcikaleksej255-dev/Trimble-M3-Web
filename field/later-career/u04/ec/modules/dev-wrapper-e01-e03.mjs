/* Isolated Developer Mode wrapper around frozen E01–E03 playable previews (mountPlayableMission).
 * Never edits early_career_measurements/ — wraps DOM, sandboxes iframe localStorage, persists a
 * separate dev state + dev journal under `geolab.dev.ec0610.*`, and supports per-mission reset.
 */
import { mountPlayableMission } from './mission-shell.mjs';
import {
  DEV_API_VERSION,
  getDevStorageKeys,
  getAllDevMissionRoutes,
  parseDevRouteOptions,
  listDevStorageKeys,
  writeDevJournal,
  getDevMissionStatus,
  resetDevMission,
  resetAllDevMissions,
} from './dev-mode-06-10.mjs';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function mountDevE01E03(host, missionId, { root = new URL('../', location.href) } = {}) {
  const routeOpts = parseDevRouteOptions(location.search, { devMode: true });
  const storageKeys = getDevStorageKeys(missionId);

  const notifyHost = (msg) => {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(msg, location.origin);
      else if (window.opener && !window.opener.closed) window.opener.postMessage(msg, location.origin);
    } catch {}
  };

  let runNumber = 1;
  if (routeOpts.resetOnLoad) {
    const r = resetDevMission(missionId, { storage: localStorage });
    runNumber = r.nextRunNumber;
    try {
      const cleanUrl = new URL(location.href);
      cleanUrl.searchParams.delete('reset');
      history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    } catch {}
  }

  // Load saved dev state BEFORE mounting so we can hydrate observations/stakes/station
  let saved = null;
  try {
    const raw = localStorage.getItem(storageKeys.stateKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.schema === 'geolab.dev.e01e03/v1' && parsed.missionId === missionId) {
        saved = parsed;
        runNumber = Number(parsed.devRunNumber || runNumber);
      }
    }
  } catch {}

  const api = await mountPlayableMission(host, missionId, { root });
  api.state.devRunNumber = runNumber;
  api.state.storageScope = 'dev';
  api.state.mode = routeOpts.initialMode || saved?.mode || 'training';

  if (saved) {
    if (Array.isArray(saved.observations)) api.state.observations.splice(0, api.state.observations.length, ...saved.observations);
    if (Array.isArray(saved.rejections) && Array.isArray(api.state.rejected)) {
      api.state.rejected.splice(0, api.state.rejected.length, ...saved.rejections);
    }
    if (saved.stationId && api.spec.stations[saved.stationId]) api.setStation(saved.stationId);
    if (missionId === 'E03' && Array.isArray(saved.partnerLocal)) api.setPartnerLocal(saved.partnerLocal[0], saved.partnerLocal[1]);
    if (saved.stakes && typeof saved.stakes === 'object') Object.assign(api.state.stakes, saved.stakes);
    if (saved.passed) api.state.passed = true;
    if (saved.lastGrade) api.state.lastGrade = saved.lastGrade;
  }

  const refreshJournalDOM = () => {
    const countEl = host.querySelector('#ecmObsCount');
    if (countEl) countEl.textContent = String(api.state.observations.length);
    const list = host.querySelector('#ecmLogList');
    if (!list) return;
    if (!api.state.observations.length) {
      list.innerHTML = `<div class="ecm-empty">Измерений пока нет.</div>`;
      return;
    }
    list.innerHTML = [...api.state.observations].reverse().map((o) => {
      const lbl = api.spec.nodeLabels[o.nodeName] || o.nodeName || 'Поверхность';
      const cls = o.kind === 'wrong' || o.kind === 'occluder' ? 'ecm-obs wrong' : 'ecm-obs';
      const hAbs = o.enu ? (api.spec.datumH0 + o.enu[2]).toFixed(3) : '—';
      const loc = o.local ? `u=${o.local[0].toFixed(3)} · v=${o.local[1].toFixed(3)} · H=${hAbs}` : '';
      return `<div class="${cls}">
        <strong>${esc(o.id)} [${esc(o.stationId)}] · ${esc(lbl)}</strong>
        <small>${loc}</small>
        <small>SD=${o.distance?.toFixed(3) ?? '—'} м · ГК=${o.haDeg?.toFixed(2) ?? '—'}° · ${esc(o.edmMode)} · ${o.focused ? 'резкость ОК' : 'размыто'}</small>
      </div>`;
    }).join('');
  };
  if (saved) refreshJournalDOM();

  // Inject DEV badge, Reset button & hide back-link when embedded
  const topbar = host.querySelector('.ecm-topbar');
  const groups = topbar ? topbar.querySelectorAll('.ecm-group') : [];
  if (routeOpts.embed) {
    const backLink = topbar?.querySelector('a.ecm-btn');
    if (backLink) backLink.hidden = true;
  }
  if (groups[0]) {
    const badge = document.createElement('span');
    badge.className = 'ecm-badge dev';
    badge.id = 'ecmDevBadge';
    badge.title = 'Режим разработчика: отдельный журнал и сохранения, прогресс карьеры не изменяется';
    badge.textContent = `DEV · #${runNumber}`;
    groups[0].append(badge);
  }

  const persist = () => {
    const payload = {
      schema: 'geolab.dev.e01e03/v1',
      missionId,
      storageScope: 'dev',
      devRunNumber: Number(api.state.devRunNumber || runNumber),
      stationId: api.state.stationId,
      mode: api.state.mode,
      observations: api.state.observations || [],
      rejections: api.state.rejected || [],
      partnerLocal: api.state.partnerLocal || null,
      stakes: api.state.stakes || {},
      passed: Boolean(api.state.passed),
      lastGrade: api.state.lastGrade || null,
    };
    try {
      localStorage.setItem(storageKeys.stateKey, JSON.stringify(payload));
    } catch {}
    writeDevJournal(missionId, payload, localStorage);
    notifyHost({
      type: 'geolab:dev:journal-updated',
      missionId,
      storageScope: 'dev',
      affectsCareer: false,
      runNumber: payload.devRunNumber,
      stationId: payload.stationId,
      observationsCount: payload.observations.length,
      passed: payload.passed,
    });
  };
  persist();

  // Guarantee embedded instrument iframe loads with sandboxed ecStoragePrefix!
  const frame = host.querySelector('#ecmInstFrame');
  const buildSandboxedUrl = () => {
    const u = new URL(api.spec.instrumentPage, root);
    u.searchParams.set('dev', '1');
    u.searchParams.set('ecStoragePrefix', storageKeys.instrumentPrefix);
    u.searchParams.set('run', String(api.state.devRunNumber || runNumber));
    return u.href;
  };
  const ensureSandboxedSrc = () => {
    if (frame && !frame.getAttribute('src')) {
      frame.src = buildSandboxedUrl();
    }
  };
  for (const sel of ['#ecmBtnInst', '#ecmSmsGoInst']) {
    const el = host.querySelector(sel);
    if (el) el.addEventListener('click', ensureSandboxedSrc, true);
  }

  // Persist on observations, rejections, submit, stakes, station switches
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.type === 'ec:observation' || e.data?.type === 'ec:shot-rejected') {
      setTimeout(persist, 20);
    }
  });
  const submitBtn = host.querySelector('#ecmBtnSubmit');
  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      setTimeout(() => {
        const g = api.getLastGrade?.();
        if (g) {
          api.state.lastGrade = g;
          api.state.passed = Boolean(g.passed);
          if (g.passed) {
            notifyHost({
              type: 'geolab:dev:mission-passed',
              missionId,
              storageScope: 'dev',
              affectsCareer: false,
              runNumber: api.state.devRunNumber,
              summary: g.summary,
            });
          }
        }
        persist();
      }, 20);
    });
  }
  const stakeBtn = host.querySelector('#btnPlaceStake');
  if (stakeBtn) stakeBtn.addEventListener('click', () => setTimeout(persist, 20));
  for (const b of host.querySelectorAll('[data-station]')) {
    b.addEventListener('click', () => setTimeout(persist, 20));
  }

  const getDevStatus = () => ({
    ...getDevMissionStatus(missionId, localStorage),
    apiVersion: DEV_API_VERSION,
    devMode: true,
    stationId: api.state.stationId,
    mode: api.state.mode,
    observationsCount: (api.state.observations || []).length,
    rejectionsCount: (api.state.rejected || []).length,
    passed: Boolean(api.state.passed),
    runNumber: Number(api.state.devRunNumber || runNumber),
    iframeReady: api.isIframeReady(),
  });

  const resetMission = ({ reload = true } = {}) => {
    const res = resetDevMission(missionId, { storage: localStorage });
    runNumber = res.nextRunNumber;
    const payload = { ...res, runNumber, reloaded: Boolean(reload) };
    if (reload) {
      const u = new URL(location.href);
      u.searchParams.set('dev', '1');
      u.searchParams.set('reset', '1');
      notifyHost({ type: 'geolab:dev:mission-reset', ...payload });
      location.href = u.href;
      return payload;
    }
    if (Array.isArray(api.state.observations)) api.state.observations.length = 0;
    if (Array.isArray(api.state.rejected)) api.state.rejected.length = 0;
    api.state.passed = false;
    api.state.lastGrade = null;
    api.state.devRunNumber = runNumber;
    if (frame) frame.removeAttribute('src');
    const badge = host.querySelector('#ecmDevBadge');
    if (badge) badge.textContent = `DEV · #${runNumber}`;
    refreshJournalDOM();
    persist();
    notifyHost({ type: 'geolab:dev:mission-reset', ...payload });
    return payload;
  };

  if (groups[1]) {
    const resetBtn = document.createElement('button');
    resetBtn.className = 'ecm-btn warn';
    resetBtn.id = 'ecmBtnReset';
    resetBtn.type = 'button';
    resetBtn.textContent = 'Начать заново';
    resetBtn.onclick = () => resetMission({ reload: true });
    groups[1].append(resetBtn);
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('geolab:dev:')) return;
    if (e.data.type === 'geolab:dev:reset-mission') {
      const targetId = e.data.missionId || missionId;
      const result = targetId === missionId
        ? resetMission({ reload: e.data.reload !== false })
        : resetDevMission(targetId, { storage: localStorage });
      if (e.source && typeof e.source.postMessage === 'function') {
        e.source.postMessage({ type: 'geolab:dev:reset-result', requestId: e.data.requestId ?? null, ...result }, location.origin);
      }
    } else if (e.data.type === 'geolab:dev:get-status') {
      if (e.source && typeof e.source.postMessage === 'function') {
        e.source.postMessage({ type: 'geolab:dev:status', requestId: e.data.requestId ?? null, status: getDevStatus() }, location.origin);
      }
    }
  });

  window.GeoLabDevMission = {
    apiVersion: DEV_API_VERSION,
    missionId,
    devMode: true,
    storageScope: 'dev',
    storageKeys,
    getRoutes: () => getAllDevMissionRoutes(new URL('./', root).href),
    getStatus: getDevStatus,
    reset: resetMission,
    resetMission: (id = missionId, opts = {}) => (id === missionId ? resetMission(opts) : resetDevMission(id, { storage: localStorage })),
    resetAll: () => resetAllDevMissions({ storage: localStorage }),
    listStorageKeys: () => listDevStorageKeys(missionId, localStorage),
  };

  notifyHost({ type: 'geolab:dev:ready', missionId, apiVersion: DEV_API_VERSION, status: getDevStatus() });
  return { ...api, devMode: true, storageScope: 'dev', storageKeys, reset: resetMission, getDevStatus };
}
