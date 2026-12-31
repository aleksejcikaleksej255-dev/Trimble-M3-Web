// Replaying measured directions across JS engines can put a derived intersection
// on the adjacent IEEE-754 value. Preserve exact raw measurements and all other
// structure; do not broaden any raycast, sight check, grading or task thresholds.
const pointLeaf = /^observations\/\d+\/(?:point|enu)\/[012]$/;
const metricLeaf = /^(?:firstReport|receipt\/(?:initial|independent|repeat))\/(?:centers\/K[12]\/[01]|radialMm(?:\/K[12])?|spacingM|spacingErrorMm|offsetMm\/[01]|(?:low|high|deltaMm)\/[01]|relative)$/;
export function sameSurveyJournal(saved, replayed) {
  function equal(a, b, path) {
    if (a === b) return true;
    if (typeof a === 'number' && typeof b === 'number') {
      return (pointLeaf.test(path) || metricLeaf.test(path))
        && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b) <= 1e-10;
    }
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
        Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    return keys.every(k => Object.hasOwn(b,k) && equal(a[k],b[k],path ? path+'/'+k : k));
  }
  return equal(saved,replayed,'');
}
