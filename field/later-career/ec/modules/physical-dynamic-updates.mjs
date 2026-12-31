// Fields consumed by the F04/F05 native transform/physical-target bridge.
// Unknown future messages skip the optimisation rather than being discarded.
const supported=new Set(['type','id','visible','positionENU','rotationZ','f05TargetRevision']);
function signature(m) {
 if(typeof m?.id!=='string'||m.type!=='ec:set-dynamic'||Object.keys(m).some(k=>!supported.has(k)))return null;
 if('visible' in m&&typeof m.visible!=='boolean')return null;
 if('positionENU' in m&&(!Array.isArray(m.positionENU)||m.positionENU.length!==3||!m.positionENU.every(Number.isFinite)))return null;
 if('rotationZ' in m&&!Number.isFinite(m.rotationZ))return null;
 if('f05TargetRevision' in m&&m.f05TargetRevision!==null&&!Number.isSafeInteger(m.f05TargetRevision))return null;
 // Preserve property presence as well as value (including null versus absent).
 return JSON.stringify([...supported].map(k=>k in m?[m[k]]:[]));
}
export function createPhysicalDynamicUpdates() {
 const applied=new Map();
 return {
   reset(){applied.clear();},
   // World init applied this transform with its own single full repaint. Do not
   // lose the initial state, and do not replay all five/seven meshes on move #1.
   noteInitialized(message,found){
     const key=signature(message);
     if(found&&key!==null)applied.set(message.id,key);else applied.delete(message.id);
   },
   deliver(message,apply){
     const key=signature(message);
     if(key!==null&&applied.get(message.id)===key)return false;
     const found=apply(message);
     if(found&&key!==null)applied.set(message.id,key);else applied.delete(message.id);
     return true;
   }
 };
}
