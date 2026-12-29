// Rebuild both roles solely from raw observations. No storage writes or UI state.
function validateF03Journal(d,g,setup) {
  const rad = Math.PI/180
  const requireValid = (ok, reason) => {if (!ok) throw new Error(reason)}
  const text = s => typeof s==='string' && s.trim().length>0
  const fields = ('observationId attemptId stationId geometryRevision orientationObservationId sequence instrumentId face edmMode returnStatus hzDeg zenithDeg slopeDistanceM instrumentHeightM targetHeightM targetPhysicalId pointId code purpose timestamp conversionVersion').split(' ')
  function reduce(st,back,r) {
    const a = Math.atan2(st.backE-st.e,st.backN-st.n)+(r.hzDeg-back.hzDeg)*rad
    const hd = r.slopeDistanceM*Math.sin(r.zenithDeg*rad)
    return {n:st.n+hd*Math.cos(a),e:st.e+hd*Math.sin(a),
      h:st.h+r.instrumentHeightM+r.slopeDistanceM*Math.cos(r.zenithDeg*rad)-r.targetHeightM}
  }
  const rows = d.rawObservationJournal
  requireValid(text(d.attemptId) && Array.isArray(rows) && rows.length===d.journalLength &&
    Array.isArray(d.surfaceObservationIds) && Array.isArray(d.independentCheckObservationIds),
    'Неполный журнал F03.')
  setup(g,d.stationId)
  const result = {surface:[],check:[]}
  const indices = {surface:d.surfaceObservationIds,check:d.independentCheckObservationIds}
  const seen = new Set(), points = new Set(), physical = new Map(), positions = new Map()
  let back = null
  for (const [i,r] of rows.entries()) {
    requireValid(r && fields.every(k=>Object.hasOwn(r,k)) && Object.keys(r).every(k=>fields.includes(k)),
      'Нужны только первичные наблюдения M3.')
    const st = setup(g,r.stationId)
    requireValid(r.attemptId===d.attemptId && r.geometryRevision===g.geometryRevision &&
      r.stationId===st.id && r.instrumentId==='m3' && r.conversionVersion===1 &&
      r.sequence===i+1 &&
      [r.observationId,r.targetPhysicalId,r.pointId,r.timestamp].every(text) &&
      Number.isFinite(Date.parse(r.timestamp)) && typeof r.code==='string' &&
      !seen.has(r.observationId) && !points.has(r.pointId),
      'Повтор или устаревший контекст наблюдения.')
    requireValid(['КЛ','КП'].includes(r.face) && r.returnStatus==='ok' &&
      [r.hzDeg,r.zenithDeg,r.slopeDistanceM,r.instrumentHeightM,r.targetHeightM].every(Number.isFinite) &&
      r.hzDeg>=0 && r.hzDeg<360 && r.zenithDeg>0 && r.zenithDeg<180 &&
      r.slopeDistanceM>0 && r.instrumentHeightM>0 &&
      (r.edmMode==='DR' ? r.targetHeightM===0 : r.edmMode==='PR' && r.targetHeightM>0) &&
      g.verifyReturn(st,r)===true,'Недействительный сигнал M3.')
    seen.add(r.observationId)
    points.add(r.pointId)
    const control = r.purpose==='check'
    requireValid(!physical.has(r.targetPhysicalId) || (!control && !physical.get(r.targetPhysicalId)),
      'Контроль повторяет физическую точку.')
    physical.set(r.targetPhysicalId,control)
    if (r.purpose==='orientation') {
      requireValid(r.targetPhysicalId===st.backId && (r.orientationObservationId===null ||
        (back?.stationId===st.id && r.orientationObservationId===back.observationId)), 'Неверный ориентир.')
      back = r
      continue
    }
    requireValid(back && back.stationId===st.id && r.orientationObservationId===back.observationId &&
      back.instrumentHeightM===r.instrumentHeightM,'Нарушена связь с ориентированием.')
    requireValid(['surface','check'].includes(r.purpose) &&
      indices[r.purpose][result[r.purpose].length]===r.observationId,'Нарушено разделение точек.')
    const xyz = reduce(st,back,r)
    requireValid(Object.values(xyz).every(Number.isFinite),'Ошибка редукции XYZ.')
    const key = [xyz.n,xyz.e].join(',')
    requireValid(!positions.has(key) || (!control && !positions.get(key)), 'Контроль совпадает с пикетом.')
    positions.set(key,control)
    result[r.purpose].push({pointId:r.pointId,purpose:r.purpose,...xyz})
  }
  requireValid(d.orientationObservationId===null ||
    (back && back.stationId===d.stationId && back.observationId===d.orientationObservationId),
    'Утрачено ориентирование.')
  for (const role of ['surface','check'])
    requireValid(indices[role].length===result[role].length,'Потеряны записи журнала.')
  const working = new Set(indices.surface)
  requireValid(Array.isArray(d.breaklines) && d.breaklines.every(line=>{
    const ids = Array.isArray(line)?line:line?.observationIds
    return Array.isArray(ids) && ids.every(id=>working.has(id))
  }), 'Линия содержит контрольную или неизвестную точку.')
  return result
}
