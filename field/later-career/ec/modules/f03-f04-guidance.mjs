import {MISSIONS_06_10,F04_BATTERBOARDS} from './specs-06-10.mjs';
import {f03ValidateObservation} from './f03-repair.mjs';
import {f04PhysicalGuideRows} from './f04-engine-repair.mjs';

const f03=MISSIONS_06_10.F03, f04=MISSIONS_06_10.F04;
const refAt={K1:new Set(['MEAS_REF_K2_PRISM','MEAS_REF_K4_PRISM']),K4:new Set(['MEAS_REF_K1_PRISM','MEAS_REF_K2_PRISM'])};
const ref=o=>refAt[o.stationId]?.has(o.nodeName);
const before=(a,b)=>a.f04Meta.ordinal<b.f04Meta.ordinal&&a.f04Meta.stationRev===b.f04Meta.stationRev;
const last=(rows,p)=>rows.filter(p).at(-1);

// Only verified native physical rows reach these UI-only selectors. They never
// record/repair measurements. The selectors can be tested independently of WebGL.
export function f03GuidanceFor(rows) {
  const latest=new Map(rows.map(o=>[o.stationId+'/'+o.nodeName,o]));
  for(const t of f03.guidanceTargets){
    const row=latest.get(t.station+'/'+t.node);
    if(!row)return t;
    const code=t.node.includes('_BOT_')?'низ уступа':t.node.includes('_TOP_')?'верх уступа':'обычная';
    if(row.breakCode!==code) return {...t,correctionId:row.id,hint:'Исправьте код записи на «'+code+'».'};
  }
  return null; // No more field targets. Let the player open acceptance, not P0.
}
export function f03Guidance(s){return f03GuidanceFor(s.observations.filter(f03ValidateObservation));}

export function f04GuidanceFor(s,rows) {
  const station=s.stationId, r=s.f04Repair||{}, boards=s.batterboards||{};
  const current=rows.filter(o=>o.stationId===station&&o.f04Meta.stationRev===r.stationRev);
  const target=n=>f04.guidanceTargets.find(t=>t.node===n);
  const pending=F04_BATTERBOARDS.find(b=>!boards[b.id]?.f04Generation);
  const checkedCrew=rows.some(o=>o.stationId==='K1'&&o.nodeName==='WRONG_CREW_A1'&&rows.some(b=>b.stationId==='K1'&&ref(b)&&before(b,o)));
  if(station==='K4'&&(pending||!checkedCrew))return {station:'K1',label:'Вернитесь на K1',enu:f04.stations.K1.enu,hint:!checkedCrew?'Сначала проверьте разметку бригады после ориентирования.':'Сначала закрепите все пять обносок.'};
  if(station==='K1'){
    if(!current.some(ref))return target('MEAS_REF_K2_PRISM');
    if(!checkedCrew)return target('WRONG_CREW_A1');
    if(pending){
      const p=s.partnerENU;
      return {node:'MEAS_PARTNER_PRISM',station,label:'Веха: '+pending.label,enu:[p[0],p[1],1.50],hint:'Рассчитайте выноску, подайте команду, затем новый MSR1.'};
    }
    return {station:'K4',label:'Перейдите на K4',enu:f04.stations.K4.enu,hint:'Независимый контроль после всех выносок.'};
  }
  const epoch=current.filter(o=>o.f04Meta.boardRev===r.boardRev);
  const latestRef=last(epoch,ref);
  if(!latestRef)return target('MEAS_REF_K1_PRISM');
  const controls=[['BB_AW','MEAS_BB_AW'],['BB_DW','MEAS_BB_DW']].map(([id,node])=>{
    const board=boards[id], shot=last(epoch,o=>o.nodeName===node&&o.f04Meta.ordinal>board.f04PlacedOrdinal);
    return {id,node,board,orientation:shot&&last(epoch,b=>ref(b)&&before(b,shot))};
  });
  // Independent pair must share its orientation. A fresh backsight *after* a
  // completed pair does not invalidate it, but a backsight between the two does.
  if(controls[0].orientation&&controls[0].orientation===controls[1].orientation)return null;
  const c=controls.find(c=>c.orientation!==latestRef);
  return {node:c.node,label:c.id,station,enu:[c.board.enu[0],c.board.enu[1],1.15],hint:'Независимо измерьте призму обноски с K4 после ориентирования.'};
}
export function f04Guidance(s){return f04GuidanceFor(s,f04PhysicalGuideRows(s.observations));}
