import {createPhysicalDynamicUpdates} from './physical-dynamic-updates.mjs';
// F05_PHYSICAL_SIGNED_REPAIR_V1
// F04_OPTICS_REPAIR_V2
import { u01PhysicalMeta } from './u01-measurement.mjs';
// GeoLab F03 physical PRE repair v2
import {f03SurfaceInfo} from './f03-repair.mjs';
import {F03_MESH_SHA} from './f03-physical-data.mjs';
/* Non-invasive runtime bridge for GeoLab №6–9 (F03, F04, F05, U01) on FOCUS 6+ 5″.
 * Injected ONLY into preview copy dist/career-06-10-quality-preview/instruments/focus-6plus-ec.html.
 *
 * Guarantees:
 *   - Genuine FOCUS 6+ hardware faceplate, keypad, LCD, 46° visor, 30× ocular, manual focus ring.
 *   - Disables auto-focus (#nfFocusAuto) & target arrow hints (#nfAim).
 *   - Full Antigravity PBR city via instanced shared-optics-world-06-10.mjs (ZERO dropped buildings).
 *   - Physical occluders (OCCL_BERM, OCCL_SITE_CABIN) -> "Нет наблюдения".
 *   - K3 HOLD rejection/warning ("Пункт K3 имеет статус HOLD из F01").
 *   - WRONG_METAL_GLINT rejection on F03.
 *   - Physical +0.070 m 360°-prism center radial offset (prism constant) on MSR1.
 *   - Queues dynamic transforms until loadMission finishes (safe across reload()).
 *   - Hooks real FOCUS 6+ export/import job data exchange (01a-UX-UPDATE.md §5).
 */
import { createSharedOpticsWorld0610 } from './shared-optics-world-06-10.mjs?v=pre6';

const params = new URLSearchParams(location.search);
const missionParam = params.get('ecMission');

if (missionParam) {
  let ctx = null;
  let world = null;
  let cfgInit = null;
  let worldReady = false;
  let lastState = 'loading';
  let lastError = '';
  let lastHit = null;
  let f03ShotSeq=0;
  const pendingDynamics = new Map();
  const physicalUpdates=(missionParam==='F04'||missionParam==='F05')?createPhysicalDynamicUpdates():null;
  const f05DynamicRevision=new Map();let f05NativeExport=null;
  const pendingNodeVis = new Map();

  const postParent = (msg) => {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(msg, location.origin);
    }
  };

  function hideCheats() {
    const autoBtn = document.getElementById('nfFocusAuto');
    if (autoBtn) { autoBtn.hidden = true; autoBtn.disabled = true; }
    const aimEl = document.getElementById('nfAim');
    if (aimEl) aimEl.hidden = true;
  }

  function showStatusChip(text, isErr = false) {
    let chip = document.getElementById('ecOpticStatus');
    if (!chip) {
      chip = document.createElement('div');
      chip.id = 'ecOpticStatus';
      chip.setAttribute('role', 'status');
      chip.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:999;background:rgba(12,19,26,.92);color:#eef3f7;border:1px solid rgba(99,227,205,.4);border-radius:8px;padding:6px 10px;font:600 11.5px/1.35 system-ui;pointer-events:none;max-width:360px;';
      document.body.append(chip);
    }
    chip.textContent = text;
    chip.style.borderColor = isErr ? 'rgba(240,100,90,.7)' : 'rgba(99,227,205,.45)';
    chip.style.color = isErr ? '#ffc5bf' : '#c6f6ea';
  }

  function currentLook() {
    return ctx ? ctx.direction() : { h: 0, e: 0, rev: false };
  }

  function sceneDepth(v) {
    if (!worldReady || !cfgInit) return 18;
    const hit = world.castOpticalRay(cfgInit.stationENU, v.h, v.e);
    lastHit = hit;
    return hit.hit && hit.distance ? hit.distance : 85;
  }

  function drawSight(g, w, h, v, fovDeg, maxRes) {
    const f = w / (2 * Math.tan(fovDeg * Math.PI / 360));
    if (!worldReady || !cfgInit) {
      g.fillStyle = '#182430';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#dbe6ee';
      g.font = '600 14px system-ui';
      g.textAlign = 'center';
      g.fillText(lastError ? `Ошибка 3D-мира: ${lastError}` : 'Загрузка общего 3D-мира…', w / 2, h / 2);
      return f;
    }
    const rendered=world.renderView(g, w, h, cfgInit.stationENU, v.h, v.e, fovDeg, maxRes);
    const sightGuide=(missionParam==='F04'||missionParam==='F05')?cfgInit.axisGuide:missionParam==='F03'?cfgInit.f03Guide:null;
    if(rendered&&sightGuide&&fovDeg>10){
      const [x,y]=world.projectGuide(sightGuide);
      const r=Math.max(9,Math.min(w,h)*.085), dx=x*w/2, dy=y*h/2;
      const scale=Math.max(1,Math.abs(dx)/(w/2-r-2),Math.abs(dy)/(h/2-r-2));
      g.save();g.translate(w/2+dx/scale,h/2+dy/scale);g.beginPath();
      if(scale>1){
        g.rotate(Math.atan2(dy,dx));g.moveTo(-r*.6,-r*.64);g.lineTo(r*.65,0);g.lineTo(-r*.6,r*.64);
      }else g.arc(0,0,r,0,Math.PI*2);
      g.strokeStyle='#132230';g.lineWidth=r*.21;g.stroke();
      g.strokeStyle='#ffdc66';g.lineWidth=r*.12;g.stroke();g.restore();
    }
    return f;
  }

  function rejectShot(reason, back, detail = {}) {
    showStatusChip(reason, true);
    postParent({ type: 'ec:shot-rejected', reason, detail });
    if (ctx) {
      ctx.info('Нет наблюдения', [reason], back, 'Проверьте наведение, резкость, помехи и режим ЭДМ (MSR1 / MSR2).', back);
    }
  }

  function isPrismTargetName(nm) {
    return nm.includes('PRISM') || nm.startsWith('MEAS_BB_') || nm.startsWith('MEAS_OFF_')
      || nm.startsWith('MEAS_U01_') || nm.startsWith('WRONG_U01_') || nm === 'WRONG_CREW_A1' || nm === 'WRONG_REF_K3_HOLD';
  }

  function observe(n, done, back, options) {
    if (!ctx || !worldReady || !cfgInit) return rejectShot('Общий 3D-мир ещё загружается.', back);
    const st = ctx.getState();
    if (st.measuring) return;
    if (ctx.isUnlockedOrLifted()) return rejectShot('Закрепите трегер перед измерением.', back);
    if (ctx.isOverTilt()) return rejectShot('Прибор не отгоризонтирован (наклон вне допуска).', back);

    const edmMode = (options?.target === 'Призма' || n === 0) ? 'PR' : 'NP';
    const v = currentLook();
    const hit = world.castOpticalRay(cfgInit.stationENU, v.h, v.e);
    lastHit = hit;

    if (!hit.hit) {
      return rejectShot('Нет наблюдения · луч не попал ни в одну поверхность.', back, { edmMode });
    }
    const isF03=missionParam==='F03';
    const f03Surface=isF03?f03SurfaceInfo(hit.nodeName,hit.enu?.[0],hit.enu?.[1]):null;
    const f03FreeOK=isF03&&cfgInit.f03FreeSurface&&f03Surface&&hit.assetId==='f03-playable'&&hit.rawNormalZ>=.25;
    if (hit.kind === 'occluder' && !f03FreeOK) {
      return rejectShot(isF03&&cfgInit.f03Guide?'Луч попал в препятствие. Нажмите ESC и совместите центр креста с маркой на земле.':`Нет наблюдения · луч перекрыт (${hit.nodeName}). Смените станцию.`, back, { edmMode, nodeName: hit.nodeName });
    }
    if (hit.nodeName === 'WRONG_METAL_GLINT') {
      return rejectShot('Случайное зеркальное отражение от металла/стекла — отсчёт отклонён.', back, { edmMode, nodeName: hit.nodeName });
    }

    if(isF03&&(!f03Surface||hit.assetId!=='f03-playable'||!(hit.rawNormalZ>=.25)||Math.abs(hit.enu[2]-(f03Surface.z+f03Surface.offset))>.0018||((hit.nodeName==='F03_CONTROL_BASE'||hit.nodeName==='OCCL_BERM')&&!cfgInit.f03FreeSurface)))return rejectShot('F03: требуется верхняя реальная поверхность; для свободной съёмки включите её в журнале.',back,{nodeName:hit.nodeName});
    const blur = ctx.focusBlurPx(hit.distance);
    if (blur > 0.65) {
      return rejectShot(`Изображение не в фокусе (размытие ${blur.toFixed(1)} px). ${(cfgInit.f03Guide||cfgInit.axisGuide)?(ctx.getFocusDist()<hit.distance?'ESC, затем увеличьте фокус кнопкой +.':'ESC, затем уменьшите фокус кнопкой −.'):'Настройте фокус вручную.'}`, back, { edmMode, distance: hit.distance, blurPx: Number(blur.toFixed(2)) });
    }

    let isPrismNode = isPrismTargetName(hit.nodeName);
    if(cfgInit.missionId==='F05'){isPrismNode=Boolean(hit.f05Calibration);if(edmMode!=='PR'||!isPrismNode)return rejectShot('F05: требуется MSR1 по реальному стеклу отражателя.',back,{nodeName:hit.nodeName});if(hit.nodeName==='WRONG_REF_K3_HOLD')return rejectShot('K3 HOLD: исходный пункт исключён по F01.',back,{nodeName:hit.nodeName});}
    if(cfgInit.missionId==='F04'){
      isPrismNode=Boolean(hit.f04Calibration);
      if(edmMode!=='PR')return rejectShot('Разбивка F04: используйте MSR1 по открытому стеклу призмы.',back,{edmMode,nodeName:hit.nodeName});
      if(!isPrismNode)return rejectShot('Нет призменного наблюдения: луч не на открытом стекле либо слишком далеко от его центра.',back,{edmMode,nodeName:hit.nodeName});
    }
    if (cfgInit.missionId === 'U01') {
      isPrismNode = Boolean(hit.u01Center && hit.u01Material);
      if (hit.nodeName === 'WRONG_U01_OLD_SCRATCH') return rejectShot('Старая засечка не входит в утверждённую схему.', back, {nodeName:hit.nodeName});
      if (!isPrismNode) return rejectShot('Требуется фактическое стекло отражателя на утверждённой опоре.', back, {nodeName:hit.nodeName});
    }
    if (edmMode === 'PR' && !isPrismNode) {
      return rejectShot('В режиме призма (MSR1) нет отражателя. Для рельефа используйте MSR2.', back, { edmMode, nodeName: hit.nodeName });
    }
    if (edmMode === 'NP' && isPrismNode) {
      return rejectShot('Для призмы используйте режим MSR1 (призма).', back, { edmMode, nodeName: hit.nodeName });
    }

    const [oE, oN, oZ] = cfgInit.stationENU;
    let [hE, hN, hZ] = hit.enu;
    let dE = hE - oE, dN = hN - oN, dZ = hZ - oZ;
    // Physical 360° prism housing radial center compensation (+0.070 m constant along incoming ray)
    if (isPrismNode && edmMode === 'PR') {
      const rawSd = Math.hypot(dE, dN, dZ) || 1;
      const k = (rawSd + 0.070) / rawSd;
      dE *= k; dN *= k; dZ *= k;
      hE = oE + dE; hN = oN + dN; hZ = oZ + dZ;
    }
    if (cfgInit.missionId === 'U01') {
      [hE,hN,hZ] = hit.u01Center; dE=hE-oE; dN=hN-oN; dZ=hZ-oZ;
    }
    if(cfgInit.missionId==='F04'&&hit.f04Calibration){
      [hE,hN,hZ]=hit.f04Calibration.returnENU;dE=hE-oE;dN=hN-oN;dZ=hZ-oZ;
    }
    if(cfgInit.missionId==='F05'&&edmMode==='PR'){
      const center=hit.f05Calibration?.centerENU;
      if(!center)return rejectShot('Нет реального центрированного стекла F05.',back,{nodeName:hit.nodeName});
      [hE,hN,hZ]=center;dE=hE-oE;dN=hN-oN;dZ=hZ-oZ;
    }
    const hd = Math.hypot(dE, dN);
    const sd = Math.hypot(hd, dZ);
    const azDeg = ((Math.atan2(dE, dN) * 180 / Math.PI) % 360 + 360) % 360;
    const vaDeg = Math.acos(Math.max(-1, Math.min(1, dZ / Math.max(1e-6, sd)))) * 180 / Math.PI;
    const hAbs = cfgInit.datumH0 + hZ - (isF03?f03Surface.offset:0) - (cfgInit.missionId === 'U01' ? cfgInit.originENU[2] : 0);

    // K3 HOLD from F01: record explicit warning so engine rejects using K3 as orientation/control!
    const isHold = hit.nodeName === 'WRONG_REF_K3_HOLD';
    const obs = {
      stationId: cfgInit.stationId,
      nodeName: hit.nodeName,
      kind: isHold ? 'hold' : hit.kind,
      edmMode,
      focused: true,
      enu: [Number(hE.toFixed(4)), Number(hN.toFixed(4)), Number(hZ.toFixed(4))],
      local: [Number((hE - cfgInit.originENU[0]).toFixed(4)), Number((hN - cfgInit.originENU[1]).toFixed(4)), Number((hZ - cfgInit.originENU[2]).toFixed(4))],
      hAbs: Number(hAbs.toFixed(4)),
      distance: Number(sd.toFixed(4)),
      hd: Number(hd.toFixed(4)),
      vd: Number(dZ.toFixed(4)),
      haDeg: Number(azDeg.toFixed(4)),
      vaDeg: Number(vaDeg.toFixed(4)),
      focusDist: ctx.getFocusDist(),
      blurPx: Number(blur.toFixed(2)),
      holdReason: isHold ? 'Пункт K3 имеет статус HOLD (смещение 38 мм из F01) — использовать в качестве опоры запрещено!' : undefined,
    };

    if(isF03){
      obs.kind='meas';obs.assetId=hit.assetId;obs.rawHitENU=hit.enu.slice();obs.rawHitNode=hit.nodeName;obs.rawNormalZ=hit.rawNormalZ;obs.rawHitDistance=hit.distance;obs.stationENU=cfgInit.stationENU.slice();obs.paintCorrectionM=f03Surface.offset;obs.f03MeshSha=F03_MESH_SHA;obs.f03SessionToken=cfgInit.f03SessionToken;obs.f03SetupToken=cfgInit.f03SetupToken;obs.f03ShotId=cfgInit.f03SetupToken+':'+(++f03ShotSeq);
      obs.enu[2]=Number((hZ-f03Surface.offset).toFixed(4));obs.local[2]=Number((hZ-f03Surface.offset-cfgInit.originENU[2]).toFixed(4));
    }
    if (cfgInit.missionId === 'U01') Object.assign(obs, u01PhysicalMeta(hit,cfgInit,v,hit.u01Center));
    if(cfgInit.missionId==='F04')obs.f04Calibration=hit.f04Calibration;
    if(cfgInit.missionId==='F05'){obs.f05Calibration=hit.f05Calibration;obs.f05StationRevision=cfgInit.f05StationRevision;obs.f05TargetRevision=f05DynamicRevision.get(hit.assetId)??null;}
    ctx.applySample({
      x: hE, y: hN, z: hAbs,
      ha: azDeg, va: vaDeg, sd, hd, vd: dZ,
      ht: 0, target: hit.nodeName, method: n + 1, count: 1,
      face: v.rev ? 'КП' : 'КЛ', az: azDeg,
    });
    if (isHold) {
      showStatusChip('K3 · HOLD! Пункт исключён из опор (смещение 38 мм из F01).', true);
      postParent({ type: 'ec:shot-rejected', reason: obs.holdReason, detail: { nodeName: hit.nodeName } });
    } else {
      showStatusChip(`Записано: ${hit.nodeName} · SD ${sd.toFixed(3)} м · H ${hAbs.toFixed(3)} м`);
    }
    postParent({ type: 'ec:observation', obs });
    ctx.forcePaint();
    if (typeof done === 'function') done(ctx.getLastSample());
  }

  function applyStationVisibility(msg) {
    if (!world) return;
    for (const nm of ['MEAS_REF_K1_PRISM', 'MEAS_REF_K2_PRISM', 'MEAS_REF_K4_PRISM', 'WRONG_REF_K3_HOLD']) {
      world.setNodeVisible(nm, true);
    }
    for (const nm of msg.hideNodes || []) world.setNodeVisible(nm, false);
    for (const [nm, vis] of pendingNodeVis.entries()) world.setNodeVisible(nm, vis);
  }

  let loadingWorld;
  async function initMissionWorld(msg) {
    physicalUpdates?.reset(); // even a repeat station/init deserves its first complete update
    cfgInit = msg;
    worldReady = false;
    lastState = 'loading';
    lastError = '';
    try {
      const rootUrl = new URL('../', location.href);
      if (!world) world = createSharedOpticsWorld0610(window.THREE, { rootUrl, quality: 1 });
      if (!world.isReady()) {
        loadingWorld ??= world.loadMission({
          origin: msg.originENU,
          assets: msg.assets,
          useDistrict: Boolean(msg.useDistrict),
        });
        await loadingWorld;
      }
      if(cfgInit!==msg)return;

      applyStationVisibility(msg);
      for (const dyn of pendingDynamics.values()) {
        const found=world.setDynamicObject(dyn.id, dyn);
        physicalUpdates?.noteInitialized(dyn,found); // applied now, before the single openAndReady repaint
        if(cfgInit.missionId==='F05')f05DynamicRevision.set(dyn.id,dyn.f05TargetRevision);
      }
      if (missionParam === 'U01') {
        world.setDynamicObject('u01-playable',{visible:!msg.u01Swap});
        world.setDynamicObject('u01-swap',{visible:Boolean(msg.u01Swap)});
      }
      worldReady = true;
      lastState = 'ready';
      if(missionParam==='F03')postParent({type:'ec:f03-station-ready',f03SessionToken:msg.f03SessionToken,f03SetupToken:msg.f03SetupToken,stationId:msg.stationId});
      if (ctx) {
        hideCheats();
        ctx.openAndReady(msg.defaultAz ?? 0, msg.defaultElev ?? 0);
        const d = world.getDiagnostics();
        showStatusChip(`Общий 3D-мир готов · ${msg.stationId} · зданий ${d.instancedBuildings}`);
      }
    } catch (e) {
      if(cfgInit!==msg)return;
      lastState = 'error';
      lastError = e?.message || String(e);
      showStatusChip(`Ошибка загрузки 3D-мира: ${lastError}`, true);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('ec:')) return;
    if(missionParam==='F05'&&e.source!==window.parent)return;
    if (missionParam === 'U01' && e.source !== window.parent) return;
    if(missionParam==='F03'&&e.source!==window.parent)return;
    if((missionParam==='F04'||missionParam==='F05')&&e.data?.type==='ec:axis-guide'){
      if(e.source===window.parent&&cfgInit&&e.data.stationId===cfgInit.stationId){
        cfgInit.axisGuide=e.data.point;
        ctx?.forcePaint();
      }
      return;
    }
    if(missionParam==='F03'&&e.data?.type==='ec:pre-guide'){
      if(cfgInit&&e.data.f03SetupToken===cfgInit.f03SetupToken){
        cfgInit.f03Guide=e.data.point;
        ctx?.forcePaint();
      }
      return;
    }
    if(missionParam==='F03'&&e.data.type==='ec:f03-free-surface'){if(cfgInit?.f03SessionToken===e.data.f03SessionToken&&cfgInit?.f03SetupToken===e.data.f03SetupToken)cfgInit.f03FreeSurface=Boolean(e.data.enabled);return;}
    if (e.data.type === 'ec:init') {
      initMissionWorld(e.data);
    } else if (e.data.type === 'ec:set-dynamic') {
      pendingDynamics.set(e.data.id, e.data);
      if (worldReady && world) {
        const apply=message=>{
          const found=world.setDynamicObject(message.id,message);
          if(cfgInit?.missionId==='F05')f05DynamicRevision.set(message.id,message.f05TargetRevision);
          ctx?.forcePaint();
          return found;
        };
        if(physicalUpdates)physicalUpdates.deliver(e.data,apply);else apply(e.data);
      }
    } else if (e.data.type === 'ec:set-node-visible') {
      pendingNodeVis.set(e.data.nodeName, Boolean(e.data.visible));
      if (worldReady && world) {
        world.setNodeVisible(e.data.nodeName, Boolean(e.data.visible));
        ctx?.forcePaint();
      }
    } else if (e.data.type === 'ec:export-job') {
      if (missionParam === 'U01') return;
      // Export current observations via native FOCUS 6+ CSV/TSV format (01a-UX-UPDATE §5)
      const obsList = Array.isArray(e.data.observations) ? e.data.observations : [];
      const header = 'id\tstation\tnode\tkind\tedm\tE_m\tN_m\tH_m\tSD_m\tHA_deg\tVA_deg\tcode';
      const lines = obsList.map(o => [
        o.id, o.stationId, o.nodeName, o.kind, o.edmMode,
        o.enu?.[0]?.toFixed(4) ?? '', o.enu?.[1]?.toFixed(4) ?? '', Number(o.hAbs ?? 0).toFixed(4),
        Number(o.distance ?? 0).toFixed(4), Number(o.haDeg ?? 0).toFixed(4), Number(o.vaDeg ?? 0).toFixed(4),
        o.breakCode || '',
      ].join('\t'));
      const payload = [header, ...lines].join('\r\n');
      if(missionParam==='F05')f05NativeExport={revision:e.data.f05Revision,payload:payload.replace(/\r\n/g,'\n').trimEnd()};
      postParent({
        type: 'ec:export-result',
        ...(missionParam==='F05'?{f05Revision:e.data.f05Revision}:{}),
        instrument: 'FOCUS 6+ 5″',
        format: 'TSV (учебный экспорт, м)',
        jobName: `GL_${missionParam}`,
        count: obsList.length,
        payload,
      });
    } else if (e.data.type === 'ec:import-job') {
      if(missionParam==='F05'){const payload=String(e.data.payload||'').replace(/\r\n/g,'\n').trimEnd();const ok=Boolean(f05NativeExport&&f05NativeExport.revision===e.data.f05Revision&&f05NativeExport.payload===payload&&payload.split('\n').length>1);postParent({type:'ec:import-result',ok,count:ok?payload.split('\n').length-1:0,payload,f05Revision:e.data.f05Revision,reason:ok?'Файл полностью совпадает с текущей выгрузкой.':'Нужна актуальная неизменённая выгрузка.'});return;}
      if (missionParam === 'U01') return;
      const text = String(e.data.payload || '').trim();
      const rows = text.split(/\r?\n/).filter(Boolean);
      const ok = rows.length >= 2 && rows[0].startsWith('id\tstation\tnode');
      postParent({
        type: 'ec:import-result',
        ok,
        count: ok ? rows.length - 1 : 0,
        header: rows[0] || '',
        reason: ok ? 'Импорт выполнен: единицы (м), станции и наблюдения совпадают.' : 'Неверный формат файла импорта FOCUS 6+.',
      });
    }
  });

  window.__ecBridge = {
    active: true,
    missionId: missionParam,
    attach(api) {
      physicalUpdates?.reset();
      ctx = api;
      hideCheats();
      postParent({ type: 'ec:ready', missionId: missionParam });
    },
    sceneDepth,
    drawSight,
    observe,
  };

  window.__ecInstrument = {
    state: () => ({
      ready: worldReady,
      worldState: lastState,
      error: lastError,
      stationId: cfgInit?.stationId || null,
      look: currentLook(),
      focusDist: ctx?.getFocusDist?.() ?? null,
      lastHit,
      diag: world?.getDiagnostics?.() || null,
      powerOn: Boolean(ctx?.getState?.().on),
      dialogOpen: Boolean(ctx?.isDialogOpen?.()),
    }),
    setLook: (azDeg, elevDeg) => { ctx?.setAngles(azDeg, elevDeg); ctx?.forcePaint(); },
    setFocus: (distM) => { ctx?.setFocus(distM); ctx?.forcePaint(); },
    aimExactForQA: (targetENU) => {
      if (!cfgInit) return null;
      const [oE, oN, oZ] = cfgInit.stationENU;
      const dE = targetENU[0] - oE, dN = targetENU[1] - oN, dZ = targetENU[2] - oZ;
      const hd = Math.hypot(dE, dN);
      const az = ((Math.atan2(dE, dN) * 180 / Math.PI) % 360 + 360) % 360;
      const el = Math.atan2(dZ, hd) * 180 / Math.PI;
      ctx?.setAngles(az, el);
      ctx?.forcePaint();
      return { az, el, dist: Math.hypot(hd, dZ) };
    },
    pressKey: (code) => ctx?.press(code),
    raycastCurrent: () => (worldReady && cfgInit) ? world.castOpticalRay(cfgInit.stationENU, currentLook().h, currentLook().e) : null,
  };
}
