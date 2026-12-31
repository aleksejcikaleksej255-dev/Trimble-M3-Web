import {exactEvidence} from '../common/measurement-contract.mjs';

// Only the independently recomputed angular outputs can differ at the final
// IEEE-754 digit between browser/Node versions. Raw angles, positions, event
// evidence, grades, decisions and all other fields retain exact comparison.
export function sameF09Replay(replayed, saved) {
  try {
    const comparable = structuredClone(saved);
    for (const [actual, copy] of [
      [replayed?.grade?.metrics?.independent, comparable?.grade?.metrics?.independent],
      [replayed?.trace?.independent, comparable?.trace?.independent]
    ]) {
      if (!actual || !copy) continue;
      for (const key of ['predictedAz', 'angleErrorDeg']) {
        if (typeof actual[key] === 'number' && typeof copy[key] === 'number'
            && Number.isFinite(actual[key]) && Number.isFinite(copy[key])
            && Math.abs(actual[key] - copy[key]) <= 1e-10) copy[key] = actual[key];
      }
    }
    return exactEvidence(replayed, comparable);
  } catch { return false; }
}
