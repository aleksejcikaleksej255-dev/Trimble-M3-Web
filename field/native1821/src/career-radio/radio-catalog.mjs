/** Pure presentation resources; neither the catalog nor audio can change campaign state.
 * The career-shell owns queue, volume, mute and replay. The real core owns dispatch IDs,
 * open stations, mode, accepted results and hints. Do not mount a second radio.
 */
export function createRadioCatalog(data) {
  if (data?.schemaVersion !== '1.0' || !Array.isArray(data.messages) || !Array.isArray(data.events)) {
    throw new TypeError('Unknown radio catalog');
  }
  const orders = new Map(data.messages.map(item => [item.missionId, item]));
  const events = new Map(data.events.map(item => [item.id, item]));
  function order(missionId, context = {}) {
    const item = orders.get(missionId);
    if (!item) return null;
    const mode = context.mode;
    if (!['training', 'practice', 'pro'].includes(mode)) return null;
    const dispatch = {
      id: context.dispatchId || 'order:' + missionId, // core supplies unique attempt-scoped ID
      missionId,
      callsign: context.callsign || 'ПРОРАБ-1',
      channel: context.channel || '04',
      time: context.time || '',
      shift: context.shift || 'day',
      stationId: context.stationId || null,  // provided by core, never guessed from text
      briefTitle: item.title,
      shortText: item.subtitle,
      briefBody: typeof context.briefBody === 'string' ? context.briefBody : item.subtitle,
      spokenText: item.spokenText,
      assetKey: item.assetKey
    };
    return Object.freeze(dispatch);
  }
  // Core calls this only after a validated event; do not infer a result from player actions.
  function cue(id, {mode, afterAttempt = false, explicitHelp = false} = {}) {
    const item = events.get(id);
    if (!item) return null;
    if (!['training', 'practice', 'pro'].includes(mode)) return null;
    if (item.modes && !item.modes.includes(mode)) return null;
    if (item.trigger.endsWith('_explicit_help') && !explicitHelp) return null;
    if (item.trigger.endsWith('_after_attempt_review') && !afterAttempt) return null;
    return Object.freeze({id:item.id, text:item.text, trigger:item.trigger, assetKey:'event-'+item.id});
  }
  return Object.freeze({order,cue});
}

export async function loadRadioCatalog(url = new URL('./radio-content.json',import.meta.url), fetcher = globalThis.fetch) {
  const response = await fetcher(url);
  if (!response.ok) throw new Error('Radio catalog HTTP '+response.status);
  return createRadioCatalog(await response.json());
}
