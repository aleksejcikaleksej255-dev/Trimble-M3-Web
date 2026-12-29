// F05_PHYSICAL_SIGNED_REPAIR_V1
import {initF05State,stampF05Observation,f05PartnerMoved} from './f05-repair.mjs';
export {validateCompletedF05} from './f05-repair.mjs';
import {f04PlaceBatterboard,f04Grade,f04RecordObservation,f04MotionChanged} from './f04-engine-repair.mjs';
export {validateCompletedF04,f04SwitchStation,f04ExpectedTransfer,f04MarkVerifiedTransfer} from './f04-engine-repair.mjs';
import { newU01, recordU01, gradeU01Strict, validateResumedU01 } from './u01-measurement.mjs';
export { validateCompletedU01 } from './u01-measurement.mjs';
// GeoLab F03 physical PRE repair v2
import {initF03State,recordF03Obs,setF03Code,setF03RawDeleted,buildF03ModelStrict,gradeF03Strict,sampleF03Section} from './f03-repair.mjs';
export {validateCompletedF03} from './f03-repair.mjs';
/* Pure DOM-free geodetic engine for GeoLab №6–10 (F03, F04, F05, U01, U02).
 *
 * Implements ALL review fixes:
 *   - F03: real 2D Delaunay TIN with breakline edge enforcement, convex-hull coverage mask
 *          (outside = null, never 0), true geometric cross-section intersecting TIN edges,
 *          strict measurement-derived ΔH/checkH grading (rejects 20 mm when actual ΔH ≈ 5 mm),
 *          and PRE epoch invalidation hash on any observation/code/raw change!
 *   - F04: exact F01 catalog (K1=0,0; K2=30,20; K4=-15,40; K3 HOLD rejected!),
 *          unique fresh obsId binding computed strictly from obs.enu,
 *          independent K4 residual (≤ 15 mm) & azimuth (±0.05°) recomputation from measured angles!
 *   - F05: BOTH fence faces (v=-3 via OFF_1A/1B and u=-4 via OFF_2A/2B),
 *          unique fresh obsId binding computed strictly from obs.enu,
 *          rejects 10 m shift, mirrored side, foreign obsId, bare "-2", single nail, wrong sign (4.000 m),
 *          and independently reconstructs both lines + corner (-4,-3) from ST2 measurements!
 *   - U01: 18×12 m deck layout (18.002 × 11.998, diag 21.634), EXT_CTRL 2.24 mm ≤ 6 mm,
 *          forbids claiming setup point as independent control, rejects accepting 90° swapped plates!
 *   - U02: real decoded SOUTH DL-202 BS/FS legs (+3.602 / −3.600 → fh=+2 mm ≤ 4 mm → 123.851 m),
 *          hidden sums until leg complete, forbids adjusting 18 mm misclosure, equal weights,
 *          separate wall benchmark vs Г06 labels, TSV export/import round-trip!
 */
import {
  F01_CATALOG,
  bldToEnu,
  enuToBld,
  F04_BATTERBOARDS,
  F05_OFFSETS,
  U01_POINTS,
  U02_BENCHMARKS,
} from './specs-06-10.mjs';

export const STORAGE_PREFIX = 'geolab.ec0610.preview.';
const DEG = Math.PI / 180;

export function parseRuNum(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  const s = String(val ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const normAzDeg = (deg) => ((deg % 360) + 360) % 360;
const angDiffDeg = (a, b) => Math.abs((((a - b) + 540) % 360 + 360) % 360 - 180);
const bearingDeg = (e0, n0, e1, n1) => normAzDeg(Math.atan2(e1 - e0, n1 - n0) / DEG);

function signedAngleDeg(deg) {
  return (((deg + 540) % 360) + 360) % 360 - 180;
}

function hashObsState(state) {
  const parts = state.observations
    .filter(o => o.focused)
    .map(o => `${o.id}:${o.stationId}:${o.nodeName}:${Number(o.hAbs).toFixed(4)}:${o.breakCode || ''}`);
  return `${state.rawDeleted ? 'DEL' : 'OK'}|${parts.join(';')}`;
}

export function createState0610(missionId, { storage = null, storagePrefix = STORAGE_PREFIX, storageScope = 'preview', devRunNumber = 1 } = {}) {
  const defaultStation =
    missionId === 'F03' ? 'S1' :
    missionId === 'F04' ? 'K1' :
    missionId === 'F05' ? 'ST1' :
    missionId === 'U01' ? 'D1' : 'FWD-1';
  const base = {
    schema: 'geolab.ec0610/v1',
    missionId,
    storageScope,
    devRunNumber,
    stationId: defaultStation,
    mode: 'training', // 'training' | 'control'
    nextObsSeq: 1,
    observations: [],
    rejections: [],
    rawDeleted: false,
    epochLocked: null,
    epochObsHash: null,
    epochInvalidated: false,
    activeBreakCode: 'обычная',
    partnerENU: missionId === 'F04' ? bldToEnu(-4.25, 0.12, 0.0) : missionId === 'F05' ? bldToEnu(0.0, -5.0, 0.0) : null,
    batterboards: {},
    offsets: {},
    u01SwapTrap: false,
    // U02 SOUTH DL-202 decoded readings keyed by `${setupId}:${role}`
    dlReadings: {},
    // Export/import round-trip (01a-UX-UPDATE §5)
    lastExportPayload: null,
    exportImportVerified: false,
    lastGrade: null,
    passed: false,
  };
  if (missionId === 'U01') base.u01 = newU01();
  if (storage) {
    try {
      const raw = storage.getItem(storagePrefix + missionId);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.schema === base.schema && parsed.missionId === missionId && (missionId !== 'U01' || validateResumedU01(parsed))) {
          return initF05State(initF03State({ ...base, ...parsed, storageScope }));
        }
      }
    } catch {}
  }
  return initF05State(initF03State(base));
}

export function saveState0610(state, storage, { storagePrefix = STORAGE_PREFIX } = {}) {
  if (!storage) return false;
  try {
    storage.setItem(storagePrefix + state.missionId, JSON.stringify(state));
    return true;
  } catch { return false; }
}

export function clearState0610(missionId, storage, { storagePrefix = STORAGE_PREFIX } = {}) {
  if (!storage) return;
  try { storage.removeItem(storagePrefix + missionId); } catch {}
}

function maybeInvalidatePRE(state) {
  if (state.missionId === 'F03' && state.epochLocked === 'PRE') {
    if (hashObsState(state) !== state.epochObsHash) {
      state.epochLocked = null;
      state.epochObsHash = null;
      state.passed = false;
      state.epochInvalidated = true;
    }
  }
}

export function recordObs(state, obs) {
  if (state.missionId === 'U01') return recordU01(state, obs);
  if(state.missionId==='F03')return recordF03Obs(state,obs);
  const id = `O${String(state.nextObsSeq++).padStart(2, '0')}`;
  const rec = {
    id,
    ts: Date.now(),
    breakCode: state.missionId === 'F03' ? (obs.breakCode || state.activeBreakCode || 'обычная') : undefined,
    ...obs,
  };
  if(state.missionId==='F04'){rec.id=id;rec.ts=Date.now();f04RecordObservation(state,rec);}
  if(state.missionId==='F05'){rec.id=id;rec.ts=Date.now();stampF05Observation(state,rec,state.nextObsSeq-1);}
  state.observations.push(rec);
  maybeInvalidatePRE(state);
  return rec;
}

export function setObsBreakCode(state, obsId, nextCode) {
  if(state.missionId==='F03')return setF03Code(state,obsId,nextCode);
  const o = state.observations.find(x => x.id === obsId);
  if (!o) return false;
  o.breakCode = nextCode;
  maybeInvalidatePRE(state);
  return true;
}

export function setRawDeletedFlag(state, deleted) {
  if(state.missionId==='F03')return setF03RawDeleted(state,deleted);
  state.rawDeleted = Boolean(deleted);
  maybeInvalidatePRE(state);
}

export function recordRej(state, reason, detail = {}) {
  const rec = { ts: Date.now(), reason, detail };
  state.rejections.push(rec);
  return rec;
}

export function setPartnerEnu(state, e, n) {
  if(state.missionId==='F04')f04MotionChanged(state,[Number(e.toFixed(4)),Number(n.toFixed(4)),0.0]);
  const f05BeforePartner=state.partnerENU?.slice();
  state.partnerENU = [Number(e.toFixed(4)), Number(n.toFixed(4)), 0.0];
  if(state.missionId==='F05')f05PartnerMoved(state,f05BeforePartner,state.partnerENU);
  return state.partnerENU;
}

export function movePartnerBld(state, du, dv) {
  const [e0, n0] = state.partnerENU || bldToEnu(0, 0, 0);
  const [u0, v0] = enuToBld(e0, n0);
  const next = bldToEnu(u0 + du, v0 + dv, 0.0);
  if(state.missionId==='F04')f04MotionChanged(state,next);
  const f05BeforeMove=state.partnerENU?.slice();
  state.partnerENU = next;
  if(state.missionId==='F05')f05PartnerMoved(state,f05BeforeMove,next);
  return next;
}

/* ================= F03: Real 2D Delaunay TIN, Breaklines, Coverage Hull & Geometric Cross-Section ================= */

function cross2(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segIntersect2(p1, p2, p3, p4) {
  const d1 = cross2(p3.u, p3.v, p4.u, p4.v, p1.u, p1.v);
  const d2 = cross2(p3.u, p3.v, p4.u, p4.v, p2.u, p2.v);
  const d3 = cross2(p1.u, p1.v, p2.u, p2.v, p3.u, p3.v);
  const d4 = cross2(p1.u, p1.v, p2.u, p2.v, p4.u, p4.v);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) &&
         ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

function inCircumcircle(a, b, c, p) {
  const ax = a.u - p.u, ay = a.v - p.v;
  const bx = b.u - p.u, by = b.v - p.v;
  const cx = c.u - p.u, cy = c.v - p.v;
  const det =
    (ax * ax + ay * ay) * (bx * cy - cx * by) -
    (bx * bx + by * by) * (ax * cy - cx * ay) +
    (cx * cx + cy * cy) * (ax * by - bx * ay);
  const orient = cross2(a.u, a.v, b.u, b.v, c.u, c.v);
  return orient > 0 ? det > 1e-10 : det < -1e-10;
}

export function computeCoverageHull(pts) {
  if (pts.length < 3) return pts.slice();
  const s = pts.slice().sort((a, b) => a.u - b.u || a.v - b.v);
  const lower = [];
  for (const p of s) {
    while (lower.length >= 2 && cross2(lower[lower.length - 2].u, lower[lower.length - 2].v, lower[lower.length - 1].u, lower[lower.length - 1].v, p.u, p.v) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (upper.length >= 2 && cross2(upper[upper.length - 2].u, upper[upper.length - 2].v, upper[upper.length - 1].u, upper[upper.length - 1].v, p.u, p.v) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop(); upper.pop();
  return [...lower, ...upper];
}

export function pointInPoly(poly, u, v) {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].u, yi = poly[i].v;
    const xj = poly[j].u, yj = poly[j].v;
    const hit = ((yi > v) !== (yj > v)) && (u < (xj - xi) * (v - yi) / ((yj - yi) || 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

/* Bowyer-Watson 2D Delaunay triangulation + constraint edge flipping for breaklines. */
export function buildConstrainedTIN(surfacePts, breakSegments = []) {
  const pts = surfacePts.filter(p => Number.isFinite(p.u) && Number.isFinite(p.v) && Number.isFinite(p.h));
  if (pts.length < 3) return { pts, triangles: [], hull: computeCoverageHull(pts), breakSegments };
  const n = pts.length;
  const minU = Math.min(...pts.map(p => p.u)), maxU = Math.max(...pts.map(p => p.u));
  const minV = Math.min(...pts.map(p => p.v)), maxV = Math.max(...pts.map(p => p.v));
  const span = Math.max(maxU - minU, maxV - minV, 10) * 10;
  const cu = (minU + maxU) * 0.5, cv = (minV + maxV) * 0.5;
  const all = [
    ...pts,
    { u: cu - 2 * span, v: cv - span, h: 0 },
    { u: cu + 2 * span, v: cv - span, h: 0 },
    { u: cu, v: cv + 2 * span, h: 0 },
  ];
  let tris = [[n, n + 1, n + 2]];
  for (let i = 0; i < n; i++) {
    const p = all[i];
    const bad = tris.filter(t => inCircumcircle(all[t[0]], all[t[1]], all[t[2]], p));
    const edgeCount = new Map();
    const addE = (a, b) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
    };
    for (const t of bad) { addE(t[0], t[1]); addE(t[1], t[2]); addE(t[2], t[0]); }
    tris = tris.filter(t => !bad.includes(t));
    for (const [k, cnt] of edgeCount.entries()) {
      if (cnt === 1) {
        const [a, b] = k.split('_').map(Number);
        tris.push([a, b, i]);
      }
    }
  }
  tris = tris.filter(t => t[0] < n && t[1] < n && t[2] < n);

  // Enforce breakline constraint segments by flipping crossing shared diagonals
  for (const [bi, bj] of breakSegments) {
    if (bi < 0 || bj < 0 || bi >= n || bj >= n || bi === bj) continue;
    for (let iter = 0; iter < 16; iter++) {
      let flipped = false;
      for (let ti = 0; ti < tris.length && !flipped; ti++) {
        for (let tj = ti + 1; tj < tris.length && !flipped; tj++) {
          const shared = tris[ti].filter(v => tris[tj].includes(v));
          if (shared.length !== 2) continue;
          const [s0, s1] = shared;
          if (!segIntersect2(pts[s0], pts[s1], pts[bi], pts[bj])) continue;
          const o0 = tris[ti].find(v => v !== s0 && v !== s1);
          const o1 = tris[tj].find(v => v !== s0 && v !== s1);
          if (cross2(pts[o0].u, pts[o0].v, pts[o1].u, pts[o1].v, pts[s0].u, pts[s0].v) *
              cross2(pts[o0].u, pts[o0].v, pts[o1].u, pts[o1].v, pts[s1].u, pts[s1].v) < 0) {
            tris[ti] = [o0, o1, s0];
            tris[tj] = [o0, o1, s1];
            flipped = true;
          }
        }
      }
      if (!flipped) break;
    }
  }

  return { pts, triangles: tris, hull: computeCoverageHull(pts), breakSegments };
}

export function evalTIN(tin, u, v) {
  if (!tin?.triangles?.length) return null;
  for (const t of tin.triangles) {
    const a = tin.pts[t[0]], b = tin.pts[t[1]], c = tin.pts[t[2]];
    const denom = (b.v - c.v) * (a.u - c.u) + (c.u - b.u) * (a.v - c.v);
    if (Math.abs(denom) < 1e-10) continue;
    const w0 = ((b.v - c.v) * (u - c.u) + (c.u - b.u) * (v - c.v)) / denom;
    const w1 = ((c.v - a.v) * (u - c.u) + (a.u - c.u) * (v - c.v)) / denom;
    const w2 = 1.0 - w0 - w1;
    if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) {
      return w0 * a.h + w1 * b.h + w2 * c.h;
    }
  }
  return null; // Outside TIN coverage -> explicitly null ("нет данных"), NEVER 0!
}

/* True geometric cross-section by intersecting line v = vLine with actual TIN triangle edges! */
export function sampleCrossSection(tin,vLine=3.5){return sampleF03Section(tin,vLine);}
export function buildF03Model(state){return buildF03ModelStrict(state);}
export function gradeF03(state,sub={}){return gradeF03Strict(state,sub);}

/* ================= F04: Fresh Unique Binding + Exact F01 Network + Independent K4 Azimuth/Residual Check ================= */

function isAcceptedRefNode(nm) {
  return nm === 'MEAS_REF_K1_PRISM' || nm === 'MEAS_REF_K2_PRISM' || nm === 'MEAS_REF_K4_PRISM';
}
const REF_COORDS = {
  MEAS_REF_K1_PRISM: [F01_CATALOG.K1.e, F01_CATALOG.K1.n],
  MEAS_REF_K2_PRISM: [F01_CATALOG.K2.e, F01_CATALOG.K2.n],
  MEAS_REF_K4_PRISM: [F01_CATALOG.K4.e, F01_CATALOG.K4.n],
};

function computeFromStation(stEnu, bsObs, targetObs) {
  const [bsE, bsN] = REF_COORDS[bsObs.nodeName];
  const azTrue = bearingDeg(stEnu[0], stEnu[1], bsE, bsN);
  const ori = signedAngleDeg(azTrue - bsObs.haDeg);
  const azT = (targetObs.haDeg + ori) * DEG;
  return {
    e: stEnu[0] + targetObs.hd * Math.sin(azT),
    n: stEnu[1] + targetObs.hd * Math.cos(azT),
    azDeg: normAzDeg(targetObs.haDeg + ori),
  };
}

// F04_ENGINE_REPAIR_V2 -- all mechanics scoped to dedicated module.
export function placeBatterboard(state,slotId,obsId){return f04PlaceBatterboard(state,slotId,obsId);}
export function gradeF04(state,sub={}){return f04Grade(state,sub);}

/* ================= F05: BOTH Fence Faces + Fresh Unique Binding + ST2 Reconstruction ================= */

export {parseF05ArrowMark,placeOffsetStake,gradeF05Strict as gradeF05} from './f05-repair.mjs';

/* ================= U01: 6th-Horizon 18×12 m Layout + Independent External Control ================= */

export function gradeU01(state, sub = {}) { return gradeU01Strict(state, sub); }

/* U02-physical-v2 */
import {ensureU02,recordU02,deriveU02,submitU02,validateCompletedU02} from './u02-state.mjs';
export {validateCompletedU02};
export function recordDlReading(state,row){if(state.missionId!=='U02')return null;const res=recordU02(state,row);return res.ok?row:null;}
export function computeU02Run(state){return deriveU02(ensureU02(state));}
export function gradeU02(state,sub={}){return submitU02(state,sub);}

