/* GeoLab · Карьера геодезиста — persistent right-hand Trimble M3 slot & postMessage bridge.
   Strictly implements Astra's career-core protocol (src/career/prototype.js & src/m3/tasks/career-f01.js).
   Contains NO geodesic calculations and does NOT modify Trimble M3. */
(function () {
  'use strict';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function makeSession() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'sess-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function create(container, opts = {}) {
    const origin = location.protocol === 'file:' ? 'null' : location.origin;
    const m3Src = typeof opts.m3Src === 'string' && opts.m3Src ? opts.m3Src : 'trimble-m3.html?career=F01';
    const previewOnly = Boolean(opts.previewOnly);
    const sharedOptics=!previewOnly;let lastOpticEpoch=null;

    const wrap = el('div', 'cs-m3-slot');
    const head = el('div', 'cs-m3-head');
    const title = el('strong', 'cs-m3-title', 'Trimble M3 DR 3″ · правый слот');
    const status = el('span', 'cs-m3-status', 'Выберите открытую станцию K1 или K4');
    status.id = 'fieldStatus';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    head.append(title, status);

    const iframe = document.createElement('iframe');
    iframe.id = 'm3Field';
    iframe.className = 'cs-m3-frame';
    iframe.title = 'Окуляр и управление Trimble M3';
    iframe.hidden = true;

    const placeholder = el('div', 'cs-m3-placeholder');
    const phTitle = el('strong', 'cs-m3-ph-title', 'Ожидание выхода на станцию');
    const phBody = el('p', 'cs-m3-ph-body', 'Нажмите «Начать контроль» и выберите станцию K1 (затем независимую K4), чтобы подключить реальный окуляр и панель Trimble M3.');
    placeholder.append(phTitle, phBody);

    wrap.append(head, iframe, placeholder);
    container.append(wrap);

    let loadedStation = '';
    let lastIdleState = '';
    let lastObsCount = -1;
    let lastReflector = '';
    let session = '';
    let iframeLoaded = false;
    let disposed = false;

    function getScenePayload(projectId, stationId) {
      const core = window.GeoCareer;
      if (core && typeof core.stationScene === 'function') {
        try {
          const data = core.stationScene(projectId, stationId);
          if (data && data.station && Array.isArray(data.targets)) return data;
        } catch {
          // Fall through to CareerF01 if core helper is unavailable or rejects.
        }
      }
      const f01 = window.CareerF01;
      if (f01 && f01.catalog && f01.catalog[stationId] && typeof f01.scene === 'function') {
        return { station: f01.catalog[stationId], targets: f01.scene(stationId) };
      }
      return null;
    }

    function postSharedUpdate(force=false){
      if(!sharedOptics||!session||!iframeLoaded||!iframe.contentWindow)return;
      const snapshot=window.GeoCareerSite3D?.getFrozenF01Optics?.()||null;
      if(!force&&(!snapshot||snapshot.epoch===lastOpticEpoch))return;
      lastOpticEpoch=snapshot?.epoch??null;
      iframe.contentWindow.postMessage({type:'career:shared-optics-update',session,snapshot},origin==='null'?'*':origin);
    }
    const unfreeze=()=>postSharedUpdate(true);
    window.addEventListener('career:optical-unfreeze',unfreeze);
    function onMessage(event) {
      if (disposed || !session || !loadedStation) return;
      if (event.source !== iframe.contentWindow || event.origin !== origin || event.data?.session !== session) return;
      const { type, row, message } = event.data;
      if (type === 'career:range-ready') {
        status.textContent = '';
        status.classList.remove('is-err');
      } else if (type === 'career:range-error') {
        status.textContent = message || 'Ошибка запуска полигона Trimble.';
        status.classList.add('is-err');
      } else if (type === 'career:observation') {
        if (row && typeof row === 'object' && !Array.isArray(row) && typeof opts.onObservation === 'function') {
          const err = opts.onObservation(row);
          if (err) {
            status.textContent = err;
            status.classList.add('is-err');
          } else {
            if (session === event.data.session) {
              const nextRef = opts.nextReflector?.() || '';
              lastReflector = nextRef;
              iframe.contentWindow.postMessage({type:'career:reflector',session,reflector:nextRef||null},origin==='null'?'*':origin);
            }
            status.textContent = 'Записано: ' + row.stationId + ' → ' + row.pt;
            status.classList.remove('is-err');
          }
        }
      }
    }

    window.addEventListener('message', onMessage);

    function sync(project) {
      const attempt = project?.attempt;
      const projectId = project?.projectId ?? project?.id ?? '';
      const stationId = attempt?.stationId || '';
      const currentAttempt = attempt?.fieldVersion === 1 && !attempt.accepted;
      const mode = ['training', 'practice', 'pro'].includes(project?.mode) ? project.mode : 'pro';
      const key = currentAttempt && stationId ? `${projectId}/${attempt.attemptId}/${stationId}/${mode}` : '';
      const idleState = !key ? (attempt?.accepted ? 'accepted' : 'waiting') : '';
      const obsCount = Array.isArray(attempt?.observations) ? attempt.observations.length : 0;
      const nextRef = key ? (opts.nextReflector?.() || '') : '';

      if (key === loadedStation && (!key ? idleState === lastIdleState : (previewOnly || session))) {
        postSharedUpdate();
        if (key && session && iframeLoaded && iframe.contentWindow && nextRef && (obsCount !== lastObsCount || nextRef !== lastReflector)) {
          lastObsCount = obsCount;
          lastReflector = nextRef;
          iframe.contentWindow.postMessage({type:'career:reflector',session,reflector:nextRef},origin==='null'?'*':origin);
          status.textContent = 'Повторите замер: точно в центр призмы ' + nextRef;
          status.classList.remove('is-err');
        } else {
          lastObsCount = obsCount;
        }
        return;
      }
      lastOpticEpoch=null;
      loadedStation = key;
      lastIdleState = idleState;
      lastObsCount = obsCount;
      lastReflector = nextRef;

      if (!key) {
        iframe.onload = null;
        iframe.hidden = true;
        iframeLoaded = false;
        iframe.removeAttribute('src');
        session = '';
        placeholder.hidden = false;
        status.classList.remove('is-err');
        if (attempt?.accepted) {
          phTitle.textContent = 'Серия завершена и принята';
          phBody.textContent = 'Окно прибора закрыто. Результаты и решение сохранены в проекте кампании.';
          status.textContent = 'Контроль K3 завершён';
        } else {
          phTitle.textContent = 'Ожидание выхода на станцию';
          phBody.textContent = 'Нажмите «Начать контроль» и выберите станцию K1 (затем независимую K4), чтобы подключить реальный окуляр и панель Trimble M3.';
          status.textContent = 'Выберите открытую станцию K1 или K4';
        }
        return;
      }

      const scene = !previewOnly ? getScenePayload(projectId, stationId) : null;
      if (!scene) {
        // Invalidate any previous session and allow retry once core data arrive.
        iframe.onload = null;
        if (iframe.hasAttribute('src')) iframe.removeAttribute('src');
        iframeLoaded = false;
        session = '';
        // Honest preview placeholder when running standalone without the 9 MB built trimble-m3.html
        iframe.hidden = true;
        placeholder.hidden = false;
        status.classList.remove('is-err');
        status.textContent = previewOnly
          ? `Режим предпросмотра: слот готов для Trimble M3 (${stationId})`
          : 'Слот ожидает данные сцены от ядра GeoCareer (CareerF01)';
        phTitle.textContent = `Слот Trimble M3 DR 3″ · Станция ${stationId}`;
        phBody.textContent = previewOnly
          ? 'В интегрированной сборке здесь монтируется реальный iframe trimble-m3.html?career=F01 с окуляром и винтами наведения. Геодезические расчёты выполняются только ядром Astra.'
          : 'Не найдены данные stationScene / CareerF01 для передачи в trimble-m3.html?career=F01.';
        return;
      }

      // Live real Trimble M3 iframe mode (exact Astra career-core protocol)
      placeholder.hidden = true;
      iframe.hidden = false;
      status.classList.remove('is-err');
      status.textContent = 'Подготовка Trimble M3…';
      session = makeSession();
      const postStation = () => {
        if (!iframe.contentWindow) return;
        const sharedSnapshot=sharedOptics?(window.GeoCareerSite3D?.getFrozenF01Optics?.()||null):null;
        lastOpticEpoch=sharedSnapshot?.epoch??null;
        iframe.contentWindow.postMessage(
          {
            type: 'career:station',
            session,
            stationId,
            mode,
            station: scene.station,
            targets: scene.targets,
            reflector: opts.nextReflector?.(),
            ...(sharedOptics?{sharedSnapshot}:{} )
          },
          origin === 'null' ? '*' : origin
        );
      };
      if (iframeLoaded) {
        postStation();
      } else {
        iframe.onload = () => {
          iframeLoaded = true;
          postStation();
        };
        iframe.src = m3Src;
      }
    }

    function dispose() {
      disposed = true;
      window.removeEventListener('message', onMessage);
      window.removeEventListener('career:optical-unfreeze',unfreeze);
      iframe.onload = null;
    }

    return {
      element: wrap,
      sync,
      dispose,
      setStatus(msg, isErr = false) {
        status.textContent = msg || '';
        status.classList.toggle('is-err', Boolean(isErr));
      }
    };
  }

  window.GeoCareerM3Slot = { create };
})();

