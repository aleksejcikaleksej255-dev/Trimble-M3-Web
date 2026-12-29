/* Unified mission-page UX bridge (runs inside /play.html, /early-career/*, /later-career/*).
 * Zero hardcoded localhost ports — strictly same-origin postMessage.
 * Fixes:
 *   - Unified 3-mode behavior (training / practice / pro)
 *   - Explicit reset confirmation dialog
 *   - Clean terminology (Задание от прораба instead of Наряд)
 *   - Single-shot non-duplicate '?' help + native project-creation prompt (fixes Astra N01/N02)
 *   - Smooth acceptance notification to /career/ host
 */
(() => {
  const VARIANT_B = ['F01','F02','E01','E02','E03','F03','F04','F05','E04','E06','F06','F07','F08','U01','U02','U03','U04'];
  const params = new URLSearchParams(location.search);
  const rawMode = params.get('level') || sessionStorage.getItem('guideMode') || 'training';
  const mode = ['training', 'practice', 'pro'].includes(rawMode) ? rawMode : 'training';
  sessionStorage.setItem('guideMode', mode);
  window.guideMode = mode;
  document.documentElement.dataset.level = mode;

  const codeMatch = location.pathname.match(/\/([a-z]\d\d)(?:\.html|\/index\.html)/i);
  const pageCode = (params.get('mission') || codeMatch?.[1] || '').toUpperCase();
  window.guideMissionId = pageCode || 'F01';
  window.guideNumber = Math.max(1, VARIANT_B.indexOf(window.guideMissionId) + 1);

  // Brief non-white boot cover (removed immediately on ready, max 6s safety)
  const cover = document.createElement('div');
  cover.id = 'guideCover';
  cover.textContent = 'Загрузка задания…';
  if (document.body) document.body.append(cover);
  else document.addEventListener('DOMContentLoaded', () => document.body.append(cover), { once: true });
  window.uncover = () => { if (cover.isConnected) cover.remove(); };
  window.addEventListener('load', () => setTimeout(window.uncover, 120), { once: true });
  setTimeout(window.uncover, 6000);

  // Native project creation reminder inside mission frame (never in pro mode)
  window.guideDevice = (device, savedJobName, hint) => {
    const existing = document.getElementById('jobStep');
    if (savedJobName || mode === 'pro') {
      existing?.remove();
      return;
    }
    const anchor =
      document.querySelector('.cs-guided-instrument-objective') ||
      document.querySelector('#step') ||
      document.querySelector('#tab-journal') ||
      document.querySelector('aside');
    if (!anchor) return;
    if (!existing) {
      const box = document.createElement('details');
      box.id = 'jobStep';
      box.open = mode === 'training';
      const sum = document.createElement('summary');
      sum.textContent = 'Создайте проект в ' + device;
      const body = document.createElement('div');
      body.textContent = hint;
      box.append(sum, body);
      anchor.matches('aside,#tab-journal') ? anchor.prepend(box) : anchor.before(box);
    }
  };

  // Explicit reset confirmation guard (never silently wipe unsaved measurements)
  document.addEventListener('click', (e) => {
    const rst = e.target?.closest?.('#ecmBtnReset, [data-action="reset-mission"]');
    if (rst && !confirm('Начать эту задачу заново? Несданные измерения будут потеряны.')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  // Unified acceptance bridge helper called by patched mission modules
  window.__geolabNotifyAccepted = (missionId, nextMissionId, projectId) => {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        type: 'geolab:mission:accepted',
        missionId,
        nextMissionId: nextMissionId || null,
        projectId: projectId || params.get('careerProject') || params.get('project') || null,
        ts: Date.now(),
      }, location.origin);
      return true;
    }
    return false;
  };

  // Sync F01 / F02 genuine core acceptance directly to unified /career/ host (same-origin)
  const sentAccepted = new Set();
  window.addEventListener('career:change', (e) => {
    try {
      const pid = e.detail?.projectId || params.get('careerProject') || params.get('project');
      if (!pid || !window.GeoCareer) return;
      const p = window.GeoCareer.snapshot(pid);
      if (p?.attempt?.accepted && p.checkCompleted && !sentAccepted.has(`F01:${pid}`)) {
        sentAccepted.add(`F01:${pid}`);
        window.__geolabNotifyAccepted?.('F01', 'F02', pid);
      }
      if (p?.f02?.result && p.f02.restored && !sentAccepted.has(`F02:${pid}`)) {
        sentAccepted.add(`F02:${pid}`);
        window.__geolabNotifyAccepted?.('F02', 'E01', pid);
      }
    } catch {}
  });

  // Sync current mission code to unified parent host (same origin only!)
  let lastCode = '';
  function syncCode() {
    const m = pageCode || window.__shell?.getWorldContext?.()?.mission || 'F01';
    if (m && m !== lastCode) {
      lastCode = m;
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'geolab:mission:active', code: m, missionId: m, mode }, location.origin);
      }
    }
  }
  window.addEventListener('DOMContentLoaded', () => {
    syncCode();
    if (!pageCode) setInterval(syncCode, 700);
    // Avoid double intro flight inside /career/ (continuous-world-v2 already played the intro!)
    // and open the real instrument dialog in 1 click instead of stalling on the low tripod camera.
    if (window.parent && window.parent !== window && (pageCode === 'F01' || pageCode === 'F02')) {
      let skippedInner = false;
      let clickedToInst = false;
      let clickedOpenInst = false;
      let innerObsDone = false;
      const tryAdvanceOnce = () => {
        if (innerObsDone) return;
        const visBtns = [...document.querySelectorAll('button')].filter((b) => b.offsetWidth > 0 && !b.disabled);
        if (!skippedInner) {
          const skipBtn = visBtns.find((b) => /пропустить обл[её]т/i.test(b.textContent || ''));
          if (skipBtn) { skippedInner = true; skipBtn.click(); return; }
        }
        // Only auto-open instrument while no instrument/decision dialog is open yet
        if (document.querySelector('dialog[open]')) { innerObsDone = true; return; }
        // Wait until live 3D site adapter is fully ready so sharedOptics frozen snapshot has m3Visible / f02World.loaded!
        const ovBtn = document.querySelector('#openSiteOverview');
        if (ovBtn && ovBtn.disabled) return;
        if (pageCode === 'F02') {
          const site = window.GeoCareerSite3D;
          const ctx = window.__shell?.getWorldContext?.();
          if (!site?.ready || !site?.getF02Info?.()?.loaded || ctx?.flying) return;
        }
        // Preserve the native station transition before asking for the instrument.
        if (!clickedToInst) {
          const kBtn = visBtns.find((b) => /^(к прибору)$/i.test((b.textContent || '').trim()));
          if (kBtn) { clickedToInst = true; kBtn.click(); return; }
        }
        if (!clickedOpenInst) {
          const openBtn = visBtns.find((b) => /перейти к прибору|открыть trimble m3|открыть south dl-202/i.test((b.textContent || '').trim()));
          if (openBtn) {
            clickedOpenInst = true;
            setTimeout(() => {
              if (!innerObsDone && !document.querySelector('dialog[open]') && openBtn.isConnected && !openBtn.disabled) openBtn.click();
              clickedOpenInst=false;
            }, 900);
          }
        }
      };
      const obs = new MutationObserver(tryAdvanceOnce);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled', 'open'] });
      const iv = setInterval(tryAdvanceOnce, 350);
      const cleanup=()=>{innerObsDone=true;obs.disconnect();clearInterval(iv);clearInterval(doneTimer)};
      const doneTimer=setInterval(()=>{if(innerObsDone)cleanup()},1000);
      window.addEventListener('pagehide',cleanup,{once:true});
      tryAdvanceOnce();
    }

    // Clean any residual "Наряд" wording gently without altering inputs or data
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const updates = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.nodeValue || n.parentElement?.closest('script,style,textarea,input')) continue;
      if (n.nodeValue.includes('Наряд прораба') || n.nodeValue === 'Наряд' || n.nodeValue === 'Наряд и схема') {
        updates.push(n);
      }
    }
    for (const n of updates) {
      n.nodeValue = n.nodeValue
        .replace(/Наряд прораба/g, 'Задание от прораба')
        .replace(/Наряд и схема/g, 'Задача и схема')
        .replace(/\bНаряд\b/g, 'Задание от прораба');
    }
  });
})();
