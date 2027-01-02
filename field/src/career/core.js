(() => {
  const prefix = 'geo.career.v1.project.'
  const e01ModuleURL = new URL('../../early-career/ec/modules/e01-epoch.mjs', document.currentScript.src).href
  const e02ModuleURL = new URL('../../early-career/ec/modules/e02-measurement.mjs', document.currentScript.src).href
  const e03ModuleURL = new URL('../../early-career/ec/modules/e03-measurement.mjs', document.currentScript.src).href
  const lateModuleURL = new URL('../../later-career/ec/modules/engine-06-10.mjs', document.currentScript.src).href
  const lateOrder = ["F03","F04","F05","E04","E06","F06","F07","F08","U01","U02","U03","U04","F09","F10","F11"]
  const ORDER_VERSION = "variant-b-v2"
  const extendedURL=new URL('../../u03/registry.mjs',lateModuleURL).href;
  const lateEngine=id=>import(['U01','U02','U03','U04','E04','E06','F06','F07','F08','F09','F10','F11'].includes(id)?extendedURL:lateModuleURL)
  async function latePrevious(p,id){
    const idx=lateOrder.indexOf(id);
    if(idx<0 || !canEnterE01(p))return false;
    const [a,b,c,late]=await Promise.all([import(e01ModuleURL),import(e02ModuleURL),import(e03ModuleURL),lateEngine(id)]);
    if(a.validateCompletedE01(p.e01)!==true || b.validateCompletedE02(p.e02)!==true || c.validateCompletedE03(p.e03)!==true)return false;
    
    for(const prior of lateOrder.slice(0,idx)){
      if(['U03','U04','E04','E06','F06','F07','F08','F09','F10','F11'].includes(prior)&&p.lateReceipts?.[prior]?.projectId!==p.projectId)return false;
      if(late['validateCompleted'+prior]?.(p.lateReceipts?.[prior])!==true)return false;
      // F07's accepted RB-L journal is a durable height checkpoint, not completion
      // of the separate native M3 backup/read-back/service/restore/verify stage.
      if(prior==='F07' && !late.verifiedService?.(p))return false;
    }
    return true;
  }
  function canEnterE01(project) {
    if (!project?.attempt?.accepted || !project.checkCompleted || !project.f02?.result || !project.f02?.restored) return false
    if (project.attempt.fieldVersion === 1 && window.CareerF01.evaluate(project.attempt, project.attempt.decision)) return false
    const r=window.CareerF02.report(project.f02.rows || [])
    return window.CareerF02.acceptedResult(r, project.f02.result)
  }
  const {toleranceMm} = window.CareerF01
  const modes = ['training', 'practice', 'pro']

  function normalizeF02(state) {
    if (!Array.isArray(state.rows) || state.rows.length > 4 ||
        state.rows.some((row, i) => row?.station !== (i < 2 ? 1 : 2))) {
      throw new Error('Сохранение F02 содержит некорректный журнал.')
    }
    const count = state.rows.length
    // Legacy files did not store relocation. Restore the exact previous reload semantics.
    if (!Object.hasOwn(state, 'stationId')) state.stationId = count < 2 ? 'S1' : 'S2'
    if (!['S1', 'S2'].includes(state.stationId) ||
        (count < 2 && state.stationId !== 'S1') ||
        (count > 2 && state.stationId !== 'S2')) {
      throw new Error('Сохранение F02 содержит некорректную установку.')
    }
  }

  function stationError(state, stationId) {
    if (!state) return 'Сначала откройте F02.'
    if (state.result) return 'Нивелирный ход уже принят.'
    if (!['S1', 'S2'].includes(stationId)) return 'Установка недоступна.'
    if (stationId === 'S2' && state.rows.length < 2) return 'Сначала завершите измерения на S1.'
    if (stationId === 'S1' && state.rows.length > 2) return 'Текущая серия продолжена на S2.'
    return ''
  }

  function snapshot(id) {
    const raw = localStorage.getItem(prefix + id)
    if (!raw) throw new Error('Проект не найден.')
    const project = JSON.parse(raw)
    if (project.projectId !== id || project.schemaVersion !== 1) {
      throw new Error('Сохранение имеет неподдерживаемый формат.')
    }
    if (project.f02) normalizeF02(project.f02)
    // Transparent non-destructive migration for legacy schemaVersion 1 saves -> Variant B
    if (project.orderVersion !== ORDER_VERSION) {
      project.legacyOrderVersion = project.orderVersion || 'canon-v1'
      project.orderVersion = ORDER_VERSION
      if (project.lateReceipts && typeof project.lateReceipts === 'object') {
        let lastAccepted = null
        for (const id of lateOrder) {
          if (project.lateReceipts[id]?.missionId === id) lastAccepted = id
          else break
        }
        if (lastAccepted) project.missionId = lastAccepted
      }
    }
    return project
  }

  function save(project, verify = false, creating = false) {
    // An old open tab must not resurrect a project deleted from the picker.
    if (!creating && localStorage.getItem(prefix + project.projectId) === null) throw new Error('Проект уже удалён.')
    project.updatedAt = new Date().toISOString()
    const key = prefix + project.projectId
    const raw = JSON.stringify(project)
    localStorage.setItem(key, raw)
    if (verify && localStorage.getItem(key) !== raw) {
      throw new Error('Не удалось подтвердить сохранение. Проверьте проект перед повторным сбросом.')
    }
    window.dispatchEvent(new CustomEvent('career:change', {detail: {projectId: project.projectId}}))
    return project
  }

  function nameOf(raw) {
    const name = String(raw ?? '').trim()
    if (!name || name.length > 80) throw new Error('Укажите название проекта длиной до 80 символов.')
    return name
  }

  function initialProject(projectId, name, mode) {
    return {
      schemaVersion: 1, orderVersion: ORDER_VERSION, projectId, name, mode,
      missionId: 'F01', instrumentId: 'm3', attempt: null, checkCompleted: false
    }
  }

  function projectArchive(project) {
    return JSON.stringify({format: 'geolab-career-prototype', project}, null, 2)
  }

  function edit(projectId, change) {
    const project = snapshot(projectId)
    change(project)
    return save(project)
  }

  function active(project) {
    if (!project.attempt || project.attempt.accepted) throw new Error('Откройте новую попытку.')
    return project.attempt
  }

  const projectLimit = 5
  const limitError = () => new Error('Можно сохранить не больше 5 проектов. Удалите ненужный проект и повторите.')
  function prepareDeletion(selection) {
    if (!Array.isArray(selection) || !selection.length) throw new Error('Выберите проекты для удаления.')
    const ids = new Set()
    for (const p of selection) {
      if (!p || typeof p.projectId !== 'string' || !p.projectId || ids.has(p.projectId) ||
          JSON.stringify(snapshot(p.projectId)) !== JSON.stringify(p))
        throw new Error('Список проектов изменился. Проверьте выбор ещё раз.')
      ids.add(p.projectId)
    }
    const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
    function owned(key) {
      if (key.startsWith(prefix)) return ids.has(key.slice(prefix.length))
      for (const id of ids) {
        if (!uuid.test(id)) continue // Legacy non-UUID saves: never guess ownership of ancillary keys.
        if (key === 'ten.pending.'+id ||
            ['e01.v2','e02.v1','e03.v1'].some(m=>key==='geolab.ec.'+m+':career:'+id) ||
            ['focus.ec.E01','nivo.ec.E02','focus.ec.E03'].some(m=>key==='station.v1.'+m+'.'+id) ||
            ['geolab.ec0610.career.','geolab.ec1114.career.','geolab.arrived.v1.','guide.job.','guide.db.'].some(ns=>key.startsWith(ns+id+'.'))) return true
      }
      for (const ns of ['geo.native1821.','native1821.south.','native1821.focus.']) {
        if (!key.startsWith(ns)) continue
        try { const tuple=JSON.parse(key.slice(ns.length)); return Array.isArray(tuple)&&ids.has(tuple[0]) } catch { return false }
      }
      return false
    }
    function collect() {
      const ownedValues = new Map()
      for (let i=0; i<localStorage.length; i++) {
        const key=localStorage.key(i)
        if (key && owned(key)) ownedValues.set(key,localStorage.getItem(key))
      }
      return ownedValues
    }
    const reviewed=collect()
    return () => {
      const current=collect()
      if (current.size!==reviewed.size || [...reviewed].some(([k,v])=>current.get(k)!==v))
        throw new Error('Проекты изменились во время подтверждения. Ничего не удалено.')
      const removed=[]
      try {
        for (const [k,v] of reviewed) {
          localStorage.removeItem(k)
          if (localStorage.getItem(k)!==null) throw new Error('storage')
          removed.push([k,v])
        }
      } catch {
        let restored=true
        for (const [k,v] of removed.reverse()) {
          try { if (localStorage.getItem(k)===null) localStorage.setItem(k,v); else restored=false } catch { restored=false }
        }
        throw new Error(restored?'Не удалось удалить проекты. Исходные данные сохранены.':'Не удалось вернуть часть данных. Проверьте список проектов.')
      }
      window.dispatchEvent(new CustomEvent('career:change',{detail:{deleted:[...ids]}}))
      return [...ids]
    }
  }

  window.GeoCareer = {
    projectLimit,
    prepareDeletion,
    list() {
      const projects = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(prefix)) continue
        try {
          const project = snapshot(key.slice(prefix.length))
          if (!project.projectId || typeof project.name !== 'string' || nameOf(project.name) !== project.name ||
              !modes.includes(project.mode) || typeof project.updatedAt !== 'string' ||
              !Number.isFinite(Date.parse(project.updatedAt))) continue
          projects.push(project)
        } catch {
          // A damaged record must not prevent opening other projects.
        }
      }
      return projects.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    },
    snapshot,
    create({name, mode}) {
      if (!modes.includes(mode)) throw new Error('Выберите режим работы.')
      if (window.GeoCareer.list().length >= projectLimit) throw limitError()
      const created = save(initialProject(crypto.randomUUID(), nameOf(name), mode), false, true)
      // Also enforce the limit for synchronous legacy entry points in separate tabs.
      if (window.GeoCareer.list().length > projectLimit) {
        localStorage.removeItem(prefix + created.projectId)
        throw limitError()
      }
      return created
    },
    resetProject(projectId, confirmation) {
      // No deletion, no prefix scan, no mutation until the exact reviewed snapshot matches.
      const current = snapshot(projectId)
      if (typeof confirmation?.expectedExport !== 'string' ||
          confirmation.expectedExport !== projectArchive(current)) {
        throw new Error('Проект изменился или сброс не подтверждён. Откройте подтверждение заново.')
      }
      if (!modes.includes(current.mode) || nameOf(current.name) !== current.name) {
        throw new Error('Неподдерживаемые параметры проекта. Исходное сохранение оставлено без изменений.')
      }
      const restarted = save(initialProject(current.projectId, current.name, current.mode), true)
      localStorage.removeItem('geolab.ec.e01.v2:career:'+encodeURIComponent(current.projectId))
      localStorage.removeItem('station.v1.focus.ec.E01.'+current.projectId)
      localStorage.removeItem('geolab.ec.e02.v1:career:'+encodeURIComponent(current.projectId))
      localStorage.removeItem('station.v1.nivo.ec.E02.'+current.projectId)
      localStorage.removeItem('geolab.ec.e03.v1:career:'+encodeURIComponent(current.projectId))
      localStorage.removeItem('station.v1.focus.ec.E03.'+current.projectId)
      // Only the confirmed, selected project has this exact namespaced prefix.
      const extraPrefixes = [
        'geolab.ec0610.career.' + encodeURIComponent(current.projectId) + '.',
        'geolab.ec1114.career.' + encodeURIComponent(current.projectId) + '.',
        'guide.job.' + current.projectId + '.',
        'guide.db.' + current.projectId + '.',
        'geo.native1821.' + JSON.stringify([current.projectId, 'F09']),
        'geo.native1821.' + JSON.stringify([current.projectId, 'F10']),
        'geo.native1821.' + JSON.stringify([current.projectId, 'F11']),
        'geo.native1821.["' + current.projectId + '"',
        'native1821.south.["' + current.projectId + '"',
        'native1821.focus.["' + current.projectId + '"',
      ]
      const extraKeys = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k && extraPrefixes.some(px => k.startsWith(px))) extraKeys.push(k)
      }
      extraKeys.forEach(k => localStorage.removeItem(k))
      const latePrefix='geolab.ec0610.career.'+encodeURIComponent(current.projectId)+'.'
      const keys=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(latePrefix))keys.push(k)}
      keys.forEach(k=>localStorage.removeItem(k))
      return restarted
    },
    rename(projectId, name) {
      return edit(projectId, project => { project.name = nameOf(name) })
    },
    begin(projectId) {
      return edit(projectId, project => {
        if (project.attempt?.fieldVersion === 1 && !project.attempt.accepted) throw new Error('Попытка уже открыта.')
        if (project.attempt) (project.history ??= []).push(project.attempt)
        project.checkCompleted = false
        project.attempt = {
          attemptId: crypto.randomUUID(), fieldVersion: 1, mode: project.mode, stationId: null,
          toleranceMm, observations: [], rejected: [], accepted: false
        }
      })
    },
    station(projectId, stationId) {
      if (!['K1', 'K4'].includes(stationId)) throw new Error('Станция недоступна.')
      return edit(projectId, project => {
        const attempt = active(project)
        if (stationId === 'K4' && !attempt.observations.some(row =>
          row.stationId === 'K1' && row.pointId === 'K4' && row.deviationMm <= toleranceMm)) {
          throw new Error('Сначала проверьте K4 со станции K1.')
        }
        attempt.stationId = stationId
      })
    },
    observe(projectId, observation) {
      return edit(projectId, project => window.CareerF01.record(active(project), observation))
    },
    submit(projectId, decision) {
      return edit(projectId, project => {
        const attempt = active(project)
        if (decision === undefined) decision = window.CareerF01.report(attempt)
        const error = window.CareerF01.evaluate(attempt, decision)
        if (error) {
          attempt.rejected.push({decision, error})
          return
        }
        attempt.decision = decision
        attempt.accepted = true
        project.checkCompleted = true
      })
    },
    retry(projectId) {
      return edit(projectId, project => {
        const attempt = active(project)
        ;(project.history ??= []).push(attempt)
        project.attempt = {
          attemptId: crypto.randomUUID(), fieldVersion: 1, mode: project.mode,
          stationId: null, toleranceMm, observations: [], rejected: [], accepted: false
        }
      })
    },
    prepareReobserve(projectId) {
      return edit(projectId, project => {
        const attempt = active(project)
        const diag = window.CareerF01?.diagnose?.(attempt)
        if (!diag || !Array.isArray(diag.clearPoints) || !diag.clearPoints.length) {
          throw new Error('Все текущие измерения в допуске.')
        }
        const clearSet = new Set(diag.clearPoints.map(([s, p]) => s + ':' + p))
        const removed = []
        attempt.observations = attempt.observations.filter(row => {
          const drop = clearSet.has(row.stationId + ':' + row.pointId)
          if (drop) removed.push({...row, replacedAt: new Date().toISOString()})
          return !drop
        })
        if (removed.length) (attempt.replaced ??= []).push(...removed)
        const hasValidK4 = attempt.observations.some(row =>
          row.stationId === 'K1' && row.pointId === 'K4' && row.deviationMm <= toleranceMm)
        attempt.stationId = diag.stationId === 'K4' && !hasValidK4 ? 'K1' : diag.stationId
      })
    },
    editF02(projectId, change) {
      return edit(projectId, project => {
        if (window.__tenVisit!=='F02' && (project.attempt?.fieldVersion !== 1 || !project.attempt.accepted)) throw new Error('Сначала завершите F01.')
        project.f02 ??= {version:1, stationId:'S1', rows:[], exported:false, restored:null, result:null}
        change(project.f02)
        normalizeF02(project.f02)
      })
    },
    f02StationError(projectId, stationId) {
      const project = snapshot(projectId)
      if (window.__tenVisit!=='F02' && (project.attempt?.fieldVersion !== 1 || !project.attempt.accepted)) return 'Сначала завершите F01.'
      return stationError(project.f02, stationId)
    },
    stationF02(projectId, stationId) {
      return edit(projectId, project => {
        if (window.__tenVisit!=='F02' && (project.attempt?.fieldVersion !== 1 || !project.attempt.accepted)) throw new Error('Сначала завершите F01.')
        const error = stationError(project.f02, stationId)
        if (error) throw new Error(error)
        project.f02.stationId = stationId
      })
    },
    observeF02(projectId, row) {
      return edit(projectId, project => {
        if (window.__tenVisit!=='F02' && (project.attempt?.fieldVersion !== 1 || !project.attempt.accepted)) throw new Error('Сначала завершите F01.')
        const state = project.f02
        if (!state || state.result) throw new Error('Откройте активный ход F02.')
        const i = state.rows.length, expected = window.CareerF02?.order[i]
        if (state.stationId !== (i < 2 ? 'S1' : 'S2')) throw new Error('Сначала выберите требуемую установку.')
        if (!row || typeof row !== 'object' || Array.isArray(row) ||
            !expected || row.target !== expected[0] || row.kind !== expected[1] ||
            row.station !== (i < 2 ? 1 : 2) || !Number.isFinite(row.rod) || !Number.isFinite(row.dist) ||
            (i && row.job !== state.rows[0].job)) throw new Error('Отсчёт не соответствует текущему ходу.')
        state.rows.push(row)
        normalizeF02(state)
      })
    },
    canEnterE01(projectId) { return canEnterE01(snapshot(projectId)) },
    async acceptE01(projectId, receipt) {
      const {validateCompletedE01} = await import(e01ModuleURL)
      if (validateCompletedE01(receipt) !== true) throw new Error('E01: требуется подтверждённое повторное измерение.')
      const project=snapshot(projectId)
      if (!canEnterE01(project)) throw new Error('Сначала завершите F01 и F02.')
      if (project.e01) {
        if (validateCompletedE01(project.e01) !== true) throw new Error('Сохранённый журнал E01 повреждён.')
        if (JSON.stringify(project.e01)!==JSON.stringify(receipt)) throw new Error('E01 уже сдана по другому журналу.')
        return project
      }
      project.e01=structuredClone(receipt)
      project.missionId='E01'
      return save(project,true)
    },
    async canEnterE02(projectId) {
      const {validateCompletedE01}=await import(e01ModuleURL)
      const p=snapshot(projectId)
      return canEnterE01(p) && validateCompletedE01(p.e01)===true
    },
    async acceptE02(projectId,receipt) {
      const [{validateCompletedE01},{validateCompletedE02}]=await Promise.all([import(e01ModuleURL),import(e02ModuleURL)])
      if(validateCompletedE02(receipt)!==true)throw new Error('E02: требуется проверенный журнал и обратный импорт.')
      const p=snapshot(projectId)
      if(!canEnterE01(p)||validateCompletedE01(p.e01)!==true)throw new Error('Сначала завершите E01.')
      if(p.e02){
        if(validateCompletedE02(p.e02)!==true || JSON.stringify(p.e02)!==JSON.stringify(receipt))throw new Error('E02 уже сохранена по другому журналу.')
        return p
      }
      p.e02=structuredClone(receipt);p.missionId='E02';return save(p,true)
    },
    async canEnterE03(projectId) {
      const [{validateCompletedE01},{validateCompletedE02}]=await Promise.all([import(e01ModuleURL),import(e02ModuleURL)])
      const p=snapshot(projectId)
      return canEnterE01(p) && validateCompletedE01(p.e01)===true && validateCompletedE02(p.e02)===true
    },
    async acceptE03(projectId,receipt) {
      const [{validateCompletedE01},{validateCompletedE02},{validateCompletedE03}]=await Promise.all([import(e01ModuleURL),import(e02ModuleURL),import(e03ModuleURL)])
      if(validateCompletedE03(receipt)!==true)throw new Error('E03: журнал не подтверждён.')
      const p=snapshot(projectId)
      if(!canEnterE01(p)||validateCompletedE01(p.e01)!==true||validateCompletedE02(p.e02)!==true)throw new Error('Сначала завершите E02.')
      if(p.e03){
        if(validateCompletedE03(p.e03)!==true || JSON.stringify(p.e03)!==JSON.stringify(receipt))throw new Error('E03 уже сохранён с другим журналом.')
        return p
      }
      p.e03=structuredClone(receipt);p.missionId='E03';return save(p,true)
    },
    async canEnterLate(projectId,id){return latePrevious(snapshot(projectId),id)},
    async acceptLate(projectId,id,receipt){
      if(!lateOrder.includes(id)||!(await latePrevious(snapshot(projectId),id)))throw Error('Сначала завершите предыдущие задания.')
      const late=await lateEngine(id);
      if(['U03','U04','E04','E06','F06','F07','F08','F09','F10','F11'].includes(id)&&receipt?.projectId!==projectId)throw Error('Чужой проект.')
      if(receipt?.storageScope!=='career'||late['validateCompleted'+id]?.(receipt)!==true)throw Error('Журнал '+id+' не подтверждён.')
      const p=snapshot(projectId);
      if(!(await latePrevious(p,id)))throw Error('Проект изменился.')
      if(id==='F06'&&JSON.stringify(receipt.journal.context.preState)!==JSON.stringify(p.lateReceipts.F03))throw Error('Другой журнал PRE');
      if(id==='F11'&&!late.verifiedPileChain(p,receipt))throw Error('Нужны исходные записи приборов F10 и F11 этого проекта.')
      const old=p.lateReceipts?.[id]
      if(old){if(JSON.stringify(old)!==JSON.stringify(receipt))throw Error('Задание уже принято с другим журналом.');return p}
      p.lateReceipts??={};p.lateReceipts[id]=structuredClone(receipt);p.missionId=id;return save(p,true)
    },
    async nextLate(projectId,id){const idx=lateOrder.indexOf(id);const next=lateOrder[idx+1];return idx>=0&&next&&(await latePrevious(snapshot(projectId),next))?next:null},
    async lateEntry(projectId){
      const p=snapshot(projectId);let result=null;
      for(const id of lateOrder){
        if(!await latePrevious(p,id))break;
        result=id;
        const late=await lateEngine(id);
        if(late['validateCompleted'+id]?.(p.lateReceipts?.[id])!==true)break;
      }
      return result
    },
    exportProject(projectId) {
      return projectArchive(snapshot(projectId))
    }
  }

  window.dispatchEvent(new Event('career:ready'))
})()

if(window.__tenVisit && window.GeoCareer){
 const api=window.GeoCareer,url=new URL(location.href);
 const v=api.create({name:'Осмотр',mode:url.searchParams.get('level')||'training'});
 url.searchParams.set('careerProject',v.projectId);
 url.searchParams.set('project',v.projectId);
 history.replaceState(null,'',url);
 for(const key of ['acceptE01','acceptE02','acceptE03','acceptLate'])api[key]=async()=>{throw Error('Это просмотр. Для сдачи вернитесь к работе.')};
}
