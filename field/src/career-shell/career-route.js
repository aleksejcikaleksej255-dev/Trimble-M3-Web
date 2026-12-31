/* GeoLab · Карьера геодезиста — visual shell orchestrator for F01 (Trimble M3) & F02 (SOUTH DL-202).
   Strictly consumes window.GeoCareer + optional CareerF01/CareerF02 helpers from Astra.
   Preserves persistent iframes, station map and radio queue across career:change events.
   Contains ZERO geodesic calculations and ZERO hints/answers in "pro" mode. */
(function () {
  'use strict';

  const SHELL_BASE = document.currentScript && document.currentScript.src
    ? new URL('./', document.currentScript.src).href
    : new URL('./', location.href).href;

  const MODE_LABELS = {
    training: 'Обучение',
    practice: 'Практика',
    pro: 'Профи'
  };

  const SHIFT_LABELS = {
    day: 'День',
    evening: 'Вечер',
    night: 'Ночь'
  };

  // Presentation-only F01 map stations (no secret coordinates or mission answers).
  const F01_STATIONS = [
    { id: 'K1', label: 'K1', name: 'Базовая станция K1', kind: 'ground', x: 196, y: 268, open: true, selectable: true, routeType: 'Земля → Земля', description: 'Основная точка установки на южном въезде.' },
    { id: 'K4', label: 'K4', name: 'Контрольная станция K4', kind: 'ground', x: 492, y: 120, open: true, selectable: true, routeType: 'Земля → Земля', description: 'Независимая станция у западного ограждения для повторного контроля K3.' },
    { id: 'K2', label: 'K2', name: 'Ориентир K2', kind: 'ground', x: 560, y: 266, open: true, selectable: false, description: 'Опорная марка на восточной стороне участка (точка ориентирования).' },
    { id: 'K3', label: 'K3', name: 'Спорный знак K3', kind: 'check', x: 248, y: 146, open: true, selectable: false, description: 'Два похожих болта у северного ограждения. У одного нет номера.' },
    { id: 'G1', label: 'G1', name: 'Ворота площадки', kind: 'free', x: 92, y: 256, open: true, selectable: false, description: 'Свободный осмотр въезда и ограждения вне зачёта.' },
    { id: 'H06', label: 'H06', name: 'Горизонт 6 этажа', kind: 'high', x: 320, y: 190, open: false, selectable: false, lockReason: 'В разработке: горизонт 6 этажа откроется после ввода следующих заданий Акта I.' },
    { id: 'H20', label: 'H20', name: 'Горизонт 20 этажа', kind: 'high', x: 422, y: 158, open: false, selectable: false, lockReason: 'Эта зона ещё не построена.' },
    { id: 'RF', label: 'RF', name: 'Кровля', kind: 'roof', x: 365, y: 112, open: false, selectable: false, lockReason: 'Кровля откроется после следующих этапов.' }
  ];

  // Presentation-only F02 leveling setup stations (no readings or computed answers).
  const F02_STATIONS = [
    { id: 'S1', label: 'S1', name: 'Установка 1 (Rp-А → T)', kind: 'ground', x: 224, y: 262, open: true, selectable: true, routeType: 'Земля → Земля', description: 'Первая установка SOUTH DL-202 между репером Rp-А и поворотным знаком T.' },
    { id: 'S2', label: 'S2', name: 'Установка 2 (T → Rp-Б)', kind: 'ground', x: 454, y: 162, open: true, selectable: true, routeType: 'Земля → Земля', description: 'Вторая установка SOUTH DL-202 между поворотным знаком T и контрольным репером Rp-Б.' },
    { id: 'RpA', label: 'Rp-А', name: 'Исходный репер Rp-А', kind: 'check', x: 112, y: 266, open: true, selectable: false, description: 'Подтверждённый исходный высотный репер (задний отсчёт BS на установке 1).' },
    { id: 'T', label: 'T', name: 'Поворотный знак T', kind: 'check', x: 334, y: 256, open: true, selectable: false, description: 'Устойчивый поворотный знак. Не сдвигать рейку между ролями FS и BS.' },
    { id: 'RpB', label: 'Rp-Б', name: 'Контрольный репер Rp-Б', kind: 'check', x: 562, y: 118, open: true, selectable: false, description: 'Конечный контрольный репер хода (передний отсчёт FS на установке 2).' },
    { id: 'H06', label: 'H06', name: 'Горизонт 6 этажа', kind: 'high', x: 320, y: 190, open: false, selectable: false, lockReason: 'В разработке: горизонт 6 этажа откроется после ввода следующих заданий Акта I.' },
    { id: 'H20', label: 'H20', name: 'Горизонт 20 этажа', kind: 'high', x: 422, y: 158, open: false, selectable: false, lockReason: 'Эта зона ещё не построена.' },
    { id: 'RF', label: 'RF', name: 'Кровля', kind: 'roof', x: 365, y: 112, open: false, selectable: false, lockReason: 'Кровля откроется после следующих этапов.' }
  ];

  const DISPATCHES = {
    F01: {
      id: 'msg-f01-1',
      callsign: 'ПРОРАБ-1',
      channel: '04',
      time: '08:15',
      shift: 'day',
      stationId: 'K1',
      shortText: 'На асфальте четыре метки от изыскателей. Прими исходные пункты. Только не ставь буровую по раскрашенному вчера болту.',
      briefTitle: 'Задание от прораба F01 · Четыре болта и один спорный знак',
      briefBody: 'Сопоставьте положение знаков с каталогом. Проверьте K3 относительно каталога и решите, можно ли использовать знак как опору.',
      trainingHint: 'Подсказка (Обучение): измерьте K3 и K4 со станции K1, затем перейдите на станцию K4 и повторите K3.'
    },
    F02: {
      id: 'msg-f02-1',
      callsign: 'ПРОРАБ-1',
      channel: '04',
      time: '09:40',
      shift: 'day',
      stationId: 'S1',
      shortText: 'Завтра привезут рейку и станут говорить «минус восемь». Покажи, от какой высоты это минус восемь.',
      briefTitle: 'Задание от прораба F02 · Откуда считать ноль?',
      briefBody: 'Геометрическое нивелирование двумя установками на SOUTH DL-202: Rp-А → T → Rp-Б. После 4 отсчётов выгрузите TSV через меню Data Manage и выполните сверку восстановленной копии.',
      trainingHint: 'Подсказка (Обучение): на установке 1 измерьте BS Rp-А и FS T, затем перейдите на установку 2 (BS T, FS Rp-Б). Не сдвигайте рейку T.'
    }
  };

  const PRO_BRIEF_BODIES = {
    F01: 'Сопоставьте положение знаков с каталогом. Проверьте K3 относительно каталога (допуск в плане — 15 мм) и определите пригодность пункта.',
    F02: 'Передайте высотную отметку с исходного репера Rp-А (101,250 м) через поворотный знак T на контрольный репер Rp-Б (100,526 м). Допуск замыкания хода — 4 мм. Выполните резервную выгрузку журнала и сверку копии.'
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
    } catch {
      return String(iso).slice(0, 10);
    }
  }

  function projectIdOf(p) {
    return p ? (p.projectId ?? p.id ?? null) : null;
  }

  function downloadJson(filename, payload) {
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function sanitizeRadioForMode(radio, mode) {
    if (!radio) return null;
    const copy = { ...radio };
    if (mode === 'pro') delete copy.trainingHint;
    return copy;
  }

  function mount(container, opts = {}) {
    const root = typeof container === 'string' ? document.querySelector(container) : container;
    if (!root) return null;
    root.classList.add('cs-root');

    const homeHref = opts.homeHref || 'index.html';
    const artSrc = opts.artSrc || 'career-illustration.svg';
    const m3Src = opts.m3Src || 'trimble-m3.html?career=F01';
    const dlSrc = opts.dlSrc || 'south-dl-202.html?career=F02';
    const previewOnly = Boolean(opts.previewOnly);
    const isolated = Boolean(opts.isolated);
    const guided = Boolean(opts.guided);
    let guidedAdvanceTimer = null;
    let complexIntroPresentation = null;

    function describeSavedStage(p) {
      if (!p) return 'Новый проект · старт с F01';
      if (p.f02?.result) return 'F01 и F02 приняты (доступные задания выполнены)';
      if (p.f02) {
        if (p.f02.restored) return 'F02: TSV сверен, ожидается сдача отметки';
        if (p.f02.exported) return 'F02: файл выгружен, ожидается сверка TSV';
        if (p.f02.rows?.length) return `F02: ${p.f02.rows.length}/4 отсчёта в журнале`;
        return 'F01 принят → открыто задание F02';
      }
      if (p.attempt?.accepted) return 'F01 принят → можно перейти к F02';
      if (p.attempt?.fieldVersion === 1) {
        const st = p.attempt.stationId || 'не выбрана';
        const cnt = p.attempt.observations?.length || 0;
        return `F01: станция ${st}, отсчётов: ${cnt}`;
      }
      return 'Новый проект · старт с F01';
    }

    const urlParams = new URLSearchParams(location.search);
    let currentView = 'loader';
    let activeProjectId = urlParams.get('project') || null;
    let activeMission = urlParams.get('mission') === 'F02' ? 'F02' : 'F01';
    let statusBanner = { text: '', err: false };
    let reducedMotion = Boolean(opts.reducedMotion);
    let shift = opts.shift || 'day';
    let measuringSim = false;
    let loader = null;
    let ws = null;
    let f02LocalSetup = 'S1';
    let f02SubmitError = '';

    // Optional production modules (career-radio-assets, career-flight-camera, career-mobile-budget)
    let modules = window.GeoCareerModules || null;
    let modulesReadyPromise = null;
    let assetQueue = null;
    let governor = null;
    let radioSfx = null;
    let radioCatalog = null;
    let radioCatalogPromise = null;
    let radioCatalogError = false;
    let lastCoreState = new Map();

    function syncBudgetContext() {
      if (!governor) return;
      const opticsActive = currentView === 'workspace' && Boolean(
        ws?.m3Dialog?.dialog.open || ws?.dlDialog?.dialog.open
      );
      const phase = document.hidden
        ? 'hidden'
        : currentView === 'loader'
          ? 'loading'
          : measuringSim
            ? 'measuring'
            : opticsActive
              ? 'optics'
              : 'scene';
      governor.setContext(phase);
      if (assetQueue) assetQueue.pausePrefetch(phase !== 'scene');
    }

    function initModules(mods) {
      if (!mods || assetQueue) return;
      modules = mods;
      if (typeof mods.createAssetQueue === 'function') {
        assetQueue = mods.createAssetQueue({ concurrency: 2, maxEntries: 32 });
      }
      if (typeof mods.createGovernor === 'function') {
        governor = mods.createGovernor({
          initial: 'balanced',
          cap: 'high',
          targetFps: 30,
          onChange({ tier }) {
            root.dataset.csQuality = tier;
            if (assetQueue) assetQueue.setConcurrency(tier === 'low' ? 1 : 2);
          }
        });
        root.dataset.csQuality = governor.tier;
      }
      if (typeof mods.createRadioSfx === 'function') {
        radioSfx = mods.createRadioSfx({ baseURL: mods.RADIO_SFX_BASE_URL });
        if (ws?.radioCtrl) {
          ws.radioCtrl.setState({ externalSfx: true });
          radioSfx.configure(ws.radioCtrl.getAudioState());
        }
      }
      syncBudgetContext();
      if (currentView === 'workspace') {
        ensureRadioCatalog();
      }
    }

    function ensureModules() {
      if (modules) {
        initModules(modules);
        return Promise.resolve(modules);
      }
      if (window.GeoCareerModules) {
        initModules(window.GeoCareerModules);
        return Promise.resolve(modules);
      }
      if (!modulesReadyPromise) {
        modulesReadyPromise = import(new URL('./career-modules.mjs', SHELL_BASE).href)
          .then(() => {
            if (window.GeoCareerModules) initModules(window.GeoCareerModules);
            return modules;
          })
          .catch(() => null);
      }
      return modulesReadyPromise;
    }

    function ensureRadioCatalog() {
      if (radioCatalog) return Promise.resolve(radioCatalog);
      if (radioCatalogPromise) return radioCatalogPromise;
      const run = () => {
        if (!modules || typeof modules.createRadioCatalog !== 'function' || !modules.RADIO_CONTENT_URL) return null;
        const doFetch = async ({ signal, report }) => {
          const resp = await fetch(modules.RADIO_CONTENT_URL, { cache: 'no-cache', signal });
          if (!resp.ok) throw new Error('Radio catalog HTTP ' + resp.status);
          const rawLen = resp.headers.get('Content-Length');
          const known = rawLen != null && /^\d+$/.test(rawLen) && Number(rawLen) > 0 ? Number(rawLen) : null;
          if (resp.body && typeof resp.body.getReader === 'function') {
            const reader = resp.body.getReader();
            const chunks = [];
            let loaded = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                loaded += value.byteLength;
                chunks.push(value);
                report(loaded, known && known >= loaded ? known : null);
              }
            }
            const merged = new Uint8Array(loaded);
            let offset = 0;
            for (const c of chunks) { merged.set(c, offset); offset += c.byteLength; }
            return JSON.parse(new TextDecoder('utf-8').decode(merged));
          }
          const text = await resp.text();
          report(text.length, known && known >= text.length ? known : null);
          return JSON.parse(text);
        };
        const req = assetQueue
          ? assetQueue.request({ key: 'career-radio:content@1.0', kind: 'visible', load: doFetch })
          : { promise: doFetch({ signal: undefined, report() {} }) };
        return req.promise.then(json => {
          radioCatalog = modules.createRadioCatalog(json);
          radioCatalogError = false;
          if (currentView === 'workspace' && ws) {
            ws.radioSeededKey = null;
            syncWorkspace();
          }
          return radioCatalog;
        }).catch(() => {
          radioCatalogError = true;
          return null;
        });
      };
      radioCatalogPromise = ensureModules().then(run).finally(() => {
        if (!radioCatalog) radioCatalogPromise = null;
      });
      return radioCatalogPromise;
    }

    function api() {
      return window.GeoCareer || null;
    }

    // Bootstrap module bridge immediately (code only, zero JSON/OGG fetch)
    if (modules) initModules(modules);
    else {
      window.addEventListener('career:modules-ready', () => {
        if (window.GeoCareerModules) initModules(window.GeoCareerModules);
      }, { once: true });
      ensureModules();
    }
    document.addEventListener('visibilitychange', syncBudgetContext);

    function syncUrl() {
      if (previewOnly) return;
      try {
        const url = new URL(location.href);
        if (activeProjectId) url.searchParams.set('project', activeProjectId);
        else url.searchParams.delete('project');
        if (activeProjectId) url.searchParams.set('mission', activeMission);
        else url.searchParams.delete('mission');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        // Ignore history restrictions on restricted origins
      }
    }

    function selectProject(id, missionOverride) {
      const changed = id !== activeProjectId;
      if (changed) {
        if (ws?.mapCtrl) ws.mapCtrl.cancelGlide();
        if (radioSfx) radioSfx.stop();
        if (ws?.radioCtrl && typeof ws.radioCtrl.resetQueue === 'function') ws.radioCtrl.resetQueue();
        f02SubmitError = '';
      }
      activeProjectId = id || null;
      const snap = safeSnapshot(activeProjectId);
      if (missionOverride) {
        activeMission = missionOverride;
      } else if (snap?.f02 && snap?.attempt?.accepted) {
        activeMission = 'F02';
      } else {
        activeMission = 'F01';
      }
      syncUrl();
      if (activeProjectId) {
        window.dispatchEvent(new CustomEvent('career:selected', { detail: { projectId: activeProjectId } }));
      }
    }

    function enterE01WhenReady(id) {
      if (!id || urlParams.get('f02preview') === '1' || !guided) return false;
      try { if (!api()?.canEnterE01?.(id)) return false; } catch { return false; }
      const p=safeSnapshot(id);
      const enter=code=>{
        const next=new URL((['f03','f04','f05','u01','u02','u03','u04','e04','e06','f06','f07','f08'].includes(code)?'later-career/production/':'early-career/preview/')+code+'.html',location.href);
        next.searchParams.set('careerProject',id);
        next.searchParams.set('mode',p?.mode||'training');
        location.replace(next.href);
      };
      if (p?.e01) Promise.resolve(api().canEnterE02(id)).then(async ok=>{
        if(!ok)return enter('e01');
        if(p?.e02){try{if(await api().canEnterE03(id)){
          if(p?.e03){const late=await api().lateEntry?.(id);if(late)return enter(late.toLowerCase())}
          return enter('e03');
        }}catch{}}
        return enter('e02');
      }).catch(()=>enter('e01'));
      else enter('e01');
      return true;
    }

    function safeSnapshot(id) {
      const a = api();
      if (!a || !id) return null;
      try {
        return a.snapshot(id);
      } catch {
        return null;
      }
    }

    function setStatus(text, err = false) {
      statusBanner = { text: text || '', err: Boolean(err) };
      if (ws?.msg) {
        ws.msg.textContent = statusBanner.text;
        ws.msg.classList.toggle('is-err', statusBanner.err);
        ws.msg.hidden = !statusBanner.text;
      } else {
        const bar = root.querySelector('.cs-status-bar');
        if (bar) {
          bar.textContent = statusBanner.text;
          bar.classList.toggle('is-err', statusBanner.err);
          bar.hidden = !statusBanner.text;
        }
      }
    }

    function runCore(action) {
      setStatus('', false);
      if (ws?.mapCtrl) ws.mapCtrl.setNotice('', false);
      try {
        action();
      } catch (err) {
        const msg = err && err.message ? err.message : 'Ошибка операции.';
        setStatus(msg, true);
        if (ws?.mapCtrl) ws.mapCtrl.setNotice(msg, true);
        worldUiChanged();
        return msg;
      }
      return '';
    }

    function makeTopbar(snap, topOpts = {}) {
      const bar = el('header', 'cs-topbar');
      const left = el('div', 'cs-topbar-left');

      if (isolated) {
        if (currentView !== 'intro') {
          const welcomeBtn = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', '← Приветствие');
          welcomeBtn.id = 'csNavWelcome';
          welcomeBtn.type = 'button';
          welcomeBtn.onclick = () => showView('intro');
          left.append(welcomeBtn);
        }
      } else {
        const back = el('a', 'cs-back-link', '← GeoLab');
        back.href = homeHref;
        left.append(back);
      }

      if (currentView !== 'projects') {
        const projBtn = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', 'Проекты');
        projBtn.type = 'button';
        projBtn.onclick = () => showView('projects');
        left.append(projBtn);
      }

      const brand = el('div', 'cs-brand-block');
      const nameEl = el('strong', null, snap ? snap.name : 'Карьера геодезиста');
      const subEl = el('small', null, snap ? `Акт I · ${activeMission}` : (isolated ? 'Закрытый режим · F01–F02' : 'Отдельный маршрут'));
      brand.append(nameEl, subEl);
      left.append(brand);

      const right = el('div', 'cs-topbar-right');
      let floorsB = null;
      let checkB = null;
      let shiftB = null;
      let modeB = null;
      if (snap || topOpts.showKpis) {
        const floors = el('span', 'cs-kpi');
        floorsB = el('b', null, `${snap?.floorsBuilt ?? 5}`);
        floors.append(el('span', null, 'Этажи'), floorsB);

        const missions = el('span', 'cs-kpi');
        const label = snap?.f02?.result
          ? '2/2 · F01+F02 приняты'
          : snap?.checkCompleted
            ? '1/2 · F01 принят'
            : '0/2 доступных';
        checkB = el('b', null, label);
        missions.append(el('span', null, 'Контроль'), checkB);

        const shiftKpi = el('span', 'cs-kpi cs-kpi-shift');
        shiftB = el('b', null, SHIFT_LABELS[snap?.shift || shift] || 'День');
        shiftKpi.append(el('span', null, 'Смена'), shiftB);

        const mode = el('span', 'cs-kpi cs-kpi-mode');
        modeB = el('b', null, snap ? (MODE_LABELS[snap.mode] || snap.mode) : '—');
        mode.append(el('span', null, 'Режим'), modeB);

        right.append(floors, missions, shiftKpi, mode);
      }
      bar.append(left, right);
      return { bar, nameEl, subEl, floorsB, checkB, shiftB, modeB };
    }

    function openRenameDialog(project) {
      document.querySelectorAll('dialog.cs-dialog[data-cs-transient]:not([open])').forEach(d => d.remove());
      const id = projectIdOf(project);
      const dlg = el('dialog', 'cs-dialog');
      dlg.dataset.csTransient = 'rename';
      dlg.setAttribute('aria-labelledby', 'csRenTitle');
      dlg.addEventListener('close', () => { dlg.remove(); }, { once: true });
      const head = el('div', 'cs-dialog-head');
      const title = el('h3', 'cs-dialog-title', 'Переименовать проект');
      title.id = 'csRenTitle';
      const closeBtn = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', 'Отмена');
      closeBtn.type = 'button';
      head.append(title, closeBtn);

      const field = el('div', 'cs-field');
      const lbl = el('label', null, 'Новое название (UUID сохранится)');
      lbl.htmlFor = 'csRenameInput';
      const input = document.createElement('input');
      input.id = 'csRenameInput';
      input.type = 'text';
      input.maxLength = 80;
      input.value = project.name;
      field.append(lbl, input);

      const actions = el('div', 'cs-row-actions');
      const saveBtn = el('button', 'cs-btn cs-btn-primary', 'Сохранить');
      saveBtn.type = 'button';
      const close = () => { if (dlg.open) dlg.close(); else dlg.remove(); };
      closeBtn.onclick = close;
      saveBtn.onclick = () => {
        const err = runCore(() => api().rename(id, input.value));
        if (!err) {
          close();
          setStatus('Название обновлено, UUID проекта сохранён.');
          renderProjects();
        }
      };
      actions.append(saveBtn);
      dlg.append(head, field, actions);
      document.body.append(dlg);
      dlg.showModal();
      input.select();
    }

    function openConfirmReset(project) {
      document.querySelectorAll('dialog.cs-dialog[data-cs-transient]:not([open])').forEach(d => d.remove());
      const id = projectIdOf(project);
      let expectedExport = null;
      try {
        if (typeof api()?.exportProject === 'function') expectedExport = api().exportProject(id);
      } catch {
        expectedExport = null;
      }
      const dlg = el('dialog', 'cs-dialog');
      dlg.dataset.csTransient = 'reset';
      dlg.setAttribute('aria-labelledby', 'csResetTitle');
      dlg.addEventListener('close', () => { dlg.remove(); }, { once: true });
      const head = el('div', 'cs-dialog-head');
      const title = el('h3', 'cs-dialog-title', 'Сбросить проект кампании?');
      title.id = 'csResetTitle';
      const closeBtn = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', 'Отмена');
      closeBtn.type = 'button';
      head.append(title, closeBtn);

      const body = el(
        'p',
        'cs-dialog-text',
        `Проект «${project.name}» будет сброшен к начальному состоянию (F01 и F02 этой кампании). Другие кампании и приборные проекты GeoLab вне этой карьеры не изменятся.`
      );
      const actions = el('div', 'cs-row-actions');
      const backupBtn = el('button', 'cs-btn cs-btn-secondary', 'Скачать резервную копию');
      backupBtn.type = 'button';
      backupBtn.onclick = () => runCore(() => downloadJson(`GeoLab-career-${id.slice(0, 8)}.json`, api().exportProject(id)));

      const cancelBtn = el('button', 'cs-btn cs-btn-ghost', 'Отмена');
      cancelBtn.type = 'button';
      const confirmBtn = el('button', 'cs-btn cs-btn-danger', 'Подтвердить сброс');
      confirmBtn.type = 'button';

      const close = () => { if (dlg.open) dlg.close(); else dlg.remove(); };
      closeBtn.onclick = close;
      cancelBtn.onclick = close;
      confirmBtn.onclick = () => {
        close();
        if (typeof api().resetProject === 'function') {
          const err = runCore(() => api().resetProject(id, expectedExport ? { expectedExport } : undefined));
          if (!err) {
            setStatus(`Проект «${project.name}» сброшен. Остальные проекты не затронуты.`);
            renderProjects();
          }
        } else {
          setStatus('Метод resetProject пока не добавлен в ядро Astra (см. INTEGRATION.md).', true);
        }
      };

      actions.append(backupBtn, cancelBtn, confirmBtn);
      dlg.append(head, body, actions);
      document.body.append(dlg);
      dlg.showModal();
    }

    let layoutObserver = null;
    let onFocusInBound = null;
    let onResizeBound = null;

    function updateChromeHeights() {
      const topEl = ws?.top?.bar;
      const radioEl = ws?.radioCtrl?.element;
      const topH = topEl ? Math.ceil(topEl.getBoundingClientRect().height) : 72;
      const radioH = radioEl ? Math.ceil(radioEl.getBoundingClientRect().height) : 150;
      document.documentElement.style.setProperty('--cs-topbar-h', topH + 'px');
      document.documentElement.style.setProperty('--cs-radio-h', radioH + 'px');
    }

    function ensureFocusNotOccluded(target) {
      if (!ws || !target || target === document.body || target === document.documentElement) return;
      if (target.closest?.('.cs-radio, dialog, .cs-site3d.is-world')) return;
      const rect = target.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const topEl = ws.top?.bar;
      const radioEl = ws.radioCtrl?.element;
      const topLimit = (topEl ? topEl.getBoundingClientRect().bottom : 0) + 10;
      const bottomLimit = (radioEl ? radioEl.getBoundingClientRect().top : window.innerHeight) - 14;
      if (rect.bottom > bottomLimit) {
        window.scrollBy({ top: Math.ceil(rect.bottom - bottomLimit + 18), behavior: 'instant' });
      } else if (rect.top < topLimit) {
        window.scrollBy({ top: Math.floor(rect.top - topLimit - 18), behavior: 'instant' });
      }
    }

    function disposeWorkspace() {
      if (guidedAdvanceTimer) { clearTimeout(guidedAdvanceTimer); guidedAdvanceTimer = null; }
      ws?.guidedTaskDialog?.close?.();
      window.GeoCareerSite3D?.cancelGuidedArrival?.();
      closeActualInstrument(false);
      window.GeoCareerSite3D?.closeWorld?.({ restoreFocus: false });
      if (layoutObserver) { layoutObserver.disconnect(); layoutObserver = null; }
      if (onFocusInBound) { root.removeEventListener('focusin', onFocusInBound); onFocusInBound = null; }
      if (onResizeBound) { window.removeEventListener('resize', onResizeBound); onResizeBound = null; }
      if (ws?.mapCtrl) ws.mapCtrl.cancelGlide();
      if (radioSfx) radioSfx.stop();
      if (ws?.m3Slot) ws.m3Slot.dispose();
      if (ws?.dlSlot) ws.dlSlot.dispose();
      ws = null;
    }

    function renderGuidedIntro() {
      disposeWorkspace();
      const main = el('main', 'cs-guided-start');
      const card = el('section', 'cs-guided-start-card');
      card.setAttribute('aria-labelledby','csIntroTitle');
      const brand = el('div','cs-guided-kicker','GEOLAB / КАРЬЕРА');
      const title = el('h1',null,'Твоя смена');
      title.id = 'csIntroTitle';
      card.append(brand,title,el('p','cs-guided-start-lead','Строим здание. Твои замеры помогают проверять работу.'));
      const existing = api()?.list?.() || [];
      if (existing.length) {
        const last=existing[0],resume=el('button','cs-guided-start-primary','Продолжить');
        resume.id='csResumeBtn';resume.type='button';
        resume.onclick=()=>{selectProject(projectIdOf(last));showView('workspace')};
        card.append(resume,el('p','cs-guided-saved',last.name+' · прогресс сохранён'));
      }
      const form=el('form','cs-guided-new');form.id='create';
      const params=el('details','cs-guided-parameters');
      params.append(el('summary',null,'Настроить новую игру'));
      const label=el('label',null,'Название объекта');label.htmlFor='csNewName';
      const name=document.createElement('input');name.id='csNewName';name.type='text';name.required=true;
      name.maxLength=80;name.value='Стройка '+(existing.length+1);
      const modeLabel=el('label',null,'Подсказки');
      const fs=el('fieldset','cs-guided-modes');
      for(const [val,text,i] of [['training','Подробно',0],['practice','По запросу',1],['pro','Без подсказок',2]]){
        const opt=el('label');const r=document.createElement('input');r.type='radio';r.name='csMode';r.value=val;r.checked=i===0;opt.append(r,document.createTextNode(text));fs.append(opt);
      }
      params.append(label,name,modeLabel,fs);
      if(existing.length){
        const projects=el('button','cs-guided-quiet','Управление сохранениями');projects.type='button';projects.onclick=()=>showView('projects');params.append(projects);
      }
      const start=el('button',existing.length?'cs-guided-start-secondary':'cs-guided-start-primary',existing.length?'Новая игра':'Начать игру');
      start.type='submit';const status=el('p','cs-guided-error','');status.id='message';status.setAttribute('role','status');
      form.onsubmit=e=>{e.preventDefault();const mode=form.querySelector('input[name="csMode"]:checked')?.value||'training';
        const err=runCore(()=>{const created=api().create({name:name.value,mode});selectProject(projectIdOf(created),'F01');showView('workspace')});
        if(err)status.textContent=err;
      };
      form.append(start,params,status);card.append(form);main.append(card);root.replaceChildren(main);
    }

    function renderIntro() {
      if (guided) return renderGuidedIntro();
      disposeWorkspace();
      const main = el('main', 'cs-main is-centered');
      const intro = el('section', 'cs-intro');
      intro.setAttribute('aria-labelledby', 'csIntroTitle');

      const fig = el('figure', 'cs-intro-art');
      const img = el('img');
      img.src = artSrc;
      img.alt = 'Архитектурный разрез строящегося здания';
      fig.append(img);

      const form = document.createElement('form');
      form.id = 'create';
      form.append(el('div', 'cs-eyebrow', isolated ? 'Закрытый режим карьеры · доступны F01 и F02' : 'Вступление · пропускаемое'));
      const title = el('h1', 'cs-intro-title', 'Башня у реки');
      title.id = 'csIntroTitle';
      form.append(
        title,
        el('p', 'cs-intro-lead', 'Сейчас доступны два реальных задания: F01 (Trimble M3, станции K1/K4) и F02 (SOUTH DL-202, Rp-А → T → Rp-Б с проверкой TSV). Остальные задания и будущие этажи ещё в разработке.')
      );

      const existing = api()?.list?.() || [];
      if (existing.length > 0) {
        const latest = existing[0];
        const latestId = projectIdOf(latest);
        const resumeCard = el('div', 'cs-resume-card');
        resumeCard.id = 'csResumeCard';
        const rHead = el('div', 'cs-resume-head');
        rHead.append(
          el('strong', null, latest.name),
          el('span', 'cs-resume-badge', MODE_LABELS[latest.mode] || latest.mode)
        );
        const rStage = el('p', 'cs-resume-stage', describeSavedStage(latest));
        const rMeta = el('p', 'cs-resume-meta', `Сохранено: ${fmtDate(latest.updatedAt)}`);
        const rActs = el('div', 'cs-row-actions');
        const resumeBtn = el('button', 'cs-btn cs-btn-primary', 'Продолжить с сохранённого этапа');
        resumeBtn.id = 'csResumeBtn';
        resumeBtn.type = 'button';
        resumeBtn.onclick = () => {
          selectProject(latestId);
          showView('workspace');
        };
        const allBtn = el('button', 'cs-btn cs-btn-secondary', `Все проекты (${existing.length})`);
        allBtn.id = 'csResumeAllBtn';
        allBtn.type = 'button';
        allBtn.onclick = () => showView('projects');
        rActs.append(resumeBtn, allBtn);
        resumeCard.append(rHead, rStage, rMeta, rActs);
        form.append(resumeCard);
      }

      const field = el('div', 'cs-field');
      const lbl = el('label', null, 'Название нового проекта карьеры');
      lbl.htmlFor = 'csNewName';
      const nameInput = document.createElement('input');
      nameInput.id = 'csNewName';
      nameInput.type = 'text';
      nameInput.required = true;
      nameInput.maxLength = 80;
      nameInput.value = 'Стройка F01–F02';
      field.append(lbl, nameInput);

      const fs = el('fieldset', 'cs-modes');
      fs.append(el('legend', null, 'Выберите режим'));
      [
        ['training', 'Обучение', 'Пошаговые ориентиры, объяснения приёмов и разбор ошибок.'],
        ['practice', 'Практика', 'Только задача и исходные данные; помощь по запросу.'],
        ['pro', 'Профи', 'Рабочее задание и чертёж без подсказок и метода до сдачи.']
      ].forEach(([val, label, hint], idx) => {
        const opt = el('label', 'cs-mode-option');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'csMode';
        radio.value = val;
        radio.checked = idx === 0;
        const copy = el('div');
        copy.append(el('strong', null, label), el('small', null, hint));
        opt.append(radio, copy);
        fs.append(opt);
      });

      const actions = el('div', 'cs-row-actions');
      const startBtn = el('button', 'cs-btn cs-btn-primary', 'Создать проект и начать');
      startBtn.type = 'submit';
      const skipBtn = el('button', 'cs-btn cs-btn-secondary', 'Пропустить → к проектам');
      skipBtn.type = 'button';
      skipBtn.onclick = () => showView('projects');

      const status = el('p', 'cs-status-bar is-err', statusBanner.text);
      status.setAttribute('role', 'status');
      status.hidden = !statusBanner.text;

      form.onsubmit = e => {
        e.preventDefault();
        const mode = form.querySelector('input[name="csMode"]:checked')?.value || 'training';
        runCore(() => {
          const created = api().create({ name: nameInput.value, mode });
          selectProject(projectIdOf(created), 'F01');
          showView('workspace');
        });
      };

      actions.append(startBtn, skipBtn);
      form.append(field, fs, actions, status);
      intro.append(fig, form);
      main.append(intro);
      root.replaceChildren(makeTopbar(null).bar, main);
    }

    function renderProjects() {
      disposeWorkspace();
      const a = api();
      const main = el('main', 'cs-main is-centered');
      const head = el('div', 'cs-projects-head');
      const hLeft = el('div');
      hLeft.append(
        el('h1', null, 'Проекты карьеры'),
        el('p', null, 'Сохранение изолировано от обычного журнала GeoLab. Переименование сохраняет UUID.')
      );
      const hRight = el('div', 'cs-row-actions');
      const newBtn = el('button', 'cs-btn cs-btn-primary', '+ Новый проект');
      newBtn.type = 'button';
      newBtn.onclick = () => showView('intro');
      hRight.append(newBtn);

      if (a && typeof a.importProject === 'function') {
        const importBtn = el('button', 'cs-btn cs-btn-secondary', 'Импорт JSON');
        importBtn.type = 'button';
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json,application/json';
        fileInput.hidden = true;
        importBtn.onclick = () => { fileInput.value = ''; fileInput.click(); };
        fileInput.onchange = async () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          const text = await file.text();
          runCore(() => {
            const imported = a.importProject(text);
            selectProject(projectIdOf(imported));
            setStatus(`Импортирован проект «${imported.name}».`);
            renderProjects();
          });
        };
        hRight.append(importBtn, fileInput);
      }

      head.append(hLeft, hRight);

      const status = el('p', 'cs-status-bar' + (statusBanner.err ? ' is-err' : ''), statusBanner.text);
      status.setAttribute('role', 'status');
      status.hidden = !statusBanner.text;

      const listEl = el('div', 'cs-project-list');
      const list = a ? a.list() : [];
      for (const p of list) {
        const id = projectIdOf(p);
        const card = el('article', 'cs-project-card');
        card.append(el('h2', null, p.name));
        const meta = el('div', 'cs-project-meta');
        meta.append(
          el('span', null, `Этажи: ${p.floorsBuilt ?? 5}`),
          el('span', null, p.checkCompleted ? 'F01: принят' : 'F01: в работе'),
          el('span', null, p.f02?.result ? 'F02: принят' : p.f02 ? `F02: ${p.f02.rows?.length || 0}/4` : 'F02: ожидает F01'),
          el('span', null, `Режим: ${MODE_LABELS[p.mode] || p.mode}`),
          el('span', null, fmtDate(p.updatedAt))
        );
        card.append(
          meta,
          el('p', 'cs-project-stage', `Сохранённый этап: ${describeSavedStage(p)}`),
          el('p', 'cs-project-uuid', `UUID: ${id}`)
        );

        const acts = el('div', 'cs-row-actions');
        const openBtn = el('button', 'cs-btn cs-btn-primary cs-btn-compact', 'Открыть');
        openBtn.type = 'button';
        openBtn.onclick = () => {
          selectProject(id);
          showView('workspace');
        };
        const renBtn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', 'Переименовать');
        renBtn.type = 'button';
        renBtn.onclick = () => openRenameDialog(p);
        const expBtn = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', 'Экспорт');
        expBtn.type = 'button';
        expBtn.onclick = () => runCore(() => {
          downloadJson('GeoLab-career-F01.json', a.exportProject(id));
          setStatus(`Экспортирован проект «${p.name}».`);
        });
        acts.append(openBtn, renBtn, expBtn);

        if (a && typeof a.resetProject === 'function') {
          const resetBtn = el('button', 'cs-btn cs-btn-danger cs-btn-compact', 'Сбросить');
          resetBtn.type = 'button';
          resetBtn.onclick = () => openConfirmReset(p);
          acts.append(resetBtn);
        }

        card.append(acts);
        listEl.append(card);
      }

      if (!list.length) {
        listEl.append(el('p', 'cs-muted', 'Сохранённых проектов карьеры пока нет. Нажмите «+ Новый проект».'));
      }

      main.append(head, listEl, status);
      root.replaceChildren(makeTopbar(null).bar, main);
    }

    function openF02Mission() {
      const a = api();
      const project = safeSnapshot(activeProjectId);
      if (!project) return;
      if (!project.attempt || project.attempt.fieldVersion !== 1 || !project.attempt.accepted) {
        setStatus('Сначала завершите F01.', true);
        if (ws?.mapCtrl) ws.mapCtrl.setNotice('Сначала завершите F01.', true);
        return;
      }
      if (!project.f02 && a && typeof a.editF02 === 'function') {
        const err = runCore(() => a.editF02(activeProjectId, () => {}));
        if (err) return;
      }
      if (ws?.mapCtrl) ws.mapCtrl.cancelGlide();
      if (radioSfx) radioSfx.stop();
      activeMission = 'F02';
      syncUrl();
      syncWorkspace();
      window.GeoCareerSite3D?.openWorld?.();
      if (guided && window.GeoCareerSite3D?.startF02Arrival) {
        const st = safeSnapshot(activeProjectId)?.f02?.stationId === 'S2' ? 'S2' : 'S1';
        window.GeoCareerSite3D.startF02Arrival(st);
      }
    }

    function worldUiChanged() {
      window.dispatchEvent(new Event('career:world-ui'));
    }

    function getWorldContext() {
      const snap = safeSnapshot(activeProjectId);
      const f01 = snap?.attempt?.fieldVersion === 1;
      const f02 = snap?.f02;
      const stationId = activeMission === 'F02'
        ? f02?.stationId || null
        : f01 ? snap.attempt.stationId || null : null;
      const accepted = activeMission === 'F02' ? Boolean(f02?.result) : Boolean(snap?.attempt?.accepted);
      const started = activeMission === 'F02' ? Boolean((window.__tenVisit==='F02'||snap?.attempt?.accepted) && f02) : Boolean(f01);
      const validStation = activeMission === 'F02' ? ['S1', 'S2'].includes(stationId) : ['K1', 'K4'].includes(stationId);
      return {
        projectId: activeProjectId, mission: activeMission, stationId, mode: snap?.mode || null,
        started, accepted, flying: Boolean(ws?.worldFlight),
        guided: guided ? guidedObjective(snap,stationId,started,accepted) : null,
        canInstrument: Boolean(!previewOnly && started && validStation && !accepted && !ws?.worldFlight),
        message: statusBanner.text || ws?.mapCtrl?.element?.querySelector('.cs-map-notice:not([hidden])')?.textContent ||
          ws?.radioCtrl?.element?.querySelector('.cs-radio-text')?.textContent || ''
      };
    }

    // F01 guided training: read-only projection of the native snapshot. No mutation, timers or answers.
    // Controls/grade remain owned by GeoCareer and the actual M3 bridge.
    function f01Guide(project, toleranceMm = globalThis.CareerF01?.toleranceMm) {
      const a = project?.attempt;
      const rows = Array.isArray(a?.observations) ? a.observations : [];
      const row = (station, point) => rows.find(r => r.stationId === station && r.pointId === point);
      const tol = Number.isFinite(toleranceMm) ? toleranceMm : a?.toleranceMm;
      const ok = r => !!r && Number.isFinite(r.deviationMm) && r.deviationMm <= tol;
      const k4Ready = ok(row('K1', 'K4'));
      const step = (kind, stationId, pointId, title, action) => ({kind, stationId, pointId, title, action, k4Ready});
      const retry = msg => step('retry', a.stationId, null, msg, 'Начать новую серию');
      if (a?.accepted) return step('done', a.stationId, null, 'Контроль опор принят.', 'Продолжить');
      if (!a || a.fieldVersion !== 1) return step('begin', null, null, 'Перед стройкой проверим, можно ли доверять опорным точкам.', 'Начать практику');
      const diag = globalThis.CareerF01?.diagnose?.(a);
      if (diag) {
        return {
          kind: 'reobserve',
          stationId: diag.stationId,
          pointId: diag.pointId,
          title: diag.reason,
          action: diag.actionLabel,
          k4Ready,
          diag,
        };
      }
      const bearings = [['K1', 'K2'], ['K1', 'K4'], ['K4', 'K2']];
      for (const [s,p] of bearings) {
        const r = row(s,p);
        if (r && !ok(r)) return retry('Контроль '+p+' со станции '+s+' вне допуска. Повтори серию с ориентирования.');
      }
      const route = [
        ['K1','K2','Наведи тахеометр на восточную марку K2. Сфокусируйся и нажми MEAS / ENT.'],
        ['K1','K3','Теперь измерь подписанную марку K3 у северного ограждения.'],
        ['K1','K4','Измерь болт K4 у западного ограждения, прежде чем переносить туда прибор.'],
        ['K4','K2','Прибор на другом месте. Заново сориентируй его на восточную марку K2.'],
        ['K4','K3','Повтори измерение марки K3 с этой стороны, чтобы независимо проверить первую съёмку.']
      ];
      for (const [s,p,title] of route) {
        if (row(s,p)) continue;
        if (a.stationId !== s) return step('station', s, null, s==='K1'?'Переносим прибор к южному въезду.':'Переходим к проверенному болту у западного ограждения.', 'Перейти на станцию '+s);
        return step('measure',s,p,title,'Взять тахеометр');
      }
      const first = row('K1','K3'), repeat = row('K4','K3');
      if (ok(first) || ok(repeat)) return retry('Два замера не подтверждают одно и то же отклонение K3. Проверь наведение в новой серии.');
      if (Math.hypot(first.n-repeat.n, first.e-repeat.e)*1000 > tol) return retry('Два определения K3 расходятся между собой. Снова проверь наведение.');
      return step('decision', a.stationId, null, 'Обе съёмки готовы. Проверь журнал и отправь результаты прорабу.', 'Проверить замеры');
    }

    function guidedObjective(snap,station,started,accepted) {
      const training=snap?.mode==='training', feedback=statusBanner.err?statusBanner.text:'';
      const step=(title,body,action,label,progress,extra={})=>({title,body,action,label,progress,feedback,...extra});
      if(activeMission==='F02'){
        const f=snap?.f02, n=f?.rows?.length||0;
        // F02 field order: real instrument and journal sequence only
        if(accepted)return step('Ход принят','Результат сохранён.','decision','Результат','4 / 4',{orderPhase:'complete'});
        if(n===2&&station!=='S2')return step('Перенеси нивелир на S2','Оставь T на той же опоре. В приборе: Relocate → ENT.','instrument','Перейти к прибору','2 / 4',{orderPhase:'relocate'});
        if(n<4){
          const expected=[
            ['RpA','BS','Rp-А','S1'],
            ['T','FS','T','S1'],
            ['T','BS','T','S2'],
            ['RpB','FS','Rp-Б','S2']
          ][n];
          const [targetId,kind,name,setup]=expected;
          const title=n===0?'SMS прораба · Откуда считать ноль?':setup+' · '+kind+' '+name;
          const body=n===0?'Перенеси высоту от Rp-А до Rp-Б. Открой задание; начни с заднего отсчёта по Rp-А.':training?(kind==='BS'?'Сними задний отсчёт по рейке ':'Сними передний отсчёт по рейке ')+name+'. Наводись вручную и запиши MEAS.':'Отсчёт '+kind+' по рейке '+name+'.';
          return step(title,body,'instrument','Перейти к прибору',n+' / 4',{orderPhase:'measure',targetId,kind});
        }
        if(!f?.exported)return step('Выгрузи полевой журнал','На приборе: Data Manage → File Output → LvMeasData. Сохрани свой TSV.','instrument','Перейти к прибору','4 / 4',{orderPhase:'export'});
        if(!f?.restored)return step('На площадку → Сверить TSV','Вернись на площадку и загрузи тот же TSV в проверочный проект.','decision','Сверить TSV','4 / 4',{orderPhase:'restore'});
        return step('Сдай ход','Проверь невязку, поправку по длинам и уравненную отметку T.','decision','Проверить результат','4 / 4',{orderPhase:'deliver'});
      }
      const obs=snap?.attempt?.observations||[], route=f01Guide(snap), count=obs.length+' / 5';
      switch(route.kind){
        case 'done':return step('Опоры проверены','Теперь проверь высоты на площадке.','next','Начать нивелирование','Готово');
        case 'begin':return step('Первый контроль','Сначала подойдём к прибору.','arrival','К прибору',count);
        case 'station':return route.stationId==='K1'?step('Первая установка','Перенесём прибор к южному въезду.','arrival','К прибору',count):step('Первая установка проверена','Перейдём к независимой проверке с другой станции.','travel','К следующей станции',count);
        case 'reobserve':return step(
          route.diag?.title || 'Уточните измерение',
          route.title,
          'reobserve',
          route.action || 'Перемерить точку',
          count,
          { reobserveStation: route.stationId, reobservePoint: route.pointId, preservedCount: route.diag?.preservedCount ?? 0 }
        );
        case 'retry':return step('Нужна новая серия',training?route.title:'Контроль не сошёлся. Проверь результаты перед новой серией.','retry','Повторить измерения',count);
        case 'measure':
          const first=route.pointId==='K2'&&station==='K1';
          const task=route.pointId==='K2'?'Измерь марку K2 на восточной стороне участка.':route.pointId==='K3'?'Измерь марку K3 у северного ограждения.':'Измерь болт K4 у западного ограждения.';
          return step(first?'SMS прораба · Проверь опоры':'Проверь отражатель '+route.pointId,
            training?'Цель — '+route.pointId+'. '+(first?'В приборе сначала создайте проект: MENU → Проекты → Нов. Затем найдите призму возле двух ограждений.':'Найдите призму и совместите центр с перекрестием.')+'':task,'instrument','Перейти к прибору',count,{targetId:route.pointId});
        case 'decision':return step('Сверь контроль','Проверь расхождения. Вывод по опорам войдёт в отчёт автоматически.','decision','Проверить результат',count);
      }
      return step('Проверь установку','Вернись к действующему прибору.','instrument','Перейти к прибору',count);
    }

    function landGuidedStation(id) {
      if(!guided||!ws||activeMission!=='F01'||!['K1','K4'].includes(id))return false;
      const snap=safeSnapshot(activeProjectId);
      if(snap?.attempt?.fieldVersion!==1 && runCore(()=>api().begin(activeProjectId)))return false;
      if(safeSnapshot(activeProjectId)?.attempt?.stationId!==id && runCore(()=>api().station(activeProjectId,id)))return false;
      syncWorkspace();return true;
    }

    function openGuidedTask(invoker) {
      if(!guided||!ws)return false;
      if(ws.guidedTaskDialog?.open)return true;
      const mission=activeMission;
      const dialog=el('dialog','cs-dialog cs-guided-decision');
      dialog.setAttribute('aria-label','Проверка результата');
      const close=el('button','cs-btn cs-btn-secondary cs-btn-compact','← К стройке');close.type='button';
      close.onclick=()=>dialog.close();
      dialog.append(el('h2',null,mission==='F01'?'Проверка опор':'Проверка высот'),close);
      const moved=[];
      const move=(node,to)=>{if(!node)return;const marker=document.createComment('guided form home');node.before(marker);moved.push([node,marker]);to.append(node)};
      if(mission==='F01'){
        const det=el('details','cs-guided-review-data');det.append(el('summary',null,'Замеры и рабочие данные'));move(ws.obsList,det);move(ws.details,det);dialog.append(det);
        move(root.querySelector('#submitDecision'),dialog);move(ws.resultEl,dialog);
      }else{
        const det=el('details','cs-guided-review-data');det.open=true;det.append(el('summary',null,'Четыре полевые записи'));move(ws.f02Rows,det);dialog.append(det);
        move(ws.f02Report,dialog);move(ws.f02Restore?.closest('.cs-restore-box'),dialog);move(ws.f02Height?.closest('form'),dialog);move(ws.f02Result,dialog);
      }
      ws.guidedTaskDialog=dialog;
      dialog.addEventListener('close',()=>{for(const [node,marker] of moved){if(marker.isConnected)marker.replaceWith(node)}dialog.remove();if(ws?.guidedTaskDialog===dialog)ws.guidedTaskDialog=null;if(invoker?.isConnected)invoker.focus({preventScroll:true});worldUiChanged()},{once:true});
      document.body.append(dialog);dialog.showModal();close.focus({preventScroll:true});return true;
    }

    function runGuidedAction(invoker) {
      if(!guided||!ws)return false;
      const g=getWorldContext().guided;
      switch(g?.action){
        case 'instrument':return openActualInstrument(invoker);
        case 'arrival':return window.GeoCareerSite3D?.startGuidedArrival?.('K1');
        case 'travel':return window.GeoCareerSite3D?.startGuidedArrival?.('K4');
        case 'reobserve': {
          const beforeStation = safeSnapshot(activeProjectId)?.attempt?.stationId;
          const err = runCore(() => api().prepareReobserve(activeProjectId));
          if (err) return false;
          const afterSnap = safeSnapshot(activeProjectId);
          const nextStation = afterSnap?.attempt?.stationId;
          if (ws.m3Dialog?.dialog?.open) {
            if (nextStation && nextStation !== beforeStation) {
              closeActualInstrument(false);
              window.GeoCareerSite3D?.startGuidedArrival?.(nextStation);
            } else {
              ws.m3Slot.sync(afterSnap);
            }
          } else if (nextStation && nextStation !== beforeStation) {
            window.GeoCareerSite3D?.startGuidedArrival?.(nextStation);
          } else {
            openActualInstrument(invoker);
          }
          return true;
        }
        case 'retry':
          if(!window.confirm('Начать новую серию? Предыдущие замеры сохранятся в истории.'))return false;
          if(!runCore(()=>api().retry(activeProjectId)))return window.GeoCareerSite3D?.startGuidedArrival?.('K1');
          return false;
        case 'decision':
          if(ws.m3Dialog?.dialog?.open)closeActualInstrument(false);
          return openGuidedTask(invoker);
        case 'next':openF02Mission();return true;
        case 'f03':root.querySelector('#previewR1')?.click();return true;
      }
      return false;
    }

    function advanceGuidedIfReady() {
      if(!guided||!ws||!ws.m3Dialog.dialog.open)return;
      const c=getWorldContext();
      if(!['travel','decision'].includes(c.guided?.action)||guidedAdvanceTimer)return;
      const id=activeProjectId,act=c.guided.action;
      guidedAdvanceTimer=setTimeout(()=>{
        guidedAdvanceTimer=null;
        if(!ws||id!==activeProjectId||getWorldContext().guided?.action!==act)return;
        closeActualInstrument(false);
        if(act==='travel')window.GeoCareerSite3D?.startGuidedArrival?.('K4');
        else openGuidedTask();
      },act==='decision'?1200:1400);
    }

    function setInstrumentMeasuring(value) {
      measuringSim = Boolean(value);
      if (ws?.radioCtrl) ws.radioCtrl.setState({ measuring: measuringSim });
      window.GeoCareerSite3D?.setInstrumentLock?.(measuringSim);
      syncBudgetContext();
      worldUiChanged();
    }

    function makeInstrumentHost(mission, title) {
      const dialog = el('dialog', 'cs-dialog cs-actual-instrument-dialog');
      dialog.dataset.qaInstrumentDialog = mission;
      dialog.setAttribute('aria-label', title);
      const head = el('div', 'cs-dialog-head cs-actual-instrument-head');
      const heading = el('strong', 'cs-dialog-title', title);
      const close = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', '← К стройке');
      close.type = 'button';
      close.dataset.qaCloseInstrument = '';
      const objective=el('span','cs-guided-instrument-objective','');
      objective.hidden=!guided;
      head.append(heading, objective, close);
      const stepBar = el('div', 'cs-instrument-step-bar');
      stepBar.setAttribute('role', 'status');
      stepBar.setAttribute('aria-live', 'polite');
      stepBar.hidden = true;
      const stepPill = el('span', 'cs-step-pill', '');
      const stepText = el('span', 'cs-step-text', '');
      stepBar.append(stepPill, stepText);
      const alertBar = el('div', 'cs-instrument-action-bar');
      alertBar.setAttribute('role', 'status');
      alertBar.setAttribute('aria-live', 'polite');
      alertBar.hidden = true;
      const alertText = el('span', 'cs-inst-action-text', '');
      const alertBtn = el('button', 'cs-btn cs-btn-primary cs-btn-compact cs-inst-action-btn', '');
      alertBtn.type = 'button';
      alertBar.append(alertText, alertBtn);
      const content = el('div', 'cs-actual-instrument-host');
      dialog.append(head, stepBar, alertBar, content);
      // Opt-in host only. The original controller still owns every observation,
      // iframe, station, close/Escape action, autosave and focus restoration.
      if (opts.guided === true || opts.instrumentView === true || new URLSearchParams(location.search).get('instrumentView') === '1') {
        dialog.classList.add('cs-field-view');
        head.prepend(close);
        close.textContent = '← На площадку';
        const jump = el('button', 'cs-btn cs-btn-secondary cs-field-jump', 'Найти MEAS');
        jump.type = 'button';
        jump.dataset.qaNativeKey = '';
        jump.setAttribute('aria-label', 'Перейти к кнопке измерения MEAS на приборе');
        const notice = el('span', 'cs-field-notice');
        notice.setAttribute('role','status');
        // Navigate to the actual button. Never click it for the player, focus
        // a proxy, initialize an instrument, or manufacture a reading.
        jump.onclick = () => {
          const frame = content.querySelector('iframe');
          let key;
          try { key = frame?.contentDocument?.querySelector(mission === 'F02' ? '#dlFire' : '#qmeas'); }
          catch { /* Optional, same-origin native keyboard shortcut only. */ }
          if (!key?.getClientRects().length || key.disabled) {
            notice.textContent = mission === 'F02' ? 'Клавиша питания и замера пока недоступна.' : 'Сначала откройте окуляр на приборе.';
            notice.hidden = false;
            return;
          }
          notice.hidden = true;
          key.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});
          key.focus({preventScroll:true});
        };
        const syncNativeField = () => {
          const frame = content.querySelector('iframe');
          let doc, active = false;
          try {
            doc = frame?.contentDocument;
            active = Boolean(mission === 'F02' ? doc?.querySelector('#dlPanel.career-dl') : doc?.body?.classList.contains('career-m3'));
          } catch { /* Optional, same-origin presentation only. */ }
          const target = frame?.getAttribute('src');
          let local = false;
          try { local = !!target && new URL(target, location.href).origin === location.origin; } catch {}
          const nativePending = local && !frame.hidden && !active;
          dialog.classList.toggle('cs-field-booting',nativePending);
          jump.disabled = nativePending;
          if (mission !== 'F01' || !active || !local || doc.getElementById('cs-native-meas-dock')) return;
          // Only presentation. Keep the *same* real button, listener and event
          // semantics. Reserve independent scrolling space ABOVE the dock.
          const css = doc.createElement('style');
          css.id = 'cs-native-meas-dock';
          css.textContent = `
            @media (max-width:760px), (max-height:480px) {
              html:has(body.career-m3 #rg #qmeas), body.career-m3:has(#rg #qmeas) {
                overflow:hidden !important; height:100dvh !important; min-height:0 !important;
              }
              body.career-m3 main:has(#rg #qmeas) {
                margin-block:0 !important; height:calc(100dvh - 60px) !important;
                max-height:calc(100dvh - 60px) !important; overflow-y:auto !important;
                overscroll-behavior:contain; scroll-padding-block:12px;
              }
              body.career-m3 #rg:has(#qmeas) #qmeas {
                position:fixed !important; z-index:10000; left:12px; right:12px; bottom:6px; top:auto;
                width:auto; min-width:0; height:48px; min-height:44px; margin:0;
                box-shadow:0 2px 6px #17394450; touch-action:manipulation;
              }
              body.career-m3 #rg #side21 .row21:has(> #qmeas):not(:has(> :not(#qmeas,#qbook))) { margin:0; min-height:0; }
            }
          `;
          doc.head.append(css);
        };
        content.addEventListener('load',syncNativeField,true);
        dialog.addEventListener('toggle',syncNativeField);
        new MutationObserver(syncNativeField).observe(content,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['src','hidden','class']});
        notice.hidden = true;
        head.append(jump);
        dialog.insertBefore(notice, content);
        dialog.addEventListener('close', () => { notice.hidden = true; });
      }
      const host = { dialog, content, close, objective, stepBar, stepPill, stepText, alertBar, alertText, alertBtn, mission, primed: false, projectId: null, active: false, invoker: null };
      close.onclick = () => closeActualInstrument(true);
      dialog.addEventListener('cancel', event => {event.preventDefault(); closeActualInstrument(true)});
      dialog.addEventListener('close', () => {
        if (!dialog.open) finishInstrumentHost(host, true);
      });
      return host;
    }

    function finishInstrumentHost(host, restoreFocus) {
      if (!host?.active) return;
      host.active = false;
      const invoker = host.invoker;
      host.invoker = null;
      if (ws && [ws.m3Dialog, ws.dlDialog].includes(host)) setInstrumentMeasuring(false);
      if (restoreFocus && invoker?.isConnected && !invoker.disabled && invoker.getClientRects().length) {
        invoker.focus({ preventScroll: true });
      }
    }

    function closeActualInstrument(restoreFocus = true) {
      for (const host of [ws?.m3Dialog, ws?.dlDialog]) {
        if (!host) continue;
        if (host.dialog.open) host.dialog.close();
        finishInstrumentHost(host, restoreFocus);
      }
    }

    function openActualInstrument(invoker = document.activeElement) {
      if (!ws) return false;
      const context = getWorldContext();
      if (!context.canInstrument) return false;
      const snap = safeSnapshot(activeProjectId);
      const host = context.mission === 'F02' ? ws.dlDialog : ws.m3Dialog;
      if (!host || typeof host.dialog.showModal !== 'function') return false;
      if (host.dialog.open) return true;
      closeActualInstrument(false);
      host.active = true;
      host.invoker = invoker;
      try {
        host.dialog.showModal();
        setInstrumentMeasuring(true);
        // Load on the first *visible* open, so the real instrument sees its real viewport.
        // On close/reopen for the same project/attempt/station, slot.sync's existing key
        // preserves document, session and src. No moving an already loaded iframe.
        host.primed = true;
        host.projectId = activeProjectId;
        if (context.mission === 'F02') ws.dlSlot.sync(snap, { setupId: context.stationId });
        else ws.m3Slot.sync(snap);
        host.close.focus({ preventScroll: true });
        return true;
      } catch (e) {
        closeActualInstrument(false);
        setStatus(e?.message || 'Не удалось открыть прибор.', true);
        return false;
      }
    }

    function syncInstrumentSlot(host, slot, snap, valid, setupId) {
      if (!valid || (host.primed && host.projectId !== activeProjectId)) {
        if (host.dialog.open) { host.dialog.close(); finishInstrumentHost(host, false); }
        host.primed = false;
        host.projectId = null;
        slot.sync(null);
      } else if (host.primed) {
        // Genuine station/state changes follow the existing bridge, not a second bridge.
        slot.sync(snap, { setupId });
      }
    }

    function buildWorkspace() {
      const top = makeTopbar(safeSnapshot(activeProjectId), { showKpis: true });
      const main = el('main', 'cs-main');

      // Mission switcher tabs (F01 Trimble M3 / F02 SOUTH DL-202)
      const tabs = el('div', 'cs-mission-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', 'Миссии первого акта');
      const tabF01 = el('button', 'cs-mission-tab', 'F01 · Trimble M3 (K1/K4)');
      tabF01.type = 'button';
      tabF01.id = 'tabF01';
      tabF01.setAttribute('role', 'tab');
      tabF01.onclick = () => {
        if (ws?.mapCtrl) ws.mapCtrl.cancelGlide();
        if (radioSfx) radioSfx.stop();
        activeMission = 'F01';
        syncUrl();
        syncWorkspace();
      };

      const tabF02 = el('button', 'cs-mission-tab', 'F02 · SOUTH DL-202 (нивелир)');
      tabF02.type = 'button';
      tabF02.id = 'openF02';
      tabF02.setAttribute('role', 'tab');
      tabF02.onclick = () => openF02Mission();

      const tabPlanned = el('span', 'cs-mission-tab is-planned', 'F03+ · в разработке');
      tabPlanned.setAttribute('aria-disabled', 'true');
      tabPlanned.title = 'Остальные задания и будущие этажи находятся в разработке';
      tabs.append(tabF01, tabF02, tabPlanned);

      // End-to-end flow stepper: Обзор -> Станция -> Прибор -> Отчёт
      function scrollToTarget(node, focusNode = null) {
        if (!node) return;
        const topH = ws?.top?.bar ? ws.top.bar.getBoundingClientRect().height : 72;
        const y = node.getBoundingClientRect().top + window.scrollY - topH - 10;
        window.scrollTo({ top: Math.max(0, y), behavior: reducedMotion ? 'instant' : 'smooth' });
        if (focusNode && typeof focusNode.focus === 'function' && !focusNode.disabled) {
          focusNode.focus({ preventScroll: true });
        }
      }

      const flowBar = el('nav', 'cs-flow-bar');
      flowBar.setAttribute('aria-label', 'Этапы прохождения задания');

      const flowOverview = el('button', 'cs-flow-step', '1. Обзор');
      flowOverview.id = 'flowOverview';
      flowOverview.type = 'button';
      flowOverview.onclick = () => {
        if (!window.GeoCareerSite3D?.openOverview?.()) scrollToTarget(mapHost.querySelector('.cs-map-panel') || mapHost);
      };

      const flowStation = el('button', 'cs-flow-step', '2. Станция');
      flowStation.id = 'flowStation';
      flowStation.type = 'button';
      flowStation.onclick = () => {
        if (window.GeoCareerSite3D?.openWorld?.()) return;
        if (activeMission === 'F02') {
          const target = ws?.s2Btn?.getAttribute('aria-pressed') === 'true' ? ws.s2Btn : ws?.s1Btn;
          scrollToTarget(ws?.f02StationLine || target, target);
          return;
        }
        const snap = safeSnapshot(activeProjectId);
        const started = Boolean(snap?.attempt?.fieldVersion === 1);
        if (!started && ws?.beginBtn) {
          scrollToTarget(ws.beginBtn, ws.beginBtn);
        } else {
          const stBtn = snap?.attempt?.stationId === 'K4' ? ws?.k4Btn : ws?.k1Btn;
          scrollToTarget(ws?.stationLine || stBtn, stBtn);
        }
      };

      const flowInstrument = el('button', 'cs-flow-step', '3. Прибор');
      flowInstrument.id = 'flowInstrument';
      flowInstrument.type = 'button';
      flowInstrument.onclick = () => openActualInstrument(flowInstrument);

      const flowReport = el('button', 'cs-flow-step', '4. Отчёт');
      flowReport.id = 'flowReport';
      flowReport.type = 'button';
      flowReport.onclick = () => {
        window.GeoCareerSite3D?.closeWorld?.({ restoreFocus: false });
        if (activeMission === 'F02') {
          const target = ws?.f02CompleteBox && !ws.f02CompleteBox.hidden ? ws.f02CompleteBox : ws?.f02Height?.closest('form');
          scrollToTarget(target, ws?.f02Height && !ws.f02Height.disabled ? ws.f02Height : null);
          return;
        }
        const target = ws?.f01NextBox && !ws.f01NextBox.hidden ? ws.f01NextBox : ws?.submitBtn?.closest('form');
        scrollToTarget(target, ws?.submitBtn);
      };

      flowBar.append(flowOverview, flowStation, flowInstrument, flowReport);

      const grid = el('div', 'cs-workspace');

      // Left sticky column: station map + collapsible F01 catalog
      const leftCol = el('div', 'cs-col');
      const mapHost = el('div');
      const mapCtrl = window.GeoCareerMap.create(mapHost, {
        shift,
        reducedMotion,
        getFlightEngine() {
          return modules && typeof modules.planFlight === 'function' ? modules : null;
        },
        getStageContext() {
          const snap = safeSnapshot(activeProjectId);
          return {
            stageKey: `act1-f${snap?.floorsBuilt ?? 5}-${activeMission}`,
            projectSeed: activeProjectId || 'default'
          };
        },
        onFrameRendered(now) {
          if (governor) governor.frame(now);
        },
        onFlightStateChange(flying) {
          if (ws) ws.worldFlight = Boolean(flying);
          worldUiChanged();
        },
        canSelect(stationId) {
          if (activeMission === 'F02') {
            if (typeof api()?.f02StationError === 'function') {
              return api().f02StationError(activeProjectId, stationId) || '';
            }
            return '';
          }
          const snap = safeSnapshot(activeProjectId);
          const attempt = snap?.attempt;
          if (!attempt || attempt.fieldVersion !== 1 || attempt.accepted) {
            return 'Сначала нажмите «Начать контроль» (или «Новая серия»).';
          }
          return '';
        },
        onSelectStation(stationId) {
          if (activeMission === 'F02') {
            if (typeof api()?.stationF02 === 'function') {
              const err = runCore(() => api().stationF02(activeProjectId, stationId));
              if (err) return;
            }
            f02LocalSetup = stationId;
            if (ws?.f02StationLine) {
              const snap = safeSnapshot(activeProjectId);
              ws.f02StationLine.textContent = snap?.mode === 'pro'
                ? (stationId === 'S2' ? 'Текущая установка 2 (S2)' : 'Текущая установка 1 (S1)')
                : (stationId === 'S2'
                  ? 'Выбрана установка 2: задняя T (BS), передняя Rp-Б (FS)'
                  : 'Выбрана установка 1: задняя Rp-А (BS), передняя T (FS)');
            }
            syncWorkspace();
            window.GeoCareerSite3D?.openWorld?.();
            return;
          }
          const error = runCore(() => api().station(activeProjectId, stationId));
          if (!error) window.GeoCareerSite3D?.openWorld?.();
          worldUiChanged();
        }
      });

      const details = el('details', 'cs-panel cs-catalog-box');
      const summary = document.createElement('summary');
      summary.textContent = 'Рабочие листы и абрисы (F01)';
      const sheetsNote = el('p', 'cs-muted', 'Сопоставьте положение знаков с каталогом. Локальные координаты в метрах.');
      const tableWrap = el('div', 'cs-table-wrap');
      const table = document.createElement('table');
      table.setAttribute('aria-label', 'Каталог пунктов');
      table.innerHTML = '<thead><tr><th>Знак</th><th>X, м</th><th>Y, м</th><th>Абрис</th></tr></thead><tbody id="catalogF01"></tbody>';
      const catalogBody = table.querySelector('#catalogF01');
      tableWrap.append(table);
      details.append(summary, sheetsNote, tableWrap);
      leftCol.append(mapHost, details);

      // Right column: contains both F01 and F02 persistent panels (iframes never destroyed!)
      const rightCol = el('div', 'cs-col-right');

      const msg = el('p', 'cs-status-bar', '');
      msg.id = 'message';
      msg.setAttribute('role', 'status');
      msg.setAttribute('aria-live', 'polite');
      msg.hidden = true;

      // ===== F01 Panel =====
      const f01Panel = el('section', 'cs-panel cs-inspector');
      f01Panel.id = 'field';
      f01Panel.setAttribute('aria-label', 'Задание от прораба F01 и Trimble M3');

      f01Panel.append(
        el('div', 'cs-eyebrow', 'Текущее задание · F01'),
        el('h2', 'cs-mission-title', 'Четыре болта и один спорный знак'),
        el('p', 'cs-muted', 'Проверьте K3 относительно каталога. Допуск в плане — 15 мм. Решите, можно ли использовать знак как опору.')
      );

      const hint = el('p', 'cs-hints-box', 'Подсказка (Обучение): измерьте K3 и K4 со станции K1, затем повторите K3 со станции K4. Сравните модули невязок с допуском.');
      hint.id = 'hint';
      hint.hidden = true;

      const beginBtn = el('button', 'cs-btn cs-btn-primary', 'Начать контроль');
      beginBtn.id = 'begin';
      beginBtn.type = 'button';
      beginBtn.onclick = () => {
        const err = runCore(() => api().begin(activeProjectId));
        if (!err && ws?.k1Btn && !ws.k1Btn.disabled) {
          ws.k1Btn.focus();
        }
      };

      const attemptBox = el('div', 'cs-attempt');
      attemptBox.id = 'attempt';
      attemptBox.hidden = true;

      const ctrlRow = el('div', 'cs-row-actions');
      const k1Btn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', 'Станция K1');
      k1Btn.id = 'k1';
      k1Btn.type = 'button';
      k1Btn.onclick = () => mapCtrl.flyTo('K1');

      const k4Btn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', 'Станция K4');
      k4Btn.id = 'k4';
      k4Btn.type = 'button';
      k4Btn.onclick = () => mapCtrl.flyTo('K4');

      const retryBtn = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', 'Новая серия');
      retryBtn.id = 'retry';
      retryBtn.type = 'button';
      retryBtn.onclick = () => runCore(() => api().retry(activeProjectId));
      ctrlRow.append(k1Btn, k4Btn, retryBtn);

      const stationLine = el('p', 'cs-station-line', '');
      stationLine.id = 'station';

      const m3Dialog = makeInstrumentHost('F01', 'Trimble M3');
      const m3Open = el('button', 'cs-btn cs-btn-primary', 'Открыть Trimble M3');
      m3Open.type = 'button';
      m3Open.onclick = () => openActualInstrument(m3Open);
      const m3Slot = window.GeoCareerM3Slot.create(m3Dialog.content, {
        m3Src,
        previewOnly,
        nextReflector() {
          const step = f01Guide(safeSnapshot(activeProjectId));
          return step.kind === 'measure' ? step.pointId : null;
        },
        onObservation(row) {
          return runCore(() => api().observe(activeProjectId, row));
        }
      });

      const obsHeading = el('h3', 'cs-subhead', 'Наблюдения');
      const obsList = el('ul', 'cs-obs-list');
      obsList.id = 'observations';

      const form = document.createElement('form');
      form.id = 'submitDecision';
      form.className = 'cs-decision-form';
      const reportSummary=el('p','cs-span-full','');
      reportSummary.id='surveySummary';
      form.append(reportSummary);
      const submitBtn = el('button', 'cs-btn cs-btn-primary', 'Проверить и отправить замеры');
      submitBtn.id = 'submit';
      submitBtn.type = 'submit';
      const expBtn = el('button', 'cs-btn cs-btn-ghost', 'Скачать учебную копию');
      expBtn.id = 'export';
      expBtn.type = 'button';
      expBtn.onclick = () => runCore(() => downloadJson('GeoLab-career-F01.json', api().exportProject(activeProjectId)));
      const formActs = el('div', 'cs-row-actions cs-span-full');
      formActs.append(submitBtn, expBtn);
      form.append(formActs);

      form.onsubmit = e => {
        e.preventDefault();
        runCore(() => api().submit(activeProjectId));
      };

      const resultEl = el('p', 'cs-result', '');
      resultEl.id = 'result';
      resultEl.setAttribute('role', 'status');

      const f01NextBox = el('div', 'cs-next-box');
      f01NextBox.id = 'f01NextBox';
      f01NextBox.hidden = true;
      f01NextBox.append(
        el('strong', null, 'F01 завершён и сохранён'),
        el('p', null, 'Можно перейти ко второму доступному заданию — геометрическому нивелированию F02 на SOUTH DL-202.')
      );
      const f01NextActs = el('div', 'cs-row-actions');
      const goF02FromResult = el('button', 'cs-btn cs-btn-primary', 'Перейти к F02 · SOUTH DL-202 →');
      goF02FromResult.id = 'goF02FromResult';
      goF02FromResult.type = 'button';
      goF02FromResult.onclick = () => {
        openF02Mission();
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
      };
      const f01NextOverview = el('button', 'cs-btn cs-btn-secondary', 'Обзор стройки');
      f01NextOverview.id = 'f01NextOverview';
      f01NextOverview.type = 'button';
      f01NextOverview.hidden = window.GeoCareerSite3D?.mode !== 'live-3d';
      f01NextOverview.onclick = () => window.GeoCareerSite3D?.openOverview?.();
      f01NextActs.append(goF02FromResult, f01NextOverview);
      f01NextBox.append(f01NextActs);

      attemptBox.append(ctrlRow, stationLine, m3Open, obsHeading, obsList, form, resultEl, f01NextBox);
      f01Panel.append(hint, beginBtn, attemptBox);

      // ===== F02 Panel (SOUTH DL-202) =====
      const f02Panel = el('section', 'cs-panel cs-inspector');
      f02Panel.id = 'f02';
      f02Panel.hidden = true;
      f02Panel.setAttribute('aria-label', 'Задание от прораба F02 и SOUTH DL-202');

      f02Panel.append(
        el('div', 'cs-eyebrow', 'Текущее задание · F02'),
        el('h2', 'cs-mission-title', 'Откуда считать ноль?'),
        el('p', 'cs-muted', 'Нивелирование двумя установками (Rp-А → T → Rp-Б, допуск 4 мм) с выгрузкой TSV и проверкой восстановленной копии.')
      );

      const f02Hint = el('p', 'cs-hints-box', 'Подсказка (Обучение): не сдвигайте рейку T между установками 1 и 2. Уравняйте ход пропорционально длинам плеч.');
      f02Hint.id = 'f02Hint';
      f02Hint.hidden = true;

      const f02CtrlRow = el('div', 'cs-row-actions');
      const s1Btn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', 'Установка 1 (S1)');
      s1Btn.type = 'button';
      s1Btn.onclick = () => mapCtrl.flyTo('S1');
      const s2Btn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', 'Установка 2 (S2)');
      s2Btn.type = 'button';
      s2Btn.onclick = () => mapCtrl.flyTo('S2');
      f02CtrlRow.append(s1Btn, s2Btn);

      const f02StationLine = el('p', 'cs-station-line', 'Выбрана установка 1: задняя Rp-А (BS), передняя T (FS)');

      const dlDialog = makeInstrumentHost('F02', 'SOUTH DL-202');
      const dlOpen = el('button', 'cs-btn cs-btn-primary', 'Открыть SOUTH DL-202');
      dlOpen.type = 'button';
      dlOpen.onclick = () => openActualInstrument(dlOpen);
      const dlSlot = window.GeoCareerDlSlot.create(dlDialog.content, {
        dlSrc,
        previewOnly,
        onStation(stationId) {
          const a = api();
          if (a && typeof a.stationF02 === 'function') {
            return runCore(() => a.stationF02(activeProjectId, stationId));
          }
          f02LocalSetup = stationId;
          return '';
        },
        onRow(row) {
          const a = api(), f02 = window.CareerF02;
          if (!a || !f02) return 'Модуль F02 не подключён.';
          if (typeof a.observeF02 === 'function') {
            return runCore(() => a.observeF02(activeProjectId, row));
          }
          if (typeof a.editF02 !== 'function') return 'Модуль F02 не подключён.';
          return runCore(() => a.editF02(activeProjectId, state => {
            const i = state.rows.length, expected = f02.order[i];
            if (!expected || row.target !== expected[0] || row.kind !== expected[1] ||
                row.station !== (i < 2 ? 1 : 2) || !Number.isFinite(row.rod) || !Number.isFinite(row.dist) ||
                (i && row.job !== state.rows[0].job)) {
              throw new Error('Отсчёт не соответствует текущему ходу.');
            }
            if (i >= 2) state.stationId = 'S2';
            state.rows.push(row);
          }));
        },
        onExport({ rows, job }) {
          const a = api();
          if (!a || typeof a.editF02 !== 'function') return 'Модуль F02 не подключён.';
          const rowCount = Array.isArray(rows) ? rows.length : rows;
          return runCore(() => a.editF02(activeProjectId, state => {
            if (rowCount !== 4 || state.rows.length !== rowCount || state.rows[0]?.job !== job) {
              throw new Error('Для сверки нужен проект с четырьмя наблюдениями.');
            }
            state.exported = true;
          }));
        }
      });

      const f02RowsHeading = el('h3', 'cs-subhead', 'Записи хода');
      const f02Rows = el('ul', 'cs-obs-list');
      f02Rows.id = 'f02Rows';

      const f02Report = el('p', 'cs-muted', '');
      f02Report.id = 'f02Report';

      const restoreBox = el('div', 'cs-restore-box');
      const restoreLbl = el('label', null, 'Сверка выгруженного TSV-файла (Data Manage → LvMeasData)');
      restoreLbl.htmlFor = 'f02Restore';
      const f02Restore = document.createElement('input');
      f02Restore.type = 'file';
      f02Restore.id = 'f02Restore';
      f02Restore.accept = '.tsv,text/tab-separated-values,text/plain';
      f02Restore.onchange = async event => {
        const file = event.target.files?.[0];
        const pid = activeProjectId;
        if (!file) return;
        const a = api(), f02 = window.CareerF02;
        try {
          if (!a || !f02 || typeof a.editF02 !== 'function') throw new Error('Модуль F02 не подключён.');
          if (file.size > 16384) throw new Error('Файл слишком большой для журнала F02.');
          const normalize = text => text.replace(/\r\n/g, '\n').trimEnd();
          const text = normalize(await file.text());
          if (activeProjectId !== pid) return;
          f02SubmitError = '';
          const err = runCore(() => a.editF02(pid, state => {
            if (!state.exported || text !== normalize(f02.encode(state.rows))) {
              throw new Error('Файл не совпадает с исходным журналом F02. Текущий проект сохранён.');
            }
            const [header, ...lines] = text.split('\n');
            const keys = header.split('\t');
            const observations = lines.map(line => {
              const cols = line.split('\t');
              return Object.fromEntries(keys.map((k, idx) => [k, cols[idx] ?? '']));
            });
            state.restored = { job: state.rows[0].job + '-CHECK', base: Number(observations[0].gh), observations };
          }));
          dlSlot.setStatus(err || 'Проверочный проект восстановлен.', Boolean(err));
        } catch (err) {
          dlSlot.setStatus(err.message, true);
        } finally {
          event.target.value = '';
        }
      };
      const f02Backup = el('p', 'cs-muted', '');
      f02Backup.id = 'f02Backup';
      restoreBox.append(restoreLbl, f02Restore, f02Backup);

      const f02Form = document.createElement('form');
      f02Form.id = 'f02Submit';
      f02Form.className = 'cs-decision-form';
      f02Form.innerHTML =
        '<label class="cs-span-full">Уравненная отметка поворотного знака T, м<input id="f02Height" type="text" inputmode="decimal" required placeholder="Например, 100,000"></label>';
      const f02Height = f02Form.querySelector('#f02Height');
      f02Height.oninput = () => {
        if (f02SubmitError) {
          f02SubmitError = '';
          // Keep the correction hint in place until the next submit.
          f02Result.classList.remove('is-err');
        }
      };
      const f02Finish = el('button', 'cs-btn cs-btn-primary', 'Сдать F02');
      f02Finish.id = 'f02Finish';
      f02Finish.type = 'submit';
      const f02Acts = el('div', 'cs-row-actions cs-span-full');
      f02Acts.append(f02Finish);
      f02Form.append(f02Acts);

      const f02Result = el('p', 'cs-result', '');
      f02Result.id = 'f02Result';
      f02Result.setAttribute('role', 'status');
      f02Result.setAttribute('aria-live', 'polite');

      f02Form.onsubmit = event => {
        event.preventDefault();
        const a = api(), f02 = window.CareerF02;
        if (!a || !f02 || typeof a.editF02 !== 'function') {
          f02SubmitError = 'Проверка F02 выполняется ядром Astra.';
          dlSlot.setStatus(f02SubmitError, true);
          f02Result.textContent = f02SubmitError;
          f02Result.classList.add('is-err');
          ensureFocusNotOccluded(f02Result);
          return;
        }
        const err = runCore(() => a.editF02(activeProjectId, state => {
          if (state.result) return;
          if (!state.restored) throw new Error('Сначала проверьте выгрузку.');
          const report = f02.report(state.rows);
          if (!f02.withinTolerance(report)) throw new Error('Ход не замкнулся в пределах допуска 4 мм.');
          const height = Number(f02Height.value.trim().replace(',', '.'));
          if (!Number.isFinite(height) || Math.abs(height - Number(report.adjusted.toFixed(3))) > 1e-8) {
            throw new Error('Проверьте поправку на первый участок и округление до миллиметра.'+(safeSnapshot(activeProjectId)?.mode==='training'?' Из измеренной отметки T вычтите невязку, умноженную на долю длины первого участка.':'')+'');
          }
          state.result = report;
        }));
        f02SubmitError = err || '';
        dlSlot.setStatus(err || 'Результат сохранён.', Boolean(err));
        if (err) {
          f02Result.textContent = err;
          f02Result.classList.add('is-err');
          ensureFocusNotOccluded(f02Result);
        }
      };

      const f02CompleteBox = el('div', 'cs-next-box');
      f02CompleteBox.id = 'f02CompleteBox';
      f02CompleteBox.hidden = true;
      f02CompleteBox.append(
        el('strong', null, 'Доступные задания закрытого режима выполнены (2 из 2)'),
        el('p', null, 'F01 (Trimble M3) и F02 (SOUTH DL-202) сданы и сохранены в проекте.'),
        el('p', 'cs-next-note', 'F03 доступна для пробной съёмки. Её журнал сохраняется отдельно. Зачёт закрыт до утверждения привязки R1.')
      );
      const f02CompleteActs = el('div', 'cs-row-actions');
      const f02CompleteOverview = el('button', 'cs-btn cs-btn-primary', 'Обзор стройки');
      f02CompleteOverview.id = 'f02CompleteOverview';
      f02CompleteOverview.type = 'button';
      f02CompleteOverview.hidden = window.GeoCareerSite3D?.mode !== 'live-3d';
      f02CompleteOverview.onclick = () => window.GeoCareerSite3D?.openOverview?.();
      const f02CompleteProjects = el('button', 'cs-btn cs-btn-secondary', 'К проектам');
      f02CompleteProjects.id = 'f02CompleteProjects';
      f02CompleteProjects.type = 'button';
      f02CompleteProjects.onclick = () => showView('projects');
      const f02CompleteExport = el('button', 'cs-btn cs-btn-ghost', 'Скачать отчёт JSON');
      f02CompleteExport.id = 'f02CompleteExport';
      f02CompleteExport.type = 'button';
      f02CompleteExport.onclick = () => runCore(() => downloadJson('GeoLab-career-F01-F02.json', api().exportProject(activeProjectId)));
      const pre = el('button','cs-btn cs-btn-primary','F03 · Снять поверхность · без зачёта');
      pre.type='button';
      pre.id='previewR1';
      pre.onclick=()=>{
        if (!safeSnapshot(activeProjectId)?.f02?.result) return;
        const dialog=el('dialog','cs-dialog cs-actual-instrument-dialog');
        const exit=el('button','cs-btn cs-btn-secondary','← Вернуться к проекту');
        const frame=el('iframe');
        frame.title='F03 · Черновик PRE';
        frame.style.cssText='width:100%;height:calc(90dvh - 60px);border:0';
        exit.onclick=()=>dialog.close();
        dialog.onclose=()=>{dialog.remove();pre.focus()};
        dialog.append(exit,frame);
        document.body.append(dialog);
        dialog.showModal();
        frame.src='r1/preview.html?project='+encodeURIComponent(activeProjectId);
      };
      f02CompleteActs.append(pre, f02CompleteOverview, f02CompleteProjects, f02CompleteExport);
      f02CompleteBox.append(f02CompleteActs);

      f02Panel.append(f02Hint, f02CtrlRow, f02StationLine, dlOpen, f02RowsHeading, f02Rows, f02Report, restoreBox, f02Form, f02Result, f02CompleteBox);

      rightCol.append(msg, f01Panel, f02Panel);
      grid.append(leftCol, rightCol);
      main.append(tabs, flowBar, grid);

      const radioHost = el('div');
      const radioCtrl = window.GeoCareerRadio.create(radioHost, {
        mode: 'training',
        externalSfx: Boolean(radioSfx),
        onGoStation(stationId) {
          mapCtrl.flyTo(stationId);
        },
        onShow(_dispatch, kind) {
          if (radioSfx) radioSfx.play(kind === 'notification' ? 'notification' : 'incoming');
        },
        onReplay() {
          if (radioSfx) radioSfx.play('incoming');
        },
        onAudioChange({ mute, level, userUnmute }) {
          if (!radioSfx) return;
          radioSfx.configure({ mute, level });
          if (userUnmute && !mute) radioSfx.play('notification');
        },
        onRequestHelp(current, mode) {
          if (mode === 'pro' || !radioCatalog || !current?.missionId) return '';
          if (current.missionId === 'F01') {
            return radioCatalog.cue('f01_observe', { mode, explicitHelp: true })?.text || '';
          }
          return '';
        }
      });
      if (radioSfx) {
        radioSfx.configure(radioCtrl.getAudioState());
      }

      root.replaceChildren(top.bar, main, radioHost, m3Dialog.dialog, dlDialog.dialog);

      if (layoutObserver) { layoutObserver.disconnect(); layoutObserver = null; }
      if (onFocusInBound) { root.removeEventListener('focusin', onFocusInBound); onFocusInBound = null; }
      if (onResizeBound) { window.removeEventListener('resize', onResizeBound); onResizeBound = null; }

      onFocusInBound = e => ensureFocusNotOccluded(e.target);
      root.addEventListener('focusin', onFocusInBound);
      onResizeBound = () => updateChromeHeights();
      window.addEventListener('resize', onResizeBound);
      if (typeof ResizeObserver === 'function') {
        layoutObserver = new ResizeObserver(() => updateChromeHeights());
        layoutObserver.observe(top.bar);
        layoutObserver.observe(radioCtrl.element);
      }

      ws = {
        top,
        tabF01,
        tabF02,
        flowOverview,
        flowStation,
        flowInstrument,
        flowReport,
        mapCtrl,
        radioCtrl,
        m3Slot,
        dlSlot,
        m3Dialog,
        dlDialog,
        m3Open,
        dlOpen,
        worldFlight: false,
        details,
        catalogBody,
        msg,
        f01Panel,
        f02Panel,
        hint,
        beginBtn,
        attemptBox,
        k1Btn,
        k4Btn,
        retryBtn,
        stationLine,
        obsList,
        submitBtn,
        resultEl,
        f01NextBox,
        f01NextOverview,
        f02Hint,
        s1Btn,
        s2Btn,
        f02StationLine,
        f02Rows,
        f02Report,
        f02Restore,
        f02Backup,
        f02Height,
        f02Finish,
        f02Result,
        f02CompleteBox,
        f02CompleteOverview,
        radioSeededKey: null
      };
    }

    function syncWorkspace() {
      const a = api();
      if (!a) return;
      if (!activeProjectId) {
        const list = a.list();
        if (list.length) selectProject(projectIdOf(list[0]));
      }
      const project = safeSnapshot(activeProjectId);
      if (!project) {
        showView('projects');
        return;
      }
      if (!ws) buildWorkspace();

      const attempt = project.attempt;
      const current = attempt?.fieldVersion === 1;
      const accepted = Boolean(attempt?.accepted);

      // If F02 was requested/restored before F01 is accepted, keep user on F01 safely
      if (activeMission === 'F02' && !accepted && window.__tenVisit!=='F02') {
        activeMission = 'F01';
      }

      // Tabs state
      ws.tabF01.setAttribute('aria-selected', String(activeMission === 'F01'));
      ws.tabF01.classList.toggle('is-active', activeMission === 'F01');
      ws.tabF02.setAttribute('aria-selected', String(activeMission === 'F02'));
      ws.tabF02.classList.toggle('is-active', activeMission === 'F02');
      ws.tabF02.classList.toggle('is-locked', !accepted);
      ws.tabF02.textContent = accepted ? 'F02 · SOUTH DL-202 (нивелир)' : 'F02 · SOUTH DL-202 (после F01)';

      ws.f01Panel.hidden = activeMission !== 'F01';
      ws.f02Panel.hidden = activeMission !== 'F02';
      ws.details.hidden = activeMission !== 'F01';

      // Topbar KPIs
      ws.top.nameEl.textContent = project.name;
      ws.top.subEl.textContent = `Акт I · ${activeMission}`;
      if (ws.top.floorsB) ws.top.floorsB.textContent = `${project.floorsBuilt ?? 5}`;
      if (ws.top.checkB) {
        ws.top.checkB.textContent = project.f02?.result
          ? '2/2 · F01+F02 приняты'
          : project.checkCompleted
            ? '1/2 · F01 принят'
            : '0/2 доступных';
      }
      if (ws.top.shiftB) ws.top.shiftB.textContent = SHIFT_LABELS[project.shift || shift] || 'День';
      if (ws.top.modeB) ws.top.modeB.textContent = MODE_LABELS[project.mode] || project.mode;

      // Map stations: prefer optional snapshot.stations from Astra when supplied
      const mapStations = Array.isArray(project.stations) && project.stations.length
        ? project.stations
        : (activeMission === 'F02' ? F02_STATIONS : F01_STATIONS);
      const f02RowCount = project.f02?.rows?.length || 0;
      const mapActiveId = activeMission === 'F02'
        ? (project.f02?.stationId || (f02RowCount >= 2 ? 'S2' : f02LocalSetup))
        : (current ? attempt.stationId : null);

      ws.mapCtrl.update({
        stations: mapStations,
        activeId: mapActiveId,
        shift: project.shift || shift,
        reducedMotion,
        attemptActive: activeMission === 'F01'
          ? Boolean(current && !accepted && attempt.observations?.length > 0)
          : Boolean(project.f02 && !project.f02.result && f02RowCount > 0),
        accepted: activeMission === 'F01' ? accepted : Boolean(project.f02?.result)
      });

      // F01 panel updates (hints strictly hidden in "pro"!)
      ws.hint.hidden = project.mode !== 'training';
      ws.catalogBody.replaceChildren();
      const catalog = window.CareerF01?.catalog || {
        K1: { n: '—', e: '—', sign: 'Болт у южного въезда' },
        K2: { n: '—', e: '—', sign: 'Марка на восточной стороне участка' },
        K3: { n: '—', e: '—', sign: 'Два похожих болта у северного ограждения. У одного нет номера.' },
        K4: { n: '—', e: '—', sign: 'Болт у западного ограждения' }
      };
      for (const [id, point] of Object.entries(catalog)) {
        const tr = ws.catalogBody.insertRow();
        const status = !accepted || !current
          ? ''
          : (id === 'K3' ? ' · Не использовать до выяснения' : ' · Пригодная опора');
        for (const v of [id, point.n, point.e, point.sign + status]) tr.insertCell().textContent = String(v);
      }

      ws.beginBtn.hidden = Boolean(current);
      ws.beginBtn.textContent = attempt
        ? 'Начать полевой контроль · сохранить старый протокол в архиве'
        : 'Начать контроль';
      ws.attemptBox.hidden = !current;
      syncInstrumentSlot(ws.m3Dialog, ws.m3Slot, project,
        activeMission === 'F01' && current && !accepted && Boolean(attempt.stationId));

      if (current) {
        ws.stationLine.textContent = attempt.stationId
          ? `Текущая станция: ${attempt.stationId}`
          : (project.mode === 'training'
            ? 'Выберите станцию K1 на карте или кнопкой выше.'
            : 'Станция не выбрана. Выберите доступную станцию на карте.');
        ws.obsList.replaceChildren();
        const obs = Array.isArray(attempt.observations) ? attempt.observations : [];
        if (!obs.length) {
          ws.obsList.append(el('li', 'cs-obs-empty', 'Наблюдений пока нет.'));
        } else {
          for (const row of obs) {
            const li = document.createElement('li');
            const dev = Number(row.deviationMm).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
            li.textContent = `${row.stationId} → ${row.pointId} · HD ${Number(row.hd).toFixed(3)} м · ΔX ${row.dxMm} мм · ΔY ${row.dyMm} мм · невязка ${dev} мм`;
            ws.obsList.append(li);
          }
        }
        const canRetry = typeof a.retry === 'function';
        ws.retryBtn.hidden = !canRetry;
        for (const ctrl of [ws.k1Btn, ws.k4Btn, ws.retryBtn, ws.submitBtn]) {
          ctrl.disabled = accepted;
        }
        ws.k1Btn.setAttribute('aria-pressed', String(attempt.stationId === 'K1'));
        ws.k4Btn.setAttribute('aria-pressed', String(attempt.stationId === 'K4'));
        const summary=ws.submitBtn.form?.querySelector('#surveySummary');
        if(summary){
          const report=window.CareerF01.report(attempt);
          summary.hidden=accepted||!report;
          summary.textContent=summary.hidden?'':report.reason+' K3 временно исключён из разбивки.';
        }
        ws.resultEl.textContent = accepted
          ? 'Проверка пройдена. '+attempt.decision.reason+' До уточнения используйте K1, K2 и K4.'
          : (attempt.rejected?.at(-1)?.error ?? '');
        ws.resultEl.classList.toggle('is-err', Boolean(!accepted && ws.resultEl.textContent));
      }
      if (ws.f01NextBox) ws.f01NextBox.hidden = !accepted;
      const live3d = window.GeoCareerSite3D?.mode === 'live-3d';
      if (ws.f01NextOverview) ws.f01NextOverview.hidden = !live3d;
      if (ws.f02CompleteOverview) ws.f02CompleteOverview.hidden = !live3d;

      // F02 panel updates (hints strictly hidden in "pro"!)
      ws.f02Hint.hidden = project.mode !== 'training';
      ws.s1Btn.setAttribute('aria-pressed', String(mapActiveId === 'S1'));
      ws.s2Btn.setAttribute('aria-pressed', String(mapActiveId === 'S2'));
      ws.f02StationLine.textContent = project.mode === 'pro'
        ? (mapActiveId === 'S2' ? 'Текущая установка 2 (S2)' : 'Текущая установка 1 (S1)')
        : (mapActiveId === 'S2'
          ? 'Текущая установка 2 (S2): задняя T (BS), передняя Rp-Б (FS)'
          : 'Текущая установка 1 (S1): задняя Rp-А (BS), передняя T (FS)');
      syncInstrumentSlot(ws.dlDialog, ws.dlSlot, project,
        activeMission === 'F02' && (accepted||window.__tenVisit==='F02') && Boolean(project.f02) && !project.f02.result, mapActiveId);
      const context = getWorldContext();
      const computeStepHint = (h, proj) => {
        if (!proj) return null;
        const lvl = proj.mode || 'training';
        if (h.mission === 'F01') {
          const att = proj.attempt || {};
          const st = att.stationId || 'K1';
          const obs = Array.isArray(att.observations) ? att.observations : [];
          const has = (s, p) => obs.some(r => r.stationId === s && r.pointId === p);
          if (lvl === 'pro') return { pill: `F01 · ${st}`, text: 'Контроль опорных знаков K2, K3, K4 с двух станций.', lvl };
          if (lvl === 'practice') {
            const need = st === 'K1' ? ['K2','K3','K4'].filter(p => !has('K1', p)) : ['K2','K3'].filter(p => !has('K4', p));
            return { pill: `Станция ${st}`, text: need.length ? `Осталось снять: ${need.join(', ')}.` : (st === 'K1' ? 'Перейдите на станцию K4.' : 'Передайте решение по K3 прорабу.'), lvl };
          }
          const hasJob = Boolean(proj.job?.name || obs.length > 0);
          if (st === 'K1' && !has('K1', 'K2')) {
            return { pill: hasJob ? 'Шаг 1/6 · K1 → K2' : 'Шаг 1 · K1 → K2', text: hasJob ? 'Наведитесь в центр призмы K2 (восток) и нажмите MEAS / ENT.' : 'Создайте проект (MENU → Проекты → Нов.), затем наведитесь на K2 и нажмите MEAS / ENT.', lvl };
          }
          if (st === 'K1' && !has('K1', 'K3')) return { pill: 'Шаг 2/6 · K1 → K3', text: 'Снимите подписанную красно-белую призму K3 (не серый болт Б/Н) и нажмите MEAS / ENT.', lvl };
          if (st === 'K1' && !has('K1', 'K4')) return { pill: 'Шаг 3/6 · K1 → K4', text: 'Снимите призму K4 (северо-запад) и нажмите MEAS / ENT.', lvl };
          if (st === 'K1') return { pill: 'Шаг 4/6 · Перенос', text: 'Серия с K1 готова. Перенесите прибор на станцию K4 («← На площадку» → K4).', lvl };
          if (!has('K4', 'K2')) return { pill: 'Шаг 5/6 · K4 → K2', text: 'Ориентируйтесь по призме K2 со станции K4 и нажмите MEAS / ENT.', lvl };
          if (!has('K4', 'K3')) return { pill: 'Шаг 6/6 · K4 → K3', text: 'Повторите замер подписанной призмы K3 (не Б/Н) и нажмите MEAS / ENT.', lvl };
          return { pill: 'Финал · Сдача', text: 'Все 5 контрольных замеров готовы. Откройте «Журнал / Решение» и подтвердите статус K3 прорабу.', lvl };
        }
        if (h.mission === 'F02') {
          const f2 = proj.f02 || {};
          const st = f2.stationId || 'S1';
          const rows = Array.isArray(f2.rows) ? f2.rows : [];
          const has = (num, kind, tgt) => rows.some(r => r.station === num && r.kind === kind && r.target === tgt);
          if (lvl === 'pro') return { pill: `F02 · ${st}`, text: 'Передача отметки с Rp-А на Rp-Б через связующую точку T.', lvl };
          if (lvl === 'practice') {
            const left = rows.length < 2 ? 'BS Rp-А / FS T' : (rows.length < 4 ? 'BS T / FS Rp-Б' : 'Проверка и сдача');
            return { pill: `Установка ${st}`, text: `Дальше: ${left}.`, lvl };
          }
          if (st === 'S1' && !has(1, 'BS', 'A')) {
            const jobHint = rows.length === 0 ? 'В DL-202 создайте проект (1.Measure → 3.Leveling → 1.Auto save), введите BS GH 101.250, ' : '';
            return { pill: 'Шаг 1/5 · BS Rp-А', text: `${jobHint}наведитесь на заднюю рейку Rp-А и нажмите POW/MEAS.`, lvl };
          }
          if (st === 'S1' && !has(1, 'FS', 'B')) return { pill: 'Шаг 2/5 · FS T', text: 'Поверните нивелир на связующую рейку T (передняя) и нажмите POW/MEAS.', lvl };
          if (st === 'S1') return { pill: 'Шаг 3/5 · Перенос', text: 'Переставьте нивелир на S2 (Relocate). Связующую рейку T не сдвигайте!', lvl };
          if (!has(2, 'BS', 'B')) return { pill: 'Шаг 4/5 · BS T', text: 'Снимите задний отсчёт (BS) по неподвижной рейке T и нажмите POW/MEAS.', lvl };
          if (!has(2, 'FS', 'C')) return { pill: 'Шаг 5/5 · FS Rp-Б', text: 'Снимите передний отсчёт (FS) по рейке Rp-Б и нажмите POW/MEAS.', lvl };
          if (!f2.exported) return { pill: 'Выгрузка', text: '4 отсчёта готовы. Выгрузите проект из DL-202 для сверки.', lvl };
          if (!f2.restored) return { pill: 'Сверка', text: 'Выберите выгруженный файл и проверьте невязку (≤ 4 мм).', lvl };
          return { pill: 'Финал · Сдача', text: 'Невязка в допуске — передайте журнал прорабу.', lvl };
        }
        return null;
      };
      if(guided){
        const g=context.guided;
        for(const h of [ws.m3Dialog,ws.dlDialog]){
          if(h?.objective){
            h.objective.textContent=['instrument','reobserve','retry','decision','travel'].includes(g?.action)?(g.body||g.title):g?.title||'';
          }
          if(h?.alertBar){
            const showBar = h.mission === context.mission && activeMission === 'F01' &&
              ['reobserve','retry','decision','travel'].includes(g?.action);
            h.alertBar.hidden = !showBar;
            h.alertBar.classList.toggle('is-warn', g?.action === 'reobserve' || g?.action === 'retry');
            if(showBar){
              h.alertText.textContent = g.body && g.body !== g.title ? (g.title + ' · ' + g.body) : g.title;
              h.alertBtn.textContent = g.label || 'Продолжить';
              h.alertBtn.onclick = () => runGuidedAction(h.alertBtn);
            } else {
              h.alertBtn.onclick = null;
            }
          }
          if(h?.stepBar){
            const alertShown = Boolean(h.alertBar && !h.alertBar.hidden);
            const info = (!alertShown && h.mission === context.mission) ? computeStepHint(h, project) : null;
            h.stepBar.hidden = !info;
            if(info){
              h.stepBar.classList.toggle('is-mode-practice', info.lvl === 'practice');
              h.stepBar.classList.toggle('is-mode-pro', info.lvl === 'pro');
              h.stepPill.textContent = info.pill;
              h.stepText.textContent = info.text;
            }
          }
        }
      } else {
        for(const h of [ws.m3Dialog,ws.dlDialog]){
          if(!h?.stepBar) continue;
          const info = h.mission === context.mission ? computeStepHint(h, project) : null;
          h.stepBar.hidden = !info;
          if(info){
            h.stepBar.classList.toggle('is-mode-practice', info.lvl === 'practice');
            h.stepBar.classList.toggle('is-mode-pro', info.lvl === 'pro');
            h.stepPill.textContent = info.pill;
            h.stepText.textContent = info.text;
          }
        }
      }
      window.fieldOrder.update(context,(context.mission==='F02'?ws.dlDialog:ws.m3Dialog).dialog.querySelector('.cs-actual-instrument-head'),root.querySelector('.cs-guided-footer'));
      ws.m3Open.disabled = !context.canInstrument || activeMission !== 'F01';
      ws.dlOpen.disabled = !context.canInstrument || activeMission !== 'F02';
      ws.flowInstrument.disabled = !context.canInstrument;

      const f02State = project.f02;
      if (f02State) {
        ws.f02Rows.replaceChildren();
        const names = { A: 'Rp-А', B: 'T', C: 'Rp-Б' };
        if (!f02State.rows?.length) {
          const emptyMsg = project.mode === 'training'
            ? 'Отсчётов пока нет. Выполните BS Rp-А и FS T на SOUTH DL-202.'
            : 'Отсчётов пока нет. Выполните измерения хода на приборе SOUTH DL-202.';
          ws.f02Rows.append(el('li', 'cs-obs-empty', emptyMsg));
        } else {
          for (const row of f02State.rows) {
            ws.f02Rows.append(el('li', null, `Установка ${row.station} · ${row.kind} ${names[row.target] || row.target} · ${Number(row.rod).toFixed(3)} м · D ${Number(row.dist).toFixed(3)} м`));
          }
        }
        const rep = window.CareerF02 && typeof window.CareerF02.report === 'function'
          ? window.CareerF02.report(f02State.rows || [])
          : (f02State.result || null);
        ws.f02Report.textContent = rep
          ? `ΣBS ${rep.bs.toFixed(3)} м · ΣFS ${rep.fs.toFixed(3)} м · H(T) по измерениям ${rep.turn.toFixed(3)} м · Замыкание ${Number(rep.misclosureMm.toFixed(8))} мм. Участки ${rep.length1.toFixed(1)} и ${rep.length2.toFixed(1)} м.`
          : '';
        ws.f02Restore.disabled = !f02State.exported || Boolean(f02State.result);
        ws.f02Finish.disabled = !f02State.restored || Boolean(f02State.result);
        ws.f02Backup.textContent = f02State.restored
          ? `Проверочный проект ${f02State.restored.job} · исходная отметка и 4 отсчёта сверены.`
          : (f02State.exported ? 'Файл выгружен. Выберите его для сверки.' : '');
        if (f02State.result) f02SubmitError = '';
        ws.f02Result.textContent = f02State.result
          ? `F02 принят. Рабочая отметка T ${f02State.result.adjusted.toFixed(3)} м.`
          : f02SubmitError;
        ws.f02Result.classList.toggle('is-err', Boolean(!f02State.result && f02SubmitError));
        if (f02State.result) ws.f02Height.value = f02State.result.adjusted.toFixed(3);
      }
      if (ws.f02CompleteBox) ws.f02CompleteBox.hidden = !Boolean(f02State?.result);

      // Sync flow stepper: Обзор -> Станция -> Прибор -> Отчёт
      const flowDone = { overview: false, station: false, instrument: false, report: false };
      let flowCurrent = 'overview';
      if (activeMission === 'F02') {
        const f02Count = f02State?.rows?.length || 0;
        if (f02State?.result) {
          flowDone.overview = flowDone.station = flowDone.instrument = flowDone.report = true;
          flowCurrent = 'report';
        } else if (f02State?.restored || f02Count >= 4) {
          flowDone.overview = flowDone.station = flowDone.instrument = true;
          flowCurrent = 'report';
        } else if (f02Count > 0) {
          flowDone.overview = flowDone.station = true;
          flowCurrent = 'instrument';
        } else {
          flowDone.overview = true;
          flowCurrent = 'station';
        }
      } else {
        const obsCount = attempt?.observations?.length || 0;
        if (accepted) {
          flowDone.overview = flowDone.station = flowDone.instrument = flowDone.report = true;
          flowCurrent = 'report';
        } else if (current && obsCount >= 5) {
          flowDone.overview = flowDone.station = flowDone.instrument = true;
          flowCurrent = 'report';
        } else if (current && attempt.stationId) {
          flowDone.overview = flowDone.station = true;
          flowCurrent = 'instrument';
        } else if (current) {
          flowDone.overview = true;
          flowCurrent = 'station';
        } else {
          flowCurrent = 'overview';
        }
      }
      for (const [key, btn] of [
        ['overview', ws.flowOverview],
        ['station', ws.flowStation],
        ['instrument', ws.flowInstrument],
        ['report', ws.flowReport]
      ]) {
        if (!btn) continue;
        btn.classList.toggle('is-done', flowDone[key] && flowCurrent !== key);
        btn.classList.toggle('is-current', flowCurrent === key);
        if (flowCurrent === key) btn.setAttribute('aria-current', 'step');
        else btn.removeAttribute('aria-current');
      }

      // Radio dispatch (prefer optional snapshot.radio, then career-radio-assets catalog; zero hints in "pro"!)
      ws.radioCtrl.setState({
        measuring: measuringSim,
        mode: project.mode,
        shift: project.shift || shift,
        externalSfx: Boolean(radioSfx)
      });
      const pid = projectIdOf(project);
      const radioKey = `${pid}:${activeMission}:${project.mode}:${radioCatalog ? 'cat' : 'fallback'}`;
      const briefBodyText = project.mode === 'training'
        ? DISPATCHES[activeMission].briefBody
        : PRO_BRIEF_BODIES[activeMission];
      if (ws.radioSeededKey !== radioKey) {
        let rawDispatch = null;
        if (project.radio && (!project.radio.missionId || project.radio.missionId === activeMission)) {
          rawDispatch = { ...project.radio, shift: project.shift || shift };
        } else if (radioCatalog) {
          const ordered = radioCatalog.order(activeMission, {
            mode: project.mode,
            dispatchId: `${pid}:${activeMission}`,
            stationId: activeMission === 'F02' ? 'S1' : 'K1',
            shift: project.shift || shift,
            briefBody: briefBodyText
          });
          if (ordered) {
            rawDispatch = project.mode === 'training'
              ? { ...ordered, trainingHint: DISPATCHES[activeMission].trainingHint }
              : ordered;
          }
        }
        if (!rawDispatch) {
          rawDispatch = { ...DISPATCHES[activeMission], briefBody: briefBodyText, missionId: activeMission, shift: project.shift || shift };
        }
        // Silent on initial load/reload so saving or refreshing never auto-plays SFX.
        ws.radioCtrl.push(sanitizeRadioForMode(rawDispatch, project.mode), { force: true, silent: true });
        ws.radioSeededKey = radioKey;
      }

      // Core-validated radio event cues (ONLY on live state transitions, NEVER on reload!)
      const prev = lastCoreState.get(pid);
      const curr = {
        f01Accepted: accepted,
        f01RejectedCount: Array.isArray(attempt?.rejected) ? attempt.rejected.length : 0,
        f02Accepted: Boolean(project.f02?.result)
      };
      if (prev && radioCatalog) {
        let cueId = null;
        if (!prev.f01Accepted && curr.f01Accepted) {
          cueId = attempt?.decision?.k3 === 'hold' ? 'mission_hold' : 'mission_pass';
        } else if (!prev.f02Accepted && curr.f02Accepted) {
          cueId = 'mission_pass';
        } else if (curr.f01RejectedCount > prev.f01RejectedCount) {
          cueId = 'mission_retry';
        }
        if (cueId) {
          const cue = radioCatalog.cue(cueId, { mode: project.mode });
          if (cue) {
            ws.radioCtrl.push(sanitizeRadioForMode({
              id: `cue-${cueId}-${Date.now()}`,
              missionId: activeMission,
              callsign: 'ПРОРАБ-1',
              channel: '04',
              time: new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
              shift: project.shift || shift,
              shortText: cue.text,
              briefTitle: 'Сообщение по радиосвязи',
              briefBody: cue.text
            }, project.mode), { kind: 'notification' });
          }
        }
      }
      lastCoreState.set(pid, curr);

      updateChromeHeights();
      syncBudgetContext();
      worldUiChanged();
      advanceGuidedIfReady();
    }

    function showView(view) {
      if(complexIntroPresentation){complexIntroPresentation.dispose();complexIntroPresentation=null;}
      if (loader && typeof loader.cancel === 'function' && view !== 'loader') loader.cancel();
      currentView = view;
      if (view === 'loader') {
        disposeWorkspace();
        loader = window.GeoCareerLoader.create(root, {
          homeHref,
          isolated,
          assetQueue,
          resources: [{ url: artSrc, label: 'Архитектурная схема площадки' }],
          onReady({ skipIntro }) {
            if (activeProjectId && safeSnapshot(activeProjectId)) {
              const snap = safeSnapshot(activeProjectId);
              if (snap?.f02 && snap?.attempt?.accepted && urlParams.get('mission') !== 'F01') {
                activeMission = 'F02';
              }
              showView('workspace');
            } else {
              showView(skipIntro ? 'projects' : 'intro');
            }
          },
          onSkip() {
            showView('projects');
          }
        });
        syncBudgetContext();
        loader.start({ simulateFail: Boolean(opts.simulateFail) });
      } else if (view === 'intro') {
        renderIntro();
        syncBudgetContext();
      } else if (view === 'projects') {
        renderProjects();
        syncBudgetContext();
      } else if (view === 'workspace') {
        if (ws) disposeWorkspace();
        buildWorkspace();
        syncWorkspace();
        ensureRadioCatalog();
      }
    }

    window.addEventListener('career:change', e => {
      if(currentView==='workspace' && activeMission==='F01' && e.detail?.projectId===activeProjectId){
        const id=activeProjectId;
        queueMicrotask(()=>{
          if(currentView!=='workspace'||activeProjectId!==id||activeMission!=='F01')return;
          const saved=safeSnapshot(id);
          if(saved?.attempt?.fieldVersion!==1||!saved.attempt.accepted||!saved.checkCompleted)return;
          if(window.CareerF01.evaluate(saved.attempt,saved.attempt.decision))return;
          ws?.guidedTaskDialog?.close();
          openF02Mission();
        });
      }
      if (currentView === 'workspace' && activeMission === 'F02' && e.detail?.projectId === activeProjectId && enterE01WhenReady(activeProjectId)) return;
      if (currentView === 'workspace') {
        if (!e.detail?.projectId || e.detail.projectId === activeProjectId) syncWorkspace();
      } else if (currentView === 'projects') {
        renderProjects();
      }
    });

    window.addEventListener('storage', () => {
      if (currentView === 'workspace') syncWorkspace();
      else if (currentView === 'projects') renderProjects();
    });

    window.addEventListener('career:site3d-ready', e => {
      if (!ws) return;
      const isLive = e.detail?.mode === 'live-3d';
      window.fieldOrder.update(getWorldContext(),(activeMission==='F02'?ws.dlDialog:ws.m3Dialog).dialog.querySelector('.cs-actual-instrument-head'),root.querySelector('.cs-guided-footer'));
      if (ws.f01NextOverview) ws.f01NextOverview.hidden = !isLive;
      if (ws.f02CompleteOverview) ws.f02CompleteOverview.hidden = !isLive;
    });

    if (urlParams.get('f02preview') === '1' && urlParams.get('nativef02') !== 'off') {
      const previewSnap = {
        projectId: 'f02-visual-preview',
        name: 'Предпросмотр F02 (без сохранения)',
        mode: 'training',
        attempt: { fieldVersion: 1, stationId: 'K4', accepted: true, observations: [{stationId:'K1',pointId:'K2'},{stationId:'K1',pointId:'K3'},{stationId:'K1',pointId:'K4'},{stationId:'K4',pointId:'K2'},{stationId:'K4',pointId:'K3'}] },
        f02: { stationId: urlParams.get('station') === 'S2' ? 'S2' : 'S1', rows: [], exported: false, restored: null, result: null }
      };
      const origSnap = api()?.snapshot?.bind(api());
      if (origSnap && api()) {
        const realApi = api();
        const patched = Object.create(realApi);
        patched.snapshot = id => id === 'f02-visual-preview' ? structuredClone(previewSnap) : origSnap(id);
        patched.listProjects = () => [structuredClone(previewSnap), ...realApi.listProjects()];
        patched.editF02 = (id, fn) => { if (id === 'f02-visual-preview') { fn(previewSnap.f02); return; } return realApi.editF02(id, fn); };
        patched.stationF02 = (id, st) => { if (id === 'f02-visual-preview') { previewSnap.f02.stationId = st; return structuredClone(previewSnap); } return realApi.stationF02(id, st); };
        patched.observeF02 = (id, row) => { if (id === 'f02-visual-preview') { previewSnap.f02.rows.push(row); return structuredClone(previewSnap); } return realApi.observeF02(id, row); };
        window.GeoCareer = patched;
      }
      activeProjectId = 'f02-visual-preview';
      activeMission = 'F02';
      showView('workspace');
    } else {
      /* GeoComplexIntro route: 189d69e presentation, native core untouched */
      function enterCareer(){
      try {
        const last=api().list().find(p=>p.mode===(window.guideMode||'training'));
        const selected=safeSnapshot(activeProjectId)||last||api().create({name:'Стройка 1',mode:(window.guideMode||'training')});
        selectProject(projectIdOf(selected));
        if (enterE01WhenReady(activeProjectId)) return;
        if(window.__tenVisit==='F02'||(selected.attempt?.fieldVersion===1 && selected.attempt.accepted && selected.checkCompleted)){
          if(!selected.f02)api().editF02(activeProjectId,()=>{});
          selectProject(activeProjectId,'F02');
        }
        showView('workspace');
      } catch(err) {
        showView('intro');
        setStatus(err.message,true);
      }
      }
      // Existing saves, including accepted F02/E01, never get the automatic film.
      // A fresh start here is the explicit Play route; no save is created until completed/skip.
      try {
        const saved=safeSnapshot(activeProjectId)||api().list()[0];
        const replay=urlParams.get('intro')==='replay';
        if(replay){const u=new URL(location.href);u.searchParams.delete('intro');history.replaceState(history.state,'',u);}
        if((!saved||replay)&&window.GeoComplexIntro?.mount){
          currentView='intro';
          complexIntroPresentation=window.GeoComplexIntro.mount(root,{
            reducedMotion:reducedMotion||Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
            replay,
            onDone(){complexIntroPresentation=null;enterCareer();}
          });
        }else enterCareer();
      }catch(err){showView('intro');setStatus(err.message,true);}
    }

    return {
      isGuided:()=>guided,
      getGuidedProject:()=>safeSnapshot(activeProjectId),
      landGuidedStation,
      runGuidedAction,
      showView,
      openMission(code) {
        if (code === 'F02') openF02Mission();
        else { activeMission = 'F01'; syncUrl(); syncWorkspace(); }
      },
      setShift(nextShift) {
        if (!['day', 'evening', 'night'].includes(nextShift)) return;
        shift = nextShift;
        if (ws?.top.shiftB) ws.top.shiftB.textContent = SHIFT_LABELS[shift];
        if (ws?.mapCtrl) ws.mapCtrl.update({ shift });
        if (ws?.radioCtrl) ws.radioCtrl.setState({ shift });
      },
      setReducedMotion(val) {
        reducedMotion = Boolean(val);
        document.documentElement.dataset.csReduced = reducedMotion ? 'true' : 'false';
        if (ws?.mapCtrl) ws.mapCtrl.update({ reducedMotion });
      },
      setMeasuringSim: setInstrumentMeasuring,
      getWorldContext,
      beginWorldControl() {
        const c = getWorldContext();
        if (ws && c.mission === 'F01' && !c.started && !c.accepted) {
          runCore(() => api().begin(activeProjectId));
          worldUiChanged();
        }
      },
      selectWorldStation(stationId) {
        const c = getWorldContext();
        const allowed = c.mission === 'F02' ? ['S1', 'S2'] : ['K1', 'K4'];
        if (!ws || measuringSim || !c.started || c.accepted || !allowed.includes(stationId)) return;
        ws.mapCtrl.flyTo(stationId, true);
        worldUiChanged();
      },
      skipWorldFlight() { ws?.mapCtrl.skipGlide(); worldUiChanged(); },
      openActualInstrument,
      openWorldReport() { ws?.flowReport.click(); },
      openWorldProjects() {
        closeActualInstrument(false);
        showView('projects');
      },
      pushRadio(dispatch, pushOpts) {
        if (ws?.radioCtrl) ws.radioCtrl.push(dispatch, pushOpts);
      },
      getBudgetDiagnostics() {
        return {
          governor: governor ? governor.diagnostics() : null,
          assetQueue: assetQueue ? assetQueue.diagnostics() : null,
          radioCatalogLoaded: Boolean(radioCatalog),
          radioCatalogError
        };
      },
      setQualityPreference(pref) {
        if (governor) governor.setPreference(pref);
      },
      getLastFlightPlan() {
        return ws?.mapCtrl ? ws.mapCtrl.getLastFlightPlan() : null;
      },
      retryWithFail() {
        disposeWorkspace();
        currentView = 'loader';
        loader = window.GeoCareerLoader.create(root, {
          homeHref,
          resources: [{ url: artSrc, label: 'Архитектурная схема площадки' }],
          onReady({ skipIntro }) {
            showView(skipIntro ? 'projects' : 'intro');
          },
          onSkip() {
            showView('projects');
          }
        });
        loader.start({ simulateFail: true });
      },
      getRefs: () => ws,
      getActiveProjectId: () => activeProjectId
    };
  }

  window.GeoCareerShell = { mount, F01_STATIONS, F02_STATIONS };
})();
