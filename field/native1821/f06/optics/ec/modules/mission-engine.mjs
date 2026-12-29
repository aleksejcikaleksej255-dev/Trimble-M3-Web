/* Deterministic mission state & strict engineering grader for №3 E01, №4 E02, №5 E03.
 * Pure ES module — zero DOM dependencies, fully unit-testable in Node.js!
 *
 * Guarantees:
 *   - No answer leaks before measurement
 *   - No progress awarded on rejected/wrong submissions
 *   - Strict validation of real physical targets, EDM mode, optical focus, verticality,
 *     repeat check (E02), signed left offset, explicit direction marking & independent ST2 (E03).
 */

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
  if (!state.partnerLocal) return null;
  state.partnerLocal = [
    Number((state.partnerLocal[0] + du).toFixed(3)),
    Number((state.partnerLocal[1] + dv).toFixed(3)),
  ];
  return [...state.partnerLocal];
}

export function setPartnerLocal(state, u, v) {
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
export function gradeE01(state, sub) {
  const errors = [];
  const validObs = state.observations.filter(o => o.focused && o.edmMode === 'NP');
  const getLast = (node) => [...validObs].reverse().find(o => o.nodeName === node);

  // Reject if user recorded WRONG_* surfaces as intended measurements without warning?
  // Require all 4 real inner surfaces:
  const needed = ['MEAS_U0_LEFT', 'MEAS_U0_RIGHT', 'MEAS_U2_LEFT', 'MEAS_U2_RIGHT'];
  const found = {};
  for (const n of needed) {
    const o = getLast(n);
    if (!o) {
      errors.push(`Отсутствует валидное измерение (MSR2, в фокусе): ${n}.`);
    } else {
      found[n] = o;
    }
  }

  // Check if user submitted values matching wrong distractor or missing second section
  const w0 = parseRuNum(sub.widthU0);
  const w2 = parseRuNum(sub.widthU2);
  const wMin = parseRuNum(sub.minWidth);
  const defMm = parseRuNum(sub.deficitMm);
  const verdict = String(sub.verdict || '').toLowerCase();

  if (!Number.isFinite(w0)) errors.push('Не введена чистая ширина на сечении u = 0 м.');
  if (!Number.isFinite(w2)) errors.push('Не введена чистая ширина на сечении u = 2 м (одного сечения u = 0 недостаточно).');
  if (!Number.isFinite(wMin)) errors.push('Не указана минимальная чистая ширина.');
  if (!Number.isFinite(defMm)) errors.push('Не указан дефицит относительно требования 7,000 м (мм).');

  if (Object.keys(found).length === 4) {
    const measW0 = Math.abs(found.MEAS_U0_RIGHT.local[1] - found.MEAS_U0_LEFT.local[1]);
    const measW2 = Math.abs(found.MEAS_U2_RIGHT.local[1] - found.MEAS_U2_LEFT.local[1]);
    const measMin = Math.min(measW0, measW2);
    const measDefMm = Math.max(0, (7.0 - measMin) * 1000);

    // Explicitly catch oblique diagonal width error!
    const diagU0L_U2R = Math.hypot(
      found.MEAS_U2_RIGHT.local[0] - found.MEAS_U0_LEFT.local[0],
      found.MEAS_U2_RIGHT.local[1] - found.MEAS_U0_LEFT.local[1],
    );
    if (Number.isFinite(w0) && Math.abs(w0 - diagU0L_U2R) < 0.08) {
      errors.push('Указана косая пространственная дистанция между смещёнными по u стойками, а не поперечная ширина.');
    }

    if (Number.isFinite(w0) && Math.abs(w0 - measW0) > 0.015) errors.push(`Ширина на u=0 не сходится с журналом (введено ${w0.toFixed(3)} м).`);
    if (Number.isFinite(w2) && Math.abs(w2 - measW2) > 0.015) errors.push(`Ширина на u=2 не сходится с журналом (введено ${w2.toFixed(3)} м).`);
    if (Number.isFinite(wMin) && Math.abs(wMin - measMin) > 0.015) errors.push(`Минимум указан неверно (введено ${wMin.toFixed(3)} м).`);
    if (Number.isFinite(defMm) && Math.abs(defMm - measDefMm) > 10) errors.push(`Дефицит (мм) не соответствует замеру относительно 7,000 м.`);

    // Check against canonical truth from missions/E01.md
    if (Math.abs(measW0 - 7.070) > 0.025 || Math.abs(measW2 - 6.920) > 0.025) {
      errors.push('Замеры не соответствуют фактическим внутренним плоскостям ворот.');
    }
  }

  if (verdict && !/(не проход|дефицит|узк|отказ|fail|no)/i.test(verdict)) {
    errors.push('Заключение о проходе 7,000 м неверное — габарит не проходит.');
  }

  const passed = errors.length === 0;
  if (passed) {
    state.passed = true;
    state.progressAwarded = 1;
  }
  return {
    passed,
    progressAwarded: state.progressAwarded,
    errors,
    summary: passed
      ? 'E01 принята! Оба поперечника сняты чисто: u=0 → 7,070 м, u=2 → 6,920 м (минимум 6,920 м, дефицит 80 мм).'
      : `E01 отклонена (${errors.length} замеч.). Прогресс не начислен.`,
  };
}

// =====================================================================
// STRICT GRADER: №4 E02 — Просвет под пешеходной галереей
// =====================================================================
export function gradeE02(state, sub) {
  const errors = [];
  const validObs = state.observations.filter(o => o.focused && o.edmMode === 'NP');
  const allOf = (node) => validObs.filter(o => o.nodeName === node);

  const lRoad = allOf('MEAS_LEFT_ROAD');
  const lBeam = allOf('MEAS_LEFT_BEAM');
  const rRoad = allOf('MEAS_RIGHT_ROAD');
  const rBeam = allOf('MEAS_RIGHT_BEAM');

  if (!lRoad.length) errors.push('Нет валидного замера покрытия левой полосы (MSR2, в фокусе).');
  if (!lBeam.length) errors.push('Нет валидного замера нижней грани балки над левой полосой.');
  if (!rRoad.length) errors.push('Нет валидного замера покрытия правой полосы.');
  if (!rBeam.length) errors.push('Нет валидного замера нижней грани балки над правой полосой.');

  // Mandatory repeat of critical (right) lane!
  if (rBeam.length < 2) errors.push('Требуется обязательный повторный замер нижней грани балки на критической правой полосе (минимум 2 наблюдения).');
  if (rRoad.length < 2) errors.push('Требуется обязательный повторный замер покрытия на критической правой полосе (минимум 2 наблюдения).');

  // Check verticality of each lane pair (road & beam must share same vertical!)
  if (lRoad.length && lBeam.length) {
    const a = lRoad.at(-1), b = lBeam.at(-1);
    const dv = Math.hypot(a.enu[0] - b.enu[0], a.enu[1] - b.enu[1]);
    if (dv > 0.65) errors.push(`Левая полоса: покрытие и балка не в одной вертикали (разнос ${dv.toFixed(2)} м).`);
  }
  if (rRoad.length && rBeam.length) {
    const a = rRoad.at(-1), b = rBeam.at(-1);
    const dv = Math.hypot(a.enu[0] - b.enu[0], a.enu[1] - b.enu[1]);
    if (dv > 0.65) errors.push(`Правая полоса: покрытие и балка не в одной вертикали (разнос ${dv.toFixed(2)} м).`);
  }

  // Flag if user tried using wrong upper flange or offset puddle in answers
  const cL = parseRuNum(sub.leftClearance);
  const cR = parseRuNum(sub.rightClearance);
  const cMin = parseRuNum(sub.minClearance);
  const defMm = parseRuNum(sub.deficitMm);
  const verdict = String(sub.verdict || '').toLowerCase();

  if (!Number.isFinite(cL)) errors.push('Не введён просвет левой полосы.');
  if (!Number.isFinite(cR)) errors.push('Не введён просвет правой полосы.');
  if (!Number.isFinite(cMin)) errors.push('Не указан минимальный просвет.');
  if (!Number.isFinite(defMm)) errors.push('Не указан дефицит относительно габарита 4,450 м (мм).');

  if (lRoad.length && lBeam.length && rRoad.length && rBeam.length) {
    const measL = lBeam.at(-1).enu[2] - lRoad.at(-1).enu[2];
    const measR = rBeam.at(-1).enu[2] - rRoad.at(-1).enu[2];
    const measMin = Math.min(measL, measR);
    const measDefMm = Math.max(0, (4.450 - measMin) * 1000);

    // Reject cross-lane subtraction (left beam - right road or vice versa)
    const cross1 = lBeam.at(-1).enu[2] - rRoad.at(-1).enu[2];
    const cross2 = rBeam.at(-1).enu[2] - lRoad.at(-1).enu[2];
    if ((Number.isFinite(cL) && Math.abs(cL - cross1) < 0.008 && Math.abs(cL - measL) > 0.015) ||
        (Number.isFinite(cR) && Math.abs(cR - cross2) < 0.008 && Math.abs(cR - measR) > 0.015)) {
      errors.push('Обнаружено вычитание отметок разных поперечников (левый с правым).');
    }

    if (Number.isFinite(cL) && Math.abs(cL - measL) > 0.010) errors.push(`Просвет левой полосы не сходится с замером (${cL.toFixed(3)} м).`);
    if (Number.isFinite(cR) && Math.abs(cR - measR) > 0.010) errors.push(`Просвет правой полосы не сходится с замером (${cR.toFixed(3)} м).`);
    if (Number.isFinite(cMin) && Math.abs(cMin - measMin) > 0.010) errors.push(`Минимальный просвет не сходится с журналом.`);
    if (Number.isFinite(defMm) && Math.abs(defMm - measDefMm) > 8) errors.push(`Дефицит (мм) относительно 4,450 м не сходится.`);
  }

  if (verdict && !/(не проход|дефицит|ниж|отказ|fail|no)/i.test(verdict)) {
    errors.push('Заключение неверное — просвет ниже 4,450 м.');
  }

  const passed = errors.length === 0;
  if (passed) {
    state.passed = true;
    state.progressAwarded = 1;
  }
  return {
    passed,
    progressAwarded: state.progressAwarded,
    errors,
    summary: passed
      ? 'E02 принята! Просветы 4,445 м и 4,435 м (минимум 4,435 м, дефицит 15 мм), повтор критического места подтверждён.'
      : `E02 отклонена (${errors.length} замеч.). Прогресс не начислен.`,
  };
}

// =====================================================================
// STRICT GRADER: №5 E03 — Выноски при переносе ограждения
// =====================================================================
export function gradeE03(state, sub) {
  const errors = [];
  const validPrisms = state.observations.filter(o => o.focused && o.edmMode === 'PR');

  // 1. Primary station ST1 orientation on BOTH A and B
  const st1A = validPrisms.some(o => o.stationId === 'ST1' && o.nodeName === 'MEAS_BASE_A_PRISM');
  const st1B = validPrisms.some(o => o.stationId === 'ST1' && o.nodeName === 'MEAS_BASE_B_PRISM');
  if (!st1A || !st1B) errors.push('На ST1 не сняты обе постоянные точки базы A и B (MSR1, в фокусе).');

  // 2. Both witness stakes W1 & W2 physically hammered with valid side & marking
  const w1 = state.stakes.W1;
  const w2 = state.stakes.W2;
  if (!w1) errors.push('Не закреплена выносная риска W1 (PK10).');
  if (!w2) errors.push('Не закреплена выносная риска W2 (PK15).');

  if (w1) {
    const mc = validateWitnessMarking(w1.marking);
    if (!mc.ok) errors.push(`W1: ${mc.reason}`);
    const err = Math.hypot(w1.u - 3.600, w1.v - 9.800);
    if (w1.offsetLeft < 0) errors.push('W1 установлена справа от хода A→B (зеркальная ошибка).');
    else if (err > 0.080) errors.push(`W1 смещена от проектной (3,600; 9,800) на ${(err * 1000).toFixed(0)} мм.`);
  }
  if (w2) {
    const mc = validateWitnessMarking(w2.marking);
    if (!mc.ok) errors.push(`W2: ${mc.reason}`);
    const err = Math.hypot(w2.u - 6.600, w2.v - 13.800);
    if (w2.offsetLeft < 0) errors.push('W2 установлена справа от хода A→B (зеркальная ошибка).');
    else if (err > 0.080) errors.push(`W2 смещена от проектной (6,600; 13,800) на ${(err * 1000).toFixed(0)} мм.`);
  }

  // 3. Independent check from ST2!
  const st2Base = validPrisms.some(o => o.stationId === 'ST2' && (o.nodeName === 'MEAS_BASE_A_PRISM' || o.nodeName === 'MEAS_BASE_B_PRISM'));
  const st2W1 = [...validPrisms].reverse().find(o => o.stationId === 'ST2' && o.nodeName === 'MEAS_STAKE_W1');
  const st2W2 = [...validPrisms].reverse().find(o => o.stationId === 'ST2' && o.nodeName === 'MEAS_STAKE_W2');
  if (!st2Base) errors.push('На независимой станции ST2 не выполнена привязка к базе (A или B).');
  if (!st2W1 || !st2W2) errors.push('С независимой станции ST2 не измерены обе забитые выносные риски W1 и W2.');

  if (st2W1 && st2W2) {
    const span = Math.hypot(st2W2.local[0] - st2W1.local[0], st2W2.local[1] - st2W1.local[1]);
    if (Math.abs(span - 5.0) > 0.060) errors.push(`Контрольная длина W1–W2 с ST2 равна ${span.toFixed(3)} м вместо 5,000 м.`);
    const lc1 = e03LineCoords(st2W1.local[0], st2W1.local[1]);
    const lc2 = e03LineCoords(st2W2.local[0], st2W2.local[1]);
    if (lc1.offsetLeft <= 2.90 || lc2.offsetLeft <= 2.90) {
      errors.push('Контроль с ST2 не подтверждает перпендикулярное отстояние +3,000 м слева от базы A→B.');
    }
  }

  // 4. Player's submitted summary values
  const subDist = parseRuNum(sub.spanM);
  const subSide = String(sub.side || '').toLowerCase();
  const subOff = parseRuNum(sub.offsetFromAB);
  if (!Number.isFinite(subDist) || Math.abs(subDist - 5.0) > 0.060) errors.push('Указано неверное расстояние между выносками (ожидается 5,000 м).');
  if (!Number.isFinite(subOff) || Math.abs(subOff - 3.0) > 0.060) errors.push('Указано неверное суммарное отстояние выносок от базы A→B (2 + 1 = 3,000 м).');
  if (!/(лев|left)/i.test(subSide)) errors.push('Неверно указана сторона выноски относительно хода A→B (требуется «влево»).');

  const passed = errors.length === 0;
  if (passed) {
    state.passed = true;
    state.progressAwarded = 1;
  }
  return {
    passed,
    progressAwarded: state.progressAwarded,
    errors,
    summary: passed
      ? 'E03 принята! Выноски W1(3,600; 9,800) и W2(6,600; 13,800) закреплены слева с подписью стороны и проверены с ST2 (5,000 м).'
      : `E03 отклонена (${errors.length} замеч.). Прогресс не начислен.`,
  };
}
