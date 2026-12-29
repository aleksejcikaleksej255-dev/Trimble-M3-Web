/* Non-invasive runtime bridge injected ONLY into assembled preview copies:
 *   dist/early-career-measurements-preview/instruments/{focus-6plus-ec.html,nikon-nivo-ec.html}
 *
 * Never edits src/. Keeps 100% genuine Focus 6+ / Nikon Nivo 5.M+ UI, keypad, LCD,
 * fixed 46 deg visor, fixed 1 deg 20 min 30x circular ocular, and manual focus ring.
 *
 * Disables: auto-focus button (#nfFocusAuto), target guidance arrows (#nfAim / edge arrows).
 * Replaces: synthetic park/prism rendering -> real shared 3D world (shared-optics-world.mjs).
 * Replaces: synthetic target-list hit test -> real Three.js Raycaster first-hit intersection.
 */
import { createSharedOpticsWorld } from './shared-optics-world.mjs';

const params = new URLSearchParams(location.search);
const missionParam = params.get('ecMission');

if (missionParam) {
  let ctx = null;        // bound closure helpers from startStation()
  let world = null;      // shared Three.js optics world
  let cfgInit = null;    // { missionId, originENU, stationId, stationENU, edmRequired, datumH0, ... }
  let worldReady = false;
  let lastState = 'loading';
  let lastError = '';
  let lastHit = null;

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
      chip.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:999;background:rgba(12,19,26,.92);color:#eef3f7;border:1px solid rgba(99,227,205,.4);border-radius:8px;padding:6px 10px;font:600 11.5px/1.35 system-ui;pointer-events:none;max-width:340px;';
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
    world.renderView(g, w, h, cfgInit.stationENU, v.h, v.e, fovDeg, maxRes);
    return f;
  }

  function applyAngles(azDeg, elevDeg) {
    if (!ctx) return;
    ctx.setAngles(azDeg, elevDeg);
    ctx.forcePaint();
  }

  function rejectShot(reason, back, detail = {}) {
    showStatusChip(reason, true);
    postParent({ type: 'ec:shot-rejected', reason, detail });
    if (ctx) {
      ctx.info('Нет наблюдения', [reason], back, 'Проверьте наведение, резкость, помехи и режим ЭДМ (MSR1 / MSR2).', back);
    }
  }

  function observe(n, done, back, options) {
    if (!ctx || !worldReady || !cfgInit) {
      return rejectShot('Общий 3D-мир ещё загружается.', back);
    }
    const st = ctx.getState();
    if (st.measuring) return;
    if (ctx.isUnlockedOrLifted()) return rejectShot('Закрепите трегер перед измерением.', back);
    if (ctx.isOverTilt()) return rejectShot('Прибор не отгоризонтирован (наклон вне допуска).', back);

    const edmMode = (options?.target === 'Призма' || n === 0) ? 'PR' : 'NP';
    const v = currentLook();
    const hit = world.castOpticalRay(cfgInit.stationENU, v.h, v.e);
    lastHit = hit;

    // 1. No hit or blocked by physical occluder -> NO number!
    if (!hit.hit) {
      return rejectShot('Нет наблюдения · луч не попал ни в одну поверхность.', back, { edmMode });
    }
    if (hit.kind === 'occluder') {
      return rejectShot(`Нет наблюдения · луч перекрыт объектом (${hit.nodeName}).`, back, { edmMode, nodeName: hit.nodeName });
    }

    // 2. Real optical focus check (manual focus ring MUST match real target distance!)
    const blur = ctx.focusBlurPx(hit.distance);
    if (blur > 0.65) {
      return rejectShot(
        `Изображение не в фокусе (размытие ${blur.toFixed(1)} px). Подстройте кольцо фокусировки вручную.`,
        back,
        { edmMode, distance: hit.distance, blurPx: Number(blur.toFixed(2)), focusDist: ctx.getFocusDist() }
      );
    }

    // 3. Enforce realistic EDM target mode (Prism MSR1 vs Reflectorless MSR2)
    const isPrismNode = hit.nodeName.includes('PRISM') || hit.nodeName.startsWith('MEAS_STAKE_');
    if (edmMode === 'PR' && !isPrismNode) {
      return rejectShot('В режиме призма (MSR1) нет отражателя. Для стен/кромок используйте MSR2 (безотражательный).', back, { edmMode, nodeName: hit.nodeName });
    }
    if (edmMode === 'NP' && isPrismNode) {
      return rejectShot('Для призмы рекомендуется режим MSR1 (призма).', back, { edmMode, nodeName: hit.nodeName });
    }

    // 4. Compute exact survey observables from ray-hit ENU point!
    const [oE, oN, oZ] = cfgInit.stationENU;
    const [hE, hN, hZ] = hit.enu;
    const dE = hE - oE, dN = hN - oN, dZ = hZ - oZ;
    const hd = Math.hypot(dE, dN);
    const sd = Math.hypot(hd, dZ);
    const azDeg = ((Math.atan2(dE, dN) * 180 / Math.PI) % 360 + 360) % 360;
    const vaDeg = Math.acos(Math.max(-1, Math.min(1, dZ / Math.max(1e-6, sd)))) * 180 / Math.PI;

    const obs = {
      stationId: cfgInit.stationId,
      nodeName: hit.nodeName,
      kind: hit.kind,
      edmMode,
      focused: true,
      enu: hit.enu,
      local: hit.local,
      distance: Number(sd.toFixed(4)),
      hd: Number(hd.toFixed(4)),
      vd: Number(dZ.toFixed(4)),
      haDeg: Number(azDeg.toFixed(4)),
      vaDeg: Number(vaDeg.toFixed(4)),
      focusDist: ctx.getFocusDist(),
      blurPx: Number(blur.toFixed(2)),
    };

    // Write exact measured reading to real hardware LCD sample!
    ctx.applySample({
      x: hE, y: hN, z: cfgInit.datumH0 + hZ,
      ha: azDeg, va: vaDeg, sd, hd, vd: dZ,
      ht: 0, target: hit.nodeName, method: n + 1, count: 1,
      face: v.rev ? 'КП' : 'КЛ', az: azDeg,
    });
    showStatusChip(`Записано: ${hit.nodeName} · SD ${sd.toFixed(3)} м · H ${(cfgInit.datumH0 + hZ).toFixed(3)} м`);
    postParent({ type: 'ec:observation', obs });
    ctx.forcePaint();
    if (typeof done === 'function') done(ctx.getLastSample());
  }

  async function initMissionWorld(msg) {
    cfgInit = msg;
    worldReady = false;
    lastState = 'loading';
    lastError = '';
    try {
      const rootUrl = new URL('../', location.href);
      if (!world) {
        world = createSharedOpticsWorld(window.THREE, { rootUrl, quality: 1 });
      }
      if (!world.isReady()) {
        await world.loadMission({
          missionCode: msg.missionId,
          origin: msg.originENU,
          assets: msg.assets,
          cityLimit: 72,
        });
      }
      worldReady = true;
      lastState = 'ready';
      // Ensure instrument is powered on, dialog open, and aimed at neutral starting look
      if (ctx) {
        hideCheats();
        ctx.openAndReady(msg.defaultAz ?? 0, msg.defaultElev ?? 0);
        showStatusChip(`Общий 3D-мир готов · ${msg.stationId} · ручное наведение и фокус`);
      }
    } catch (e) {
      lastState = 'error';
      lastError = e?.message || String(e);
      showStatusChip(`Ошибка загрузки 3D-мира: ${lastError}`, true);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('ec:')) return;
    if (e.data.type === 'ec:init') {
      initMissionWorld(e.data);
    } else if (e.data.type === 'ec:set-dynamic' && world) {
      world.setDynamicObject(e.data.id, e.data);
      ctx?.forcePaint();
    }
  });

  window.__ecBridge = {
    active: true,
    missionId: missionParam,
    attach(api) {
      ctx = api;
      hideCheats();
      postParent({ type: 'ec:ready', missionId: missionParam });
    },
    sceneDepth,
    drawSight,
    observe,
  };

  // Clean telemetry & deterministic input API for automated Playwright QA (no auto-aim in UI!)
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
    setLook: (azDeg, elevDeg) => applyAngles(azDeg, elevDeg),
    setFocus: (distM) => { ctx?.setFocus(distM); ctx?.forcePaint(); },
    aimExactForQA: (targetENU) => {
      if (!cfgInit) return null;
      const [oE, oN, oZ] = cfgInit.stationENU;
      const dE = targetENU[0] - oE, dN = targetENU[1] - oN, dZ = targetENU[2] - oZ;
      const hd = Math.hypot(dE, dN);
      const az = ((Math.atan2(dE, dN) * 180 / Math.PI) % 360 + 360) % 360;
      const el = Math.atan2(dZ, hd) * 180 / Math.PI;
      applyAngles(az, el);
      return { az, el, dist: Math.hypot(hd, dZ) };
    },
    pressKey: (code) => ctx?.press(code),
    raycastCurrent: () => (worldReady && cfgInit) ? world.castOpticalRay(cfgInit.stationENU, currentLook().h, currentLook().e) : null,
  };
}
