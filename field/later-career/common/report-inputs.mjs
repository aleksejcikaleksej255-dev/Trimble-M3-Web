// Restore only what this player submitted. Never substitute calculated answers,
// or carry the old figures into a new construction epoch.
export function restoreReportInputs(form, values){
 if(!values)return;
 for(const control of form.elements){
  if(!control.name||!Object.hasOwn(values,control.name))continue;
  const value=values[control.name];
  if(control.type==='checkbox')control.checked=value===true;
  else if(typeof value==='string'||typeof value==='number')control.value=String(value);
 }
}
export function rejectedGridReport(state){
 const last=state.events.at(-1),v=last?.submission;
 if(state.phase!=='report'||state.grade?.passed!==false||last?.type!=='report'||v?.epoch!==state.epoch)return null;
 const fields={HI:v.HI,decision:v.decision,skip:v.excludedSump===true&&v.excludedRamp===true};
 for(const [id,p] of Object.entries(v.points||{})){
  fields[id]=p.H;fields[id+'mm']=p.mm;fields[id+'act']=p.action;
 }
 return fields;
}
