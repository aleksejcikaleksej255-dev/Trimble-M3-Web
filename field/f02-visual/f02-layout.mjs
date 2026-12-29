/* Single rigid coordinate mapping from the actual careerLayout in SOUTH:
 * source x,z,h -> parent ENU E=x-38, N=-25-z, Z=h-100.340.
 * Pinned independent datum. Stations denote optical ray axes, rods denote
 * footer center, not bare ground or catalog height.
 */
export const F02_DATUM=100.340;
export const F02_RIG_AXIS_M=1.540;
export const F02_RIG_CONTACT_M=-0.00864289;
export const F02_BENCH_CROWN_M=.14263999462127686;
export const F02_TURN_CROWN_M=.062199998646974564;
export const F02_SOURCE=Object.freeze({
  RpA:Object.freeze([-12,-16,101.250]),
  S1:Object.freeze([0,0,102.574]),
  T:Object.freeze([12,-16,100.702]),
  S2:Object.freeze([12,-46,102.214]),
  RpB:Object.freeze([30,-70,100.528])
});
export const toF02ENU=([x,z,h])=>[x-38,-25-z,Math.round((h-F02_DATUM)*1000)/1000];
export const F02_POINTS=Object.freeze(Object.fromEntries(Object.entries(F02_SOURCE).map(([id,p])=>[id,Object.freeze(toF02ENU(p))])));
export const F02_GROUND=Object.freeze({
  RpA:F02_POINTS.RpA[2]-F02_BENCH_CROWN_M,
  S1:F02_POINTS.S1[2]-F02_RIG_AXIS_M+F02_RIG_CONTACT_M,
  T:F02_POINTS.T[2]-F02_TURN_CROWN_M,
  S2:F02_POINTS.S2[2]-F02_RIG_AXIS_M+F02_RIG_CONTACT_M,
  RpB:F02_POINTS.RpB[2]-F02_BENCH_CROWN_M
});
export const F02_TARGET_IDS=Object.freeze({'f02-staff-rpa':'A','f02-staff-t':'B','f02-staff-rpb':'C'});
export const F02_ASSET_PINS=Object.freeze({
  'f02-grade-support.glb':'c201dee1b4a56d68da138056b24c61e6f5068d79b8e0409371a00578bd1ba3c5',
  'f02-physical-staff-rpa.glb':'789c879982dae6baccce9cf4718d0a11fdf167420a49e49cd5071399512ba947',
  'f02-physical-staff-rpb.glb':'f3900e6239c7b8831e9df455ff12ae752bd3fb1170643fbba2376d1b6f27e1eb',
  'f02-physical-staff-t.glb':'ea934fbfd0ebe7a5b04e6c4e3c67bbd02d3526d22778448e02a4f59bae439b82',
  'f02-benchmark-rpa.glb':'31317a880d63949298873987338967a2ef5f3ab8872956571858eb83baa12794',
  'f02-benchmark-rpb.glb':'ca37d546c02771f4a157d06e08c1366d855222177f358ca65d18c2153b789f49',
  'f02-turning-t.glb':'6ff35a62712eb691777ef97ffc01956199a8d228ca4375988b8b869fbf9e038e',
  'f02-station-pad.glb':'9d3cac570b5fdd29fd9dbe10898b93436d24b317937c35b755b22f129bffccba'
});
const face=(p,s)=>Math.atan2(F02_POINTS[s][1]-p[1],F02_POINTS[s][0]-p[0])+Math.PI/2;
const map=Object.freeze({
  'f02-bm-rpa':{key:'RpA',station:'S1'},
  'f02-bm-rpb':{key:'RpB',station:'S2'},
  'f02-frog-t':{key:'T',station:'S1'},
  'f02-pad-s1':{key:'S1'},
  'f02-pad-s2':{key:'S2'},
  'f02-staff-rpa':{key:'RpA',station:'S1',file:'f02-physical-staff-rpa.glb'},
  'f02-staff-t':{key:'T',station:'S1',file:'f02-physical-staff-t.glb'},
  'f02-staff-rpb':{key:'RpB',station:'S2',file:'f02-physical-staff-rpb.glb'}
});
export const F02_GRADE_ROWS=Object.freeze(Object.keys(F02_POINTS).map(key=>({
  id:'f02-grade-'+key.toLowerCase(),file:'f02-grade-support.glb',position:[...F02_POINTS[key].slice(0,2),0],
  rotation:[0,0,0],scale:[1,1,F02_GROUND[key]],show:'always',physical:true,role:'F02 datum support'
})));
export function f02PhysicalPlacement(row){
  const m=map[row.id];if(!m)return row;
  const p=F02_POINTS[m.key],rod=!!m.file;
  return {...row,file:m.file||row.file,position:[p[0],p[1],rod?p[2]:F02_GROUND[m.key]],
    rotation:m.station?[0,0,face(p,m.station)]:row.rotation,physical:true,
    role:rod?'F02 physical barcode staff':row.id.startsWith('f02-pad-')?'F02 station footing':'F02 benchmark datum',
    f02TargetId:F02_TARGET_IDS[row.id]||undefined};
}

