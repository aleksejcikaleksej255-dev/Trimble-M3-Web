// Lazy, non-blocking sound effects only. Shell UI controls when to call play and how to queue.
const sounds = Object.freeze({incoming:'radio-in.ogg',outgoing:'radio-out.ogg',notification:'radio-notice.ogg'});
export function createRadioSfx({baseURL = new URL('./sfx/',import.meta.url), AudioCtor = globalThis.Audio} = {}) {
  let enabled = false, volume = 0.45, active = null;
  function stop() {
    if (active) { try {active.pause(); active.currentTime=0;} catch {} }
    active = null;
  }
  function configure({mute, level} = {}) {
    if (typeof mute === 'boolean') enabled=!mute;
    if (Number.isFinite(level)) volume=Math.max(0,Math.min(1,level));
    if (!enabled || volume===0) stop();
    else if (active) active.volume=volume;
  }
  async function play(name) {
    if (!enabled || volume===0 || !sounds[name] || typeof AudioCtor!=='function') return false;
    stop();
    let file;
    try {
      file = new AudioCtor(new URL(sounds[name],baseURL).href);
      file.preload='none'; file.volume=volume; active=file;
      await file.play();
      return active===file;
    } catch {if (active===file) stop(); return false;} // blocked autoplay, offline or codec: text still works
  }
  return Object.freeze({configure,stop,play});
}
