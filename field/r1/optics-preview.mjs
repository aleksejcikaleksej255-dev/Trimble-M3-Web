import {checkF03Surface} from './f03-control.mjs'
import {buildObservedReviewGeometry} from './review-tin-overlay.mjs'
import {reviewDeviceInit,buildReviewInstrumentState} from './review-bridge.mjs'

export function attachOptics({device,geometry,core,current,policy}) {
  const el=id=>document.getElementById(id), canvas=el('scope'), ctx=canvas.getContext('2d')
  function report(){
    const p=current(), surface=core.coordinatesF03(p.projectId), checks=core.checksF03(p.projectId)
    el('residual').textContent=checks.map(check=>{
      try {
        const {safe}=buildObservedReviewGeometry(surface,p.f03,policy)
        const r=checkF03Surface({surface,check,triangles:safe,masks:policy.noDataMasksNE})
        return check.pointId+' · прогноз '+r.predictedHeightM.toFixed(3)+' м · ΔH '+r.residualMm.toFixed(2)+' мм · '+(r.withinTolerance?'в пределах ±20 мм':'вне допуска')
      }catch(e){return check.pointId+' · '+e.message}
    }).join(' / ') || 'Снимите отдельную контрольную точку внутри покрытия.'
  }
  function draw(){
    const host=device.contentWindow
    if(!host?.axis30)return
    const init=reviewDeviceInit(geometry,current())
    const controls=Object.fromEntries(['az','el','focus','hi','ht'].map(k=>[k,el(k).valueAsNumber]))
    controls.flip=el('face').value==='КП'
    let axis
    try{axis=host.axis30(buildReviewInstrumentState(init.station,controls))}catch{return}
    const {origin:o,forward:f}=axis, right=f.clone().cross(f.clone().set(0,1,0)).normalize(), up=right.clone().cross(f)
    const project=v=>{const d=f.clone().fromArray(v).sub(o);return [d.dot(right),d.dot(up),d.dot(f)]}
    const sky=ctx.createLinearGradient(0,0,0,360)
    sky.addColorStop(0,'#83afc8');sky.addColorStop(1,'#eef2ed')
    ctx.fillStyle=sky;ctx.fillRect(0,0,800,360)
    const polygons=[]
    for(const t of init.triangles){
      const p=t.vertices.map(project), path=[]
      for(let i=0;i<3;i++){
        const a=p[i],b=p[(i+1)%3]
        if(a[2]>.01)path.push(a)
        if((a[2]>.01)!==(b[2]>.01))path.push(a.map((x,j)=>x+(b[j]-x)*(.01-a[2])/(b[2]-a[2])))
      }
      if(path.length>2)polygons.push({path,kind:t.kind,z:path.reduce((s,v)=>s+v[2],0)/path.length})
    }
    for(const {path,kind} of polygons.sort((a,b)=>b.z-a.z)){
      ctx.beginPath()
      for(const [x,y,z] of path)ctx.lineTo(400+560*x/z,180-560*y/z)
      ctx.closePath()
      ctx.fillStyle=kind==='prism'?'#ff6027':kind==='terrain'?'#ae906b':'#54666c'
      ctx.fill();ctx.strokeStyle='#26363055';ctx.stroke()
    }
    ctx.strokeStyle='#17222a';ctx.beginPath();ctx.moveTo(400,0);ctx.lineTo(400,360);ctx.moveTo(0,180);ctx.lineTo(800,180);ctx.stroke()
    ctx.beginPath();ctx.arc(400,180,13,0,Math.PI*2);ctx.stroke()
  }
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return
    const k=80/canvas.clientWidth
    el('az').value=((+el('az').value-e.movementX*k+540)%360)-180
    el('el').value=Math.max(-88,Math.min(88,+el('el').value+e.movementY*k))
    draw()
  }
  document.addEventListener('input',draw)
  new MutationObserver(()=>{draw();report()}).observe(el('journal'),{childList:true})
  draw();report()
}