// The draft belongs to this epoch of this project's own journal; it is never evidence.
const fields = {
  controlPointId:'u01Ctrl', side1:'u01S1', side2:'u01S2', diag:'u01Diag',
  extModMm:'u01ExtMm', revision:'u01Rev', revisionDate:'u01RevDate', verdict:'u01Verdict',
};
const displayed = new WeakMap();
export function showU01ReportDraft(host, state) {
  const epoch = state.u01?.epochs?.at(-1);
  // Never overwrite in-progress edits when an observation or UI redraw updates the same epoch.
  if (!epoch || displayed.get(host)===epoch) return;
  displayed.set(host,epoch);
  const own = !state.passed && !epoch.refusal ? epoch.reportDraft : undefined;
  for (const [field,id] of Object.entries(fields)) {
    const input=host.querySelector('#'+id);
    if(input) input.value = typeof own?.[field]==='string' ? own[field] : '';
  }
}
