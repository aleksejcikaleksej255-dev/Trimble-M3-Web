// F01 only. Terrain receives real shadows; no latent paint from later workfaces.
let first=false;
export function observeF01Mission(context){first=context?.mission==='F01';}
export function legacyLaneAbsent(material){return first && material?.f01OriginalBare===true;}
