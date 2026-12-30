/* Unified GeoLab Career wrapper for №19 F10 (FOCUS 6+).
 *
 * Reuses Astra's pinned native1821 field engine (openField, connectTS,
 * verifyFieldReceipt) with real FOCUS 6+ DB persistence.
 * Writes genuine receipt to GeoCareer.acceptLate(projectId, 'F10', ...)
 * and notifies host shell __geolabNotifyAccepted('F10', null, projectId).
 * Strictly DOES NOT unlock F11 or later stages.
 */
import { previousEntry, spacingEvidence } from './report-retry.mjs';
import { connectTS } from './route_ts.mjs';
import { openField } from './session.mjs';
import { F10 } from './19-22/survey-data.mjs';
import { validateCompletedF09 } from './15-18/f09-engine.mjs';
import { verifyFieldReceipt } from './common/receipt-registry.mjs';

const F09_SHA = '1e2a70c60630e9998d4a619f844f38ef8c56e9a316a240c7a12385cae3f2e47b';
const F10_CARD = Object.freeze({
  id: 'F10',
  ordinal: 19,
  sha256: 'b71a34b55584b0ed4a9f25ea8314076cded4a71743501501635c9fd97e11f9c8',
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

function addButton(label, run, { next = false, ghost = false } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (next && mode === 'training') b.dataset.nextStep = 'true';
  if (ghost) b.className = 'n18-ghost';
  b.onclick = run;
  controlsEl.append(b);
  return b;
}

function addInput(name, label, previous = '') {
  const l = document.createElement('label');
  const i = document.createElement('input');
  i.name = name;
  i.inputMode = 'decimal';
  i.value = previous;
  l.textContent = label;
  l.append(i);
  controlsEl.append(l);
  return () => (i.value.trim() ? Number(i.value.replace(',', '.')) : NaN);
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
  if (!(await api.canEnterLate(projectId, 'F10'))) {
    throw new Error('Сначала завершите №18 F09.');
  }
  const prior = p.lateReceipts?.F09;
  const jobId = prior?.jobId || p.lateReceipts?.F08?.journal?.context?.service?.jobId;
  if (
    !prior || prior.missionId !== 'F09' || prior.projectId !== projectId ||
    prior.storageScope !== 'career' || !validateCompletedF09(prior.journal) || !jobId
  ) {
    throw new Error('Нужна принятая работа F09 этого же проекта.');
  }

  const field = openField({
    missionId: 'F10',
    projectId,
    jobId,
    prior,
    catalog: { order: [F10_CARD] },
    frameWindow: frame.contentWindow,
    verifyPrior: (r) => verifyFieldReceipt(r, {
      projectId,
      sourceCardSHA256: F09_SHA,
      verifyNativeSession: (x) => x === prior && x.jobId === jobId,
    }),
  });

  function checkDb() {
    const db = JSON.parse(localStorage.getItem(`native1821.focus.${JSON.stringify([projectId, jobId, 'F10'])}`) || 'null');
    const records = db?.jobs?.flatMap((j) => j.raw) || [];
    for (const r of field.state.rows) {
      const hit = records.some((x) => (
        x.captureId === r.id &&
        x.pointId === r.target &&
        x.epoch === r.epoch &&
        x.projectId === projectId &&
        x.jobId === jobId &&
        x.stationId === r.station &&
        x.revision === r.setupRevision &&
        Math.abs(x.rawDistance - r.hit.calibration.rawDistance) < 0.0015
      ));
      if (!hit) return false;
    }
    return true;
  }

  async function finalizeReceipt() {
    if (!checkDb()) {
      setStatus('Нет записи FOCUS. Проверьте проект.', 'err');
      return false;
    }
    const rawReceipt = field.receipt((r) => (
      r.projectId === projectId &&
      r.jobId === jobId &&
      r.missionId === 'F10'
    ));
    if (!rawReceipt) {
      setStatus('Проверьте журнал F10.', 'err');
      return false;
    }
    const careerReceipt = { ...rawReceipt, storageScope: 'career' };
    await api.acceptLate(projectId, 'F10', careerReceipt);
    const snap = api.snapshot(projectId);
    if (snap.lateReceipts?.F10?.missionId !== 'F10') {
      setStatus('Квитанция F10 не сохранена.', 'err');
      return false;
    }
    setStatus('Плановые центры свай приняты. После установки свай проверьте оголовки.', 'ok');
    const notify = window.__geolabNotifyAccepted || ((mid, next, pid) => {
      try {
        window.parent?.postMessage({ type: 'geolab:mission:accepted', missionId: mid, nextMissionId: next, projectId: pid }, origin);
        return true;
      } catch { return false; }
    });
    notify('F10', 'F11', projectId);
    return true;
  }

  function action(e) {
    const r = field.controls(e);
    if (!r.ok) {
      setStatus(r.reason, 'err');
      return;
    }
    if (e.type === 'grade' && field.state.passed) {
      finalizeReceipt().catch((err) => setStatus(err.message, 'err'));
    }
    draw();
  }

  let active = null;

  function draw() {
    active?.abort();
    // While placing the pole, binding a mark or reviewing a report the
    // previous native sight is only visual context, not a live input surface.
    frame.inert = true;
    active = new AbortController();
    clearControls();
    setStatus('');

    const s = field.state;
    if (!checkDb()) {
      setStatus('Нет записи FOCUS. Проверьте проект.', 'err');
      return;
    }

    if (!s.revision) {
      titleEl.textContent = 'Разбивка свай · плановые центры';
      addButton(`Открыть ${F10.revision}`, () => action({ type: 'revision', revision: F10.revision }), { next: true });
      return;
    }

    if (s.passed) {
      titleEl.textContent = 'Плановые центры свай проверены';
      frame.src = 'about:blank';
      setStatus('Задание №19 F10 принято.', 'ok');
      addButton('Передать разбивку', () => {
        finalizeReceipt().catch((err) => setStatus(err.message, 'err'));
      }, { next: true });
      return;
    }

    if (s.recovery) {
      const a = s.marks.P01.enu;
      const b = s.recovery.enu;
      titleEl.textContent = 'Проверка межосевого расстояния после восстановления';
      spacingEvidence(controlsEl, a, b);
      const spacing = addInput('spacing', 'Расстояние, м', previousEntry(s, 'spacingM'));
      addButton('Сдать плановые центры', () => action({
        type: 'grade',
        submission: { spacingM: spacing(), recovered: 'P02', scope: 'plan-centres-not-bearing-capacity' },
      }), { next: true });
      if (s.grade) setStatus(s.grade.errors.join(' '), 'err');
      return;
    }

    const stationId = s.loss ? 'S2' : 'S';
    const st = F10.stations[stationId];
    const mark = s.loss ? 'P02' : ['P01', 'P01A', 'P01B', 'P02', 'P02A', 'P02B'].find((k) => !s.marks[k] && !s.witnesses[k]);
    if (!mark) {
      titleEl.textContent = 'Центры и выноски закреплены';
      addButton('После работы техники', () => action({ type: 'lose', target: 'P02' }), { next: true });
      return;
    }

    const target = s.oriented ? 'PARTNER' : st.bs;
    titleEl.textContent = `${stationId} · ${s.oriented ? (s.loss ? 'Восстановить ' : 'Закрепить ') + mark : 'Ориентирование на ' + target}`;

    if (s.oriented) {
      const doc = document.createElement('details');
      const label = document.createElement('summary');
      label.textContent = 'Рабочая схема';
      doc.append(label);
      if (s.loss) {
        for (const id of ['P02A', 'P02B']) {
          const { enu, delta } = s.witnesses[id];
          const line = document.createElement('div');
          line.textContent = `${id} · E, N ${enu.slice(0, 2).map((x) => x.toFixed(3)).join(' / ')} · до центра ΔE, ΔN ${delta.map((x) => x.toFixed(3)).join(' / ')}`;
          doc.append(line);
        }
      } else {
        const pt = F10.piles[mark]?.design ?? F10.witnesses[mark];
        const line = document.createElement('div');
        line.textContent = `${mark} · проект E, N (м) ${pt.slice(0, 2).map((x) => x.toFixed(3)).join(' / ')}`;
        doc.append(line);
      }
      controlsEl.append(doc);

      const last = s.rows.at(-1);
      const bound = [...Object.values(s.marks), ...Object.values(s.witnesses)].some((x) => x.obsId === last?.id);
      if (last?.target === 'PARTNER' && last.station === stationId && !bound && last.partnerRevision === s.partnerRevision) {
        setStatus(`Снято E ${last.measuredENU[0].toFixed(3)} · N ${last.measuredENU[1].toFixed(3)}`);
        addButton(`Закрепить ${mark}`, () => action(
          s.loss
            ? { type: 'recover', method: 'accepted-network', target: mark, observationId: last.id }
            : { type: 'bind', target: mark, observationId: last.id },
        ), { next: true });
      }
      const e = addInput('east', 'E, м');
      const n = addInput('north', 'N, м');
      addButton('Переместить веху', () => action({
        type: 'move',
        position: [e(), n(), F10.piles.P01.design[2]],
        partnerRevision: s.partnerRevision + 1,
      }));
      if (!s.partner || (bound && last.partnerRevision === s.partnerRevision)) {
        frame.inert = true;
        return;
      }
      if (!s.partnerSettled) {
        addButton('Установить вертикально', () => action({
          type: 'settle',
          partnerRevision: s.partnerRevision,
          verticalPole: true,
        }), { next: true });
        return;
      }
      if (last?.target === 'PARTNER' && last.partnerRevision === s.partnerRevision && last.station === stationId) {
        return;
      }
    }

    const hintText = 'Наведите на центр стекла призмы и нажмите MSR1.';
    if (mode === 'practice') addButton('Подсказка', () => setStatus(hintText), { ghost: true });
    connectTS({
      frame,
      field,
      target,
      stationId,
      signal: active.signal,
      complete: draw,
      status: (text) => {
        if (text === 'Прибор готов') frame.inert = false;
        setStatus(text === 'Прибор готов' && mode === 'training' ? hintText : text);
      },
    }).catch((err) => setStatus(err.message, 'err'));
  }

  draw();
}

boot().catch((err) => {
  titleEl.textContent = 'Не удалось открыть F10';
  setStatus(err.message, 'err');
});
