(() => {
  // Local training grid. The K3 coordinates reproduce the ZERO-A example.
  const catalog = {
    K1: {n: 1000, e: 2000, sign: 'Болт у южного въезда'},
    K2: {n: 1020, e: 2030, sign: 'Марка у восточного ограждения'},
    K3: {n: 1060, e: 2000, sign: 'Два похожих болта у северного ограждения. У одного нет номера.'},
    K4: {n: 1040, e: 1985, sign: 'Болт у западного ограждения'}
  }
  const stationTargets = {K1: ['K2', 'K3', 'K4'], K4: ['K2', 'K3']}
  const radians = Math.PI / 180
  const toleranceMm = 15
  const bearing = (from, to) => Math.atan2(to.e - from.e, to.n - from.n) / radians
  const signed = angle => ((angle + 540) % 360 + 360) % 360 - 180

  function scene(stationId) {
    const targets = stationTargets[stationId].map(name => {
      const {n, e} = catalog[name]
      const offset = name === 'K3' ? [-.022, .031] : name === 'K4' ? [-.002, .003] : [0, 0]
      return {name, n: n + offset[0], e: e + offset[1], z: 0, ht: 1.6}
    })
    targets.push({name: 'Без номера', n: 1060.65, e: 2000.9, z: 0, ht: 1.6})
    return targets
  }

  function record(attempt, raw) {
    if (raw?.pt === 'Без номера') throw new Error('Безымянный болт (Б/Н) — чужая точка без номера рядом с K3, его нет в рабочем каталоге. Наведитесь на подписанную призму K3.')
    const {stationId} = attempt
    if (!stationId || raw.stationId !== stationId || !stationTargets[stationId].includes(raw.pt) ||
        !Number.isFinite(raw.hz) || !Number.isFinite(raw.d) || raw.d < 1.5 || raw.d > 120) {
      throw new Error('Отсчёт не относится к текущей установке.')
    }
    const previous = attempt.observations.filter(row => row.stationId === stationId)
    const backsight = previous.find(row => row.pointId === 'K2')
    if (previous.some(row => row.pointId === raw.pt)) {
      throw new Error('Пункт уже записан с этой станции.')
    }
    if (raw.pt !== 'K2' && !backsight) {
      throw new Error('Сначала наведитесь на K2 и запишите ориентирование.')
    }
    const station = catalog[stationId]
    const orientation = raw.pt === 'K2'
      ? signed(bearing(station, catalog.K2) - raw.hz)
      : backsight.orientation
    const az = (raw.hz + orientation) * radians
    const n = station.n + raw.d * Math.cos(az)
    const e = station.e + raw.d * Math.sin(az)
    const reference = catalog[raw.pt]
    const dxMm = Math.round((n - reference.n) * 1000)
    const dyMm = Math.round((e - reference.e) * 1000)
    attempt.observations.push({
      stationId, pointId: raw.pt, hz: raw.hz, hd: raw.d, orientation, n, e,
      dxMm, dyMm, deviationMm: Math.hypot(n - reference.n, e - reference.e) * 1000
    })
  }

  function validateReadings(attempt) {
    if (!Array.isArray(attempt?.observations) || attempt.observations.some(o =>
      !o || ![o.n,o.e,o.hz,o.hd,o.deviationMm].every(Number.isFinite) || o.hd<=0 || o.deviationMm<0
    )) return 'В журнале есть неполный отсчёт. Повторите серию.'
    const find = (stationId, pointId) => attempt.observations.find(row => row.stationId === stationId && row.pointId === pointId)
    const check = find('K1', 'K4')
    const first = find('K1', 'K3')
    const repeat = find('K4', 'K3')
    if (!first || !repeat || !check) return 'Нужны K3 и K4 со станции K1 и повтор K3 со станции K4.'
    if ([find('K1', 'K2'), find('K4', 'K2'), check].some(row => !row || row.deviationMm > toleranceMm)) {
      return 'Контроль опоры вне допуска. Повторите наблюдения с проверенным ориентированием.'
    }
    if ([first, repeat].some(row => row.deviationMm <= toleranceMm)) {
      return 'Расхождение K3 не подтверждено обоими измерениями.'
    }
    if (Math.hypot(first.n - repeat.n, first.e - repeat.e) * 1000 > toleranceMm) {
      return 'Два определения K3 расходятся между собой. Начните новую серию и уточните наведение.'
    }
    return ''
  }

  function report(attempt) {
    if (validateReadings(attempt)) return null
    const mm = attempt.observations.filter(o => o.pointId==='K3').map(o =>
      o.stationId+' — '+o.deviationMm.toFixed(1)+' мм').join(', ')
    return {k3:'hold',sheet:'B',support:'K1,K2,K4',
      reason:'Отклонения K3 с двух станций превышают допуск '+toleranceMm+' мм ('+mm+'). Опорные измерения в допуске.'}
  }

  function diagnose(attempt) {
    const rows = Array.isArray(attempt?.observations) ? attempt.observations : []
    if (!rows.length) return null
    const replaced = Array.isArray(attempt?.replaced) ? attempt.replaced : []
    const find = (stationId, pointId) => rows.find(row => row.stationId === stationId && row.pointId === pointId)
    const ok = row => !!row && Number.isFinite(row.deviationMm) && row.deviationMm <= toleranceMm
    const fmt = v => Number(v).toLocaleString('ru', {minimumFractionDigits: 1, maximumFractionDigits: 1})
    const make = (stationId, pointId, clearPoints, title, reason, actionLabel) => {
      const clearSet = new Set(clearPoints.map(([s, p]) => s + ':' + p))
      const preservedCount = rows.filter(r => !clearSet.has(r.stationId + ':' + r.pointId)).length
      return {stationId, pointId, clearPoints, title, reason, actionLabel, preservedCount}
    }

    const broken = rows.filter(o => !o || ![o.n, o.e, o.hz, o.hd, o.deviationMm].every(Number.isFinite) || o.hd <= 0 || o.deviationMm < 0)
    if (broken.length) {
      const firstBad = broken[0]
      const st = ['K1', 'K4'].includes(firstBad?.stationId) ? firstBad.stationId : (attempt.stationId || 'K1')
      const pt = stationTargets[st]?.includes(firstBad?.pointId) ? firstBad.pointId : 'K2'
      return make(
        st, pt, broken.map(r => [r.stationId, r.pointId]),
        'Повторите повреждённый отсчёт',
        'В журнале обнаружен неполный отсчёт. Остальные верные замеры сохранены.',
        'Перемерить ' + pt
      )
    }

    const k1k2 = find('K1', 'K2')
    if (k1k2 && !ok(k1k2)) {
      const k1Rows = rows.filter(r => r.stationId === 'K1').map(r => [r.stationId, r.pointId])
      return make(
        'K1', 'K2', k1Rows,
        'Уточните ориентирование K2',
        'Ориентирование на K2 со станции K1 вне допуска (' + fmt(k1k2.deviationMm) + ' мм > ' + toleranceMm + ' мм). Наведитесь точно в центр призмы K2.',
        'Перемерить K2'
      )
    }

    const k1k4 = find('K1', 'K4')
    if (k1k4 && !ok(k1k4)) {
      const repeatedSameOrient = k1k2 && replaced.some(r =>
        r.stationId === 'K1' && r.pointId === 'K4' && Math.abs(r.orientation - k1k2.orientation) < 1e-6)
      if (!repeatedSameOrient) {
        return make(
          'K1', 'K4', [['K1', 'K4']],
          'Перемерьте K4 со станции K1',
          'Контроль K4 дал ' + fmt(k1k4.deviationMm) + ' мм (допуск ' + toleranceMm + ' мм). Верные замеры K2 и K3 сохранены — совместите перекрестие точно с центром призмы K4.',
          'Перемерить K4'
        )
      }
      const k1Rows = rows.filter(r => r.stationId === 'K1').map(r => [r.stationId, r.pointId])
      return make(
        'K1', 'K2', k1Rows,
        'Уточните ориентирование K2 на K1',
        'Повторный замер K4 снова вне допуска (' + fmt(k1k4.deviationMm) + ' мм) — ориентирование на K2 взято со смещением. Перемерьте K2 точно по центру.',
        'Перемерить ориентир K2'
      )
    }

    const k4k2 = find('K4', 'K2')
    if (k4k2 && !ok(k4k2)) {
      const k4Rows = rows.filter(r => r.stationId === 'K4').map(r => [r.stationId, r.pointId])
      return make(
        'K4', 'K2', k4Rows,
        'Перемерьте ориентир K2 с K4',
        'Ориентирование на K2 со станции K4 вне допуска (' + fmt(k4k2.deviationMm) + ' мм). Все замеры со станции K1 сохранены.',
        'Перемерить K2 с K4'
      )
    }

    const first = find('K1', 'K3')
    const repeat = find('K4', 'K3')
    if (!first || !repeat || !k1k4) return null

    if (ok(first) && !ok(repeat)) {
      return make(
        'K1', 'K3', [['K1', 'K3']],
        'Перемерьте K3 со станции K1',
        'Замер K3 с K1 (' + fmt(first.deviationMm) + ' мм) не совпал с контролем с K4 (' + fmt(repeat.deviationMm) + ' мм). Остальные 4 замера сохранены — проверьте подписанную призму K3 (не Б/Н).',
        'Перейти на K1 и перемерить K3'
      )
    }
    if (!ok(first) && ok(repeat)) {
      return make(
        'K4', 'K3', [['K4', 'K3']],
        'Перемерьте K3 со станции K4',
        'Замер K3 с K4 (' + fmt(repeat.deviationMm) + ' мм) не подтвердил отклонение с K1 (' + fmt(first.deviationMm) + ' мм). Остальные 4 замера сохранены — проверьте подписанную призму K3 (не Б/Н).',
        'Перемерить K3 с K4'
      )
    }

    const diffMm = Math.hypot(first.n - repeat.n, first.e - repeat.e) * 1000
    if (ok(first) && ok(repeat) || diffMm > toleranceMm) {
      const triedK4K3 = k4k2 && replaced.some(r =>
        r.stationId === 'K4' && r.pointId === 'K3' && Math.abs(r.orientation - k4k2.orientation) < 1e-6)
      const triedK4K2 = replaced.some(r => r.stationId === 'K4' && r.pointId === 'K2')
      const triedK1K3 = replaced.some(r => r.stationId === 'K1' && r.pointId === 'K3')
      if (!triedK4K3) {
        return make(
          'K4', 'K3', [['K4', 'K3']],
          'Перемерьте K3 со станции K4',
          'Два определения K3 разошлись на ' + fmt(diffMm) + ' мм (допуск ' + toleranceMm + ' мм). Остальные 4 замера сохранены — наведитесь точно в центр подписанной призмы K3.',
          'Перемерить K3 с K4'
        )
      }
      if (!triedK4K2) {
        return make(
          'K4', 'K2', [['K4', 'K2'], ['K4', 'K3']],
          'Уточните ориентир K2 на K4',
          'Расхождение по K3 сохраняется (' + fmt(diffMm) + ' мм). Замеры со станции K1 сохранены — уточните ориентирование K2 на K4 и повторите K3.',
          'Перемерить K2 и K3 с K4'
        )
      }
      if (!triedK1K3) {
        return make(
          'K1', 'K3', [['K1', 'K3']],
          'Перемерьте K3 со станции K1',
          'Повтор с K4 стабилен, а расхождение с K1 равно ' + fmt(diffMm) + ' мм. Остальные 4 замера сохранены — перейдите на K1 и перемерьте подписанную призму K3.',
          'Перейти на K1 и перемерить K3'
        )
      }
      const k1Rows = rows.filter(r => r.stationId === 'K1').map(r => [r.stationId, r.pointId])
      return make(
        'K1', 'K2', k1Rows,
        'Уточните ориентирование на K1',
        'Расхождение K3 (' + fmt(diffMm) + ' мм) указывает на смещение ориентирования на K1. Замеры со станции K4 сохранены — уточните станцию K1.',
        'Перейти на K1'
      )
    }

    return null
  }

  function evaluate(attempt, decision) {
    const error=validateReadings(attempt)
    if(error)return error
    if (decision?.k3 !== 'hold' || decision.sheet !== 'B' ||
        decision.support !== 'K1,K2,K4' || String(decision.reason ?? "").trim().length < 8) {
      return 'Отчёт не совпадает с проверкой опор. Повторите отправку из журнала.'
    }
    return ''
  }

  window.CareerF01 = {catalog, scene, record, report, evaluate, diagnose, toleranceMm}
})()
