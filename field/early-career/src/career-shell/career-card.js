/* GeoLab · Карьера геодезиста — standalone main menu entry card.
   Reads optional active project summary from window.GeoCareer (never writes progress). */
(function () {
  'use strict';

  function createEl(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function readResume() {
    try {
      const api = window.GeoCareer;
      if (!api || typeof api.list !== 'function') return null;
      const list = api.list();
      if (!Array.isArray(list) || !list.length) return null;
      const sorted = [...list].sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));
      return sorted[0];
    } catch {
      return null;
    }
  }

  function mount(container, opts = {}) {
    const target = typeof container === 'string' ? document.querySelector(container) : container;
    if (!target) return null;

    const href = opts.href || 'career.html';
    const artSrc = opts.artSrc || 'career-illustration.svg';
    const existing = target.querySelector('[data-career-card]');
    if (existing) existing.remove();

    const card = createEl('article', 'cs-card');
    card.dataset.careerCard = '1';
    card.setAttribute('aria-labelledby', 'csCardTitle');

    const copy = createEl('div', 'cs-card-copy');
    const eyebrow = createEl('div', 'cs-card-eyebrow', 'Сюжетный режим · 50 миссий');
    const title = createEl('h3', 'cs-card-title', 'Карьера геодезиста');
    title.id = 'csCardTitle';
    const desc = createEl(
      'p',
      'cs-card-desc',
      'Стройплощадка 30-этажной башни: начните с 5-го этажа, принимайте задания по рации, выбирайте открытые станции и работайте на всех четырёх приборах GeoLab.'
    );

    const meta = createEl('div', 'cs-card-meta');
    meta.append(
      createEl('span', 'cs-card-pill', '5 → 30 этажей'),
      createEl('span', 'cs-card-pill', '4 прибора'),
      createEl('span', 'cs-card-pill', 'Обучение · Практика · Профи')
    );

    const resumePill = createEl('span', 'cs-card-pill cs-pill-resume');
    resumePill.hidden = true;
    meta.append(resumePill);

    const actions = createEl('div', 'cs-card-actions');
    const cta = createEl('a', 'cs-card-cta');
    cta.href = href;
    cta.append(document.createTextNode('Открыть карьеру'));
    cta.insertAdjacentHTML(
      'beforeend',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
    );

    const note = createEl('span', 'cs-card-note', 'Отдельный маршрут · приборы и каталог не меняются');
    actions.append(cta, note);
    copy.append(eyebrow, title, desc, meta, actions);

    const fig = createEl('figure', 'cs-card-art');
    const img = createEl('img');
    img.src = artSrc;
    img.alt = 'Архитектурный разрез строящейся 30-этажной башни с 5 готовыми этажами, кранами и проектной сеткой';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = 640;
    img.height = 380;
    fig.append(img);

    card.append(copy, fig);
    target.append(card);

    function syncResume() {
      const latest = readResume();
      if (!latest) {
        resumePill.hidden = true;
        cta.firstChild.textContent = 'Открыть карьеру';
        return;
      }
      const id = latest.projectId ?? latest.id;
      const parts = [`Проект «${latest.name}»`];
      if (Number.isFinite(latest.floorsBuilt)) parts.push(`${latest.floorsBuilt}/30 эт.`);
      if (Number.isFinite(latest.missionsDone)) parts.push(`${latest.missionsDone}/50`);
      else if (latest.checkCompleted) parts.push('F01: контроль K3 принят');
      else if (latest.missionId) parts.push(latest.missionId);
      resumePill.textContent = parts.join(' · ');
      resumePill.hidden = false;
      cta.href = id ? `${href}${href.includes('?') ? '&' : '?'}project=${encodeURIComponent(id)}` : href;
      cta.firstChild.textContent = 'Продолжить карьеру';
    }

    syncResume();
    window.addEventListener('career:ready', syncResume);
    window.addEventListener('career:change', syncResume);

    return { element: card, refresh: syncResume };
  }

  window.GeoCareerCard = { mount };
})();
