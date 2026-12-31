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
const SVG_NS='http://www.w3.org/2000/svg';
const RAY_COLORS={
 amber:'#f7ca6d',
 coral:'#ff8a65',
 sky:'#70c7f0',
 teal:'#5fd4be',
 mint:'#7be39b',
 slate:'#b7c8d3',
};
const TRAINING_BRIEFING={
 1:{
  eyebrow:'Лёгкий режим · цель задания',
  title:'F01 · Проверка опорных знаков',
  what:'С K1 снимаем K2, K3 и K4, затем с K4 повторяем K2 и K3',
  why:'Найти смещённый знак (допуск 15 мм) и отличить K3 от чужого болта Б/Н',
  outcome:'Подтверждаем надёжную основу перед разбивкой осей здания',
  steps:['1. Ориентир K2','2. Контроль K3 и K4','3. Повтор со станции K4'],
  points:[
   {id:'K1',pos:[0,0,1.5],label:'K1 · 1-я станция',role:'station'},
   {id:'K2',pos:[30,20,1.67],label:'K2 · ориентир',role:'target'},
   {id:'K3',pos:[0,60,1.67],label:'K3 · проверяем знак',role:'suspect'},
   {id:'K4',pos:[-15,40,1.67],label:'K4 · 2-я станция',role:'station'},
   {id:'BN',pos:[0.9,60.65,1.67],label:'Б/Н · чужой болт',role:'unmarked',minK:0.18},
  ],
  rays:[
   {from:'K1',to:'K2',color:'amber',tag:'1 · ориентир',minK:0.05,step:0},
   {from:'K1',to:'K3',color:'coral',tag:'2 · замер K3',minK:0.18,step:1},
   {from:'K1',to:'K4',color:'sky',tag:'3 · контроль K4',minK:0.28,step:1},
   {from:'K4',to:'K2',color:'teal',tag:'4 · ориентир с K4',minK:0.44,step:2},
   {from:'K4',to:'K3',color:'mint',tag:'5 · повтор K3',minK:0.54,step:2},
  ],
 },
 2:{
  eyebrow:'Лёгкий режим · цель задания',
  title:'F02 · Передача высоты на Rp-Б',
  what:'С S1 снимаем заднюю Rp-А и переднюю T, с S2 — заднюю T и переднюю Rp-Б',
  why:'Перенести отметку через неподвижную рейку T и проверить невязку (≤ 4 мм)',
  outcome:'Задаём рабочий высотный ноль для котлована и фундамента',
  steps:['1. Установка S1 (BS/FS)','2. Перенос на S2 (T на месте)','3. Выход на Rp-Б'],
  points:[
   {id:'RpA',pos:[-50,-9,0.91],label:'Rp-А · исходный репер',role:'benchmark'},
   {id:'S1',pos:[-38,-9,1.35],label:'S1 · 1-я установка',role:'station'},
   {id:'T',pos:[-26,-9,0.362],label:'T · связующая рейка',role:'turn'},
   {id:'S2',pos:[-17,18,1.35],label:'S2 · 2-я установка',role:'station'},
   {id:'RpB',pos:[-8,45,0.188],label:'Rp-Б · рабочий репер',role:'benchmark'},
  ],
  rays:[
   {from:'S1',to:'RpA',color:'amber',tag:'1 · BS задняя',minK:0.05,step:0},
   {from:'S1',to:'T',color:'sky',tag:'2 · FS передняя',minK:0.18,step:0},
   {from:'S1',to:'S2',color:'slate',tag:'перенос нивелира',minK:0.34,dashed:true,step:1},
   {from:'S2',to:'T',color:'amber',tag:'3 · BS задняя',minK:0.46,step:2},
   {from:'S2',to:'RpB',color:'mint',tag:'4 · FS на Rp-Б',minK:0.58,step:2},
  ],
 },
};

function projectPoint(vp,[x,y,z]){
 const at=n=>vp[n]*x+vp[n+4]*y+vp[n+8]*z+vp[n+12],w=at(3);
 if(!(w>0.05))return null;
 return {u:(at(0)/w+1)*innerWidth/2,v:(1-at(1)/w)*innerHeight/2,w};
}

function ensureOverlay(){
 let svg=document.getElementById('surveySightSvg');
 if(!svg){
  svg=document.createElementNS(SVG_NS,'svg');
  svg.id='surveySightSvg';
  svg.setAttribute('aria-hidden','true');
  const defs=document.createElementNS(SVG_NS,'defs');
  for(const [name,hex] of Object.entries(RAY_COLORS)){
   const m=document.createElementNS(SVG_NS,'marker');
   m.setAttribute('id','sightArrow-'+name);
   m.setAttribute('markerWidth','8');m.setAttribute('markerHeight','8');
   m.setAttribute('refX','6.5');m.setAttribute('refY','3.5');
   m.setAttribute('orient','auto');
   const p=document.createElementNS(SVG_NS,'path');
   p.setAttribute('d','M0 0.5 L7 3.5 L0 6.5 L1.5 3.5 Z');
   p.setAttribute('fill',hex);
   m.append(p);defs.append(m);
  }
  const grp=document.createElementNS(SVG_NS,'g');
  grp.className.baseVal='sight-rays';
  svg.append(defs,grp);
  (document.getElementById('cuWorldLayer')||document.body).append(svg);
 }
 let layer=document.getElementById('surveyLabels');
 if(!layer){
  layer=document.createElement('div');layer.id='surveyLabels';document.body.append(layer);
 }
 let card=document.getElementById('surveyGoalCard');
 if(!card){
  card=document.createElement('aside');
  card.id='surveyGoalCard';
  card.setAttribute('aria-live','polite');
  card.hidden=true;
  document.body.append(card);
 }
 return {svg,layer,card};
}

function renderGoalCard(card,brief,i,k){
 if(card.dataset.mission!==String(i)){
  card.dataset.mission=String(i);
  card.replaceChildren();
  const eye=document.createElement('div');eye.className='sg-eye';eye.textContent=brief.eyebrow;
  const title=document.createElement('strong');title.className='sg-title';title.textContent=brief.title;
  const dl=document.createElement('dl');dl.className='sg-list';
  for(const [dtText,ddText] of [['Что меряем',brief.what],['Зачем',brief.why],['Итог на стройке',brief.outcome]]){
   const row=document.createElement('div');
   const dt=document.createElement('dt');dt.textContent=dtText;
   const dd=document.createElement('dd');dd.textContent=ddText;
   row.append(dt,dd);dl.append(row);
  }
  const steps=document.createElement('div');steps.className='sg-steps';
  for(const s of brief.steps){
   const pill=document.createElement('span');pill.textContent=s;steps.append(pill);
  }
  card.append(eye,title,dl,steps);
 }
 const activeStep=k<0.24?0:k<0.48?1:2;
 const pills=card.querySelectorAll('.sg-steps span');
 pills.forEach((pill,idx)=>{
  pill.classList.toggle('is-active',idx===activeStep);
  pill.classList.toggle('is-done',idx<activeStep);
 });
 card.hidden=false;
}

export function markers(vp,i,k,mode='practice'){
 const {svg,layer,card}=ensureOverlay();
 const brief=mode==='training'?TRAINING_BRIEFING[i]:null;
 if(!vp||!views[i]){
  layer.hidden=true;svg.style.display='none';card.hidden=true;return;
 }
 if(!brief){
  svg.style.display='none';card.hidden=true;
  if(k<.06||k>.89){layer.hidden=true;return}
  layer.hidden=false;
  const used=[];
  const points=views[i];
  const key='plain:'+i;
  if(layer.dataset.mission!==key){
   layer.dataset.mission=key;
   layer.replaceChildren(...points.map(p=>{const el=document.createElement('span');el.textContent=p[3];return el}));
  }
  points.forEach(([x,y,z],j)=>{
    const pt=projectPoint(vp,[x,y,z]);
    const el=layer.children[j];
    if(!pt){el.style.visibility='hidden';return}
    const {u,v}=pt,width=el.offsetWidth||125;
    const side=Math.max(width/2+5,Math.min(innerWidth-width/2-5,u));
    let lift=25;
    for(const [a,b] of used)if(Math.abs(side-a)<width/2+72&&Math.abs(v-lift-b)<34)lift=v-b+35;
    const show=u>6&&u<innerWidth-6&&v>lift+35&&v<innerHeight*.74&&(j===0||k<.68);
    el.style.visibility=show?'visible':'hidden';
    if(!show)return;
    used.push([side,v-lift]);el.style.left=side+'px';el.style.top=(v-lift)+'px';
    el.style.setProperty('--leader',lift+'px');el.style.setProperty('--offset',(u-side)+'px');
  });
  return;
 }

 // Training-mode visual briefing DURING flyover (F01 / F02)
 if(k<.03||k>.93){
  layer.hidden=true;svg.style.display='none';card.hidden=true;return;
 }
 layer.hidden=false;
 svg.style.display='block';
 svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);
 renderGoalCard(card,brief,i,k);

 const key='train:'+i;
 if(layer.dataset.mission!==key){
  layer.dataset.mission=key;
  layer.replaceChildren(...brief.points.map(pt=>{
   const el=document.createElement('span');
   el.className='sg-pin role-'+pt.role;
   el.textContent=pt.label;
   return el;
  }));
 }

 const projected=new Map();
 for(const pt of brief.points){
  const p=projectPoint(vp,pt.pos);
  if(p)projected.set(pt.id,p);
 }

 // Place 3D point pills cleanly first so ray tags can avoid colliding with them
 const cardRect=card.getBoundingClientRect();
 const used=[];
 const pinBoxes=[];
 brief.points.forEach((pt,j)=>{
  const p=projected.get(pt.id);
  const el=layer.children[j];
  if(!p||(pt.minK&&k<pt.minK)){el.style.visibility='hidden';return}
  const {u,v}=p,width=el.offsetWidth||130;
  let side=Math.max(width/2+8,Math.min(innerWidth-width/2-8,u));
  let lift=pt.role==='unmarked'?54:22;
  if(pt.role==='unmarked')side=Math.min(innerWidth-width/2-8,side+Math.min(72,width*0.45));
  for(const [a,b] of used){
   if(Math.abs(side-a)<width/2+74&&Math.abs(v-lift-b)<34)lift=Math.max(lift,v-b+36);
  }
  let topY=v-lift;
  // If a pin sits just below the top-left goal card, nudge horizontally clear of card instead of hiding
  if(cardRect.width>0&&side-width/2<cardRect.right+10&&topY<cardRect.bottom+10){
   const nudged=cardRect.right+width/2+14;
   if(nudged+width/2<innerWidth-8&&Math.abs(nudged-u)<150)side=nudged;
  }
  const hitsCard=cardRect.width>0&&side-width/2<cardRect.right+6&&topY<cardRect.bottom+6;
  const show=u>8&&u<innerWidth-8&&v>30&&v<innerHeight*0.77&&topY>10&&!hitsCard;
  el.style.visibility=show?'visible':'hidden';
  if(!show)return;
  used.push([side,topY]);
  pinBoxes.push({x1:side-width/2-8,x2:side+width/2+8,y1:topY-32,y2:topY+10});
  el.style.left=side+'px';el.style.top=topY+'px';
  el.style.setProperty('--leader',lift+'px');
  el.style.setProperty('--offset',(u-side)+'px');
 });

 // Draw animated directed 3D-projected sightlines (and avoid colliding tags with pins!)
 const grp=svg.querySelector('.sight-rays');
 grp.replaceChildren();
 const pad=180;
 const inNearBounds=p=>p.u>-pad&&p.u<innerWidth+pad&&p.v>-pad&&p.v<innerHeight+pad;
 const usedTags=[];
 for(const ray of brief.rays){
  if(k<ray.minK)continue;
  const a=projected.get(ray.from),b=projected.get(ray.to);
  if(!a||!b||(!inNearBounds(a)&&!inNearBounds(b)))continue;
  const dx=b.u-a.u,dy=b.v-a.v,len=Math.hypot(dx,dy);
  if(len<28)continue;
  const ux=dx/len,uy=dy/len;
  const x1=a.u+ux*7,y1=a.v+uy*7,x2=b.u-ux*11,y2=b.v-uy*11;
  const hex=RAY_COLORS[ray.color]||'#f7ca6d';
  const fade=Math.min(1,(k-ray.minK)/0.08);
  const g=document.createElementNS(SVG_NS,'g');
  g.setAttribute('opacity',fade.toFixed(2));
  const glow=document.createElementNS(SVG_NS,'line');
  glow.setAttribute('x1',x1.toFixed(1));glow.setAttribute('y1',y1.toFixed(1));
  glow.setAttribute('x2',x2.toFixed(1));glow.setAttribute('y2',y2.toFixed(1));
  glow.setAttribute('stroke','#07141dcc');glow.setAttribute('stroke-width','5.5');
  glow.setAttribute('stroke-linecap','round');
  const line=document.createElementNS(SVG_NS,'line');
  line.setAttribute('x1',x1.toFixed(1));line.setAttribute('y1',y1.toFixed(1));
  line.setAttribute('x2',x2.toFixed(1));line.setAttribute('y2',y2.toFixed(1));
  line.setAttribute('stroke',hex);line.setAttribute('stroke-width',ray.dashed?'2.2':'2.8');
  line.setAttribute('stroke-dasharray',ray.dashed?'4 6':'10 6');
  line.setAttribute('class','sight-ray-anim');
  line.setAttribute('marker-end','url(#sightArrow-'+ray.color+')');
  g.append(glow,line);

  // Subtle midpoint tag only when segment is long enough and clear of HUD & pins
  const mx=(x1+x2)/2,my=(y1+y2)/2;
  const tw=ray.tag?Math.max(72,ray.tag.length*6.7+16):0;
  const hitsPin=pinBoxes.some(pb=>mx+tw/2>pb.x1&&mx-tw/2<pb.x2&&my+12>pb.y1&&my-12<pb.y2);
  const tagClear=len>=115&&mx>90&&mx<innerWidth-90&&my>85&&my<innerHeight*0.72&&!hitsPin&&
   !usedTags.some(([tx,ty])=>Math.abs(tx-mx)<110&&Math.abs(ty-my)<24);
  if(ray.tag&&tagClear){
   usedTags.push([mx,my]);
   const rect=document.createElementNS(SVG_NS,'rect');
   rect.setAttribute('x',(mx-tw/2).toFixed(1));rect.setAttribute('y',(my-11).toFixed(1));
   rect.setAttribute('width',tw.toFixed(1));rect.setAttribute('height','21');
   rect.setAttribute('rx','6');rect.setAttribute('fill','#091d2be8');
   rect.setAttribute('stroke',hex);rect.setAttribute('stroke-width','1');
   const txt=document.createElementNS(SVG_NS,'text');
   txt.setAttribute('x',mx.toFixed(1));txt.setAttribute('y',(my+3.5).toFixed(1));
   txt.setAttribute('text-anchor','middle');txt.setAttribute('fill','#f2f8fa');
   txt.setAttribute('font-size','11');txt.setAttribute('font-weight','600');
   txt.setAttribute('font-family','system-ui, -apple-system, Segoe UI, sans-serif');
   txt.textContent=ray.tag;
   g.append(rect,txt);
  }
  grp.append(g);
 }
}
