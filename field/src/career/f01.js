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
    if (raw?.pt === 'Без номера') throw new Error('Безымянный болт отсутствует в рабочем каталоге.')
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

  function evaluate(attempt, decision) {
    const error=validateReadings(attempt)
    if(error)return error
    if (decision?.k3 !== 'hold' || decision.sheet !== 'B' ||
        decision.support !== 'K1,K2,K4' || String(decision.reason ?? "").trim().length < 8) {
      return 'Отчёт не совпадает с проверкой опор. Повторите отправку из журнала.'
    }
    return ''
  }

  window.CareerF01 = {catalog, scene, record, report, evaluate, toleranceMm}
})()
