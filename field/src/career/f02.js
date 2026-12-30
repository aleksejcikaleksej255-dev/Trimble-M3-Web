(() => {
  const base = 101.250
  const end = 100.526
  const order = [['A', 'BS'], ['B', 'FS'], ['B', 'BS'], ['C', 'FS']]
  const fields = ['job','session','pn','kind','target','rod','dist','gh','hd','legDiff','balance','total']
  const encode = rows => [fields.join('\t'), ...rows.map(row => fields.map(key =>
    key === 'session' ? (row.session || 1) : typeof row[key] === 'number' ? row[key].toFixed(6) : row[key] ?? ''
  ).join('\t'))].join('\r\n')

  function report(rows) {
    if (rows.length !== 4) return null
    const [a, t1, t2, b] = rows
    const turn = base + a.rod - t1.rod
    const close = turn + t2.rod - b.rod
    const misclosureMm = (close - end) * 1000
    const length1 = a.dist + t1.dist
    const length2 = t2.dist + b.dist
    const correction = (end - close) * length1 / (length1 + length2)
    return {
      bs: a.rod + t2.rod, fs: t1.rod + b.rod, turn, close, misclosureMm, closureRuleVersion: 2,
      adjusted: turn + correction, length1, length2, correction1Mm: correction * 1000,
      correction2Mm: (end - close - correction) * 1000
    }
  }

  // Compare signed, unrounded millimetres. Allow only IEEE-754 arithmetic noise.
  function withinTolerance(r) {
    return Number.isFinite(r?.misclosureMm) && Math.abs(r.misclosureMm) <= 4 + 1e-8
  }

  function acceptedResult(r, saved) {
    if (!r || !saved || !Number.isFinite(r.adjusted) || !Number.isFinite(saved.adjusted) ||
        Math.abs(r.adjusted - saved.adjusted) >= 1e-8) return false
    const hasRule = Object.hasOwn(saved, 'closureRuleVersion')
    if (hasRule) return saved.closureRuleVersion === 2 && withinTolerance(r)
    if (withinTolerance(r)) return true
    // Do not revoke an already accepted, restored historical result or strand
    // later missions. Only the exact report produced by the former rule is
    // eligible; all new submissions exclusively use withinTolerance().
    const old = {...r, misclosureMm: Math.round(r.misclosureMm)}
    delete old.closureRuleVersion
    return Number.isFinite(old.misclosureMm) && Math.abs(old.misclosureMm) <= 4 &&
      Object.keys(saved).length === Object.keys(old).length &&
      Object.keys(old).every(k => Number.isFinite(old[k]) && Object.hasOwn(saved, k) && saved[k] === old[k])
  }

  window.CareerF02 = {base, end, order, encode, report, withinTolerance, acceptedResult}
})()
