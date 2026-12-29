// Text-only guidance for actual F11 concrete controls. Never supplies
// coordinates, sets instrument direction, or changes measurement acceptance.
const rim=cfg=>cfg?.missionId==='F11'&&cfg.stationId==='S'&&/^P01_[XY](plus|minus)$/.test(cfg.target);
const centre=cfg=>cfg?.missionId==='F11'&&['S2','S3'].includes(cfg.stationId)&&cfg.target==='P02-CENTRE';
export const guidedF11=mode=>mode==='training'||mode==='practice';
export function f11ConcreteAim(cfg){
 if(rim(cfg))return 'Оставайся на станции S. Наведись на верхний бетон на 1–2 мм внутрь от края контрольной кромки, мелким шагом, и нажми MSR2.';
 if(centre(cfg))return 'Оставайся на станции '+cfg.stationId+'. Наведись точно на центральную метку в верхней плоскости P02, не на боковой бетон, и нажми MSR2.';
 return null;
}
export function f11EdgeOcclusionMessage(cfg,hit){
 const pile=rim(cfg)?'P01':centre(cfg)?'P02':null;
 if(!pile||hit?.kind!=='occluder'||!['OCCL_'+pile+'_PILE_TOP','OCCL_'+pile+'_PILE_BODY'].includes(hit.nodeName))return null;
 const control=pile==='P01'?'Контрольная кромка':'Центральная метка';
 return guidedF11(cfg.guideMode)
  ? 'Луч попал не в контрольную точку сваи '+pile+'. '+f11ConcreteAim(cfg)
  : 'Луч перекрыт телом сваи '+pile+'. '+control+' не измерена; установка '+cfg.stationId+' сохранена.';
}
