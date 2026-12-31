/* Unified GeoLab Career wrapper for №18 F09 (SOUTH DL-202 + FOCUS 6+).
 *
 * Reuses Astra's pinned native1821 engines (openField, capture, setupEvent,
 * applyF09, solveF09) without rewriting field logic or bypassing native DBs.
 * Writes the genuine career receipt to GeoCareer.acceptLate(projectId, 'F09', ...)
 * and notifies the single-origin host shell via __geolabNotifyAccepted('F09', 'F10', projectId).
 */
import { previousEntry } from './report-retry.mjs';
import { openField } from './session.mjs';
import { capture, setupEvent } from './capture.mjs';
import { applyF09, solveF09 } from './15-18/f09-engine.mjs';
import { validateCompletedF08 } from './15-18/f08-engine.mjs';
import { validateCompletedU04 } from './11-14/missions.mjs';
import { nativeLevelSetup } from './15-18/level-native-contract.mjs';
import { nativePolarSetup } from './15-18/polar-native-contract.mjs';
import { LAYOUT } from './15-18/layout-data.mjs';

const F09_CARD = Object.freeze({
  id: 'F09',
  ordinal: 18,
  sha256: '1e2a70c60630e9998d4a619f844f38ef8c56e9a316a240c7a12385cae3f2e47b',
});

const titleEl = document.getElementById('n18Title');
const statusEl = document.getElementById('n18Status');
const controlsEl = document.getElementById('n18Controls');
const frame = document.getElementById('n18Frame');
const origin = location.origin;

const params = new URLSearchParams(location.search);
const projectId = params.get('careerProject') || '';
const mode = ['training', 'practice', 'pro'].includes(params.get('level'))
  ? params.get('level')
  : (sessionStorage.getItem('guideMode') || 'training');

function setStatus(text, tone = '') {
  statusEl.textContent = text || '';
  if (tone) statusEl.dataset.tone = tone;
  else delete statusEl.dataset.tone;
}

function addButton(label, fn, { next = false, ghost = false } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (next && mode === 'training') b.dataset.nextStep = 'true';
  if (ghost) b.className = 'n18-ghost';
  b.onclick = fn;
  controlsEl.append(b);
  return b;
}

function clearControls() {
  controlsEl.replaceChildren();
}

async function waitForCareerReady() {
  if (window.GeoCareer) return window.GeoCareer;
  await new Promise((resolve) => window.addEventListener('career:ready', resolve, { once: true }));
  return window.GeoCareer;
}

async function boot() {
  const api = await waitForCareerReady();
  if (!projectId) throw new Error('Не указан активный проект карьеры.');
  const p = api.snapshot(projectId);
  if (!(await api.canEnterLate(projectId, 'F09'))) {
    throw new Error('Сначала примите все предыдущие этапы до №17 U04.');
  }
  const u04 = p.lateReceipts?.U04;
  const f08 = p.lateReceipts?.F08;
  const jobId = f08?.journal?.context?.service?.jobId;
  if (
    !u04 || u04.missionId !== 'U04' || u04.projectId !== projectId || u04.storageScope !== 'career' || !validateCompletedU04(u04.journal) ||
    !f08 || f08.missionId !== 'F08' || f08.projectId !== projectId || f08.storageScope !== 'career' || !validateCompletedF08(f08.journal) ||
    !jobId
  ) {
    throw new Error('Нужны принятые U04 и F08 этого же проекта.');
  }

  const field = openField({
    projectId,
    jobId,
    prior: f08,
    catalog: { order: [F09_CARD] },
    missionId: 'F09',
    frameWindow: frame.contentWindow,
    verifyPrior: (x) => x === f08,
  });

  const scopeRaw = JSON.stringify([projectId, jobId, 'F09']);
  const scopeEnc = encodeURIComponent(scopeRaw);

  const readRecords = (kind) => {
    const j = JSON.parse(localStorage.getItem(`native1821.${kind}.${scopeRaw}`) || 'null');
    return (kind === 'south' ? j?.rows : j?.jobs?.flatMap((x) => x.raw)) || [];
  };

  function checkMemory() {
    const south = readRecords('south');
    const focus = readRecords('focus');
    const seen = new Set();
    for (const { type, row } of field.state.events) {
      if (type !== 'height-shot' && type !== 'shot') continue;
      const dl = type === 'height-shot';
      const found = (dl ? south : focus).filter((x) => (
        x.projectId === projectId &&
        x.jobId === jobId &&
        x.missionId === 'F09' &&
        x.epoch === row.epoch &&
        x.pointId === (dl ? row.pointId : row.targetId) &&
        (dl
          ? x.captureId === row.captureId && x.strip && x.role === row.role && x.revision === row.revision && x.r === row.rod && x.d === row.dist
          : x.stationId === row.stationId && x.revision === row.stationRevision && x.haDeg === row.haDeg && x.zenithDeg === row.zenithDeg && x.rawDistance === row.rawSD)
      ));
      if (found.length !== 1 || !found[0].captureId || seen.has(found[0].captureId)) {
        throw new Error('Память прибора расходится с журналом. Нужна проверка проекта.');
      }
      seen.add(found[0].captureId);
    }
  }

  checkMemory();
  const assets = await (await fetch('/native1821/F09.json')).json();
  const say = (d) => frame.contentWindow.postMessage(d, origin);
  let handle = null;
  let attempt = 0;

  window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || e.origin !== origin) return;
    try { handle?.(e); } catch (err) { setStatus(err.message, 'err'); }
  });

  async function finalizeReceipt() {
    checkMemory();
    const rawReceipt = field.receipt((r) => (
      r.projectId === projectId &&
      r.jobId === jobId &&
      r.missionId === 'F09' &&
      JSON.stringify(r.journal.events) === JSON.stringify(field.state.events) &&
      r.journal.context.f08.projectId === projectId
    ));
    if (!rawReceipt) {
      setStatus('Проверьте журнал F09.', 'err');
      return false;
    }
    const careerReceipt = { ...rawReceipt, storageScope: 'career' };
    await api.acceptLate(projectId, 'F09', careerReceipt);
    const snap = api.snapshot(projectId);
    if (snap.lateReceipts?.F09?.missionId !== 'F09') {
      setStatus('Квитанция F09 не сохранена.', 'err');
      return false;
    }
    setStatus('Задание принято. Переход к №19 F10…', 'ok');
    const notify = window.__geolabNotifyAccepted || ((mid, next, pid) => {
      try {
        window.parent?.postMessage({ type: 'geolab:mission:accepted', missionId: mid, nextMissionId: next, projectId: pid }, origin);
        return true;
      } catch { return false; }
    });
    notify('F09', 'F10', projectId);
    return true;
  }

  function action(e) {
    if (e.type === 'submit') checkMemory();
    const r = field.controls(e);
    if (!r.ok) {
      setStatus(r.reason, 'err');
      return;
    }
    if (e.type === 'submit' && field.state.passed) {
      finalizeReceipt().catch((err) => setStatus(err.message, 'err'));
    }
    draw();
  }

  function draw() {
    const s = field.state;
    // The old native panel may remain visible behind a catalogue or report.
    // It must not receive keys/pointer input for a stale setup or ticket.
    frame.inert = true;
    handle = null;
    clearControls();
    setStatus('');

    if (s.passed) {
      titleEl.textContent = 'Станция S закреплена и проверена';
      frame.src = 'about:blank';
      setStatus('Задание №18 F09 принято.', 'ok');
      addButton('Продолжить к №19 F10', () => {
        finalizeReceipt().catch((err) => setStatus(err.message, 'err'));
      }, { next: true });
      return;
    }

    if (s.phase === 'catalog') {
      titleEl.textContent = 'Выберите ревизию каталога опор';
      if (mode === 'training') setStatus('Выберите актуальную ревизию каталога для засечки.');
      if (mode === 'practice') addButton('Подсказка', () => setStatus('Проверьте дату и статус ревизии каталога опор — старая даёт ошибку на W4.'), { ghost: true });
      for (const revisionId of [LAYOUT.F09.verifiedRevision, LAYOUT.F09.wrongRevision]) {
        addButton(revisionId, () => action({ type: 'catalog', revisionId }), { next: revisionId === LAYOUT.F09.verifiedRevision });
      }
      return;
    }

    if (s.phase === 'solve') {
      titleEl.textContent = 'Засечка станции S по трём маркам';
      addButton('Рассчитать', () => action({ type: 'solve', method: 'native-resection' }), { next: true });
      return;
    }

    if (s.phase === 'report') {
      const q = solveF09(s.rows, s.catalog);
      titleEl.textContent = `Контроль W4 · ${Number((q.independent.hdErrorM * 1000).toFixed(1))} мм`;
      if (!q.passesIndependent) {
        setStatus('Невязка по W4 превышает допуск — отклоните неверную ревизию.', 'err');
        addButton('Отклонить ревизию', () => action({ type: 'reject-revision', decision: 'reject-revision' }), { next: true });
        return;
      }
      const form = document.createElement('form');
      const labels = {
        X: 'X, м',
        Y: 'Y, м',
        orientationDeg: 'Ориент., °',
        W4HD: 'W4 ГП, м',
        W4Az: 'W4 аз., °',
        heightH: 'H, м',
      };
      for (const [key, label] of Object.entries(labels)) {
        const l = document.createElement('label');
        const i = document.createElement('input');
        l.textContent = label;
        i.name = key;
        i.inputMode = 'decimal';
        i.value = previousEntry(s, key);
        i.required = true;
        l.append(i);
        form.append(l);
      }
      form.onsubmit = (ev) => {
        ev.preventDefault();
        action({
          type: 'submit',
          submission: { ...Object.fromEntries(new FormData(form)), controlPoint: 'W4', verdict: 'accept' },
        });
      };
      controlsEl.append(form);
      addButton('Сдать', () => form.requestSubmit(), { next: true });
      if (s.grade) setStatus(s.grade.summary, 'err');
      addButton('Мои результаты', () => {
        setStatus([q.X, q.Y, q.orientation, q.independent.observedHD, q.independent.observedAz, s.height]
          .map((n, i) => ['X', 'Y', 'Ориент.', 'ГП', 'Аз.', 'H'][i] + ' ' + n.toFixed(5))
          .join(' · '));
      }, { ghost: true });
      return;
    }

    const dl = s.phase.startsWith('height');
    const block = s.phase.startsWith('blocked');
    const setup = s.phase.endsWith('setup');
    const role = s.heightRows.length ? 'FS' : 'BS';
    const target = dl ? (role === 'BS' ? 'RB-L' : 'S-height') : (block ? 'W4' : ['W1', 'W2', 'W3', 'W4'][s.rows.length]);
    const stationId = dl ? 'L-F09' : (block ? 'S0' : 'S');
    const revision = s.revision + Number(setup);
    const epoch = dl ? 'F09-height' : 'F09-evening-1';
    const cfg = dl
      ? nativeLevelSetup(epoch, stationId, target, role, revision, epoch, mode === 'training' ? 'training' : 'control')
      : nativePolarSetup('F09', stationId, revision, 0);
    if (dl) delete cfg.physicalStage;

    titleEl.textContent = `${dl ? 'SOUTH' : 'FOCUS'} ${stationId} → ${target}`;
    const helpText = dl
      ? 'Наведите на штрихкод рейки, настройте фокус и нажмите MEAS.'
      : (block
        ? 'Проверьте видимость W4 через пролёт кнопкой MSR1.'
        : 'Наведите перекрестие на центр отражателя и нажмите MSR1.');
    if (mode === 'practice') addButton('Подсказка', () => setStatus(helpText), { ghost: true });

    const dbKey = `native1821.${dl ? 'south' : 'focus'}.${scopeRaw}`;
    const rows = () => {
      const j = JSON.parse(localStorage.getItem(dbKey) || 'null');
      return (dl ? j?.rows : j?.jobs?.flatMap((x) => x.raw)) || [];
    };

    let active = null;
    let held = null;
    let ready = false;
    let loaded = false;
    let retry = false;

    function issue(type) {
      active = {
        ...field.arm(),
        type,
        stationId,
        revision,
        epoch,
        orientationDeg: 0,
        target,
        role: dl ? role : undefined,
        geometrySHA256: cfg.geometrySHA256,
        physicalStaff: dl,
      };
      say({ ...active, cfg });
    }
    function arm() { issue('arm'); }
    function fail(reason) {
      held = null;
      setStatus(reason, 'err');
      addButton('Повторить', draw);
    }

    handle = (e) => {
      const d = e.data;
      if (!d) return;
      if (d.type === 'frame-module') loaded = true;
      if (d.type === (dl ? 'dl:ready' : 'ec:ready')) ready = true;
      if (!active && loaded && ready) {
        issue('prepare');
        if (!dl) {
          say({
            type: 'ec:init',
            missionId: 'F09',
            stationId,
            setupRevision: revision,
            epoch,
            stationENU: cfg.axisWorld,
            orientationDeg: 0,
            geometrySHA256: cfg.geometrySHA256,
            originENU: [74, 81, 0],
            datumH0: 100,
            defaultAz: 0,
            defaultElev: 0,
            assets,
          });
        }
        return;
      }
      if (['rejected', 'ec:shot-rejected'].includes(d.type)) {
        setStatus(d.reason, 'err');
        return;
      }
      if (!active || active.ticket !== d.ticket) return;
      if (d.type === 'armed') {
        frame.inert = false;
        if (retry) return;
        setStatus(mode === 'training' ? helpText : 'Прибор готов');
        return;
      }
      if (d.type === 'native-setup' && active.type === 'prepare') {
        const a = setupEvent({ ...s, revision: revision - 1 }, d.ack);
        if (
          !a || d.ack.stationId !== stationId || d.ack.revision !== revision || d.ack.geometrySHA256 !== cfg.geometrySHA256 ||
          (dl && !LAYOUT.F08.axisENU.every((x, i) => Math.abs(x - d.ack.axisWorld[i]) < 0.00025))
        ) return fail('Ошибка установки');
        if (setup) {
          const r = field.receive(e);
          if (!r.ok) return fail(r.reason);
        }
        if (!dl && field.state.phase === 'catalog') return draw();
        if (dl && !field.state.heightSelected) {
          const r = field.controls({ type: 'height-role', role, pointId: target });
          if (!r.ok) return fail(r.reason);
        }
        return arm();
      }
      if (d.type === 'stored' && held && held.data.sample.id === d.id) {
        const row = rows().find((x) => x.captureId === d.id);
        const n = held.data.sample;
        if (
          !row || row.ticket !== d.ticket || row.pointId !== target || row.projectId !== projectId || row.jobId !== jobId ||
          (dl ? row.r !== n.r || row.d !== n.d : row.rawDistance !== n.rawDistance)
        ) return fail('Ошибка памяти прибора');
        const r = field.receive(held, frame.contentWindow.readWorld());
        if (!r.ok) return fail(r.reason);
        return draw();
      }
      if (d.type !== 'native-reading' || held || active.type !== 'arm' || d.projectId !== projectId || d.jobId !== jobId || d.missionId !== 'F09') return;
      const w = frame.contentWindow.readWorld();
      const state = field.state;
      const a = capture(state, d, w);
      if (!a || !applyF09(state, { ...a, id: crypto.randomUUID(), seq: state.events.length + 1 }).ok) {
        retry = true;
        arm();
        setStatus('Измерение отклонено. Повторите наведение.', 'err');
        return;
      }
      if (block) {
        const r = field.receive(e, w);
        if (!r.ok) return fail(r.reason);
        handle = null;
        frame.inert = true;
        setStatus('Луч перекрыт распоркой.', 'err');
        addButton('Перенести на S', draw, { next: true });
        return;
      }
      held = e;
      say({ ...active, type: 'store', captureId: d.sample.id });
    };

    const instPath = dl
      ? '/native1821/instruments/south-f08-after.html'
      : '/native1821/f06/optics/instruments/focus-6plus-ec.html';
    frame.src = `${instPath}?ecMission=F09&scope=${scopeEnc}&load=${++attempt}`;
  }

  draw();
}

boot().catch((err) => {
  titleEl.textContent = 'Не удалось открыть F09';
  setStatus(err.message, 'err');
});
