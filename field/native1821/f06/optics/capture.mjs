import {stationOrigin, movingTarget, castScene} from './missions.mjs';

// The optical renderer and engineering mesh must independently agree on the first surface.
export function capture(state, cfg, look, hit, mode) {
  const origin=stationOrigin(state);
  if (!origin || cfg.stationId!==state.station || cfg.setupRevision!==state.setupRevision ||
      !origin.every((x,i)=>x===cfg.stationENU[i]) || state.accepted)
    throw Error('Установка изменилась');
  const h=look.h*Math.PI/180, e=look.e*Math.PI/180;
  const direction=[Math.sin(h)*Math.cos(e),Math.cos(h)*Math.cos(e),Math.sin(e)];
  const first=castScene(state,direction);
  const prism=mode==='PR', target=movingTarget(state);
  const node=prism?'PARTNER/U03_PARTNER/MEAS_PARTNER_PRISM':hit.nodeName;
  if (!hit.hit || !first || first.node!==node || first.material!==hit.surveyMaterial ||
      !Number.isFinite(hit.distance) || Math.abs(first.distance-hit.distance)>.0005 ||
      !first.point.every((v,i)=>Math.abs(v-hit.enu[i])<.0005))
    throw Error('Первое попадание не совпало с рабочей целью');
  let sd=hit.distance;
  if(prism) {
    if(!target || hit.assetId!=='pole' || first.material!=='PGls' ||
       !hit.nodeName.endsWith('MEAS_PARTNER_PRISM'))throw Error('Наведитесь на стекло призмы');
    sd=target.center.reduce((a,x,i)=>a+(x-origin[i])*direction[i],0);
  } else if(hit.assetId!=='marks' && !(state.missionId==='U04' && hit.assetId===state.epoch))throw Error('Наведитесь на контрольную марку');
  const point=origin.map((v,i)=>v+direction[i]*sd);
  const enu=point.slice();
  if(prism)enu[2]-=1.5;
  const id=crypto.randomUUID();
  return {point,event:{type:'shot',id,stationId:state.station,setupRevision:state.setupRevision,
    partnerRevision:target?.revision??null,origin,direction,mode,native:{
      id:'focus-'+id,source:state.missionId==='U04'?'Nikon-Nivo-native':'FOCUS-6+-native',focused:true,hitNode:node,hitMaterial:hit.surveyMaterial,
      hitPoint:hit.enu,hzDeg:(look.h+360)%360,vertDeg:90-look.e,sd,hd:sd*Math.cos(e),dh:sd*Math.sin(e),enu
    }}};
}
