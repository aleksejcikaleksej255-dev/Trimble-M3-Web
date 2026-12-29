// F02 optical-coordinate contract. Native SOUTH layout height in metres is untouched.
// Exterior author uses E = x - 38; N = -z - 25; Z = H - 100.340.
// The worldToSouth rigid matrix maps ENU into the instrument's existing native x,y,z.
export const WORLD_TO_SOUTH=Object.freeze([1,0,0,0,0,0,-1,0,0,1,0,0,38,100.340,-25,1]);
// E=-38 maps x=0; N=-25 maps z=0. zSouth=-N-25. H=Z+100.340.
export const STAFF_IDS=Object.freeze({'f02-staff-rpa':'A','f02-staff-t':'B','f02-staff-rpb':'C'});
export const SCAN_FACE='CORE_STAFF_SCAN_FACE';
export const STATIONS=Object.freeze({
 S1:Object.freeze({axis:Object.freeze([0,102.574,0]),targets:Object.freeze(['A','B'])}),
 S2:Object.freeze({axis:Object.freeze([12,102.214,-46]),targets:Object.freeze(['B','C'])})
});
export const FEET=Object.freeze({
 A:Object.freeze([-12,101.250,-16]),
 B:Object.freeze([12,100.702,-16]),
 C:Object.freeze([30,100.528,-70])
});
export const expectedDistance=(station,target)=>Math.hypot(FEET[target][0]-STATIONS[station].axis[0],FEET[target][2]-STATIONS[station].axis[2]);
export const checkNear=(a,b,t)=>Math.hypot(...a.map((x,i)=>x-b[i]))<=t;
// SOUTH bundles Three r160. Its Mesh.raycast interpolation of *shading* normals
// on a degenerate border triangle can return null before calling normal.dot().
// Ray-hit position, triangle side/face, distance and UV depend on position/index,
// not interpolated shading normals. Keep actual UV for the alpha/physical guard.
// Only temporarily detach normals in this synchronous query, restoring exact
// objects even on error. Render calls cannot interleave with this JS stack.
// No triangles, meshes, transforms, UV, occlusion or targets are removed.
export function queryActualTriangles(ray,objects){
 const hidden=new Map();
 try{
   for(const o of objects){
     const g=o.geometry,n=g?.getAttribute('normal');
     if(n&&!hidden.has(g)){hidden.set(g,n);g.deleteAttribute('normal');}
   }
   return ray.intersectObjects(objects,false);
 }finally{for(const [g,n] of hidden)g.setAttribute('normal',n);}
}
