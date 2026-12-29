// GeoLab: presentation only. No project, observations, sensor, storage or network access.
export const TIERS = Object.freeze(['low', 'balanced', 'high']);
export const DECOR = Object.freeze({
  low: Object.freeze({ farDecorLod: 2, ambientDensity: 0.3, extraReflections: false, particles: false }),
  balanced: Object.freeze({ farDecorLod: 1, ambientDensity: 0.65, extraReflections: false, particles: true }),
  high: Object.freeze({ farDecorLod: 0, ambientDensity: 1, extraReflections: true, particles: true })
});
const rank = t => { const i = TIERS.indexOf(t); if (i < 0) throw new RangeError('unknown tier'); return i; };
const nn = (n, name) => {if (!Number.isFinite(n) || n < 0) throw new RangeError(name);return n;};
const quant = (a,q) => a[Math.ceil(a.length*q)-1];
const modes = new Set(['scene','optics','measuring','loading','hidden']);
const locked = c => c !== 'scene';

/** Call frame(performance.now()) once per frame actually rendered, not per timer/RAF tick. */
export function createGovernor({initial='balanced', cap='high', targetFps=30, onChange=()=>{}}={}) {
  if (![30,60].includes(targetFps)) throw new RangeError('targetFps must be 30 or 60');
  if (typeof onChange!=='function') throw new TypeError('onChange');
  let ceiling=rank(cap), level=Math.min(rank(initial),ceiling), context='scene', previous=null;
  let adaptive=true, fixed=null, slow=0, fast=0, activeMs=0, nextChange=0, lastUpgrade=-Infinity, trials=0;
  let changes=0, lastStats=null, trace=null, lastTrace=null;
  // Collect 60 consecutive intervals. Bounded even if the screen runs at 240 Hz.
  const window=new Float64Array(60);let used=0;
  const budget=1000/targetFps, specLimitMs=targetFps===30?33.3:16.7;
  function resetWindow(){used=0;slow=fast=0;previous=null;lastStats=null;}
  const traceReport=(a)=> {
    function histQuant(q) {let k=Math.ceil(a.count*q);if(!k)return null;for(let i=0;i<a.hist.length;i++)if((k-=a.hist[i])<=0)return i===2501?'>250':i/10;}
    return {durationMs:a.elapsed, samples:a.count, p50UpperMs:histQuant(.5), p95UpperMs:histQuant(.95),
      maxMs:a.max, overBudget:a.over, specLimitMs, p95WithinSpec:a.count>0 ? a.withinSpec>=Math.ceil(.95*a.count) : null, gapsOver250ms:a.gaps, targetFps, fromTier:a.from, toTier:TIERS[level],
      context:a.context, stopReason:a.reason||null, tierChanges:changes-a.startChanges};
  };
  function endTrace(reason) {if(!trace)return lastTrace&&{...lastTrace};trace.reason=reason;lastTrace=traceReport(trace);trace=null;return {...lastTrace};}
  function apply(next, reason) {
    if (level===next || locked(context)) return false;
    const before=TIERS[level];level=next;changes++;slow=fast=used=0;
    onChange(Object.freeze({before, tier:TIERS[level], decor:DECOR[TIERS[level]], reason}));return true;
  }
  function reconcile(){if(!locked(context))apply(Math.min(ceiling,adaptive?level:fixed),'preference');}
  function frame(now) {
    nn(now,'timestamp');
    if(context==='loading'||context==='hidden')return;
    if(previous===null||now<=previous) {if(previous!==null && now<previous){endTrace('clock-reset');resetWindow();}previous=now;return;}
    const dt=now-previous;previous=now;
    if(trace){
      trace.elapsed+=dt;trace.count++;trace.max=Math.max(trace.max,dt);trace.hist[Math.min(2501,Math.ceil(dt*10))]++;
      if(dt>budget)trace.over++;if(dt<=specLimitMs)trace.withinSpec++;if(dt>250)trace.gaps++;
      if(trace.elapsed>=trace.duration)endTrace('duration');
    }
    if(!adaptive || locked(context))return;
    activeMs+=dt;window[used++]=dt;
    if(used<window.length)return;
    const sorted=window.slice().sort(),p95=quant(sorted,.95);
    lastStats={samples:used,p50Ms:quant(sorted,.5),p95Ms:p95,maxMs:sorted.at(-1)}; used=0;
    slow=p95>budget*1.23 ? slow+1:0; fast=p95<=budget*1.05 ? fast+1:0;
    if(activeMs<nextChange)return;
    if(slow>=2 && level>0) {
      // If a recently promoted quality cannot keep up, back off the next promotion.
      trials=activeMs-lastUpgrade<18000?Math.min(trials+1,4):0;
      nextChange=activeMs+3500;promotionAt=activeMs+(trials?Math.min(90000,6000*2**trials):3500);
      lastUpgrade=-Infinity;apply(level-1,'frame-pressure');
    } else if (fast>=6 && level<ceiling && activeMs>=promotionAt) {
      lastUpgrade=activeMs;nextChange=activeMs+3500;apply(level+1,'sustained-headroom');
    }
  }
  let promotionAt=0;
  return Object.freeze({
    frame, get tier(){return TIERS[level];}, get decor(){return DECOR[TIERS[level]];},
    setContext(value) {
      if(!modes.has(value))throw new RangeError('unknown context');
      if(value===context)return;
      endTrace('context-change');context=value;resetWindow();reconcile();
    },
    setPreference({cap:nextCap=TIERS[ceiling],mode=adaptive?'auto':'fixed',tier=TIERS[fixed??level]}={}) {
      const c=rank(nextCap), f=rank(tier);if(!['auto','fixed'].includes(mode))throw new RangeError('mode');
      ceiling=c;adaptive=mode==='auto';fixed=f;resetWindow();reconcile();
    },
    // Bounded histogram. Call after warmup. Does not mix operative contexts or hidden intervals.
    startTrace(durationMs=60000) {
      if(!Number.isFinite(durationMs)||durationMs<100||durationMs>120000)throw new RangeError('trace duration 100..120000 ms');
      if(context==='hidden'||context==='loading')throw new Error('rendered context required');
      if(trace)throw new Error('trace already running');
      previous=null;used=slow=fast=0;
      trace={duration:durationMs,elapsed:0,count:0,max:0,over:0,withinSpec:0,gaps:0,hist:new Uint32Array(2502),context,from:TIERS[level],startChanges:changes};
    },
    stopTrace(){return endTrace('manual');},
    diagnostics(){return {tier:TIERS[level],cap:TIERS[ceiling],mode:adaptive?'auto':'fixed',context,targetFps,
      changes,lastWindow:lastStats&&{...lastStats},trace:trace?traceReport(trace):lastTrace&&{...lastTrace}};}
  });
}
