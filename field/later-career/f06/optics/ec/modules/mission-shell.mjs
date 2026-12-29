/* Standalone playable mission shell for GeoLab №3 E01, №4 E02, №5 E03.
 *
 * Hosts:
 *   - Exterior WebGL2 view reusing renderer-final.mjs + exported real Focus 6+ / Nikon Nivo
 *     articulated GLBs synced live with telescope angles.
 *   - Live iframe of genuine production focus-6plus-ec.html / nikon-nivo-ec.html with shared
 *     3D optical world (zero flat backdrop, zero auto-aim, zero focus cheat).
 *   - Foreman SMS + «Задание» modal with station/landmark diagram (no answer spoilers!).
 *   - Field journal, E03 live partner controller + calculator helper, and strict grader.
 *   - Never writes to career-core or active career progress!
 */
import { createPreviewViewer } from '../../early-career/modules/viewer-core.mjs';
import { MISSION_SPECS, INSTRUMENT_HI } from './mission-specs.mjs';
import {
  createMissionState,
  recordObservation,
  recordRejection,
  movePartner,
  setPartnerLocal,
  placeWitnessStake,
  e03LineCoords,
  gradeE01,
  gradeE02,
  gradeE03,
  parseRuNum,
} from './mission-engine.mjs';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildDiagramSvg(spec) {
  const d = spec.diagram;
  const pts = d.points.map(p =>
    `<g><circle cx="${p.x}" cy="${p.y}" r="6" fill="${p.color}"/><text x="${p.x + 10}" y="${p.y + 4}" fill="#dbe6ee" font-size="11" font-family="Segoe UI,system-ui">${esc(p.id)}</text></g>`
  ).join('');
  const st = d.station;
  return `<svg viewBox="0 0 320 190" role="img" aria-label="${esc(d.label)}">
    <rect width="320" height="190" fill="#091119"/>
    <text x="12" y="18" fill="#8fa7b8" font-size="10">${esc(d.label)}</text>
    <g><circle cx="${st.x}" cy="${st.y}" r="8" fill="none" stroke="#63e3cd" stroke-width="2"/>
    <circle cx="${st.x}" cy="${st.y}" r="3" fill="#63e3cd"/>
    <text x="${st.x + 11}" y="${st.y + 4}" fill="#63e3cd" font-size="11" font-weight="700">${esc(st.id)}</text></g>
    ${pts}
  </svg>`;
}

export async function mountPlayableMission(host, missionId, { root = new URL('../', location.href) } = {}) {
  const spec = MISSION_SPECS[missionId];
  if (!spec) throw new Error(`Unknown mission ${missionId}`);

  // Fetch exact exported optical axis height from instrument-export-audit.json (if present)
  let hi = INSTRUMENT_HI[spec.instrumentPrefix] || 1.50;
  try {
    const audit = await (await fetch(new URL('ec/instrument-export-audit.json', root))).json();
    const entry = audit?.instruments?.[spec.instrumentPrefix];
    if (entry?.opticalAxisHi_m) hi = entry.opticalAxisHi_m;
  } catch {}

  const state = createMissionState(missionId);
  let activeMode = 'overview'; // 'overview' | 'instrument'
  let occluderOn = false;
  let lastRejection = null;
  let lastGrade = null;
  let iframeReady = false;
  let lastPartnerObsId = null;

  host.innerHTML = `
  <div class="ecm-root">
    <header class="ecm-topbar">
      <div class="ecm-group">
        <a class="ecm-btn" href="index.html">← №3–5</a>
        <span class="ecm-badge">№${spec.number} · ${spec.code}</span>
        <span class="ecm-title">${esc(spec.shortTitle)} · ${esc(spec.instrument)}</span>
      </div>
      <div class="ecm-group">
        <div id="ecmStationBtns" class="ecm-group"></div>
        ${missionId === 'E02' ? '<button class="ecm-btn warn" id="ecmBtnOcc">Помеха на полосе: выкл</button>' : ''}
        <button class="ecm-btn active" id="ecmBtnOverview">Обзор 3D</button>
        <button class="ecm-btn" id="ecmBtnInst">Прибор</button>
        <button class="ecm-btn" id="ecmBtnOrder">Задание от прораба</button>
      </div>
    </header>
    <div class="ecm-main">
      <div class="ecm-stage mode-overview" id="ecmStage">
        <canvas id="ecmWorldCanvas"></canvas>
        <div class="ecm-stats-chip" id="ecmStats">Загрузка…</div>
        <div class="ecm-sms-float" id="ecmSms">
          <div class="ecm-sms-head"><span>● ${esc(spec.sms.sender)} · SMS</span><span>${esc(spec.sms.time)}</span></div>
          <div class="ecm-sms-text">${esc(spec.sms.text)}</div>
          <div class="ecm-group">
            <button class="ecm-btn active" id="ecmSmsOrder">Задание от прораба</button>
            <button class="ecm-btn primary" id="ecmSmsGoInst">Открыть ${esc(spec.instrument)}</button>
            <button class="ecm-btn" id="ecmSmsCloseInst">Крупно прибор</button>
          </div>
        </div>
        <iframe id="ecmInstFrame" title="${esc(spec.instrument)}"></iframe>
      </div>
      <aside class="ecm-sidebar">
        <nav class="ecm-tabs">
          <button class="active" data-tab="journal">Измерения (<span id="ecmObsCount">0</span>)</button>
          ${missionId === 'E03' ? '<button data-tab="partner">Напарник</button>' : ''}
          <button data-tab="submit">Сдача</button>
        </nav>
        <section class="ecm-panel active" id="tab-journal">
          <div id="ecmRejectBox"></div>
          <div class="ecm-card">
            <h4>Зафиксированные измерения · ${spec.code}</h4>
            <div style="font-size:11.5px;color:#9db2c2;margin-bottom:6px">
              Режим ЭДМ: <b>${spec.edmRequired === 'NP' ? 'MSR2 (безотраж.)' : 'MSR1 (призма)'}</b> ·
              hi = ${hi.toFixed(3)} м ·
              Станция: <b id="ecmActiveStLabel">ST1</b>
            </div>
            <div class="ecm-log-list" id="ecmLogList"><div class="ecm-empty">Измерений пока нет. Откройте прибор, настройте резкость и нажмите ${spec.edmRequired === 'NP' ? 'MSR2' : 'MSR1'}.</div></div>
          </div>
        </section>
        ${missionId === 'E03' ? `
        <section class="ecm-panel" id="tab-partner">
          <div class="ecm-card">
            <h4>Калькулятор параллельной линии (A→B)</h4>
            <p style="font-size:11px;color:#9db2c2;margin:0 0 6px">Введите пикет и подписанное смещение (плюс = влево от A→B, минус = вправо). Ответы не подставляются.</p>
            <div class="ecm-grid2">
              <div class="ecm-field"><label>Пикет s (м)</label><input id="calcPk" placeholder="например 10"></div>
              <div class="ecm-field"><label>Смещение (м)</label><input id="calcOff" placeholder="например 2"></div>
            </div>
            <button class="ecm-btn" id="btnCalc">Вычислить (u, v)</button>
            <div id="calcOut" style="font-size:12px;color:#63e3cd;margin-top:6px;font-variant-numeric:tabular-nums"></div>
          </div>
          <div class="ecm-card">
            <h4>Команды напарнику с вехой</h4>
            <div style="font-size:12px;margin-bottom:6px;font-variant-numeric:tabular-nums">Веха (u, v): <b id="ecmPartnerPos">2,000; 8,000</b></div>
            <div class="ecm-grid3" style="margin-bottom:6px">
              <button class="ecm-btn" data-mv="-1,0">← u−1</button>
              <button class="ecm-btn" data-mv="0,1">↑ v+1</button>
              <button class="ecm-btn" data-mv="1,0">→ u+1</button>
              <button class="ecm-btn" data-mv="-0.2,0">u−0,2</button>
              <button class="ecm-btn" data-mv="0,-1">↓ v−1</button>
              <button class="ecm-btn" data-mv="0.2,0">u+0,2</button>
            </div>
            <div class="ecm-grid2">
              <div class="ecm-field"><label>Δu (м)</label><input id="mvDu" placeholder="0"></div>
              <div class="ecm-field"><label>Δv (м)</label><input id="mvDv" placeholder="0"></div>
            </div>
            <button class="ecm-btn" id="btnMoveRel">Сместить веху</button>
          </div>
          <div class="ecm-card">
            <h4>Закрепить выносную риску</h4>
            <div class="ecm-field"><label>Слот выноски</label>
              <select id="stkSlot"><option value="W1">W1 (PK10)</option><option value="W2">W2 (PK15)</option></select>
            </div>
            <div class="ecm-field"><label>Подпись направления и расстояния</label>
              <input id="stkMark" placeholder="пример: 1,000 м вправо к линии ограды">
            </div>
            <button class="ecm-btn primary" id="btnPlaceStake">Закрепить по последнему MSR1 вехи</button>
            <div id="stkStatus" style="font-size:11.5px;margin-top:6px;color:#a9bfce"></div>
          </div>
        </section>` : ''}
        <section class="ecm-panel" id="tab-submit">
          <div class="ecm-card">
            <h4>Сдача результата · ${spec.code}</h4>
            <div id="ecmSubmitFields"></div>
            <button class="ecm-btn primary" id="ecmBtnSubmit" style="width:100%;margin-top:4px">Проверить и сдать</button>
            <div id="ecmGradeOut"></div>
          </div>
        </section>
      </aside>
    </div>
  </div>
  <dialog class="ecm-dialog" id="ecmOrderDlg" aria-label="Задание от прораба">
    <header><b>${esc(spec.sms.sender)} · Задание №${spec.number} ${spec.code}</b><button class="ecm-btn" id="ecmCloseOrder">Закрыть</button></header>
    <h2>${esc(spec.title)}</h2>
    <p>${esc(spec.brief.why)}</p>
    ${buildDiagramSvg(spec)}
    <h3>Порядок работы</h3>
    <ol>${spec.brief.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <h3>Приёмка</h3>
    <p>${esc(spec.brief.rule)}</p>
  </dialog>
  `;

  // Populate submission fields (STRICTLY EMPTY — never pre-filled!)
  const subEl = host.querySelector('#ecmSubmitFields');
  if (missionId === 'E01') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Чистая ширина на u = 0 м (м)</label><input id="subW0" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Чистая ширина на u = 2 м (м)</label><input id="subW2" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Минимальная ширина (м)</label><input id="subMin" placeholder="минимум"></div>
      <div class="ecm-field"><label>Дефицит относительно 7,000 м (мм)</label><input id="subDef" placeholder="мм"></div>
      <div class="ecm-field"><label>Заключение по 7,000 м</label><select id="subVerdict"><option value="">— выберите —</option><option>Проходит</option><option>Не проходит</option></select></div>`;
  } else if (missionId === 'E02') {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Просвет левой полосы (м)</label><input id="subL" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Просвет правой полосы (м)</label><input id="subR" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Минимальный просвет (м)</label><input id="subMin" placeholder="минимум"></div>
      <div class="ecm-field"><label>Дефицит относительно 4,450 м (мм)</label><input id="subDef" placeholder="мм"></div>
      <div class="ecm-field"><label>Заключение по 4,450 м</label><select id="subVerdict"><option value="">— выберите —</option><option>Проходит</option><option>Не проходит</option></select></div>`;
  } else {
    subEl.innerHTML = `
      <div class="ecm-field"><label>Контрольное расстояние W1–W2 с ST2 (м)</label><input id="subSpan" placeholder="измеренное значение"></div>
      <div class="ecm-field"><label>Суммарное отстояние от базы A→B (м)</label><input id="subOff" placeholder="м"></div>
      <div class="ecm-field"><label>Сторона выноски от хода A→B</label><select id="subSide"><option value="">— выберите —</option><option>влево</option><option>вправо</option></select></div>`;
  }

  // ---- Exterior WebGL2 Scene ----
  const canvas = host.querySelector('#ecmWorldCanvas');
  const viewer = await createPreviewViewer(canvas, { root, shift: 'day' });
  await viewer.initEnvironment();
  await viewer.addInstance({ id: 'ground-bare', file: 'early-career/terrain-bare-stage5-material.glb', position: [0, 0, 0] });
  await viewer.addInstance({ id: 'ground-detail', file: 'early-career/native-stage5-water-grass-organic.glb', position: [0, 0, 0] });
  for (const a of spec.assets) {
    await viewer.addInstance({
      id: a.id,
      file: a.file,
      position: a.positionENU || [0, 0, 0],
      visible: a.visible !== false,
      visualOnly: !a.raycastable,
    });
  }
  const st0 = spec.stations.ST1;
  await viewer.addInstance({
    id: 'ext-instrument',
    file: spec.instrumentGlb,
    position: st0.enu,
    rotation: [0, 0, 0],
    visualOnly: true,
  });
  try {
    const city = await (await fetch(new URL('early-career/city-manifest.json', root))).json();
    for (const cn of city.nodes.slice(0, 72)) {
      try {
        await viewer.addInstance({ id: cn.id, file: cn.file, position: cn.position, rotation: cn.rotation, scale: cn.scale, macroOnly: Boolean(cn.macroOnly), cityKind: cn.cityKind || 'building' });
      } catch {}
    }
  } catch {}
  viewer.setCamera(spec.overviewCam.position, spec.overviewCam.target, spec.overviewCam.fov);
  viewer.attachOrbitControls();
  viewer.renderNow({ forceShadow: true });

  const updateStatsChip = () => {
    const s = viewer.getStats();
    host.querySelector('#ecmStats').textContent = `${s.triangles.toLocaleString('ru')} треуг. · ${s.drawCalls} dc · p50 ${s.p50Ms} мс`;
  };
  updateStatsChip();

  // ---- Iframe Bridge ----
  const frame = host.querySelector('#ecmInstFrame');
  const stage = host.querySelector('#ecmStage');
  const orderDlg = host.querySelector('#ecmOrderDlg');

  const postToInst = (msg) => {
    if (frame.contentWindow) frame.contentWindow.postMessage(msg, location.origin);
  };

  const syncDynamicObjects = () => {
    if (missionId === 'E02') {
      viewer.setVisible('e02-occluder', occluderOn);
      postToInst({ type: 'ec:set-dynamic', id: 'e02-occluder', visible: occluderOn });
    }
    if (missionId === 'E03') {
      const pENU = [spec.originENU[0] + state.partnerLocal[0], spec.originENU[1] + state.partnerLocal[1], 0];
      viewer.updateTransform('e03-prism', { position: pENU });
      postToInst({ type: 'ec:set-dynamic', id: 'e03-prism', visible: true, positionENU: pENU });
      const pLbl = host.querySelector('#ecmPartnerPos');
      if (pLbl) pLbl.textContent = `${state.partnerLocal[0].toFixed(3).replace('.', ',')}; ${state.partnerLocal[1].toFixed(3).replace('.', ',')}`;
      for (const slot of ['W1', 'W2']) {
        const s = state.stakes[slot];
        const aid = `e03-stake-${slot.toLowerCase()}`;
        if (s) {
          const enu = [spec.originENU[0] + s.u, spec.originENU[1] + s.v, 0];
          viewer.updateTransform(aid, { position: enu });
          viewer.setVisible(aid, true);
          postToInst({ type: 'ec:set-dynamic', id: aid, visible: true, positionENU: enu });
        }
      }
    }
    viewer.renderNow({ forceShadow: true });
  };

  const sendInit = () => {
    const st = spec.stations[state.stationId];
    postToInst({
      type: 'ec:init',
      missionId,
      originENU: spec.originENU,
      stationId: state.stationId,
      stationENU: [st.enu[0], st.enu[1], hi],
      defaultAz: st.defaultAz,
      defaultElev: st.defaultElev,
      datumH0: spec.datumH0,
      edmRequired: spec.edmRequired,
      assets: spec.assets,
    });
    syncDynamicObjects();
  };

  const renderJournal = () => {
    host.querySelector('#ecmObsCount').textContent = String(state.observations.length);
    host.querySelector('#ecmActiveStLabel').textContent = state.stationId;
    const rej = host.querySelector('#ecmRejectBox');
    rej.innerHTML = lastRejection
      ? `<div class="ecm-reject-banner"><b>Отклонено:</b> ${esc(lastRejection.reason)}</div>`
      : '';
    const list = host.querySelector('#ecmLogList');
    if (!state.observations.length) {
      list.innerHTML = `<div class="ecm-empty">Измерений пока нет.</div>`;
      return;
    }
    list.innerHTML = [...state.observations].reverse().map(o => {
      const lbl = spec.nodeLabels[o.nodeName] || o.nodeName || 'Поверхность';
      const cls = o.kind === 'wrong' || o.kind === 'occluder' ? 'ecm-obs wrong' : 'ecm-obs';
      const hAbs = o.enu ? (spec.datumH0 + o.enu[2]).toFixed(3) : '—';
      const loc = o.local ? `u=${o.local[0].toFixed(3)} · v=${o.local[1].toFixed(3)} · H=${hAbs}` : '';
      return `<div class="${cls}">
        <strong>${esc(o.id)} [${esc(o.stationId)}] · ${esc(lbl)}</strong>
        <small>${loc}</small>
        <small>SD=${o.distance?.toFixed(3) ?? '—'} м · ГК=${o.haDeg?.toFixed(2) ?? '—'}° · ${esc(o.edmMode)} · ${o.focused ? 'резкость ОК' : 'размыто'}</small>
      </div>`;
    }).join('');
  };

  const setMode = (mode) => {
    activeMode = mode;
    stage.classList.toggle('mode-overview', mode === 'overview');
    stage.classList.toggle('mode-instrument', mode === 'instrument');
    host.querySelector('#ecmBtnOverview').classList.toggle('active', mode === 'overview');
    host.querySelector('#ecmBtnInst').classList.toggle('active', mode === 'instrument');
    if (mode === 'instrument' && !frame.src) {
      frame.src = new URL(spec.instrumentPage, root).href;
    }
    if (mode === 'overview') {
      viewer.renderNow({ forceShadow: true });
      updateStatsChip();
    }
  };

  const setStation = (stId) => {
    if (!spec.stations[stId]) return;
    state.stationId = stId;
    if (missionId === 'E03' && stId === 'ST2') {
      // Move partner off the hammered W2 stake so ST2 has an unobstructed sightline to W1 & W2
      setPartnerLocal(state, 2.0, 3.0);
    }
    const st = spec.stations[stId];
    viewer.updateTransform('ext-instrument', { position: st.enu });
    syncDynamicObjects();
    for (const b of host.querySelectorAll('[data-station]')) {
      b.classList.toggle('active', b.dataset.station === stId);
    }
    if (iframeReady) sendInit();
    renderJournal();
  };

  // Station selector buttons (for E03 ST1/ST2)
  const stBar = host.querySelector('#ecmStationBtns');
  if (Object.keys(spec.stations).length > 1) {
    for (const s of Object.values(spec.stations)) {
      const b = document.createElement('button');
      b.className = 'ecm-btn' + (s.id === 'ST1' ? ' active' : '');
      b.dataset.station = s.id;
      b.textContent = s.id;
      b.title = s.label;
      b.onclick = () => setStation(s.id);
      stBar.append(b);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('ec:')) return;
    if (e.data.type === 'ec:ready') {
      iframeReady = true;
      sendInit();
    } else if (e.data.type === 'ec:observation') {
      lastRejection = null;
      const rec = recordObservation(state, e.data.obs);
      if (e.data.obs.nodeName === 'MEAS_PARTNER_PRISM') lastPartnerObsId = rec.id;
      renderJournal();
    } else if (e.data.type === 'ec:shot-rejected') {
      lastRejection = recordRejection(state, e.data.reason, e.data.detail || {});
      renderJournal();
    }
  });

  // UI event wiring
  host.querySelector('#ecmBtnOverview').onclick = () => setMode('overview');
  host.querySelector('#ecmBtnInst').onclick = () => setMode('instrument');
  host.querySelector('#ecmSmsGoInst').onclick = () => setMode('instrument');
  host.querySelector('#ecmSmsCloseInst').onclick = () => {
    viewer.setCamera(spec.closeCam.position, spec.closeCam.target, spec.closeCam.fov);
    viewer.renderNow({ forceShadow: true });
    updateStatsChip();
  };
  host.querySelector('#ecmBtnOrder').onclick = () => orderDlg.showModal();
  host.querySelector('#ecmSmsOrder').onclick = () => orderDlg.showModal();
  host.querySelector('#ecmCloseOrder').onclick = () => orderDlg.close();

  const occBtn = host.querySelector('#ecmBtnOcc');
  if (occBtn) {
    occBtn.onclick = () => {
      occluderOn = !occluderOn;
      occBtn.textContent = `Помеха на полосе: ${occluderOn ? 'ВКЛ' : 'выкл'}`;
      occBtn.classList.toggle('active', occluderOn);
      syncDynamicObjects();
    };
  }

  // Tabs
  for (const tb of host.querySelectorAll('.ecm-tabs button')) {
    tb.onclick = () => {
      for (const b of host.querySelectorAll('.ecm-tabs button')) b.classList.toggle('active', b === tb);
      for (const p of host.querySelectorAll('.ecm-panel')) p.classList.toggle('active', p.id === `tab-${tb.dataset.tab}`);
    };
  }

  // E03 Partner & calculator controls
  if (missionId === 'E03') {
    host.querySelector('#btnCalc').onclick = () => {
      const s = parseRuNum(host.querySelector('#calcPk').value);
      const off = parseRuNum(host.querySelector('#calcOff').value);
      const out = host.querySelector('#calcOut');
      if (!Number.isFinite(s) || !Number.isFinite(off)) {
        out.textContent = 'Введите числовые значения пикета и смещения.';
        return;
      }
      const u = 0.6 * s - 0.8 * off;
      const v = 0.8 * s + 0.6 * off;
      out.textContent = `u = ${u.toFixed(3).replace('.', ',')} м;  v = ${v.toFixed(3).replace('.', ',')} м`;
    };
    for (const b of host.querySelectorAll('[data-mv]')) {
      b.onclick = () => {
        const [du, dv] = b.dataset.mv.split(',').map(Number);
        movePartner(state, du, dv);
        syncDynamicObjects();
      };
    }
    host.querySelector('#btnMoveRel').onclick = () => {
      const du = parseRuNum(host.querySelector('#mvDu').value) || 0;
      const dv = parseRuNum(host.querySelector('#mvDv').value) || 0;
      movePartner(state, du, dv);
      syncDynamicObjects();
    };
    host.querySelector('#btnPlaceStake').onclick = () => {
      const slot = host.querySelector('#stkSlot').value;
      const mark = host.querySelector('#stkMark').value;
      const status = host.querySelector('#stkStatus');
      const res = placeWitnessStake(state, slot, lastPartnerObsId, mark);
      if (!res.ok) {
        lastRejection = recordRejection(state, res.reason);
        status.textContent = res.reason;
        status.style.color = '#ffaba4';
        renderJournal();
        return;
      }
      status.textContent = `${slot} закреплена: (${res.stake.u.toFixed(3)}; ${res.stake.v.toFixed(3)}), слева +${res.stake.offsetLeft.toFixed(3)} м.`;
      status.style.color = '#63e3cd';
      syncDynamicObjects();
    };
  }

  // Strict submission handler
  const submitSubmission = () => {
    let grade;
    if (missionId === 'E01') {
      grade = gradeE01(state, {
        widthU0: host.querySelector('#subW0').value,
        widthU2: host.querySelector('#subW2').value,
        minWidth: host.querySelector('#subMin').value,
        deficitMm: host.querySelector('#subDef').value,
        verdict: host.querySelector('#subVerdict').value,
      });
    } else if (missionId === 'E02') {
      grade = gradeE02(state, {
        leftClearance: host.querySelector('#subL').value,
        rightClearance: host.querySelector('#subR').value,
        minClearance: host.querySelector('#subMin').value,
        deficitMm: host.querySelector('#subDef').value,
        verdict: host.querySelector('#subVerdict').value,
      });
    } else {
      grade = gradeE03(state, {
        spanM: host.querySelector('#subSpan').value,
        offsetFromAB: host.querySelector('#subOff').value,
        side: host.querySelector('#subSide').value,
      });
    }
    lastGrade = grade;
    const out = host.querySelector('#ecmGradeOut');
    if (grade.passed) {
      out.innerHTML = `<div class="ecm-pass-banner"><b>✓ ЗАДАНИЕ ПРИНЯТО</b><br>${esc(grade.summary)}<div style="margin-top:8px"><a class="ecm-btn active" href="${spec.brief.nextRoute}">${esc(spec.brief.nextLabel)}</a></div></div>`;
    } else {
      out.innerHTML = `<div class="ecm-reject-banner" style="margin-top:10px"><b>✕ ОТКЛОНЕНО</b><br>${esc(grade.summary)}<ul style="margin:6px 0 0;padding-left:18px">${grade.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    }
    return grade;
  };
  host.querySelector('#ecmBtnSubmit').onclick = submitSubmission;

  return {
    spec,
    state,
    viewer,
    setMode,
    setStation,
    setOccluder: (on) => { occluderOn = Boolean(on); if (occBtn) occBtn.classList.toggle('active', occluderOn); syncDynamicObjects(); },
    movePartner: (du, dv) => { movePartner(state, du, dv); syncDynamicObjects(); },
    setPartnerLocal: (u, v) => { setPartnerLocal(state, u, v); syncDynamicObjects(); },
    placeWitnessStake: (slot, obsId, mark) => {
      const r = placeWitnessStake(state, slot, obsId || lastPartnerObsId, mark);
      syncDynamicObjects();
      return r;
    },
    submitSubmission,
    openOrder: () => orderDlg.showModal(),
    closeOrder: () => orderDlg.close(),
    getLastGrade: () => lastGrade,
    getHi: () => hi,
    getLineCoords: e03LineCoords,
    isIframeReady: () => iframeReady,
    getStats: () => viewer.getStats(),
  };
}
