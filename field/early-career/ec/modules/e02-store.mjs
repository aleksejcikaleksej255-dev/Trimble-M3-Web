import {serializeE02,validateSavedE02} from './e02-measurement.mjs';
export function e02StorageKey(id){if(id===null||id===undefined||id==='')return 'geolab.ec.e02.v1:standalone';
 if(typeof id!=='string'||!/^[a-zA-Z0-9._-]{1,120}$/.test(id))throw Error('Неверный проект E02.');
 return 'geolab.ec.e02.v1:career:'+encodeURIComponent(id)}
export function openE02Store(storage,id=null){
 const key=e02StorageKey(id);
 return Object.freeze({key,
  load(){const text=storage.getItem(key);if(text===null)return null;let x;try{x=JSON.parse(text)}catch{throw Error('Журнал E02 повреждён; не перезаписываем.')}
   if(!validateSavedE02(x))throw Error('Журнал E02 не прошёл проверку; не перезаписываем.');return x},
  save(state){const x=serializeE02(state);if(!validateSavedE02(x))throw Error('Журнал E02 не прошёл проверку.');
   const t=JSON.stringify(x);storage.setItem(key,t);if(storage.getItem(key)!==t)throw Error('Сохранение E02 не подтверждено.');return x}
 });
}
