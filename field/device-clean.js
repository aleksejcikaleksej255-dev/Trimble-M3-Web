/* Unified instrument-embed UX adapter (runs inside M3, SOUTH DL-202, FOCUS 6+, Nikon Nivo).
 *
 * Strictly preserves 100% of native firmware physics, optics, menus & calculations.
 * Provides:
 *   - Project-scoped native DB keys (`guide.db.<projectId>.<instrument>`)
 *   - Saved native job tracking (`guide.job.<projectId>.<instrument>`)
 *   - CONTEXTUAL step-by-step button highlight in `training` mode ONLY (`.guide-key`),
 *     reading the live visible LCD `aria-label` (never drops out after the first click on MENU!).
 *   - Zero key highlights in `practice` and `pro`.
 */
(() => {
  if (parent === window) return;
  const p = location.pathname.toLowerCase();
  const key = p.includes('nikon') ? 'Nikon' : p.includes('focus') ? 'FOCUS' : p.includes('south') ? 'SOUTH' : 'M3';
  const mode = sessionStorage.getItem('guideMode') || parent.guideMode || 'training';

  const hints = {
    M3: 'Откройте MENU → Проекты → Нов → F4 до экрана 3/3 → «Создать» (F2).',
    FOCUS: 'Откройте MENU → Проекты → MSR1. Введите имя до 8 символов и нажмите ENT.',
    Nikon: 'Откройте MENU → Проекты → MSR1. Введите имя до 8 символов и нажмите ENT.',
    SOUTH: 'Откройте 1.Measure → 3.Leveling, включите Auto save и задайте Job Name перед первым отсчётом.',
  };

  function getProjectId() {
    try {
      const qs = new URLSearchParams(parent.location.search);
      return qs.get('careerProject') || qs.get('project') || parent.__shell?.getWorldContext?.()?.projectId || null;
    } catch {
      return null;
    }
  }
  const jobKey = () => {
    const pid = getProjectId();
    return pid ? `guide.job.${pid}.${key}` : null;
  };

  // Always read/write guide metadata against the real persistent top/parent localStorage
  // (later-career instrument embeds may shim window.localStorage with an in-memory Map).
  const guideStore = (() => {
    try { if (top?.localStorage) return top.localStorage; } catch {}
    try { if (parent?.localStorage) return parent.localStorage; } catch {}
    return localStorage;
  })();

  window.jobCreated = (name) => {
    const jk = jobKey();
    if (jk && name) {
      guideStore.setItem(jk, String(name));
      try { localStorage.setItem(jk, String(name)); } catch {}
      try { parent.guideDevice?.(key, String(name), hints[key]); } catch {}
    }
  };
  window.guideDb = () => {
    const pid = getProjectId();
    return pid ? `guide.db.${pid}.${key}` : `station.v1.${key}`;
  };

  const style = document.createElement('style');
  style.textContent = `
    html, body { background: #0e1922 !important; }
    #nfHome, a[href*="index.html"], a[href*="focus-6plus"], a[href*="nikon-nivo"], #qbook { display: none !important; }
    .guide-key { outline: 3px solid #ffc352 !important; outline-offset: 2px !important; box-shadow: 0 0 0 5px rgba(255, 195, 82, 0.25) !important; }
  `;
  document.head.append(style);

  function readVisibleLcdText() {
    const cands = [...document.querySelectorAll('canvas[aria-label], .lcd [aria-label], .lcd canvas, .lcd, #dlLcd, #dlStatus, #nfBig')];
    return cands
      .filter((el) => el.offsetWidth > 0 && el.offsetHeight > 0)
      .map((el) => (el.getAttribute?.('aria-label') || el.textContent || '').trim())
      .filter((t) => t && t !== 'Выключено')
      .join(' ');
  }

  function nextM3Highlight(jobSaved) {
    const txt = readVisibleLcdText();
    if (!jobSaved) {
      if (txt.includes('3/3') || txt.includes('Создать') || txt.includes('Ед. давл.') || txt.includes('Масшт.') || txt.includes('крив. и реф.') || txt.includes('ур. моря')) return { keys: ['F2', 'F3'], selectors: [] };
      if (txt.includes('Новый прт') || txt.includes('1/3') || txt.includes('2/3')) return { keys: ['F4'], selectors: [] };
      if (txt.includes('Проекты') && txt.includes('Нов')) return { keys: ['1'], selectors: [] };
      if (txt.includes('МЕНЮ') && txt.includes('Проекты')) return { keys: ['1'], selectors: [] };
      return { keys: ['MENU'], selectors: [] };
    }
    if (txt.includes('Зап. теку') || txt.includes('Запись текущ') || txt.includes('настроек')) {
      return { keys: ['F4'], selectors: [] };
    }
    const obsText = (document.getElementById('observation')?.textContent || '').toLowerCase();
    if (obsText.includes('размыто') || obsText.includes('фокус')) {
      return { keys: [], selectors: ['#qfocus'] };
    }
    return { keys: ['MEAS/ENT'], selectors: ['#qmeas'] };
  }

  function nextSouthHighlight(jobSaved) {
    const read = (document.getElementById('dlReading')?.textContent || '').trim().toLowerCase();
    const title = (document.getElementById('dlTitle')?.textContent || '').trim().toLowerCase();
    const txt = (read + ' ' + title).trim();
    if(new URLSearchParams(location.search).get('career')==='F02' && title==='bs gh')return {dlKeys:[],selectors:[]};
    const fire = document.getElementById('dlFire');
    if (!txt || txt.includes('выключ')) {
      return { dlKeys: [], selectors: ['#dlFire'] };
    }
    if (title.includes('результат') || txt.includes('press ent') || txt.includes('relocate') || txt.includes('continue') || txt.includes('auto save') && read.includes('1.auto save')) {
      return { dlKeys: ['ENT'], selectors: [] };
    }
    if (txt.includes('run complete')) return { dlKeys: ['ESC'], selectors: [] };
    if (txt.includes('press meas') || title.includes('нивелирование')) return { dlKeys: [], selectors: ['#dlFire'] };
    if (txt.includes('job name') || txt.includes('bs gh')) return { dlKeys: ['ENT'], selectors: [] };
    if (txt.includes('3.leveling') || txt.includes('5.file output') || txt.includes('3.lvmeasdata') || txt.includes('l1') || txt.includes('l2')) {
      return { dlKeys: ['ENT'], selectors: [] };
    }
    if (txt.includes('1.measure mode') || txt.includes('2.stake out')) return { dlKeys: ['8'], selectors: [] };
    if (txt.includes('1.input pn') || txt.includes('2.search') || txt.includes('3.delete') || txt.includes('4.check') || txt.includes('1.stdmeas') || txt.includes('2.stdmeas')) {
      return { dlKeys: ['8'], selectors: [] };
    }
    if (txt.includes('4.data manage')) return { dlKeys: ['ENT'], selectors: [] };
    if (txt.includes('1.measure')) {
      return { dlKeys: [jobSaved ? '8' : 'ENT'], selectors: [] };
    }
    if (txt.includes('2.adjust') || txt.includes('3.set')) return { dlKeys: [jobSaved ? '8' : '3'], selectors: [] };
    return { dlKeys: ['MENU'], selectors: [] };
  }

  function nextFocusHighlight(jobSaved) {
    const txt = readVisibleLcdText().toLowerCase();
    if (txt.includes('выключ') || !txt) return { keys: ['PWR'], selectors: [] };
    if (!jobSaved) {
      if (txt.includes('меню') && txt.includes('проекты')) return { keys: ['1'], selectors: [] };
      if (txt.includes('проекты') && txt.includes('созд')) return { keys: ['MSR1'], selectors: [] };
      if (txt.includes('созд. проект') || txt.includes('парам. проекта') || txt.includes('имя')) return { keys: ['REC/ENT'], selectors: [] };
      return { keys: ['MENU'], selectors: [] };
    }
    if (txt.includes('эксп.проект') || txt.includes('имп.проект') || txt.includes('формат usb')) {
      return { keys: ['5', '6'], selectors: [] };
    }
    if (txt.includes('меню') && txt.includes('проекты')) return { keys: ['9'], selectors: [] };
    let wantNp = false;
    try {
      const badge = (parent.document.querySelector('.ecm-badge')?.textContent || '').toUpperCase();
      const bodyTxt = parent.document.body?.innerText || '';
      if (/\b(E03|F04|F05|U01)\b/.test(badge) || /режим эдм:\s*msr1/i.test(bodyTxt)) wantNp = false;
      else if (/\b(E01|E02|F03)\b/.test(badge) || /режим эдм:\s*msr2/i.test(bodyTxt)) wantNp = true;
      else wantNp = /msr2|безотраж/i.test(bodyTxt);
    } catch {}
    return { keys: [wantNp ? 'MSR2' : 'MSR1'], selectors: [] };
  }

  let prevHighlighted = [];
  function clearHighlights() {
    for (const el of prevHighlighted) el?.classList.remove('guide-key');
    prevHighlighted = [];
  }

  function tickGuide() {
    const jk = jobKey();
    let job = jk ? (guideStore.getItem(jk) || localStorage.getItem(jk)) : null;
    if (!job && (key === 'FOCUS' || key === 'Nikon')) {
      // UX-09: Do NOT auto-populate from default E01_FIELD/E02_FIELD on a fresh project.
      // Preserve existing in-progress saves: accept only if native DB already holds a
      // user-created job OR persisted SS/SO/CP observations.
      try {
        const dbKey = window.guideDb?.() || '';
        const dbRaw = guideStore.getItem(dbKey) || localStorage.getItem(dbKey);
        const dbObj = dbRaw ? JSON.parse(dbRaw) : null;
        const jobs = Array.isArray(dbObj?.jobs) ? dbObj.jobs : [];
        const userJob = jobs.find((j) => j?.name && !/^(TRAIN|E01_FIELD|E02_FIELD)$/i.test(j.name));
        const obsJob = jobs.find((j) => /^(E01_FIELD|E02_FIELD)$/i.test(j?.name || '') &&
          Array.isArray(j.raw) && j.raw.some((r) => ['SS', 'SO', 'CP'].includes(r?.type)));
        const existing = userJob?.name || obsJob?.name || null;
        if (existing) {
          job = String(existing).toUpperCase();
          if (jk) guideStore.setItem(jk, job);
        }
      } catch {}
    }
    try { parent.guideDevice?.(key, job, hints[key]); } catch {}

    clearHighlights();
    if (mode !== 'training') return;

    const scope = document.querySelector('#nf[open],#dlPanel[open]') || document;
    let plan = { keys: [], dlKeys: [], selectors: [] };
    if (key === 'M3') plan = nextM3Highlight(Boolean(job));
    else if (key === 'SOUTH') plan = nextSouthHighlight(Boolean(job));
    else plan = nextFocusHighlight(Boolean(job));

    for (const sel of plan.selectors || []) {
      const el = document.querySelector(sel);
      if (el && el.offsetWidth > 0) {
        el.classList.add('guide-key');
        prevHighlighted.push(el);
      }
    }
    for (const pref of plan.keys || []) {
      const btn = [...scope.querySelectorAll('[data-key]')].find(
        (b) => (b.dataset.key || '').toUpperCase() === pref.toUpperCase() && b.offsetWidth > 0
      ) || [...scope.querySelectorAll('[data-key]')].find(
        (b) => (b.dataset.key || '').toUpperCase().startsWith(pref.toUpperCase()) && b.offsetWidth > 0
      );
      if (btn) {
        btn.classList.add('guide-key');
        prevHighlighted.push(btn);
      }
    }
    for (const pref of plan.dlKeys || []) {
      const btn = [...scope.querySelectorAll('[data-dlkey]')].find(
        (b) => (b.dataset.dlkey || '').toUpperCase() === pref.toUpperCase() && b.offsetWidth > 0
      );
      if (btn) {
        btn.classList.add('guide-key');
        prevHighlighted.push(btn);
      }
    }
  }
  tickGuide();
  setInterval(tickGuide, 350);
})();
