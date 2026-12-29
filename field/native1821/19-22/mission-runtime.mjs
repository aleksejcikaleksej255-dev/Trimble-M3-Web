/* Scoped live recipe. The shared renderer is injected: preserve full city/light/terrain; no new renderer or auto aim. */
import {MISSIONS,toWorld,F10,F11,F12,U05} from './survey-data.mjs';import {ASSET_PINS,TARGETS} from './asset-pins.mjs';
const fileRoot='19-22/';
export async function loadOverlay(rootURL){const r=await fetch(new URL('preview-overlay.json',rootURL));if(!r.ok)throw Error('Missing 19–22 overlay manifest');return r.json();}
const pose=(id,file,p,rot=0,raycastable=true,extra={})=>({id,file,sha256:ASSET_PINS[file],positionENU:p,rotationZ:rot,scale:[1,1,1],raycastable,...extra});
function yaw(p,a){return Math.atan2(a[0]-p[0],-(a[1]-p[1]));}
function staffPoint(state){const c=MISSIONS[state.missionId],t=state.staffTarget;return state.missionId==='F11'?(c.verticalRef[t]??c.piles[t]?.actual):(c.refs[t]??c.grid[t]??c.decoy[t]);}
export function sceneRecipe(state,overlay){const m=state.missionId,c=MISSIONS[m];if(!c||!overlay[m])throw Error('Wrong mission recipe');const phase=m==='F12'?(state.epoch==='pre-corrected'?'corrected':state.epoch==='post'?'post':'pre'):state.passed?'post':'pre';const src=overlay[m][phase];const exclude=new Set(['actual-native-focus','actual-native-south','native-partner-prism','native-south-staff','f10-P01','f10-P02','f10-P01A','f10-P01B','f10-P02A','f10-P02B']);const staticRows=src.overlays.filter(r=>!exclude.has(r.id)).map(r=>({...r,raycastable:r.surveyRole==='occluder'}));
 const dynamics=[],s=c.stations[state.station],axis=s&&toWorld(m,s.axis);
 if(s){const south=state.station.startsWith('L');const file=south?`assets/native-south-tripod-${s.id}.glb`:'assets/native-focus-articulated.glb';dynamics.push(pose('actual-instrument',file,toWorld(m,s.foot),0,false,{axisWorld:axis,footWorld:toWorld(m,s.foot),instrument:south?'SOUTH DL-202':'FOCUS 6+',selfRayExcluded:true}));}
 if(m==='F10'){
  if(state.partner&&axis){const p=toWorld(m,state.partner);dynamics.push(pose('f10-partner','assets/native-partner-prism.glb',p,yaw(p,axis),true,{partnerRevision:state.partnerRevision,settled:state.partnerSettled}));}
  for(const [id,v] of Object.entries(state.marks)){if(id==='P02'&&state.loss&&!state.recovery)continue;const p=toWorld(m,id==='P02'&&state.recovery?state.recovery.enu:v.enu);dynamics.push(pose('mark-'+id,'assets/f10-paint.glb',p,0,true,{surveyRole:'physical-mark-only'}));}
  for(const [id,v] of Object.entries(state.witnesses))dynamics.push(pose('mark-'+id,'assets/f10-witness.glb',toWorld(m,v.enu),0,true,{surveyRole:'physical-mark-only'}));
 }
 if(['F11','U05'].includes(m)&&s?.id.startsWith('L')&&state.staffTarget&&axis){const f=staffPoint(state);if(f){const p=toWorld(m,f),bias=m==='U05'&&s.id==='L5B'&&state.staffTarget==='Q3'?-.001:0;dynamics.push(pose('native-south-staff','assets/native-south-staff.glb',p,yaw(p,axis),true,{staffRevision:state.staffRevision,footNode:'CORE_STAFF_FOOT_DATUM',barcodeNode:'CORE_STAFF_SCAN_FACE',barcodeShiftM:bias,hideDecorativeTagMaterial:'StationTag'}));}}
 return {missionId:m,ordinal:c.ordinal,floorCount:c.floorCount,epoch:state.epoch,frame:c.frame,replaceGroups:src.replaceGroups,staticRows,dynamics,camera:src.camera,instrument:{station:state.station,setupRevision:state.setupRevision,axisWorld:axis,bodyAsset:state.station?.startsWith('L')?'SOUTH DL-202':'FOCUS 6+',noAutoAim:true},stateAcceptanceRequiresNativeGate:true};
}
// Declared learner instruction (never a hard-coded measured result / azimuth). All exact values arise in the raw journal.
export const orders={
 F10:'Выдайте два проектных центра P01 (u=8, v=6) и P02 (16,6). Принятая сеть F09. Закрепите выноски вне рабочей зоны, восстановите стёртый P02 новой съёмкой. Плановый контроль, не качество свай.',
 F11:'Определите фактический центр по четырём точкам одной круговой кромки, сравните две диаметральные середины. Независимо проверьте P02 и высоту оголовков по РБ‑Л. Плановый допуск по вектору 25 мм, по высоте ±10 мм. Запишите факт и решение, не меняйте сваю.',
 F12:'До закрытия карты: группа G (u=24, v=12), стороны 0,600×0,400 м, длинная вдоль u, допуск центра 10 мм. Промер двумя установками, фото. После решения бригады — повтор. После допуска — только видимые поверхности, H93,200, ±12 мм, повтор спорного места.',
 U05:'Верх несущей плиты H140,000. Соседняя ревизия чистого пола +75 мм неверна для этой работы. Снимите 3×3 сетку, замкните репер, независимая постановка для высокой точки. Допуск ±8 мм. Только точечный высотный контроль.'};
