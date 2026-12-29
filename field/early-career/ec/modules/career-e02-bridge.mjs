// E02 production bridge. Standalone previews use isolated module storage only.
import {validateCompletedE02} from './e02-measurement.mjs';
export async function connectCareerE02(options={}){
  const projectId=new URLSearchParams(location.search).get('careerProject');
  if(!projectId)return {...options,careerProject:null};
  const api=window.GeoCareer;
  if(window.__tenVisit!=='E02' && (!api || typeof api.acceptE02!=='function' || !(await api.canEnterE02(projectId)))) throw Error('Сначала завершите задание №3 (E01) и проверенную передачу проекта.');
  const p=api.snapshot(projectId);
  let scheduled=false;
  const commit=async detail=>{
    if(detail?.projectId!==projectId || detail?.missionId!=='E02' || !validateCompletedE02(detail.state)) throw Error('Журнал E02 не подтверждён.');
    await api.acceptE02(projectId,detail.state);
    const saved=api.snapshot(projectId).e02;
    if(!validateCompletedE02(saved)||JSON.stringify(saved)!==JSON.stringify(detail.state))throw Error('Сохранение E02 не подтверждено.');
    if (!scheduled) {
      scheduled=true;
      window.setTimeout(async()=>{
        try {
          if(await api.canEnterE03(projectId)){
            const next=new URL('e03.html',location.href);
            next.searchParams.set('careerProject',projectId);next.searchParams.set('mode',p.mode);
            if(!window.__geolabNotifyAccepted?.('E02','E03',projectId))location.replace(next.href);
          }
        } catch { /* Accepted E02 remains stored; normal career can resume. */ }
      },900);
    }
    return {accepted:true};
  };
  return {...options,careerProject:projectId,mode:p.mode,onAccepted:commit};
}