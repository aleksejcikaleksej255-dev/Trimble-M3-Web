/* Drop-in in-game entry point for GeoLab Developer Mode.
 *
 * Mounts a compact «Режим разработчика» trigger button (in a chosen slot or floating),
 * supports Ctrl+Shift+D toggle, Escape close, and ?devPanel=1 / ?devMission=<ID> auto-open.
 * Opens the unified mission switcher/reset panel in an overlay and cleanly destroys the iframe
 * on close so normal gameplay has zero WebGL overhead and zero career progress mutation.
 */
import {
  DEV_API_VERSION,
  getAllDevMissionRoutes,
  resetDevMission,
  resetAllDevMissions,
} from './dev-mode-06-10.mjs';
import { mountDevPanel } from './dev-panel.mjs';

function ensureStylesheet(baseUrl) {
  const id = 'geolab-dev-panel-css';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = new URL('ec/modules/dev-panel.css', baseUrl).href;
  document.head.append(link);
}

export function mountCareerDevEntry({
  baseUrl = new URL('../', import.meta.url).href,
  container = document.body,
  triggerSlot = null,
  hotkey = 'KeyD',
  hostAdapters = {},
  autoOpenOnQuery = true,
  onOpen = null,
  onClose = null,
} = {}) {
  const resolvedBase = new URL('./', baseUrl).href;
  ensureStylesheet(resolvedBase);

  const btn = document.createElement('button');
  btn.id = 'geolabDevEntryBtn';
  btn.type = 'button';
  btn.className = 'geolab-dev-trigger';
  btn.title = 'Открыть режим разработчика (Ctrl+Shift+D). Карьерный прогресс не изменяется.';
  btn.innerHTML = '🛠 <span>Режим разработчика</span>';

  const slotEl = typeof triggerSlot === 'string' ? document.querySelector(triggerSlot) : triggerSlot;
  if (slotEl) {
    slotEl.append(btn);
  } else {
    btn.classList.add('floating');
    container.append(btn);
  }

  let overlay = null;
  let panelApi = null;

  const isOpen = () => Boolean(overlay);

  const close = () => {
    if (!overlay) return;
    try { panelApi?.destroy?.(); } catch {}
    panelApi = null;
    overlay.remove();
    overlay = null;
    if (typeof onClose === 'function') onClose();
  };

  const open = (missionId = 'F03') => {
    if (overlay) {
      if (missionId) panelApi?.selectMission?.(missionId);
      return panelApi;
    }
    overlay = document.createElement('div');
    overlay.id = 'geolabDevOverlay';
    overlay.className = 'geolab-dev-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Режим разработчика GeoLab');
    document.body.append(overlay);
    panelApi = mountDevPanel(overlay, {
      baseUrl: resolvedBase,
      initialMission: missionId || 'F03',
      hostAdapters,
      onClose: close,
      standalone: false,
    });
    if (typeof onOpen === 'function') onOpen(missionId);
    return panelApi;
  };

  const toggle = () => (isOpen() ? close() : open());

  btn.onclick = () => open();

  const onKeyDown = (e) => {
    if (e.ctrlKey && e.shiftKey && e.code === hotkey) {
      e.preventDefault();
      toggle();
    } else if (e.key === 'Escape' && isOpen()) {
      e.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const destroy = () => {
    close();
    window.removeEventListener('keydown', onKeyDown);
    btn.remove();
  };

  const api = {
    apiVersion: DEV_API_VERSION,
    open,
    close,
    toggle,
    isOpen,
    resetMission: (id) => (panelApi ? panelApi.resetMission(id) : resetDevMission(id, { storage: localStorage })),
    resetAll: () => (panelApi ? panelApi.resetAll() : resetAllDevMissions({ storage: localStorage })),
    getRoutes: () => getAllDevMissionRoutes(resolvedBase, hostAdapters),
    destroy,
  };
  window.GeoLabDevEntry = api;

  if (autoOpenOnQuery) {
    const params = new URLSearchParams(location.search);
    const dm = params.get('devMission');
    if (params.get('devPanel') === '1' || dm) {
      open(dm || 'F03');
    }
  }

  return api;
}
