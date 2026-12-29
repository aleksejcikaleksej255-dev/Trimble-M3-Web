// F04-only physically derived calibrated prism return. First hit must be exposed glass.
// Output is projection on actual incoming optical ray, not snapped to target coordinates.
const names=new Set(['PrismGlass','PGls','BBPrismGlass']);
const finite=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);const len=v=>Math.hypot(...v);const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export function f04CalibrateGlass(material,rawENU,centerENU,originENU){
  if(!names.has(material)||![rawENU,centerENU,originENU].every(finite))return null;
  const r=sub(rawENU,originENU),rawDistance=len(r);if(rawDistance<=.12)return null;
  const d=r.map(x=>x/rawDistance),projection=dot(sub(centerENU,originENU),d),returnENU=originENU.map((x,i)=>x+d[i]*projection),calibrationM=projection-rawDistance,lateralM=len(sub(centerENU,returnENU)),surfaceRadius=len(sub(rawENU,centerENU));
  // The actual 56 mm glass is faceted; valid central aperture not entire housing.
  // Radius guard refuses arbitrary other glass objects or back-side surfaces.
  if(![projection,calibrationM,lateralM,surfaceRadius].every(Number.isFinite)||calibrationM<=0||calibrationM>.085||lateralM>.018||surfaceRadius<.045||surfaceRadius>.0605)return null;
  return {material,rawENU:[...rawENU],centerENU:[...centerENU],returnENU,calibrationM,lateralM};
}
