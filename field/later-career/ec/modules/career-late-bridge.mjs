// Production-only progression, isolated from the Antigravity dev/preview stores.
export async function connectCareerLate(missionId,options={}){
  const projectId=new URLSearchParams(location.search).get('careerProject');
  if(!projectId)throw Error('Откройте карьеру через главное меню.');
  const api=window.GeoCareer;
  if(window.__tenVisit!==missionId && (!api?.canEnterLate || !(await api.canEnterLate(projectId,missionId))))throw Error('Сначала завершите предыдущие задания.');
  const p=api.snapshot(projectId);
  let scheduled=false;
  const onAccepted=async detail=>{
    if(detail?.projectId!==projectId || detail?.missionId!==missionId)throw Error('Неверный проект.');
    await api.acceptLate(projectId,missionId,detail.state);
    const saved=api.snapshot(projectId).lateReceipts?.[missionId];
    if(!saved || JSON.stringify(saved)!==JSON.stringify(detail.state))throw Error('Журнал не сохранён.');
    const next=await api.nextLate(projectId,missionId);
    if(next&&!scheduled){
      scheduled=true;
      setTimeout(()=>{
        const url=new URL(next.toLowerCase()+'.html',location.href);
        url.searchParams.set('careerProject',projectId);url.searchParams.set('mode',p.mode);
        if(!window.__geolabNotifyAccepted?.(missionId,next,projectId))location.replace(url.href);
      },900);
    }
    return {accepted:true,next};
  };
  return {...options,devMode:false,careerProject:projectId,careerMode:p.mode,onAccepted};
}
