/* Canonical engineering fixture for #27–30, not the old VIS-only proxy. All z in m ENU. */
const p=(id,e,n,z,extra={})=>({id,enu:[e,n,z],...extra});
const s=(id,e,n,ground,hi)=>({id,ground:[e,n,ground],axis:[e,n,ground+hi],hi});
export const D=99.4;
export const E10={id:'E10',ordinal:27,device:'SOUTH DL-202',mode:'LEVEL',datum:D,origin:[3.5,3,0],
 points:{BM:p('BM',3.5,-9.5,.203,{H:99.603,code:'BM',zeroOffset:0}),K1:p('K1',3.5,3,97.885-D,{code:'INVERT',zeroOffset:.65}),T:p('T',15.5,-9.5,.118,{code:'TURN',zeroOffset:0}),K2:p('K2',27.5,3,97.741-D,{code:'INVERT',zeroOffset:.65}),BM2:p('BM2',29,-6.679449,.205,{H:99.605,code:'CHECK',zeroOffset:0})},
 stations:{S1:s('S1',9.5,-4.5,.10,1.548643217),S2:s('S2',21.5,-4.5,.08,1.548643217)},
 sequence:[['S1','BM','BS'],['S1','K1','INVERT'],['S1','T','FS'],['S2','T','BS'],['S2','K2','INVERT'],['S2','BM2','CHECK']],
 plan:{axis:['K1','K2'],source:'authoritative surveyed plan, horizontal ENU endpoints',length:24},safePresentation:{zeroOffset:.65,unit:'m',method:'documented rigid invert shoe; physical barcode zero 0.650 above actual invert; never measure rim',require:'present-safe-staff'},
 camera:{position:[15.5,-17.5,13.2],target:[15.5,3,-.4],fov:54},
 title:'Свободный сток: измерить лотки двух камер',sms:'Воду ещё не пустили. С безопасных мест сними внутренние лотки двух камер, согласуй нуль рейки, проверь связующую точку и направление стока.',
 brief:'Нужны два INVERT, горизонтальная длина из осевого плана, контроль связующей точки при переносе и направление стрелки. Учебная величина падения 5–7‰. Спуск в камеру, измерение крышки и вывод о пропускной способности не допускаются.',
 impacts:['technical-opening-caps: only after accepted measured report and responsible closure act']};
// Actual outer surfaces. Witness pad at B is physically connected to underside by a rigid transverse bracket.
export const E11={id:'E11',ordinal:28,device:'Nikon Nivo 5.M+',mode:'NP',datum:D,origin:[4,8,0],
 stations:{S1:s('S1',0,-4,.12,1.50333)},
 points:{ORI:p('ORI',0,-13,.10+1.5,{code:'ORI',mode:'PR',node:'MEAS_E11_ORI',assetId:'e11-ref-prism',foot:[0,-13,.10]}),A0:p('A0',4,8,98.401-D,{code:'OUTER_TOP',mode:'NP',node:'MEAS_E11_A0_OUTER_TOP',assetId:'e11-crossing',reduce:[0,0,-.001],plateThickness:.001}),A20:p('A20',24,8,98.601-D,{code:'OUTER_TOP',mode:'NP',node:'MEAS_E11_A20_OUTER_TOP',assetId:'e11-crossing',reduce:[0,0,-.001],plateThickness:.001}),Bm:p('Bm',11.4,2,98.670-D,{code:'OUTER_BOTTOM',mode:'NP',node:'MEAS_E11_BM_OUTER_BOTTOM',assetId:'e11-crossing',reduce:[.6,0,0]}),Bp:p('Bp',11.4,14,98.730-D,{code:'OUTER_BOTTOM',mode:'NP',node:'MEAS_E11_BP_OUTER_BOTTOM',assetId:'e11-crossing',reduce:[.6,0,0]})},
 sequence:[['S1','ORI','ORIENT'],['S1','A0','OBS'],['S1','A20','OBS'],['S1','Bm','OBS'],['S1','Bp','OBS']],
 sections:{A:['A0','A20'],B:['Bm','Bp'],outerRule:'outer lower top to outer upper bottom at plan crossing; no radii subtracted from directly measured surfaces',BOffset:[.6,0,0],requirement:.250},
 camera:{position:[8,-12,9.5],target:[13.5,7.5,-.4],fov:53},title:'Пересечение двух трасс: посчитать просвет, а не расстояние между осями',sms:'Монтажник видит пересечение. Нужен вертикальный просвет именно в общей точке пересечения в плане; распознай верх нижней линии и низ верхнего кожуха.',
 brief:'Обе линии предъявлены прямолинейными в плане и по высоте. На верхе A калиброванная контактная метка толщиной 0,001 м (снять эту толщину при приведении к поверхности). У верхней линии вынесены физические нижние свидетели на жёстких горизонтальных кронштейнах; в паспорте предъявления перенос +0,600 м на восток, ΔH=0. Требуемый в учебном чертеже чистый просвет 0,250 м. Если B представлена только схемой, просвет не установлен. Не исправлять проект самовольно.',variants:['full','schematic-only'], impacts:['HOLD: status layer only; alternatives require designer approval']};
const axis=[['A',8,11,98.150],['B',12,11,98.180],['C',14,12.5,98.220],['D',22,12.5,98.260]];
// Axis H is a transparent authored fixture for visible pipe only; canon specifies XY lengths, not these heights.
const poleHeight=1.5,pipeR=.18;
export const E12={id:'E12',ordinal:29,device:'FOCUS 6+',mode:'PR',datum:D,origin:[8,11,0],
 stations:{S1:s('S1',2,-4,.1,1.50683)},
 points:{ORI:p('ORI',2,-13,.1+1.5,{code:'ORI',mode:'PR',node:'MEAS_E12_ORI',assetId:'e12-ref-prism',foot:[2,-13,.1]}),...Object.fromEntries(axis.map(([id,e,n,H],i)=>[id,p(id,e,n,H-D+pipeR+poleHeight,{code:['START','ELBOW','ELBOW','END'][i],mode:'PR',node:'MEAS_E12_PARTNER_PRISM',assetId:'e12-partner-prism',foot:[e,n,H-D+pipeR],axisHeight:H,axisSource:'visible HDPE outer crown radius 0.180; vertical pole 1.500; reduce actual glass center by 1.680',reduce:[0,0,-1.68],poseRevision:i+1})]))},
 sequence:[['S1','ORI','ORIENT'],...axis.map(x=>['S1',x[0],'OBS'])],pipe:{material:'HDPE',outerRadius:pipeR,poleHeight,axisTransfer:pipeR+poleHeight,points:axis.map(([id,e,n,H])=>({id,enu:[e,n,H-D]}))},
 project:{line:['A','D'],status:'project read-only; actual diversion unapproved'},camera:{position:[15,-8,10.5],target:[15,10.5,-.3],fov:52},title:'Сохранить излом инженерной трассы до закрытия',sms:'На рабочей схеме линия прямая, монтажники обошли препятствие. Сними все фактические повороты до закрытия; исполнительную схему не заменяй новой проектной.',
 brief:'Предъявлена одна открытая захватка. Вертикальная веха с центром призмы 1,500 м над короной, наружный радиус 0,180 м (геометрия предъявленного участка), так что перенос на ось 1,680 м. Веху переставляет помощник на подготовленную опору; игрок вручную наводится и снимает каждый код. Требуется открытый запрос согласования, не подтверждение скрытой сети.',impacts:['close only presented strip after responsible approval; preserve actual route in history; do not alter project']};
const D13=100.1;
export const E13={id:'E13',ordinal:30,device:'Nikon Nivo 5.M+',mode:'NP',datum:D13,origin:[74.3,-17.9,0],stations:{S1:s('S1',84.3,-24,.30,1.50333)},
 points:{ORI:p('ORI',84.3,-34,.08+1.5,{code:'ORI',mode:'PR',node:'MEAS_E13_ORI',assetId:'e13-ref-prism',foot:[84.3,-34,.08]}),C1:p('C1',74.3,-17.9,100.205-D13,{code:'COVER_CENTER',mode:'NP',node:'MEAS_E13_C1_COVER',assetId:'e13-visible-covers',H:100.205}),C2:p('C2',94.3,-17.9,100.184-D13,{code:'COVER_CENTER',mode:'NP',node:'MEAS_E13_C2_COVER',assetId:'e13-visible-covers',H:100.184})},
 sequence:[['S1','ORI','ORIENT'],['S1','C1','OBS'],['S1','C2','OBS']],stand:{enu:[84.3,-17.1,null],source:'design plan only; not an actual foundation'},unknown:{route:null,cableH:null,depth:null},document:{id:'E13-SURVEY-DOC-01',source:'independent prior exposed point observation; authenticated mission document, not a sensor ray',local:[10,.6],enu:[84.3,-17.3,98.950-D13],H:98.950,coverage:'one point only',status:'HOLD'},
 camera:{position:[83,-27,5.6],target:[84.3,-17.9,.07],fov:51},title:'Две крышки не доказывают подземную прямую',sms:'До установки стойки ограды нужно понять: где проходит старый кабель? Сними доступные крышки, укажи границы достоверности и запроси обследование.',
 brief:'Старая сеть не вскрыта. Схема без исполнительных H; видны только две крышки. Плановое место стойки дано. Сначала сдать наблюдения и оценку достаточности данных, потом принять отдельный документ обследования. Даже после него нельзя разрешать фундамент стойки без проверки габарита ответственным специалистом.',impacts:['HOLD: no buried line mesh, no fabricated depth; documentary point layer separate; actual barrier change only after external approval']};
export const SPECS=Object.freeze({E10,E11,E12,E13});
export const NATIVE_TS_SOURCE='native-total-station:ray-v1';export const NATIVE_DL_SOURCE='SOUTH-DL202:pixel-decoder:v2';
export function targetFor(id,key){return SPECS[id]?.points[key]??null}
export function stationFor(id,key){return SPECS[id]?.stations[key]??null}
export const reducePoint=t=>t.enu.map((x,i)=>x+(t.reduce?.[i]||0));
export const dxy=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const d3=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export function expectedNative(id,stationId,targetId){const spec=SPECS[id],st=spec?.stations[stationId],t=spec?.points[targetId];if(!st||!t)return null;return id==='E10'?{rod:st.axis[2]-t.enu[2]-t.zeroOffset,distance:dxy(st.axis,t.enu),scanZero:[t.enu[0],t.enu[1],t.enu[2]+t.zeroOffset]}:{distance:d3(st.axis,t.enu),hd:dxy(st.axis,t.enu),elevation:Math.atan2(t.enu[2]-st.axis[2],dxy(st.axis,t.enu))*180/Math.PI,bearing:(Math.atan2(t.enu[0]-st.axis[0],t.enu[1]-st.axis[1])*180/Math.PI+360)%360};}
