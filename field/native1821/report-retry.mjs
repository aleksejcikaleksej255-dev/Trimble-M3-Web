// Display the learner's own rejected submission, never the grading solution.
// The empty field on a first attempt is left intact in all difficulty modes.
export function previousEntry(state, key) {
  if (state.grade?.passed !== false) return '';
  const value = state.submission?.[key];
  return typeof value === 'string' || Number.isFinite(value) ? String(value) : '';
}

export function spacingEvidence(controls, a, b) {
  // A status output is replaced on a validation error. Survey data must
  // remain readable while the player corrects an answer, including on reload.
  const row = controls.ownerDocument.createElement('span');
  row.textContent = `Измерено ΔE ${(b[0] - a[0]).toFixed(3)} м · ΔN ${(b[1] - a[1]).toFixed(3)} м`;
  controls.append(row);
}
