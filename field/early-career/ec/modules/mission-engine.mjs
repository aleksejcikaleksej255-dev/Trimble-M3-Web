/* Deterministic mission state & strict engineering grader for №3 E01, №4 E02, №5 E03.
 * Pure ES module — zero DOM dependencies, fully unit-testable in Node.js!
 *
 * Guarantees:
 *   - No answer leaks before measurement
 *   - No progress awarded on rejected/wrong submissions
 *   - Strict validation of real physical targets, EDM mode, optical focus, verticality,
 *     repeat check (E02), signed left offset, explicit direction marking & independent ST2 (E03).
 */

// E01_EPOCH_ENGINE_V2
import {createE01Epoch,recordE01,gradeE01Epoch} from './e01-epoch.mjs';

// E02_MEASURED_ENGINE_V1
import {createE02State,recordE02,gradeE02Measured} from './e02-measurement.mjs';
// E03_MEASURED_ENGINE_V1
import {createE03State,recordE03,moveE03Partner,placeE03Stake,gradeE03Measured,validateE03Mark} from './e03-measurement.mjs';
export function parseRuNum(raw) {
  if (raw === null || raw === undefined) return NaN;
  const s = String(raw).trim().replace(',', '.').replace(/\s+/g, '');
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function createMissionState(missionId) {
  return {
    missionId,
    ...(missionId==='E03'?{e03:createE03State()}:{}),
    ...(missionId==='E02'?{e02:createE02State()}:{}),
    ...(missionId === 'E01' ? {e01:createE01Epoch()} : {}),
    stationId: 'ST1',
    observations: [], // valid accepted observations
    rejected: [],     // rejected attempts with reason
    passed: false,
    progressAwarded: 0,
    // E03 specific dynamic world state
    partnerLocal: missionId === 'E03' ? [2.0, 3.0] : null,
    stakes: { W1: null, W2: null }, // { u, v, marking, placedFromStation }
  };
}

export function recordObservation(state, obs) {
  if(state.missionId==='E03')return recordE03(state,obs);
  if(state.missionId==='E02')return recordE02(state,obs);
  if (state.missionId === 'E01') return recordE01(state,obs);
  const rec = {
    id: `obs_${state.observations.length + 1}`,
    stationId: obs.stationId || state.stationId,
    nodeName: obs.nodeName || '',
    kind: obs.kind || 'world',
    edmMode: obs.edmMode || 'NP',
    focused: Boolean(obs.focused),
    enu: obs.enu ? [...obs.enu] : null,
    local: obs.local ? [...obs.local] : null,
    distance: obs.distance ?? null,
    haDeg: obs.haDeg ?? null,
    vaDeg: obs.vaDeg ?? null,
    ts: Date.now(),
  };
  state.observations.push(rec);
  return rec;
}

export function recordRejection(state, reason, detail = {}) {
  const entry = { reason, stationId: state.stationId, ...detail, ts: Date.now() };
  state.rejected.push(entry);
  return entry;
}

export function movePartner(state, du, dv) {
  if(state.missionId==='E03'){const r=moveE03Partner(state,[state.partnerLocal[0]+du,state.partnerLocal[1]+dv]);return r.ok?[...state.partnerLocal]:null;}
  if (!state.partnerLocal) return null;
  state.partnerLocal = [
    Number((state.partnerLocal[0] + du).toFixed(3)),
    Number((state.partnerLocal[1] + dv).toFixed(3)),
  ];
  return [...state.partnerLocal];
}

export function setPartnerLocal(state, u, v) {
  if(state.missionId==='E03'){const r=moveE03Partner(state,[u,v]);return r.ok?[...state.partnerLocal]:null;}
  if (!state.partnerLocal) return null;
  state.partnerLocal = [Number(u.toFixed(3)), Number(v.toFixed(3))];
  return [...state.partnerLocal];
}

// Signed perpendicular distance LEFT of A(0,0)->B(12,16) (unit u=(0.6,0.8), left normal=(-0.8,0.6))
export function e03LineCoords(u, v) {
  const station = 0.6 * u + 0.8 * v;
  const offsetLeft = -0.8 * u + 0.6 * v;
  return { station, offsetLeft };
}

export function validateWitnessMarking(text) {
  const s = String(text || '').toLowerCase().trim();
  if (!s) return { ok: false, reason: 'Маркировка выноски пуста.' };
  const hasDist = /(?:^|[^\d])(?:1(?:[.,]0{1,3})?)\s*(?:м|m)(?:$|[^а-яa-z])/i.test(s);
  if (!hasDist) return { ok: false, reason: 'В маркировке должно быть указано расстояние 1,000 м (1 м).' };
  // Must explicitly state direction back from witness stake to fence line (right / to fence / ->)
  // Bare "+1", "-1", "1 м" without direction are rejected!
  const hasSide = /(вправ|справ|право|к лини|к оград|→|->)/i.test(s);
  if (!hasSide) return { ok: false, reason: 'Не указана сторона обратного переноса (например: «1,000 м вправо к линии ограды»). Голое «+1» не принимается.' };
  return { ok: true };
}

export function placeWitnessStake(state, slot, obsId, marking) {
  if(state.missionId==='E03')return placeE03Stake(state,slot,obsId,marking);
  if (!['W1', 'W2'].includes(slot)) return { ok: false, reason: 'Неизвестный слот выноски.' };
  const obs = state.observations.find(o => o.id === obsId);
  if (!obs || !obs.local || !obs.focused || obs.edmMode !== 'PR') {
    return { ok: false, reason: 'Нужно действующее измерение призмы напарника (MSR1, в фокусе).' };
  }
  const markCheck = validateWitnessMarking(marking);
  if (!markCheck.ok) return markCheck;
  if (obs.nodeName !== 'MEAS_PARTNER_PRISM' && obs.nodeName !== `MEAS_STAKE_${slot}`) {
    return { ok: false, reason: 'Закрепить выноску можно только по измерению призмы напарника.' };
  }
  // Immediately reject mirror side (right of A->B)
  const lc = e03LineCoords(obs.local[0], obs.local[1]);
  if (lc.offsetLeft < 0) {
    return {
      ok: false,
      reason: `Выноска ${slot} оказалась СПРАВА от хода A→B (смещение ${lc.offsetLeft.toFixed(3)} м). Ошибка знака/стороны — перенесите напарника влево.`,
    };
  }
  state.stakes[slot] = {
    u: obs.local[0],
    v: obs.local[1],
    station: lc.station,
    offsetLeft: lc.offsetLeft,
    marking: String(marking).trim(),
    placedFromStation: obs.stationId,
  };
  return { ok: true, stake: state.stakes[slot] };
}

// =====================================================================
// STRICT GRADER: №3 E01 — Чистая ширина проезда
// =====================================================================
export function gradeE01(state, sub) { return gradeE01Epoch(state,sub); }

// =====================================================================
// STRICT GRADER: №4 E02 — Просвет под пешеходной галереей
// =====================================================================
export function gradeE02(state,sub){return gradeE02Measured(state,sub);}

// =====================================================================
// STRICT GRADER: №5 E03 — Выноски при переносе ограждения
// =====================================================================
export function gradeE03(state,sub){return gradeE03Measured(state,sub);}
