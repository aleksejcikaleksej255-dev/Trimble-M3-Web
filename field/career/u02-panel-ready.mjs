// U02 starts with a physical route choice, not a loaded instrument. A valid
// overview is an actionable state of the exercise; do not activate a disabled
// instrument button or start a second renderer merely to satisfy the host gate.
const actions = {
  route: ['stairs'],
  setup: ['setup'],
  branch: ['clean', 'suspect'],
  observe: ['open'],
  repeat: ['repeat'],
  'report-ready': ['report'],
};
function actionable(el) {
  return Boolean(el && !el.disabled && !el.hidden && !el.closest('[hidden],[inert]') && el.getClientRects().length);
}
export function u02PanelReady(doc, mission) {
  try {
    const state = mission?.state;
    if (state?.missionId !== 'U02' || !state.u02 || typeof mission.getDevStatus !== 'function') return false;
    const phase = state.u02.phase;
    const {activeMode} = mission.getDevStatus();
    const stage = doc.querySelector('#ecmStage');
    const journal = doc.querySelector('#u02SumsBox');
    if (!stage || !journal) return false;

    if (activeMode === 'overview') {
      if (phase === 'accepted') return state.passed === true && state.u02.grade?.passed === true && actionable(journal);
      // Initial route selection, station relocation, choice of independent
      // return branch, rejection/repeat, and the report all have their own UI.
      return (actions[phase] || []).some(action => actionable(journal.querySelector(`[data-u02="${action}"]`)));
    }

    if (activeMode !== 'instrument' || phase !== 'observe' || !mission.isIframeReady?.()) return false;
    const native = doc.querySelector('#ecmInstFrame');
    const child = native?.contentWindow, body = native?.contentDocument;
    if (!child || !body?.body || body.readyState !== 'complete' || !actionable(native) || native.clientWidth < 50) return false;
    const url = new URL(child.location.href);
    if (url.searchParams.get('ecMission') !== 'U02' || !url.pathname.endsWith('/south-dl-202-ec.html')) return false;
    const chip = body.querySelector('#ecDlChip');
    if (!child.__dlBridge?.active || !chip?.textContent?.includes(state.u02.stationId) || !state.u02.stationId) return false;
    // The device may present its body first; the real Panel control is a
    // usable native entry just as an already-open measurement keypad is.
    return actionable(body.querySelector('#dlPanel[open] #dlFire')) || actionable(body.querySelector('button[data-view="panel"]'));
  } catch { return false; }
}
