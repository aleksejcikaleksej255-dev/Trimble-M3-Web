// E01_TRANSFER_STORE_V1
import {serializeE01,validateSavedE01,migrateE01V2} from './e01-epoch.mjs';
// Private per-project namespace; this does not manipulate the career-core key
// or create F01/F02 credit. Standalone previews keep a distinct scratch record.
export function e01StorageKey(projectId){
  if(projectId===null||projectId===undefined||projectId==='')return 'geolab.ec.e01.v2:standalone';
  if(typeof projectId!=='string'||!/^[a-zA-Z0-9._-]{1,120}$/.test(projectId))throw Error('Некорректный идентификатор проекта E01.');
  return 'geolab.ec.e01.v2:career:'+encodeURIComponent(projectId);
}
export function openE01Store(storage,projectId=null){
  const key=e01StorageKey(projectId);
  return Object.freeze({key,
    load(){const text=storage.getItem(key);if(text===null)return null;
      let raw;try{raw=JSON.parse(text)}catch{throw Error('Журнал E01 повреждён; не перезаписываем сохранение.')}
      if(raw?.schema===2)raw=migrateE01V2(raw);
      if(!validateSavedE01(raw))throw Error('Сохранение E01 не прошло проверку двух эпох; не перезаписываем журнал.');
      return raw;},
    save(state){const raw=serializeE01(state);if(!validateSavedE01(raw))throw Error('Не удалось подтвердить физический журнал E01.');
      const text=JSON.stringify(raw);storage.setItem(key,text);if(storage.getItem(key)!==text)throw Error('Не удалось подтвердить запись журнала E01.');return raw;},
    clear(){storage.removeItem(key);}
  });
}

