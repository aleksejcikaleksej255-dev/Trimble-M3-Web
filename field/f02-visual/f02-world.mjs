// GeoLab F02 scene quality context
import {f02DecorPlacement,F02_QUALITY_PLACEMENT} from './quality/scene-context.mjs';
/* GeoLab · Career F02 visual world («Откуда считать ноль?», SOUTH DL-202).
 * Purely visual presentation layer installed strictly for mission === 'F02'
 * (disabled when URL contains ?nativef02=off). Never modifies career-core,
 * F01 optics, measurement targets, or saved progress.
 *
 * ENU coordinates (E, N, Z_up) carefully chosen clear of puddles, grass,
 * spoil piles, and K1-K4 survey pads while connecting the west access road
 * (s02-access-road / s02-gate-before / s02-height-control) to the yard.
 */
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const F02_VISUAL_ENABLED = query.get('nativef02') !== 'off';

// F02 PHYSICAL LAYOUT v1 (source SOUTH careerLayout coordinates)
import {F02_POINTS,F02_GROUND,F02_GRADE_ROWS,F02_ASSET_PINS,F02_TARGET_IDS,F02_RIG_AXIS_M,f02PhysicalPlacement} from './f02-layout.mjs';
export {F02_POINTS,F02_GROUND,F02_TARGET_IDS,F02_RIG_AXIS_M};

// Helper: yaw of vector from `from` to `to` in ENU
const yawFromTo = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
// Hero assets whose front (+Z glTF = -N ENU) must face a viewer point:
const faceToward = (pos, viewer) => yawFromTo(pos, viewer) + Math.PI / 2;

const BASE_DIR = 'f02-visual/assets/';

// Asset placements: static when F02 is active, hidden in F01.
// `show`: 'always' | 'staff-rpa' | 'staff-t' | 'staff-rpb'
export const F02_PLACEMENTS = Object.freeze([
  F02_QUALITY_PLACEMENT,
  // --- Canonical Stage-2 context (pads, F01 review tape, road, gate, height control) ---
  { id: 'f02-s00-pads',        file: 's00-survey-pads.glb',                position: [0, 0, 0],         rotation: [0, 0, 0],                                               scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-s01-network',     file: 's01-network-reviewed.glb',           position: [0, 0, 0],         rotation: [0, 0, 0],                                               scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-s02-height',      file: 's02-height-control.glb',             position: [0, 0, 0],         rotation: [0, 0, 0],                                               scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-s02-road',        file: 's02-access-road.glb',                position: [0, 0, 0],         rotation: [0, 0, 0],                                               scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-s02-gate',        file: 's02-gate-before.glb',                position: [0, 0, 0],         rotation: [0, 0, 0],                                               scale: [1, 1, 1],       show: 'always' },

  // --- Hero leveling traverse monuments & pads ---
  { id: 'f02-bm-rpa',          file: 'f02-benchmark-rpa.glb',              position: [-44.0, -18.0, 0], rotation: [0, 0, faceToward([-44, -18], [-32, -26])],             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-bm-rpb',          file: 'f02-benchmark-rpb.glb',              position: [ 36.0,  -8.0, 0], rotation: [0, 0, faceToward([36, -8], [14, -10])],                scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-frog-t',          file: 'f02-turning-t.glb',                  position: [ -8.0, -12.0, 0], rotation: [0, 0, faceToward([-8, -12], [-26, -15])],              scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-pad-s1',          file: 'f02-station-pad.glb',                position: [-26.0, -15.0, 0], rotation: [0, 0, 0.2],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-pad-s2',          file: 'f02-station-pad.glb',                position: [ 14.0, -10.0, 0], rotation: [0, 0, -0.4],                                            scale: [1, 1, 1],       show: 'always' },

  // --- Hero 3.0 m barcode staves with telescopic bipods ---
  // Note: feet sit directly on brass dome pin (Z = 0.142) / cast-iron knob (Z = 0.062)
  { id: 'f02-staff-rpa',       file: 'f02-staff-rpa.glb',                  position: [-44.0, -18.0, 0.142], rotation: [0, 0, faceToward([-44, -18], [-26, -15])],          scale: [1, 1, 1],       show: 'staff-rpa' },
  { id: 'f02-staff-t',         file: 'f02-staff-t.glb',                    position: [ -8.0, -12.0, 0.062], rotation: [0, 0, faceToward([-8, -12], [-26, -15])],           scale: [1, 1, 1],       show: 'staff-t' },
  { id: 'f02-staff-rpb',       file: 'f02-staff-rpb.glb',                  position: [ 36.0,  -8.0, 0.142], rotation: [0, 0, faceToward([36, -8], [14, -10])],             scale: [1, 1, 1],       show: 'staff-rpb' },

  // --- Field survey table & station safety cones ---
  { id: 'f02-worktable-s1',    file: 'survey_folding_worktable.glb',       position: [-27.9, -17.3, 0], rotation: [0, 0, 0.35],                                            scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-s1-a',       file: 'weighted-traffic-cone.glb',          position: [-24.4, -16.8, 0], rotation: [0, 0, 0.1],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-s1-b',       file: 'weighted-traffic-cone.glb',          position: [-27.6, -13.2, 0], rotation: [0, 0, 1.2],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-t-a',        file: 'weighted-traffic-cone.glb',          position: [ -7.1, -13.4, 0], rotation: [0, 0, 0.6],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-t-b',        file: 'weighted-traffic-cone.glb',          position: [ -8.9, -10.6, 0], rotation: [0, 0, 2.1],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-s2-a',       file: 'weighted-traffic-cone.glb',          position: [ 15.6, -11.7, 0], rotation: [0, 0, 0.4],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-s2-b',       file: 'weighted-traffic-cone.glb',          position: [ 12.4,  -8.2, 0], rotation: [0, 0, 1.7],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-rpa',        file: 'weighted-traffic-cone.glb',          position: [-45.6, -19.8, 0], rotation: [0, 0, 0.9],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cone-rpb',        file: 'weighted-traffic-cone.glb',          position: [ 37.5,  -9.8, 0], rotation: [0, 0, 0.3],                                             scale: [1, 1, 1],       show: 'always' },

  // --- West entrance road, gate & height-control detailing ---
  { id: 'f02-delin-1',         file: 'striped-lamp-delineator.glb',        position: [-54.2, -19.6, 0], rotation: [0, 0, 0.0],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-delin-2',         file: 'striped-lamp-delineator.glb',        position: [-54.2, -26.0, 0], rotation: [0, 0, 0.0],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-delin-3',         file: 'striped-lamp-delineator.glb',        position: [-54.2, -32.4, 0], rotation: [0, 0, 0.0],                                             scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-delin-4',         file: 'striped-lamp-delineator.glb',        position: [-65.2, -11.4, 0], rotation: [0, 0, 1.57],                                            scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-guard-hc',        file: 'folding-utility-access-guard.glb',   position: [-79.2, -18.1, 0], rotation: [0, 0, 1.57],                                            scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-panels-gate',     file: 'stacked-wire-perimeter-panels.glb',  position: [-52.6, -34.0, 0], rotation: [0, 0, 0.12],                                            scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-ribbon-gate',     file: 'barrier-ribbon-storage.glb',         position: [-51.8, -31.8, 0], rotation: [0, 0, 0.55],                                            scale: [1, 1, 1],       show: 'always' },
  { id: 'f02-cabinet-road',    file: 'f01-roadside-service-cabinet.glb',   position: [-74.6, -24.5, 0], rotation: [0, 0, -1.57],                                           scale: [1, 1, 1],       show: 'always' },

  // --- Natural ground transition patches (blending road & traverse into clay) ---
  { id: 'f02-gravel-road-a',   file: 'f01-angular-gravel.glb',             position: [-54.2, -21.5, 0], rotation: [0, 0, 0.2],                                             scale: [2.2, 2.2, 1.0], show: 'always' },
  { id: 'f02-gravel-road-b',   file: 'f01-angular-gravel.glb',             position: [-54.0, -28.0, 0], rotation: [0, 0, 1.8],                                             scale: [2.0, 2.0, 1.0], show: 'always' },
  { id: 'f02-gravel-rpa',      file: 'f01-angular-gravel.glb',             position: [-43.6, -18.2, 0], rotation: [0, 0, 0.9],                                             scale: [1.6, 1.6, 1.0], show: 'always' },
  { id: 'f02-gravel-rpb',      file: 'f01-angular-gravel.glb',             position: [ 36.2,  -8.0, 0], rotation: [0, 0, 2.4],                                             scale: [1.6, 1.6, 1.0], show: 'always' },
  { id: 'f02-track-a',         file: 'f01-track-grit.glb',                 position: [-35.0, -16.8, 0], rotation: [0, 0, 0.16],                                            scale: [2.4, 1.8, 1.0], show: 'always' },
  { id: 'f02-track-b',         file: 'f01-track-grit.glb',                 position: [-17.5, -13.6, 0], rotation: [0, 0, 0.16],                                            scale: [2.2, 1.7, 1.0], show: 'always' },
  { id: 'f02-track-c',         file: 'f01-track-grit.glb',                 position: [  3.0, -11.0, 0], rotation: [0, 0, 0.09],                                            scale: [2.4, 1.8, 1.0], show: 'always' },
  { id: 'f02-track-d',         file: 'f01-track-grit.glb',                 position: [ 25.0,  -9.0, 0], rotation: [0, 0, 0.09],                                            scale: [2.3, 1.7, 1.0], show: 'always' },
  { id: 'f02-verge-a',         file: 'f01-verge-sparse.glb',               position: [-46.2, -16.1, 0], rotation: [0, 0, 0.4],                                             scale: [1.5, 1.5, 1.0], show: 'always' },
  { id: 'f02-verge-b',         file: 'f01-verge-sparse.glb',               position: [-54.4, -14.2, 0], rotation: [0, 0, 1.2],                                             scale: [1.8, 1.8, 1.0], show: 'always' },
  { id: 'f02-verge-c',         file: 'f01-verge-sparse.glb',               position: [ 38.4,  -6.5, 0], rotation: [0, 0, 2.2],                                             scale: [1.5, 1.5, 1.0], show: 'always' },
  ...F02_GRADE_ROWS,
].map(f02PhysicalPlacement));

export async function installF02World({ renderer, root, parseGLB, onProgress }) {
  if (!F02_VISUAL_ENABLED) {
    return Object.freeze({ loaded: false, get active() { return false; }, sync: () => false, assetCount: 0, instanceCount: 0 });
  }
  const uniqueFiles = [...new Set(F02_PLACEMENTS.map(p => p.file))];
  const prepared = new Map();
  let loaded = 0;
  for (const file of uniqueFiles) {
    const rel = BASE_DIR + file;
    const url = new URL(rel, root);
    if (url.origin !== location.origin) throw new Error('Cross-origin F02 asset forbidden: ' + rel);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Missing F02 asset ${rel} (${res.status})`);
    const raw = await res.arrayBuffer();
    const parsed = parseGLB(raw);
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('');
    if(F02_ASSET_PINS[file]&&sha!==F02_ASSET_PINS[file])throw Error('F02 physical asset pin differs: '+file);
    const data = await renderer.prepare(rel, parsed, {sourceSHA256:sha});
    prepared.set(file, { rel, data });
    loaded++;
    if (onProgress) onProgress(loaded, uniqueFiles.length, file);
  }

  for (const item of F02_PLACEMENTS) {
    const { rel, data } = prepared.get(item.file);
    const decor = f02DecorPlacement(item);
    renderer.instance({
      id: item.id,
      file: rel,
      position: decor.position.slice(),
      rotation: decor.rotation.slice(),
      scale: decor.scale.slice(),
      role: item.role||'f02 visual scenery',
      visualOnly: !item.physical,
      measurementTarget: false,
      f02TargetId:item.f02TargetId,
      excludeFromSurveyRays: !item.physical,
      corridorCheck: false,
    }, data);
    renderer.setAssetVisible(item.id, false);
  }

  let active = false;
  let lastKey = '';

  function sync(context, opts = {}) {
    const next = context?.mission === 'F02';
    const isFly = Boolean(opts.flyover || context?.flying);
    const station = context?.stationId === 'S2' ? 'S2' : 'S1';
    const key = `${next}:${isFly}:${station}`;
    if (key === lastKey) return active;
    lastKey = key;
    active = next;

    for (const item of F02_PLACEMENTS) {
      let vis = false;
      if (active) {
        if (item.show === 'always') vis = true;
        else if (isFly) vis = true; // Show all 3 barcode staves during aerial flyover!
        else if (item.show === 'staff-t') vis = true;
        else if (item.show === 'staff-rpa') vis = station === 'S1';
        else if (item.show === 'staff-rpb') vis = station === 'S2';
      }
      renderer.setAssetVisible(item.id, vis);
    }

    // Rotate turning staff T cleanly toward active station S1 or S2 (S1 during aerial flyover)
    if (active) {
      const targetViewer = (!isFly && station === 'S2') ? F02_POINTS.S2 : F02_POINTS.S1;
      const rz = faceToward(F02_POINTS.T, targetViewer);
      renderer.updateAssetTransform('f02-staff-t', {
        position: [...F02_POINTS.T],
        rotation: [0, 0, rz],
      });
    }
    return active;
  }

  return Object.freeze({
    loaded: true,
    get active() { return active; },
    sync,
    assetCount: uniqueFiles.length,
    instanceCount: F02_PLACEMENTS.length,
  });
}
