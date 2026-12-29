// #18 F09 and #19 F10 may already be in their native-measurement state
// on entry/resume. Do not wait for a wrapper button that that state has none of.
export function lateNativePanelReady(doc, missionId) {
  try {
    if (!['F09','F10'].includes(missionId)) return false;
    const title = doc.querySelector('#n18Title')?.textContent?.trim() || '';
    const status = doc.querySelector('#n18Status');
    if (!title || !status || /^(Загрузка задания|Не удалось открыть)/i.test(title)) return false;

    // Bad answers are recoverable, including after reload. An enabled submit,
    // revision, relocation or retry action is a usable panel even with a
    // rejection status. A hint alone is never evidence of readiness.
    const action = doc.querySelector('#n18Controls button:not(.n18-ghost):not([disabled]):not([hidden]), #n18Controls form input:not([disabled]):not([hidden])');
    if (action) return true;
    if (status.dataset.tone === 'err' || !status.textContent?.trim()) return false;
    const native = doc.querySelector('#n18Frame');
    const child = native?.contentWindow, body = native?.contentDocument;
    if (!child || !body?.body || body.readyState !== 'complete' || native.clientWidth < 50 || native.inert) return false;
    const url = new URL(child.location.href);
    if (url.searchParams.get('ecMission') !== missionId) return false;
    const isSouth = url.pathname.endsWith('/native1821/instruments/south-f08-after.html');
    const isFocus = url.pathname.endsWith('/native1821/f06/optics/instruments/focus-6plus-ec.html');
    const hasPanel = isSouth ? body.querySelector('#dlPanel[open] #dlFire') : isFocus && body.querySelector('#nf[open] [data-key="MSR1"]');
    // readWorld is supplied by the actual native preparation bridge only
    // once the pinned physical scene is ready. Merely having HTML isn't enough.
    const world = child.readWorld?.();
    return Boolean(hasPanel && world?.scene && typeof world.getRayMeshes === 'function');
  } catch {
    return false;
  }
}
