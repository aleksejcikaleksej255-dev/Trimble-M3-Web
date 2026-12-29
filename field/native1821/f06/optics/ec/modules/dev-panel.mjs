/* Unified central Developer Mode panel for switching & restarting ALL GeoLab missions (№1–10).
 *
 * - Lists F01–F02 (host-adapter slots), E01–E03 (wrapped frozen previews), and F03–U02.
 * - Uses strictly isolated `geolab.dev.ec0610.*` state, journal & sandboxed instrument storage.
 * - Never modifies normal linear career progress or player menus.
 */
import {
  DEV_API_VERSION,
  DEV_NAMESPACE,
  DEV_ALL_MISSIONS_ORDER,
  getAllDevMissionRoutes,
  getDevMissionStatus,
  readDevJournal,
  listDevStorageKeys,
  resetDevMission,
  resetAllDevMissions,
} from './dev-mode-06-10.mjs';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function mountDevPanel(host, {
  baseUrl = new URL('../', location.href).href,
  initialMission = 'F03',
  hostAdapters = {},
  onClose = null,
  standalone = false,
} = {}) {
  const routes = getAllDevMissionRoutes(baseUrl, hostAdapters);
  let activeId = routes[initialMission] ? initialMission : 'F03';
  let activeMode = 'training';
  let destroyed = false;

  host.innerHTML = `
  <div class="gdp-root">
    <header class="gdp-topbar">
      <div class="gdp-group">
        <button class="gdp-btn gdp-drawer-btn" id="devDrawerBtn" type="button">☰ Задания</button>
        <span class="gdp-badge" title="Отдельный dev-журнал и сохранения: прогресс карьеры не изменяется">DEV · Карьера защищена</span>
        <span class="gdp-title" id="devActiveTitle">Загрузка…</span>
      </div>
      <div class="gdp-group">
        <button class="gdp-btn active" id="devModeTraining" type="button">Обучение</button>
        <button class="gdp-btn" id="devModeControl" type="button">Контроль</button>
        <button class="gdp-btn warn" id="devBtnRestart" type="button">↺ Перезапустить</button>
        <button class="gdp-btn" id="devBtnJournal" type="button">Журнал DEV</button>
        <a class="gdp-btn" id="devBtnOpenTab" href="#" target="_blank" rel="noopener">Открыть отдельно ↗</a>
        <button class="gdp-btn warn" id="devBtnResetAll" type="button">Сбросить все DEV</button>
        ${onClose ? '<button class="gdp-btn primary" id="devBtnClose" type="button">✕ Вернуться в игру</button>' : (standalone ? '<a class="gdp-btn" href="index.html">← Индекс</a>' : '')}
      </div>
    </header>
    <div class="gdp-body" id="devBody">
      <aside class="gdp-sidebar" id="devSidebar" aria-label="Список тестовых заданий">
        <div class="gdp-side-head">
          <b>Все задания №1–10</b><br>
          Отдельные тестовые сохранения (<code>${esc(DEV_NAMESPACE)}*</code>). Обычная карьера не меняется.
        </div>
        <div id="devMissionList" style="display:flex;flex-direction:column;gap:6px"></div>
      </aside>
      <main class="gdp-stage" id="devStage">
        <iframe class="gdp-frame" id="devFrame" title="Тестовая миссия GeoLab"></iframe>
        <div class="gdp-host-card" id="devHostCard" hidden></div>
      </main>
    </div>
    <dialog class="gdp-dialog" id="devJournalDlg" aria-label="Изолированный журнал DEV">
      <header>
        <h3 id="devJournalTitle">Журнал DEV</h3>
        <button class="gdp-btn" id="devJournalClose" type="button">Закрыть</button>
      </header>
      <div id="devJournalMeta" style="font-size:12px;color:#a9bfce;margin-bottom:8px"></div>
      <pre id="devJournalJson"></pre>
    </dialog>
  </div>`;

  const bodyEl = host.querySelector('#devBody');
  const listEl = host.querySelector('#devMissionList');
  const frame = host.querySelector('#devFrame');
  const hostCard = host.querySelector('#devHostCard');
  const titleEl = host.querySelector('#devActiveTitle');
  const openTabEl = host.querySelector('#devBtnOpenTab');
  const jDlg = host.querySelector('#devJournalDlg');
  const jTitle = host.querySelector('#devJournalTitle');
  const jMeta = host.querySelector('#devJournalMeta');
  const jJson = host.querySelector('#devJournalJson');

  const getStatusFor = (id) => {
    const r = routes[id];
    if (r?.source === 'host' && typeof hostAdapters?.[id]?.getStatus === 'function') {
      try {
        return { ...getDevMissionStatus(id, localStorage), ...hostAdapters[id].getStatus() };
      } catch {}
    }
    return getDevMissionStatus(id, localStorage);
  };

  const renderSidebar = () => {
    if (destroyed) return;
    listEl.innerHTML = DEV_ALL_MISSIONS_ORDER.map((id) => {
      const r = routes[id];
      const st = getStatusFor(id);
      let pillCls = 'clean';
      let pillText = 'Чисто';
      if (r.source === 'host' && !r.available) {
        pillCls = 'host';
        pillText = 'Host';
      } else if (st.passed) {
        pillCls = 'pass';
        pillText = 'Принято';
      } else if (st.hasSave && st.observationsCount > 0) {
        pillCls = 'work';
        pillText = `В работе · ${st.observationsCount}`;
      } else if (st.hasSave) {
        pillCls = 'work';
        pillText = `#${st.runNumber || 1}`;
      }
      const meta = r.source === 'host' && !r.available
        ? 'Ожидает hostAdapters.' + id
        : `${r.instrument} · ${st.hasSave ? `запуск #${st.runNumber}` : 'не запускалось'}`;
      const disabledReset = r.source === 'host' && !r.available && typeof hostAdapters?.[id]?.reset !== 'function';
      return `<div class="gdp-item ${id === activeId ? 'active' : ''} ${r.source === 'host' && !r.available ? 'host-empty' : ''}">
        <button class="gdp-item-main" type="button" data-dev-select="${id}">
          <span class="gdp-item-top">
            <span>№${r.number} · ${id}</span>
            <span class="gdp-pill ${pillCls}">${esc(pillText)}</span>
          </span>
          <span class="gdp-item-sub">${esc(r.shortTitle)}</span>
          <span class="gdp-item-meta">${esc(meta)}</span>
        </button>
        <button class="gdp-item-reset" type="button" data-dev-reset="${id}" title="Сбросить тестовое сохранение ${id}" aria-label="Сбросить ${id}"${disabledReset ? ' disabled' : ''}>↺</button>
      </div>`;
    }).join('');

    for (const btn of listEl.querySelectorAll('[data-dev-select]')) {
      btn.onclick = () => {
        selectMission(btn.dataset.devSelect);
        bodyEl.classList.remove('drawer-open');
      };
    }
    for (const btn of listEl.querySelectorAll('[data-dev-reset]')) {
      btn.onclick = (e) => {
        e.stopPropagation();
        resetMission(btn.dataset.devReset);
      };
    }
  };

  const buildMissionUrl = (r, { fresh = false } = {}) => {
    const base = fresh ? r.freshRoute : r.embedRoute;
    if (!base) return null;
    const u = new URL(base);
    u.searchParams.set('dev', '1');
    u.searchParams.set('embed', '1');
    u.searchParams.set('mode', activeMode);
    if (fresh) u.searchParams.set('reset', '1');
    return u.href;
  };

  const renderActiveHeader = () => {
    const r = routes[activeId];
    titleEl.textContent = `№${r.number} · ${r.missionId} — ${r.shortTitle}`;
    if (r.devRoute) {
      openTabEl.href = r.devRoute;
      openTabEl.hidden = false;
    } else {
      openTabEl.hidden = true;
    }
    host.querySelector('#devModeTraining').classList.toggle('active', activeMode === 'training');
    host.querySelector('#devModeControl').classList.toggle('active', activeMode === 'control');
  };

  const selectMission = (missionId, { fresh = false } = {}) => {
    if (!routes[missionId]) return false;
    activeId = missionId;
    const r = routes[missionId];
    renderActiveHeader();
    renderSidebar();

    if (r.source === 'host' && !r.available) {
      frame.hidden = true;
      frame.removeAttribute('src');
      hostCard.hidden = false;
      hostCard.innerHTML = `<div class="gdp-host-card-inner">
        <h3>№${r.number} · ${r.missionId} — ${esc(r.shortTitle)} (${esc(r.instrument)})</h3>
        <p>Эта миссия подключается через адаптер хост-приложения (<code>career-locations</code> / <code>career-shell</code>) — готовая сборка №1–2 заморожена и не дублируется в пакете №6–10.</p>
        <p>Чтобы включить запуск и перезапуск <b>${r.missionId}</b> прямо в этой панели, передайте URL и обработчик сброса в <code>hostAdapters</code>:</p>
        <pre>mountCareerDevEntry({
  baseUrl: '...',
  hostAdapters: {
    ${r.missionId}: {
      url: '/path/to/${r.missionId.toLowerCase()}-dev.html',
      reset: () =&gt; resetHostDev('${r.missionId}'),
      getStatus: () =&gt; getHostDevStatus('${r.missionId}'),
    }
  }
});</pre>
      </div>`;
      return true;
    }

    hostCard.hidden = true;
    frame.hidden = false;
    const url = buildMissionUrl(r, { fresh });
    if (url) frame.src = url;
    return true;
  };

  const resetMission = (missionId = activeId) => {
    const r = routes[missionId];
    if (!r) return null;
    let res;
    if (r.source === 'host' && typeof hostAdapters?.[missionId]?.reset === 'function') {
      res = hostAdapters[missionId].reset();
    } else {
      res = resetDevMission(missionId, { storage: localStorage });
    }
    if (missionId === activeId && r.available) {
      if (r.source === 'playable' && frame.contentWindow) {
        // Reload with reset=1? No, we already cleared keys and want clean reboot with new runNumber!
        selectMission(missionId, { fresh: false });
      } else {
        selectMission(missionId, { fresh: true });
      }
    }
    renderSidebar();
    return res;
  };

  const restartCurrent = () => resetMission(activeId);

  const resetAll = () => {
    const res = resetAllDevMissions({ storage: localStorage });
    for (const id of ['F01', 'F02']) {
      if (typeof hostAdapters?.[id]?.reset === 'function') {
        try { hostAdapters[id].reset(); } catch {}
      }
    }
    if (routes[activeId]?.available) selectMission(activeId, { fresh: false });
    renderSidebar();
    return res;
  };

  const openJournal = () => {
    const r = routes[activeId];
    const journal = readDevJournal(activeId, localStorage);
    const devKeys = listDevStorageKeys(activeId, localStorage);
    const allKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k !== null) allKeys.push(k);
    }
    const nonDevKeys = allKeys.filter((k) => !k.startsWith(DEV_NAMESPACE)).sort();
    jTitle.textContent = `Журнал DEV · №${r.number} ${activeId}`;
    jMeta.innerHTML = `Ключи <code>${activeId}</code>: <b>${devKeys.length}</b> · Сторонних (карьерных) ключей не тронуто: <b>${nonDevKeys.length}</b> · <code>affectsCareer: false</code>`;
    jJson.textContent = JSON.stringify({
      activeMission: activeId,
      storageKeys: r.storageKeys,
      missionDevKeys: devKeys,
      journal: journal || null,
      nonDevKeysPresentReadOnly: nonDevKeys,
    }, null, 2);
    jDlg.showModal();
  };

  const onMessage = (e) => {
    if (e.origin !== location.origin) return;
    const t = e.data?.type;
    if (t && t.startsWith('geolab:dev:')) {
      renderSidebar();
    }
  };
  window.addEventListener('message', onMessage);

  host.querySelector('#devDrawerBtn').onclick = () => bodyEl.classList.toggle('drawer-open');
  host.querySelector('#devModeTraining').onclick = () => { activeMode = 'training'; selectMission(activeId); };
  host.querySelector('#devModeControl').onclick = () => { activeMode = 'control'; selectMission(activeId); };
  host.querySelector('#devBtnRestart').onclick = () => restartCurrent();
  host.querySelector('#devBtnJournal').onclick = () => openJournal();
  host.querySelector('#devJournalClose').onclick = () => jDlg.close();
  host.querySelector('#devBtnResetAll').onclick = () => resetAll();
  const closeBtn = host.querySelector('#devBtnClose');
  if (closeBtn) closeBtn.onclick = () => onClose?.();

  const destroy = () => {
    destroyed = true;
    window.removeEventListener('message', onMessage);
    frame.removeAttribute('src');
    host.innerHTML = '';
  };

  const api = {
    apiVersion: DEV_API_VERSION,
    selectMission,
    restartCurrent,
    resetMission,
    resetAll,
    getActiveMission: () => activeId,
    getRoutes: () => getAllDevMissionRoutes(baseUrl, hostAdapters),
    refreshStatuses: renderSidebar,
    close: () => onClose?.(),
    destroy,
  };
  window.GeoLabDevPanel = api;

  selectMission(activeId);
  return api;
}
