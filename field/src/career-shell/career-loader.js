/* GeoLab · Карьера геодезиста — honest first-screen resource loader.
   Tracks real streamed bytes when Content-Length is known, otherwise switches
   to an indeterminate progress bar with real stage names (never fake 99%). */
(function () {
  'use strict';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatKb(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 КБ';
    if (bytes < 1024) return bytes + ' Б';
    return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0).replace('.', ',') + ' КБ';
  }

  function waitForCareerApi(timeoutMs) {
    if (window.GeoCareer) return Promise.resolve(window.GeoCareer);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        window.removeEventListener('career:ready', onReady);
        reject(new Error('Ядро GeoCareer не ответило в отведённое время.'));
      }, timeoutMs);
      function onReady() {
        clearTimeout(timer);
        window.removeEventListener('career:ready', onReady);
        resolve(window.GeoCareer);
      }
      window.addEventListener('career:ready', onReady);
    });
  }

  async function streamResource(res, onProgress, simulateFail, signal) {
    if (simulateFail) {
      await new Promise(r => setTimeout(r, 220));
      throw new Error('Имитация обрыва сети при загрузке обязательного ресурса площадки.');
    }
    const resp = await fetch(res.url, { cache: 'no-cache', signal });
    if (!resp.ok) {
      throw new Error(`Не удалось загрузить «${res.label}» (HTTP ${resp.status}).`);
    }
    const rawLen = resp.headers.get('Content-Length');
    const known = rawLen != null && /^\d+$/.test(rawLen) && Number(rawLen) > 0 ? Number(rawLen) : 0;

    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      let loaded = 0;
      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          loaded += value.byteLength;
          chunks.push(value);
          onProgress(loaded, known);
        }
      }
      return { loaded, total: known || loaded, hasKnownTotal: known > 0, chunks };
    }
    const buf = await resp.arrayBuffer();
    onProgress(buf.byteLength, known || 0);
    return { loaded: buf.byteLength, total: known || buf.byteLength, hasKnownTotal: known > 0 };
  }

  function create(container, opts = {}) {
    const homeHref = opts.homeHref || 'index.html';
    const resources = Array.isArray(opts.resources) && opts.resources.length
      ? opts.resources
      : [{ url: 'career-illustration.svg', label: 'Архитектурная схема площадки' }];

    const wrap = el('section', 'cs-loader');
    wrap.setAttribute('aria-label', 'Загрузка режима «Карьера геодезиста»');

    const card = el('div', 'cs-loader-card');
    const badge = el('div', 'cs-loader-badge', 'GeoLab · Карьера геодезиста');
    const heading = el('h1', 'cs-loader-title', 'Подготовка первого экрана');
    const stageText = el('p', 'cs-loader-stage', 'Проверка необходимых ресурсов…');
    stageText.setAttribute('aria-live', 'polite');

    const barWrap = el('div', 'cs-loader-bar-wrap');
    const bar = el('div', 'cs-loader-bar');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Прогресс загрузки ресурсов');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    const fill = el('div', 'cs-loader-fill');
    bar.append(fill);

    const bytesRow = el('div', 'cs-loader-meta');
    const bytesLabel = el('span', 'cs-loader-bytes', 'Определение размера…');
    const percentLabel = el('span', 'cs-loader-pct', '');
    bytesRow.append(bytesLabel, percentLabel);
    barWrap.append(bar, bytesRow);

    const checklist = el('ul', 'cs-loader-steps');
    const stepNodes = resources.map(r => {
      const li = el('li', 'cs-loader-step');
      li.dataset.state = 'wait';
      li.append(el('span', 'cs-step-dot'), el('span', 'cs-step-name', r.label), el('span', 'cs-step-size', '—'));
      checklist.append(li);
      return li;
    });
    const apiStep = el('li', 'cs-loader-step');
    apiStep.dataset.state = 'wait';
    apiStep.append(el('span', 'cs-step-dot'), el('span', 'cs-step-name', 'Инициализация ядра GeoCareer'), el('span', 'cs-step-size', '—'));
    checklist.append(apiStep);

    const note = el('p', 'cs-loader-note', 'Загружаются только данные первого экрана. Тяжёлые 3D-сцены и звук подгружаются позже по мере необходимости.');

    const errorBox = el('div', 'cs-loader-error');
    errorBox.hidden = true;
    errorBox.setAttribute('role', 'alert');
    const errorMsg = el('p', 'cs-loader-error-msg', '');
    errorBox.append(errorMsg);

    const actions = el('div', 'cs-loader-actions');
    const retryBtn = el('button', 'cs-btn cs-btn-primary', 'Повторить загрузку');
    retryBtn.type = 'button';
    retryBtn.hidden = true;

    const skipBtn = el('button', 'cs-btn cs-btn-secondary', 'Пропустить вступление → к проектам');
    skipBtn.type = 'button';

    const backLink = !opts.isolated ? el('a', 'cs-btn cs-btn-ghost', 'Вернуться в GeoLab') : null;
    if (backLink) backLink.href = homeHref;

    actions.append(retryBtn, skipBtn);
    if (backLink) actions.append(backLink);
    card.append(badge, heading, stageText, barWrap, checklist, note, errorBox, actions);
    wrap.append(card);
    container.replaceChildren(wrap);

    let failed = false;
    let ready = false;
    let skipRequested = false;
    let activeHandle = null;

    function setIndeterminate(on) {
      bar.classList.toggle('is-indeterminate', on);
      if (on) {
        bar.removeAttribute('aria-valuenow');
        percentLabel.textContent = 'ожидание';
      }
    }

    function cancel() {
      if (activeHandle) {
        activeHandle.cancel();
        activeHandle = null;
      }
    }

    async function run(runOpts = {}) {
      const simulateFail = Boolean(runOpts.simulateFail);
      const assetQueue = opts.assetQueue || null;
      failed = false;
      ready = false;
      errorBox.hidden = true;
      retryBtn.hidden = true;
      skipBtn.hidden = false;
      heading.textContent = 'Подготовка первого экрана';
      stageText.textContent = 'Проверка обязательных ресурсов…';
      bytesLabel.textContent = 'Подсчёт переданных байтов…';
      percentLabel.textContent = '';
      fill.style.width = '0%';
      setIndeterminate(true);

      stepNodes.forEach(li => {
        li.dataset.state = 'wait';
        li.lastChild.textContent = '—';
      });
      apiStep.dataset.state = 'wait';
      apiStep.lastChild.textContent = '—';

      let totalLoaded = 0;
      let totalExpected = 0;
      let allKnown = true;

      try {
        for (let i = 0; i < resources.length; i++) {
          const r = resources[i];
          const li = stepNodes[i];
          li.dataset.state = 'active';
          stageText.textContent = `Загрузка: ${r.label}…`;

          let fileKnown = 0;
          let fileLoaded = 0;
          const onProgress = (loaded, expected) => {
            fileLoaded = loaded;
            fileKnown = expected;
            const currentLoaded = totalLoaded + fileLoaded;
            if (fileKnown > 0 && allKnown) {
              const denom = totalExpected + fileKnown;
              const pct = Math.min(99, Math.round((currentLoaded / denom) * 100));
              setIndeterminate(false);
              bar.setAttribute('aria-valuenow', String(pct));
              fill.style.width = pct + '%';
              bytesLabel.textContent = `Передано: ${formatKb(currentLoaded)} из ${formatKb(denom)}`;
              percentLabel.textContent = pct + '%';
            } else {
              setIndeterminate(true);
              bytesLabel.textContent = `Передано: ${formatKb(currentLoaded)} (общий размер неизвестен)`;
            }
          };

          let result;
          if (assetQueue && typeof assetQueue.request === 'function' && !(simulateFail && i === 0)) {
            activeHandle = assetQueue.request({
              key: 'loader:' + r.url,
              kind: 'required',
              load: ({ signal, report }) => streamResource(
                r,
                (loaded, expected) => {
                  if (expected > 0 && expected >= loaded) report(loaded, expected);
                  else report(loaded, null);
                  onProgress(loaded, expected);
                },
                false,
                signal
              )
            });
            result = await activeHandle.promise;
            activeHandle = null;
          } else {
            result = await streamResource(r, onProgress, simulateFail && i === 0);
          }

          totalLoaded += result.loaded;
          if (result.hasKnownTotal) {
            totalExpected += result.total;
          } else {
            allKnown = false;
          }
          li.dataset.state = 'done';
          li.lastChild.textContent = formatKb(result.loaded);
        }

        // Wait for Astra's window.GeoCareer (never declare "Готово" before core responds)
        apiStep.dataset.state = 'active';
        stageText.textContent = 'Проверка контракта window.GeoCareer…';
        await waitForCareerApi(opts.apiTimeoutMs || 6000);
        apiStep.dataset.state = 'done';
        apiStep.lastChild.textContent = window.GeoCareer.isMock ? 'preview' : 'ok';

        ready = true;
        setIndeterminate(false);
        bar.setAttribute('aria-valuenow', '100');
        fill.style.width = '100%';
        bytesLabel.textContent = `Передано: ${formatKb(totalLoaded)}`;
        percentLabel.textContent = '100%';
        stageText.textContent = 'Первый экран готов.';

        if (typeof opts.onReady === 'function') {
          opts.onReady({
            bytesTransferred: totalLoaded,
            hasKnownTotal: allKnown,
            skipIntro: skipRequested
          });
        }
      } catch (err) {
        failed = true;
        setIndeterminate(false);
        bar.classList.add('is-error');
        fill.style.width = '0%';
        percentLabel.textContent = 'ошибка';
        heading.textContent = 'Не удалось загрузить экран';
        stageText.textContent = 'Состояние проектов не изменено. Можно повторить попытку или вернуться в меню.';
        errorMsg.textContent = err && err.message ? err.message : 'Сбой загрузки ресурсов.';
        errorBox.hidden = false;
        retryBtn.hidden = false;
        skipBtn.hidden = true;
        const active = checklist.querySelector('[data-state="active"]');
        if (active) {
          active.dataset.state = 'error';
          active.lastChild.textContent = 'сбой';
        }
      }
    }

    retryBtn.onclick = () => {
      bar.classList.remove('is-error');
      run({ simulateFail: false });
    };

    skipBtn.onclick = () => {
      skipRequested = true;
      if (ready && typeof opts.onSkip === 'function') {
        opts.onSkip();
      } else if (!failed) {
        stageText.textContent = 'После проверки ядра откроется экран «Проекты карьеры»…';
        skipBtn.textContent = 'Вступление будет пропущено';
        skipBtn.disabled = true;
      } else if (typeof opts.onSkip === 'function') {
        // Do not fake readiness on failure — tell user to retry or exit.
        errorMsg.textContent = 'Сначала повторите загрузку обязательных ресурсов или вернитесь в GeoLab.';
      }
    };

    return {
      element: wrap,
      start: run,
      cancel,
      isReady: () => ready,
      isFailed: () => failed
    };
  }

  window.GeoCareerLoader = { create };
})();
