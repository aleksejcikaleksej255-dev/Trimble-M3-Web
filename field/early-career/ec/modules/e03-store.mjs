import {serializeE03,validateSavedE03} from './e03-measurement.mjs';
export function e03StorageKey(id){if(id===null||id===undefined||id==='')return 'geolab.ec.e03.v1:standalone';
 if(typeof id!=='string'||!/^[a-zA-Z0-9._-]{1,120}$/.test(id))throw Error('Неверный проект E03.');
 return 'geolab.ec.e03.v1:career:'+encodeURIComponent(id)}
export function openE03Store(storage,id=null){
 const key=e03StorageKey(id);
 return Object.freeze({key,
  load(){const text=storage.getItem(key);if(text===null)return null;let x;try{x=JSON.parse(text)}catch{throw Error('Журнал E03 повреждён; не перезаписываем.')}
   if(!validateSavedE03(x))throw Error('Журнал E03 не прошёл проверку; не перезаписываем.');return x},
  save(state){const x=serializeE03(state);if(!validateSavedE03(x))throw Error('Журнал E03 не прошёл проверку.');
   const t=JSON.stringify(x);storage.setItem(key,t);if(storage.getItem(key)!==t)throw Error('Сохранение E03 не подтверждено.');return x}
 });
}
