/** Unified visual-only articulated instrument pose helper for ALL 4 instruments.
 *
 * Guarantees the surveyor tripod (`*_FIXED`) remains 100% locked to the ground at
 * the station coordinates while ONLY the upper head rotates in azimuth (glTF Y)
 * and the telescope trunnion tilts in pitch (glTF X, total stations only).
 *
 * No instrument state, observations, or grades are modified.
 */
const finite3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const halfTurn = (value, axis) => {
  const a = value * 0.5;
  const q = [0, 0, 0, Math.cos(a)];
  q[axis] = Math.sin(a);
  return q;
};
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const NODE_MAP = Object.freeze({
  m3: { id: 'm3-site', head: 'M3_HEAD', scope: 'M3_TELESCOPE', hasPitch: true },
  focus: { id: 'focus-site', head: 'FOCUS_HEAD', scope: 'FOCUS_TELESCOPE', hasPitch: true },
  nikon: { id: 'nikon-site', head: 'NIKON_HEAD', scope: 'NIKON_TELESCOPE', hasPitch: true },
  south: { id: 'dl-site', head: 'DL_HEAD', scope: null, hasPitch: false },
});

export function visualInstrumentPose(kind, camera, preset) {
  const spec = NODE_MAP[kind] || NODE_MAP.m3;
  if (!camera || !preset || ![camera.position, camera.target, preset.position, preset.target].every(finite3)) {
    throw Error('finite exterior instrument view required');
  }
  const [e, n] = preset.position;
  const z = Number.isFinite(preset.position[2]) ? preset.position[2] : 0;
  const baseYaw = angle(preset.position, preset.target) - Math.PI / 2;
  const azimuth = angle(camera.position, camera.target) - Math.PI / 2;
  const [dx, dy, dz] = camera.target.map((x, i) => x - camera.position[i]);
  const pitch = Math.atan2(dz, Math.hypot(dx, dy));

  const nodePatches = {
    [spec.head]: { rotation: halfTurn(wrap(azimuth - baseYaw), 1) },
  };
  if (spec.hasPitch && spec.scope) {
    nodePatches[spec.scope] = { rotation: halfTurn(pitch, 0) };
  }

  return {
    id: spec.id,
    instrumentKind: kind,
    fixedLocked: true,
    position: [e, n, z],
    rotation: [0, 0, baseYaw],
    scale: [1, 1, 1],
    nodePatches,
  };
}

export function visualM3Pose(camera, preset) {
  const pose = visualInstrumentPose('m3', camera, preset);
  // The pinned F01 terrain at K1/K4 is flat ENU Z=0. The M3_FIXED
  // model is authored with ground-level feet and a 1.513m telescope axis.
  // preset.position[2] is a contextual camera, not the tripod base.
  return { ...pose, position: [pose.position[0], pose.position[1], 0] };
}

export function visualDLPose(camera, preset) {
  return visualInstrumentPose('south', camera, preset);
}
