import {filmPose} from './cinema.mjs';
/* Catmull-Rom Flyover Director + Stylized Kinematic Reverse Disassembly (VIS-02, VIS-03, VIS-05).
 *
 * Guarantees:
 *   - Supports Intro completed-complex showcase -> top-down spiral lift/twist/fold disassembly
 *     (ZERO explosions, ZERO debris/people!) -> bare site + Trimble M3 at K1 -> exact 1.0 s
 *     stillness hold -> `readyForDispatch` signal.
 *   - Supports per-mission flyover for ALL 51 stages (and #09 U01 1->5 floor timelapse growth).
 *   - Supports explicit skip() and prefers-reduced-motion.
 */

export function evalCatmullRom(keys, t) {
  const n = keys.length;
  if (!n) return [0, 0, 0];
  if (n === 1 || t <= 0) return keys[0].slice();
  if (t >= 1) return keys[n - 1].slice();
  const s = t * (n - 1);
  const i = Math.min(n - 2, Math.floor(s));
  const u = s - i;
  const p0 = keys[Math.max(0, i - 1)];
  const p1 = keys[i];
  const p2 = keys[i + 1];
  const p3 = keys[Math.min(n - 1, i + 2)];
  const u2 = u * u;
  const u3 = u2 * u;
  return [0, 1, 2].map((k) => 0.5 * (
    (2 * p1[k])
    + (-p0[k] + p2[k]) * u
    + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2
    + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3
  ));
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Compute stylized reverse-disassembly transform for one building chunk at normalized progress r in [0..1].
 * Chunks spiral gently outward, lift smoothly upward, rotate gracefully, and fold scale to vanish.
 */
export function computeDisassemblyTransform(basePos, baseRot, rLocal, index = 0, total = 12) {
  if (rLocal <= 0.001) {
    return { visible: true, position: basePos.slice(), rotation: baseRot.slice(), scale: [1, 1, 1] };
  }
  if (rLocal >= 0.995) {
    return { visible: false, position: basePos.slice(), rotation: baseRot.slice(), scale: [1, 1, 1] };
  }
  const e = rLocal * rLocal * (3 - 2 * rLocal);
  const angle = (index / Math.max(1, total)) * Math.PI * 2 + e * 0.85;
  const radial = e * (14.0 + (index % 4) * 3.5);
  const liftZ = e * (26.0 + (total - index) * 2.2);
  const scaleXZ = Math.max(0.02, 1.0 - e * 0.94);
  const scaleZ = Math.max(0.02, 1.0 - Math.pow(e, 1.4) * 0.95);
  return {
    visible: true,
    position: [
      basePos[0] + Math.cos(angle) * radial,
      basePos[1] + Math.sin(angle) * radial,
      basePos[2] + liftZ,
    ],
    rotation: [
      baseRot[0],
      baseRot[1],
      baseRot[2] + e * (index % 2 === 0 ? 0.55 : -0.55),
    ],
    scale: [scaleXZ, scaleXZ, scaleZ],
  };
}

export function createFlyoverDirector({
  onFrame = () => {},
  onStillness = () => {},
  onComplete = () => {},
  onSkip = () => {},
} = {}) {
  let rafId = 0;
  let holdTimer = null;
  let active = null; // { kind, durationMs, stillnessHoldMs, posKeys, targetKeys, fov, startMs, onStep, meta }
  let progress = 0;
  let reducedMotion = Boolean(
    typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const stop = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    active = null;
  };

  const evalPose = (spec, k) => {
    if(spec.kind==='intro' && spec.film)return filmPose(k);
    const e = smoothstep(0, 1, k);
    return {
      position: evalCatmullRom(spec.posKeys, e),
      target: evalCatmullRom(spec.targetKeys, e),
      fov: spec.fov || 48,
    };
  };

  const finishSequence = (spec, skipped = false) => {
    stop();
    progress = 1.0;
    const pose = evalPose(spec, 1.0);
    onFrame(1.0, pose, spec);
    active = null;
    if (skipped) {
      onSkip(pose, spec);
      return;
    }
    const hold = Number(spec.stillnessHoldMs || 0);
    if (hold > 0) {
      onStillness(pose, spec, hold);
      holdTimer = setTimeout(() => {
        holdTimer = null;
        onComplete(pose, spec);
      }, hold);
    } else {
      onComplete(pose, spec);
    }
  };

  const tick = (now) => {
    if (!active) return;
    const elapsed = now - active.startMs;
    progress = Math.max(0, Math.min(1, elapsed / Math.max(100, active.durationMs)));
    if (progress >= 1) {
      finishSequence(active, false);
      return;
    }
    onFrame(progress, evalPose(active, progress), active);
    rafId = requestAnimationFrame(tick);
  };

  const play = (spec, { instant = false } = {}) => {
    stop();
    active = { ...spec, startMs: performance.now() };
    progress = 0;
    if (instant || reducedMotion) {
      finishSequence(active, true);
      return;
    }
    onFrame(0, evalPose(active, 0), active);
    rafId = requestAnimationFrame(tick);
  };

  const seek = (kRaw, specOverride = null) => {
    const spec = specOverride || active;
    stop();
    if (!spec) return null;
    progress = Math.max(0, Math.min(1, kRaw));
    const pose = evalPose(spec, progress);
    onFrame(progress, pose, spec);
    return pose;
  };

  const skip = () => {
    if (!active) return false;
    finishSequence(active, true);
    return true;
  };

  return {
    play,
    seek,
    skip,
    stop,
    isPlaying: () => Boolean(active || holdTimer),
    nextTrainingStep() {
      if (active?.kind !== 'training-tour') return;
      if (progress >= .64) return finishSequence(active);
      const next = progress < .36 ? .37 : .65;
      active.startMs = performance.now() - next * active.durationMs;
      progress = next;
    },
    getProgress: () => progress,
    setReducedMotion: (v) => { reducedMotion = Boolean(v); },
    isReducedMotion: () => reducedMotion,
  };
}
