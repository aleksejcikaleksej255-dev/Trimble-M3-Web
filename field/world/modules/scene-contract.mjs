/* Unified Astra Integration Contract v2.0 for GeoLab Career Continuous World.
 *
 * Strictly presentation & camera lifecycle ONLY:
 *   - NEVER edits instrument DOM, measurement math, grading, or player journal.
 *   - NEVER navigates directly into an instrument — emits `readyForDispatch` so Astra's
 *     UI layer displays the foreman message / opens the real mission controls.
 */

export const WORLD_ID = 'geolab-main-site-v1';
export const CONTRACT_VERSION = '2.0';

export const SCENE_EVENTS = Object.freeze({
  READY: 'geolab:scene:ready',
  STATE_CHANGED: 'geolab:scene:state-changed',
  FLYOVER_STARTED: 'geolab:scene:flyover-started',
  FLYOVER_COMPLETED: 'geolab:scene:flyover-completed',
  FLYOVER_SKIPPED: 'geolab:scene:flyover-skipped',
  STATION_ARRIVED: 'geolab:scene:station-arrived',
  READY_FOR_DISPATCH: 'geolab:scene:ready-for-dispatch',
  TRAINING_TOUR_STARTED: 'geolab:scene:training-tour-started',
  TRAINING_TOUR_COMPLETED: 'geolab:scene:training-tour-completed',
  PHOTO_CAPTURED: 'geolab:scene:photo-captured',
});

export const SCENE_COMMANDS = Object.freeze({
  LOAD_MISSION: 'geolab:scene:load-mission',
  SET_PHASE: 'geolab:scene:set-phase',
  PLAY_INTRO: 'geolab:scene:play-intro',
  SKIP_FLYOVER: 'geolab:scene:skip-flyover',
  SET_CAMERA_MODE: 'geolab:scene:set-camera-mode',
  SET_PAUSED: 'geolab:scene:set-paused',
  PLAY_TRAINING_TOUR: 'geolab:scene:play-training-tour',
  CAPTURE_PHOTO: 'geolab:scene:capture-photo',
});

export function createContractEmitter({ target = window, onEvent = () => {} } = {}) {
  const history = [];

  function emit(type, detail = {}) {
    const payload = {
      type,
      contractVersion: CONTRACT_VERSION,
      worldId: WORLD_ID,
      ts: Date.now(),
      ...detail,
    };
    history.push(payload);
    if (history.length > 60) history.shift();
    try {
      onEvent(payload);
    } catch {}
    try {
      target.dispatchEvent(new CustomEvent(type, { detail: payload }));
    } catch {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, location.origin);
      }
    } catch {}
    return payload;
  }

  return {
    emit,
    getHistory: () => history.slice(),
    clearHistory: () => { history.length = 0; },
  };
}
