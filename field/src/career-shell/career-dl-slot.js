/* GeoLab · Карьера геодезиста — persistent right-hand SOUTH DL-202 slot & postMessage bridge.
   Strictly implements Astra's career-core F02 protocol (src/career/f02-ui.js & src/dl/firmware/career-f02.js).
   Contains NO leveling calculations and does NOT modify SOUTH DL-202. */
(function () {
  'use strict';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function makeToken() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'f02-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function create(container, opts = {}) {
    const origin = location.protocol === 'file:' ? 'null' : location.origin;
    const dlSrc = typeof opts.dlSrc === 'string' && opts.dlSrc ? opts.dlSrc : 'south-dl-202.html?career=F02';
    const previewOnly = Boolean(opts.previewOnly);

    const wrap = el('div', 'cs-m3-slot cs-dl-slot');
    const head = el('div', 'cs-m3-head');
    const title = el('strong', 'cs-m3-title', 'SOUTH DL-202 · нивелир (F02)');
    const status = el('span', 'cs-m3-status', 'Ожидание запуска F02');
    status.id = 'f02Status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    head.append(title, status);

    const iframe = document.createElement('iframe');
    iframe.id = 'f02Field';
    iframe.className = 'cs-m3-frame cs-dl-frame';
    iframe.title = 'Панель и окуляр SOUTH DL-202';
    iframe.hidden = true;

    const placeholder = el('div', 'cs-m3-placeholder');
    const phTitle = el('strong', 'cs-m3-ph-title', 'Слот SOUTH DL-202 ожидает подключения');
    const phBody = el('p', 'cs-m3-ph-body', 'После приёмки F01 здесь открывается настоящий цифровой нивелир SOUTH DL-202 с баркодовой рейкой, двумя установками и выгрузкой TSV.');
    placeholder.append(phTitle, phBody);

    wrap.append(head, iframe, placeholder);
    container.append(wrap);

    let activeKey = '';
    let token = '';
    let disposed = false;
    let lastPreviewSetup = '';

    function onMessage(event) {
      if (disposed || !activeKey || !token) return;
      if (event.source !== iframe.contentWindow || event.origin !== origin || event.data?.token !== token) return;
      const { type, row, rows, job } = event.data;
      if (type === 'career:f02-ready') {
        status.textContent = 'SOUTH DL-202 готов.';
        status.classList.remove('is-err');
      } else if (type === 'career:f02-row') {
        if (row && typeof row === 'object' && !Array.isArray(row) && typeof opts.onRow === 'function') {
          const err = opts.onRow(row);
          if (err) {
            status.textContent = err;
            status.classList.add('is-err');
          } else {
            status.classList.remove('is-err');
          }
        }
      } else if (type === 'career:f02-station') {
        const { stationId, requestId } = event.data;
        if (typeof requestId === 'string' && requestId.length <= 100 && typeof stationId === 'string') {
          let accepted = false;
          if (typeof opts.onStation === 'function') {
            const err = opts.onStation(stationId);
            if (!err) {
              accepted = true;
              status.textContent = 'Установка сохранена.';
              status.classList.remove('is-err');
            } else {
              status.textContent = err;
              status.classList.add('is-err');
            }
          }
          if (iframe.contentWindow) {
            iframe.contentWindow.postMessage(
              { type: 'career:f02-station-result', token, stationId, requestId, accepted },
              origin === 'null' ? '*' : origin
            );
          }
        }
      } else if (type === 'career:f02-export') {
        const hasValidRowsArray = Array.isArray(rows) && rows.every(r => r && typeof r === 'object' && !Array.isArray(r));
        const hasValidRowCount = Number.isInteger(rows) && rows >= 0 && typeof job === 'string' && job.length > 0;
        if ((hasValidRowsArray || hasValidRowCount) && typeof opts.onExport === 'function') {
          const err = opts.onExport({ rows, job });
          if (err) {
            status.textContent = err;
            status.classList.add('is-err');
          } else {
            status.textContent = 'Файл выгружен. Выберите его для сверки.';
            status.classList.remove('is-err');
          }
        }
      }
    }

    window.addEventListener('message', onMessage);

    function sync(project, syncOpts = {}) {
      const projectId = project?.projectId ?? project?.id ?? '';
      const f01Accepted = Boolean(project?.attempt?.fieldVersion === 1 && project.attempt.accepted);
      const state = project?.f02 || null;
      const nextKey = projectId && (f01Accepted || window.__tenVisit==="F02") && state ? projectId : '';
      const setupId = typeof syncOpts.setupId === 'string' ? syncOpts.setupId : '';

      if (nextKey === activeKey && (!nextKey || (previewOnly ? setupId === lastPreviewSetup : Boolean(token)))) return;
      activeKey = nextKey;

      if (!nextKey) {
        iframe.onload = null;
        iframe.hidden = true;
        iframe.removeAttribute('src');
        token = '';
        lastPreviewSetup = '';
        placeholder.hidden = false;
        status.classList.remove('is-err');
        if (!f01Accepted) {
          phTitle.textContent = 'Сначала завершите F01';
          phBody.textContent = 'По контракту ядра нивелирование F02 открывается только после приёмки контроля K3 в F01.';
          status.textContent = 'F02 заблокирован до приёмки F01';
        } else {
          phTitle.textContent = 'Слот SOUTH DL-202 готов';
          phBody.textContent = 'Нажмите «Открыть нивелир F02», чтобы подключить цифровой нивелир SOUTH DL-202.';
          status.textContent = 'Ожидание запуска F02';
        }
        return;
      }

      if (previewOnly || !window.CareerF02) {
        // Invalidate the previous project and retry when the module arrives.
        iframe.onload = null;
        if (iframe.hasAttribute('src')) iframe.removeAttribute('src');
        token = '';
        iframe.hidden = true;
        placeholder.hidden = false;
        status.classList.remove('is-err');
        const count = Array.isArray(state.rows) ? state.rows.length : 0;
        const isS2 = setupId ? setupId === 'S2' : (count >= 2);
        lastPreviewSetup = setupId;
        const setupLabel = isS2 ? 'Установка 2 (T → Rp-Б)' : 'Установка 1 (Rp-А → T)';
        status.textContent = previewOnly
          ? `Режим предпросмотра: SOUTH DL-202 (${setupLabel})`
          : 'Ожидание модуля ядра CareerF02';
        phTitle.textContent = `Слот SOUTH DL-202 · ${setupLabel}`;
        phBody.textContent = previewOnly
          ? 'В интегрированной сборке здесь монтируется реальный iframe south-dl-202.html?career=F02 с баркодовой рейкой, меню Data Manage и выгрузкой TSV. Уравнивание выполняет только ядро Astra.'
          : 'Не найден модуль window.CareerF02 для запуска F02.';
        return;
      }

      // Live real SOUTH DL-202 iframe (exact Astra career-core protocol)
      placeholder.hidden = true;
      iframe.hidden = false;
      status.classList.remove('is-err');
      status.textContent = 'Подготовка нивелира…';
      token = makeToken();
      const mode = ['training', 'practice', 'pro'].includes(project?.mode) ? project.mode : 'pro';
      const stationId = state?.stationId ?? ((state?.rows?.length || 0) < 2 ? 'S1' : 'S2');
      iframe.onload = () => {
        if (!iframe.contentWindow) return;
        iframe.contentWindow.postMessage(
          {
            type: 'career:f02-init',
            token,
            mode,
            stationId,
            rows: Array.isArray(state.rows) ? state.rows : []
          },
          origin === 'null' ? '*' : origin
        );
      };
      iframe.src = dlSrc;
    }

    function dispose() {
      disposed = true;
      window.removeEventListener('message', onMessage);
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

  window.GeoCareerDlSlot = { create };
})();

