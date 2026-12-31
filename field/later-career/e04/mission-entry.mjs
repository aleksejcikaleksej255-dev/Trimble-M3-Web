/** Entry shared by the warehouse, ramp and volume tasks. A stale bookmark must
 * never leave a student waiting for a project that is not on this browser. */
export async function enterMission(api, projectId, missionId, prerequisite, inspect = false) {
  if (inspect) return true;
  let knownProject = false, text;
  try {
    knownProject = Boolean(projectId && api.snapshot(projectId));
    if (knownProject && await api.canEnterLate(projectId, missionId)) return true;
    text = knownProject ? prerequisite : 'Проект из этой ссылки не найден в этом браузере.';
  } catch (error) {
    text = error?.message === 'Проект не найден.' ? 'Проект из этой ссылки не найден в этом браузере.'
      : 'Не удалось прочитать данные задания. Сохранение не изменено.';
  }
  const main = document.createElement('main');
  const message = document.createElement('p');
  message.id = 'msg'; message.setAttribute('role','status'); message.textContent = text;
  const link = document.createElement('a'), url = new URL('../../career/', location.href);
  if (knownProject) url.searchParams.set('careerProject', projectId);
  link.href = url.href; link.target = '_top'; link.style.color = '#a8efdf';
  link.textContent = 'Вернуться в карьеру';
  main.style.cssText = 'grid-column:1/-1;margin:auto;max-width:38em;padding:1.5rem;text-align:center';
  main.append(message,link); document.body.replaceChildren(main);
  return false;
}
