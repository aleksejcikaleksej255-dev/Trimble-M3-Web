// Journal NEH in metres. Faces reference working pointId values, masks are rings of [N,E].
// Invalid evidence throws. A valid residual outside tolerance is a failed check, never a PRE decision.
const eps = 1e-10
const valid = (ok, reason) => { if (!ok) throw new RangeError(reason) }
const finite = p => [p?.n,p?.e,p?.h].every(Number.isFinite)
const cross = (a,b,p) => (b.n-a.n)*(p.e-a.e)-(b.e-a.e)*(p.n-a.n)

function masked(q, ring) {
  valid(Array.isArray(ring) && ring.length>=3, 'Некорректная маска')
  let inside = false
  let area = 0
  for (let i=0; i<ring.length; i++) {
    const pair = ring[i]
    valid(Array.isArray(pair) && pair.length===2 && pair.every(Number.isFinite), 'Неверная вершина маски')
  }
  for (let i=0,j=ring.length-1; i<ring.length; j=i++) {
    const [x,y] = ring[j], [u,v] = ring[i]
    const det = (u-x)*(q.e-y)-(v-y)*(q.n-x)
    area += det
    if (Math.abs(det)<=eps && (q.n-x)*(q.n-u)<=0 && (q.e-y)*(q.e-v)<=0) return true
    if ((y>q.e)!==(v>q.e) && (det>0)===(v>y)) inside = !inside
  }
  valid(Number.isFinite(area) && Math.abs(area)>eps, 'Вырожденная маска')
  return inside
}

export function checkF03Surface({surface, check, triangles, masks=[]}) {
  valid(Array.isArray(surface) && Array.isArray(triangles) && Array.isArray(masks), 'Неверный формат поверхности')
  const hasId = p => typeof p?.pointId==='string' && p.pointId.trim()!==''
  valid(hasId(check) && check.purpose==='check' && finite(check), 'Нет независимого наблюдения')
  const points = new Map()
  for (const p of surface) {
    valid(hasId(p) && p.purpose==='surface' && finite(p) && !points.has(p.pointId), 'Неверный или повторный пикет')
    valid(p.pointId!==check.pointId && (p.n!==check.n || p.e!==check.e), 'Контроль повторяет рабочую точку')
    points.set(p.pointId,p)
  }
  for (const ring of masks) valid(!masked(check,ring), 'Контроль в маске')
  let low = Infinity, high = -Infinity
  for (const face of triangles) {
    valid(Array.isArray(face) && face.length===3, 'Неверная грань')
    valid(!face.includes(check.pointId), 'Контроль использован в TIN')
    const [a,b,c] = face.map(id=>points.get(id))
    valid(a && b && c, 'Неизвестный ID пикета')
    const det = cross(a,b,c)
    valid(Number.isFinite(det) && Math.abs(det)>eps, 'Вырожденная грань')
    const u = cross(a,check,c)/det, v = cross(a,b,check)/det
    valid(Number.isFinite(u) && Number.isFinite(v), 'Ошибка вычисления весов')
    if (Math.min(u,v,1-u-v)<-eps) continue
    const h = a.h + u*(b.h-a.h) + v*(c.h-a.h)
    valid(Number.isFinite(h), 'Некорректная отметка')
    low = Math.min(low,h)
    high = Math.max(high,h)
  }
  valid(Number.isFinite(low), 'Контроль вне покрытия')
  valid(high-low<=1e-8, 'Неоднозначная отметка на перекрытии граней')
  const residualMm = (check.h-low)*1000
  valid(Number.isFinite(residualMm), 'Некорректное отклонение')
  // Compare heights before display rounding, including both endpoints.
  return {predictedHeightM:low, residualMm, withinTolerance:check.h>=low-0.020 && check.h<=low+0.020}
}
