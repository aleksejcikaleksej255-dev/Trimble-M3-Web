/* Original score, only for the fresh opening cinematic. No global autoplay. */
export function createIntroAudio({Context=globalThis.AudioContext||globalThis.webkitAudioContext,
  fetchAsset=()=>fetch('/media/first-line.ogg').then(r=>{if(!r.ok)throw Error('Intro audio unavailable');return r.arrayBuffer()})}={}){
  let context, buffer, pending, request, voice;
  function arm(id,gesture){
    stop();
    request=id;
    if(!gesture||!Context)return;
    try{
      context ||= new Context();
      // Must be called synchronously from the new-project/reset click.
      context.resume().catch(()=>{});
      pending ||= fetchAsset().then(a=>context.decodeAudioData(a)).then(b=>buffer=b).catch(()=>{pending=null});
    }catch{}
  }
  function frame({kind,k,requestId,durationMs}){
    if(kind!=='intro'||!request||requestId!==request)return;
    if(k>=1){stop();return}
    if(!buffer||context?.state!=='running'||voice||!Number.isFinite(k))return;
    const duration=Number.isFinite(durationMs)&&durationMs>0?durationMs/1000:71;
    const source=context.createBufferSource(), gain=context.createGain();
    source.buffer=buffer;
    source.playbackRate.value=buffer.duration/duration;
    gain.gain.setValueAtTime(0,context.currentTime);
    gain.gain.linearRampToValueAtTime(.72,context.currentTime+.12);
    source.connect(gain);gain.connect(context.destination);
    voice={source,gain};
    source.onended=()=>{
      if(voice?.source===source){voice=null;request=null}
      source.disconnect();gain.disconnect();
    };
    source.start(0,Math.max(0,Math.min(buffer.duration-.01,k*buffer.duration)));
  }
  function stop(){
    request=null;
    if(!voice)return;
    const {source,gain}=voice;voice=null;
    const now=context.currentTime;
    try{
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value,now);
      gain.gain.linearRampToValueAtTime(0,now+.08);
      source.stop(now+.085);
    }catch{}
  }
  return {arm,frame,stop};
}

