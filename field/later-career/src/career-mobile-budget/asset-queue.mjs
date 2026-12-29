// Explicit scheduling only. No implicit downloads, persistent cache, URL/device tracking.
const priority = Object.freeze({required:0,visible:1,prefetch:2});
const abortError = () => Object.assign(new Error('asset request cancelled'),{name:'AbortError'});
function int(n,min,max,name) {if(!Number.isSafeInteger(n)||n<min||n>max)throw new RangeError(name);return n;}
/** Join in-flight identical keys; each subscriber may cancel independently.
 * Loader receives {signal,report}; it MUST obey abort and settle to release its slot.
 * load functions for the same key MUST refer to identical immutable resource versions.
 * Caller owns any resulting object and cache. No ownership/disposal assumption.
 */
export function createAssetQueue({concurrency=2,maxEntries=32}={}) {
  let limit=int(concurrency,1,8,'concurrency');
  int(maxEntries,1,512,'maxEntries');
  const current=new Map(),active=new Set();
  let paused=false,closed=false,seq=0,scheduled=false,completed=0,failed=0,cancelled=0;
  function schedule(){if(!scheduled){scheduled=true;queueMicrotask(pump);}}
  function remove(job){if(current.get(job.key)===job)current.delete(job.key);}
  function stop(job) {
    if(job.stopped)return;
    job.stopped=true;remove(job);cancelled++;
    if(job.controller)job.controller.abort();schedule();
  }
  function release(job,sub){
    if(!job.subs.delete(sub))return;
    sub.unlink();sub.reject(abortError());
    if(!job.subs.size)stop(job);
    else job.rank=Math.min(...Array.from(job.subs,s=>s.rank));
  }
  function settle(job,ok,value){
    active.delete(job); remove(job);
    if(!job.stopped){
      if(ok)completed++;else failed++;
      for(const s of job.subs){s.unlink();if(ok)s.resolve(value);else s.reject(value);}
      job.subs.clear();
    }
    schedule();
  }
  function pump(){
    scheduled=false;if(closed)return;
    while(active.size<limit) {
      let next=null;
      for(const job of current.values()){
        if(job.controller||job.stopped||paused&&job.rank===2)continue;
        if(!next||job.rank<next.rank||job.rank===next.rank&&job.seq<next.seq)next=job;
      }
      if(!next)break;
      const j=next;j.controller=new AbortController();active.add(j);
      Promise.resolve().then(()=>{
        if(j.stopped)throw abortError();
        return j.load({signal:j.controller.signal,report:(bytes,total=null)=>{
          if(j.stopped||!active.has(j))return;
          if(!Number.isSafeInteger(bytes)||bytes<j.bytes)throw new RangeError('bytes must increase');
          if(total!==null && (!Number.isSafeInteger(total)||total<bytes||(j.total!==null && total!==j.total)))throw new RangeError('invalid total');
          const expected=total??j.total;
          if(expected!==null&&bytes>expected)throw new RangeError('bytes exceed known total');
          j.bytes=bytes;j.total=expected;
        }});
      }).then(v=>settle(j,true,v),e=>settle(j,false,e));
    }
  }
  return Object.freeze({
    request({key,kind='visible',load,totalBytes=null,signal}={}) {
      if(closed)throw new Error('queue closed');
      if(typeof key!=='string'||!key||typeof load!=='function'||!Object.hasOwn(priority,kind))throw new TypeError('invalid request');
      if(totalBytes!==null)int(totalBytes,0,Number.MAX_SAFE_INTEGER,'totalBytes');
      if(signal&&typeof signal.addEventListener!=='function')throw new TypeError('expected AbortSignal');
      if(signal?.aborted)return {promise:Promise.reject(abortError()),cancel(){}};
      let job=current.get(key);
      if(!job){
        // Count cancelled tasks still settling; never exceed the hard retention cap.
        let abandoned=0;for(const j of active)if(j.stopped)abandoned++;
        if(current.size+abandoned>=maxEntries)throw new Error('asset queue full');
        job={key,rank:priority[kind],seq:++seq,load,total:totalBytes,bytes:0,subs:new Set(),controller:null,stopped:false};
        current.set(key,job);
      }else if(totalBytes!==null){
        if(job.total!==null && job.total!==totalBytes || job.bytes>totalBytes)throw new RangeError('conflicting total');
        job.total=totalBytes;
      }
      job.rank=Math.min(job.rank,priority[kind]);
      let sub;
      const cancel=()=>release(job,sub);
      const promise=new Promise((resolve,reject)=>{
        sub={resolve,reject,rank:priority[kind],unlink:()=>signal?.removeEventListener('abort',cancel)};
        job.subs.add(sub);signal?.addEventListener('abort',cancel,{once:true});
      });
      schedule();return {promise,cancel};
    },
    setConcurrency(n){limit=int(n,1,8,'concurrency');schedule();},
    // Pauses new speculative work. An already-running required load is never pre-empted.
    pausePrefetch(value=true){paused=Boolean(value);schedule();},
    close(){if(closed)return;closed=true;for(const j of Array.from(current.values()))for(const sub of Array.from(j.subs))release(j,sub);},
    diagnostics(){
      let bytes=0,knownTotal=0,unknown=0,pending=0;
      for(const j of current.values()) {if(!j.controller)pending++;bytes+=j.bytes;if(j.total===null)unknown++;else knownTotal+=j.total;}
      return {concurrency:limit,pending,active:active.size,completed,failed,cancelled,prefetchPaused:paused,
        // Active batch only, not a percent-complete meter. No IDs, names, URLs or content included.
        outstandingBytesRead:bytes,outstandingKnownBytes:knownTotal,unknownTotals:unknown,closed};
    }
  });
}
