import {landmarks, starts} from './arrivals.mjs';
// ENU points of the actual survey features. Never sent to a device.
export const views=[
 null,
 [[30,20,1.67,'K2 · ориентирование'],[0,0,1.5,'K1 · прибор'],[0,60,1.67,'K3 · контроль'],[-15,40,1.67,'K4 · вторая станция']],
 [[-50,-9,.91,'Рп-А · задняя рейка'],[-26,-9,.362,'Т · связующая'],[-8,45,.188,'Рп-Б · передняя рейка']],
 [[-65.88,-29.65,1.25,'Левая стойка'],[-65.88,-22.58,1.25,'Правая стойка']],
 [[-66,-10.5,4.63,'Низ балки'],[-66,-10.5,.185,'Покрытие'],[-62,-10.5,4.65,'Второе сечение']],
 [[-54,-2,1.67,'A · начало линии'],[-42,14,1.67,'B · конец линии']],
 [[78.09,2.09,.301,'P0 · начало съёмки'],[85.91,2.09,.459,'P1'],[78.09,7.91,.183,'P2'],[92,5.5,1.63,'Бровка вала']],
 [[30,20,1.67,'K2 · ориентирование'],[20.8,29.6,1.5,'Выноска оси A'],[38.8,5.6,1.5,'Выноска оси D']],
 [[0,0,1.67,'K1 · ориентирование'],[21,36,1.5,'Первая выноска'],[30.6,43.2,1.5,'Вторая выноска']],
 [[101,73,.001,'B1 · ориентирование'],[99,83,1.258,'O1 · угол склада'],[111,83,1.258,'O2']],
 [[116,76,.182,'Репер'],[118,79.725,.282,'Начало пандуса'],[122,79.725,.442,'Стык'],[128,79.725,.532,'Конец']]
];
for(const mid of Object.keys(starts).slice(10)){
 const [,x,y,z]=starts[mid];
 views.push([landmarks[mid],[x,y,z+1.48,'Прибор']]);
}
export function shots(i){
 const points=views[i],a=points[0],x=points.reduce((s,p)=>s+p[0],0)/points.length,y=points.reduce((s,p)=>s+p[1],0)/points.length;
 if(i===3)return {posKeys:[[-88,-41,15],[-81,-30,6],[-77,-25,3],[-76,-27.5,2.2],[-75,-27.8,2.1]],targetKeys:[[-66,-26,1],[-66,-26,1],[-66,-26,1],[-66,-26,1],[-69,-26,1.3]],fov:56};
 if(i===4)return {posKeys:[[-75,-36,12],[-66,-24,3],[-64,-21,2.1],[-63,-19,1.9],[-64,-20,1.8]],targetKeys:[[-64,-10,2],[-64,-10,2],[-64,-10,2],[-65,-10,2],[-66,-10,2.5]],fov:57};

 if(i>10){
  // The actual native station and its landmark determine both labels and the
  // final approach. A wide shot may not invent a second tripod or a floor.
  const mid=Object.keys(starts)[i-1], [,sx,sy,sz]=starts[mid];
  const yaw=Math.atan2(a[0]-sx,a[1]-sy), dx=Math.sin(yaw),dy=Math.cos(yaw);
  const end=[sx-2.85*dx-1.15*dy,sy-2.85*dy+1.15*dx,sz+1.85];
  const target=[sx+.36*dx,sy+.36*dy,sz+1.12], deck=sz>10,pit=sz<-2;
  const high=deck?sz+28:32;
  // Approach overhead before descending into the pit; the arrival binding
  // adds a near-station key in the same ENU frame, including negative z.
  return {
   posKeys:[[sx-34,sy-36,high],[sx-18,sy-22,deck?sz+17:23],
     [end[0],end[1],pit?7.5:sz+8],end],
   targetKeys:[[x,y,sz+1],[x,y,sz+1],a.slice(0,3),target],
   fov:deck?50:56,
  };
 }
 const r=Math.max(i===4?8:12,...points.map(p=>Math.hypot(p[0]-x,p[1]-y)*1.8));
 const eye=[[0,0],[-38,-25],[-73.5,-27.2],[-64,-19.2],[-58,2],[76,-6],[0,0],[10.6,33.2],[100,76],[123,75.5]][i-1];
 const end=[eye[0]-1.7,eye[1]-2.9,2.5];
 return {posKeys:[[x-r,y-r*1.35,r*1.35],[x-r*.45,y-r,r],[x+.25*r,y-r*.86,r*.78],[a[0]-4,a[1]-9,6],end],
 targetKeys:[[x,y,1],[x,y,1],[x,y,1],a.slice(0,3),[eye[0],eye[1],1.45]],fov:56};
}
export function markers(vp,i,k){
 let layer=document.getElementById('surveyLabels');
 if(!layer){
  layer=document.createElement('div');layer.id='surveyLabels';document.body.append(layer);
 }
 if(!vp||!views[i]||k<.06||k>.89){layer.hidden=true;return}
 layer.hidden=false;
 const used=[];
 const points=views[i];
 if(layer.dataset.mission!==String(i)){
  layer.dataset.mission=i;layer.replaceChildren(...points.map(p=>{const el=document.createElement('span');el.textContent=p[3];return el}));
 }
 points.forEach(([x,y,z],j)=>{
   const at=n=>vp[n]*x+vp[n+4]*y+vp[n+8]*z+vp[n+12],w=at(3);
   const u=(at(0)/w+1)*innerWidth/2,v=(1-at(1)/w)*innerHeight/2;
   const el=layer.children[j],width=el.offsetWidth||125;
   const side=Math.max(width/2+5,Math.min(innerWidth-width/2-5,u));
   let lift=25;
   for(const [a,b] of used)if(Math.abs(side-a)<width/2+72&&Math.abs(v-lift-b)<34)lift=v-b+35;
   const show=w>0&&u>6&&u<innerWidth-6&&v>lift+35&&v<innerHeight*.74&&(j===0||k<.68);
   el.style.visibility=show?'visible':'hidden';
   if(!show)return;
   used.push([side,v-lift]);el.style.left=side+'px';el.style.top=(v-lift)+'px';
   el.style.setProperty('--leader',lift+'px');el.style.setProperty('--offset',(u-side)+'px');
 });
}
