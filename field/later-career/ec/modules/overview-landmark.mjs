// An optional landscape landmark. It never sets a telescope angle, fires a shot,
// changes station, or enables instructional arrows in professional mode.
export function bindOverviewLandmark(button, getTarget, moveOverview) {
  function refresh() {
    const t=getTarget();
    const available=!!t && Array.isArray(t.enu) && t.enu.length===3 && t.enu.every(Number.isFinite);
    button.hidden=!available;button.disabled=!available;
    return available?t:null;
  }
  button.onclick=()=>{
    const target=refresh();
    if(target)moveOverview(target.enu);
  };
  return refresh;
}
