/* Survey values are ENU (E=Y−2000, N=X−1000, Z=H−100). Render frame is separate. Canonical card numbers untouched. */
export const DATUM=100, PODIUM_SHIFT=[74,81,0];
export const TS_HI=1.50683, DL_HI=1.548643217;
const round=(x,p=6)=>Number(x.toFixed(p));
export const xyz=(X,Y,H)=>[round(Y-2000),round(X-1000),round(H-100)];
export const enuToXYH=p=>[round(p[1]+1000),round(p[0]+2000),round(p[2]+100)];
export const local=(u,v,z=0)=>[round(24+.8*u+.6*v),round(32+.6*u-.8*v),z];
export const toWorld=(mission,p)=>mission==='U05'?p.slice():p.map((x,i)=>round(x+PODIUM_SHIFT[i]));
export const fromWorld=(mission,p)=>mission==='U05'?p.slice():p.map((x,i)=>round(x-PODIUM_SHIFT[i],8));
const at=(p,z)=>[p[0],p[1],z];
const sta=(id,p,hi=TS_HI,bs=null)=>({id,axis:p,foot:at(p,p[2]-hi),hi,bs});
// Explicitly the F09 accepted network. W2 and W4 are physical lower markings, never external K2/K4.
// Elevations are render supports chosen in this teaching variant, not claimed as F09 height data.
export const NETWORK={W1:xyz(1024.8,2024.4,93.45),W2:xyz(1051.2,2044.6,93.45),W3:xyz(1022.4,2066.2,93.45),W4:xyz(1058.4,2069.2,93.45)};
const S=sta('S',at(local(28,6),-6.69317),TS_HI,'W2');
const S2=sta('S2',at(local(22,16),-6.69317),TS_HI,'W4');
const S3=sta('S3',at(local(16,18),-6.69317),TS_HI,'W3');
export const LOWER_STATIONS={S,S2,S3};
export const PILES={P01:{design:xyz(1032,2034,91.8),actual:xyz(1032.018,2033.976,91.956),designTopH:91.950,radius:.5},P02:{design:xyz(1036.8,2040.4,91.8),actual:xyz(1036.804,2040.397,91.952),designTopH:91.950,radius:.5,illustrative:true}};
export const WITNESSES={P01A:local(5,3,-8.2),P01B:local(5,10,-8.2),P02A:local(19,3,-8.2),P02B:local(19,10,-8.2)};
export const F10={id:'F10',ordinal:19,floorCount:10,datum:DATUM,frame:'podium',stations:{S,S2},refs:NETWORK,piles:PILES,witnesses:WITNESSES,planTol:.015,spacingTol:.015,initialPoleH:1.5,stationFrom:'F09',revision:'P-PILE-R1',epochs:['marking','paint-lost','recovered']};
const ep=PILES.P01.actual;
const edge=(dE,dN)=>[round(ep[0]+dE),round(ep[1]+dN),ep[2]];
// Raw points are on the top rim, never measured by snapping to the nominal circle centre.
export const P01_EDGES={P01_Xplus:edge(0,.5),P01_Xminus:edge(0,-.5),P01_Yplus:edge(.5,0),P01_Yminus:edge(-.5,0)};
const L11A=sta('L11A',[45.8,24.6,-6.993],1.207,'RB-L'),L11B=sta('L11B',[34.5,23,-7.012],1.188,'RB-L');
export const F11={id:'F11',ordinal:20,floorCount:10,datum:DATUM,frame:'podium',stations:{S,S2,S3,L11A,L11B},refs:NETWORK,piles:PILES,edges:P01_EDGES,verticalRef:{'RB-L':xyz(1014.4,2037.2,92.350)},planTol:.025,hTol:.010,independentTol:.003,epoch:'as-built-piles-v1',revision:'P-PILE-R1'};
const A1=sta('A1',at(local(34,12),-6.69317),TS_HI,'W4'),A2=sta('A2',at(local(24,22),-6.69317),TS_HI,'W3');
const group=(shiftE)=>Object.fromEntries([['G1',-.3,-.2],['G2',.3,-.2],['G3',.3,.2],['G4',-.3,.2]].map(([id,u,v])=>[id,local(24+u,12+v,-6.760).map((x,i)=>round(x+(i===0?shiftE:0)))]));
const slab={A:local(20,8,-6.796),B:local(28,8,-6.808),C:local(28,16,-6.783),D:local(20,16,-6.791)};
export const F12={id:'F12',ordinal:21,floorCount:10,datum:DATUM,frame:'podium',stations:{A1,A2},refs:NETWORK,groupDesign:local(24,12,-6.760),groupBefore:group(.030),groupCorrected:group(.003),slab,slabFinishH:93.2,slabTol:.012,centreTol:.010,controlTol:.003,long:.600,short:.400,diagonal:Math.hypot(.6,.4),revision:'P-SLAB-R1',epochs:['pre-defect','pre-corrected','post']};
// U05 H140 structural deck, not +75mm finish. Remaining six elevations choose an explicit in-band teaching variant.
const mm=[3,-6,12,-3,1,4,0,-2,2];
const grid=Object.fromEntries(mm.map((v,i)=>[`Q${i+1}`, [69.5+(i%3)*2,55.5+Math.floor(i/3)*2,round(40+v/1000)]]));
const L5A=sta('L5A',[60.5,57.5,41.323],1.323,'RB10'),L5B=sta('L5B',[81.5,62.5,41.462],1.462,'RB10');
const washerXY=[72.5,56.5];const washerWeights=Object.values(grid).map(p=>[1/Math.max(.02,Math.hypot(p[0]-washerXY[0],p[1]-washerXY[1]))**2,p[2]]);const washerBase=washerWeights.reduce((s,p)=>s+p[0]*p[1],0)/washerWeights.reduce((s,p)=>s+p[0],0);
export const U05={id:'U05',ordinal:22,floorCount:10,datum:DATUM,frame:'native',stations:{L5A,L5B},refs:{RB10:[65.5,64.5,40.172]},grid,decoy:{WASHER:[...washerXY,round(washerBase+.018)]},structuralH:140,finishH:140.075,gridTol:.008,refTol:.002,repeatTol:.003,revision:'G10-STRUCT-R2',wrongRevision:'G10-FINISH-R1',epoch:'G10-before-close',repeatBiasMm:1,illustrativeOtherPoints:true};
export const MISSIONS={F10,F11,F12,U05};
export const isFiniteVector=p=>Array.isArray(p)&&p.length===3&&p.every(x=>typeof x==='number'&&Number.isFinite(x));
export const PLAN=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const DIST=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export const bearing=(a,b)=>((Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI)%360+360)%360;
export const angleDelta=(a,b)=>((a-b+540)%360+360)%360-180;
export const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2);
export const centroid=rows=>[0,1,2].map(i=>rows.reduce((s,p)=>s+p[i],0)/rows.length);
export const stageNotes={F10:'Lower podium marking/recovery only; drilling starts after acceptance, tower 10 unchanged.',F11:'As-built epoch separate, P01 HOLD and P02 accepted separately; no fabrication/modification of piles.',F12:'Before / corrected / after separate physical assembly; no hidden targets after concrete.',U05:'Ten-storey structural mounting horizon H140. Point height control only; no flatness certificate.'};
