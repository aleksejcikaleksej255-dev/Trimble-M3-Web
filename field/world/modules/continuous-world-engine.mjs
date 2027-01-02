import {bakedRow} from './skyline.mjs';
import {fitLegs,bindArrivals,bindFronts} from './arrivals.mjs';
import {views as fieldViews} from './targets.mjs';
/* Unified Continuous World v2 WebGL2 engine (single cached renderer, 52 states #00..#51 + Intro).
 *
 * Reuses existing repo `renderer-final.mjs` + `parseGLB` + `daylight` + reviewed glass palette.
 * Fixes:
 *   - VIS-01..VIS-09: one continuous site (`geolab-main-site-v1`), immutable `city.exterior` across
 *     Intro and ALL 51 stages, stylized kinematic reverse disassembly on Intro, safe exterior
 *     flyovers on every mission, grounded masterplan landscape, ZERO temp.* formwork in final.
 */
import {dress} from './dressing.mjs';
import { SITE_FLEET_IDS, updateSiteFleet } from './site-fleet.mjs';
import { createRenderer } from '/Trimble-M3-Web/field/world/src/career-final-early-immersive/renderer-final.mjs?v=evening1-animcull1-rimfade1-squarefade1-edges1-puddles1-quality1';
import { EARLY_FAR_PROFILE, DETAIL } from '../../src/career-final-early-immersive/final-config.mjs';
import {shots as targetShot,buildTrainingTourShot} from './targets.mjs';
import { daylight } from '../../src/career-bright-day-lookdev/bright-config.mjs';
import { parseGLB } from '../../src/career-live-viewer/glb.mjs';
import { warmMaterialOverrides } from './warm-materials.mjs';
import { ORIGINAL_CITY_GROUND, CITY_GROUND_URL, citySurfaceRows, attachGroundMicroDetail, polishFacade } from './city-street-art.mjs';
import { retainWorkingSet } from './retained-yard.mjs';
import { BAY_ASSET, decorateWorkRows, applyGroundPlate } from './workyard-layout.mjs';
import {
  WORLD_ID,
  SCENE_EVENTS,
  SCENE_COMMANDS,
  createContractEmitter,
} from './scene-contract.mjs';
import {
  createFlyoverDirector,
  computeDisassemblyTransform,
} from './flyover-director.mjs?v=steps3';
import {
  retainedExterior,
  RETAINED_EXTERIOR_MISSIONS,
} from './retained-exterior-guard.mjs';

/** Pure, testable aggregator for shared-chunk timelapse frames (fixes Dot C02).
 *
 * Groups sharing the same row.id (e.g. `tower.chunk.floors-01-05`) are aggregated FIRST:
 *   1. Collect union of active nodePrefixMasks per ID for `timelapseGroups[idx]`.
 *   2. Hide every stale ID across all timelapseGroups NOT active in this frame ONCE.
 *   3. Show active IDs ONCE (with their nodePrefixMask if present).
 */
export function applyTimelapseFrame(renderer, groupsMap, timelapseGroups, idx) {
  if (!Array.isArray(timelapseGroups) || !timelapseGroups.length) return;
  const clamped = Math.max(0, Math.min(timelapseGroups.length - 1, idx));
  const activeGrpName = timelapseGroups[clamped];
  const activeById = new Map();
  for (const row of (groupsMap[activeGrpName] || [])) {
    if (!activeById.has(row.id)) {
      activeById.set(row.id, { hasMask: Boolean(row.nodePrefixMask?.length), masks: new Set() });
    }
    const entry = activeById.get(row.id);
    if (row.nodePrefixMask?.length) {
      entry.hasMask = true;
      for (const p of row.nodePrefixMask) entry.masks.add(p);
    }
  }
  const seenIds = new Set();
  for (const gn of timelapseGroups) {
    for (const row of (groupsMap[gn] || [])) seenIds.add(row.id);
  }
  for (const id of seenIds) {
    if (!activeById.has(id)) renderer.setAssetVisible(id, false);
  }
  for (const [id, info] of activeById.entries()) {
    if (info.hasMask && typeof renderer.setNodeVisible === 'function') {
      renderer.setAssetVisible(id, false);
      for (const pref of info.masks) renderer.setNodeVisible(id, pref, true);
    } else {
      renderer.setAssetVisible(id, true);
    }
  }
}

export async function mountContinuousWorldV2(canvas, {
  root = new URL('../', location.href),
  manifestUrl = new URL('../data/world-v2-manifest.json', import.meta.url),
  lite = false,
  shift = 'day',
  onEvent = () => {},
  onCaption = () => {},
  onLoadProgress = () => {},
} = {}) {
  const emitter = createContractEmitter({ onEvent });
  const bootStart = performance.now();
  const bootWaterfall = {
    bootStart,
    manifestMs: null,
    envMs: null,
    groundDetailMs: null,
    atlasMs: null,
    criticalGlbMs: null,
    firstFrameMs: null,
    introStartMs: null,
    bgBareDoneMs: null,
    bgFarCityDoneMs: null,
    criticalCityCount: 0,
    deferredCityCount: 0,
    criticalCount: 0,
    deferredCount: 0,
  };
  const lookParams = new URLSearchParams(location.search);
  const cinema = lookParams.get('cityArt') === 'latest';
  const warmLook = lookParams.get('lookdev') !== 'classic';
  const cityArt = lookParams.get('cityArt') !== 'original';
  const missionOnly = lookParams.get('missionOnly') === '1';
  let isLite = Boolean(lite);
  const presetRatio = Object.freeze({economy:0.8,normal:1.5,high:3});
  const validQuality = q => typeof q === 'string' && Object.hasOwn(presetRatio,q);
  let quality = missionOnly && validQuality(lookParams.get('quality')) ? lookParams.get('quality') : null;
  let standbyPending = lookParams.get('standby') === '1';

  const MAX_RENDER_PIXELS = 2073600; // 1920x1080 cap (keeps 1080p native, avoids 4x MSAA blowup at QHD/DPR)
  const computeEffectiveRatio = (scale = 1.0) => {
    const baseRatio = quality ? Math.min(window.devicePixelRatio || 1,presetRatio[quality]) : isLite ? (missionOnly ? 0.8 : 0.9) : Math.min(window.devicePixelRatio || 1, 1.0);
    const cssW = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
    const cssH = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
    const budgetRatio = Math.sqrt(MAX_RENDER_PIXELS / Math.max(1, cssW * cssH));
    return Math.max(0.45, Math.min(baseRatio, budgetRatio) * scale);
  };
  let worldPaused = false;
  const renderer = createRenderer(canvas, {
    pixelRatio: computeEffectiveRatio(1.0),
    maxPixelRatio: missionOnly ? 3 : 2,
    allowIbl: true,
  });
  // Kick off the ONE needed scene shader (IBL + macro + ground detail) immediately on background threads
  // via KHR_parallel_shader_compile so it overlaps with manifest, IBL, ground, atlas & critical GLB fetches!
  renderer.kickBootProgram?.(true);

  function lightingFor(s) {
    const base = {
      ...daylight(true),
      ambient: 0.80,
      sunColor: [1.0, 0.90, 0.74],
      sunGain: 5.5,
      fogColor: [0.54, 0.70, 0.85],
      fogNear: 235,
      fogFar: 790,
      fogStrength: 0.08,
    };
    if (s === 'evening') {
      return {
        ...base,
        sunDirection: [-0.72, -0.45, 0.24],
        sunColor: [1.0, 0.72, 0.48],
        skyHorizon: [0.58, 0.46, 0.44],
        skyGround: [0.16, 0.14, 0.14],
        shadowEnabled: !(missionOnly && isLite),
        shadowSize: isLite ? 1024 : 1536,
      };
    }
    return {
      ...base,
      // Natural bright midday sun (elev 52 deg, azim 322 deg): shortens 176m tower shadow from 261m to 137m.
      sunDirection: [-0.379, 0.485, 0.788],
      shadowEnabled: !(missionOnly && isLite),
      shadowSize: isLite ? 1024 : 1536,
    };
  }

  const normalizeShift = value => value === 'day' ? 'day' : value === 'evening' || value === 'blue-hour' ? 'evening' : null;
  const skyKey = value => value === 'evening' ? 'blue-hour' : 'day';
  let curShift = normalizeShift(shift) || 'day', shiftRequest = null;
  onLoadProgress('Подготавливаем площадку…');
  renderer.setLighting({ ...lightingFor(curShift), shadowEnabled: false });
  renderer.setDynamicShadows(false);

  // Parallel boot: fetch manifest, sidecar configs, outer-blocks, IBL environment, ground detail & PBR atlas concurrently!
  const envUrl = new URL('tools/career-sky-ibl/assets/manifest.json', root).href;
  const manifestPromise = fetch(manifestUrl).then((r) => r.json()).then((j) => {
    bootWaterfall.manifestMs = Math.round(performance.now() - bootStart);
    return j;
  });
  const skylineReady = cityArt && renderer.loadSkyline && renderer.loadSkyline().catch(error=>{
    console.warn('Using original distant city',error);
    return false;
  });
  const extraPromise = cityArt
    ? fetch(new URL('./outer-blocks.json', import.meta.url)).then((r) => r.ok ? r.json() : []).catch(() => [])
    : Promise.resolve([]);
  const frontsPromise = cinema
    ? Promise.all(['/native1821/F09.json', '/native1821/19-22/preview-overlay.json'].map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw Error(url);
        return response.json();
      }))
    : Promise.resolve([null, null]);
  const loadShiftSky = (value, signal) => renderer.setEnvironment(envUrl, skyKey(value), {
    lightingFrame: lightingFor(value),
    gain: value === 'evening' ? 0.85 : 1.04,
    signal,
  }).catch(error => { console.warn('IBL shift unavailable', error); return false; });
  const envPromise = (async () => {
    if (!await loadShiftSky(curShift) && curShift === 'evening') {
      curShift = 'day';
      await loadShiftSky(curShift);
    }
    bootWaterfall.envMs = Math.round(performance.now() - bootStart);
  })();
  const detailPromise = renderer.setGroundDetail(new URL(DETAIL, root).href).catch(() => {})
    .then(() => { bootWaterfall.groundDetailMs = Math.round(performance.now() - bootStart); });
  const atlasPromise = renderer.loadArt().then(() => { bootWaterfall.atlasMs = Math.round(performance.now() - bootStart); });

  const [rawManifest, extraBlocks, [nightFront, recipesFront]] = await Promise.all([
    manifestPromise, extraPromise, frontsPromise,
  ]);
  const visualsReadyPromise = Promise.all([envPromise, detailPromise, atlasPromise]).then(() => {
    renderer.setLighting(lightingFor(curShift));
  });
  let deferredShadersKicked = false;
  const scheduleDeferredShaders = () => {
    if (deferredShadersKicked) return;
    deferredShadersKicked = true;
    setTimeout(() => { try { renderer.kickDeferredPrograms?.(); } catch {} }, 150);
  };

  const manifest = retainWorkingSet(rawManifest);
  if (cinema) {
    dress(manifest, { nativeArrivals: true });
    manifest.stages = manifest.stages.slice(0, 21);
    Object.assign(manifest.intro, { durationMs: 71000, disassemblyWindow: [.54, .872] });
    for (const st of manifest.stages.slice(1, 21)) {
      Object.assign(st.flyover, targetShot(st.ordinal), { durationMs: missionOnly ? 4000 : 13800 });
    }
    bindFronts(manifest, nightFront, recipesFront);
    bindArrivals(manifest, fieldViews);
    const mob = manifest.groups['site.early-mobilization'];
    manifest.groups['outer.grove'] = mob.filter((r) => /birch|hedge/.test(r.id));
    manifest.stages[1].beforeGroups.push('outer.grove');
    // F01 acceptance must not remove the same ten permanent trees/hedges.
    if (!manifest.stages[1].activeGroups.includes('outer.grove')) manifest.stages[1].activeGroups.push('outer.grove');
    manifest.intro.bareGroups.push('outer.grove');
  }
  const assetMap = new Map(manifest.assets.map((a) => [a.key, a]));
  assetMap.set(BAY_ASSET.key, BAY_ASSET);
  const glassPalette = manifest.glassPalette?.materials || {};

  // Exclude far off-site city.exterior buildings (> 205 m from site center) from near shadow map
  // so distant LOD blocks never clip shadow near plane or cast phantom skyscraper shadows across the yard.
  if (cityArt && Array.isArray(manifest.groups['city.exterior'])) {
    for (const row of manifest.groups['city.exterior']) {
      if (!row.position || row.excludeFromShadowCastingNearSite) continue;
      if (Math.hypot(row.position[0] - 35, row.position[1] - 55) > 205) {
        row.excludeFromShadowCastingNearSite = true;
      }
    }
  }

  // Antigravity's exterior placements, split into critical near/mid ring (<= 320 m) and deferred far ring (> 320 m).
  const deferredOuterIds = new Set();
  if (cityArt && Array.isArray(extraBlocks)) {
    for (const row of extraBlocks) {
      const [x, y] = row.position;
      const dist = Math.hypot(x - 35, y - 55);
      if (dist > (isLite ? 775 : 930) || !assetMap.has(row.assetKey)) continue;
      if (dist > 320) deferredOuterIds.add(row.id);
      manifest.groups['city.exterior'].push({
        ...row,
        visualOnly: true,
        measurementTarget: false,
        excludeFromSurveyRays: true,
        excludeFromShadowCastingNearSite: true,
      });
    }
  }
  if(await skylineReady){
    // The distant forest is baked too. Keep only the ground skirt and turf.
    const forest=assetMap.get('/world/modules/rim.glb');
    if(forest)forest.file='modules/rim-base.glb';
    manifest.groups['city.exterior']=manifest.groups['city.exterior'].filter(row=>!bakedRow(row));
  }
  let cam = { ...manifest.commonOverviewCamera };
  let camMode = 'station'; // 'common' | 'station' | 'orbit'
  let curOrdinal = 0;
  let curPhase = 'after'; // 'before' | 'after'
  let introActive = false;
  let sceneReady = false;
  let pendingSkip = false;
  let loadSeq = 0;
  let activeRequestId = null;
  let frameTimes = [];

  const prepared = new Map();
  const preparing = new Map();
  const instances = new Map(); // id -> { assetKey, row, basePos, baseRot, baseScale }
  const activeIds = new Set();
  const artWarnings = new Set();
  function warnArtOnce(id, error) {
    if (!artWarnings.has(id)) { artWarnings.add(id); console.warn('Optional site art unavailable:', id, String(error)); }
  }
  async function ensurePrepared(row) {
    const key = row.assetKey;
    const isMacro = Boolean(row.visualOnly && row.excludeFromSurveyRays && row.excludeFromShadowCastingNearSite);
    const cacheKey = (row.legRise?row.id+"|":"")+`${key}|${isMacro ? 'macro' : 'solid'}` + (row.surface ? '|'+row.surface : '') + (row.cityFineEarth ? '|city-grain' : '');
    if (prepared.has(cacheKey)) return prepared.get(cacheKey);
    // Concurrent rows sharing a visual asset must also share its unfinished upload.
    let pending = preparing.get(cacheKey);
    if (!pending) {
      pending = prepareAsset(row, key, isMacro, cacheKey);
      preparing.set(cacheKey, pending);
    }
    try { return await pending; }
    finally { if (preparing.get(cacheKey) === pending) preparing.delete(cacheKey); }
  }

  async function prepareAsset(row, key, isMacro, cacheKey) {
    const a = assetMap.get(key);
    if (!a) throw new Error(`Unknown assetKey: ${key}`);
    const url = new URL(a.file, root);
    let sourceHash = a.sha256 || null, glb = null;
    if (cityArt && key === ORIGINAL_CITY_GROUND) {
      // Keep original city row id, position and scale (its ground is the only substituted geometry).
      try {
        const response = await fetch(new URL(CITY_GROUND_URL, root));
        if (!response.ok) throw Error('City network HTTP '+response.status);
        glb = parseGLB(await response.arrayBuffer());
        sourceHash = null; // original provenance pin never passed as if the replacement had the same bytes
      } catch (error) { warnArtOnce('city street network', error); }
    }
    if (!glb) {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${a.file}`);
      glb = parseGLB(await resp.arrayBuffer());
    }
    if(row.legRise){fitLegs(glb,row);sourceHash=null;}
    if (cityArt) {
      try {
        const oldBin=glb.bin;
        await polishFacade(key,glb);
        if(glb.bin!==oldBin) sourceHash = null;
      }
      catch (error) { warnArtOnce(key,error); }
    }
    if (row.surface) {
      // A stale export or interrupted artwork request must not lock the player out of a lesson.
      try { await applyGroundPlate(glb, row.surface); }
      catch (error) { warnArtOnce(row.surface, error); }
    }
    let overrides = null;
    if (a.sourceRef && a.sourceRef.startsWith('B-wide-staggered-crown-strict-v3')) {
      overrides = Object.fromEntries(
        (glb.json.materials || [])
          .filter((m) => Object.hasOwn(glassPalette, m.name))
          .map((m) => {
            const p = glassPalette[m.name];
            return [m.name, {
              baseColorLinear: p.baseColorLinear,
              metallic: p.metallic,
              roughness: p.roughness,
              ior: p.ior,
              coatWeight: p.coatWeight,
              coatRoughness: p.coatRoughness,
            }];
          })
      );
    }
    if (warmLook) overrides = warmMaterialOverrides(a, glb.json.materials, overrides);
    if (row.cityFineEarth) overrides = attachGroundMicroDetail(glb, overrides);
    const data = await renderer.prepare(cacheKey, glb, {
      sourceSHA256: sourceHash,
      materialOverrides: overrides,
      transientMacro: isMacro,
    });
    prepared.set(cacheKey, data);
    return data;
  }

  async function ensureGroupsLoaded(groupNames, label = '', workGroups = null) {
    let rows = [];
    for (const gn of groupNames) {
      const list = manifest.groups[gn] || [];
      for (const r of list) rows.push({ ...r, _group: gn });
    }
    if(workGroups) {
      // Stage the pipe depot once the crane arrives. Original placements only.
      if(cityArt && workGroups.includes('site.crane') && workGroups.includes('site.materials.west')
          && !workGroups.includes('site.materials.central')&&!workGroups.includes('site.early-service-yard')){
        for(const row of manifest.groups['site.materials.central']){
          if(!/^(vis-(cabin|ring_stack|precast_ring|pipe_bundle_600|pipe_bundle_250|gravel_heap|reel_steel|reel_timber|sorted_offcuts|rubble_skip|pallet_stack|works_sign)|rough-(ruts-east|pile-east|pipes-east)|stock-\d+)$/.test(row.id))continue;
          if(row.measurementTarget||!row.visualOnly||rows.some(x=>x.id===row.id))continue;
          rows.push({...row,_group:'site.crane',excludeFromSurveyRays:true});
        }
      }
      rows=decorateWorkRows(rows,workGroups);
      if(cityArt) rows=citySurfaceRows(rows,workGroups);
    }
    // Load unique assets in small parallel batches for fast first paint
    const missing = [];
    const seen = new Set();
    for (const r of rows) {
      if (!instances.has(r.id) && !seen.has(r.id)) {
        seen.add(r.id);
        missing.push(r);
      }
    }
    for (let i = 0; i < missing.length; i += 10) {
      const chunk = missing.slice(i, i + 10);
      await Promise.all(chunk.map(async (row) => {
        let data;
        try { data = await ensurePrepared(row); }
        catch (error) {
          if (row.assetKey !== BAY_ASSET.key) throw error;
          warnArtOnce(row.assetKey, error);
          return;
        }
        if (!instances.has(row.id)) {
          renderer.instance(row, data);
          renderer.setAssetVisible(row.id, false);
          instances.set(row.id, {
            assetKey: row.assetKey,
            row,
            basePos: (row.position || [0, 0, 0]).slice(),
            baseRot: (row.rotation || [0, 0, 0]).slice(),
            baseScale: (row.scale || [1, 1, 1]).slice(),
          });
        }
      }));
      if(label&&parent!==window)parent.postMessage({type:'field:assets',done:Math.min(i+chunk.length,missing.length),total:missing.length},location.origin);
      if (label) onLoadProgress(label);
    }
    return rows;
  }

  function applyGroupRows(rows) {
    // Stages 9–13 include the identical west tracks in two consecutive work packages.
    // Keep the early instance on its own and prefer the permanent one when both exist.
    if(rows.some(r=>r.id==='rough-ruts-west')){
      rows=rows.filter(r=>r.id!=='vis-early-mob-ruts-west');
    }
    const nextIds = new Set(rows.map((r) => r.id));
    for (const id of activeIds) {
      if (!nextIds.has(id)) {
        renderer.setAssetVisible(id, false);
      }
    }
    for (const r of rows) {
      const rec = instances.get(r.id);
      if (!rec) continue;
      // Restore base transform cleanly (important after Intro reverse disassembly!)
      renderer.updateAssetTransform(r.id, {
        position: rec.basePos,
        rotation: rec.baseRot,
        scale: rec.baseScale,
      });
      if (r.nodePrefixMask && r.nodePrefixMask.length > 0 && typeof renderer.setNodeVisible === 'function') {
        renderer.setAssetVisible(r.id, false);
        for (const pref of r.nodePrefixMask) {
          renderer.setNodeVisible(r.id, pref, true);
        }
      } else {
        renderer.setAssetVisible(r.id, true);
      }
    }
    activeIds.clear();
    for (const id of nextIds) activeIds.add(id);
  }

  function isViewportVisible() {
    return !worldPaused && !document.hidden && canvas.clientWidth > 0 && canvas.clientHeight > 0;
  }

  let pendingVisibleDraw = false;
  const capturedMissionPhotos = new Set();
  function captureSitePhoto(missionId, requestId = null) {
    try {
      if (!canvas.width || !canvas.height) return null;
      // Never upscale a soft source; keep high-density photos bounded in the mission cache.
      const photoW = quality === 'high' ? 960 : quality === 'normal' ? 720 : 560;
      const w = quality ? Math.max(1,Math.floor(Math.min(photoW,canvas.width,Math.sqrt(1000000*canvas.width/canvas.height)))) : 560;
      const h = Math.max(1,Math.round(w * canvas.height / canvas.width));
      const off = document.createElement('canvas');
      off.width = w; off.height = h;
      const ctx2d = off.getContext('2d');
      if (!ctx2d) return null;
      ctx2d.drawImage(canvas, 0, 0, w, h);
      const dataUrl = off.toDataURL('image/jpeg', quality==='high' ? 0.90 : quality==='normal' ? 0.86 : 0.80);
      if (dataUrl && dataUrl.length > 2000) {
        emitter.emit(SCENE_EVENTS.PHOTO_CAPTURED, { missionId, requestId, dataUrl });
        return dataUrl;
      }
    } catch {}
    return null;
  }
  function draw(forceShadow = false) {
    if (worldPaused || !canvas.clientWidth || !canvas.clientHeight) {
      pendingVisibleDraw = true;
      return;
    }
    pendingVisibleDraw = false;
    const t0 = performance.now();
    renderer.render({
      position: cam.position,
      target: cam.target,
      fov: cam.fov || 48,
      id: 'VIS_ART_ONLY',
      notInstrumentOcular: true,
      visualOnly: true,
    }, { forceShadow, macroProfile: EARLY_FAR_PROFILE });
    const cpuMs = performance.now() - t0;
    frameTimes.push(cpuMs);
    if (frameTimes.length > 60) frameTimes.shift();
    recordRenderedFrame(t0, cpuMs);
  }

  function setCameraPose(pose, render = true) {
    cam = {
      position: pose.position.slice(),
      target: pose.target.slice(),
      fov: pose.fov || 48,
    };
    if (render) draw(false);
  }

  // Stylized kinematic reverse disassembly for Intro (VIS-05!)
  const introTowerRows = manifest.groups['tower.complete'] || [];
  const introAmberRows = manifest.groups['amber.work-30'] || [];
  const introLandRows = manifest.groups['landscape.masterplan.final'] || [];
  const groveGrowth=new Map();
  const introBareRows = [];
  for (const gn of ['terrain.bare', 's00-survey-pads', 'intro.m3.k1','outer.grove','cinema.1']) {
    for (const r of (manifest.groups[gn] || [])) introBareRows.push(r);
  }

  const DISASSEMBLY_CUTOFFS = {
    'tower.chunk.crown': 0.72,
    'tower.chunk.floors-36-36': 0.74,
    'tower.chunk.floors-34-35': 0.76,
    'tower.chunk.floors-32-33': 0.78,
    'tower.chunk.floors-30-31': 0.80,
    'tower.chunk.floors-28-29': 0.82,
    'tower.chunk.floors-26-27': 0.84,
    'tower.chunk.floors-21-25': 0.89,
    'tower.chunk.floors-16-20': 0.93,
    'tower.chunk.floors-11-15': 0.96,
    'tower.chunk.floors-06-10': 0.98,
    'tower.chunk.floors-01-05': 0.995,
    'landscape.masterplan.final': 0.92,
  };
  const introChunkVis = new Map();
  let lastTerrainZ = null;
  let bareStreamPromise = null, skipRequested = false;
  let deferredCityStreamStarted = false;

  function isCriticalIntroRow(r) {
    if (!deferredOuterIds.has(r.id)) return true;
    return r.id === 'forest-horizon' || r.assetKey === ORIGINAL_CITY_GROUND;
  }

  async function ensureIntroCriticalReady(label = 'Подготавливаем площадку…', seq = loadSeq) {
    const compRows = [];
    for (const gn of manifest.intro.completedGroups) {
      for (const r of (manifest.groups[gn] || [])) {
        if (gn === 'city.exterior' && !isCriticalIntroRow(r)) continue;
        compRows.push({ ...r, _group: gn });
      }
    }
    const missing = [];
    const seen = new Set();
    for (const r of compRows) {
      if (!instances.has(r.id) && !seen.has(r.id)) {
        seen.add(r.id);
        missing.push(r);
      }
    }
    bootWaterfall.criticalCount = missing.length;
    bootWaterfall.criticalCityCount = compRows.filter((r) => r._group === 'city.exterior').length;
    bootWaterfall.deferredCityCount = (manifest.groups['city.exterior'] || []).length - bootWaterfall.criticalCityCount;

    const t0 = performance.now();
    for (let i = 0; i < missing.length; i += 10) {
      if(seq !== loadSeq)return null;
      const chunk = missing.slice(i, i + 10);
      // Start the next batch during decode. Instance order remains deterministic.
      if(!navigator.connection?.saveData)for(const r of missing.slice(i+10,i+14))ensurePrepared(r).catch(()=>{});
      await Promise.all(chunk.map(async (row) => {
        let data;
        try { data = await ensurePrepared(row); }
        catch (error) {
          if (row.assetKey !== BAY_ASSET.key) throw error;
          warnArtOnce(row.assetKey, error);
          return;
        }
        if (!instances.has(row.id)) {
          renderer.instance(row, data);
          renderer.setAssetVisible(row.id, false);
          instances.set(row.id, {
            assetKey: row.assetKey,
            row,
            basePos: (row.position || [0, 0, 0]).slice(),
            baseRot: (row.rotation || [0, 0, 0]).slice(),
            baseScale: (row.scale || [1, 1, 1]).slice(),
          });
        }
      }));
      if(seq !== loadSeq)return null;
      if(label&&parent!==window)parent.postMessage({type:'field:assets',done:Math.min(i+chunk.length,missing.length),total:missing.length},location.origin);
      if (label) onLoadProgress(label);
    }
    if (bootWaterfall.criticalGlbMs === null) {
      bootWaterfall.criticalGlbMs = Math.round(performance.now() - t0);
    }
    return compRows;
  }

  function startIntroBackgroundStreaming() {
    if (!bareStreamPromise) {
      bareStreamPromise = (async () => {
        const bareRows = [];
        const seen = new Set();
        for (const r of introBareRows) {
          if (!instances.has(r.id) && !seen.has(r.id)) {
            seen.add(r.id);
            bareRows.push(r);
          }
        }
        for (let i = 0; i < bareRows.length; i += 2) {
          const batch = bareRows.slice(i, i + 2);
          await Promise.all(batch.map(async (row) => {
            if (instances.has(row.id)) return;
            try {
              const data = await ensurePrepared(row);
              if (!instances.has(row.id)) {
                renderer.instance(row, data);
                renderer.setAssetVisible(row.id, false);
                instances.set(row.id, {
                  assetKey: row.assetKey,
                  row,
                  basePos: (row.position || [0, 0, 0]).slice(),
                  baseRot: (row.rotation || [0, 0, 0]).slice(),
                  baseScale: (row.scale || [1, 1, 1]).slice(),
                });
              }
            } catch (err) {
              warnArtOnce('bgBare:' + row.assetKey, err);
            }
          }));
          if (!skipRequested && i + 2 < bareRows.length) await new Promise((res) => setTimeout(res, 120));
        }
        if (bootWaterfall.bgBareDoneMs === null) {
          bootWaterfall.bgBareDoneMs = Math.round(performance.now() - bootStart);
        }
        // Once bare K1 rows are resident, quietly stream far outer-blocks (> 320 m).
        if (!deferredCityStreamStarted) {
          deferredCityStreamStarted = true;
          void (async()=>{
          const farRows = (manifest.groups['city.exterior'] || []).filter((r) => deferredOuterIds.has(r.id) && !instances.has(r.id));
          bootWaterfall.deferredCount = bareRows.length + farRows.length;
          for (let i = 0; i < farRows.length; i += 4) {
            const batch = farRows.slice(i, i + 4);
            await Promise.all(batch.map(async (row) => {
              if (instances.has(row.id)) return;
              try {
                const data = await ensurePrepared(row);
                if (!instances.has(row.id)) {
                  renderer.instance(row, data);
                  renderer.setAssetVisible(row.id, introActive);
                  if (introActive) activeIds.add(row.id);
                  instances.set(row.id, {
                    assetKey: row.assetKey,
                    row,
                    basePos: (row.position || [0, 0, 0]).slice(),
                    baseRot: (row.rotation || [0, 0, 0]).slice(),
                    baseScale: (row.scale || [1, 1, 1]).slice(),
                  });
                }
              } catch (err) {
                warnArtOnce('bgFar:' + row.assetKey, err);
              }
            }));
            if (i + 4 < farRows.length) await new Promise((res) => setTimeout(res, 140));
          }
          if (bootWaterfall.bgFarCityDoneMs === null) {
            bootWaterfall.bgFarCityDoneMs = Math.round(performance.now() - bootStart);
          }
          })().catch(err=>warnArtOnce('city stream',err));
        }
      })();
    }
    return bareStreamPromise;
  }

  function applyIntroDisassembly(k) {
    const [d0, d1] = manifest.intro.disassemblyWindow || [0.50, 0.82];
    const r = k <= d0 ? 0 : k >= d1 ? 1 : (k - d0) / Math.max(1e-6, d1 - d0);

    // Continuous shadow updates during disassembly are handled inside renderer.setFlight(r).
    renderer.setFlight(r);

    // Keep terrain.bare gently recessed beneath the plaza until pavers peel back (ZERO pop-in!).
    const wantBare = instances.has('terrain.bare');
    const wantProps = r > 0.78;
    if (wantBare) {
      // Avoid coplanar surfaces while the asphalt slab (base Z=0) is present.
      const tRise = Math.min(1, r / DISASSEMBLY_CUTOFFS['landscape.masterplan.final']);
      const eRise = tRise * tRise * (3 - 2 * tRise);
      const nextZ = r < DISASSEMBLY_CUTOFFS['landscape.masterplan.final']
        ? -0.025 - 0.015 * (1 - eRise) : 0;
      if (lastTerrainZ === null || Math.abs(nextZ - lastTerrainZ) > 0.002) {
        lastTerrainZ = nextZ;
        const tRec = instances.get('terrain.bare');
        if (tRec) {
          renderer.updateAssetTransform('terrain.bare', {
            position: [tRec.basePos[0], tRec.basePos[1], tRec.basePos[2] + nextZ],
            rotation: tRec.baseRot,
            scale: tRec.baseScale,
          });
        }
      }
    }
    // Grow newly streamed trees from the trunk foot. No moves of survey objects.
    if(r>.52 || groveGrowth.size){
      for(const row of introBareRows){
        if(!row.visualOnly || !/birch|hedge|cin-1-tree-/.test(row.id))continue;
        const rec=instances.get(row.id);
        if(!rec)continue;
        const phase=(row.id.charCodeAt(row.id.length-1)%5)*.021;
        const t=Math.max(0,Math.min(1,(r-.52-phase)/.35)),k=t*t*(3-2*t);
        if(groveGrowth.get(row.id)===k)continue;
        groveGrowth.set(row.id,k);
        renderer.setAssetVisible(row.id,k>=.02);
        if(k>=.02)renderer.updateAssetTransform(row.id,{position:rec.basePos,rotation:rec.baseRot,
          scale:rec.baseScale.map((a,i)=>a*(i===2?k:Math.pow(k,.78)))});
      }
    }
    if (bareVisible !== wantBare || propsVisible !== wantProps) {
      bareVisible = wantBare;
      propsVisible = wantProps;
      for (const row of introBareRows) {
        if (!instances.has(row.id)) continue;
        if(!groveGrowth.has(row.id))renderer.setAssetVisible(row.id, row.id === 'terrain.bare' ? wantBare : wantProps);
      }
    }
    for (const row of [...introTowerRows, ...introAmberRows, ...introLandRows]) {
      const cut = DISASSEMBLY_CUTOFFS[row.id] ?? 0.95;
      const want = r < cut;
      if (introChunkVis.get(row.id) !== want) {
        introChunkVis.set(row.id, want);
        if (want && row.nodePrefixMask?.length) {
          renderer.setAssetVisible(row.id, false);
          for (const prefix of row.nodePrefixMask) renderer.setNodeVisible(row.id, prefix, true);
        } else {
          renderer.setAssetVisible(row.id, want);
        }
      }
    }
    finished = r >= 1;
  }
  let finished=null,bareVisible=null,propsVisible=null;
  let currentTimelapseGroups = [];
  let fleetClockSec = 0;
  let manualFleetTime = null;
  const SCALE_STEPS = [1.0, 0.85, 0.75, 0.67, 0.60];
  let adaptiveScale = !quality && lookParams.get('adaptive') !== '0';
  let scaleIdx = 0;
  let internalScale = SCALE_STEPS[0];
  let dtEmaMs = 16.67;
  let cpuEmaMs = 6.0;
  let gpuEmaMs = null;
  let gpuP95Ms = null;
  const gpuWindow = [];
  let lastRenderNow = 0;
  let slowFrames = 0;
  let fastFrames = 0;
  let lastScaleApplyMs = 0;
  let scaleChanges = 0;
  let renderedFrames = 0;

  function resetAdaptiveTransient() {
    lastRenderNow = 0;
    slowFrames = 0;
    fastFrames = 0;
  }

  function applyScale() {
    renderer.setPixelRatio(computeEffectiveRatio(internalScale));
    const targetShadow = (isLite || internalScale <= 0.76) ? 1024 : 1536;
    renderer.setShadowSize?.(targetShadow);
    scaleChanges++;
  }

  function recordRenderedFrame(now, cpuMs) {
    renderedFrames++;
    if (!Number.isFinite(cpuMs) || cpuMs < 0 || cpuMs > 250) return;
    cpuEmaMs = cpuEmaMs * 0.85 + cpuMs * 0.15;
    if (lastRenderNow > 0) {
      const dt = now - lastRenderNow;
      if (dt >= 4 && dt <= 140) {
        dtEmaMs = dtEmaMs * 0.85 + dt * 0.15;
      } else if (dt > 140) {
        // Pause/tab-switch gap: do not pollute EMA
        slowFrames = 0;
        fastFrames = 0;
      }
    }
    lastRenderNow = now;

    const gMs = renderer.getLastGpuMs?.();
    if (typeof gMs === 'number' && Number.isFinite(gMs) && gMs > 0 && gMs < 250) {
      gpuEmaMs = gpuEmaMs === null ? gMs : (gpuEmaMs * 0.85 + gMs * 0.15);
      gpuWindow.push(gMs);
      if (gpuWindow.length > 24) gpuWindow.shift();
      const sorted = gpuWindow.slice().sort((a, b) => a - b);
      gpuP95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    }

    if (!adaptiveScale) return;
    const hasGpu = gpuP95Ms !== null && gpuWindow.length >= 6;
    const isSlow = hasGpu
      ? (gpuP95Ms > 16.0 || cpuEmaMs > 13.0 || dtEmaMs > 19.5)
      : (cpuEmaMs > 13.0 || dtEmaMs > 19.5);
    const isFast = hasGpu
      ? (gpuP95Ms < 11.2 && cpuEmaMs < 8.5 && dtEmaMs < 17.5)
      : (cpuEmaMs < 7.5 && dtEmaMs < 17.2);

    if (isSlow) {
      slowFrames++;
      fastFrames = 0;
      if (slowFrames >= 5 && scaleIdx < SCALE_STEPS.length - 1 && now - lastScaleApplyMs >= 400) {
        const jump = ((hasGpu && gpuP95Ms > 35) || dtEmaMs > 40) ? 2 : 1;
        scaleIdx = Math.min(SCALE_STEPS.length - 1, scaleIdx + jump);
        internalScale = SCALE_STEPS[scaleIdx];
        applyScale();
        slowFrames = 0;
        lastScaleApplyMs = now;
      }
    } else if (isFast) {
      fastFrames++;
      slowFrames = 0;
      const needFast = hasGpu ? 45 : 60;
      if (fastFrames >= needFast && scaleIdx > 0 && now - lastScaleApplyMs >= 2500) {
        scaleIdx--;
        internalScale = SCALE_STEPS[scaleIdx];
        applyScale();
        fastFrames = 0;
        lastScaleApplyMs = now;
      }
    } else {
      slowFrames = 0;
      fastFrames = 0;
    }
  }

  let ambientRaf = 0;
  let lastAmbientMs = 0;
  const ambientOriginMs = performance.now();
  const vehSh = new Float32Array(32);
  const vehSz = new Float32Array(32);

  function hasMovingActive() {
    for (const id of SITE_FLEET_IDS) if (activeIds.has(id)) return true;
    for (const car of (manifest.cityTraffic || [])) if (activeIds.has(car.id)) return true;
    return false;
  }

  function updateMovingVehicles(tSec) {
    if (!cityArt) return;
    const t = Number.isFinite(tSec) ? tSec : 0;
    for (const car of (manifest.cityTraffic || [])) {
      const rec = instances.get(car.id);
      if (!rec || !activeIds.has(car.id)) continue;
      const [x, y, z] = rec.basePos;
      const sign = Math.cos(rec.baseRot[2]);
      const span = 290;
      const wrapped = (((x - (-115) + sign * car.speed * t) % span) + span) % span - 115;
      renderer.updateAssetTransform(car.id, {
        position: [wrapped, y, z],
        rotation: rec.baseRot,
        scale: rec.baseScale,
      });
    }
    updateSiteFleet(t, activeIds, instances, renderer, vehSh, vehSz);
    renderer.setVehicleShadows?.(vehSh, vehSz);
  }

  function stopAmbientLoop() {
    if (ambientRaf) { cancelAnimationFrame(ambientRaf); ambientRaf = 0; }
    lastAmbientMs = 0;
  }

  function ambientTick(now) {
    if (worldPaused || !cityArt) { ambientRaf = 0; lastAmbientMs = 0; return; }
    ambientRaf = requestAnimationFrame(ambientTick);
    if (!sceneReady || !isViewportVisible() || director.isPlaying() || director.isReducedMotion() || drag || manualFleetTime !== null) {
      lastAmbientMs = 0;
      return;
    }
    if (!hasMovingActive()) return;
    // Throttle static-camera station idle redraws to ~18 Hz (saves GPU while reading SMS).
    if (lastAmbientMs && now - lastAmbientMs < 55) return;
    lastAmbientMs = now;
    fleetClockSec = (now - ambientOriginMs) * 0.001;
    updateMovingVehicles(fleetClockSec);
    draw(false);
  }

  function startAmbientLoop() {
    if (!worldPaused && !ambientRaf && cityArt && typeof requestAnimationFrame === 'function') {
      lastAmbientMs = 0;
      ambientRaf = requestAnimationFrame(ambientTick);
    }
  }
  const onVisChange = () => {
    resetAdaptiveTransient();
    lastAmbientMs = 0;
    if (!document.hidden && pendingVisibleDraw && isViewportVisible()) {
      pendingVisibleDraw = false;
      draw(true);
    }
  };
  document.addEventListener('visibilitychange', onVisChange);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (pendingVisibleDraw && isViewportVisible()) {
      pendingVisibleDraw = false;
      resetAdaptiveTransient();
      lastAmbientMs = 0;
      draw(true);
    }
  }) : null;
  ro?.observe(canvas);
  let preloadTimer = 0;
  function cancelPreload() {
    if (preloadTimer) { clearTimeout(preloadTimer); preloadTimer = 0; }
  }
  function schedulePreloadNext(ordinal) {
    cancelPreload();
    const nextOrd = ordinal + 1;
    if (nextOrd > 20 || nextOrd >= manifest.stages.length) return;
    const nextStage = manifest.stages.find((x) => x.ordinal === nextOrd);
    if (!nextStage) return;
    const grpSet = [...new Set([...(nextStage.beforeGroups || []), ...(nextStage.activeGroups || [])])];
    const candidates = [];
    const seen = new Set();
    for (const gn of grpSet) {
      for (const r of (manifest.groups[gn] || [])) {
        if (!instances.has(r.id) && !seen.has(r.id)) {
          seen.add(r.id);
          candidates.push(r);
        }
      }
    }
    if (!candidates.length) return;
    let idx = 0;
    const step = async () => {
      preloadTimer = 0;
      if (director.isPlaying() || !isViewportVisible()) {
        preloadTimer = setTimeout(step, 500);
        return;
      }
      const batch = candidates.slice(idx, idx + 2);
      idx += 2;
      for (const row of batch) {
        if (instances.has(row.id)) continue;
        try {
          const data = await ensurePrepared(row);
          if (!instances.has(row.id)) {
            renderer.instance(row, data);
            renderer.setAssetVisible(row.id, false);
            instances.set(row.id, {
              assetKey: row.assetKey,
              row,
              basePos: (row.position || [0, 0, 0]).slice(),
              baseRot: (row.rotation || [0, 0, 0]).slice(),
              baseScale: (row.scale || [1, 1, 1]).slice(),
            });
          }
        } catch (err) {
          warnArtOnce('preload:' + row.assetKey, err);
        }
      }
      if (idx < candidates.length) preloadTimer = setTimeout(step, 180);
    };
    preloadTimer = setTimeout(step, 600);
  }

  window.addEventListener('pagehide', () => {
    cancelPreload();
    if (ambientRaf) { cancelAnimationFrame(ambientRaf); ambientRaf = 0; }
    document.removeEventListener('visibilitychange', onVisChange);
    ro?.disconnect();
    try { renderer.dispose?.(); } catch {}
  });

  // Intro's last frame is not a verified mission state. Complete real F01-before
  // loading before any dispatch, without replaying the original final approach.
  async function finishLiveIntro(pose,spec,skipped){
    if(spec.seq!==loadSeq)return;
    const seq=spec.seq,requestId=spec.requestId??activeRequestId;
    skipRequested=true;
    try{
      await startIntroBackgroundStreaming();
      if(seq!==loadSeq)return;
      const st=await loadMission('F01',{phase:'before',playFlyover:false,requestId,introArrivalPose:pose});
      if(!st||seq+1!==loadSeq||activeRequestId!==requestId||curOrdinal!==1||curPhase!=='before'||!sceneReady)return;
      const meta={seq:loadSeq,requestId};
      emitter.emit(skipped?SCENE_EVENTS.FLYOVER_SKIPPED:SCENE_EVENTS.FLYOVER_COMPLETED,{missionId:'INTRO',stationId:'K1',skipped,...meta});
      emitter.emit(SCENE_EVENTS.READY_FOR_DISPATCH,{missionId:'F01',stationId:'K1',fromIntro:true,settledHoldMs:skipped?0:Number(spec.stillnessHoldMs)||0,autoNavigateInstrument:false,...meta});
    }catch(error){
      if(activeRequestId!==requestId)return;
      introActive=false;sceneReady=false;
      emitter.emit('geolab:scene:error',{missionId:'F01',stationId:'K1',seq:loadSeq,requestId,message:String(error)});
    }
  }

  const director = createFlyoverDirector({
    onFrame: (k, pose, spec) => {
      setCameraPose(pose, false);
      if (spec.kind === 'intro') {
        const caps = manifest.intro.captions || [];
        let capText = '';
        for (const c of caps) if (k >= c.t) capText = c.text;
        onCaption(capText, k);
        applyIntroDisassembly(k);
      } else if (spec.kind === 'mission' && currentTimelapseGroups.length > 0) {
        // Aggregated shared-chunk timelapse (fixes Dot C02: never hide active shared IDs!)
        const idx = Math.min(currentTimelapseGroups.length - 1, Math.floor(k * currentTimelapseGroups.length));
        applyTimelapseFrame(renderer, manifest.groups, currentTimelapseGroups, idx);
        onCaption(`Межэтапное возведение каркаса · этаж ${idx + 1} из ${currentTimelapseGroups.length} → выход на Г06`, 0.92);
      }
      if ((spec.kind === 'mission' || spec.kind === 'intro') && cityArt) {
        const dur = Number(spec.durationMs) || 14000;
        fleetClockSec = manualFleetTime !== null ? manualFleetTime : (k * dur) / 1000;
        updateMovingVehicles(fleetClockSec);
      }
      // loadMission has already drawn the initial pose of the short flight.
      if (!(missionOnly && spec.kind === 'mission' && k === 0)) draw(false);
      if ((spec.kind === 'mission' && k >= 0.45 && k <= 0.72) || (spec.kind === 'intro' && k >= 0.90 && k <= 0.97)) {
        const pMid = spec.missionId || manifest.stages[curOrdinal]?.missionId || 'F01';
        const pKey = (spec.kind === 'intro' ? 'INTRO:' : '') + pMid;
        if (!capturedMissionPhotos.has(pKey)) {
          capturedMissionPhotos.add(pKey);
          captureSitePhoto(pMid, spec.requestId ?? activeRequestId);
        }
      }
      if(cinema && parent!==window)parent.postMessage({type:'cinema-frame',k,kind:spec.kind,durationMs:spec.durationMs,vp:globalThis.__shotVP,requestId:spec.requestId??activeRequestId},location.origin);
    },
    onStillness: (pose, spec, holdMs) => {
      onCaption('Станция K1 · Готово к первому заданию F01', 1.0);
      applyIntroDisassembly(1.0);
      draw(false);
      // Keep the genuine one-second final cinematic hold visible. The actual
      // station-arrived event follows verified F01-before loading.
    },
    onComplete: (pose, spec) => {
      if ((spec.seq ?? loadSeq) !== loadSeq) return; // Reject stale completion
      const mid = spec.missionId || manifest.stages[curOrdinal]?.missionId || 'F01';
      const sid = spec.stationId || manifest.stages[curOrdinal]?.stationId || 'K1';
      const meta = { seq: spec.seq ?? loadSeq, requestId: spec.requestId ?? activeRequestId };
      if (spec.kind === 'intro') {
        void finishLiveIntro(pose,spec,false);
      } else if (spec.kind === 'training-tour') {
        const stCur = manifest.stages[curOrdinal];
        if (stCur?.stationCamera) { setCameraPose(stCur.stationCamera, false); draw(false); }
        emitter.emit(SCENE_EVENTS.TRAINING_TOUR_COMPLETED, { missionId: mid, stationId: sid, skipped: false, ...meta });
      } else {
        emitter.emit(SCENE_EVENTS.FLYOVER_COMPLETED, { missionId: mid, stationId: sid, skipped: false, ...meta });
        emitter.emit(SCENE_EVENTS.STATION_ARRIVED, { missionId: mid, stationId: sid, skipped: false, ...meta });
        emitter.emit(SCENE_EVENTS.READY_FOR_DISPATCH, { missionId: mid, stationId: sid, autoNavigateInstrument: false, ...meta });
      }
    },
    onSkip: (pose, spec) => {
      if ((spec.seq ?? loadSeq) !== loadSeq) return; // Reject stale skip
      const mid = spec.missionId || manifest.stages[curOrdinal]?.missionId || 'F01';
      const sid = spec.stationId || manifest.stages[curOrdinal]?.stationId || 'K1';
      const meta = { seq: spec.seq ?? loadSeq, requestId: spec.requestId ?? activeRequestId };
      if (spec.kind === 'intro') {
        void finishLiveIntro(pose,spec,true);
      } else if (spec.kind === 'training-tour') {
        const stCur = manifest.stages[curOrdinal];
        if (stCur?.stationCamera) { setCameraPose(stCur.stationCamera, false); draw(false); }
        emitter.emit(SCENE_EVENTS.TRAINING_TOUR_COMPLETED, { missionId: mid, stationId: sid, skipped: true, ...meta });
      } else {
        if (!missionOnly) draw(true);
        emitter.emit(SCENE_EVENTS.FLYOVER_SKIPPED, { missionId: mid, stationId: sid, skipped: true, ...meta });
        emitter.emit(SCENE_EVENTS.STATION_ARRIVED, { missionId: mid, stationId: sid, skipped: true, ...meta });
        emitter.emit(SCENE_EVENTS.READY_FOR_DISPATCH, { missionId: mid, stationId: sid, autoNavigateInstrument: false, ...meta });
      }
    },
  });

  async function playIntro({ instant = false, requestId = null } = {}) {
    director.stop();
    resetAdaptiveTransient();
    const seq = ++loadSeq;
    activeRequestId = requestId;
    pendingSkip = false;
    skipRequested=false;
    sceneReady=false;
    standbyPending = false;
    finished = bareVisible = propsVisible = null;
    lastTerrainZ = null;
    introChunkVis.clear();groveGrowth.clear();
    renderer.setFlight(0);
    introActive = true;
    currentTimelapseGroups = [];

    const compRows = await ensureIntroCriticalReady('Подготавливаем площадку…',seq);
    if(!compRows||seq!==loadSeq)return null;
    window.dispatchEvent(new Event('field:first-draw'));
    await visualsReadyPromise;
    if (seq !== loadSeq) return null; // Stale request aborted safely!

    const bareIds = new Set(introBareRows.map((r) => r.id));
    applyGroupRows(compRows);
    for (const bid of bareIds) if (instances.has(bid)) renderer.setAssetVisible(bid, false);
    if (cinema) {
      const startPose = director.seek(0, {
        kind: 'intro', film: cinema, durationMs: manifest.intro.durationMs,
        posKeys: manifest.intro.posKeys, targetKeys: manifest.intro.targetKeys, fov: manifest.intro.fov,
      });
      if (startPose) setCameraPose(startPose, false);
    }
    draw(true);
    sceneReady = true;
    bootWaterfall.shaderTimings = renderer.getBootShaderTimings?.() || null;
    scheduleDeferredShaders();
    if (bootWaterfall.firstFrameMs === null) {
      bootWaterfall.firstFrameMs = Math.round(performance.now() - bootStart);
    }
    if (bootWaterfall.introStartMs === null) {
      bootWaterfall.introStartMs = Math.round(performance.now() - bootStart);
    }

    // Begin non-blocking background streaming of bare K1 assets (priority) & far outer-blocks!
    startIntroBackgroundStreaming();

    emitter.emit(SCENE_EVENTS.FLYOVER_STARTED, { missionId: 'INTRO', stationId: 'K1', durationMs: manifest.intro.durationMs, seq, requestId });
    const runInstant = Boolean(instant || pendingSkip);
    pendingSkip = false;
    director.play({
      kind: 'intro',film:cinema,
      missionId: 'F01',
      stationId: 'K1',
      seq,
      requestId,
      durationMs: manifest.intro.durationMs,
      stillnessHoldMs: manifest.intro.stillnessHoldMs,
      posKeys: manifest.intro.posKeys,
      targetKeys: manifest.intro.targetKeys,
      fov: manifest.intro.fov,
    }, { instant: runInstant });
    return { seq, requestId };
  }

  async function seekIntro(k) {
    if (!introActive) {
      const compRows = await ensureIntroCriticalReady('');
      await visualsReadyPromise;
      await startIntroBackgroundStreaming();
      applyGroupRows(compRows);
      finished = bareVisible = propsVisible = null;
      lastTerrainZ = null;
      introChunkVis.clear();groveGrowth.clear();
      renderer.setFlight(0);
      introActive = true;
    }
    return director.seek(k, {
      kind: 'intro',film:cinema,
      durationMs: manifest.intro.durationMs,
      posKeys: manifest.intro.posKeys,
      targetKeys: manifest.intro.targetKeys,
      fov: manifest.intro.fov,
    });
  }

  async function loadMission(ordinalOrId, { phase = 'after', playFlyover = false, instantFlyover = false, requestId = null, introArrivalPose = null } = {}) {
    // Intro Standby Boot: intercept ONLY the very first boot load behind the mode selector
    // so Frame 1 of Intro pre-warms immediately instead of downloading unused stage=1 assets!
    if (standbyPending && !playFlyover) {
      standbyPending = false;
      const seq = ++loadSeq;
      activeRequestId = requestId;
      finished = bareVisible = propsVisible = null;
      lastTerrainZ = null;
      introChunkVis.clear();groveGrowth.clear();
      renderer.setFlight(0);
      introActive = true;
      const compRows = await ensureIntroCriticalReady('Подготавливаем площадку…');
      await visualsReadyPromise;
      if (seq !== loadSeq) return null;
      const bareIds = new Set(introBareRows.map((r) => r.id));
      applyGroupRows(compRows);
      for (const bid of bareIds) if (instances.has(bid)) renderer.setAssetVisible(bid, false);
      if (cinema) {
        const pose0 = director.seek(0, {
          kind: 'intro', film: cinema, durationMs: manifest.intro.durationMs,
          posKeys: manifest.intro.posKeys, targetKeys: manifest.intro.targetKeys, fov: manifest.intro.fov,
        });
        if (pose0) setCameraPose(pose0, false);
      }
      draw(true);
      sceneReady = true;
      bootWaterfall.shaderTimings = renderer.getBootShaderTimings?.() || null;
      scheduleDeferredShaders();
      if (bootWaterfall.firstFrameMs === null) {
        bootWaterfall.firstFrameMs = Math.round(performance.now() - bootStart);
      }
      startIntroBackgroundStreaming();
      emitter.emit(SCENE_EVENTS.READY, {
        ordinal: 0,
        missionId: 'F01',
        stationId: 'K1',
        phase: 'intro-standby',
        sceneReady: true,
        seq,
        requestId,
      });
      return { seq, standby: true };
    }
    standbyPending = false;
    director.stop();
    resetAdaptiveTransient();
    const seq = ++loadSeq;
    activeRequestId = requestId;
    pendingSkip=false;
    sceneReady=false;
    introActive = false;
    renderer.setFlight(0);
    for(const row of introBareRows)if(instances.has(row.id))renderer.setAssetVisible(row.id,false);
    const st = typeof ordinalOrId === 'number'
      ? manifest.stages.find((x) => x.ordinal === ordinalOrId)
      : manifest.stages.find((x) => x.missionId === ordinalOrId);
    if (!st) throw new Error(`Unknown stage: ${ordinalOrId}`);

    const nextPhase = phase === 'before' ? 'before' : 'after';
    const targetGroups = nextPhase === 'before' ? st.beforeGroups : st.activeGroups;
    if (RETAINED_EXTERIOR_MISSIONS.includes(st.missionId)) {
      retainedExterior({
        missionId: st.missionId,
        replaceGroups: st.changes?.remove || [],
        staticRows: (st.changes?.add || []).map((id) => ({ id })),
      }, targetGroups);
    }
    const nextTimelapse = (playFlyover && st.flyover?.timelapseTower) ? st.flyover.timelapseTower : [];
    const loadList = [...new Set([...targetGroups, ...nextTimelapse])];
    const rows = await ensureGroupsLoaded(loadList, 'Выходим на станцию…', targetGroups);
    await visualsReadyPromise;
    if (seq !== loadSeq) return null; // Sequence guard: abort stale request after await!

    curOrdinal = st.ordinal;
    curPhase = nextPhase;
    currentTimelapseGroups = nextTimelapse;
    const visibleRows = rows.filter((r) => targetGroups.includes(r._group));
    applyGroupRows(visibleRows);

    // Camera pose respects current mode unless running flyover
    // The logical state is floor 05, but the intermission must draw its first mask before the first paint.
    // No flash of the completed five floors before director.play() returns to floor 01.
    const enteringTimelapse = nextPhase === 'before' && nextTimelapse.length > 0 && st.flyover?.posKeys?.length;
    if(enteringTimelapse) applyTimelapseFrame(renderer, manifest.groups, nextTimelapse, 0);
    const startingFlyover = playFlyover && st.flyover?.posKeys?.length && st.flyover?.targetKeys?.length;
    const nextCam = startingFlyover
      ? {position:st.flyover.posKeys[0],target:st.flyover.targetKeys[0],fov:st.flyover.fov}
      : introArrivalPose || (camMode === 'common' ? manifest.commonOverviewCamera : st.stationCamera);
    setCameraPose(nextCam, false);
    if (cityArt) updateMovingVehicles(manualFleetTime !== null ? manualFleetTime : fleetClockSec);
    draw(true);
    if(introArrivalPose && canvas.getContext('webgl2')?.isContextLost())throw Error('WebGL context lost during intro arrival');
    sceneReady = true;
    bootWaterfall.shaderTimings = renderer.getBootShaderTimings?.() || null;
    if (missionOnly) window.dispatchEvent(new Event('field:first-draw'));
    scheduleDeferredShaders();
    if (!missionOnly || !isLite) startAmbientLoop();
    if (!missionOnly) schedulePreloadNext(st.ordinal);

    onCaption(
      `№${st.ordinal} ${st.missionId || 'START'} · ${st.title} (${curPhase === 'before' ? 'ДО' : 'ПОСЛЕ'})`,
      1.0
    );
    emitter.emit(SCENE_EVENTS.STATE_CHANGED, {
      ordinal: st.ordinal,
      missionId: st.missionId,
      stationId: st.stationId,
      phase: curPhase,
      runtimeStatus: st.runtimeStatus,
      activeGroupsCount: visibleRows.length,
      seq,
      requestId,
    });
    emitter.emit(SCENE_EVENTS.READY, {
      ordinal: st.ordinal,
      missionId: st.missionId,
      stationId: st.stationId,
      phase: curPhase,
      beforeState: st.beforeGroups,
      afterState: st.activeGroups,
      sceneReady: true,
      seq,
      requestId,
    });

    if (playFlyover && st.flyover) {
      emitter.emit(SCENE_EVENTS.FLYOVER_STARTED, {
        missionId: st.missionId,
        stationId: st.stationId,
        durationMs: st.flyover.durationMs,
        seq,
        requestId,
      });
      const runInstant = Boolean(instantFlyover || pendingSkip);
      pendingSkip = false;
      director.play({
        kind: 'mission',
        missionId: st.missionId,
        stationId: st.stationId,
        seq,
        requestId,
        durationMs: st.flyover.durationMs,
        stillnessHoldMs: 0,
        posKeys: st.flyover.posKeys,
        targetKeys: st.flyover.targetKeys,
        fov: st.flyover.fov,
      }, { instant: runInstant });
    } else {
      emitter.emit(SCENE_EVENTS.STATION_ARRIVED, {
        missionId: st.missionId,
        stationId: st.stationId,
        skipped: false,
        seq,
        requestId,
      });
    }
    return st;
  }

  function setCameraMode(mode) {
    camMode = mode;
    resetAdaptiveTransient();
    const st = manifest.stages[curOrdinal];
    if (!st) return;
    if (mode === 'common') setCameraPose(manifest.commonOverviewCamera, true);
    else if (mode === 'station') setCameraPose(st.stationCamera, true);
  }

  async function setShift(nextShift) {
    const next = normalizeShift(nextShift);
    if (!next) return false;
    shiftRequest?.abort();
    const request = new AbortController();
    shiftRequest = request;
    try {
      await envPromise;
      if (request.signal.aborted) return false;
      if (next === curShift && renderer.diagnostics?.().ibl === skyKey(next)) return true;
      const ready = await loadShiftSky(next, request.signal);
      if (!ready || request.signal.aborted || shiftRequest !== request) return false;
      curShift = next;
      renderer.setLighting(lightingFor(curShift));
      draw(true);
      return true;
    } finally {
      if (shiftRequest === request) shiftRequest = null;
    }
  }

  function setLite(nextLite) {
    isLite = Boolean(nextLite);
    renderer.setPixelRatio(computeEffectiveRatio(internalScale));
    renderer.setLighting(lightingFor(curShift));
    draw(true);
  }

  // Orbit drag + zoom controls
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (director.isPlaying()) return;
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = cam.position, t = cam.target;
    const dx = p[0] - t[0], dy = p[1] - t[1], dz = p[2] - t[2];
    const r = Math.hypot(dx, dy, dz) || 1;
    const az = Math.atan2(dy, dx) - (e.clientX - drag.x) * 0.006;
    const el = Math.max(-0.08, Math.min(1.48, Math.asin(Math.max(-1, Math.min(1, dz / r))) + (e.clientY - drag.y) * 0.005));
    camMode = 'orbit';
    setCameraPose({
      position: [t[0] + r * Math.cos(el) * Math.cos(az), t[1] + r * Math.cos(el) * Math.sin(az), Math.max(1.4, t[2] + r * Math.sin(el))],
      target: t,
      fov: cam.fov,
    }, true);
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    camMode = 'orbit';
    const nextPos = cam.position.map((v, i) => cam.target[i] + (v - cam.target[i]) * factor);
    nextPos[2] = Math.max(1.4, nextPos[2]);
    setCameraPose({ position: nextPos, target: cam.target, fov: cam.fov }, true);
  }, { passive: false });

  window.addEventListener('resize', () => { renderer.setPixelRatio(computeEffectiveRatio(internalScale)); draw(false); });

  // Incoming Astra contract commands via postMessage
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data?.type?.startsWith('geolab:scene:')) return;
    const d = e.data;
    if (d.type === SCENE_COMMANDS.LOAD_MISSION) loadMission(d.missionId ?? d.ordinal, { phase: d.phase, playFlyover: Boolean(d.playFlyover), requestId: d.requestId ?? null });
    else if (d.type === 'geolab:scene:world-quality' && missionOnly && e.source === parent && validQuality(d.quality)) {
      // Only presentation changes: no mission reload, camera reset or new dispatch.
      quality = d.quality;
      adaptiveScale = false; scaleIdx=0; internalScale=1; resetAdaptiveTransient();
      renderer.setPixelRatio(computeEffectiveRatio(1));
      draw(false);
    }
    else if (d.type === SCENE_COMMANDS.SET_PHASE) loadMission(curOrdinal, { phase: d.phase, playFlyover: false, requestId: d.requestId ?? null });
    else if (d.type === SCENE_COMMANDS.PLAY_INTRO) {
      const requestId=d.requestId??null;
      playIntro({instant:Boolean(d.instant),requestId}).catch(error=>{
        if(activeRequestId!==requestId)return;
        introActive=false;sceneReady=false;
        emitter.emit('geolab:scene:error',{missionId:'F01',stationId:'K1',seq:loadSeq,requestId,message:String(error)});
      });
    }
    else if (d.type === 'geolab:scene:next-training-step') {
      if (d.requestId && d.requestId === activeRequestId) director.nextTrainingStep();
    }
    else if (d.type === SCENE_COMMANDS.SKIP_FLYOVER) {
      if(d.requestId!=null&&d.requestId!==activeRequestId)return;
      if (director.isPlaying()) director.skip();
      else pendingSkip = true;
    }
    else if (d.type === SCENE_COMMANDS.SET_CAMERA_MODE) setCameraMode(d.mode);
    else if (d.type === SCENE_COMMANDS.CAPTURE_PHOTO) {
      const mid = d.missionId || manifest.stages[curOrdinal]?.missionId || 'F01';
      if (!worldPaused && sceneReady) { draw(false); captureSitePhoto(mid, d.requestId ?? null); }
    }
    else if (d.type === SCENE_COMMANDS.PLAY_TRAINING_TOUR) {
      const stCur = manifest.stages[curOrdinal];
      if (!stCur || !sceneReady || worldPaused) return;
      const tour = buildTrainingTourShot(curOrdinal, stCur.stationCamera);
      const reqId = d.requestId ?? null;
      activeRequestId = reqId;
      resetAdaptiveTransient();
      emitter.emit(SCENE_EVENTS.TRAINING_TOUR_STARTED, {
        missionId: stCur.missionId, stationId: stCur.stationId, durationMs: Math.max(tour.durationMs, 24000), seq: loadSeq, requestId: reqId,
      });
      director.play({
        kind: 'training-tour',
        missionId: stCur.missionId,
        stationId: stCur.stationId,
        seq: loadSeq,
        requestId: reqId,
        durationMs: Math.max(tour.durationMs, 24000),
        stillnessHoldMs: 0,
        posKeys: tour.posKeys,
        targetKeys: tour.targetKeys,
        fov: tour.fov,
      }, { instant: Boolean(d.instant) });
    }
    else if (d.type === SCENE_COMMANDS.SET_PAUSED) {
      const nextPaused = Boolean(d.paused);
      if (nextPaused === worldPaused) return;
      worldPaused = nextPaused;
      if (worldPaused) {
        stopAmbientLoop();
        cancelPreload();
      } else {
        resetAdaptiveTransient();
        renderer.setPixelRatio(computeEffectiveRatio(internalScale));
        if (pendingVisibleDraw && isViewportVisible()) { pendingVisibleDraw = false; draw(false); }
        if (!missionOnly || !isLite) startAmbientLoop();
      }
    }
  });

  function getStats() {
    const d = renderer.diagnostics?.() || {};
    const sorted = frameTimes.slice().sort((a, b) => a - b);
    const p50 = sorted.length ? sorted[Math.floor(sorted.length * 0.5)] : 0;
    const p95 = sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : 0;
    return {
      worldId: WORLD_ID,
      ordinal: curOrdinal,
      phase: curPhase,
      lite: isLite,
      shift: curShift,
      ibl: d.ibl || 'scalar',
      triangles: Math.round(d.triangles || 0),
      drawCalls: Math.round(d.drawCalls || 0),
      logicalPrimitives: Math.round(d.logicalPrimitives ?? d.drawCalls ?? 0),
      instancedBatches: Math.round(d.instancedBatches || 0),
      glErrors: Number(d.gpuError || 0),
      uniqueGLBs: prepared.size,
      activeInstances: activeIds.size,
      cityExteriorCount: manifest.groups['city.exterior'].length,
      p50Ms: Number(p50.toFixed(1)),
      p95Ms: Number(p95.toFixed(1)),
    };
  }

  const api = {
    worldId: WORLD_ID,
    manifest,
    loadMission,
    playIntro,
    seekIntro,
    seekMissionFlyover: (k) => {
      const st = manifest.stages[curOrdinal];
      if (!st?.flyover) return null;
      return director.seek(k, {
        kind: 'mission',
        posKeys: st.flyover.posKeys,
        targetKeys: st.flyover.targetKeys,
        fov: st.flyover.fov,
      });
    },
    skipFlyover: () => {
      if (director.isPlaying()) director.skip();
      else pendingSkip = true;
    },
    setReducedMotion: (v) => director.setReducedMotion(v),
    setCameraMode,
    setCameraPose,
    setShift,
    setLite,
    setInternalScale: (s) => {
      if (s === null || s === undefined) {
        adaptiveScale = true;
        return internalScale;
      }
      adaptiveScale = false;
      internalScale = Math.max(0.5, Math.min(1.0, Number(s) || 1.0));
      scaleIdx = Math.max(0, SCALE_STEPS.findIndex((v) => v <= internalScale + 0.02));
      applyScale();
      draw(false);
      return internalScale;
    },
    getPerfInfo: () => ({
      internalScale,
      quality,
      adaptive: adaptiveScale,
      emaMs: Number(dtEmaMs.toFixed(1)),
      dtEmaMs: Number(dtEmaMs.toFixed(2)),
      cpuEmaMs: Number(cpuEmaMs.toFixed(2)),
      gpuEmaMs: gpuEmaMs === null ? null : Number(gpuEmaMs.toFixed(2)),
      gpuP95Ms: gpuP95Ms === null ? null : Number(gpuP95Ms.toFixed(2)),
      hasGpuTimer: Boolean(renderer.hasGpuTimer?.()),
      scaleChanges,
      renderedFrames,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      cssWidth: canvas.clientWidth,
      cssHeight: canvas.clientHeight,
    }),
    setFleetTime: (tSec) => {
      if (tSec === null || tSec === undefined) {
        manualFleetTime = null;
        return fleetClockSec;
      }
      manualFleetTime = Number(tSec) || 0;
      fleetClockSec = manualFleetTime;
      updateMovingVehicles(fleetClockSec);
      draw(false);
      return fleetClockSec;
    },
    getFleetTime: () => fleetClockSec,
    getFleetIds: () => [...SITE_FLEET_IDS].filter((id) => activeIds.has(id)),
    getFleetPositions: () => {
      const out = {};
      for (const id of SITE_FLEET_IDS) {
        if (!activeIds.has(id)) continue;
        const rec = instances.get(id);
        if (rec) out[id] = true;
      }
      return out;
    },
    getStats,
    getBootWaterfall: () => ({ ...bootWaterfall }),
    getEventHistory: () => emitter.getHistory(),
    clearEventHistory: () => emitter.clearHistory(),
    isReady: () => sceneReady,
    preloadStage: (ord) => schedulePreloadNext((Number(ord) || 1) - 1),
    renderNow: () => draw(true),
  };
  window.GeoLabWorldV2 = api;
  return api;
}
