import {MISSIONS_06_10, F05_OFFSETS} from './specs-06-10.mjs';

const spec = MISSIONS_06_10.F05;
const targetFor = (node) => spec.guidanceTargets.find(t => t.node === node);
const references = new Set(['MEAS_REF_K1_PRISM','MEAS_REF_K2_PRISM','MEAS_REF_K4_PRISM']);

// A single shot of a movable prism does not place four stakes. Follow the actual
// saved work, including station/target revisions, not simply the last node name.
export function f05Guidance(state) {
  const f = state.f05;
  const station = state.stationId;
  const current = state.observations.filter(o => o.f05Valid && o.stationId === station && o.f05StationRevision === f.stationRevision);
  const orient = current.filter(o => references.has(o.nodeName)).sort((a,b)=>a.f05Seq-b.f05Seq).at(-1);
  const missing = F05_OFFSETS.find(x => !Number.isInteger(state.offsets[x.id]?.revision));

  if (missing && station !== 'ST1') return {station:'ST1', label:'Вернитесь на ST1', enu:spec.stations.ST1.enu, hint:'Сначала закрепите все четыре выноски.'};
  if (missing) {
    if (!orient) return targetFor('MEAS_REF_K1_PRISM');
    const positioned = state.partnerENU && Math.hypot(state.partnerENU[0] - missing.enu[0], state.partnerENU[1] - missing.enu[1]) <= .015;
    const fresh = positioned && current.some(o => o.nodeName === 'MEAS_PARTNER_PRISM' && o.f05Seq > orient.f05Seq && o.f05TargetRevision === f.partnerRevision && !f.consumedObsIds.includes(o.id));
    return {station, label:missing.id, enu:[missing.enu[0],missing.enu[1],1.50],
      hint:!positioned ? 'Подведите веху: '+missing.label+'.' : fresh ? 'Закрепите выноску и подпишите стрелку к грани '+missing.pair+'.' : 'Измерьте веху кнопкой MSR1.'};
  }
  if (station !== 'ST2') return {station:'ST2', label:'Перейдите на ST2', enu:spec.stations.ST2.enu, hint:'Проверьте четыре закреплённые выноски с независимой станции.'};
  if (!orient) return targetFor('MEAS_REF_K2_PRISM');
  // A later reference does not invalidate a previously completed independent series.
  const refs = current.filter(o=>references.has(o.nodeName));
  const pendingFor = ref => F05_OFFSETS.filter(x=>{
    const stake=state.offsets[x.id];
    return !current.some(o=>o.nodeName===x.nodeName && o.f05StakeRevision===stake.revision && o.f05TargetRevision===stake.revision && o.f05Seq>Math.max(ref.f05Seq,stake.boundSeq));
  });
  const pending = refs.map(pendingFor).sort((a,b)=>a.length-b.length)[0];
  if (!pending.length) return null;
  const x=pending[0], stake=state.offsets[x.id];
  return {node:x.nodeName, label:x.id, station, enu:[stake.enu[0],stake.enu[1],1.05], hint:'Независимо измерьте призму на этой выноске с ST2.'};
}
