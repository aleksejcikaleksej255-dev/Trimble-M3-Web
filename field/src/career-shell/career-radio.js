/* GeoLab · Карьера геодезиста — compact bottom walkie-talkie dispatch card.
   No portrait / talking head. Full Russian transcript works offline and muted.
   Queues incoming messages during active measurement without interrupting HUD. */
(function () {
  'use strict';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function shiftLabel(shift) {
    if (shift === 'evening') return 'Вечер';
    if (shift === 'night') return 'Ночь';
    return 'День';
  }

  function create(container, opts = {}) {
    let muted = true;
    let volume = 0.45;
    let measuring = false;
    let minimized = false;
    let mode = opts.mode || 'training';
    let current = null;
    let externalSfx = Boolean(opts.externalSfx);
    const queue = [];
    let audioCtx = null;

    function playPttClick() {
      if (externalSfx || muted || volume <= 0) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.045);
        gain.gain.setValueAtTime(volume * 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.065);
      } catch {
        // Offline / blocked audio never breaks radio text or workflow
      }
    }

    function notifyShown(dispatch, kind = 'incoming') {
      if (externalSfx) {
        if (typeof opts.onShow === 'function') opts.onShow(dispatch, kind);
      } else {
        playPttClick();
      }
    }

    function emitAudioChange(userUnmute = false) {
      if (typeof opts.onAudioChange === 'function') {
        opts.onAudioChange({ mute: muted, level: volume, userUnmute });
      }
    }

    const bar = el('aside', 'cs-radio');
    bar.setAttribute('aria-label', 'Радиосвязь со стройплощадкой');

    const top = el('div', 'cs-radio-top');
    const idGroup = el('div', 'cs-radio-id');
    const led = el('span', 'cs-radio-led');
    led.setAttribute('aria-hidden', 'true');
    const callsign = el('strong', 'cs-radio-callsign', 'ПРОРАБ-1');
    const channel = el('span', 'cs-radio-ch', 'Канал 04');
    const time = el('time', 'cs-radio-time', '08:15');
    const shiftPill = el('span', 'cs-radio-shift', 'День');
    idGroup.append(led, callsign, channel, time, shiftPill);

    const queueBtn = el('button', 'cs-radio-queue');
    queueBtn.type = 'button';
    queueBtn.hidden = true;
    queueBtn.onclick = () => openNextQueued();

    const controls = el('div', 'cs-radio-audio');
    const replayBtn = el('button', 'cs-radio-icon-btn', 'Повтор');
    replayBtn.type = 'button';
    replayBtn.setAttribute('aria-label', 'Повторить радиограмму');
    replayBtn.onclick = () => {
      if (!externalSfx) playPttClick();
      bar.classList.remove('is-pulse');
      void bar.offsetWidth;
      bar.classList.add('is-pulse');
      if (typeof opts.onReplay === 'function' && current) opts.onReplay(current);
    };

    const muteBtn = el('button', 'cs-radio-icon-btn', 'Звук выкл.');
    muteBtn.type = 'button';
    muteBtn.setAttribute('aria-pressed', 'true');
    muteBtn.onclick = () => {
      muted = !muted;
      syncAudioUi();
      emitAudioChange(!muted);
      if (!muted && !externalSfx) playPttClick();
    };

    const volInput = document.createElement('input');
    volInput.type = 'range';
    volInput.min = '0';
    volInput.max = '100';
    volInput.value = String(Math.round(volume * 100));
    volInput.className = 'cs-radio-vol';
    volInput.setAttribute('aria-label', 'Громкость рации');
    volInput.oninput = () => {
      volume = Number(volInput.value) / 100;
      if (volume === 0) muted = true;
      else if (muted) muted = false;
      syncAudioUi();
      emitAudioChange(false);
    };

    const collapseBtn = el('button', 'cs-radio-icon-btn cs-radio-collapse', 'Свернуть');
    collapseBtn.type = 'button';
    collapseBtn.setAttribute('aria-expanded', 'true');
    collapseBtn.onclick = () => {
      minimized = !minimized;
      syncCollapseUi();
    };

    controls.append(replayBtn, muteBtn, volInput, collapseBtn);
    top.append(idGroup, queueBtn, controls);

    const body = el('div', 'cs-radio-body');
    const msg = el('p', 'cs-radio-text', 'Ожидание задания по рации…');
    msg.setAttribute('aria-live', 'polite');

    const actions = el('div', 'cs-radio-actions');
    const goBtn = el('button', 'cs-btn cs-btn-primary cs-btn-compact', 'Перейти на станцию');
    goBtn.type = 'button';
    goBtn.onclick = () => {
      if (current && typeof opts.onGoStation === 'function') {
        opts.onGoStation(current.stationId, current);
      }
    };
    const briefBtn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact', 'Бриф');
    briefBtn.type = 'button';
    briefBtn.onclick = () => openBrief();
    actions.append(goBtn, briefBtn);
    body.append(msg, actions);

    // Non-blocking briefing dialog (opened only on user click)
    const dialog = el('dialog', 'cs-dialog');
    dialog.setAttribute('aria-labelledby', 'csBriefTitle');
    const dHead = el('div', 'cs-dialog-head');
    const dTitle = el('h3', 'cs-dialog-title', 'Бриф задания');
    dTitle.id = 'csBriefTitle';
    const dClose = el('button', 'cs-btn cs-btn-ghost cs-btn-compact', 'Закрыть');
    dClose.type = 'button';
    dClose.onclick = () => dialog.close();
    dHead.append(dTitle, dClose);
    const dBody = el('p', 'cs-dialog-text', '');
    const dHelpBtn = el('button', 'cs-btn cs-btn-secondary cs-btn-compact cs-dialog-help-btn', 'Подсказка по процедуре');
    dHelpBtn.type = 'button';
    dHelpBtn.hidden = true;
    const dHint = el('p', 'cs-dialog-hint', '');
    dHint.hidden = true;
    dHelpBtn.onclick = () => {
      if (mode === 'pro' || typeof opts.onRequestHelp !== 'function' || !current) return;
      const text = opts.onRequestHelp(current, mode);
      if (text) {
        dHint.textContent = text;
        dHint.hidden = false;
        dHelpBtn.hidden = true;
      }
    };
    dialog.append(dHead, dBody, dHelpBtn, dHint);

    bar.append(top, body);
    container.append(bar, dialog);

    function syncAudioUi() {
      muteBtn.setAttribute('aria-pressed', String(muted));
      muteBtn.textContent = muted ? 'Звук выкл.' : 'Звук вкл.';
    }

    function syncCollapseUi() {
      bar.classList.toggle('is-minimized', minimized);
      body.hidden = minimized;
      replayBtn.hidden = minimized;
      muteBtn.hidden = minimized;
      volInput.hidden = minimized;
      collapseBtn.setAttribute('aria-expanded', String(!minimized));
      collapseBtn.textContent = minimized ? 'Рация ▴' : 'Свернуть';
    }

    function syncQueueUi() {
      if (queue.length) {
        queueBtn.hidden = false;
        queueBtn.textContent = `+${queue.length} в очереди`;
      } else {
        queueBtn.hidden = true;
      }
    }

    function renderCurrent() {
      if (!current) return;
      callsign.textContent = current.callsign || 'ПРОРАБ-1';
      channel.textContent = 'Канал ' + (current.channel || '04');
      time.textContent = current.time || '08:15';
      shiftPill.textContent = shiftLabel(current.shift);
      msg.textContent = current.shortText || '';
      goBtn.textContent = current.stationId ? `Перейти на ${current.stationId}` : 'К станции';
      goBtn.hidden = !current.stationId;
    }

    function openBrief() {
      if (!current) return;
      dTitle.textContent = current.briefTitle || 'Радиограмма';
      dBody.textContent = current.briefBody || current.shortText || '';
      if (mode === 'pro') {
        dHint.hidden = true;
        dHint.textContent = '';
        dHelpBtn.hidden = true;
      } else if (mode === 'training' && current.trainingHint) {
        dHint.hidden = false;
        dHint.textContent = current.trainingHint;
        dHelpBtn.hidden = true;
      } else {
        dHint.hidden = true;
        dHint.textContent = '';
        dHelpBtn.hidden = !(typeof opts.onRequestHelp === 'function' && current.missionId === 'F01');
      }
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }

    function push(dispatch, pushOpts = {}) {
      if (!dispatch) return;
      if (measuring && !pushOpts.force) {
        queue.push(dispatch);
        syncQueueUi();
        return;
      }
      current = dispatch;
      renderCurrent();
      if (!pushOpts.silent) notifyShown(current, pushOpts.kind || 'incoming');
    }

    function openNextQueued() {
      if (!queue.length) return;
      current = queue.shift();
      syncQueueUi();
      renderCurrent();
      notifyShown(current, 'incoming');
    }

    function setState(next = {}) {
      if (typeof next.measuring === 'boolean') {
        measuring = next.measuring;
        bar.classList.toggle('is-compact', measuring);
        if (measuring) {
          minimized = true;
          syncCollapseUi();
        }
      }
      if (typeof next.minimized === 'boolean') {
        minimized = next.minimized;
        syncCollapseUi();
      }
      if (typeof next.externalSfx === 'boolean') {
        externalSfx = next.externalSfx;
      }
      if (typeof next.mode === 'string') mode = next.mode;
      if (typeof next.shift === 'string' && current) {
        current = { ...current, shift: next.shift };
        shiftPill.textContent = shiftLabel(next.shift);
      }
    }

    syncAudioUi();
    syncCollapseUi();
    return {
      element: bar,
      push,
      setState,
      queueCount: () => queue.length,
      drainQueue() { return queue.splice(0, queue.length); },
      resetQueue() { queue.length = 0; syncQueueUi(); },
      getAudioState: () => ({ mute: muted, level: volume }),
      openNextQueued
    };
  }

  window.GeoCareerRadio = { create };
})();
