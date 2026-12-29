// E01 production career bridge. A standalone preview never writes a career project.
import { validateCompletedE01 } from './e01-epoch.mjs';

export function canEnterE01(project, f02 = window.CareerF02) {
  if (!project?.attempt?.accepted || !project.checkCompleted || !project.f02?.result || !project.f02?.restored) return false;
  const r = f02?.report(project.f02.rows || []);
  return Boolean(r && Number.isFinite(r.adjusted) && Math.abs(r.misclosureMm) <= 4 &&
    Math.abs(r.adjusted - project.f02.result.adjusted) < 1e-8);
}

export async function connectCareerE01(options = {}) {
  const projectId = new URLSearchParams(location.search).get('careerProject');
  if (!projectId) return { ...options, careerProject: null }; // isolated preview
  const api = window.GeoCareer;
  if (!api || typeof api.acceptE01 !== 'function') throw Error('Карьера недоступна. Откройте её через основной экран.');
  const project = api.snapshot(projectId);
  if(window.__tenVisit!=='E01' && (!api.canEnterE01?.(projectId) || !canEnterE01(project))) throw Error('Сначала завершите задания 1 и 2.');
  let scheduled=false;
  const commit = async detail => {
    if (detail?.projectId !== projectId || detail?.missionId !== 'E01') throw Error('Несовпадение проекта E01.');
    const valid = validateCompletedE01(detail.state);
    if (valid !== true && valid?.passed !== true) throw Error('Повторная проверка E01 не пройдена.');
    await api.acceptE01(projectId, detail.state);
    const persisted=api.snapshot(projectId).e01;
    if (validateCompletedE01(persisted)!==true || JSON.stringify(persisted)!==JSON.stringify(detail.state)) throw Error('Журнал карьеры не подтверждён.');
    if (!scheduled) {
      scheduled=true;
      window.setTimeout(async()=>{
        try {
          if(await api.canEnterE02(projectId)){
            const next=new URL('e02.html',location.href);
            next.searchParams.set('careerProject',projectId);next.searchParams.set('mode',project.mode);
            if(!window.__geolabNotifyAccepted?.('E01','E02',projectId))location.replace(next.href);
          }
        } catch { /* Accepted E01 remains stored; normal career can resume. */ }
      },900);
    }
    return {accepted:true};
  };
  return { ...options, careerProject: projectId, mode: project.mode, onAccepted: commit };
}
