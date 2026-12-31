// Both survey missions use the same production entry contract and non-destructive recovery.
export function readSurveyState({raw, accepted, id, project, createState, restore}) {
  try {
    // An authoritative, accepted journal also survives an interrupted local draft write.
    const s = accepted ? restore(accepted) : raw === null ? createState(id, project) : restore(JSON.parse(raw));
    return s?.missionId === id && s.projectId === project ? s : null;
  } catch { return null; }
}
export function nextSurveyPage(next, href, project, level) {
  // U04 is the boundary between two different native mission runtimes.
  const path = next === 'F09' ? '../../native1821/f09.html' : '../production/'+next.toLowerCase()+'.html';
  const u = new URL(path, href);
  u.searchParams.set('careerProject',project);
  if (level) u.searchParams.set('level',level);
  return u;
}
export async function requireSurveyEntry(api, project, id, message, status, work) {
  let eligible=false;
  try { eligible=Boolean(project && await api.canEnterLate(project,id)); } catch { /* absent/stale project link */ }
  if (eligible) return;
  status.textContent=message;
  const a=document.createElement('a');a.href='../../career/index.html';a.textContent='Вернуться в карьеру';work.append(a);
  throw Error(message);
}
export function offerLocalRecovery(key,raw,status,work) {
  status.textContent='Локальный журнал этого задания не читается. Остальные задания сохранены.';
  const b=document.createElement('button');b.textContent='Сохранить копию и начать задание заново';work.append(b);
  b.onclick=()=>{
    if(!confirm('Сохранить копию повреждённого журнала и повторить только это задание?'))return;
    try {
      if(raw===null || localStorage.getItem(key)!==raw)throw Error('Запись изменилась. Обновите страницу.');
      const backup=key+':archive:'+crypto.randomUUID();localStorage.setItem(backup,raw);
      if(localStorage.getItem(backup)!==raw)throw Error('Копия не сохранилась. Исходная запись оставлена.');
      localStorage.removeItem(key);location.reload();
    } catch(e){status.textContent=e.message;}
  };
}
