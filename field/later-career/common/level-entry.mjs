// A bookmark/foreign tab may name a project that no longer exists on this
// device. Present a way back without manufacturing progress or touching data.
export async function levelEntryStatus(api,projectId,mission,prerequisite){
 if(!projectId)return {ok:false,reason:'Откройте задание из своей карьеры.'};
 try{
  return await api.canEnterLate(projectId,mission)?{ok:true}:{ok:false,reason:prerequisite};
 }catch{
  return {ok:false,reason:'Не удалось открыть сохранённый проект на этом устройстве.'};
 }
}
export function showBlockedLevel(status,work,say){
 say(status.reason);
 const a=work.ownerDocument.createElement('a');
 a.href='../../career/index.html';a.target='_top';a.textContent='Вернуться в карьеру';
 a.style.color='#acebd8';work.replaceChildren(a);
}
