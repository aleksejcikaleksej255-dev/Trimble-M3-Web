// E03 production receipt bridge; standalone previews never write career progress.
import {validateCompletedE03} from './e03-measurement.mjs';
export async function connectCareerE03(options={}){
  const projectId=new URLSearchParams(location.search).get('careerProject');
  if(!projectId)return {...options,careerProject:null};
  const api=window.GeoCareer;
  if(window.__tenVisit!=='E03' && (!api || typeof api.acceptE03!=='function' || !(await api.canEnterE03(projectId)))) throw Error('Сначала завершите задания 1–4.');
  const p=api.snapshot(projectId);
  let scheduled=false;
  const commit=async detail=>{
    if(detail?.projectId!==projectId || detail?.missionId!=='E03' || !validateCompletedE03(detail.state)) throw Error('Журнал E03 не подтверждён.');
    await api.acceptE03(projectId,detail.state);
    const saved=api.snapshot(projectId).e03;
    if(!validateCompletedE03(saved)||JSON.stringify(saved)!==JSON.stringify(detail.state))throw Error('Сохранение E03 не подтверждено.');
    if(!scheduled && await api.canEnterLate(projectId,'F03')){
      scheduled=true;
      setTimeout(()=>{
        const next=new URL('../../later-career/production/f03.html',location.href);
        next.searchParams.set('careerProject',projectId);next.searchParams.set('mode',p.mode);
        if(!window.__geolabNotifyAccepted?.('E03','F03',projectId))location.replace(next.href);
      },900);
    }
    return {accepted:true};
  };
  return {...options,careerProject:projectId,mode:p.mode,onAccepted:commit};
}
