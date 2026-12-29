// GeoLab E03 ground quality scope
import {verifyE03GroundAsset} from '../../ec/quality/e03-ground-context.mjs';
// GeoLab E02 ground quality scope
import {verifyE02GroundAsset} from '../../ec/quality/e02-ground-context.mjs';
// GeoLab E01 ground quality scope
import {verifyE01GroundAsset} from '../../ec/quality/e01-ground-context.mjs';
/* Shared WebGL2 scene runtime for GeoLab early_career_assets standalone previews.
 * Reuses GeoLab's real renderer-final.mjs, PBR city shaders, lighting rig, IBL, and
 * Field_clay ground detail without touching career-core or active branches.
 */
import { createRenderer } from '../../src/career-final-early-immersive/renderer-final.mjs';
import { DETAIL } from '../../src/career-final-early-immersive/final-config.mjs';
import { createVisibleNightRig, packUniforms } from '../../src/career-visible-night-rig/visible-night-rig.mjs';
import { createShiftLighting } from '../../src/career-shift-lighting/shift-lighting.mjs';
import { daylight } from '../../src/career-bright-day-lookdev/bright-config.mjs';
import { parseGLB } from '../../src/career-live-viewer/glb.mjs';
import { add, sub, scale } from '../../src/career-live-viewer/math.mjs';

export function evalCatmullRom(pts, t) {
  const n = pts.length - 1;
  if (n <= 0) return pts[0].slice();
  const s = Math.max(0, Math.min(1, t)) * n;
  const i = Math.min(n - 1, Math.floor(s));
  const u = s - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  return p0.map((_, k) => 0.5 * (
    2 * p1[k] +
    (-p0[k] + p2[k]) * u +
    (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 +
    (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3
  ));
}

export async function createPreviewViewer(canvas, { root = new URL('../', import.meta.url), lite = false, shift = 'day' } = {}) {
  const renderer = createRenderer(canvas);
  const loadedFiles = new Map();
  const instances = new Map();
  const frameSamples = [];
  let currentShift = shift;
  let liteMode = Boolean(lite);
  let camera = { position: [-60, -45, 22], target: [20, 20, 8], fov: 48 };
  let rafId = null;
  let activeTick = null;

  // Minimal synthetic manifest compatible with createVisibleNightRig
  const nightManifest = {
    schema: 'geolab.visible-site/v1',
    units: 'm',
    stage: 5,
    nodes: [
      { id: 'floodlight-00', position: [68, 28, 6.2], rotation: [0, 0, 1.57], role: 'lighting' },
      { id: 'floodlight-01', position: [20, 22, 6.2], rotation: [0, 0, 0.5], role: 'lighting' },
    ],
    cameras: [],
  };
  let nightRig = null;

  const ZERO_SPOTS_POS = new Float32Array(15);
  const ZERO_SPOTS_DIR = new Float32Array(15);
  const ZERO_SPOTS_COL = new Float32Array(15);
  const ZERO_SPOTS_PRM = new Float32Array(20);

  function applyLighting() {
    if (!nightRig) {
      if (currentShift === 'evening') {
        renderer.setLighting({
          spotCount: 0,
          spotPositions: ZERO_SPOTS_POS,
          spotDirections: ZERO_SPOTS_DIR,
          spotColors: ZERO_SPOTS_COL,
          spotParams: ZERO_SPOTS_PRM,
          skyTop: new Float32Array([0.05, 0.09, 0.22]),
          skyHorizon: new Float32Array([0.46, 0.24, 0.19]),
          skyGround: new Float32Array([0.09, 0.09, 0.12]),
          fogColor: new Float32Array([0.18, 0.16, 0.24]),
          fogNear: 150, fogFar: 620, fogStrength: 0.44,
          sunDirection: new Float32Array([-0.78, -0.48, 0.24]),
          sunColor: new Float32Array([1.0, 0.54, 0.26]),
          sunGain: 0.34,
          moonDirection: new Float32Array([0.45, 0.55, 0.70]),
          moonColor: new Float32Array([0.38, 0.54, 0.88]),
          moonGain: 0.28,
          ambient: 0.24,
          shadowSize: liteMode ? 0 : 1024,
          shadowEnabled: !liteMode,
        });
      } else {
        renderer.setLighting({
          spotCount: 0,
          spotPositions: ZERO_SPOTS_POS,
          spotDirections: ZERO_SPOTS_DIR,
          spotColors: ZERO_SPOTS_COL,
          spotParams: ZERO_SPOTS_PRM,
          skyTop: new Float32Array([0.34, 0.54, 0.78]),
          skyHorizon: new Float32Array([0.62, 0.73, 0.84]),
          skyGround: new Float32Array([0.28, 0.26, 0.23]),
          fogColor: new Float32Array([0.56, 0.67, 0.78]),
          fogNear: 200, fogFar: 820, fogStrength: 0.34,
          sunDirection: new Float32Array([-0.52, -0.44, 0.73]),
          sunColor: new Float32Array([1.0, 0.95, 0.84]),
          sunGain: 1.08,
          moonDirection: new Float32Array([0.45, 0.55, 0.70]),
          moonColor: new Float32Array([0.38, 0.54, 0.88]),
          moonGain: 0.0,
          ambient: 0.68,
          shadowSize: liteMode ? 0 : 1280,
          shadowEnabled: !liteMode,
        });
      }
      renderer.setDynamicShadows(!liteMode);
      return;
    }
    nightRig.setShift(currentShift, { durationMs: 0 });
    nightRig.setQuality(liteMode ? 'mobile' : 'detail');
    const frame = nightRig.frame();
    const extra = currentShift === 'day' ? daylight(true) : {};
    const shadowSize = liteMode ? 0 : frame.budget.shadowSize;
    renderer.setLighting({
      ...packUniforms(frame),
      ...extra,
      shadowSize,
      shadowEnabled: !liteMode && shadowSize > 0,
    });
    renderer.setDynamicShadows(!liteMode);
  }

  async function applyEnvironmentForShift(shiftName) {
    if (liteMode) return;
    const iblKey = shiftName === 'day' ? 'day' : 'blue-hour';
    try {
      await renderer.setEnvironment(new URL('tools/career-sky-ibl/assets/manifest.json', root), iblKey, {
        lightingFrame: shiftName === 'day' ? daylight(true) : undefined,
        gain: shiftName === 'day' ? 0.36 : 0.20,
      });
    } catch (e) { console.warn('IBL optional skip:', e); }
  }

  async function initEnvironment() {
    const cap = liteMode ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(cap);
    applyLighting();
    if (!liteMode) {
      await applyEnvironmentForShift(currentShift);
      try {
        await renderer.setGroundDetail(new URL(DETAIL, root));
      } catch (e) { console.warn('Ground detail optional skip:', e); }
    }
  }

  async function loadGLB(relPath, opts = {}) {
    if (loadedFiles.has(relPath)) return loadedFiles.get(relPath);
    const url = new URL(relPath, root);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${relPath}`);
    const raw = await res.arrayBuffer();
    const parsed = parseGLB(raw);
    const e01Pin=await verifyE01GroundAsset(relPath,raw);
    const e02Pin=await verifyE02GroundAsset(relPath,raw);
    const e03Pin=await verifyE03GroundAsset(relPath,raw);
    const data = await renderer.prepare(relPath, parsed, { transientMacro: Boolean(opts.macroOnly), ...((e01Pin||e02Pin||e03Pin)?{sourceSHA256:e01Pin||e02Pin||e03Pin}:{}) });
    loadedFiles.set(relPath, data);
    return data;
  }

  async function addInstance(spec, dataOverride = null) {
    const data = dataOverride || await loadGLB(spec.file, { macroOnly: spec.macroOnly });
    const placement = {
      id: spec.id,
      file: spec.file,
      position: spec.position ? spec.position.slice() : [0, 0, 0],
      rotation: spec.rotation ? spec.rotation.slice() : [0, 0, 0],
      scale: spec.scale ? spec.scale.slice() : [1, 1, 1],
      role: spec.role || 'visual',
      visualOnly: spec.visualOnly !== false,
      measurementTarget: Boolean(spec.measurementTarget),
      excludeFromSurveyRays: Boolean(spec.excludeFromSurveyRays),
      excludeFromShadowCastingNearSite: Boolean(spec.macroOnly),
      cityKind: spec.cityKind || undefined,
    };
    renderer.instance(placement, data);
    if (spec.visible === false) renderer.setAssetVisible(spec.id, false);
    instances.set(spec.id, placement);
    return placement;
  }

  function setVisible(id, vis) {
    if (!instances.has(id)) return;
    renderer.setAssetVisible(id, Boolean(vis));
  }

  function updateTransform(id, patch) {
    if (!instances.has(id)) return;
    renderer.updateAssetTransform(id, patch);
  }

  function setCamera(pos, target, fov = 48) {
    camera = { position: pos.slice(), target: target.slice(), fov };
  }

  function getCamera() {
    return { position: camera.position.slice(), target: camera.target.slice(), fov: camera.fov };
  }

  function renderNow({ forceShadow = false } = {}) {
    const w = Math.max(1, canvas.clientWidth || canvas.width || 1280);
    const h = Math.max(1, canvas.clientHeight || canvas.height || 720);
    const ratio = liteMode ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.5);
    const pw = Math.round(w * ratio), ph = Math.round(h * ratio);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const t0 = performance.now();
    renderer.render(camera, { forceShadow: forceShadow && !liteMode });
    const dt = performance.now() - t0;
    frameSamples.push(dt);
    if (frameSamples.length > 180) frameSamples.shift();
    return dt;
  }

  function attachOrbitControls({coalesce=false}={}) {
    // E01_ORBIT_COALESCE_V1: preserve all input camera deltas, draw latest view no more than once per RAF.
    let pending=null;
    const draw=()=>{
      if(!coalesce)return renderNow();
      if(pending!==null)return;
      pending=requestAnimationFrame(()=>{pending=null;renderNow();});
    };
    let dragging = false, lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      const v = sub(camera.position, camera.target);
      const dist = Math.max(1.5, Math.hypot(...v));
      const yaw = Math.atan2(v[1], v[0]) - dx * 0.006;
      const pitch = Math.max(0.03, Math.min(1.42, Math.asin(Math.max(-1, Math.min(1, v[2] / dist))) + dy * 0.005));
      camera.position = add(camera.target, [
        Math.cos(yaw) * Math.cos(pitch) * dist,
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
      ]);
      draw();
    });
    const end = () => { dragging = false; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const v = sub(camera.position, camera.target);
      const dist = Math.max(1.5, Math.hypot(...v));
      const nd = Math.max(2.0, Math.min(360.0, dist * Math.exp(e.deltaY * 0.001)));
      camera.position = add(camera.target, scale(v, nd / dist));
      camera.position[2] = Math.max(0.8, camera.position[2]);
      draw();
    }, { passive: false });
  }

  function startLoop(fn) {
    activeTick = fn;
    const step = (now) => {
      if (!activeTick) return;
      activeTick(now);
      rafId = requestAnimationFrame(step);
    };
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(step);
  }

  function stopLoop() {
    activeTick = null;
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  }

  function getStats() {
    const d = renderer.diagnostics() || {};
    const sorted = frameSamples.slice().sort((a, b) => a - b);
    const pick = (q) => sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(2)) : 0;
    return {
      triangles: Math.round(d.triangles || 0),
      drawCalls: d.drawCalls || 0,
      glErrors: d.gpuError || d.glErrors || 0,
      warnings: d.warnings || [],
      shift: currentShift,
      liteMode,
      instances: instances.size,
      assetsLoaded: loadedFiles.size,
      p50Ms: pick(0.5),
      p95Ms: pick(0.95),
      samples: sorted.length,
    };
  }

  return {
    renderer,
    root,
    initEnvironment,
    loadGLB,
    addInstance,
    setVisible,
    updateTransform,
    setCamera,
    getCamera,
    setShift(next) {
      currentShift = next;
      applyLighting();
      renderNow({ forceShadow: true });
      const p = applyEnvironmentForShift(next).then(() => renderNow({ forceShadow: true }));
      return p;
    },
    getShift: () => currentShift,
    setLite(val) {
      liteMode = Boolean(val);
      const cap = liteMode ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(cap);
      applyLighting();
      renderNow({ forceShadow: true });
    },
    isLite: () => liteMode,
    renderNow,
    attachOrbitControls,
    startLoop,
    stopLoop,
    getStats,
  };
}
