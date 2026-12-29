// resolvePRE is a build-time dependency, never supplied by a message or saved project.
function createF03(snapshot, save, resolvePRE) {
  const requireValid = (ok, reason) => {if (!ok) throw new Error(reason)}
  const text = s => typeof s==='string' && s.trim().length>0
  function context(id) {
    const p = snapshot(id), g = resolvePRE(p)
    requireValid(g && [g.geometryRevision,g.datumRevision,g.sourceSupportRevision].every(text),
      'F03 закрыта. Не утверждены поверхность PRE, установки и высотная привязка.')
    const mode = ['training','practice','pro'].includes(p.mode)?p.mode:'pro'
    const d = p.f03
    if (d) requireValid(d.version===1 && d.projectId===id && d.mode===mode &&
      d.instrumentAssignmentId==='m3' && d.epochStatus==='draft' &&
      ['geometryRevision','datumRevision','sourceSupportRevision'].every(k=>g[k]===d[k]),
      'Изменилась основа съёмки или черновик закрыт.')
    return {p,g,d,mode, journal:d && validateF03Journal(d,g,setup)}
  }
  function setup(g,id) {
    const st = g.stations.find(t=>t.id===id)
    requireValid(st && text(id) && text(st.backId) &&
      [st.n,st.e,st.h,st.backN,st.backE].every(Number.isFinite) &&
      (st.n!==st.backN || st.e!==st.backE),'Установка или ориентир не определены.')
    return st
  }
  function stationF03(id,stationId) {
    const {p,g,d,mode} = context(id)
    setup(g,stationId)
    if (d?.stationId===stationId) return p
    if (!d) p.f03 = {version:1,projectId:id,attemptId:crypto.randomUUID(),mode,
      geometryRevision:g.geometryRevision,datumRevision:g.datumRevision,
      sourceSupportRevision:g.sourceSupportRevision,instrumentAssignmentId:'m3',
      epochStatus:'draft',journalLength:0,rawObservationJournal:[],surfaceObservationIds:[],
      independentCheckObservationIds:[],breaklines:[]}
    p.f03.stationId = stationId
    p.f03.orientationObservationId = null
    return save(p,true)
  }
  function observeF03(id,input) {
    const {p,g,d} = context(id)
    requireValid(d && input?.stationId===d.stationId &&
      input.orientationObservationId===d.orientationObservationId, 'Устаревшая установка или ориентирование.')
    const r = structuredClone(input)
    d.rawObservationJournal.push(r)
    d.journalLength++
    if (r.purpose==='orientation') d.orientationObservationId = r.observationId
    else if (r.purpose==='surface') d.surfaceObservationIds.push(r.observationId)
    else if (r.purpose==='check') d.independentCheckObservationIds.push(r.observationId)
    const journal = validateF03Journal(d,g,setup)
    const last = journal[r.purpose]?.at(-1)
    const xyz = last ? {n:last.n,e:last.e,h:last.h} : null
    save(p,true)
    return {observationId:r.observationId,sequence:r.sequence,xyz}
  }
  return {
    stationF03,observeF03,
    coordinatesF03(id) {
      return context(id).journal?.surface || []
    },
    checksF03(id) {
      return context(id).journal?.check || []
    },
    f03StationError(id,stationId) {
      try {setup(context(id).g,stationId);return ''} catch(e) {return e.message}
    },
    submitF03(id) {
      context(id)
      throw new Error('Сдача PRE закрыта до проверки покрытия, линий, профиля и независимого контроля.')
    }
  }
}
