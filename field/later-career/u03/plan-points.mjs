// Only K1 and K2 are points. Numeric tolerances and baseline lengths are not map coordinates.
export function surveyPlanPoints(spec, station) {
  const points = { ...spec.controls, [station]: spec.stations[station].foot };
  const [originE, originN] = spec.localOrigin;
  for (const id of ['K1', 'K2']) {
    const [u, v] = spec.design[id];
    points[id] = [originE + u, originN + v];
  }
  return points;
}
