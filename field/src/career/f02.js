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
    const misclosureMm = Math.round((close - end) * 1000)
    const length1 = a.dist + t1.dist
    const length2 = t2.dist + b.dist
    const correction = (end - close) * length1 / (length1 + length2)
    return {
      bs: a.rod + t2.rod, fs: t1.rod + b.rod, turn, close, misclosureMm,
      adjusted: turn + correction, length1, length2, correction1Mm: correction * 1000,
      correction2Mm: (end - close - correction) * 1000
    }
  }

  window.CareerF02 = {base, end, order, encode, report}
})()
