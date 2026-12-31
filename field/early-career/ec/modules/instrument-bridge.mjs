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
import { enableInstrumentLayout, drawE01WideCue } from './e01-field.mjs';
import { enableE02InstrumentLayout, drawE02WideCue } from './e02-field.mjs';
import { enableE03InstrumentLayout, drawE03WideCue } from './e03-field.mjs';

// E01_EPOCH_BRIDGE_V2: epoch token accompanies genuine physical hit, never supplies readings.
const epochMeta = cfg => cfg?.missionId==='E01'?{epoch:cfg.epoch,epochToken:cfg.epochToken}:{};
// E01_TRANSFER_BRIDGE_V1
import {validateSavedE01} from './e01-epoch.mjs';
// E02_MEASURED_BRIDGE_V1
import {validateSavedE02} from './e02-measurement.mjs';
const e02Meta=cfg=>cfg?.missionId==='E02'?{sessionToken:cfg.sessionToken,occlusionRevision:cfg.occlusionRevision}:{};
// E03_MEASURED_BRIDGE_V1
const e03Meta=cfg=>cfg?.missionId==='E03'?{sessionToken:cfg.sessionToken,stationRevision:cfg.e03World?.stationRevision,partnerRevision:cfg.e03World?.partnerRevision,worldRevision:cfg.e03World?.worldRevision}:{};
const params = new URLSearchParams(location.search);
const missionParam = params.get('ecMission');

if (missionParam) {
  if(missionParam==='E01')enableInstrumentLayout();
  if(missionParam==='E02')enableE02InstrumentLayout();
  if(missionParam==='E03'){
    enableE03InstrumentLayout();
    // Educational A/B choice can repaint the existing view, not change aim/focus/physics.
    window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='e03-guide-repaint')ctx?.forcePaint();});
  }
  let ctx = null;        // bound closure helpers from startStation()
  let world = null;      // shared Three.js optics world
  let cfgInit = null;    // { missionId, originENU, stationId, stationENU, edmRequired, datumH0, ... }
  let worldReady = false;
  let lastState = 'loading';
  let lastError = '';
  let lastHit = null;
  let e02ShotSeq=0,e03ShotSeq=0;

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
    drawE01WideCue(g,w,h,world,cfgInit,fovDeg);
    drawE02WideCue(g,w,h,world,cfgInit,fovDeg);
    drawE03WideCue(g,w,h,world,cfgInit,fovDeg);
    return f;
  }

  function applyAngles(azDeg, elevDeg) {
    if (!ctx) return;
    ctx.setAngles(azDeg, elevDeg);
    ctx.forcePaint();
  }

  function trainingHelp() {
    return ['E01','E02','E03'].includes(missionParam) &&
      parent['__'+missionParam.toLowerCase()+'Wayfinding']?.mode==='training';
  }
  function rejectShot(reason, back, detail = {}) {
    showStatusChip(reason, true);
    postParent({ type: 'ec:shot-rejected', reason, detail, ...epochMeta(cfgInit),...e02Meta(cfgInit),...e03Meta(cfgInit) });
    if (ctx) {
      ctx.info('Нет наблюдения', [reason], back, trainingHelp()?'Нажмите ESC. '+(detail.blurPx!=null?'Подстройте фокус под окуляром и повторите замер.':missionParam==='E03'?'Для точной наводки сдвигайте изображение прямо в окуляре. Совместите центр стекла с перекрестием и нажмите MSR1.':'Проверьте цель в окуляре и повторите замер MSR2.'):'Проверьте наведение, резкость, помехи и режим ЭДМ (MSR1 / MSR2).', back);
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
      const blocked=missionParam==='E03'&&/PRISM|STAKE/.test(hit.nodeName)
        ?'Луч попал в корпус отражателя.'
        :'Между прибором и целью препятствие.';
      return rejectShot(blocked, back, { edmMode, nodeName: hit.nodeName });
    }

    // 2. Real optical focus check (manual focus ring MUST match real target distance!)
    const blur = ctx.focusBlurPx(hit.distance);
    if (blur > 0.65) {
      return rejectShot(
        `Изображение не в фокусе (размытие ${blur.toFixed(1)} px). ${trainingHelp()?(ctx.getFocusDist()<hit.distance?'Увеличьте фокус кнопкой +.':'Уменьшите фокус кнопкой −.'):'Подстройте кольцо фокусировки вручную.'}`,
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
    let measurementENU=hit.enu;
    if(cfgInit.missionId==='E03'){
      const c=hit.calibration;
      if(edmMode!=='PR'||!c||c.kind!=='physical-glass-centroid'||c.crossTrackM>.012||c.correctionM<.030||c.correctionM>.065)
        return rejectShot('Нет наблюдения · наведитесь точно на открытое стекло призмы в режиме MSR1.',back,{nodeName:hit.nodeName,edmMode});
      measurementENU=c.centerENU;
    }
    const [hE, hN, hZ] = measurementENU;
    const dE = hE - oE, dN = hN - oN, dZ = hZ - oZ;
    const hd = Math.hypot(dE, dN);
    const sd = Math.hypot(hd, dZ);
    const azDeg = ((Math.atan2(dE, dN) * 180 / Math.PI) % 360 + 360) % 360;
    const vaDeg = Math.acos(Math.max(-1, Math.min(1, dZ / Math.max(1e-6, sd)))) * 180 / Math.PI;

    const obs = {
      stationId: cfgInit.stationId,
      ...(cfgInit.missionId==='E01'?{epoch:cfgInit.epoch,assetId:hit.assetId}:{}),
      ...(cfgInit.missionId==='E02'?{shotId:cfgInit.sessionToken+'.'+(++e02ShotSeq),assetId:hit.assetId,occlusionRevision:cfgInit.occlusionRevision}:{}),
      ...(cfgInit.missionId==='E03'?{...e03Meta(cfgInit),shotId:cfgInit.sessionToken+'.'+(++e03ShotSeq),assetId:hit.assetId,calibration:hit.calibration,
        stakeRevision:hit.nodeName==='MEAS_STAKE_W1'?cfgInit.e03World.stakes.W1?.revision:hit.nodeName==='MEAS_STAKE_W2'?cfgInit.e03World.stakes.W2?.revision:null}:{}),
      nodeName: hit.nodeName,
      kind: hit.kind,
      edmMode,
      focused: true,
      enu: measurementENU,
      local: cfgInit.missionId==='E03'?measurementENU.map((x,i)=>x-cfgInit.originENU[i]):hit.local,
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
    postParent({ type: 'ec:observation', obs, ...epochMeta(cfgInit),...e02Meta(cfgInit),...e03Meta(cfgInit) });
    ctx.forcePaint();
    if (typeof done === 'function') done(ctx.getLastSample());
  }

  function applyE03Snapshot(w){
    if(!w||!['ST1','ST2'].includes(w.stationId)||!Number.isInteger(w.worldRevision)||!Number.isInteger(w.stationRevision)||!Number.isInteger(w.partnerRevision)||
       !Array.isArray(w.partnerENU)||!w.stakes||!Array.isArray(w.stationENU))throw Error('Не подтверждена текущая станция/веха E03.');
    const expect=w.stationId==='ST1'?[-58,2,1.50683]:[-53,15.5,1.50683];
    if(w.stationENU.some((v,i)=>!Number.isFinite(v)||Math.abs(v-expect[i])>.0001))throw Error('Не совпадает физическая станция E03.');
    if(!world.setDynamicObject('e03-prism',{visible:true,positionENU:w.partnerENU}))throw Error('Не загружена действительная веха E03.');
    for(const slot of ['W1','W2']){
      const p=w.stakes[slot],id='e03-stake-'+slot.toLowerCase();
      if(!world.setDynamicObject(id,p?{visible:true,positionENU:p.positionENU}:{visible:false}))throw Error('Не найдена физическая риска '+slot);
    }
    cfgInit.stationId=w.stationId;cfgInit.stationENU=w.stationENU;cfgInit.defaultAz=w.defaultAz;cfgInit.defaultElev=w.defaultElev;
    cfgInit.e03World=w;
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
      if(msg.missionId==='E01'){
        const before=msg.epoch==='before',after=msg.epoch==='after';
        const expected=before?'e01-playable':'e01-after-playable';
        if((!before&&!after)||typeof msg.epochToken!=='string'||msg.activeAssetId!==expected)
          throw Error('Некорректная серия измерений E01.');
        if(!world.setDynamicObject('e01-playable',{visible:before})||!world.setDynamicObject('e01-after-playable',{visible:after}))
          throw Error('Не загружены обе реальные геометрии E01.');
      }
      if(msg.missionId==='E02'){
        if(typeof msg.sessionToken!=='string'||!Number.isInteger(msg.occlusionRevision)||typeof msg.occlusionOn!=='boolean'||
          !world.setDynamicObject('e02-occluder',{visible:msg.occlusionOn}))throw Error('Не подтверждена реальная помеха E02.');
      }
      if(msg.missionId==='E03'){
        if(typeof msg.sessionToken!=='string')throw Error('Не подтверждена сессия E03.');
        applyE03Snapshot(msg.e03World);
      }
      worldReady = true;
      lastState = 'ready';
      // Ensure instrument is powered on, dialog open, and aimed at neutral starting look
      if (ctx) {
        hideCheats();
        ctx.openAndReady(msg.defaultAz ?? 0, msg.defaultElev ?? 0);
        showStatusChip(`Общий 3D-мир готов · ${msg.stationId} · ручное наведение и фокус`);
      }
      if(msg.missionId==='E01')postParent({type:'ec:e01-ready',...epochMeta(msg),assetId:msg.activeAssetId});
      if(msg.missionId==='E02')postParent({type:'ec:e02-ready',...e02Meta(msg),occlusionOn:msg.occlusionOn});
      if(msg.missionId==='E03')postParent({type:'ec:e03-ready',...e03Meta(msg),stationId:msg.stationId});
    } catch (e) {
      lastState = 'error';
      lastError = e?.message || String(e);
      showStatusChip(`Ошибка загрузки 3D-мира: ${lastError}`, true);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('ec:')) return;
    if(missionParam==='E03'){
      if(e.source!==window.parent)return;
      const m=e.data;
      if(m.type==='ec:e03-world'){
        if(!cfgInit||m.sessionToken!==cfgInit.sessionToken||!m.e03World||m.e03World.worldRevision<=cfgInit.e03World?.worldRevision)return;
        // Update pending load config while initial geometry is loading; acknowledged only after all assets are applied.
        if(!worldReady){cfgInit.e03World=m.e03World;return;}
        const oldStation=cfgInit.stationId;
        worldReady=false;
        try{
          applyE03Snapshot(m.e03World);worldReady=true;lastState='ready';
          if(oldStation!==cfgInit.stationId)ctx?.openAndReady(cfgInit.defaultAz??0,cfgInit.defaultElev??0);
          else ctx?.forcePaint();
          postParent({type:'ec:e03-ready',...e03Meta(cfgInit),stationId:cfgInit.stationId});
        }catch(error){lastState='error';lastError=String(error.message||error);showStatusChip(lastError,true);}
        return;
      }
      if(m.type!=='ec:init'||m.missionId!=='E03')return;
    }
    if(missionParam==='E02'){
      if(e.source!==window.parent)return;
      const m=e.data;
      if(m.type==='ec:e02-occlusion'){
        if(!cfgInit||m.sessionToken!==cfgInit.sessionToken||!Number.isInteger(m.occlusionRevision)||m.occlusionRevision<=cfgInit.occlusionRevision||typeof m.occlusionOn!=='boolean')return;
        cfgInit.occlusionOn=m.occlusionOn;cfgInit.occlusionRevision=m.occlusionRevision;
        // An update during initial asynchronous load is applied by initMissionWorld
        // using the same actual config object before its ready acknowledgement.
        if(!worldReady)return;
        worldReady=false;
        if(!world.setDynamicObject('e02-occluder',{visible:m.occlusionOn})){lastState='error';lastError='Помеха E02 не загружена.';return}
        worldReady=true;ctx?.forcePaint();
        postParent({type:'ec:e02-ready',...e02Meta(cfgInit),occlusionOn:cfgInit.occlusionOn});return;
      }
      if(m.type==='ec:e02-job-sync'){
        if(!cfgInit||!worldReady||m.sessionToken!==cfgInit.sessionToken||m.occlusionRevision!==cfgInit.occlusionRevision||!validateSavedE02(m.state))return;
        try{
          const answer=ctx?.syncE02Job?.(m.state.observations);
          if(answer?.ok)requestAnimationFrame(()=>ctx?.forcePaint?.());
          postParent({type:'ec:e02-job-ready',...e02Meta(cfgInit),ok:answer?.ok===true,error:answer?.error});
        }catch(error){postParent({type:'ec:e02-job-ready',...e02Meta(cfgInit),ok:false,error:String(error.message||error)});}
        return;
      }
      if(m.type!=='ec:init'||m.missionId!=='E02')return;
    }
    if(missionParam==='E01'){
      if(e.source!==window.parent)return;
      if(e.data.type==='ec:e01-job-sync'){
        if(!cfgInit||!worldReady||e.data.epochToken!==cfgInit.epochToken||e.data.epoch!==cfgInit.epoch||
           !validateSavedE01(e.data.state))return;
        try{
          const answer=ctx?.syncE01Job?.(e.data.state.observations);
          if(answer?.ok)requestAnimationFrame(()=>ctx?.forcePaint?.());
          postParent({type:'ec:e01-job-ready',...epochMeta(cfgInit),ok:answer?.ok===true,error:answer?.error});
        }catch(error){postParent({type:'ec:e01-job-ready',...epochMeta(cfgInit),ok:false,error:String(error.message||error)});}
        return;
      }
      if(e.data.type!=='ec:init'||e.data.missionId!=='E01')return;
    }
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
    nativeE02Transfer(kind,evidence){
      if(missionParam!=='E02'||!worldReady||!cfgInit)return;
      postParent({type:'ec:e02-transfer',...e02Meta(cfgInit),kind,evidence});
    },
    nativeE01Transfer(kind,evidence){
      if(missionParam!=='E01'||!worldReady||!cfgInit)return;
      postParent({type:'ec:e01-transfer',...epochMeta(cfgInit),kind,evidence});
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
      ...(missionParam==='E03'?e03Meta(cfgInit):{}),
      ...(missionParam==='E02'?{occlusionOn:cfgInit?.occlusionOn,occlusionRevision:cfgInit?.occlusionRevision}:{}),
      ...(missionParam==='E01'?{epoch:cfgInit?.epoch||null,activeAssetId:cfgInit?.activeAssetId||null}:{}),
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
